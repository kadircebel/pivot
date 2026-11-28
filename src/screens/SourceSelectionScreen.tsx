import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { IMovieSourceProvider } from '../core/interfaces/IMovieSourceProvider';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { Colors } from '../theme/colors';

const ROW_HEIGHT = 124;

interface SourceCardProps {
  provider: IMovieSourceProvider;
  index: number;
  hasTVPreferredFocus: boolean;
  onSelect: (providerId: string) => void;
  onFocus: (index: number) => void;
}

const SourceCard: React.FC<SourceCardProps> = React.memo(
  ({ provider, index, hasTVPreferredFocus, onSelect, onFocus }) => {
    const [isFocused, setIsFocused] = useState(false);
    const scaleAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
      Animated.timing(scaleAnim, {
        toValue: isFocused ? 1.05 : 1.0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }, [isFocused, scaleAnim]);

    const handleFocus = useCallback(() => {
      setIsFocused(true);
      onFocus(index);
    }, [index, onFocus]);

    const handleBlur = useCallback(() => {
      setIsFocused(false);
    }, []);

    const domain = useMemo(
      () =>
        provider.baseUrl
          .replace(/^https?:\/\/(?:www\.)?/i, '')
          .replace(/\/+$/, ''),
      [provider.baseUrl]
    );

    const scopeLabel =
      provider.supportsSeries === false ? 'Sadece Film' : 'Film & Dizi';
    const langLabel = provider.languageLabel || 'TR';

    return (
      <Pressable
        focusable={true}
        android_disableSound={true}
        hasTVPreferredFocus={hasTVPreferredFocus}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onPress={() => onSelect(provider.id)}
        style={styles.cardPressable}
      >
        <Animated.View
          style={[
            styles.card,
            isFocused ? styles.cardFocused : styles.cardNormal,
            { transform: [{ scale: scaleAnim }] },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={styles.titleWrap}>
              <View
                style={[styles.accentBar, isFocused && styles.accentBarFocused]}
              />
              <Text style={styles.cardTitle} numberOfLines={1}>
                {provider.name}
              </Text>
            </View>
            <View
              style={[styles.langBadge, isFocused && styles.langBadgeFocused]}
            >
              <Text
                style={[
                  styles.langBadgeText,
                  isFocused && styles.langBadgeTextFocused,
                ]}
              >
                {langLabel}
              </Text>
            </View>
          </View>

          <View style={styles.cardMiddle}>
            <Text
              style={[styles.cardSubtitle, isFocused && styles.cardSubtitleFocused]}
              numberOfLines={1}
            >
              {provider.subtitle || 'Film & Dizi Arşivi'}
            </Text>
            <Text
              style={[styles.cardDomain, isFocused && styles.cardDomainFocused]}
              numberOfLines={1}
            >
              {domain}
            </Text>
          </View>

          <View style={styles.cardFooter}>
            <View
              style={[styles.scopePill, isFocused && styles.scopePillFocused]}
            >
              <Text
                style={[
                  styles.scopeText,
                  isFocused && styles.scopeTextFocused,
                ]}
              >
                {scopeLabel}
              </Text>
            </View>
            <Text
              style={[styles.enterText, isFocused && styles.enterTextFocused]}
            >
              Giriş ›
            </Text>
          </View>
        </Animated.View>
      </Pressable>
    );
  }
);

interface SourceSelectionScreenProps {
  lastSelectedId?: string | null;
  onSelectSource: (providerId: string) => void;
}

export const SourceSelectionScreen: React.FC<SourceSelectionScreenProps> = ({
  lastSelectedId,
  onSelectSource,
}) => {
  const providers = useMemo(() => ProviderRegistry.getAll(), []);
  const listRef = useRef<FlatList<IMovieSourceProvider>>(null);

  const handleCardFocus = useCallback((index: number) => {
    const rowIndex = Math.floor(index / 3);
    const targetOffset = Math.max(0, (rowIndex - 1) * ROW_HEIGHT);
    listRef.current?.scrollToOffset({
      offset: targetOffset,
      animated: true,
    });
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: IMovieSourceProvider; index: number }) => {
      const isPreferred = lastSelectedId
        ? item.id === lastSelectedId
        : index === 0;

      return (
        <SourceCard
          provider={item}
          index={index}
          hasTVPreferredFocus={isPreferred}
          onSelect={onSelectSource}
          onFocus={handleCardFocus}
        />
      );
    },
    [handleCardFocus, lastSelectedId, onSelectSource]
  );

  return (
    <View style={styles.screen}>
      {/* Üst Başlık */}
      <View style={styles.header}>
        <View style={styles.brandGroup}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoLetter}>P</Text>
          </View>
          <View>
            <Text style={styles.headerTitle}>PIVOT</Text>
            <Text style={styles.headerSubtitle}>
              İzlemek istediğiniz içerik kaynağını seçin
            </Text>
          </View>
        </View>

        <View style={styles.countPill}>
          <Text style={styles.countPillText}>
            {providers.length} Kaynak Hazır • Kumanda ile Seçin
          </Text>
        </View>
      </View>

      {/* Kaynak Kartları Grid Alanı (FlatList style={{ flex: 1 }} kullanılmaz) */}
      <View style={styles.listWrapper}>
        <FlatList
          ref={listRef}
          data={providers}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          numColumns={3}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true}
          windowSize={5}
          initialNumToRender={9}
        />
      </View>

      {/* Alt Rehber */}
      <View style={styles.footerHint}>
        <Text style={styles.footerHintText}>
          OK tuşu ile kaynağı açın • İstediğiniz zaman sol menüden &apos;Kaynaklar&apos; ekranına dönebilirsiniz
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 48,
    paddingTop: 18,
    paddingBottom: 10,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
  },
  headerTitle: {
    color: Colors.primary,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 2,
  },
  headerSubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
    marginTop: 2,
  },
  countPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1B1D24',
    borderWidth: 1,
    borderColor: '#2B2F3A',
  },
  countPillText: {
    color: '#D4D7DF',
    fontSize: 13,
    fontWeight: '600',
  },
  listWrapper: {
    flex: 1,
    height: '100%',
  },
  gridContent: {
    paddingHorizontal: 48,
    paddingTop: 8,
    paddingBottom: 140,
  },
  columnWrapper: {
    gap: 16,
    marginBottom: 14,
  },
  cardPressable: {
    flex: 1,
    maxWidth: '32%',
  },
  card: {
    height: 110,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    justifyContent: 'space-between',
  },
  cardNormal: {
    backgroundColor: '#1A1C23',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardFocused: {
    backgroundColor: Colors.primary,
    borderWidth: 0,
    borderColor: 'transparent',
    elevation: 12,
    zIndex: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  accentBar: {
    width: 4,
    height: 20,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginRight: 10,
  },
  accentBarFocused: {
    backgroundColor: '#FFFFFF',
  },
  cardTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  langBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  langBadgeFocused: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  langBadgeText: {
    color: '#E5E7EB',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  langBadgeTextFocused: {
    color: '#FFFFFF',
  },
  cardMiddle: {
    paddingLeft: 14,
  },
  cardSubtitle: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '600',
  },
  cardSubtitleFocused: {
    color: '#FFFFFF',
  },
  cardDomain: {
    color: '#8E929E',
    fontSize: 12,
    marginTop: 2,
  },
  cardDomainFocused: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
  },
  scopePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: 'rgba(229, 9, 20, 0.18)',
  },
  scopePillFocused: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  scopeText: {
    color: '#F3F4F6',
    fontSize: 11,
    fontWeight: '700',
  },
  scopeTextFocused: {
    color: '#FFFFFF',
  },
  enterText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '700',
  },
  enterTextFocused: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  footerHint: {
    paddingHorizontal: 48,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: '#141414',
    alignItems: 'center',
  },
  footerHintText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
});
