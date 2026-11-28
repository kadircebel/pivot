import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Dimensions,
  findNodeHandle,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TVFocusGuideView,
  useTVEventHandler,
  View,
} from 'react-native';
import Video, { SelectedTrack, SelectedTrackType } from 'react-native-video';
import { VideoSourceOption } from '../core/interfaces/IMovieSourceProvider';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { logError, logEvent } from '../services/appLogger';
import {
  ExtractedStream,
  formatTime,
  parseVtt,
  resolveSubtitleNameAndLanguage,
  SubtitleCue,
} from '../services/streamExtractor';
import {
  ActiveWatchPartySession,
  approveJoinRequest,
  createWatchPartyRoom,
  formatRoomCode,
  getWatchPartyNickname,
  leaveWatchPartyRoom,
  rejectJoinRequest,
  sendPlaybackSync,
  setMemberReady,
  setRoomLocked,
  subscribeToRoom,
  WatchPartyMediaPayload,
  WatchPartyRoomSnapshot,
} from '../services/watchPartyService';
import { PlayerIconName, TVPlayerIcon } from './TVPlayerIcons';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SCREEN_RATIO = SCREEN_WIDTH / SCREEN_HEIGHT;
const DRAWER_WIDTH = 376;

interface SubtitleItem {
  index: number;
  title: string;
  language?: string;
  uri?: string;
}

interface TVVideoPlayerProps {
  movieTitle: string;
  episodeTitle?: string;
  stream: ExtractedStream;
  sources: VideoSourceOption[];
  currentSourceIndex: number;
  onClose: () => void;
  onSwitchSource: (source: VideoSourceOption, index: number) => void;
  hasNextEpisode?: boolean;
  onNextEpisode?: () => void;
  watchPartyMedia?: WatchPartyMediaPayload;
  initialWatchPartySession?: ActiveWatchPartySession | null;
  onWatchPartyExit?: () => void;
}

type AspectRatioMode = 'contain' | 'cover' | 'zoom' | 'stretch';
type DrawerType = 'audio' | 'subtitle' | 'sources' | 'aspect' | 'watchParty' | null;
type ControlId =
  | 'back'
  | 'scrubber'
  | 'play'
  | 'audio'
  | 'subtitle'
  | 'aspect'
  | 'sources'
  | 'nextEp'
  | 'watchParty';

interface TVControlButtonProps {
  id: ControlId;
  title: string;
  icon: PlayerIconName;
  active?: boolean;
  featured?: boolean;
  disabled?: boolean;
  hasPreferredFocus?: boolean;
  buttonRef?: React.Ref<any>;
  nextFocusLeft?: number;
  nextFocusRight?: number;
  nextFocusUp?: number;
  nextFocusDown?: number;
  onLayout?: () => void;
  onFocusId: (id: ControlId) => void;
  onPress: () => void;
}

/**
 * Netflix / Prime Video stili monokrom ikonlu kumanda kontrol butonu (sifir elevation)
 */
