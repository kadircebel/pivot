import React from 'react';
import { StyleSheet, View } from 'react-native';

export type PlayerIconName =
  | 'back'
  | 'play'
  | 'pause'
  | 'rewind'
  | 'forward'
  | 'audio'
  | 'subtitle'
  | 'aspect'
  | 'sources'
  | 'nextEpisode'
  | 'watchParty'
  | 'check'
  | 'retry';

interface TVPlayerIconProps {
  name: PlayerIconName;
  color: string;
  size?: number;
}

const TVPlayerIconComponent: React.FC<TVPlayerIconProps> = ({
  name,
  color,
  size = 18,
}) => {
  const scale = size / 18;
  const wrapStyle =
    scale === 1 ? styles.box : [styles.box, { transform: [{ scale }] }];

  switch (name) {
    case 'back':
      return (
        <View style={wrapStyle}>
          <View style={[styles.backTop, { backgroundColor: color }]} />
          <View style={[styles.backBottom, { backgroundColor: color }]} />
        </View>
      );

    case 'play':
      return (
        <View style={wrapStyle}>
          <View style={[styles.playTri, { borderLeftColor: color }]} />
        </View>
      );

    case 'pause':
      return (
        <View style={wrapStyle}>
          <View style={styles.pauseWrap}>
            <View style={[styles.pauseBar, { backgroundColor: color }]} />
            <View style={[styles.pauseBar, { backgroundColor: color }]} />
          </View>
        </View>
      );

    case 'rewind':
      return (
        <View style={wrapStyle}>
          <View style={styles.doubleTriRow}>
            <View style={[styles.triLeft, { borderRightColor: color }]} />
            <View style={[styles.triLeft, { borderRightColor: color }]} />
          </View>
        </View>
      );

    case 'forward':
      return (
        <View style={wrapStyle}>
          <View style={styles.doubleTriRow}>
            <View style={[styles.triRight, { borderLeftColor: color }]} />
            <View style={[styles.triRight, { borderLeftColor: color }]} />
          </View>
        </View>
      );

    case 'audio':
      return (
        <View style={wrapStyle}>
          <View style={styles.audioWrap}>
            <View style={[styles.audioBody, { backgroundColor: color }]} />
            <View style={[styles.audioCone, { borderRightColor: color }]} />
            <View style={[styles.audioWaveShort, { backgroundColor: color }]} />
            <View style={[styles.audioWaveTall, { backgroundColor: color }]} />
          </View>
        </View>
      );

    case 'subtitle':
      return (
        <View style={wrapStyle}>
          <View style={[styles.subBox, { borderColor: color }]}>
            <View style={styles.subLineRow}>
              <View style={[styles.subBarWide, { backgroundColor: color }]} />
              <View style={[styles.subBarDot, { backgroundColor: color }]} />
            </View>
            <View style={styles.subLineRow}>
              <View style={[styles.subBarDot, { backgroundColor: color }]} />
              <View style={[styles.subBarWide, { backgroundColor: color }]} />
            </View>
          </View>
        </View>
      );

    case 'aspect':
      return (
        <View style={wrapStyle}>
          <View style={styles.aspectBox}>
            <View style={[styles.cornerTL, { borderColor: color }]} />
            <View style={[styles.cornerTR, { borderColor: color }]} />
            <View style={[styles.cornerBL, { borderColor: color }]} />
            <View style={[styles.cornerBR, { borderColor: color }]} />
          </View>
        </View>
      );

    case 'sources':
      return (
        <View style={wrapStyle}>
          <View style={styles.sourcesWrap}>
            <View style={[styles.sourceLineFull, { backgroundColor: color }]} />
            <View style={[styles.sourceLineMid, { backgroundColor: color }]} />
            <View style={[styles.sourceLineFull, { backgroundColor: color }]} />
          </View>
        </View>
      );

    case 'nextEpisode':
      return (
        <View style={wrapStyle}>
          <View style={styles.nextRow}>
            <View style={[styles.nextTri, { borderLeftColor: color }]} />
            <View style={[styles.nextBar, { backgroundColor: color }]} />
          </View>
        </View>
      );

    case 'check':
      return (
        <View style={wrapStyle}>
          <View style={[styles.checkMark, { borderColor: color }]} />
        </View>
      );

    case 'watchParty':
      return (
        <View style={wrapStyle}>
          <View style={styles.wpWrap}>
            <View style={styles.wpPersonLeft}>
              <View style={[styles.wpHeadMain, { borderColor: color }]} />
              <View style={[styles.wpShouldersMain, { borderColor: color }]} />
            </View>
            <View style={styles.wpPersonRight}>
              <View style={[styles.wpHeadSide, { borderColor: color }]} />
              <View style={[styles.wpShouldersSide, { borderColor: color }]} />
            </View>
          </View>
        </View>
      );

    case 'retry':
      return (
        <View style={wrapStyle}>
          <View
            style={[
              styles.retryArc,
              {
                borderTopColor: color,
                borderRightColor: color,
                borderBottomColor: color,
              },
            ]}
          />
          <View style={[styles.retryArrowTop, { backgroundColor: color }]} />
          <View style={[styles.retryArrowSide, { backgroundColor: color }]} />
        </View>
      );
  }
};

export const TVPlayerIcon = React.memo(TVPlayerIconComponent);

