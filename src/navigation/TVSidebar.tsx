import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useImperativeHandle,
} from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  findNodeHandle,
} from 'react-native';
import { TVMenuIcon } from '../components/TVMenuIcons';
import { Colors } from '../theme/colors';

export type SectionId =
  | 'sources'
  | 'search'
  | 'home'
  | 'movies'
  | 'categories'
  | 'series'
  | 'watchParty';

export interface TVMenuItem {
  id: SectionId;
  label: string;
  icon: string;
}

export interface TVSidebarHandle {
  focusActiveItem: () => void;
}

export const MENU_ITEMS: TVMenuItem[] = [
  { id: 'sources', label: 'Kaynaklar', icon: 'sources' },
  { id: 'search', label: 'Arama', icon: 'search' },
  { id: 'home', label: 'Anasayfa', icon: 'home' },
  { id: 'movies', label: 'Filmler', icon: 'movies' },
  { id: 'categories', label: 'Kategoriler', icon: 'categories' },
  { id: 'series', label: 'Diziler', icon: 'series' },
  { id: 'watchParty', label: 'Birlikte İzle', icon: 'watchParty' },
];

interface TVSidebarProps {
  activeSection: SectionId;
  activeProviderName?: string;
  supportsSeries?: boolean;
  onSelectSection: (sectionId: SectionId) => void;
  onRefreshPress?: () => void;
  onFocusChange?: (isSidebarFocused: boolean) => void;
  onActiveFocusTagChange?: (tag: number | undefined) => void;
}

