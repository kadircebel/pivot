import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  findNodeHandle,
} from 'react-native';
import { ProviderRegistry } from '../providers/ProviderRegistry';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';

const imageHeadersCache = new Map<string, Record<string, string>>();

const getCachedImageHeaders = (baseUrl: string): Record<string, string> => {
  let cached = imageHeadersCache.get(baseUrl);
  if (!cached) {
    cached = {
      'Referer': `${baseUrl}/`,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept':
        'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      'sec-fetch-dest': 'image',
      'sec-fetch-mode': 'no-cors',
      'sec-fetch-site': 'same-origin',
    };
    imageHeadersCache.set(baseUrl, cached);
  }
  return cached;
};

interface TVFocusableCardProps {
  item: MediaItem;
  width?: number;
  height?: number;
  hasTVPreferredFocus?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  nextFocusUp?: number;
  nextFocusDown?: number;
  nextFocusLeft?: number;
  nextFocusRight?: number;
  cardIndex?: number;
  onCardNodeTag?: (index: number, tag: number | undefined) => void;
  style?: any;
  onPress?: (item: MediaItem) => void;
  onFocus?: (item: MediaItem, index?: number) => void;
}

const TVFocusableCardComponent: React.FC<TVFocusableCardProps> = ({
  item,
  width = 124,
  height = 180,
  hasTVPreferredFocus = false,
  isFirst: _isFirst = false,
  isLast = false,
  nextFocusUp,
  nextFocusDown,
  nextFocusLeft,
  nextFocusRight,
  cardIndex,
  onCardNodeTag,
  style,
  onPress,
  onFocus,
}) => {
  const [imageError, setImageError] = useState(false);
  const [currentUri, setCurrentUri] = useState<string>(item.posterUrl || '');
  const pressableRef = useRef<View>(null);
  const [selfTag, setSelfTag] = useState<number | undefined>(undefined);

  const updateTag = useCallback(() => {
    if (!pressableRef.current) return;
    const tag = findNodeHandle(pressableRef.current) || undefined;
    if (isLast) {
      setSelfTag(tag);
    }
    if (onCardNodeTag && cardIndex !== undefined) {
      onCardNodeTag(cardIndex, tag);
    }
  }, [cardIndex, isLast, onCardNodeTag]);

  // Tek Native Animated.Value: Odak geçişlerinde 0 React re-render, saf UI-thread animasyon
  const focusAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(
    focusAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] })
  ).current;
  const titleOpacity = useRef(
    focusAnim.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] })
  ).current;

  // item değiştiğinde görsel URI'sini güncelle
  useEffect(() => {
    setCurrentUri(item.posterUrl || '');
    setImageError(false);
  }, [item.posterUrl]);

  const handleImageError = useCallback(() => {
    if (currentUri && currentUri.endsWith('.webp')) {
      setCurrentUri(currentUri.replace(/\.webp$/, '.jpg'));
    } else {
      setImageError(true);
    }
  }, [currentUri]);

  const handleFocus = useCallback(() => {
    focusAnim.stopAnimation();
    Animated.timing(focusAnim, {
      toValue: 1,
      duration: 100,
      useNativeDriver: true,
    }).start();
    onFocus?.(item, cardIndex);
  }, [cardIndex, focusAnim, item, onFocus]);

  const handleBlur = useCallback(() => {
    focusAnim.stopAnimation();
    Animated.timing(focusAnim, {
      toValue: 0,
      duration: 90,
      useNativeDriver: true,
    }).start();
  }, [focusAnim]);

  const handlePress = useCallback(() => {
    onPress?.(item);
  }, [item, onPress]);

  const providerBaseUrl = ProviderRegistry.getActiveProvider().baseUrl;
  const imageSource = useMemo(
    () =>
      currentUri
        ? { uri: currentUri, headers: getCachedImageHeaders(providerBaseUrl) }
        : null,
    [currentUri, providerBaseUrl]
  );

  const pressableStyle = useMemo(
    () => [styles.pressableWrapper, { width }, style],
    [style, width]
  );
  const posterWrapperStyle = useMemo(
    () => [styles.posterWrapper, { height }],
    [height]
  );
  const animatedCardStyle = useMemo(
    () => [styles.animatedCard, { transform: [{ scale: scaleAnim }] }],
    [scaleAnim]
  );
  const overlayStyle = useMemo(
    () => [styles.focusedOverlay, { opacity: focusAnim }],
    [focusAnim]
  );
  const titleStyle = useMemo(
    () => [styles.title, { opacity: titleOpacity }],
    [titleOpacity]
  );

  return (
    <Pressable
      ref={pressableRef}
      onLayout={updateTag}
      hasTVPreferredFocus={hasTVPreferredFocus}
      focusable={true}
      android_disableSound={true}
      nextFocusUp={nextFocusUp}
      nextFocusDown={nextFocusDown}
      nextFocusLeft={nextFocusLeft}
      nextFocusRight={nextFocusRight || (isLast && selfTag ? selfTag : undefined)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onPress={handlePress}
      style={pressableStyle}
    >
      <Animated.View style={animatedCardStyle}>
        <View style={posterWrapperStyle}>
          {!imageError && imageSource ? (
            <Image
              source={imageSource}
              style={styles.posterImage}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              onError={handleImageError}
            />
          ) : (
            <View style={styles.fallbackPoster}>
              <Text style={styles.fallbackIcon}>🎬</Text>
              <Text style={styles.fallbackText} numberOfLines={2}>
                {item.title}
              </Text>
            </View>
          )}

          {/* IMDb Puanı */}
          {item.imdbRating ? (
            <View style={styles.imdbBadge}>
              <Text style={styles.imdbStar}>★</Text>
              <Text style={styles.imdbText}>{item.imdbRating}</Text>
            </View>
          ) : null}

          {/* Dil Rozeti */}
          {item.languageBadge ? (
            <View style={styles.languageBadge}>
              <Text style={styles.languageText} numberOfLines={1}>
                {item.languageBadge}
              </Text>
            </View>
          ) : null}

          {/* Odaklandığında Ortada Oynat Butonu (Önceden mount edilmiş, yalnızca GPU opacity değişir) */}
          <Animated.View pointerEvents="none" style={overlayStyle}>
            <View style={styles.playButtonCircle}>
              <Text style={styles.playIcon}>▶</Text>
            </View>
          </Animated.View>
        </View>

        <View style={styles.cardInfo}>
          <Animated.Text style={titleStyle} numberOfLines={2}>
            {item.title}
          </Animated.Text>

          <Text style={styles.metaText}>{item.year || ' '}</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
};

export const TVFocusableCard = React.memo(TVFocusableCardComponent);

const styles = StyleSheet.create({
  pressableWrapper: {
    paddingVertical: 4,
    overflow: 'visible',
  },
  animatedCard: {
    width: '100%',
    overflow: 'visible',
    borderWidth: 0,
    borderColor: 'transparent',
  },
  cardInfo: {
    height: 48,
    marginTop: 4,
    justifyContent: 'flex-start',
  },
  posterWrapper: {
    width: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1E2026',
    position: 'relative',
    borderWidth: 0,
    borderColor: 'transparent',
  },
  posterImage: {
    width: '100%',
    height: '100%',
  },
  fallbackPoster: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceElevated,
    padding: 6,
  },
  fallbackIcon: {
    fontSize: 26,
    marginBottom: 6,
  },
  fallbackText: {
    color: Colors.textSecondary,
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '600',
  },
  imdbBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(229, 160, 13, 0.4)',
  },
  imdbStar: {
    color: Colors.imdbGold,
    fontSize: 9,
    marginRight: 2,
  },
  imdbText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  languageBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    maxWidth: '85%',
  },
  languageText: {
    color: '#E5E5E5',
    fontSize: 9,
    fontWeight: '600',
  },
  focusedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    color: '#FFFFFF',
    fontSize: 16,
    marginLeft: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
  },
  metaText: {
    color: Colors.textMuted,
    fontSize: 10,
    lineHeight: 13,
    marginTop: 2,
  },
});