const styles = StyleSheet.create({
  box: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Back chevron (<)
  backTop: {
    position: 'absolute',
    width: 8,
    height: 2,
    borderRadius: 1,
    top: 5.2,
    left: 4.5,
    transform: [{ rotate: '-45deg' }],
  },
  backBottom: {
    position: 'absolute',
    width: 8,
    height: 2,
    borderRadius: 1,
    bottom: 5.2,
    left: 4.5,
    transform: [{ rotate: '45deg' }],
  },
  // Play triangle
  playTri: {
    width: 0,
    height: 0,
    marginLeft: 2,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  // Pause bars
  pauseWrap: {
    flexDirection: 'row',
    gap: 3.5,
    alignItems: 'center',
  },
  pauseBar: {
    width: 3.2,
    height: 11,
    borderRadius: 1.2,
  },
  // Double triangles (rewind / forward)
  doubleTriRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  triLeft: {
    width: 0,
    height: 0,
    borderTopWidth: 4.5,
    borderBottomWidth: 4.5,
    borderRightWidth: 6.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  triRight: {
    width: 0,
    height: 0,
    borderTopWidth: 4.5,
    borderBottomWidth: 4.5,
    borderLeftWidth: 6.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  // Audio speaker + waves
  audioWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioBody: {
    width: 3.5,
    height: 5.5,
    borderRadius: 1,
  },
  audioCone: {
    width: 0,
    height: 0,
    marginLeft: -1,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderRightWidth: 5.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  audioWaveShort: {
    width: 1.8,
    height: 6,
    borderRadius: 1,
    marginLeft: 2,
  },
  audioWaveTall: {
    width: 1.8,
    height: 10.5,
    borderRadius: 1,
    marginLeft: 2,
  },
  // Subtitle frame
  subBox: {
    width: 15,
    height: 11.5,
    borderWidth: 1.6,
    borderRadius: 2.2,
    justifyContent: 'flex-end',
    paddingHorizontal: 2.2,
    paddingBottom: 2,
    gap: 1.6,
  },
  subLineRow: {
    flexDirection: 'row',
    gap: 1.6,
    alignItems: 'center',
  },
  subBarWide: {
    flex: 1,
    height: 1.6,
    borderRadius: 1,
  },
  subBarDot: {
    width: 2.2,
    height: 1.6,
    borderRadius: 1,
  },
  // Aspect ratio 4 corners
  aspectBox: {
    width: 15,
    height: 11.5,
  },
  cornerTL: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 5,
    height: 4.5,
    borderTopWidth: 1.8,
    borderLeftWidth: 1.8,
    borderTopLeftRadius: 1,
  },
  cornerTR: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 5,
    height: 4.5,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
    borderTopRightRadius: 1,
  },
  cornerBL: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 5,
    height: 4.5,
    borderBottomWidth: 1.8,
    borderLeftWidth: 1.8,
    borderBottomLeftRadius: 1,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 5,
    height: 4.5,
    borderBottomWidth: 1.8,
    borderRightWidth: 1.8,
    borderBottomRightRadius: 1,
  },
  // Sources 3 stacked layers
  sourcesWrap: {
    width: 14,
    gap: 2.8,
    alignItems: 'flex-start',
  },
  sourceLineFull: {
    width: 14,
    height: 2,
    borderRadius: 1,
  },
  sourceLineMid: {
    width: 10,
    height: 2,
    borderRadius: 1,
  },
  // Next episode
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  nextTri: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 7.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  nextBar: {
    width: 2.4,
    height: 10,
    borderRadius: 1,
  },
  // Checkmark
  checkMark: {
    width: 10,
    height: 5.5,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    marginTop: -2,
    transform: [{ rotate: '-45deg' }],
  },
  // Retry arc
  retryArc: {
    width: 12.5,
    height: 12.5,
    borderRadius: 6.5,
    borderWidth: 1.8,
    borderLeftColor: 'transparent',
    transform: [{ rotate: '-20deg' }],
  },
  retryArrowTop: {
    position: 'absolute',
    top: 2.5,
    left: 2.2,
    width: 4,
    height: 1.6,
    borderRadius: 1,
    transform: [{ rotate: '20deg' }],
  },
  retryArrowSide: {
    position: 'absolute',
    top: 1.5,
    left: 4.8,
    width: 1.6,
    height: 4,
    borderRadius: 1,
    transform: [{ rotate: '10deg' }],
  },
  // Watch Party (two minimalist silhouettes)
  wpWrap: {
    width: 17,
    height: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  wpPersonLeft: {
    alignItems: 'center',
    zIndex: 2,
  },
  wpPersonRight: {
    alignItems: 'center',
    marginLeft: -2.5,
    marginBottom: 0.8,
  },
  wpHeadMain: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1.6,
    marginBottom: 1.2,
  },
  wpShouldersMain: {
    width: 10,
    height: 5,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderTopWidth: 1.6,
    borderLeftWidth: 1.6,
    borderRightWidth: 1.6,
  },
  wpHeadSide: {
    width: 4.8,
    height: 4.8,
    borderRadius: 2.4,
    borderWidth: 1.4,
    marginBottom: 1,
  },
  wpShouldersSide: {
    width: 7.5,
    height: 4,
    borderTopRightRadius: 4,
    borderTopWidth: 1.4,
    borderRightWidth: 1.4,
  },
});
