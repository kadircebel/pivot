import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { HorizontalMediaRow } from '../components/HorizontalMediaRow';
import { TVFocusableButton } from '../components/TVFocusableButton';
import { CacheStatusBadge } from '../components/CacheStatusBadge';
import { HomeData } from '../core/interfaces/IMovieSourceProvider';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { logError } from '../services/appLogger';
import { cacheKeys, contentCache } from '../services/contentCache';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';

interface HomeScreenProps {
  sidebarFocusTag?: number;
  onSelectMovie?: (item: MediaItem) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  sidebarFocusTag,
  onSelectMovie,
}) => {
  const provider = ProviderRegistry.getActiveProvider();
  const [initialCached] = useState(() =>
    contentCache.get<HomeData>(cacheKeys.home(provider.id))
  );

  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [homeData, setHomeData] = useState<HomeData | null>(
    () => initialCached?.data ?? null
  );
  const [dataSource, setDataSource] = useState<'fresh' | 'cached'>(() =>
    initialCached ? 'cached' : 'fresh'
  );
  const [fetchedAt, setFetchedAt] = useState<number | null>(
    () => initialCached?.fetchedAt ?? null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await provider.getHome();
      setHomeData(data);
      if (data.sections.length > 0 || data.featured.length > 0) {
        const saved = contentCache.set<HomeData>(cacheKeys.home(provider.id), data);
        setDataSource('fresh');
        setFetchedAt(saved.fetchedAt);
      }
    } catch (err) {
      logError('HomeScreen', 'load_home_error', err, { provider: provider.id });
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    if (initialCached) {
      return;
    }
    loadData();
  }, [initialCached, loadData]);

  const scrollViewRef = useRef<ScrollView>(null);
  const scrollYRef = useRef<number>(0);
  const rowYOffsetsRef = useRef<Record<number, number>>({});
  const lastRowIndexRef = useRef<number>(0);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const handleScroll = useCallback((e: any) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  // Kumanda odağı: Yalnızca satır gerçekten değiştiğinde dikey kaydırma yap (animasyon ortasında hızı kesme)
  const handleRowFocus = useCallback((sectionIndex: number) => {
    if (sectionIndex === lastRowIndexRef.current) return;
    lastRowIndexRef.current = sectionIndex;
    const targetY = Math.max(0, rowYOffsetsRef.current[sectionIndex] ?? 0);
    scrollViewRef.current?.scrollTo({ y: targetY, animated: true });
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      const latestY = Math.max(
        0,
        rowYOffsetsRef.current[lastRowIndexRef.current] ?? 0
      );
      if (Math.abs(scrollYRef.current - latestY) > 6) {
        scrollViewRef.current?.scrollTo({ y: latestY, animated: true });
      }
    }, 280);
  }, []);

  const handleCardFocus = useCallback((_item: MediaItem) => {
    // Native odak animasyonu TVFocusableCard içinde sıfır gecikmeyle (useNativeDriver) çalışır
  }, []);

  const handleCardPress = useCallback((item: MediaItem) => {
    onSelectMovie?.(item);
  }, [onSelectMovie]);

  const firstNonEmptySectionIdx = homeData
    ? homeData.sections.findIndex((s) => s.items && s.items.length > 0)
    : -1;

  return (
    <View style={styles.screen}>
      {/* Üst TV Başlık ve Önbellek Durum Rozeti */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Text style={styles.brandTitle}>PIVOT</Text>
        </View>

        <CacheStatusBadge
          source={dataSource}
          fetchedAt={fetchedAt}
          loading={loading && !homeData}
        />
      </View>

      {loading && !homeData ? (
        <View style={styles.loadingContainer}>
          <Pressable
            focusable={true}
            hasTVPreferredFocus={true}
            android_disableSound={true}
            accessible={false}
            style={styles.loadingFocusAnchor}
          />
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>İçerikler yükleniyor...</Text>
        </View>
      ) : homeData ? (
        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          onScroll={handleScroll}
          scrollEventThrottle={150}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={false}
          focusable={false}
        >
          {/* Sitenin Sekmelerinden Oluşturulan Netflix Satırları */}
          {homeData.sections.map((section, sectionIndex) => (
            <View
              key={section.id}
              onLayout={(e) => {
                rowYOffsetsRef.current[sectionIndex] = e.nativeEvent.layout.y;
              }}
            >
              <HorizontalMediaRow
                title={section.title}
                items={section.items}
                sectionIndex={sectionIndex}
                sidebarFocusTag={sidebarFocusTag}
                autoFocusFirstCard={sectionIndex === firstNonEmptySectionIdx}
                onCardPress={handleCardPress}
                onCardFocus={handleCardFocus}
                onRowFocus={handleRowFocus}
              />
            </View>
          ))}

          {/* Alt Bilgi */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              {provider.supportsSeries === false
                ? 'Sol Menüden Filmler, Kategoriler, Arama veya Kaynaklar ekranına geçebilirsiniz'
                : 'Sol Menüden Filmler, Kategoriler, Diziler, Arama veya Kaynaklar ekranına geçebilirsiniz'}
            </Text>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>İçerik Yüklenemedi</Text>
          <TVFocusableButton
            label="Yeniden Dene"
            iconText="↻"
            onPress={loadData}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingLeft: 68, // Sol menü (Sidebar) genişliği kadar içerik kaydırma
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    backgroundColor: '#141414',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    zIndex: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.primary,
    letterSpacing: 1.5,
  },
  brandSubtitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1.5,
    marginRight: 16,
  },
  statusBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  statusText: {
    color: Colors.imdbGold,
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 96,
  },
  loadingContainer: {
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
    fontSize: 15,
    marginTop: 14,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  footer: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
});
