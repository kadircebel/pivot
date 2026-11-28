import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TVFocusableCard } from '../components/TVFocusableCard';
import { CacheStatusBadge } from '../components/CacheStatusBadge';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { logError } from '../services/appLogger';
import {
  cacheKeys,
  contentCache,
  MAX_ITEMS_PER_LIST,
  PaginatedCacheData,
} from '../services/contentCache';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';
import {
  computeCenteredGridOffset,
  GRID_PADDING_TOP,
  GRID_ROW_HEIGHT,
} from '../utils/gridScroll';

interface MoviesScreenProps {
  sidebarFocusTag?: number;
  onSelectMovie?: (item: MediaItem) => void;
}

export const MoviesScreen: React.FC<MoviesScreenProps> = ({
  sidebarFocusTag,
  onSelectMovie,
}) => {
  const provider = ProviderRegistry.getActiveProvider();
  const [initialCached] = useState(() =>
    contentCache.get<PaginatedCacheData>(cacheKeys.movies(provider.id))
  );

  const [movies, setMovies] = useState<MediaItem[]>(
    () => initialCached?.data.items ?? []
  );
  const [page, setPage] = useState<number>(
    () => initialCached?.data.currentPage ?? 1
  );
  const [totalPages, setTotalPages] = useState<number>(
    () => initialCached?.data.totalPages ?? 1
  );
  const [hasNextPage, setHasNextPage] = useState<boolean>(
    () => initialCached?.data.hasNextPage ?? true
  );
  const [initialLoading, setInitialLoading] = useState<boolean>(
    () => !initialCached
  );
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [dataSource, setDataSource] = useState<'fresh' | 'cached'>(() =>
    initialCached ? 'cached' : 'fresh'
  );
  const [fetchedAt, setFetchedAt] = useState<number | null>(
    () => initialCached?.fetchedAt ?? null
  );

  const flatListRef = useRef<FlatList<MediaItem>>(null);
  const lastRowIndexRef = useRef<number>(0);
  const viewportHeightRef = useRef<number>(460);
  const scrollYRef = useRef<number>(0);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const handleScroll = useCallback((e: any) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const handleListLayout = useCallback((e: any) => {
    viewportHeightRef.current = e.nativeEvent.layout.height;
  }, []);

  const getOffsetForRow = useCallback((rowIndex: number) => {
    return computeCenteredGridOffset({
      rowIndex,
      totalItems: moviesRef.current.length,
      numColumns: 5,
      viewportHeight: viewportHeightRef.current,
      rowHeight: GRID_ROW_HEIGHT,
      paddingTop: GRID_PADDING_TOP,
      paddingBottom: 24,
      footerHeight: 60,
    });
  }, []);

  const moviesRef = useRef<MediaItem[]>(initialCached?.data.items ?? []);
  const isFetchingRef = useRef<boolean>(false);
  const pageRef = useRef<number>(initialCached?.data.currentPage ?? 1);
  const totalPagesRef = useRef<number>(initialCached?.data.totalPages ?? 1);
  const hasNextRef = useRef<boolean>(initialCached?.data.hasNextPage ?? true);

  // İlk Sayfayı Yükle (Önbellekte yoksa)
  useEffect(() => {
    if (initialCached) {
      return;
    }
    let isMounted = true;
    const fetchFirstPage = async () => {
      setInitialLoading(true);
      isFetchingRef.current = true;
      try {
        const res = await provider.getMovies(1);
        if (isMounted && res && res.items && res.items.length > 0) {
          moviesRef.current = res.items;
          setMovies(res.items);
          pageRef.current = res.currentPage;
          setPage(res.currentPage);
          hasNextRef.current = res.hasNextPage;
          setHasNextPage(res.hasNextPage);
          if (res.totalPages) {
            totalPagesRef.current = res.totalPages;
            setTotalPages(res.totalPages);
          }
          const saved = contentCache.set<PaginatedCacheData>(
            cacheKeys.movies(provider.id),
            {
              items: res.items,
              currentPage: res.currentPage,
              totalPages: res.totalPages || 1,
              hasNextPage: res.hasNextPage,
            }
          );
          setDataSource('fresh');
          setFetchedAt(saved.fetchedAt);
        }
      } catch (err) {
        logError('MoviesScreen', 'fetch_error', err, { provider: provider.id, page: 1 });
        console.warn('MoviesScreen fetchFirstPage error:', err);
      } finally {
        if (isMounted) {
          isFetchingRef.current = false;
          setInitialLoading(false);
        }
      }
    };

    fetchFirstPage();
    return () => {
      isMounted = false;
    };
  }, [initialCached, provider]);

  // Sonraki Sayfayı Arka Planda Yükle ve Alta Ekle (Otomatik Sonsuz Kaydırma)
  const loadMore = useCallback(async () => {
    if (isFetchingRef.current || !hasNextRef.current) {
      return;
    }

    isFetchingRef.current = true;
    setLoadingMore(true);

    const nextPage = pageRef.current + 1;
    try {
      const res = await provider.getMovies(nextPage);
      if (res && res.items && res.items.length > 0) {
        const prev = moviesRef.current;
        const existingIds = new Set(prev.map((m) => m.id));
        const newUnique = res.items.filter((m) => !existingIds.has(m.id));
        const merged = [...prev, ...newUnique];
        moviesRef.current = merged;
        setMovies(merged);

        pageRef.current = res.currentPage;
        setPage(res.currentPage);

        hasNextRef.current = res.hasNextPage;
        setHasNextPage(res.hasNextPage);

        if (res.totalPages) {
          totalPagesRef.current = res.totalPages;
          setTotalPages(res.totalPages);
        }

        if (merged.length <= MAX_ITEMS_PER_LIST) {
          contentCache.set<PaginatedCacheData>(cacheKeys.movies(provider.id), {
            items: merged,
            currentPage: res.currentPage,
            totalPages: res.totalPages || totalPagesRef.current,
            hasNextPage: res.hasNextPage,
          });
        }
      } else {
        hasNextRef.current = false;
        setHasNextPage(false);
      }
    } catch (err) {
      logError('MoviesScreen', 'fetch_error', err, { provider: provider.id, page: nextPage });
      console.warn('MoviesScreen loadMore error:', err);
    } finally {
      isFetchingRef.current = false;
      setLoadingMore(false);
    }
  }, [provider]);

  // TV D-Pad Kumanda: Odaklanan satırı dikey ortala, ilk satırı tepede ve son satırı tüm başlıklarıyla ekranda tut
  const handleItemFocus = useCallback(
    (index: number) => {
      const rowIndex = Math.floor(index / 5);
      if (rowIndex !== lastRowIndexRef.current) {
        lastRowIndexRef.current = rowIndex;
        const targetOffset = getOffsetForRow(rowIndex);
        flatListRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = setTimeout(() => {
          const latestOffset = getOffsetForRow(lastRowIndexRef.current);
          if (Math.abs(scrollYRef.current - latestOffset) > 6) {
            flatListRef.current?.scrollToOffset({
              offset: latestOffset,
              animated: true,
            });
          }
        }, 280);
      }

      // Liste sonuna 3 satır (15 film) kala bir sonraki sayfayı erkenden çek
      if (
        index >= moviesRef.current.length - 15 &&
        !isFetchingRef.current &&
        hasNextRef.current
      ) {
        loadMore();
      }
    },
    [getOffsetForRow, loadMore]
  );

  // Yeni sayfa eklendiğinde Android ScrollView'ın satır hizasını bozmasını önle
  useEffect(() => {
    if (lastRowIndexRef.current > 0) {
      const targetOffset = getOffsetForRow(lastRowIndexRef.current);
      const timer = setTimeout(() => {
        if (Math.abs(scrollYRef.current - targetOffset) > 6) {
          flatListRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [getOffsetForRow, movies.length]);

  const keyExtractor = useCallback(
    (item: MediaItem, index: number) => `${item.id}-${index}`,
    []
  );

  const handleCardFocus = useCallback(
    (_item: MediaItem, index?: number) => {
      if (index !== undefined) {
        handleItemFocus(index);
      }
    },
    [handleItemFocus]
  );

  const renderCard = useCallback(
    ({ item, index }: { item: MediaItem; index: number }) => (
      <TVFocusableCard
        item={item}
        width={140}
        height={170}
        cardIndex={index}
        hasTVPreferredFocus={index === 0}
        nextFocusLeft={index % 5 === 0 ? sidebarFocusTag : undefined}
        onFocus={handleCardFocus}
        onPress={onSelectMovie}
      />
    ),
    [handleCardFocus, onSelectMovie, sidebarFocusTag]
  );

  // Sabit yükseklikli alt bilgi (yüklenirken layout kaymasını ve titremeyi kesin olarak önler)
  const renderFooter = useCallback(() => {
    if (loadingMore) {
      return (
        <View style={styles.footerContainer}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.footerLoadingText}>
            Daha fazla film yükleniyor (Sayfa {pageRef.current + 1})...
          </Text>
        </View>
      );
    }
    if (!hasNextPage && movies.length > 0) {
      return (
        <View style={styles.footerContainer}>
          <Text style={styles.footerEndText}>
            Tüm filmler yüklendi ({movies.length} Film)
          </Text>
        </View>
      );
    }
    return <View style={styles.footerContainer} />;
  }, [hasNextPage, loadingMore, movies.length]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.headerTitle}>Tüm Filmler Kataloğu</Text>
          {!initialLoading && movies.length > 0 ? (
            <>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>Sayfa {page} / {totalPages}</Text>
              </View>
              <View style={{ marginLeft: 10 }}>
                <CacheStatusBadge source={dataSource} fetchedAt={fetchedAt} />
              </View>
            </>
          ) : null}
        </View>
        <Text style={styles.headerSubtitle}>
          {movies.length > 0
            ? `${movies.length} Film Yüklendi • Otomatik Sayfalama Aktif`
            : 'En son çıkan vizyon filmleri ve HD arşiv'}
        </Text>
      </View>

      {initialLoading ? (
        <View style={styles.loaderBox}>
          <Pressable
            focusable={true}
            hasTVPreferredFocus={true}
            android_disableSound={true}
            accessible={false}
            style={styles.loadingFocusAnchor}
          />
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Filmler yükleniyor...</Text>
        </View>
      ) : (
        <View style={styles.listWrapper} onLayout={handleListLayout}>
          <FlatList
            key="movies-grid-5col"
            ref={flatListRef}
            data={movies}
            extraData={sidebarFocusTag}
            renderItem={renderCard}
            keyExtractor={keyExtractor}
            onScroll={handleScroll}
            scrollEventThrottle={150}
            numColumns={5}
            columnWrapperStyle={styles.columnWrapper}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.gridContent}
            // TV D-Pad Odaklanma ve Kesintisiz Sayfalama:
            removeClippedSubviews={false}
            windowSize={11}
            initialNumToRender={30}
            maxToRenderPerBatch={30}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            ListFooterComponent={renderFooter}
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
    paddingLeft: 64, // Sol menünün bittiği yerden başlar
    paddingTop: 16,
  },
  header: {
    paddingHorizontal: 46, // Kartlar ile tam 46px simetrik hizalama
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  countBadge: {
    marginLeft: 14,
    backgroundColor: 'rgba(229, 9, 20, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(229, 9, 20, 0.4)',
  },
  countText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  flatList: {
    flex: 1,
  },
  listWrapper: {
    flex: 1,
    overflow: 'hidden',
  },
  loaderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingFocusAnchor: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  loadingText: {
    color: Colors.textSecondary,
    fontSize: 14,
    marginTop: 12,
  },
  gridContent: {
    paddingTop: GRID_PADDING_TOP,
    paddingHorizontal: 46, // 46px sol ve sağ kenar boşluğu -> Ekranda tam ortalı, sol menüden 46px uzakta
    paddingBottom: 24,
  },
  columnWrapper: {
    gap: 26, // 5 kart (140) + 4 boşluk (26) = 804px. 804 + 92 = 896px = Tam içerik genişliği
    marginBottom: 10, // Kart yüksekliği 230 + margin 10 = Tam 240px satır yüksekliği (ROW_HEIGHT = 240)
  },
  footerContainer: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  footerLoadingText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  footerEndText: {
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});