const TVControlButton: React.FC<TVControlButtonProps> = React.memo(
  ({
    id,
    title,
    icon,
    active,
    featured,
    disabled,
    hasPreferredFocus,
    buttonRef,
    nextFocusLeft,
    nextFocusRight,
    nextFocusUp,
    nextFocusDown,
    onLayout,
    onFocusId,
    onPress,
  }) => {
    const [focused, setFocused] = useState(false);
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const handleFocus = useCallback(() => {
      setFocused(true);
      Animated.timing(scaleAnim, {
        toValue: 1.07,
        duration: 110,
        useNativeDriver: true,
      }).start();
      onFocusId(id);
    }, [id, onFocusId, scaleAnim]);

    const handleBlur = useCallback(() => {
      setFocused(false);
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    const fgColor = focused ? '#0B0C10' : '#FFFFFF';

    return (
      <Pressable
        ref={buttonRef}
        focusable={!disabled}
        hasTVPreferredFocus={!disabled && hasPreferredFocus}
        android_disableSound={true}
        nextFocusLeft={nextFocusLeft}
        nextFocusRight={nextFocusRight}
        nextFocusUp={nextFocusUp}
        nextFocusDown={nextFocusDown}
        onLayout={onLayout}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={onPress}
        style={styles.controlButtonWrapper}
      >
        <Animated.View
          style={[
            styles.controlButton,
            featured ? styles.controlButtonFeatured : styles.controlButtonNormal,
            focused && styles.controlButtonFocused,
            { transform: [{ scale: scaleAnim }] },
          ]}
        >
          <TVPlayerIcon name={icon} color={fgColor} size={featured ? 18 : 16} />
          <Text
            style={[
              styles.controlButtonText,
              featured && styles.controlButtonTextFeatured,
              focused && styles.controlButtonTextFocused,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {active ? (
            <View
              style={[
                styles.controlActiveDot,
                focused && styles.controlActiveDotFocused,
              ]}
            />
          ) : null}
        </Animated.View>
      </Pressable>
    );
  }
);

interface DrawerItemProps {
  title: string;
  subtitle?: string;
  active?: boolean;
  hasPreferredFocus?: boolean;
  onPress: () => void;
}

/**
 * Netflix tarzi sag cekmece secenek satiri (#111218 uyumlu, #E50914 aktif serit)
 */
const DrawerItem: React.FC<DrawerItemProps> = React.memo(
  ({ title, subtitle, active, hasPreferredFocus, onPress }) => {
    const [focused, setFocused] = useState(false);
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const handleFocus = useCallback(() => {
      setFocused(true);
      Animated.timing(scaleAnim, {
        toValue: 1.03,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    const handleBlur = useCallback(() => {
      setFocused(false);
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    return (
      <Pressable
        focusable={true}
        hasTVPreferredFocus={hasPreferredFocus}
        android_disableSound={true}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={onPress}
        style={styles.drawerItemWrapper}
      >
        <Animated.View
          style={[
            styles.drawerItem,
            focused
              ? styles.drawerItemFocused
              : active
              ? styles.drawerItemActive
              : styles.drawerItemNormal,
            { transform: [{ scale: scaleAnim }] },
          ]}
        >
          {active ? (
            <View
              style={[
                styles.drawerActiveAccent,
                focused && styles.drawerActiveAccentFocused,
              ]}
            />
          ) : null}
          <View style={styles.drawerItemLeft}>
            <Text
              style={[
                styles.drawerItemTitle,
                focused && styles.drawerItemTextFocused,
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={[
                  styles.drawerItemSubtitle,
                  focused && styles.drawerItemSubtitleFocused,
                ]}
                numberOfLines={2}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {active ? (
            <View style={styles.drawerCheckWrap}>
              <TVPlayerIcon
                name="check"
                color={focused ? '#0B0C10' : '#E50914'}
                size={16}
              />
            </View>
          ) : null}
        </Animated.View>
      </Pressable>
    );
  }
);

interface ErrorButtonProps {
  buttonRef?: React.Ref<any>;
  title: string;
  icon: PlayerIconName;
  isPrimary?: boolean;
  hasPreferredFocus?: boolean;
  onPress: () => void;
}

const ErrorButton: React.FC<ErrorButtonProps> = React.memo(
  ({ buttonRef, title, icon, isPrimary, hasPreferredFocus, onPress }) => {
    const [focused, setFocused] = useState(false);
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const handleFocus = useCallback(() => {
      setFocused(true);
      Animated.timing(scaleAnim, {
        toValue: 1.06,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    const handleBlur = useCallback(() => {
      setFocused(false);
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    const fgColor = focused && !isPrimary ? '#0B0C10' : '#FFFFFF';

    return (
      <Pressable
        ref={buttonRef}
        focusable={true}
        hasTVPreferredFocus={hasPreferredFocus}
        android_disableSound={true}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={onPress}
        style={styles.errorButtonWrapper}
      >
        <Animated.View
          style={[
            styles.errorButton,
            isPrimary ? styles.errorButtonPrimary : styles.errorButtonSecondary,
            focused &&
              (isPrimary
                ? styles.errorButtonPrimaryFocused
                : styles.errorButtonSecondaryFocused),
            { transform: [{ scale: scaleAnim }] },
          ]}
        >
          <TVPlayerIcon name={icon} color={fgColor} size={17} />
          <Text
            style={[
              styles.errorButtonText,
              focused && !isPrimary && styles.errorButtonTextFocusedDark,
            ]}
          >
            {title}
          </Text>
        </Animated.View>
      </Pressable>
    );
  }
);

export const TVVideoPlayer: React.FC<TVVideoPlayerProps> = ({
  movieTitle,
  episodeTitle,
  stream,
  sources,
  currentSourceIndex,
  onClose,
  onSwitchSource,
  hasNextEpisode,
  onNextEpisode,
  watchPartyMedia,
  initialWatchPartySession,
  onWatchPartyExit,
}) => {
  const [paused, setPaused] = useState(() => Boolean(initialWatchPartySession));
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Ref tabanli zaman/durum izleme: kontroller gizliyken 1 Hz tam agac re-render'ini sifirlar
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const controlsVisibleRef = useRef(true);
  const pausedRef = useRef(Boolean(initialWatchPartySession));
  const bufferingRef = useRef(true);
  const hasLoadedRef = useRef(false);

  // Birlikte Izle (Watch Party) canli senkron durumu
  const [wpSession, setWpSession] = useState<ActiveWatchPartySession | null>(
    initialWatchPartySession || null
  );
  const [wpRoomState, setWpRoomState] = useState<WatchPartyRoomSnapshot | null>(
    null
  );
  const [wpBusy, setWpBusy] = useState<boolean>(false);
  const wpSessionRef = useRef<ActiveWatchPartySession | null>(
    initialWatchPartySession || null
  );
  const wpReadySentRef = useRef<boolean>(false);
  const lastProcessedSyncTsRef = useRef<number>(0);
  const lastProcessedSeqRef = useRef<number>(0);

  useEffect(() => {
    wpSessionRef.current = wpSession;
  }, [wpSession]);

  // En-boy goruntu orani: Varsayilan 16:9 Tam Ekran 'cover'
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('cover');
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number;
    height: number;
  }>({
    width: 1920,
    height: 1080,
  });

  // Kontrol paneli gorunurlugu (acilis + etkilesimde yumusak fade)
  const [controlsVisible, setControlsVisible] = useState(true);
  const controlsOpacity = useRef(new Animated.Value(1)).current;
  const controlsTimeoutRef = useRef<any>(null);

  // Hizli HUD bildirim hapı
  const [hudMessage, setHudMessage] = useState<string | null>(null);
  const hudTimeoutRef = useRef<any>(null);
  const hudAnim = useRef(new Animated.Value(0)).current;

  // Netflix tarzi sag yan cekmece
  const [drawerType, setDrawerType] = useState<DrawerType>(null);
  const drawerAnim = useRef(new Animated.Value(DRAWER_WIDTH)).current;
  const drawerClosingRef = useRef(false);

  // Odak yonetimi
  const [preferredFocusKey, setPreferredFocusKey] = useState<ControlId>('play');
  const [focusEpoch, setFocusEpoch] = useState<number>(0);
  const lastOpenedDrawerRef = useRef<DrawerType>(null);

  // Odaklanabilir Netflix tarzi ilerleme cubugu (Scrubber) durumu
  const [scrubberFocused, setScrubberFocused] = useState(false);
  const scrubberFocusedRef = useRef(false);
  const [scrubberTag, setScrubberTag] = useState<number | undefined>(undefined);
  const [backTag, setBackTag] = useState<number | undefined>(undefined);
  const [playTag, setPlayTag] = useState<number | undefined>(undefined);
  const [audioTag, setAudioTag] = useState<number | undefined>(undefined);
  const [scrubDelta, setScrubDelta] = useState<number>(0);

  // Akilli ve 350ms debounced sarma yonetimi (hizlanan adim + basili tutma destegi)
  const pendingSeekTargetRef = useRef<number | null>(null);
  const seekDebounceTimeoutRef = useRef<any>(null);
  const accumulatedSeekDeltaRef = useRef<number>(0);
  const rapidSeekCountRef = useRef<number>(0);
  const lastSeekTimeRef = useRef<number>(0);
  const lastSeekDirRef = useRef<number>(0);
  const scrubRepeatIntervalRef = useRef<any>(null);

  // Sabit kontrol ref nesnesi (render basina yeniden yaratilmaz)
  const controlRefs = useRef<Record<ControlId, React.RefObject<any>>>({
    back: React.createRef<any>(),
    scrubber: React.createRef<any>(),
    play: React.createRef<any>(),
    audio: React.createRef<any>(),
    subtitle: React.createRef<any>(),
    aspect: React.createRef<any>(),
    sources: React.createRef<any>(),
    nextEp: React.createRef<any>(),
    watchParty: React.createRef<any>(),
  }).current;

  const errorSwitchRef = useRef<any>(null);
  const errorCloseRef = useRef<any>(null);

  useEffect(() => {
    if (errorMsg) {
      const timer = setTimeout(() => {
        if (sources.length > 1 && errorSwitchRef.current) {
          errorSwitchRef.current.requestTVFocus?.();
          errorSwitchRef.current.focus?.();
        } else if (errorCloseRef.current) {
          errorCloseRef.current.requestTVFocus?.();
          errorCloseRef.current.focus?.();
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [errorMsg, sources.length]);

  // Ses / Dublaj Kanallari (kullanici secmedikce undefined -> ExoPlayer baslangic re-eval yapmaz)
  const [availableAudio, setAvailableAudio] = useState<
    { index: number; title: string; language: string }[]
  >([]);
  const [selectedAudio, setSelectedAudio] = useState<SelectedTrack | undefined>(
    undefined
  );
  const [activeAudioLabel, setActiveAudioLabel] = useState('Varsayılan Ses');

  // Altyazi Kanallari ve Native VTT Motoru (Turkce daima 1. sirada)
  const [availableSubs, setAvailableSubs] = useState<SubtitleItem[]>(() => {
    if (stream.subtitles && stream.subtitles.length > 0) {
      const items: SubtitleItem[] = stream.subtitles.map((s, idx) => {
        let title = s.title;
        let lang = s.language || '';
        if (
          !title ||
          title.startsWith('Altyazı') ||
          title.startsWith('Track') ||
          title === 'Türkçe' ||
          title === 'English'
        ) {
          const detected = resolveSubtitleNameAndLanguage(
            s.title || '',
            s.language || '',
            s.uri || '',
            idx
          );
          title = detected.title;
          lang = detected.language;
        }
        return {
          index: idx,
          title,
          language: lang,
          uri: s.uri,
        };
      });

      items.sort((a, b) => {
        const aIsTr = a.language === 'tr' || a.title.includes('Türkçe');
        const bIsTr = b.language === 'tr' || b.title.includes('Türkçe');
        if (aIsTr && !bIsTr) return -1;
        if (!aIsTr && bIsTr) return 1;

        const aIsEn = a.language === 'en' || a.title.includes('İngilizce');
        const bIsEn = b.language === 'en' || b.title.includes('İngilizce');
        if (aIsEn && !bIsEn) return -1;
        if (!aIsEn && bIsEn) return 1;

        return a.title.localeCompare(b.title);
      });

      return items;
    }
    return [];
  });
  const [selectedSubItem, setSelectedSubItem] = useState<SubtitleItem | null>(
    null
  );
  const [currentCueText, setCurrentCueText] = useState<string | null>(null);
  const activeCuesRef = useRef<SubtitleCue[]>([]);
  const lastCueTextRef = useRef<string | null>(null);

  const videoRef = useRef<any>(null);

  const stopScrubRepeat = useCallback(() => {
    if (scrubRepeatIntervalRef.current) {
      clearInterval(scrubRepeatIntervalRef.current);
      scrubRepeatIntervalRef.current = null;
    }
  }, []);

  const hideControls = useCallback(() => {
    stopScrubRepeat();
    controlsVisibleRef.current = false;
    scrubberFocusedRef.current = false;
    setScrubberFocused(false);
    setScrubDelta(0);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = null;
    }
    Animated.timing(controlsOpacity, {
      toValue: 0,
      duration: 140,
      useNativeDriver: true,
    }).start(() => {
      if (!controlsVisibleRef.current) {
        setControlsVisible(false);
      }
    });
  }, [controlsOpacity, stopScrubRepeat]);

  const showControlsTemporarily = useCallback(
    (autoHideMs = 4000) => {
      controlsVisibleRef.current = true;
      setCurrentTime(currentTimeRef.current);
      setControlsVisible(true);
      Animated.timing(controlsOpacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();

      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = null;
      }
      if (!pausedRef.current) {
        controlsTimeoutRef.current = setTimeout(() => {
          hideControls();
        }, autoHideMs);
      }
    },
    [controlsOpacity, hideControls]
  );

  useEffect(() => {
    showControlsTemporarily(4000);
    const focusTimer = setTimeout(() => {
      if (controlsVisibleRef.current) {
        controlRefs.play?.current?.requestTVFocus?.();
        controlRefs.play?.current?.focus?.();
      }
    }, 140);
    if (initialWatchPartySession?.role === 'host') {
      triggerHud(
        `Oda: ${formatRoomCode(initialWatchPartySession.roomCode)} • Katılım bekleniyor`
      );
    }
    return () => {
      clearTimeout(focusTimer);
      stopScrubRepeat();
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
      if (seekDebounceTimeoutRef.current)
        clearTimeout(seekDebounceTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (wpSessionRef.current) {
        leaveWatchPartyRoom(
          wpSessionRef.current.roomCode,
          wpSessionRef.current.role === 'host'
        );
      }
    };
  }, []);

  const handleControlFocusId = useCallback((id: ControlId) => {
    setPreferredFocusKey(id);
  }, []);

  // Hizli HUD bildirimi (emojisiz net metin)
  const triggerHud = useCallback(
    (text: string) => {
      if (hudTimeoutRef.current) {
        clearTimeout(hudTimeoutRef.current);
        hudTimeoutRef.current = null;
      }
      setHudMessage(text);
      Animated.timing(hudAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }).start();

      hudTimeoutRef.current = setTimeout(() => {
        Animated.timing(hudAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }).start(() => {
          setHudMessage(null);
          hudTimeoutRef.current = null;
        });
      }, 1150);
    },
    [hudAnim]
  );

  // Birlikte Izle odasi canli dinleyicisi ve Ortak Kontrol senkronu
  useEffect(() => {
    if (!wpSession) {
      setWpRoomState(null);
      wpReadySentRef.current = false;
      return;
    }

    wpReadySentRef.current = wpSession.role === 'host';
    if (hasLoadedRef.current && wpSession.role === 'guest') {
      wpReadySentRef.current = true;
      setMemberReady(wpSession.roomCode, true).catch(() => undefined);
    }

    const unsubscribe = subscribeToRoom(
      wpSession.roomCode,
      wpSession.role === 'host',
      (snap) => {
        setWpRoomState(snap);

        // Oda sahibi: Misafir hazir oldugunda iki tarafi ayni saniyede 00:00'dan baslat
        if (
          wpSession.role === 'host' &&
          snap.playback?.state === 'waiting' &&
          snap.members.length >= 2 &&
          snap.members.every((m) => m.ready)
        ) {
          sendPlaybackSync(wpSession.roomCode, wpSession.myName, {
            state: 'playing',
            position: 0,
            action: 'ready_start',
          }).catch(() => undefined);
        }

        const pb = snap.playback;
        if (!pb) return;

        const isNewEvent =
          pb.updatedAt > lastProcessedSyncTsRef.current ||
          (pb.updatedAt === lastProcessedSyncTsRef.current &&
            pb.seq !== lastProcessedSeqRef.current);
        if (!isNewEvent) return;

        const isFromMe = pb.updatedByUid === wpSession.myUid;
        if (isFromMe && pb.action !== 'ready_start') {
          lastProcessedSyncTsRef.current = pb.updatedAt;
          lastProcessedSeqRef.current = pb.seq;
          return;
        }

        lastProcessedSyncTsRef.current = pb.updatedAt;
        lastProcessedSeqRef.current = pb.seq;

        if (pb.action === 'ready_start') {
          pausedRef.current = false;
          setPaused(false);
          currentTimeRef.current = 0;
          videoRef.current?.seek(0);
          if (controlsVisibleRef.current) setCurrentTime(0);
          triggerHud('Birlikte izleme başladı');
          showControlsTemporarily(3000);
          return;
        }

        if (pb.state === 'paused') {
          pausedRef.current = true;
          setPaused(true);
          if (Math.abs(currentTimeRef.current - pb.position) > 1.5) {
            currentTimeRef.current = pb.position;
            videoRef.current?.seek(pb.position);
          }
          if (controlsVisibleRef.current) setCurrentTime(pb.position);
          triggerHud(`${pb.updatedByName} duraklattı`);
          showControlsTemporarily();
          return;
        }

        if (pb.state === 'playing') {
          const lagSec = Math.max(0, Math.min(3, (Date.now() - pb.updatedAt) / 1000));
          const targetPos = pb.position + lagSec;
          pausedRef.current = false;
          setPaused(false);
          if (
            pb.action === 'seek' ||
            Math.abs(currentTimeRef.current - targetPos) > 2.5
          ) {
            currentTimeRef.current = targetPos;
            videoRef.current?.seek(targetPos);
            if (controlsVisibleRef.current) setCurrentTime(targetPos);
            triggerHud(`${pb.updatedByName}: ${formatTime(targetPos)}`);
          } else {
            triggerHud(`${pb.updatedByName} devam ettirdi`);
          }
          showControlsTemporarily(3000);
        }
      },
      () => {
        setWpSession(null);
        setWpRoomState(null);
        triggerHud('Oda sahibi odadan ayrıldı');
        if (onWatchPartyExit) {
          setTimeout(() => onWatchPartyExit(), 900);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [onWatchPartyExit, showControlsTemporarily, triggerHud, wpSession]);

  const openDrawer = useCallback(
    (type: DrawerType) => {
      drawerClosingRef.current = false;
      scrubberFocusedRef.current = false;
      setScrubberFocused(false);
      lastOpenedDrawerRef.current = type;
      if (type) {
        setPreferredFocusKey(type);
      }
      setDrawerType(type);
      Animated.timing(drawerAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start();
      controlsVisibleRef.current = true;
      setControlsVisible(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = null;
      }
    },
    [drawerAnim]
  );

  const closeDrawer = useCallback(() => {
    if (drawerClosingRef.current) return;
    drawerClosingRef.current = true;
    Animated.timing(drawerAnim, {
      toValue: DRAWER_WIDTH,
      duration: 150,
      useNativeDriver: true,
    }).start(() => {
      drawerClosingRef.current = false;
      const returnTarget: ControlId = lastOpenedDrawerRef.current || 'play';
      setDrawerType(null);
      setPreferredFocusKey(returnTarget);
      setFocusEpoch((prev) => prev + 1);
      showControlsTemporarily(4000);

      setTimeout(() => {
        const refObj = controlRefs[returnTarget] || controlRefs.play;
        refObj?.current?.requestTVFocus?.();
        refObj?.current?.focus?.();
      }, 60);
    });
  }, [controlRefs, drawerAnim, showControlsTemporarily]);

  const handleCreateWatchPartyRoom = useCallback(
    async (maxMembers: number) => {
      if (!watchPartyMedia || wpBusy) return;
      setWpBusy(true);
      try {
        const created = await createWatchPartyRoom(
          watchPartyMedia,
          getWatchPartyNickname(),
          maxMembers
        );
        setWpSession(created);
        triggerHud(`Oda açıldı: ${formatRoomCode(created.roomCode)}`);
      } catch (err: any) {
        logError('WatchParty', 'player_create_error', err);
        triggerHud(err?.message || 'Oda kurulamadı');
      } finally {
        setWpBusy(false);
      }
    },
    [triggerHud, watchPartyMedia, wpBusy]
  );

  const handleLeaveWatchParty = useCallback(async () => {
    const active = wpSessionRef.current;
    if (!active) return;
    setWpSession(null);
    setWpRoomState(null);
    await leaveWatchPartyRoom(active.roomCode, active.role === 'host');
    closeDrawer();
    triggerHud('Odadan ayrılındı');
    if (onWatchPartyExit && active.role === 'guest') {
      onWatchPartyExit();
    }
  }, [closeDrawer, onWatchPartyExit, triggerHud]);

  const handleToggleRoomLock = useCallback(async () => {
    const active = wpSessionRef.current;
    if (!active || active.role !== 'host') return;
    const nextLocked = !(wpRoomState?.gate?.locked ?? active.locked);
    await setRoomLocked(active.roomCode, nextLocked).catch(() => undefined);
    triggerHud(nextLocked ? 'Oda kilitlendi' : 'Oda kilidi açıldı');
  }, [triggerHud, wpRoomState?.gate?.locked]);

  const handleApproveRequest = useCallback(
    async (reqUid: string, reqName: string) => {
      const active = wpSessionRef.current;
      if (!active || active.role !== 'host') return;
      await approveJoinRequest(
        active.roomCode,
        reqUid,
        reqName,
        wpRoomState?.gate?.maxMembers || active.maxMembers,
        wpRoomState?.members.length || 1
      ).catch(() => undefined);
      triggerHud(`${reqName} odaya kabul edildi`);
    },
    [triggerHud, wpRoomState?.gate?.maxMembers, wpRoomState?.members.length]
  );

  const handleRejectRequest = useCallback(
    async (reqUid: string) => {
      const active = wpSessionRef.current;
      if (!active || active.role !== 'host') return;
      await rejectJoinRequest(active.roomCode, reqUid).catch(() => undefined);
    },
    []
  );

  const togglePlayPause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      triggerHud(next ? 'Duraklatıldı' : 'Oynatılıyor');
      if (next) {
        setPreferredFocusKey('play');
        setFocusEpoch((e) => e + 1);
        showControlsTemporarily();
      } else {
        showControlsTemporarily(3000);
      }
      if (wpSessionRef.current) {
        sendPlaybackSync(
          wpSessionRef.current.roomCode,
          wpSessionRef.current.myName,
          {
            state: next ? 'paused' : 'playing',
            position: currentTimeRef.current,
            action: next ? 'pause' : 'play',
          }
        ).catch(() => undefined);
      }
      return next;
    });
  }, [showControlsTemporarily, triggerHud]);

  // Donanimsal Geri Tusu Yonetimi
  useEffect(() => {
    const handleBack = () => {
      if (errorMsg) {
        onClose();
        return true;
      }
      if (drawerType) {
        closeDrawer();
        return true;
      }
      if (controlsVisibleRef.current) {
        hideControls();
        return true;
      }
      onClose();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => sub.remove();
  }, [closeDrawer, drawerType, errorMsg, hideControls, onClose]);

  const getAcceleratedStep = useCallback((dir: 1 | -1) => {
    const now = Date.now();
    if (
      lastSeekDirRef.current === dir &&
      now - lastSeekTimeRef.current < 850
    ) {
      rapidSeekCountRef.current += 1;
    } else {
      rapidSeekCountRef.current = 1;
    }
    lastSeekDirRef.current = dir;
    lastSeekTimeRef.current = now;
    const c = rapidSeekCountRef.current;
    const magnitude = c >= 10 ? 30 : c >= 5 ? 20 : 10;
    return dir * magnitude;
  }, []);

  // Akilli ve 350ms debounced sarma (seek)
  const handleSeek = useCallback(
    (seconds: number) => {
      const baseTime =
        pendingSeekTargetRef.current !== null
          ? pendingSeekTargetRef.current
          : currentTimeRef.current;
      const maxDur = durationRef.current;
      const target =
        maxDur > 0
          ? Math.max(0, Math.min(maxDur, baseTime + seconds))
          : Math.max(0, baseTime + seconds);
      pendingSeekTargetRef.current = target;
      accumulatedSeekDeltaRef.current += seconds;

      currentTimeRef.current = target;
      if (controlsVisibleRef.current) {
        setCurrentTime(target);
        setScrubDelta(accumulatedSeekDeltaRef.current);
      }

      if (activeCuesRef.current.length > 0) {
        const cue = activeCuesRef.current.find(
          (c) => target >= c.start && target <= c.end
        );
        const nextText = cue ? cue.text : null;
        if (nextText !== lastCueTextRef.current) {
          lastCueTextRef.current = nextText;
          setCurrentCueText(nextText);
        }
      }

      const totalDelta = accumulatedSeekDeltaRef.current;
      if (controlsVisibleRef.current) {
        setScrubDelta(totalDelta);
      }
      triggerHud(totalDelta > 0 ? `+${totalDelta} sn` : `${totalDelta} sn`);
      showControlsTemporarily(4500);

      if (seekDebounceTimeoutRef.current) {
        clearTimeout(seekDebounceTimeoutRef.current);
      }
      seekDebounceTimeoutRef.current = setTimeout(() => {
        const finalTarget = pendingSeekTargetRef.current;
        pendingSeekTargetRef.current = null;
        accumulatedSeekDeltaRef.current = 0;
        setScrubDelta(0);
        if (finalTarget !== null) {
          videoRef.current?.seek(finalTarget);
          if (wpSessionRef.current) {
            sendPlaybackSync(
              wpSessionRef.current.roomCode,
              wpSessionRef.current.myName,
              {
                state: pausedRef.current ? 'paused' : 'playing',
                position: finalTarget,
                action: 'seek',
              }
            ).catch(() => undefined);
          }
        }
      }, 350);
    },
    [showControlsTemporarily, triggerHud]
  );

  const handleScrubberLayout = useCallback(() => {
    const tag = findNodeHandle(controlRefs.scrubber.current);
    if (tag && tag !== scrubberTag) {
      setScrubberTag(tag);
    }
  }, [controlRefs, scrubberTag]);

  const handleBackLayout = useCallback(() => {
    const tag = findNodeHandle(controlRefs.back.current);
    if (tag && tag !== backTag) {
      setBackTag(tag);
    }
  }, [backTag, controlRefs]);

  const handlePlayLayout = useCallback(() => {
    const tag = findNodeHandle(controlRefs.play.current);
    if (tag && tag !== playTag) {
      setPlayTag(tag);
    }
  }, [controlRefs, playTag]);

  const handleAudioLayout = useCallback(() => {
    const tag = findNodeHandle(controlRefs.audio.current);
    if (tag && tag !== audioTag) {
      setAudioTag(tag);
    }
  }, [audioTag, controlRefs]);

  const handleScrubberFocus = useCallback(() => {
    scrubberFocusedRef.current = true;
    setScrubberFocused(true);
    setPreferredFocusKey('scrubber');
    const tag = findNodeHandle(controlRefs.scrubber.current);
    if (tag) {
      setScrubberTag(tag);
    }
    showControlsTemporarily(4500);
  }, [controlRefs, showControlsTemporarily]);

  const handleScrubberBlur = useCallback(() => {
    stopScrubRepeat();
    scrubberFocusedRef.current = false;
    setScrubberFocused(false);
  }, [stopScrubRepeat]);

  const handleScrubberPress = useCallback(() => {
    if (pendingSeekTargetRef.current !== null) {
      if (seekDebounceTimeoutRef.current) {
        clearTimeout(seekDebounceTimeoutRef.current);
        seekDebounceTimeoutRef.current = null;
      }
      const finalTarget = pendingSeekTargetRef.current;
      pendingSeekTargetRef.current = null;
      accumulatedSeekDeltaRef.current = 0;
      setScrubDelta(0);
      videoRef.current?.seek(finalTarget);
      if (wpSessionRef.current) {
        sendPlaybackSync(
          wpSessionRef.current.roomCode,
          wpSessionRef.current.myName,
          {
            state: pausedRef.current ? 'paused' : 'playing',
            position: finalTarget,
            action: 'seek',
          }
        ).catch(() => undefined);
      }
      showControlsTemporarily(4000);
      return;
    }
    togglePlayPause();
  }, [showControlsTemporarily, togglePlayPause]);

  // TV Kumandasi D-Pad Olaylari
  const handleTVRemoteEvent = useCallback(
    (evt: any) => {
      if (errorMsg) {
        stopScrubRepeat();
        return;
      }

      const eventType = evt?.eventType;
      const action = evt?.eventKeyAction;

      // Basili tutarak hizli sarma (longLeft / longRight)
      if (
        (eventType === 'longLeft' || eventType === 'longRight') &&
        !drawerType &&
        (!controlsVisibleRef.current || scrubberFocusedRef.current)
      ) {
        const dir: 1 | -1 = eventType === 'longRight' ? 1 : -1;
        if (action === 0) {
          if (!controlsVisibleRef.current) {
            setPreferredFocusKey('scrubber');
            setFocusEpoch((e) => e + 1);
          }
          if (!scrubRepeatIntervalRef.current) {
            handleSeek(dir * 15);
            scrubRepeatIntervalRef.current = setInterval(() => {
              handleSeek(dir * 15);
            }, 160);
          }
        } else if (action === 1) {
          stopScrubRepeat();
        }
        return;
      }

      // Android TV'de useTVEventHandler varsayilan olarak ACTION_UP (1) gonderir;
      // hem DOWN (0) hem UP (1) gonderen cihazlarda cift tetiklenmeyi onlemek icin yalnizca ACTION_UP (1) veya -1 islenir
      if (action !== undefined && action !== -1 && action !== 1) {
        return;
      }

      stopScrubRepeat();

      if (drawerType) {
        if (eventType === 'left') {
          closeDrawer();
        }
        return;
      }

      if (!controlsVisibleRef.current) {
        // Not: 'select' (OK) tusu odakli backgroundFocusCatcher.onPress ile zaten calisir; burada tekrar cagrilmaz
        if (eventType === 'playPause') {
          togglePlayPause();
          return;
        }
        if (eventType === 'left' || eventType === 'right') {
          const dir: 1 | -1 = eventType === 'right' ? 1 : -1;
          setPreferredFocusKey('scrubber');
          setFocusEpoch((e) => e + 1);
          handleSeek(getAcceleratedStep(dir));
          return;
        }
        if (eventType === 'up' || eventType === 'down') {
          setPreferredFocusKey('play');
          setFocusEpoch((e) => e + 1);
          showControlsTemporarily(4000);
          setTimeout(() => {
            if (controlsVisibleRef.current && !drawerType) {
              controlRefs.play?.current?.requestTVFocus?.();
              controlRefs.play?.current?.focus?.();
            }
          }, 80);
          return;
        }
      } else {
        if (eventType === 'playPause') {
          togglePlayPause();
          return;
        }
        if (
          scrubberFocusedRef.current &&
          (eventType === 'left' || eventType === 'right')
        ) {
          const dir: 1 | -1 = eventType === 'right' ? 1 : -1;
          handleSeek(getAcceleratedStep(dir));
          return;
        }
        showControlsTemporarily(4000);
      }
    },
    [
      closeDrawer,
      controlRefs,
      drawerType,
      errorMsg,
      getAcceleratedStep,
      handleSeek,
      showControlsTemporarily,
      stopScrubRepeat,
      togglePlayPause,
    ]
  );

  useTVEventHandler(handleTVRemoteEvent);

  const handleLoad = useCallback(
    (data: any) => {
      hasLoadedRef.current = true;
      const loadedDuration = data.duration || 0;
      durationRef.current = loadedDuration;
      setDuration(loadedDuration);
      bufferingRef.current = false;
      setBuffering(false);

      if (wpSessionRef.current && !wpReadySentRef.current) {
        wpReadySentRef.current = true;
        setMemberReady(wpSessionRef.current.roomCode, true).catch(() => undefined);
      }

      if (
        data?.naturalSize &&
        data.naturalSize.width > 0 &&
        data.naturalSize.height > 0
      ) {
        setVideoDimensions({
          width: data.naturalSize.width,
          height: data.naturalSize.height,
        });
      }
      logEvent('Player', 'load_ok', {
        title: movieTitle,
        width: data?.naturalSize?.width,
        height: data?.naturalSize?.height,
        duration: Math.round(loadedDuration),
      });

      if (data.audioTracks && Array.isArray(data.audioTracks)) {
        const total = data.audioTracks.length;
        const tracks = data.audioTracks.map((t: any, idx: number) => {
          let title = (t.title || t.name || '').trim();
          const lang = (t.language || '').toLowerCase();
          const isGenericName =
            !title || /^(ses parçası|track|audio|und)[\s_-]*\d*$/i.test(title);

          if (isGenericName) {
            if (lang.includes('tr') || lang.includes('tur')) {
              title = 'Türkçe Dublaj';
            } else if (lang.includes('en') || lang.includes('eng')) {
              title = 'Orijinal Ses (İngilizce)';
            } else if (total > 1) {
              if (idx === 0) title = 'Türkçe Dublaj';
              else if (idx === 1) title = 'Orijinal Ses (İngilizce)';
              else title = `Ses Parçası ${idx + 1}`;
            } else {
              title = 'Varsayılan Ses';
            }
          }

          return {
            index: t.index !== undefined ? t.index : idx,
            title,
            language: t.language || (idx === 0 ? 'tr' : 'en'),
          };
        });
        setAvailableAudio(tracks);

        const trTrack = tracks.find(
          (t: any) =>
            t.title.includes('Türkçe') ||
            t.language.toLowerCase().includes('tr')
        );
        if (trTrack) {
          setActiveAudioLabel(trTrack.title);
        } else if (tracks.length > 0) {
          setActiveAudioLabel(tracks[0].title);
        }
      }

      if (
        (!stream.subtitles || stream.subtitles.length === 0) &&
        data.textTracks &&
        Array.isArray(data.textTracks) &&
        data.textTracks.length > 0
      ) {
        const loadedTracks: SubtitleItem[] = data.textTracks.map(
          (t: any, idx: number) => ({
            index: t.index !== undefined ? t.index : idx,
            title:
              t.title ||
              t.name ||
              (t.language ? t.language.toUpperCase() : `Altyazı ${idx + 1}`),
            language: t.language || '',
          })
        );
        setAvailableSubs(loadedTracks);
      }
    },
    [movieTitle, stream.subtitles]
  );

  const handleTextTracks = useCallback(
    (data: any) => {
      if (stream.subtitles && stream.subtitles.length > 0) return;

      const raw = data?.textTracks;
      if (Array.isArray(raw) && raw.length > 0) {
        const tracks: SubtitleItem[] = raw.map((t: any, idx: number) => ({
          index: t.index !== undefined ? t.index : idx,
          title:
            t.title ||
            t.name ||
            (t.language ? t.language.toUpperCase() : `Altyazı ${idx + 1}`),
          language: t.language || '',
        }));
        setAvailableSubs(tracks);
      }
    },
    [stream.subtitles]
  );

  // Yalnizca kontroller acikken UI zamanini guncelle; tam ekran izlemede 0 re-render
  const handleProgress = useCallback((data: any) => {
    if (pendingSeekTargetRef.current !== null) {
      return;
    }
    const time = data.currentTime;
    currentTimeRef.current = time;

    if (controlsVisibleRef.current) {
      setCurrentTime(time);
    }

    if (activeCuesRef.current.length > 0) {
      const cue = activeCuesRef.current.find(
        (c) => time >= c.start && time <= c.end
      );
      const nextText = cue ? cue.text : null;
      if (nextText !== lastCueTextRef.current) {
        lastCueTextRef.current = nextText;
        setCurrentCueText(nextText);
      }
    } else if (lastCueTextRef.current !== null) {
      lastCueTextRef.current = null;
      setCurrentCueText(null);
    }
  }, []);

  const handleSelectAudio = useCallback(
    (track: { index: number; title: string; language: string }) => {
      setSelectedAudio({ type: SelectedTrackType.INDEX, value: track.index });
      setActiveAudioLabel(track.title);
      closeDrawer();
      triggerHud(track.title);
    },
    [closeDrawer, triggerHud]
  );

  const loadSubtitles = useCallback(
    async (sub: SubtitleItem) => {
      if (!sub.uri) {
        activeCuesRef.current = [];
        lastCueTextRef.current = null;
        setCurrentCueText(null);
        return;
      }
      try {
        const defaultBaseReferer = `${ProviderRegistry.getActiveProvider().baseUrl}/`;
        const subReferer = stream.headers?.Referer || defaultBaseReferer;
        let res = await fetch(sub.uri, {
          headers: {
            Referer: subReferer,
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (!res.ok && subReferer !== defaultBaseReferer) {
          res = await fetch(sub.uri, {
            headers: {
              Referer: defaultBaseReferer,
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
          });
        }
        if (!res.ok) {
          logError('Player', 'subtitle_http_error', undefined, {
            uri: sub.uri,
            status: res.status,
          });
          return;
        }
        const text = await res.text();
        const cues = parseVtt(text);
        activeCuesRef.current = cues;
        const now = currentTimeRef.current;
        const current = cues.find((c) => now >= c.start && now <= c.end);
        const nextText = current ? current.text : null;
        lastCueTextRef.current = nextText;
        setCurrentCueText(nextText);
      } catch (err) {
        logError('Player', 'subtitle_fetch_error', err, { uri: sub.uri });
        console.warn('Altyazı indirme hatası:', err);
      }
    },
    [stream.headers]
  );

  const handleSelectSubtitle = useCallback(
    (sub: SubtitleItem | null) => {
      if (!sub) {
        setSelectedSubItem(null);
        activeCuesRef.current = [];
        lastCueTextRef.current = null;
        setCurrentCueText(null);
        triggerHud('Altyazı Kapatıldı');
      } else {
        setSelectedSubItem(sub);
        triggerHud(sub.title);
        loadSubtitles(sub);
      }
      closeDrawer();
    },
    [closeDrawer, loadSubtitles, triggerHud]
  );

  const handleSelectAspectRatio = useCallback(
    (mode: AspectRatioMode) => {
      setAspectRatio(mode);
      closeDrawer();
      const labels: Record<AspectRatioMode, string> = {
        cover: '16:9 Tam Ekran',
        zoom: '21:9 Yakınlaştır',
        stretch: '16:9 Uzat',
        contain: 'Orijinal Oran',
      };
      triggerHud(labels[mode]);
    },
    [closeDrawer, triggerHud]
  );

  const progressRatio =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const remainingTime = Math.max(0, duration - currentTime);

  const isHls =
    stream.streamType === 'm3u8' ||
    stream.streamUrl.includes('.m3u8') ||
    stream.streamUrl.includes('.txt') ||
    stream.streamUrl.includes('m3u8') ||
    stream.streamUrl.includes('/hls/') ||
    stream.streamUrl.includes('/list/');

  // AGENTS.md Bolum 7.2: 2GB RAM TV kutusu icin sabit tampon ayarlari
  const videoBufferConfig = useMemo(
    () => ({
      minBufferMs: 15000,
      maxBufferMs: 45000,
      bufferForPlaybackMs: 2500,
      bufferForPlaybackAfterRebufferMs: 5000,
      backBufferDurationMs: 0,
    }),
    []
  );

  // AGENTS.md Bolum 7.1: Source nesnesi useMemo ile sabitlenir
  const videoSource = useMemo(
    () => ({
      uri: stream.streamUrl,
      headers: stream.headers,
      type: isHls ? ('m3u8' as const) : undefined,
    }),
    [stream.streamUrl, stream.headers, isHls]
  );

  const handleBuffer = useCallback(
    ({ isBuffering }: { isBuffering: boolean }) => {
      if (bufferingRef.current !== isBuffering) {
        bufferingRef.current = isBuffering;
        setBuffering(isBuffering);
      }
    },
    []
  );

  const handleError = useCallback(
    (e: any) => {
      console.warn('ExoPlayer error:', e);
      logError(
        'Player',
        'exo_error',
        e?.error?.errorString || e?.error?.errorException || e,
        {
          title: movieTitle,
          episodeTitle,
          streamUrl: stream.streamUrl,
          isHls,
          errorCode: e?.error?.errorCode,
        }
      );
      setErrorMsg('Video akışı oynatılırken bir sorun oluştu.');
    },
    [episodeTitle, isHls, movieTitle, stream.streamUrl]
  );

  const handleEnd = useCallback(() => {
    if (hasNextEpisode && onNextEpisode) {
      triggerHud('Sonraki Bölüme Geçiliyor...');
      onNextEpisode();
    } else {
      pausedRef.current = true;
      setPaused(true);
      showControlsTemporarily();
    }
  }, [hasNextEpisode, onNextEpisode, showControlsTemporarily, triggerHud]);

  // Dogrudan piksel boyutlandirma ile en-boy orani
  const videoStyle = useMemo(() => {
    const vRatio =
      videoDimensions.height > 0
        ? videoDimensions.width / videoDimensions.height
        : SCREEN_RATIO;
    const isNative16x9 = Math.abs(vRatio - SCREEN_RATIO) <= 0.03;

    if (aspectRatio === 'zoom') {
      let targetWidth: number;
      let targetHeight: number;
      if (isNative16x9) {
        targetWidth = Math.round(SCREEN_WIDTH * 1.35);
        targetHeight = Math.round(SCREEN_HEIGHT * 1.35);
      } else if (vRatio > SCREEN_RATIO) {
        targetHeight = Math.round(SCREEN_HEIGHT * 1.15);
        targetWidth = Math.round(targetHeight * vRatio);
      } else {
        targetWidth = Math.round(SCREEN_WIDTH * 1.15);
        targetHeight = Math.round(targetWidth / vRatio);
      }
      return {
        position: 'absolute' as const,
        top: -Math.round((targetHeight - SCREEN_HEIGHT) / 2),
        left: -Math.round((targetWidth - SCREEN_WIDTH) / 2),
        width: targetWidth,
        height: targetHeight,
      };
    }

    if (aspectRatio === 'stretch') {
      if (isNative16x9) {
        const targetHeight = Math.round(SCREEN_HEIGHT * 1.35);
        return {
          position: 'absolute' as const,
          top: -Math.round((targetHeight - SCREEN_HEIGHT) / 2),
          left: 0,
          width: SCREEN_WIDTH,
          height: targetHeight,
        };
      }
      return {
        position: 'absolute' as const,
        top: 0,
        left: 0,
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT,
      };
    }

    if (aspectRatio === 'cover') {
      if (vRatio > SCREEN_RATIO + 0.02) {
        const targetWidth = Math.round(SCREEN_HEIGHT * vRatio);
        const horizontalOverflow = Math.round((targetWidth - SCREEN_WIDTH) / 2);
        return {
          position: 'absolute' as const,
          top: 0,
          left: -horizontalOverflow,
          width: targetWidth,
          height: SCREEN_HEIGHT,
        };
      } else if (vRatio < SCREEN_RATIO - 0.02) {
        const targetHeight = Math.round(SCREEN_WIDTH / vRatio);
        const verticalOverflow = Math.round((targetHeight - SCREEN_HEIGHT) / 2);
        return {
          position: 'absolute' as const,
          top: -verticalOverflow,
          left: 0,
          width: SCREEN_WIDTH,
          height: targetHeight,
        };
      }
    }

    return {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
    };
  }, [aspectRatio, videoDimensions]);

  const handleOpenAudio = useCallback(() => openDrawer('audio'), [openDrawer]);
  const handleOpenSubtitle = useCallback(
    () => openDrawer('subtitle'),
    [openDrawer]
  );
  const handleOpenAspect = useCallback(() => openDrawer('aspect'), [openDrawer]);
  const handleOpenSources = useCallback(
    () => openDrawer('sources'),
    [openDrawer]
  );
  const handleOpenWatchParty = useCallback(
    () => openDrawer('watchParty'),
    [openDrawer]
  );

  const isDrawerOpen = Boolean(drawerType);
  const pendingJoinRequest =
    wpSession?.role === 'host'
      ? wpRoomState?.pendingRequests?.[0] || null
      : null;
  const wpMemberCount = wpRoomState?.members?.length || (wpSession ? 1 : 0);
  const wpIsLocked = Boolean(wpRoomState?.gate?.locked ?? wpSession?.locked);

  return (
    <TVFocusGuideView
      trapFocusUp={true}
      trapFocusDown={true}
      trapFocusLeft={true}
      trapFocusRight={true}
      style={styles.container}
    >
      {/* 16:9 Video Motoru Konteyniri */}
      <View style={styles.videoWrapper} pointerEvents="none">
        <Video
          ref={videoRef}
          source={videoSource}
          style={videoStyle}
          resizeMode={
            aspectRatio === 'zoom' || aspectRatio === 'stretch'
              ? 'stretch'
              : aspectRatio === 'cover'
              ? 'cover'
              : 'contain'
          }
          paused={paused}
          focusable={false}
          volume={1.0}
          muted={false}
          onLoad={handleLoad}
          onTextTracks={handleTextTracks}
          onProgress={handleProgress}
          progressUpdateInterval={1000}
          bufferConfig={videoBufferConfig}
          preventsDisplaySleepDuringVideoPlayback={true}
          ignoreSilentSwitch="ignore"
          playInBackground={false}
          mixWithOthers="mix"
          disableFocus={true}
          onBuffer={handleBuffer}
          onError={handleError}
          onEnd={handleEnd}
          selectedAudioTrack={selectedAudio}
        />
      </View>

      {/* Native Subtitle Engine (Saydam arka plan, 24px, saf siyah 6px golge) */}
      {currentCueText ? (
        <View
          style={[
            styles.subtitleContainer,
            controlsVisible && styles.subtitleContainerControlsVisible,
          ]}
          pointerEvents="none"
        >
          <View style={styles.subtitleBox}>
            <Text style={styles.subtitleText}>{currentCueText}</Text>
          </View>
        </View>
      ) : null}

      {/* Arka plan odak yakalayici (yalnizca kontroller ve katmanlar gizliyken aktif) */}
      <Pressable
        focusable={
          !controlsVisible && !drawerType && !errorMsg && !pendingJoinRequest
        }
        hasTVPreferredFocus={
          !controlsVisible && !drawerType && !errorMsg && !pendingJoinRequest
        }
        android_disableSound={true}
        onPress={togglePlayPause}
        style={styles.backgroundFocusCatcher}
      />

      {/* Netflix Tarzi Yukleme Gostergesi */}
      {buffering && (
        <View style={styles.centerLoading} pointerEvents="none">
          <View style={styles.loadingBadge}>
            <ActivityIndicator size="large" color="#E50914" />
            <Text style={styles.loadingText}>Yükleniyor</Text>
          </View>
        </View>
      )}

      {/* Temiz Translucent HUD Bildirim Hapi */}
      {hudMessage && (
        <Animated.View
          style={[styles.hudOverlay, { opacity: hudAnim }]}
          pointerEvents="none"
        >
          <Text style={styles.hudText}>{hudMessage}</Text>
        </Animated.View>
      )}

      {/* Oda Sahibi Bekleme Odasi Katilim Onay Karti */}
      {pendingJoinRequest && !errorMsg && (
        <View style={styles.wpApprovalCard}>
          <Text style={styles.wpApprovalLabel}>KATILMA İSTEĞİ</Text>
          <Text style={styles.wpApprovalTitle} numberOfLines={1}>
            {pendingJoinRequest.name} odaya katılmak istiyor
          </Text>
          <View style={styles.wpApprovalButtons}>
            <Pressable
              focusable={!isDrawerOpen}
              hasTVPreferredFocus={!isDrawerOpen}
              android_disableSound={true}
              onPress={() =>
                handleApproveRequest(
                  pendingJoinRequest.uid,
                  pendingJoinRequest.name
                )
              }
              style={({ focused }) => [
                styles.wpApproveBtn,
                focused && styles.wpApproveBtnFocused,
              ]}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.wpApproveBtnText,
                    focused && styles.wpActionTextDark,
                  ]}
                >
                  Kabul Et
                </Text>
              )}
            </Pressable>
            <Pressable
              focusable={!isDrawerOpen}
              android_disableSound={true}
              onPress={() => handleRejectRequest(pendingJoinRequest.uid)}
              style={({ focused }) => [
                styles.wpRejectBtn,
                focused && styles.wpRejectBtnFocused,
              ]}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.wpRejectBtnText,
                    focused && styles.wpActionTextDark,
                  ]}
                >
                  Reddet
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      )}

      {/* Oynatma Hatasi Katmani */}
      {errorMsg && (
        <View style={styles.errorOverlay}>
          <View style={styles.errorAccentDot} />
          <Text style={styles.errorTitle}>Oynatma Hatası</Text>
          <Text style={styles.errorDescription}>{errorMsg}</Text>
          <View style={styles.errorButtonsRow}>
            {sources.length > 1 && (
              <ErrorButton
                buttonRef={errorSwitchRef}
                title={
                  sources.length === 2
                    ? `Diğer Kaynak (${sources[(currentSourceIndex + 1) % sources.length]?.name || 'Kaynak 2'})`
                    : `Diğer Kaynağa Geç (${((currentSourceIndex + 1) % sources.length) + 1}/${sources.length})`
                }
                icon="sources"
                isPrimary={true}
                hasPreferredFocus={true}
                onPress={() => {
                  setErrorMsg(null);
                  const nextIdx = (currentSourceIndex + 1) % sources.length;
                  onSwitchSource(sources[nextIdx], nextIdx);
                }}
              />
            )}
            <ErrorButton
              buttonRef={errorCloseRef}
              title="Kapat ve Çık"
              icon="back"
              isPrimary={sources.length <= 1}
              hasPreferredFocus={sources.length <= 1}
              onPress={onClose}
            />
          </View>
        </View>
      )}

      {/* Netflix / Prime Video Stili Sinematik Kontrol Arayuzu */}
      {controlsVisible && !errorMsg && (
        <Animated.View
          style={[styles.controlsOverlay, { opacity: controlsOpacity }]}
          pointerEvents="box-none"
        >
          {/* Ust Kenardan Kenara Yumusak Sinema Scrimi (katmanli, cizgisiz gecis) */}
          <View style={styles.topScrimWrap} pointerEvents="box-none">
            <View style={[styles.topScrimLayer, styles.topScrimL5]} pointerEvents="none" />
            <View style={[styles.topScrimLayer, styles.topScrimL4]} pointerEvents="none" />
            <View style={[styles.topScrimLayer, styles.topScrimL3]} pointerEvents="none" />
            <View style={[styles.topScrimLayer, styles.topScrimL2]} pointerEvents="none" />
            <View style={[styles.topScrimLayer, styles.topScrimL1]} pointerEvents="none" />
            <View style={styles.topHeaderRow}>
              <View style={styles.topHeaderLeft}>
                <Pressable
                  ref={controlRefs.back}
                  focusable={!isDrawerOpen}
                  android_disableSound={true}
                  nextFocusDown={scrubberTag}
                  onLayout={handleBackLayout}
                  onPress={onClose}
                  style={({ focused }) => [
                    styles.backButton,
                    focused && styles.backButtonFocused,
                  ]}
                >
                  {({ focused }) => (
                    <>
                      <TVPlayerIcon
                        name="back"
                        color={focused ? '#0B0C10' : '#FFFFFF'}
                        size={16}
                      />
                      <Text
                        style={[
                          styles.backButtonText,
                          focused && styles.backButtonTextFocused,
                        ]}
                      >
                        Geri
                      </Text>
                    </>
                  )}
                </Pressable>
                <View style={styles.titleBlock}>
                  <Text style={styles.videoTitleText} numberOfLines={1}>
                    {movieTitle}
                  </Text>
                  {episodeTitle ? (
                    <Text style={styles.videoSubtitleText} numberOfLines={1}>
                      {episodeTitle}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.topBadgesRight}>
                {wpSession ? (
                  <View style={styles.wpRoomBadge}>
                    <View style={styles.wpRoomDot} />
                    <Text style={styles.wpRoomBadgeText}>
                      {formatRoomCode(wpSession.roomCode)} • {wpMemberCount} Kişi
                    </Text>
                  </View>
                ) : null}
                <View style={styles.sourceBadge}>
                  <View style={styles.sourceDot} />
                  <Text style={styles.sourceBadgeText} numberOfLines={1}>
                    {stream.sourceName || `Kaynak ${currentSourceIndex + 1}`}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Alt Kenardan Kenara Yumusak Sinema Scrimi + Scrubber + Kontroller */}
          <View style={styles.bottomScrimWrap} pointerEvents="box-none">
            <View style={[styles.bottomScrimLayer, styles.bottomScrimL5]} pointerEvents="none" />
            <View style={[styles.bottomScrimLayer, styles.bottomScrimL4]} pointerEvents="none" />
            <View style={[styles.bottomScrimLayer, styles.bottomScrimL3]} pointerEvents="none" />
            <View style={[styles.bottomScrimLayer, styles.bottomScrimL2]} pointerEvents="none" />
            <View style={[styles.bottomScrimLayer, styles.bottomScrimL1]} pointerEvents="none" />

            <View style={styles.bottomContent}>
              {/* Odaklanabilir Netflix / Prime Video Tarzi Ilerleme Cubugu */}
              <View style={styles.scrubberSection}>
                <TVFocusGuideView trapFocusLeft={true} trapFocusRight={true}>
                  <Pressable
                    key={`scrubber-${focusEpoch}`}
                    ref={controlRefs.scrubber}
                    focusable={!isDrawerOpen}
                    hasTVPreferredFocus={
                      !isDrawerOpen && preferredFocusKey === 'scrubber'
                    }
                    android_disableSound={true}
                    nextFocusLeft={scrubberTag}
                    nextFocusRight={scrubberTag}
                    nextFocusUp={backTag}
                    nextFocusDown={playTag}
                    onLayout={handleScrubberLayout}
                    onFocus={handleScrubberFocus}
                    onBlur={handleScrubberBlur}
                    onPress={handleScrubberPress}
                    style={styles.scrubberPressable}
                  >
                    {scrubberFocused ? (
                      <View
                        style={[
                          styles.scrubBubble,
                          {
                            left: `${Math.max(8, Math.min(92, progressRatio))}%`,
                          },
                        ]}
                        pointerEvents="none"
                      >
                        <Text style={styles.scrubBubbleTime}>
                          {formatTime(currentTime)}
                        </Text>
                        {scrubDelta !== 0 ? (
                          <Text style={styles.scrubBubbleDelta}>
                            {scrubDelta > 0
                              ? `+${scrubDelta} sn`
                              : `${scrubDelta} sn`}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}

                    <View
                      style={[
                        styles.progressTrack,
                        scrubberFocused && styles.progressTrackFocused,
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${progressRatio}%` },
                        ]}
                      />
                      <View
                        style={[
                          styles.progressThumb,
                          scrubberFocused && styles.progressThumbFocused,
                          { left: `${progressRatio}%` },
                        ]}
                      />
                    </View>
                  </Pressable>
                </TVFocusGuideView>

                <View style={styles.timeMetaRow}>
                  <Text style={styles.timeElapsed}>{formatTime(currentTime)}</Text>
                  {scrubberFocused ? (
                    <Text style={styles.scrubHintText}>
                      ‹ Sol / Sağ ile ileri-geri sarın ›
                    </Text>
                  ) : null}
                  <Text style={styles.timeRemaining}>
                    {duration > 0
                      ? `-${formatTime(remainingTime)}  •  ${formatTime(duration)}`
                      : '00:00'}
                  </Text>
                </View>
              </View>

              {/* Tek Satir (flexWrap: 'nowrap') Monokrom Kontrol Butonlari */}
              <TVFocusGuideView
                trapFocusLeft={true}
                trapFocusRight={true}
                trapFocusDown={true}
                style={styles.buttonsRow}
              >
                <View style={styles.primaryControlsGroup}>
                  <TVControlButton
                    key={`btn-play-${focusEpoch}`}
                    id="play"
                    buttonRef={controlRefs.play}
                    title={paused ? 'Oynat' : 'Duraklat'}
                    icon={paused ? 'play' : 'pause'}
                    featured={true}
                    disabled={isDrawerOpen}
                    hasPreferredFocus={preferredFocusKey === 'play'}
                    nextFocusUp={scrubberTag}
                    nextFocusRight={audioTag}
                    onLayout={handlePlayLayout}
                    onFocusId={handleControlFocusId}
                    onPress={togglePlayPause}
                  />
                </View>

                <View style={styles.secondaryControlsGroup}>
                  <TVControlButton
                    key={`btn-audio-${focusEpoch}`}
                    id="audio"
                    buttonRef={controlRefs.audio}
                    title="Ses"
                    icon="audio"
                    active={availableAudio.length > 1}
                    disabled={isDrawerOpen}
                    hasPreferredFocus={preferredFocusKey === 'audio'}
                    nextFocusUp={scrubberTag}
                    nextFocusLeft={playTag}
                    onLayout={handleAudioLayout}
                    onFocusId={handleControlFocusId}
                    onPress={handleOpenAudio}
                  />
                  <TVControlButton
                    key={`btn-subtitle-${focusEpoch}`}
                    id="subtitle"
                    buttonRef={controlRefs.subtitle}
                    title="Altyazı"
                    icon="subtitle"
                    active={Boolean(selectedSubItem)}
                    disabled={isDrawerOpen}
                    hasPreferredFocus={preferredFocusKey === 'subtitle'}
                    nextFocusUp={scrubberTag}
                    onFocusId={handleControlFocusId}
                    onPress={handleOpenSubtitle}
                  />
                  <TVControlButton
                    key={`btn-aspect-${focusEpoch}`}
                    id="aspect"
                    buttonRef={controlRefs.aspect}
                    title="Ekran"
                    icon="aspect"
                    disabled={isDrawerOpen}
                    hasPreferredFocus={preferredFocusKey === 'aspect'}
                    nextFocusUp={scrubberTag}
                    onFocusId={handleControlFocusId}
                    onPress={handleOpenAspect}
                  />
                  {sources.length > 1 && (
                    <TVControlButton
                      key={`btn-sources-${focusEpoch}`}
                      id="sources"
                      buttonRef={controlRefs.sources}
                      title={`Kaynak (${currentSourceIndex + 1}/${sources.length})`}
                      icon="sources"
                      disabled={isDrawerOpen}
                      hasPreferredFocus={preferredFocusKey === 'sources'}
                      nextFocusUp={scrubberTag}
                      onFocusId={handleControlFocusId}
                      onPress={handleOpenSources}
                    />
                  )}
                  {hasNextEpisode && onNextEpisode && (
                    <TVControlButton
                      key={`btn-next-ep-${focusEpoch}`}
                      id="nextEp"
                      buttonRef={controlRefs.nextEp}
                      title="Sonraki"
                      icon="nextEpisode"
                      disabled={isDrawerOpen}
                      hasPreferredFocus={preferredFocusKey === 'nextEp'}
                      nextFocusUp={scrubberTag}
                      onFocusId={handleControlFocusId}
                      onPress={onNextEpisode}
                    />
                  )}
                  {(watchPartyMedia || wpSession) && (
                    <TVControlButton
                      key={`btn-wp-${focusEpoch}`}
                      id="watchParty"
                      buttonRef={controlRefs.watchParty}
                      title={
                        wpSession
                          ? formatRoomCode(wpSession.roomCode)
                          : 'Birlikte İzle'
                      }
                      icon="watchParty"
                      active={Boolean(wpSession)}
                      disabled={isDrawerOpen}
                      hasPreferredFocus={preferredFocusKey === 'watchParty'}
                      nextFocusUp={scrubberTag}
                      onFocusId={handleControlFocusId}
                      onPress={handleOpenWatchParty}
                    />
                  )}
                </View>
              </TVFocusGuideView>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Netflix Tarzi Sag Yan Cekmece (#111218) */}
      {drawerType && (
        <TVFocusGuideView
          trapFocusLeft={true}
          trapFocusRight={true}
          trapFocusUp={true}
          trapFocusDown={true}
          style={styles.drawerBackdrop}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sideDrawer,
              { transform: [{ translateX: drawerAnim }] },
            ]}
          >
            <View style={styles.drawerHeader}>
              <View style={styles.drawerTitleRow}>
                <TVPlayerIcon
                  name={
                    drawerType === 'audio'
                      ? 'audio'
                      : drawerType === 'subtitle'
                      ? 'subtitle'
                      : drawerType === 'aspect'
                      ? 'aspect'
                      : drawerType === 'watchParty'
                      ? 'watchParty'
                      : 'sources'
                  }
                  color="#E50914"
                  size={20}
                />
                <Text style={styles.drawerTitle}>
                  {drawerType === 'audio' && 'Ses ve Dublaj'}
                  {drawerType === 'subtitle' && 'Altyazı Seçenekleri'}
                  {drawerType === 'aspect' && 'Görüntü Oranı'}
                  {drawerType === 'sources' && 'Video Kaynakları'}
                  {drawerType === 'watchParty' && 'Birlikte İzle'}
                </Text>
              </View>
              <Text style={styles.drawerSubtitle} numberOfLines={1}>
                {movieTitle}
              </Text>
            </View>

            <ScrollView
              style={styles.drawerScrollView}
              contentContainerStyle={styles.drawerScrollContent}
              showsVerticalScrollIndicator={true}
            >
              {drawerType === 'audio' && (
                <>
                  {availableAudio.length > 0 ? (
                    availableAudio.map((track, idx) => (
                      <DrawerItem
                        key={`audio-${track.index}`}
                        title={track.title}
                        subtitle={
                          track.language
                            ? `Dil: ${track.language.toUpperCase()}`
                            : undefined
                        }
                        active={activeAudioLabel === track.title}
                        hasPreferredFocus={idx === 0}
                        onPress={() => handleSelectAudio(track)}
                      />
                    ))
                  ) : (
                    <View style={styles.drawerEmptyBox}>
                      <Text style={styles.drawerEmptyText}>
                        Bu kaynakta tek ses kanalı mevcut: {activeAudioLabel}
                      </Text>
                    </View>
                  )}
                </>
              )}

              {drawerType === 'subtitle' && (
                <>
                  <DrawerItem
                    title="Altyazı Kapalı"
                    subtitle="Altyazısız izle"
                    active={!selectedSubItem}
                    hasPreferredFocus={!selectedSubItem}
                    onPress={() => handleSelectSubtitle(null)}
                  />
                  {availableSubs.map((sub, idx) => (
                    <DrawerItem
                      key={`sub-${sub.index}-${idx}`}
                      title={sub.title}
                      subtitle={
                        sub.language
                          ? `Dil: ${sub.language.toUpperCase()}`
                          : undefined
                      }
                      active={selectedSubItem?.index === sub.index}
                      hasPreferredFocus={selectedSubItem?.index === sub.index}
                      onPress={() => handleSelectSubtitle(sub)}
                    />
                  ))}
                </>
              )}

              {drawerType === 'aspect' && (
                <>
                  <DrawerItem
                    title="16:9 Tam Ekran (Doldur)"
                    subtitle="Otomatik tam ekran (Varsayılan)"
                    active={aspectRatio === 'cover'}
                    hasPreferredFocus={aspectRatio === 'cover'}
                    onPress={() => handleSelectAspectRatio('cover')}
                  />
                  <DrawerItem
                    title="Sinemaskop Yakınlaştır (21:9)"
                    subtitle="Üst/alt siyah barları keserek ekranı doldurur"
                    active={aspectRatio === 'zoom'}
                    hasPreferredFocus={aspectRatio === 'zoom'}
                    onPress={() => handleSelectAspectRatio('zoom')}
                  />
                  <DrawerItem
                    title="16:9 Ekranı Kapla (Uzat)"
                    subtitle="Yanları kesmeden siyah barları dikey uzatır"
                    active={aspectRatio === 'stretch'}
                    hasPreferredFocus={aspectRatio === 'stretch'}
                    onPress={() => handleSelectAspectRatio('stretch')}
                  />
                  <DrawerItem
                    title="Orijinal (Sığdır)"
                    subtitle="Orijinal görüntü oranını korur"
                    active={aspectRatio === 'contain'}
                    hasPreferredFocus={aspectRatio === 'contain'}
                    onPress={() => handleSelectAspectRatio('contain')}
                  />
                </>
              )}

              {drawerType === 'sources' && (
                <>
                  {sources.map((src, idx) => (
                    <DrawerItem
                      key={src.id || `src-${idx}`}
                      title={`Kaynak ${idx + 1}`}
                      subtitle={
                        src.language
                          ? `${src.name} (${src.language.toUpperCase()})`
                          : src.name
                      }
                      active={idx === currentSourceIndex}
                      hasPreferredFocus={idx === currentSourceIndex}
                      onPress={() => {
                        closeDrawer();
                        onSwitchSource(src, idx);
                      }}
                    />
                  ))}
                </>
              )}

              {drawerType === 'watchParty' && (
                <>
                  {!wpSession ? (
                    <>
                      <View style={styles.wpDrawerInfoCard}>
                        <Text style={styles.wpDrawerInfoTitle}>
                          Oda Kur & Arkadaşını Davet Et
                        </Text>
                        <Text style={styles.wpDrawerInfoDesc}>
                          Oluşan 6 haneli kodu paylaşın. Karşı taraf kodu
                          girdiğinde siz Kabul Et demeden odaya giremez.
                        </Text>
                      </View>
                      <DrawerItem
                        title={
                          wpBusy
                            ? 'Oda oluşturuluyor...'
                            : 'Özel Oda Kur (2 Kişi)'
                        }
                        subtitle="İki kişilik senkron izleme (Varsayılan)"
                        hasPreferredFocus={true}
                        onPress={() => handleCreateWatchPartyRoom(2)}
                      />
                      <DrawerItem
                        title="Grup Odası Kur (5 Kişi)"
                        subtitle="Arkadaş grubuyla ortak izleme"
                        onPress={() => handleCreateWatchPartyRoom(5)}
                      />
                    </>
                  ) : (
                    <>
                      <View style={styles.wpDrawerCodeBox}>
                        <Text style={styles.wpDrawerCodeLabel}>
                          ODA KODU ({wpSession.role === 'host' ? 'Kurucu' : 'Misafir'})
                        </Text>
                        <Text style={styles.wpDrawerCodeValue}>
                          {formatRoomCode(wpSession.roomCode)}
                        </Text>
                        <Text style={styles.wpDrawerCodeMeta}>
                          {wpMemberCount}/{wpRoomState?.gate?.maxMembers || wpSession.maxMembers} Katılımcı
                          {wpIsLocked ? '  •  Kilitli' : '  •  Katılıma Açık'}
                        </Text>
                      </View>

                      {wpRoomState?.members?.length ? (
                        <View style={styles.wpMembersBox}>
                          <Text style={styles.wpMembersTitle}>KATILIMCILAR</Text>
                          {wpRoomState.members.map((m) => (
                            <View key={m.uid} style={styles.wpMemberRow}>
                              <View
                                style={[
                                  styles.wpMemberDot,
                                  m.ready && styles.wpMemberDotReady,
                                ]}
                              />
                              <Text style={styles.wpMemberName} numberOfLines={1}>
                                {m.name}
                                {m.role === 'host' ? ' (Kurucu)' : ''}
                              </Text>
                              <Text style={styles.wpMemberStatus}>
                                {m.ready ? 'Hazır' : 'Yükleniyor'}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {wpSession.role === 'host' ? (
                        <DrawerItem
                          title={wpIsLocked ? 'Oda Kilidini Aç' : 'Odayı Kilitle'}
                          subtitle={
                            wpIsLocked
                              ? 'Yeni katılma isteklerine tekrar izin ver'
                              : 'Dışarıdan katılma isteklerini kapat'
                          }
                          active={wpIsLocked}
                          hasPreferredFocus={true}
                          onPress={handleToggleRoomLock}
                        />
                      ) : null}

                      <DrawerItem
                        title={
                          wpSession.role === 'host'
                            ? 'Odayı Kapat ve Ayrıl'
                            : 'Odadan Ayrıl'
                        }
                        subtitle="Senkron izlemeyi sonlandır"
                        hasPreferredFocus={wpSession.role !== 'host'}
                        onPress={handleLeaveWatchParty}
                      />
                    </>
                  )}
                </>
              )}
            </ScrollView>

            <View style={styles.drawerFooter}>
              <Text style={styles.drawerFooterText}>
                Kapatmak için kumandadan Sol veya Geri tuşuna basın
              </Text>
            </View>
          </Animated.View>
        </TVFocusGuideView>
      )}
    </TVFocusGuideView>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    overflow: 'hidden',
    zIndex: 9999,
  },
  videoWrapper: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  backgroundFocusCatcher: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  /* YEREL ALTYAZI MOTORU (AGENTS.md 7.4) */
  subtitleContainer: {
    position: 'absolute',
    bottom: 50,
    left: 80,
    right: 80,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  subtitleContainerControlsVisible: {
    bottom: 140,
  },
  subtitleBox: {
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingVertical: 6,
    maxWidth: '92%',
  },
  subtitleText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 32,
    textShadowColor: '#000000',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 6,
  },
  /* YUKLENIYOR KATMANI */
  centerLoading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(8, 9, 13, 0.45)',
    zIndex: 15,
  },
  loadingBadge: {
    backgroundColor: 'rgba(17, 18, 24, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 26,
    paddingVertical: 18,
    borderRadius: 14,
    alignItems: 'center',
  },
  loadingText: {
    color: '#E5E7EB',
    marginTop: 10,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  /* HUD BILDIRIM HAPI */
  hudOverlay: {
    position: 'absolute',
    top: 44,
    alignSelf: 'center',
    backgroundColor: 'rgba(17, 18, 24, 0.88)',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    zIndex: 40,
  },
  hudText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  /* KONTROL KATMANI */
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    zIndex: 30,
  },
  /* UST KENARDAN KENARA SINEMA SCRIMI */
  topScrimWrap: {
    width: '100%',
    paddingTop: 26,
    paddingBottom: 34,
    paddingHorizontal: 44,
  },
  topScrimLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topScrimL5: {
    height: 132,
    backgroundColor: 'rgba(8, 9, 13, 0.14)',
  },
  topScrimL4: {
    height: 108,
    backgroundColor: 'rgba(8, 9, 13, 0.16)',
  },
  topScrimL3: {
    height: 84,
    backgroundColor: 'rgba(8, 9, 13, 0.22)',
  },
  topScrimL2: {
    height: 60,
    backgroundColor: 'rgba(8, 9, 13, 0.26)',
  },
  topScrimL1: {
    height: 36,
    backgroundColor: 'rgba(8, 9, 13, 0.28)',
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  topHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
  },
  backButtonFocused: {
    backgroundColor: '#FFFFFF',
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  backButtonTextFocused: {
    color: '#0B0C10',
  },
  titleBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  videoTitleText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  videoSubtitleText: {
    color: '#B8BBC6',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  topBadgesRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
  },
  sourceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E50914',
  },
  sourceBadgeText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 160,
  },
  /* ALT KENARDAN KENARA SINEMA SCRIMI */
  bottomScrimWrap: {
    width: '100%',
    paddingTop: 52,
    paddingBottom: 26,
    paddingHorizontal: 44,
  },
  bottomScrimLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomScrimL5: {
    height: 195,
    backgroundColor: 'rgba(8, 9, 13, 0.14)',
  },
  bottomScrimL4: {
    height: 162,
    backgroundColor: 'rgba(8, 9, 13, 0.18)',
  },
  bottomScrimL3: {
    height: 130,
    backgroundColor: 'rgba(8, 9, 13, 0.24)',
  },
  bottomScrimL2: {
    height: 98,
    backgroundColor: 'rgba(8, 9, 13, 0.28)',
  },
  bottomScrimL1: {
    height: 68,
    backgroundColor: 'rgba(8, 9, 13, 0.30)',
  },
  bottomContent: {
    width: '100%',
  },
  /* NETFLIX KIRMIZISI ODAKLANABILIR SCRUBBER */
  scrubberSection: {
    marginBottom: 12,
  },
  scrubberPressable: {
    width: '100%',
    paddingTop: 14,
    paddingBottom: 8,
    justifyContent: 'center',
  },
  scrubBubble: {
    position: 'absolute',
    top: -26,
    transform: [{ translateX: -48 }],
    minWidth: 96,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(17, 18, 24, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
    zIndex: 10,
  },
  scrubBubbleTime: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  scrubBubbleDelta: {
    color: '#E50914',
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 3,
    justifyContent: 'center',
  },
  progressTrackFocused: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#E50914',
    borderRadius: 4,
  },
  progressThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E50914',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    marginLeft: -7,
  },
  progressThumbFocused: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2.5,
    marginLeft: -10,
  },
  timeMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  timeElapsed: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scrubHintText: {
    color: '#B8BBC6',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  timeRemaining: {
    color: '#A0A4B2',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  /* TEK SATIR KONTROL BUTONLARI */
  buttonsRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  primaryControlsGroup: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 8,
  },
  secondaryControlsGroup: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 8,
  },
  controlButtonWrapper: {
    borderRadius: 20,
  },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 19,
  },
  controlButtonNormal: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  controlButtonFeatured: {
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  controlButtonFocused: {
    backgroundColor: '#FFFFFF',
  },
  controlButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  controlButtonTextFeatured: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  controlButtonTextFocused: {
    color: '#0B0C10',
  },
  controlActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E50914',
    marginLeft: 2,
  },
  controlActiveDotFocused: {
    backgroundColor: '#E50914',
  },
  /* NETFLIX TARZI SAG YAN CEKMECE (#111218) */
  drawerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    zIndex: 50,
  },
  sideDrawer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: '#111218',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 28,
    paddingHorizontal: 22,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  drawerHeader: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingBottom: 14,
    marginBottom: 14,
  },
  drawerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  drawerTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  drawerSubtitle: {
    color: '#8E929F',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 5,
  },
  drawerScrollView: {
    flex: 1,
  },
  drawerScrollContent: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    gap: 8,
  },
  drawerItemWrapper: {
    borderRadius: 10,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    overflow: 'hidden',
  },
  drawerItemNormal: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  drawerItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  drawerItemFocused: {
    backgroundColor: '#FFFFFF',
  },
  drawerActiveAccent: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 2,
    backgroundColor: '#E50914',
  },
  drawerActiveAccentFocused: {
    backgroundColor: '#E50914',
  },
  drawerItemLeft: {
    flex: 1,
    paddingLeft: 4,
    paddingRight: 10,
  },
  drawerItemTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  drawerItemSubtitle: {
    color: '#9BA0AE',
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  drawerItemTextFocused: {
    color: '#0B0C10',
  },
  drawerItemSubtitleFocused: {
    color: '#3A3E4A',
  },
  drawerCheckWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerEmptyBox: {
    paddingVertical: 28,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  drawerEmptyText: {
    color: '#9BA0AE',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 12,
    alignItems: 'center',
  },
  drawerFooterText: {
    fontSize: 11.5,
    color: '#767B88',
    fontWeight: '600',
  },
  /* HATA KATMANI */
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(13, 14, 18, 0.96)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    zIndex: 99999,
  },
  errorAccentDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E50914',
    marginBottom: 14,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    marginBottom: 10,
    letterSpacing: 0.3,
  },
  errorDescription: {
    color: '#B8BBC6',
    fontSize: 15,
    marginBottom: 28,
    textAlign: 'center',
    maxWidth: 480,
    lineHeight: 22,
  },
  errorButtonsRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
  },
  errorButtonWrapper: {
    borderRadius: 22,
  },
  errorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
    height: 44,
    borderRadius: 22,
    minWidth: 170,
  },
  errorButtonPrimary: {
    backgroundColor: 'rgba(229, 9, 20, 0.85)',
  },
  errorButtonPrimaryFocused: {
    backgroundColor: '#E50914',
  },
  errorButtonSecondary: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  errorButtonSecondaryFocused: {
    backgroundColor: '#FFFFFF',
  },
  errorButtonText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  errorButtonTextFocusedDark: {
    color: '#0B0C10',
  },
  /* BIRLIKTE IZLE (WATCH PARTY) STILLERI */
  wpRoomBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(229, 9, 20, 0.24)',
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
  },
  wpRoomDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E50914',
  },
  wpRoomBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  wpApprovalCard: {
    position: 'absolute',
    top: 76,
    right: 44,
    width: 310,
    backgroundColor: 'rgba(17, 18, 24, 0.96)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 16,
    zIndex: 60,
  },
  wpApprovalLabel: {
    color: '#E50914',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  wpApprovalTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 14,
  },
  wpApprovalButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  wpApproveBtn: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E50914',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wpApproveBtnFocused: {
    backgroundColor: '#FFFFFF',
  },
  wpApproveBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  wpRejectBtn: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wpRejectBtnFocused: {
    backgroundColor: '#FFFFFF',
  },
  wpRejectBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  wpActionTextDark: {
    color: '#0B0C10',
  },
  wpDrawerInfoCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    padding: 14,
    marginBottom: 4,
  },
  wpDrawerInfoTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  wpDrawerInfoDesc: {
    color: '#9BA0AE',
    fontSize: 12.5,
    lineHeight: 18,
  },
  wpDrawerCodeBox: {
    backgroundColor: 'rgba(229, 9, 20, 0.14)',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    marginBottom: 4,
  },
  wpDrawerCodeLabel: {
    color: '#FF9A9A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  wpDrawerCodeValue: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    marginVertical: 6,
  },
  wpDrawerCodeMeta: {
    color: '#D1D5DB',
    fontSize: 12.5,
    fontWeight: '700',
  },
  wpMembersBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  wpMembersTitle: {
    color: '#8E929F',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  wpMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wpMemberDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },
  wpMemberDotReady: {
    backgroundColor: '#22C55E',
  },
  wpMemberName: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  wpMemberStatus: {
    color: '#9BA0AE',
    fontSize: 12,
    fontWeight: '600',
  },
});
