import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TVFocusGuideView } from 'react-native';
import { Colors } from '../theme/colors';
import { MediaItem } from '../types/media';
import { TVFocusableCard } from './TVFocusableCard';

const CARD_WIDTH = 124;
const CARD_MARGIN = 14;
const CARD_STEP = CARD_WIDTH + CARD_MARGIN; // 138 DP

interface HorizontalMediaRowProps {
  title: string;
  items: MediaItem[];
  sectionIndex?: number;
  sidebarFocusTag?: number;
  autoFocusFirstCard?: boolean;
  onCardPress: (item: MediaItem) => void;
  onCardFocus?: (item: MediaItem) => void;
  onRowFocus?: (sectionIndex: number) => void;
}

const HorizontalMediaRowComponent: React.FC<HorizontalMediaRowProps> = ({
  title,
  items,
  sectionIndex,
  sidebarFocusTag,
  autoFocusFirstCard = false,
  onCardPress,
  onCardFocus,
  onRowFocus,
}) => {
  const flatListRef = useRef<FlatList<MediaItem>>(null);
  const [cardTags, setCardTags] = useState<Record<number, number | undefined>>({});

  const handleCardTag = useCallback(
    (index: number, tag: number | undefined) => {
      setCardTags((prev) => (prev[index] === tag ? prev : { ...prev, [index]: tag }));
    },
    []
  );

  // TV D-Pad Sağa/Sola Gezinme: Aktif seçili kartı daima satır başında (x = 0) sabit tut
  const handleCardFocus = useCallback(
    (item: MediaItem, index?: number) => {
      if (sectionIndex !== undefined) {
        onRowFocus?.(sectionIndex);
      }
      if (index !== undefined) {
        flatListRef.current?.scrollToOffset({
          offset: index * CARD_STEP,
          animated: true,
        });
      }
      onCardFocus?.(item);
    },
    [onCardFocus, onRowFocus, sectionIndex]
  );

  const extraData = useMemo(
    () => ({ sidebarFocusTag, cardTags }),
    [sidebarFocusTag, cardTags]
  );

  const renderCard = useCallback(
    ({ item, index }: { item: MediaItem; index: number }) => (
      <TVFocusableCard
        item={item}
        width={CARD_WIDTH}
        height={180}
        style={styles.cardSpacing}
        hasTVPreferredFocus={Boolean(autoFocusFirstCard && index === 0)}
        isFirst={index === 0}
        isLast={index === items.length - 1}
        cardIndex={index}
        onCardNodeTag={handleCardTag}
        nextFocusLeft={index === 0 ? sidebarFocusTag : cardTags[index - 1]}
        nextFocusRight={index < items.length - 1 ? cardTags[index + 1] : undefined}
        onPress={onCardPress}
        onFocus={handleCardFocus}
      />
    ),
    [autoFocusFirstCard, cardTags, handleCardFocus, handleCardTag, items.length, onCardPress, sidebarFocusTag]
  );

  const keyExtractor = useCallback((item: MediaItem) => item.id, []);

  if (!items || items.length === 0) return null;

  return (
    <TVFocusGuideView trapFocusRight={true} style={styles.container}>
      <Text style={styles.rowTitle}>{title}</Text>
      <FlatList
        ref={flatListRef}
        data={items}
        extraData={extraData}
        renderItem={renderCard}
        keyExtractor={keyExtractor}
        horizontal
        showsHorizontalScrollIndicator={false}
        removeClippedSubviews={false}
        initialNumToRender={15}
        windowSize={15}
        maxToRenderPerBatch={15}
        contentContainerStyle={styles.listContent}
      />
    </TVFocusGuideView>
  );
};

export const HorizontalMediaRow = React.memo(HorizontalMediaRowComponent);

const styles = StyleSheet.create({
  container: {
    marginTop: 18,
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
    letterSpacing: 0.5,
    paddingHorizontal: 36, // Başlık kartlar ile tam 36px simetrik hizalama
  },
  listContent: {
    paddingLeft: 36, // Kartlar soldan 36px tamponla başlar -> Zoomlandığında asla menüye girmez ve yazılar kesilmez
    paddingVertical: 8,
    paddingRight: 800, // Listenin sonundaki kartların da satır başına kadar gelebilmesi için sağ tampon
  },
  cardSpacing: {
    marginRight: 14,
  },
});
