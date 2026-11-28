import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  FlatList,
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  TVFocusGuideView,
  View,
} from 'react-native';
import {
  EpisodeItem,
  MediaDetail,
  SeasonItem,
  VideoSourceOption,
} from '../core/interfaces/IMovieSourceProvider';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { StreamResolverBridge } from '../components/StreamResolverBridge';
import { TVPlayerIcon } from '../components/TVPlayerIcons';
import { TVVideoPlayer } from '../components/TVVideoPlayer';
import { logError, logEvent } from '../services/appLogger';
import { ExtractedStream, extractDirectStream } from '../services/streamExtractor';
import { WatchPartyMediaPayload } from '../services/watchPartyService';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';

const EPISODE_ROW_HEIGHT = 84; // 76 height + 8 marginBottom
const SEASON_ROW_HEIGHT = 54; // 48 height + 6 marginBottom

interface SeriesDetailScreenProps {
  series: MediaItem;
  onBack: () => void;
}

interface SeasonRailItemProps {
  season: SeasonItem;
  index: number;
  isActive: boolean;
  disabled?: boolean;
  onPress: (seasonNumber: number) => void;
  onFocusSeason: (seasonNumber: number, index: number) => void;
}

/**
 * Cok sezonlu dizilerde sol dikey sezon secici ogesi
 */
const SeasonRailItem: React.FC<SeasonRailItemProps> = React.memo(
  ({ season, index, isActive, disabled = false, onPress, onFocusSeason }) => {
    const [focused, setFocused] = useState(false);

    const handleFocus = useCallback(() => {
      setFocused(true);
      onFocusSeason(season.seasonNumber, index);
    }, [index, onFocusSeason, season.seasonNumber]);

    const handleBlur = useCallback(() => {
      setFocused(false);
    }, []);

    const handlePress = useCallback(() => {
      onPress(season.seasonNumber);
    }, [onPress, season.seasonNumber]);

    return (
      <Pressable
        focusable={!disabled}
        android_disableSound={true}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={handlePress}
        style={[
          styles.seasonRailItem,
          isActive && !focused && styles.seasonRailItemActive,
          focused && styles.seasonRailItemFocused,
        ]}
      >
        {isActive ? (
          <View
            style={[
              styles.seasonActiveStrip,
              focused && styles.seasonActiveStripFocused,
            ]}
          />
        ) : null}
        <Text
          style={[
            styles.seasonRailTitle,
            isActive && !focused && styles.seasonRailTitleActive,
            focused && styles.seasonRailTitleFocused,
          ]}
          numberOfLines={1}
        >
          {season.title}
        </Text>
        <Text
          style={[
            styles.seasonRailCount,
            focused && styles.seasonRailCountFocused,
          ]}
        >
          {season.episodes.length}
        </Text>
      </Pressable>
    );
  }
);

interface EpisodeRowProps {
  episode: EpisodeItem;
  index: number;
  backdropUri: string;
  imageHeaders: Record<string, string>;
  hasPreferredFocus: boolean;
  disabled?: boolean;
  buttonRef?: React.Ref<any>;
  onPress: (episode: EpisodeItem) => void;
  onFocusIndex: (index: number) => void;
}

/**
 * Netflix / Prime Video stili yatay bolum satiri (cercevesiz, soft-focus, sifir tasma)
 */
