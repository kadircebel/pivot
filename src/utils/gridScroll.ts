export const GRID_ROW_HEIGHT = 240;
export const GRID_CARD_VISUAL_HEIGHT = 230;
export const GRID_PADDING_TOP = 12;

interface CenteredGridOffsetParams {
  rowIndex: number;
  totalItems: number;
  numColumns: number;
  viewportHeight: number;
  rowHeight?: number;
  cardVisualHeight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  footerHeight?: number;
}

/**
 * Listeleme ekranlarında odaklanan satırı ekranın dikey ortasına hizalar.
 * İlk satırı tepede, son satırı ise tüm poster + başlık + yıl görünecek şekilde altta kilitler.
 */
export function computeCenteredGridOffset({
  rowIndex,
  totalItems,
  numColumns,
  viewportHeight,
  rowHeight = GRID_ROW_HEIGHT,
  cardVisualHeight = GRID_CARD_VISUAL_HEIGHT,
  paddingTop = GRID_PADDING_TOP,
  paddingBottom = 24,
  footerHeight = 0,
}: CenteredGridOffsetParams): number {
  if (rowIndex <= 0 || totalItems <= 0) return 0;

  const effectiveViewport = viewportHeight > 0 ? viewportHeight : 360;
  const totalRows = Math.ceil(totalItems / numColumns);
  const contentHeight =
    paddingTop + totalRows * rowHeight + footerHeight + paddingBottom;
  const maxOffset = Math.max(0, contentHeight - effectiveViewport);

  if (rowIndex >= totalRows - 1) {
    return maxOffset;
  }

  const rowCenter = paddingTop + rowIndex * rowHeight + cardVisualHeight / 2;
  const idealOffset = rowCenter - effectiveViewport / 2;
  return Math.max(0, Math.min(idealOffset, maxOffset));
}
