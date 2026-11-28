import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, TVFocusGuideView, View } from 'react-native';
import { TVExitConfirmModal } from '../components/TVExitConfirmModal';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { MovieDetailScreen } from '../screens/MovieDetailScreen';
import { MoviesScreen } from '../screens/MoviesScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { SeriesDetailScreen } from '../screens/SeriesDetailScreen';
import { SeriesScreen } from '../screens/SeriesScreen';
import { SourceSelectionScreen } from '../screens/SourceSelectionScreen';
import { WatchPartyScreen } from '../screens/WatchPartyScreen';
import { logEvent } from '../services/appLogger';
import { cacheKeys, contentCache } from '../services/contentCache';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';
import { SectionId, TVSidebar, TVSidebarHandle } from './TVSidebar';

export type SectionType = SectionId;

export const TVMainContainer: React.FC = () => {
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [lastSourceId, setLastSourceId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionType>('home');
  const [selectedMovie, setSelectedMovie] = useState<MediaItem | null>(null);
  const [sidebarFocusTag, setSidebarFocusTag] = useState<number | undefined>(undefined);
  const [showExitModal, setShowExitModal] = useState<boolean>(false);
  const [refreshCounters, setRefreshCounters] = useState({
    home: 0,
    movies: 0,
    series: 0,
    categories: 0,
    search: 0,
  });

  const sidebarRef = useRef<TVSidebarHandle>(null);
  const isSidebarFocusedRef = useRef<boolean>(false);

  const handleSelectSource = useCallback((providerId: string) => {
    ProviderRegistry.setActiveProvider(providerId);
    logEvent('Sources', 'select', { provider: providerId });
    setLastSourceId(providerId);
    setSelectedSourceId(providerId);
    setActiveSection('home');
    setSelectedMovie(null);
    setShowExitModal(false);
  }, []);

  const handleSelectSection = useCallback((section: SectionType) => {
    if (section === 'sources') {
      setSelectedMovie(null);
      setSelectedSourceId(null);
      setActiveSection('home');
      return;
    }
    setActiveSection(section);
  }, []);

  const handleRefreshActiveSection = useCallback(() => {
    if (
      !selectedSourceId ||
      activeSection === 'sources' ||
      activeSection === 'watchParty'
    ) {
      return;
    }
    logEvent('Cache', 'manual_refresh', {
      provider: selectedSourceId,
      section: activeSection,
    });

    if (activeSection === 'home') {
      contentCache.delete(cacheKeys.home(selectedSourceId));
    } else if (activeSection === 'movies') {
      contentCache.delete(cacheKeys.movies(selectedSourceId));
    } else if (activeSection === 'series') {
      contentCache.delete(cacheKeys.series(selectedSourceId));
    } else if (activeSection === 'categories') {
      contentCache.clearByPrefix(`${selectedSourceId}:category:`);
    } else if (activeSection === 'search') {
      contentCache.delete(cacheKeys.searchPopular(selectedSourceId));
    }

    setRefreshCounters((prev) => ({
      ...prev,
      [activeSection]: prev[activeSection] + 1,
    }));
  }, [activeSection, selectedSourceId]);

  const handleSelectMovie = useCallback((item: MediaItem) => {
    setSelectedMovie(item);
  }, []);

  const handleBackFromDetail = useCallback(() => {
    setSelectedMovie(null);
  }, []);

  const handleSidebarFocusChange = useCallback((focused: boolean) => {
    isSidebarFocusedRef.current = focused;
  }, []);

  const handleCancelExit = useCallback(() => {
    setShowExitModal(false);
    if (selectedSourceId) {
      setTimeout(() => {
        sidebarRef.current?.focusActiveItem();
      }, 60);
    }
  }, [selectedSourceId]);

  const handleConfirmExit = useCallback(() => {
    setShowExitModal(false);
    BackHandler.exitApp();
  }, []);

  // Kumanda Geri tuşu hiyerarşisi:
  // Çıkış Onayı açıkken -> Kapat | Kaynaklar / Açık Menü -> Çıkış Onayı |
  // Diğer bölümler -> Anasayfa | Anasayfa -> Sol Menüyü aç
  useEffect(() => {
    if (selectedMovie) return;

    const onBackPress = () => {
      if (showExitModal) {
        handleCancelExit();
        return true;
      }
      if (!selectedSourceId) {
        setShowExitModal(true);
        return true;
      }
      if (isSidebarFocusedRef.current) {
        setShowExitModal(true);
        return true;
      }
      if (activeSection !== 'home') {
        setActiveSection('home');
        return true;
      }
      sidebarRef.current?.focusActiveItem();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [
    activeSection,
    handleCancelExit,
    selectedMovie,
    selectedSourceId,
    showExitModal,
  ]);

  // Açılışta veya Kaynaklar seçildiğinde: Kaynak Seçim Ana Ekranını göster
  if (!selectedSourceId) {
    return (
      <View style={styles.container}>
        <SourceSelectionScreen
          lastSelectedId={lastSourceId}
          onSelectSource={handleSelectSource}
        />
        <TVExitConfirmModal
          visible={showExitModal}
          onCancel={handleCancelExit}
          onConfirmExit={handleConfirmExit}
        />
      </View>
    );
  }

  // Eğer bir film veya dizi seçilmişse ilgili Detay ve Oynatıcı ekranını göster (Sol menü detay ekranlarında yer almaz)
  if (selectedMovie) {
    const isSeries =
      selectedMovie.type === 'series' ||
      selectedMovie.detailUrl.includes('/dizi/') ||
      selectedMovie.detailUrl.includes('/season/');

    return (
      <View style={styles.fullscreenDetail}>
        {isSeries ? (
          <SeriesDetailScreen
            series={selectedMovie}
            onBack={handleBackFromDetail}
          />
        ) : (
          <MovieDetailScreen
            movie={selectedMovie}
            onBack={handleBackFromDetail}
          />
        )}
      </View>
    );
  }

  const activeProvider = ProviderRegistry.getActiveProvider();
  const supportsSeries = activeProvider.supportsSeries !== false;

  return (
    <View style={styles.container}>
      {/* Ana İçerik Ekranı (İlk odak önce ana içerik ve ilk satıra verilir, üst/alt uçlarda menüye kaçış engellenir) */}
      <TVFocusGuideView
        trapFocusUp={true}
        trapFocusDown={true}
        style={styles.contentArea}
      >
        {activeSection === 'home' && (
          <HomeScreen
            key={`${selectedSourceId}-${refreshCounters.home}`}
            sidebarFocusTag={sidebarFocusTag}
            onSelectMovie={handleSelectMovie}
          />
        )}
        {activeSection === 'movies' && (
          <MoviesScreen
            key={`${selectedSourceId}-${refreshCounters.movies}`}
            sidebarFocusTag={sidebarFocusTag}
            onSelectMovie={handleSelectMovie}
          />
        )}
        {activeSection === 'categories' && (
          <CategoriesScreen
            key={selectedSourceId}
            refreshNonce={refreshCounters.categories}
            sidebarFocusTag={sidebarFocusTag}
            onSelectMovie={handleSelectMovie}
          />
        )}
        {activeSection === 'series' && supportsSeries && (
          <SeriesScreen
            key={`${selectedSourceId}-${refreshCounters.series}`}
            sidebarFocusTag={sidebarFocusTag}
            onSelectSeries={handleSelectMovie}
          />
        )}
        {activeSection === 'search' && (
          <SearchScreen
            key={`${selectedSourceId}-${refreshCounters.search}`}
            sidebarFocusTag={sidebarFocusTag}
            onSelectMovie={handleSelectMovie}
          />
        )}
        {activeSection === 'watchParty' && (
          <WatchPartyScreen
            key={`${selectedSourceId}-watch-party`}
            sidebarFocusTag={sidebarFocusTag}
          />
        )}
      </TVFocusGuideView>

      {/* Sol TV Navigasyon Menüsü (D-pad ile sola gidildiğinde açılır) */}
      <TVSidebar
        ref={sidebarRef}
        activeSection={activeSection}
        activeProviderName={activeProvider.name}
        supportsSeries={supportsSeries}
        onSelectSection={handleSelectSection}
        onRefreshPress={handleRefreshActiveSection}
        onFocusChange={handleSidebarFocusChange}
        onActiveFocusTagChange={setSidebarFocusTag}
      />

      {/* Uygulamadan Çıkış Onay Penceresi */}
      <TVExitConfirmModal
        visible={showExitModal}
        onCancel={handleCancelExit}
        onConfirmExit={handleConfirmExit}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    flexDirection: 'row',
  },
  contentArea: {
    flex: 1,
    height: '100%',
    backgroundColor: Colors.background,
  },
  fullscreenDetail: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