const EpisodeRow: React.FC<EpisodeRowProps> = React.memo(
  ({
    episode,
    index,
    backdropUri,
    imageHeaders,
    hasPreferredFocus,
    disabled = false,
    buttonRef,
    onPress,
    onFocusIndex,
  }) => {
    const [focused, setFocused] = useState(false);
    const playScaleAnim = useRef(new Animated.Value(1)).current;

    const handleFocus = useCallback(() => {
      setFocused(true);
      Animated.timing(playScaleAnim, {
        toValue: 1.08,
        duration: 110,
        useNativeDriver: true,
      }).start();
      onFocusIndex(index);
    }, [index, onFocusIndex, playScaleAnim]);

    const handleBlur = useCallback(() => {
      setFocused(false);
      Animated.timing(playScaleAnim, {
        toValue: 1.0,
        duration: 110,
        useNativeDriver: true,
      }).start();
    }, [playScaleAnim]);

    const handlePress = useCallback(() => {
      onPress(episode);
    }, [episode, onPress]);

    const displayTitle = useMemo(() => {
      if (!episode.title) return `${episode.episodeNumber}. Bölüm`;
      const cleaned = episode.title
        .replace(/^\s*\d+\.\s*Sezon\s*[-–—:]*\s*/i, '')
        .trim();
      return cleaned || `${episode.episodeNumber}. Bölüm`;
    }, [episode.episodeNumber, episode.title]);

    const episodeNumText = useMemo(
      () => String(episode.episodeNumber || index + 1).padStart(2, '0'),
      [episode.episodeNumber, index]
    );

    return (
      <Pressable
        ref={buttonRef}
        focusable={!disabled}
        hasTVPreferredFocus={!disabled && hasPreferredFocus}
        android_disableSound={true}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={handlePress}
        style={styles.episodeRowPressable}
      >
        <View
          style={[
            styles.episodeRowCard,
            focused ? styles.episodeRowCardFocused : styles.episodeRowCardNormal,
          ]}
        >
          {focused ? <View style={styles.episodeActiveStrip} /> : null}

          {/* Bolum Sira Numarasi */}
          <Text
            style={[
              styles.episodeIndexText,
              focused && styles.episodeIndexTextFocused,
            ]}
          >
            {episodeNumText}
          </Text>

          {/* 16:9 Genis Onizleme Karesi + Play Dairesi */}
          <View style={styles.episodeThumbWrap}>
            {backdropUri ? (
              <Image
                source={{ uri: backdropUri, headers: imageHeaders }}
                style={styles.episodeThumbImage}
                resizeMode="cover"
                resizeMethod="resize"
                fadeDuration={0}
              />
            ) : null}
            <View style={styles.episodeThumbScrim}>
              <Animated.View
                style={[
                  styles.episodePlayCircle,
                  focused && styles.episodePlayCircleFocused,
                  { transform: [{ scale: playScaleAnim }] },
                ]}
              >
                <TVPlayerIcon name="play" color="#FFFFFF" size={14} />
              </Animated.View>
            </View>
          </View>

          {/* Orta Bilgi (Baslik ve Alt Meta) */}
          <View style={styles.episodeInfoCol}>
            <Text
              style={[
                styles.episodeRowTitle,
                focused && styles.episodeRowTitleFocused,
              ]}
              numberOfLines={1}
            >
              {displayTitle}
            </Text>
            <Text
              style={[
                styles.episodeRowMeta,
                focused && styles.episodeRowMetaFocused,
              ]}
              numberOfLines={1}
            >
              {episode.episodeDate
                ? episode.episodeDate
                : `${episode.seasonNumber}. Sezon • ${episode.episodeNumber}. Bölüm`}
            </Text>
          </View>

          {/* Sag Rozetler & Izle Etiketi */}
          <View style={styles.episodeRightCol}>
            {episode.isDubbed ? (
              <View
                style={[
                  styles.langBadgeDub,
                  focused && styles.langBadgeDubFocused,
                ]}
              >
                <Text style={styles.langBadgeText}>TR Dublaj</Text>
              </View>
            ) : null}
            {episode.hasSubtitles ? (
              <View
                style={[
                  styles.langBadgeSub,
                  focused && styles.langBadgeSubFocused,
                ]}
              >
                <Text style={styles.langBadgeText}>CC</Text>
              </View>
            ) : null}
            {focused ? (
              <View style={styles.watchPill}>
                <Text style={styles.watchPillText}>İzle</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }
);

export const SeriesDetailScreen: React.FC<SeriesDetailScreenProps> = ({
  series,
  onBack,
}) => {
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeSeasonNumber, setActiveSeasonNumber] = useState<number>(1);
  const [preferEpisodeFocus, setPreferEpisodeFocus] = useState<boolean>(true);

  // Bolum Cozumleme ve Oynatici Durumlari
  const [resolvingEpisode, setResolvingEpisode] = useState<{
    episode: EpisodeItem;
    embedUrl: string;
    sources: VideoSourceOption[];
  } | null>(null);
  const [resolvingError, setResolvingError] = useState<string | null>(null);

  // Aktif Native Video Akisi
  const [activeStream, setActiveStream] = useState<ExtractedStream | null>(null);
  const [activeEpisode, setActiveEpisode] = useState<EpisodeItem | null>(null);
  const [episodeSources, setEpisodeSources] = useState<VideoSourceOption[]>([]);
  const [currentSourceIndex, setCurrentSourceIndex] = useState<number>(0);

  // Onbellek: Cozumlenen bolum akislari
  const streamCacheRef = useRef<Record<string, ExtractedStream>>({});
  const episodesListRef = useRef<FlatList<EpisodeItem>>(null);
  const seasonListRef = useRef<FlatList<SeasonItem>>(null);
  const episode0Ref = useRef<any>(null);

  const [posterUri, setPosterUri] = useState<string>(series.posterUrl);
  const [backdropUri, setBackdropUri] = useState<string>(
    series.backdropUrl || series.posterUrl
  );

  const provider = ProviderRegistry.getActiveProvider();

  const imageHeaders = useMemo(
    () => ({
      Referer: `${provider.baseUrl}/`,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    }),
    [provider.baseUrl]
  );

  // Dizi Detaylarini Cek
  useEffect(() => {
    let isMounted = true;
    const fetchDetails = async () => {
      logEvent('SeriesDetail', 'open', {
        provider: provider.id,
        title: series.title,
        url: series.detailUrl,
      });
      setLoading(true);
      try {
        const res = await provider.getDetails(series.detailUrl);
        if (isMounted && res) {
          setDetail(res);
          if (res.posterUrl) setPosterUri(res.posterUrl);
          if (res.backdropUrl) setBackdropUri(res.backdropUrl);
          if (res.seasons && res.seasons.length > 0) {
            setActiveSeasonNumber(res.seasons[0].seasonNumber);
          }
        }
      } catch (err) {
        logError('SeriesDetail', 'fetch_error', err, { url: series.detailUrl });
        console.warn('SeriesDetailScreen fetch error:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchDetails();
    return () => {
      isMounted = false;
    };
  }, [provider, series.detailUrl, series.title]);

  // Donanimsal TV Kumandasi Geri Tusu Yonetimi
  useEffect(() => {
    const handleHardwareBack = () => {
      if (activeStream) {
        setActiveStream(null);
        setActiveEpisode(null);
        return true;
      }
      if (resolvingEpisode) {
        setResolvingEpisode(null);
        return true;
      }
      if (resolvingError) {
        setResolvingError(null);
        return true;
      }
      onBack();
      return true;
    };

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleHardwareBack
    );

    return () => subscription.remove();
  }, [activeStream, resolvingEpisode, resolvingError, onBack]);

  const seasonsList = detail?.seasons || [];
  const hasMultipleSeasons = seasonsList.length > 1;

  // Aktif Sezon Nesnesi
  const currentSeason = useMemo(() => {
    if (!seasonsList || seasonsList.length === 0) return null;
    return (
      seasonsList.find((s) => s.seasonNumber === activeSeasonNumber) ||
      seasonsList[0] ||
      null
    );
  }, [seasonsList, activeSeasonNumber]);

  const episodes = currentSeason?.episodes || [];

  // Sol sezon rayinda gezerken sagdaki bolum listesini canli guncelle (odagi calismadan)
  const handleSeasonFocus = useCallback((seasonNumber: number, index: number) => {
    setPreferEpisodeFocus(false);
    setActiveSeasonNumber((prev) => {
      if (prev !== seasonNumber) {
        episodesListRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
      return seasonNumber;
    });
    const targetOffset = Math.max(0, (index - 1) * SEASON_ROW_HEIGHT);
    seasonListRef.current?.scrollToOffset({
      offset: targetOffset,
      animated: true,
    });
  }, []);

  // Sezon secilince (OK) odagi dogrudan o sezonun 1. bolumune aktar
  const handleSeasonPress = useCallback((seasonNumber: number) => {
    setActiveSeasonNumber(seasonNumber);
    episodesListRef.current?.scrollToOffset({ offset: 0, animated: false });
    setTimeout(() => {
      episode0Ref.current?.requestTVFocus?.();
      episode0Ref.current?.focus?.();
    }, 60);
  }, []);

  // Bolum satirinda asagi/yukari inerken secili satiri ferah orta-ust alana hizala
  const handleEpisodeFocus = useCallback((index: number) => {
    setPreferEpisodeFocus(true);
    const targetOffset = Math.max(0, (index - 1) * EPISODE_ROW_HEIGHT);
    episodesListRef.current?.scrollToOffset({
      offset: targetOffset,
      animated: true,
    });
  }, []);

  // Sonraki Bolumu Hesapla (Otomatik Gecis Icin)
  const getNextEpisode = useCallback(
    (currentEp: EpisodeItem): EpisodeItem | null => {
      if (!detail?.seasons) return null;

      const season = detail.seasons.find(
        (s) => s.seasonNumber === currentEp.seasonNumber
      );
      if (!season) return null;

      const epIndex = season.episodes.findIndex(
        (e) => e.episodeNumber === currentEp.episodeNumber
      );
      if (epIndex !== -1 && epIndex + 1 < season.episodes.length) {
        return season.episodes[epIndex + 1];
      }

      const seasonIndex = detail.seasons.findIndex(
        (s) => s.seasonNumber === currentEp.seasonNumber
      );
      if (seasonIndex !== -1 && seasonIndex + 1 < detail.seasons.length) {
        const nextSeason = detail.seasons[seasonIndex + 1];
        if (nextSeason.episodes.length > 0) {
          return nextSeason.episodes[0];
        }
      }

      return null;
    },
    [detail?.seasons]
  );

  // Bir Bolume Tiklandiginda Oynaticiyi Baslat
  const handleSelectEpisode = useCallback(
    async (episode: EpisodeItem) => {
      setResolvingError(null);
      setActiveEpisode(episode);

      const cacheKey = `${episode.detailUrl}_src_0`;
      if (streamCacheRef.current[cacheKey]) {
        setActiveStream(streamCacheRef.current[cacheKey]);
        return;
      }

      try {
        const epDetail = await provider.getDetails(episode.detailUrl);
        const sources = epDetail?.sources || [];
        setEpisodeSources(sources);
        setCurrentSourceIndex(0);

        if (sources.length === 0) {
          setResolvingError('Bu bölüm için aktif video kaynağı bulunamadı.');
          return;
        }

        const primarySource = sources[0];
        let finalUrl = primarySource.embedUrl;
        if (provider.resolveVideoUrl) {
          finalUrl = await provider.resolveVideoUrl(primarySource, episode.detailUrl);
        }

        const directResult = await extractDirectStream(
          finalUrl,
          episode.detailUrl,
          primarySource.name || 'Kaynak 1'
        );
        if (directResult) {
          streamCacheRef.current[cacheKey] = directResult;
          setActiveStream(directResult);
          return;
        }

        setResolvingEpisode({
          episode,
          embedUrl: finalUrl,
          sources,
        });
      } catch (err) {
        logError('SeriesDetail', 'episode_resolve_error', err, {
          url: episode.detailUrl,
        });
        console.warn('handleSelectEpisode error:', err);
        setResolvingError('Bölüm yüklenirken bir hata oluştu.');
      }
    },
    [provider]
  );

  const handleSwitchEpisodeSource = useCallback(
    async (source: VideoSourceOption, index: number) => {
      if (!activeEpisode) return;
      setResolvingError(null);
      setCurrentSourceIndex(index);
      setActiveStream(null);

      const cacheKey = `${activeEpisode.detailUrl}_src_${index}`;
      if (streamCacheRef.current[cacheKey]) {
        setActiveStream(streamCacheRef.current[cacheKey]);
        return;
      }

      try {
        let finalUrl = source.embedUrl;
        if (provider.resolveVideoUrl) {
          finalUrl = await provider.resolveVideoUrl(source, activeEpisode.detailUrl);
        }

        const directResult = await extractDirectStream(
          finalUrl,
          activeEpisode.detailUrl,
          source.name || `Kaynak ${index + 1}`
        );
        if (directResult) {
          streamCacheRef.current[cacheKey] = directResult;
          setActiveStream(directResult);
          return;
        }

        setResolvingEpisode({
          episode: activeEpisode,
          embedUrl: finalUrl,
          sources: episodeSources,
        });
      } catch (err) {
        console.warn('handleSwitchEpisodeSource fallback:', err);
        setResolvingEpisode({
          episode: activeEpisode,
          embedUrl: source.embedUrl,
          sources: episodeSources,
        });
      }
    },
    [activeEpisode, provider, episodeSources]
  );

  const handleStreamResolved = useCallback(
    (stream: ExtractedStream) => {
      if (resolvingEpisode) {
        const cacheKey = `${resolvingEpisode.episode.detailUrl}_src_${currentSourceIndex}`;
        streamCacheRef.current[cacheKey] = stream;
        setEpisodeSources(resolvingEpisode.sources);
      }
      setResolvingEpisode(null);
      setActiveStream(stream);
    },
    [resolvingEpisode, currentSourceIndex]
  );

  const handleStreamError = useCallback(
    (errorMsg: string) => {
      logError('SeriesDetail', 'stream_error', errorMsg, { url: series.detailUrl });
      setResolvingEpisode(null);
      setResolvingError(errorMsg);
    },
    [series.detailUrl]
  );

  const nextEpisode = activeEpisode ? getNextEpisode(activeEpisode) : null;
  const isPlayerBusy = !!activeStream || !!resolvingEpisode || !!resolvingError;

  const yearValue = detail?.year || series.year;
  const imdbValue = detail?.imdbRating || series.imdbRating;
  const genresText =
    detail?.genres && detail.genres.length > 0
      ? detail.genres.slice(0, 3).join(' • ')
      : '';

  const renderSeasonItem = useCallback(
    ({ item, index }: { item: SeasonItem; index: number }) => (
      <SeasonRailItem
        season={item}
        index={index}
        isActive={item.seasonNumber === activeSeasonNumber}
        disabled={isPlayerBusy}
        onPress={handleSeasonPress}
        onFocusSeason={handleSeasonFocus}
      />
    ),
    [activeSeasonNumber, handleSeasonFocus, handleSeasonPress, isPlayerBusy]
  );

  const seasonKeyExtractor = useCallback(
    (item: SeasonItem) => `season-${item.seasonNumber}`,
    []
  );

  const renderEpisodeItem = useCallback(
    ({ item, index }: { item: EpisodeItem; index: number }) => (
      <EpisodeRow
        episode={item}
        index={index}
        backdropUri={backdropUri}
        imageHeaders={imageHeaders}
        buttonRef={index === 0 ? episode0Ref : undefined}
        hasPreferredFocus={preferEpisodeFocus && index === 0 && !resolvingError}
        disabled={isPlayerBusy}
        onPress={handleSelectEpisode}
        onFocusIndex={handleEpisodeFocus}
      />
    ),
    [
      backdropUri,
      handleEpisodeFocus,
      handleSelectEpisode,
      imageHeaders,
      isPlayerBusy,
      preferEpisodeFocus,
      resolvingError,
    ]
  );

  const episodeKeyExtractor = useCallback(
    (item: EpisodeItem, index: number) =>
      item.id || `ep-${item.seasonNumber}-${item.episodeNumber}-${index}`,
    []
  );

  return (
    <View style={styles.container}>
      {!(activeStream && activeEpisode) && (
        <ImageBackground
          source={
            backdropUri ? { uri: backdropUri, headers: imageHeaders } : undefined
          }
          style={styles.backgroundImage}
          resizeMode="cover"
          onError={() => {
            if (backdropUri.endsWith('.webp')) {
              setBackdropUri(backdropUri.replace(/\.webp$/, '.jpg'));
            }
          }}
        >
        <View style={styles.scrimOverlay}>
          <View
            style={styles.pageContent}
            pointerEvents={isPlayerBusy ? 'none' : 'auto'}
          >
            {/* Ust Bar */}
            <View style={styles.topNavRow}>
              <Pressable
                focusable={!isPlayerBusy}
                android_disableSound={true}
                onPress={onBack}
                style={({ focused }) => [
                  styles.navBackButton,
                  focused && styles.navBackButtonFocused,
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
                        styles.navBackText,
                        focused && styles.navBackTextFocused,
                      ]}
                    >
                      Geri
                    </Text>
                  </>
                )}
              </Pressable>
              <Text style={styles.brandTitle}>PIVOT</Text>
            </View>

            {/* Kompakt Sinematik Hero Satiri */}
            <View style={styles.heroRow}>
              <View style={styles.posterFrame}>
                <Image
                  source={{ uri: posterUri, headers: imageHeaders }}
                  style={styles.posterImage}
                  resizeMode="cover"
                  resizeMethod="resize"
                  fadeDuration={0}
                  onError={() => {
                    if (posterUri.endsWith('.webp')) {
                      setPosterUri(posterUri.replace(/\.webp$/, '.jpg'));
                    }
                  }}
                />
              </View>

              <View style={styles.heroInfoCol}>
                <Text style={styles.seriesTitle} numberOfLines={1}>
                  {detail?.title || series.title}
                </Text>

                {/* Temiz Tek Satir Meta Seridi */}
                <View style={styles.metaLineRow}>
                  {imdbValue ? (
                    <View style={styles.imdbBadge}>
                      <Text style={styles.imdbText}>IMDb {imdbValue}</Text>
                    </View>
                  ) : null}

                  {yearValue ? (
                    <Text style={styles.metaValueText}>{yearValue}</Text>
                  ) : null}

                  {seasonsList.length > 0 ? (
                    <Text style={styles.metaValueText}>
                      {hasMultipleSeasons
                        ? `${seasonsList.length} Sezon`
                        : `${episodes.length} Bölüm`}
                    </Text>
                  ) : null}

                  {genresText ? (
                    <Text style={styles.metaGenresText} numberOfLines={1}>
                      {genresText}
                    </Text>
                  ) : null}

                  <View style={styles.hdBadge}>
                    <Text style={styles.hdBadgeText}>HD</Text>
                  </View>
                </View>

                <Text style={styles.overviewText} numberOfLines={2}>
                  {detail?.description ||
                    series.overview ||
                    `${series.title} dizisini tüm bölümleriyle HD kalitede izleyebilirsiniz.`}
                </Text>
              </View>
            </View>

            {/* ALT ALAN: SEZON & BOLUM LISTESI */}
            <View style={styles.episodesArea}>
              {loading ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="small" color="#E50914" />
                  <Text style={styles.loadingText}>
                    Bölümler yükleniyor...
                  </Text>
                </View>
              ) : seasonsList.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    Bu dizi için henüz bölüm eklenmemiş.
                  </Text>
                </View>
              ) : hasMultipleSeasons ? (
                /* COKLU SEZON: Sol Dikey Sezon Rayi + Sag Netflix Bolum Satirlari */
                <View style={styles.splitContainer}>
                  <TVFocusGuideView
                    trapFocusLeft={true}
                    style={styles.seasonRailCol}
                  >
                    <Text style={styles.columnHeading}>Sezonlar</Text>
                    <View style={styles.listWrapper}>
                      <FlatList
                        ref={seasonListRef}
                        data={seasonsList}
                        extraData={`${activeSeasonNumber}-${isPlayerBusy}`}
                        scrollEnabled={!isPlayerBusy}
                        renderItem={renderSeasonItem}
                        keyExtractor={seasonKeyExtractor}
                        showsVerticalScrollIndicator={false}
                        removeClippedSubviews={true}
                        initialNumToRender={10}
                        windowSize={5}
                        contentContainerStyle={styles.seasonListContent}
                      />
                    </View>
                  </TVFocusGuideView>

                  <TVFocusGuideView
                    trapFocusRight={true}
                    style={styles.episodesRightCol}
                  >
                    <View style={styles.sectionHeadingRow}>
                      <Text style={styles.columnHeading}>
                        {currentSeason?.title || 'Bölümler'}
                      </Text>
                      <Text style={styles.episodeCountLabel}>
                        {episodes.length} Bölüm
                      </Text>
                    </View>
                    {episodes.length > 0 ? (
                      <View style={styles.listWrapper}>
                        <FlatList
                          ref={episodesListRef}
                          data={episodes}
                          extraData={`${activeSeasonNumber}-${isPlayerBusy}`}
                          scrollEnabled={!isPlayerBusy}
                          renderItem={renderEpisodeItem}
                          keyExtractor={episodeKeyExtractor}
                          showsVerticalScrollIndicator={false}
                          removeClippedSubviews={true}
                          initialNumToRender={8}
                          maxToRenderPerBatch={10}
                          windowSize={5}
                          contentContainerStyle={styles.episodesListContent}
                        />
                      </View>
                    ) : (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyText}>
                          Bu sezona ait bölüm bulunamadı.
                        </Text>
                      </View>
                    )}
                  </TVFocusGuideView>
                </View>
              ) : (
                /* TEK SEZON: "1. Sezon" butonu YOK, dogrudan tam genislikte Bolumler */
                <View style={styles.singleSeasonCol}>
                  <View style={styles.sectionHeadingRow}>
                    <Text style={styles.columnHeading}>Bölümler</Text>
                    <Text style={styles.episodeCountLabel}>
                      {episodes.length} Bölüm
                    </Text>
                  </View>
                  {episodes.length > 0 ? (
                    <View style={styles.listWrapper}>
                      <FlatList
                        ref={episodesListRef}
                        data={episodes}
                        extraData={`${activeSeasonNumber}-${isPlayerBusy}`}
                        scrollEnabled={!isPlayerBusy}
                        renderItem={renderEpisodeItem}
                        keyExtractor={episodeKeyExtractor}
                        showsVerticalScrollIndicator={false}
                        removeClippedSubviews={true}
                        initialNumToRender={8}
                        maxToRenderPerBatch={10}
                        windowSize={5}
                        contentContainerStyle={styles.episodesListContent}
                      />
                    </View>
                  ) : (
                    <View style={styles.emptyBox}>
                      <Text style={styles.emptyText}>
                        Bu dizi için bölüm bulunamadı.
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>
        </View>
        </ImageBackground>
      )}

      {/* Bolum Akisi Cozumleniyor Katmani */}
      {resolvingEpisode && (
        <View style={styles.resolvingOverlay}>
          <ActivityIndicator size="large" color="#E50914" />
          <Text style={styles.resolvingText}>
            {resolvingEpisode.episode.title} hazırlanıyor...
          </Text>
          <StreamResolverBridge
            embedUrl={resolvingEpisode.embedUrl}
            refererUrl={resolvingEpisode.episode.detailUrl}
            sourceName="Bölüm Oynatıcı"
            onResolved={handleStreamResolved}
            onError={handleStreamError}
          />
        </View>
      )}

      {/* Bolum Yukleme Hata Katmani */}
      {resolvingError && (
        <View style={styles.resolvingOverlay}>
          <View style={styles.errorDot} />
          <Text style={styles.errorModalTitle}>Bölüm Bağlantı Sorunu</Text>
          <Text style={styles.errorModalDesc}>{resolvingError}</Text>
          <View style={styles.errorButtonsRow}>
            {episodeSources.length > 1 && (
              <Pressable
                focusable={true}
                hasTVPreferredFocus={true}
                android_disableSound={true}
                onPress={() => {
                  const nextIdx =
                    (currentSourceIndex + 1) % episodeSources.length;
                  handleSwitchEpisodeSource(episodeSources[nextIdx], nextIdx);
                }}
                style={({ focused }) => [
                  styles.errorButton,
                  styles.errorButtonPrimary,
                  focused && styles.errorButtonPrimaryFocused,
                ]}
              >
                <Text style={styles.errorButtonText}>
                  {`Diğer Kaynağa Geç (${((currentSourceIndex + 1) % episodeSources.length) + 1}/${episodeSources.length})`}
                </Text>
              </Pressable>
            )}
            <Pressable
              focusable={true}
              hasTVPreferredFocus={episodeSources.length <= 1}
              android_disableSound={true}
              onPress={() => setResolvingError(null)}
              style={({ focused }) => [
                styles.errorButton,
                styles.errorButtonSecondary,
                focused && styles.errorButtonSecondaryFocused,
              ]}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.errorButtonText,
                    focused && styles.errorButtonTextDark,
                  ]}
                >
                  Kapat
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      )}

      {/* Native TV Video Oynatici */}
      {activeStream && activeEpisode && (
        <TVVideoPlayer
          movieTitle={detail?.title || series.title}
          episodeTitle={activeEpisode.title}
          stream={activeStream}
          sources={episodeSources}
          currentSourceIndex={currentSourceIndex}
          watchPartyMedia={{
            providerId: provider.id,
            mediaType: 'series',
            title: detail?.title || series.title,
            episodeTitle: activeEpisode.title,
            detailUrl: series.detailUrl,
            episodeUrl: activeEpisode.detailUrl,
            posterUrl: posterUri,
            sourceIndex: currentSourceIndex,
          }}
          hasNextEpisode={!!nextEpisode}
          onNextEpisode={() => {
            if (nextEpisode) {
              setActiveStream(null);
              handleSelectEpisode(nextEpisode);
            }
          }}
          onClose={() => {
            setActiveStream(null);
            setActiveEpisode(null);
          }}
          onSwitchSource={(newSource, newIndex) => {
            handleSwitchEpisodeSource(newSource, newIndex);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0E12',
  },
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  scrimOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 14, 18, 0.90)',
  },
  pageContent: {
    flex: 1,
    paddingHorizontal: 44,
    paddingTop: 22,
  },
  /* UST BAR */
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
  },
  navBackButtonFocused: {
    backgroundColor: '#FFFFFF',
  },
  navBackText: {
    fontSize: 13.5,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  navBackTextFocused: {
    color: '#0B0C10',
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: 2,
  },
  /* KOMPAKT HERO BILGI SATIRI */
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  posterFrame: {
    width: 88,
    height: 126,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#171922',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  posterImage: {
    width: '100%',
    height: '100%',
  },
  heroInfoCol: {
    flex: 1,
    marginLeft: 22,
    justifyContent: 'center',
  },
  seriesTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    marginBottom: 7,
  },
  metaLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  imdbBadge: {
    backgroundColor: 'rgba(245, 197, 24, 0.18)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 5,
  },
  imdbText: {
    fontSize: 12.5,
    color: '#F5C518',
    fontWeight: '800',
  },
  metaValueText: {
    fontSize: 13,
    color: '#D1D5DB',
    fontWeight: '700',
  },
  metaGenresText: {
    fontSize: 13,
    color: '#9BA0AE',
    fontWeight: '600',
    maxWidth: 320,
  },
  hdBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hdBadgeText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  overviewText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: '#B8BBC6',
  },
  /* BOLUMLER VE SEZONLAR ALANI */
  episodesArea: {
    flex: 1,
    overflow: 'hidden',
  },
  listWrapper: {
    flex: 1,
    overflow: 'hidden',
  },
  splitContainer: {
    flex: 1,
    flexDirection: 'row',
    gap: 20,
  },
  seasonRailCol: {
    width: 178,
    height: '100%',
  },
  episodesRightCol: {
    flex: 1,
    height: '100%',
  },
  singleSeasonCol: {
    flex: 1,
    height: '100%',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  columnHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#E5E7EB',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  episodeCountLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#8E929F',
    marginBottom: 10,
  },
  seasonListContent: {
    paddingBottom: 60,
  },
  episodesListContent: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 80,
  },
  /* SOL DIKEY SEZON RAYI */
  seasonRailItem: {
    height: 48,
    marginBottom: 6,
    borderRadius: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    overflow: 'hidden',
  },
  seasonRailItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  seasonRailItemFocused: {
    backgroundColor: '#FFFFFF',
  },
  seasonActiveStrip: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 2,
    backgroundColor: '#E50914',
  },
  seasonActiveStripFocused: {
    backgroundColor: '#E50914',
  },
  seasonRailTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#9BA0AE',
    paddingLeft: 4,
  },
  seasonRailTitleActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  seasonRailTitleFocused: {
    color: '#0B0C10',
    fontWeight: '900',
  },
  seasonRailCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6E7381',
    marginLeft: 8,
    fontVariant: ['tabular-nums'],
  },
  seasonRailCountFocused: {
    color: '#3A3E4A',
  },
  /* NETFLIX / PRIME YATAY BOLUM SATIRI (CERCEVESIZ SOFT-FOCUS) */
  episodeRowPressable: {
    marginBottom: 8,
    borderRadius: 10,
  },
  episodeRowCard: {
    height: 76,
    borderRadius: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
  },
  episodeRowCardNormal: {
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
  },
  episodeRowCardFocused: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  episodeActiveStrip: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderRadius: 2,
    backgroundColor: '#E50914',
  },
  episodeIndexText: {
    width: 28,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: '#7A8090',
    fontVariant: ['tabular-nums'],
  },
  episodeIndexTextFocused: {
    color: '#FFFFFF',
  },
  episodeThumbWrap: {
    width: 108,
    height: 58,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#181A22',
  },
  episodeThumbImage: {
    width: '100%',
    height: '100%',
  },
  episodeThumbScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 9, 13, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodePlayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(17, 18, 24, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 1,
  },
  episodePlayCircleFocused: {
    backgroundColor: '#E50914',
  },
  episodeInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  episodeRowTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#C8CCD6',
  },
  episodeRowTitleFocused: {
    color: '#FFFFFF',
  },
  episodeRowMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8E929F',
    marginTop: 4,
  },
  episodeRowMetaFocused: {
    color: '#D1D5DB',
  },
  episodeRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langBadgeDub: {
    backgroundColor: 'rgba(229, 9, 20, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  langBadgeDubFocused: {
    backgroundColor: 'rgba(229, 9, 20, 0.42)',
  },
  langBadgeSub: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  langBadgeSubFocused: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  langBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  watchPill: {
    backgroundColor: '#E50914',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  watchPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 14,
    color: '#9BA0AE',
    marginLeft: 10,
    fontWeight: '600',
  },
  emptyBox: {
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 14,
    color: '#7A8090',
  },
  /* COZUMLEME VE HATA KATMANLARI */
  resolvingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(13, 14, 18, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9998,
    padding: 32,
  },
  resolvingText: {
    fontSize: 16,
    color: '#FFFFFF',
    marginTop: 16,
    fontWeight: '700',
  },
  errorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E50914',
    marginBottom: 12,
  },
  errorModalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  errorModalDesc: {
    fontSize: 14.5,
    color: '#B8BBC6',
    textAlign: 'center',
    marginBottom: 24,
    maxWidth: 440,
    lineHeight: 21,
  },
  errorButtonsRow: {
    flexDirection: 'row',
    gap: 14,
  },
  errorButton: {
    paddingHorizontal: 22,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorButtonPrimary: {
    backgroundColor: 'rgba(229, 9, 20, 0.85)',
  },
  errorButtonPrimaryFocused: {
    backgroundColor: '#E50914',
  },
  errorButtonSecondary: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  errorButtonSecondaryFocused: {
    backgroundColor: '#FFFFFF',
  },
  errorButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  errorButtonTextDark: {
    color: '#0B0C10',
  },
});