export const TVSidebar = React.forwardRef<TVSidebarHandle, TVSidebarProps>(
  (
    {
      activeSection,
      supportsSeries = true,
      onSelectSection,
      onRefreshPress,
      onFocusChange,
      onActiveFocusTagChange,
    },
    ref
  ) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<SectionId | 'refresh' | null>(null);

  const visibleItems = useMemo(
    () =>
      MENU_ITEMS.filter(
        (item) => supportsSeries !== false || item.id !== 'series'
      ),
    [supportsSeries]
  );

  const totalFocusableCount = visibleItems.length + (onRefreshPress ? 1 : 0);

  // Menü elemanlarının düğüm etiketleri (Focus Trapping / Dikey Kilit İçin)
  const itemRefs = useRef<(View | null)[]>([]);
  const [nodeTags, setNodeTags] = useState<(number | undefined)[]>([]);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 60 FPS GPU-only animasyon (useNativeDriver: true -> 0 Yoga/layout ölçümü)
  const expandAnim = useRef(new Animated.Value(0)).current;
  const scrimOpacity = useRef(
    expandAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.72] })
  ).current;
  const panelTranslateX = useRef(
    expandAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] })
  ).current;

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focusActiveItem: () => {
        const activeIdx = visibleItems.findIndex((item) => item.id === activeSection);
        const target = itemRefs.current[activeIdx >= 0 ? activeIdx : 0] as any;
        if (target?.requestTVFocus) {
          target.requestTVFocus();
        } else {
          target?.focus?.();
        }
      },
    }),
    [activeSection, visibleItems]
  );

  useEffect(() => {
    expandAnim.stopAnimation();
    Animated.timing(expandAnim, {
      toValue: isExpanded ? 1 : 0,
      duration: 130,
      useNativeDriver: true,
    }).start();
    onFocusChange?.(isExpanded);
  }, [expandAnim, isExpanded, onFocusChange]);

  // Düğüm etiketlerini güncelle
  const updateNodeTags = useCallback(() => {
    itemRefs.current = itemRefs.current.slice(0, totalFocusableCount);
    const tags = itemRefs.current.map((ref) =>
      ref ? findNodeHandle(ref) || undefined : undefined
    );
    setNodeTags(tags);
  }, [totalFocusableCount]);

  useEffect(() => {
    const timer = setTimeout(updateNodeTags, 50);
    return () => clearTimeout(timer);
  }, [updateNodeTags]);

  useEffect(() => {
    const activeIdx = visibleItems.findIndex((item) => item.id === activeSection);
    const targetTag = activeIdx >= 0 ? nodeTags[activeIdx] : nodeTags[0];
    onActiveFocusTagChange?.(targetTag);
  }, [activeSection, nodeTags, onActiveFocusTagChange, visibleItems]);

  // Öğeler arasında yukarı/aşağı geçerken 40ms debounce ile gereksiz aç-kapa titremesini önle
  const handleItemFocus = useCallback((id: SectionId | 'refresh') => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setIsExpanded(true);
    setFocusedItemId(id);
  }, []);

  const handleItemBlur = useCallback(() => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
    }
    blurTimerRef.current = setTimeout(() => {
      setIsExpanded(false);
      setFocusedItemId(null);
      blurTimerRef.current = null;
    }, 40);
  }, []);

  const refreshIndex = visibleItems.length;
  const refreshPrevTag =
    refreshIndex > 0 ? nodeTags[refreshIndex - 1] : nodeTags[refreshIndex];
  const refreshSelfTag = nodeTags[refreshIndex];
  const isRefreshFocused = focusedItemId === 'refresh';

  return (
    <View pointerEvents="box-none" style={styles.overlayRoot}>
      {/* Katman 1: Sinematik Koyu Arka Plan Karartma Perdesi (GPU opacity) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.backdropScrim, { opacity: scrimOpacity }]}
      />

      {/* Katman 2: Kapalı Sol Ray Arkaplanı */}
      <View pointerEvents="none" style={styles.collapsedStrip} />

      {/* Katman 3: Açılır Netflix Tarzı Görsel Panel (GPU opacity + translateX, layout değişmez) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.expandedPanel,
          {
            opacity: expandAnim,
            transform: [{ translateX: panelTranslateX }],
          },
        ]}
      >
        <View style={styles.topLogoSection}>
          <View style={styles.logoTextWrap}>
            <Text style={styles.logoTitle} numberOfLines={1}>
              PIVOT
            </Text>
          </View>
        </View>

        <View style={styles.menuItemsContainer}>
          {visibleItems.map((item) => {
            const isActive = activeSection === item.id;
            const isItemFocused = focusedItemId === item.id;
            return (
              <View
                key={`label-${item.id}`}
                style={[
                  styles.panelRow,
                  isActive && styles.panelRowActive,
                  isItemFocused && styles.panelRowFocused,
                ]}
              >
                <Text
                  style={[
                    styles.itemLabel,
                    isActive && styles.labelActive,
                    isItemFocused && styles.labelFocused,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </View>
            );
          })}

          {onRefreshPress ? (
            <>
              <View style={styles.menuDivider} />
              <View
                style={[
                  styles.panelRow,
                  styles.refreshPanelRow,
                  isRefreshFocused && styles.panelRowFocused,
                ]}
              >
                <Text
                  style={[
                    styles.itemLabel,
                    styles.refreshLabel,
                    isRefreshFocused && styles.labelFocused,
                  ]}
                  numberOfLines={1}
                >
                  Sayfayı Yenile
                </Text>
              </View>
            </>
          ) : null}
        </View>

        <View style={styles.bottomHint}>
          <Text style={styles.hintText}>▶ Sağa bas: İçeriğe Dön</Text>
        </View>
      </Animated.View>

      {/* Katman 4: Odaklanılabilir İkon Rayı (Üst üste tam hizalı sabit koordinat) */}
      <View pointerEvents="box-none" style={styles.focusableRail}>
        <View style={styles.topLogoSection}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoText}>P</Text>
          </View>
        </View>

        <View style={styles.menuItemsContainer} onLayout={updateNodeTags}>
          {visibleItems.map((item, index) => {
            const isActive = activeSection === item.id;
            const isItemFocused = focusedItemId === item.id;
            const iconColor = isItemFocused || isActive ? '#FFFFFF' : '#6E7482';

            const prevTag = index > 0 ? nodeTags[index - 1] : nodeTags[index];
            const nextTag =
              index < totalFocusableCount - 1 ? nodeTags[index + 1] : nodeTags[index];
            const selfTag = nodeTags[index];

            return (
              <Pressable
                key={item.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                hasTVPreferredFocus={false}
                focusable={true}
                android_disableSound={true}
                nextFocusUp={prevTag}
                nextFocusDown={nextTag}
                nextFocusLeft={selfTag}
                onFocus={() => handleItemFocus(item.id)}
                onBlur={handleItemBlur}
                onPress={() => onSelectSection(item.id)}
                style={styles.railItem}
              >
                {isActive || isItemFocused ? (
                  <View style={styles.activeIndicator} />
                ) : null}
                <TVMenuIcon name={item.id} color={iconColor} />
              </Pressable>
            );
          })}

          {onRefreshPress ? (
            <>
              <View style={styles.menuDividerHidden} />
              <Pressable
                key="refresh"
                ref={(el) => {
                  itemRefs.current[refreshIndex] = el;
                }}
                hasTVPreferredFocus={false}
                focusable={true}
                android_disableSound={true}
                nextFocusUp={refreshPrevTag}
                nextFocusDown={refreshSelfTag}
                nextFocusLeft={refreshSelfTag}
                onFocus={() => handleItemFocus('refresh')}
                onBlur={handleItemBlur}
                onPress={onRefreshPress}
                style={[styles.railItem, styles.refreshRailItem]}
              >
                {isRefreshFocused ? <View style={styles.activeIndicator} /> : null}
                <TVMenuIcon
                  name="refresh"
                  color={isRefreshFocused ? '#FFFFFF' : '#7D8494'}
                />
              </Pressable>
            </>
          ) : null}
        </View>

        <View style={styles.bottomPlaceholder} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  collapsedStrip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 64,
    backgroundColor: '#121212',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.05)',
  },
  expandedPanel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 248,
    backgroundColor: '#111218',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 18,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  focusableRail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 64,
    backgroundColor: 'transparent',
    paddingVertical: 18,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  topLogoSection: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    marginBottom: 14,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  logoTextWrap: {
    paddingLeft: 46,
    flex: 1,
  },
  logoTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1,
  },
  menuItemsContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  panelRow: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 54,
    paddingRight: 14,
    borderRadius: 8,
    marginBottom: 6,
    backgroundColor: 'transparent',
  },
  refreshPanelRow: {
    marginBottom: 0,
  },
  panelRowActive: {
    backgroundColor: 'rgba(229, 9, 20, 0.10)',
  },
  panelRowFocused: {
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
  },
  railItem: {
    width: 48,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    position: 'relative',
  },
  refreshRailItem: {
    marginBottom: 0,
  },
  menuDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 6,
    marginHorizontal: 8,
  },
  menuDividerHidden: {
    height: 1,
    marginVertical: 6,
  },
  activeIndicator: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  itemLabel: {
    color: '#9096A4',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  refreshLabel: {
    color: '#9EA5B5',
    fontSize: 14,
  },
  labelActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  labelFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  bottomHint: {
    height: 30,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 6,
  },
  hintText: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  bottomPlaceholder: {
    height: 30,
  },
});
