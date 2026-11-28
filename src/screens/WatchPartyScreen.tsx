import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StreamResolverBridge } from '../components/StreamResolverBridge';
import { TVPlayerIcon } from '../components/TVPlayerIcons';
import { TVVideoPlayer } from '../components/TVVideoPlayer';
import { VideoSourceOption } from '../core/interfaces/IMovieSourceProvider';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { logError, logEvent } from '../services/appLogger';
import { ExtractedStream, extractDirectStream } from '../services/streamExtractor';
import {
  ActiveWatchPartySession,
  formatRoomCode,
  getWatchPartyNickname,
  JoinRequestHandle,
  leaveWatchPartyRoom,
  normalizeRoomCode,
  requestJoinWatchPartyRoom,
  setWatchPartyNickname,
} from '../services/watchPartyService';
import { Colors } from '../theme/colors';

const QUICK_NICKNAMES = ['Misafir', 'İzleyici 1', 'İzleyici 2', 'Sinema Sever'];

interface WatchPartyScreenProps {
  sidebarFocusTag?: number;
}

type JoinPhase = 'idle' | 'waiting_approval' | 'resolving_stream' | 'playing';

export const WatchPartyScreen: React.FC<WatchPartyScreenProps> = ({
  sidebarFocusTag,
}) => {
  const [nickname, setNickname] = useState<string>(() => getWatchPartyNickname());
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [phase, setPhase] = useState<JoinPhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hostName, setHostName] = useState<string>('');

  const [session, setSession] = useState<ActiveWatchPartySession | null>(null);
  const [sources, setSources] = useState<VideoSourceOption[]>([]);
  const [currentSourceIndex, setCurrentSourceIndex] = useState<number>(0);
  const [resolvingBridge, setResolvingBridge] = useState<{
    embedUrl: string;
    refererUrl: string;
    sourceName: string;
  } | null>(null);
  const [activeStream, setActiveStream] = useState<ExtractedStream | null>(null);

  const joinHandleRef = useRef<JoinRequestHandle | null>(null);
  const nicknameInputRef = useRef<TextInput>(null);
  const codeInputRef = useRef<TextInput>(null);

  useEffect(() => {
    return () => {
      joinHandleRef.current?.cancel().catch(() => undefined);
    };
  }, []);

  const handleNicknameChange = useCallback((val: string) => {
    setNickname(val);
    setWatchPartyNickname(val);
  }, []);

  const handleRoomCodeChange = useCallback((val: string) => {
    const clean = normalizeRoomCode(val);
    setRoomCodeInput(clean);
    if (errorMessage) setErrorMessage(null);
  }, [errorMessage]);

  const resolveApprovedMedia = useCallback(
    async (approved: ActiveWatchPartySession, overrideSourceIdx?: number) => {
      setPhase('resolving_stream');
      setStatusMessage(`${approved.media.title} akışı hazırlanıyor...`);
      setErrorMessage(null);

      try {
        ProviderRegistry.setActiveProvider(approved.media.providerId);
        const provider = ProviderRegistry.getActiveProvider();
        const targetDetailUrl =
          approved.media.mediaType === 'series' && approved.media.episodeUrl
            ? approved.media.episodeUrl
            : approved.media.detailUrl;

        const mediaDetail = await provider.getDetails(targetDetailUrl);
        const fetchedSources = mediaDetail?.sources || [];
        setSources(fetchedSources);

        if (fetchedSources.length === 0) {
          throw new Error('Bu içerik için aktif video kaynağı bulunamadı.');
        }

        const idx = Math.min(
          overrideSourceIdx ?? approved.media.sourceIndex ?? 0,
          fetchedSources.length - 1
        );
        setCurrentSourceIndex(idx);
        const chosen = fetchedSources[idx];

        let finalUrl = chosen.embedUrl;
        if (provider.resolveVideoUrl) {
          finalUrl = await provider.resolveVideoUrl(chosen, targetDetailUrl);
        }

        const direct = await extractDirectStream(
          finalUrl,
          targetDetailUrl,
          chosen.name || `Kaynak ${idx + 1}`
        );
        if (direct) {
          setActiveStream(direct);
          setPhase('playing');
          return;
        }

        setResolvingBridge({
          embedUrl: finalUrl,
          refererUrl: targetDetailUrl,
          sourceName: chosen.name || `Kaynak ${idx + 1}`,
        });
      } catch (err: any) {
        logError('WatchPartyScreen', 'resolve_media_error', err, {
          roomCode: approved.roomCode,
        });
        setErrorMessage(err?.message || 'Video kaynağı çözümlenemedi.');
        setPhase('idle');
      }
    },
    []
  );

  const handleCancelWaiting = useCallback(async () => {
    await joinHandleRef.current?.cancel().catch(() => undefined);
    joinHandleRef.current = null;
    if (session) {
      await leaveWatchPartyRoom(session.roomCode, false);
    }
    setSession(null);
    setResolvingBridge(null);
    setActiveStream(null);
    setPhase('idle');
    setStatusMessage('');
  }, [session]);

  const handleExitPlayer = useCallback(async () => {
    const activeRoom = session;
    setActiveStream(null);
    setResolvingBridge(null);
    setSession(null);
    setPhase('idle');
    setStatusMessage('');
    if (activeRoom) {
      await leaveWatchPartyRoom(
        activeRoom.roomCode,
        activeRoom.role === 'host'
      );
    }
  }, [session]);

  // Bekleme veya akis cozumleme sirasinda Geri tusu islemi
  useEffect(() => {
    if (phase === 'idle' || phase === 'playing') return;
    const onBack = () => {
      handleCancelWaiting();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [handleCancelWaiting, phase]);

  const handleJoinRoom = useCallback(async () => {
    const cleanCode = normalizeRoomCode(roomCodeInput);
    if (cleanCode.length !== 6) {
      setErrorMessage('Lütfen 6 haneli oda kodunu eksiksiz girin.');
      return;
    }
    const safeName = setWatchPartyNickname(nickname);
    setNickname(safeName);
    setErrorMessage(null);
    setPhase('waiting_approval');
    setStatusMessage('Odaya bağlanılıyor...');

    try {
      const handle = await requestJoinWatchPartyRoom(cleanCode, safeName, {
        onWaitingHost: (creator) => {
          setHostName(creator);
          setStatusMessage(`${creator} onayı bekleniyor...`);
        },
        onApproved: (approvedSession) => {
          joinHandleRef.current = null;
          setSession(approvedSession);
          resolveApprovedMedia(approvedSession);
        },
        onRejected: (reason) => {
          joinHandleRef.current = null;
          setPhase('idle');
          setStatusMessage('');
          setErrorMessage(reason);
        },
      });
      joinHandleRef.current = handle;
    } catch (err: any) {
      logEvent('WatchPartyScreen', 'join_error', {
        code: cleanCode,
        message: err?.message,
      });
      setPhase('idle');
      setStatusMessage('');
      setErrorMessage(err?.message || 'Odaya bağlanılamadı.');
    }
  }, [nickname, resolveApprovedMedia, roomCodeInput]);

  if (phase === 'playing' && activeStream && session) {
    return (
      <TVVideoPlayer
        movieTitle={session.media.title}
        episodeTitle={session.media.episodeTitle}
        stream={activeStream}
        sources={sources}
        currentSourceIndex={currentSourceIndex}
        watchPartyMedia={session.media}
        initialWatchPartySession={session}
        onClose={handleExitPlayer}
        onWatchPartyExit={handleExitPlayer}
        onSwitchSource={(src, idx) => {
          setActiveStream(null);
          resolveApprovedMedia(session, idx);
        }}
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Baslik */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.pageTitle}>Birlikte İzle</Text>
            <Text style={styles.pageSubtitle}>
              Farklı şehirlerden aynı filmi ve diziyi senkronize izleyin
            </Text>
          </View>
          <View style={styles.securityBadge}>
            <View style={styles.securityDot} />
            <Text style={styles.securityText}>Bekleme Odası Korumalı</Text>
          </View>
        </View>

        {phase === 'waiting_approval' || phase === 'resolving_stream' ? (
          <View style={styles.waitingCard}>
            <ActivityIndicator size="large" color="#E50914" />
            <Text style={styles.waitingTitle}>
              {phase === 'waiting_approval'
                ? 'Oda Onayı Bekleniyor'
                : 'Akış Hazırlanıyor'}
            </Text>
            <Text style={styles.waitingSubtitle}>{statusMessage}</Text>
            <View style={styles.waitingCodePill}>
              <Text style={styles.waitingCodeText}>
                Oda: {formatRoomCode(roomCodeInput)}
                {hostName ? `  •  Kurucu: ${hostName}` : ''}
              </Text>
            </View>
            <Pressable
              focusable={true}
              hasTVPreferredFocus={true}
              android_disableSound={true}
              nextFocusLeft={sidebarFocusTag}
              onPress={handleCancelWaiting}
              style={({ focused }) => [
                styles.cancelButton,
                focused && styles.cancelButtonFocused,
              ]}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.cancelButtonText,
                    focused && styles.cancelButtonTextFocused,
                  ]}
                >
                  İptal Et
                </Text>
              )}
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.cardsGrid}>
              {/* Kart 1: Takma Ad */}
              <View style={styles.panelCard}>
                <Text style={styles.cardLabel}>GÖRÜNEN ADINIZ</Text>
                <Pressable
                  focusable={true}
                  android_disableSound={true}
                  nextFocusLeft={sidebarFocusTag}
                  onPress={() => nicknameInputRef.current?.focus()}
                  style={({ focused }) => [
                    styles.inputBox,
                    focused && styles.inputBoxFocused,
                  ]}
                >
                  <TextInput
                    ref={nicknameInputRef}
                    value={nickname}
                    onChangeText={handleNicknameChange}
                    placeholder="Örn: İzleyici"
                    placeholderTextColor="#6E7482"
                    maxLength={20}
                    returnKeyType="done"
                    showSoftInputOnFocus={true}
                    style={styles.textInput}
                  />
                </Pressable>
                <View style={styles.chipsRow}>
                  {QUICK_NICKNAMES.map((preset) => (
                    <Pressable
                      key={preset}
                      focusable={true}
                      android_disableSound={true}
                      onPress={() => handleNicknameChange(preset)}
                      style={({ focused }) => [
                        styles.nickChip,
                        nickname === preset && styles.nickChipActive,
                        focused && styles.nickChipFocused,
                      ]}
                    >
                      {({ focused }) => (
                        <Text
                          style={[
                            styles.nickChipText,
                            focused && styles.nickChipTextFocused,
                          ]}
                        >
                          {preset}
                        </Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Kart 2: 6 Haneli Kod ile Katil */}
              <View style={styles.panelCard}>
                <Text style={styles.cardLabel}>ODA KODUYLA KATIL</Text>
                <View style={styles.joinRow}>
                  <Pressable
                    focusable={true}
                    hasTVPreferredFocus={true}
                    android_disableSound={true}
                    nextFocusLeft={sidebarFocusTag}
                    onPress={() => codeInputRef.current?.focus()}
                    style={({ focused }) => [
                      styles.codeInputBox,
                      focused && styles.inputBoxFocused,
                    ]}
                  >
                    <TextInput
                      ref={codeInputRef}
                      value={formatRoomCode(roomCodeInput)}
                      onChangeText={handleRoomCodeChange}
                      onSubmitEditing={handleJoinRoom}
                      placeholder="Örn: K7P-4M9"
                      placeholderTextColor="#6E7482"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={7}
                      returnKeyType="go"
                      showSoftInputOnFocus={true}
                      style={styles.codeInput}
                    />
                  </Pressable>

                  <Pressable
                    focusable={true}
                    android_disableSound={true}
                    onPress={handleJoinRoom}
                    style={({ focused }) => [
                      styles.joinButton,
                      focused && styles.joinButtonFocused,
                    ]}
                  >
                    {({ focused }) => (
                      <>
                        <TVPlayerIcon
                          name="watchParty"
                          color={focused ? '#0B0C10' : '#FFFFFF'}
                          size={17}
                        />
                        <Text
                          style={[
                            styles.joinButtonText,
                            focused && styles.joinButtonTextFocused,
                          ]}
                        >
                          Odaya Katıl
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>

                {errorMessage ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorBannerText}>{errorMessage}</Text>
                  </View>
                ) : (
                  <Text style={styles.helperText}>
                    Oda kodu en fazla 6 harf ve rakamdan oluşur. Katılma isteğiniz
                    oda sahibine onay için iletilir.
                  </Text>
                )}
              </View>
            </View>

            {/* Nasil Oda Kurulur Bilgilendirme Alani */}
            <View style={styles.guideBox}>
              <Text style={styles.guideTitle}>Nasıl Oda Kurulur?</Text>
              <Text style={styles.guideLine}>
                1. İzlemek istediğiniz herhangi bir filmi veya diziyi açın.
              </Text>
              <Text style={styles.guideLine}>
                2. Detay sayfasında veya video oynatıcının altındaki{' '}
                <Text style={styles.guideHighlight}>Birlikte İzle</Text>{' '}
                butonuna basın.
              </Text>
              <Text style={styles.guideLine}>
                3. Ekranda oluşan 6 haneli kodu paylaşın; arkadaşınız katılmak
                istediğinde kumandanızla{' '}
                <Text style={styles.guideHighlight}>Kabul Et</Text> deyin. İki
                taraf da oynatma ve sarma kontrolüne sahip olur.
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      {resolvingBridge && session && (
        <View style={styles.bridgeOverlay}>
          <StreamResolverBridge
            embedUrl={resolvingBridge.embedUrl}
            refererUrl={resolvingBridge.refererUrl}
            sourceName={resolvingBridge.sourceName}
            onResolved={(stream) => {
              setResolvingBridge(null);
              setActiveStream(stream);
              setPhase('playing');
            }}
            onError={(errMsg) => {
              setResolvingBridge(null);
              setErrorMessage(errMsg);
              setPhase('idle');
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingLeft: 64,
  },
  scrollContent: {
    paddingLeft: 36,
    paddingRight: 44,
    paddingTop: 28,
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  pageTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  pageSubtitle: {
    color: '#9BA0AE',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 16,
  },
  securityDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E50914',
  },
  securityText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '700',
  },
  cardsGrid: {
    gap: 16,
  },
  panelCard: {
    backgroundColor: '#111218',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  cardLabel: {
    color: '#8E929F',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 10,
  },
  inputBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingHorizontal: 14,
    height: 46,
    justifyContent: 'center',
  },
  inputBoxFocused: {
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  textInput: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    padding: 0,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  nickChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
  },
  nickChipActive: {
    backgroundColor: 'rgba(229, 9, 20, 0.28)',
  },
  nickChipFocused: {
    backgroundColor: '#FFFFFF',
  },
  nickChipText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '700',
  },
  nickChipTextFocused: {
    color: '#0B0C10',
    fontWeight: '800',
  },
  joinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  codeInputBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingHorizontal: 16,
    height: 48,
    justifyContent: 'center',
  },
  codeInput: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 3,
    padding: 0,
  },
  joinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E50914',
    paddingHorizontal: 22,
    height: 48,
    borderRadius: 24,
  },
  joinButtonFocused: {
    backgroundColor: '#FFFFFF',
  },
  joinButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  joinButtonTextFocused: {
    color: '#0B0C10',
  },
  helperText: {
    color: '#8E929F',
    fontSize: 12.5,
    marginTop: 10,
  },
  errorBanner: {
    marginTop: 10,
    backgroundColor: 'rgba(229, 9, 20, 0.16)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorBannerText: {
    color: '#FF7B7B',
    fontSize: 13,
    fontWeight: '700',
  },
  guideBox: {
    marginTop: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    padding: 18,
    gap: 6,
  },
  guideTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  guideLine: {
    color: '#9BA0AE',
    fontSize: 13,
    lineHeight: 19,
  },
  guideHighlight: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  waitingCard: {
    backgroundColor: '#111218',
    borderRadius: 14,
    padding: 36,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  waitingTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    marginTop: 16,
  },
  waitingSubtitle: {
    color: '#B8BBC6',
    fontSize: 14.5,
    marginTop: 6,
  },
  waitingCodePill: {
    marginTop: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  waitingCodeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelButton: {
    marginTop: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 24,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonFocused: {
    backgroundColor: '#FFFFFF',
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  cancelButtonTextFocused: {
    color: '#0B0C10',
  },
  bridgeOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0,
  },
});
