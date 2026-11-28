import React from 'react';
import { StyleSheet, View } from 'react-native';

export type MenuIconName =
  | 'sources'
  | 'search'
  | 'home'
  | 'movies'
  | 'categories'
  | 'series'
  | 'watchParty'
  | 'refresh';

interface TVMenuIconProps {
  name: MenuIconName;
  color: string;
}

const TVMenuIconComponent: React.FC<TVMenuIconProps> = ({ name, color }) => {
  switch (name) {
    case 'sources':
      return (
        <View style={styles.box}>
          <View style={styles.gridRow}>
            <View style={[styles.gridTile, { borderColor: color }]} />
            <View style={[styles.gridTile, { borderColor: color }]} />
          </View>
          <View style={styles.gridRow}>
            <View style={[styles.gridTile, { borderColor: color }]} />
            <View style={[styles.gridTile, { borderColor: color }]} />
          </View>
        </View>
      );

    case 'search':
      return (
        <View style={styles.box}>
          <View style={[styles.searchLens, { borderColor: color }]} />
          <View style={[styles.searchHandle, { backgroundColor: color }]} />
        </View>
      );

    case 'home':
      return (
        <View style={styles.box}>
          <View style={styles.homeRoofWrap}>
            <View style={[styles.homeRoofLeft, { backgroundColor: color }]} />
            <View style={[styles.homeRoofRight, { backgroundColor: color }]} />
          </View>
          <View style={[styles.homeBody, { borderColor: color }]} />
        </View>
      );

    case 'movies':
      return (
        <View style={styles.box}>
          <View style={[styles.clapTop, { backgroundColor: color }]} />
          <View style={[styles.clapBody, { borderColor: color }]} />
        </View>
      );

    case 'categories':
      return (
        <View style={styles.box}>
          <View style={styles.catWrap}>
            <View style={[styles.catBarFull, { backgroundColor: color }]} />
            <View style={[styles.catBarFull, { backgroundColor: color }]} />
            <View style={[styles.catBarShort, { backgroundColor: color }]} />
          </View>
        </View>
      );

    case 'series':
      return (
        <View style={styles.box}>
          <View style={[styles.tvScreen, { borderColor: color }]} />
          <View style={[styles.tvStand, { backgroundColor: color }]} />
        </View>
      );

    case 'watchParty':
      return (
        <View style={styles.box}>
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

    case 'refresh':
      return (
        <View style={styles.box}>
          <View
            style={[
              styles.refreshArc,
              {
                borderTopColor: color,
                borderRightColor: color,
                borderBottomColor: color,
              },
            ]}
          />
          <View style={[styles.refreshArrowTop, { backgroundColor: color }]} />
          <View style={[styles.refreshArrowSide, { backgroundColor: color }]} />
        </View>
      );
  }
};

export const TVMenuIcon = React.memo(TVMenuIconComponent);

const styles = StyleSheet.create({
  box: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Sources (2x2 clean grid)
  gridRow: {
    flexDirection: 'row',
    gap: 2.5,
    marginVertical: 1.25,
  },
  gridTile: {
    width: 6.5,
    height: 6.5,
    borderWidth: 1.7,
    borderRadius: 1.8,
  },
  // Search (magnifier)
  searchLens: {
    width: 11.5,
    height: 11.5,
    borderRadius: 6,
    borderWidth: 2,
    position: 'absolute',
    top: 2.5,
    left: 2.5,
  },
  searchHandle: {
    width: 6,
    height: 2,
    borderRadius: 1,
    position: 'absolute',
    bottom: 3.2,
    right: 2.2,
    transform: [{ rotate: '45deg' }],
  },
  // Home (roof + outline body)
  homeRoofWrap: {
    width: 16,
    height: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeRoofLeft: {
    position: 'absolute',
    left: 0.8,
    top: 3.2,
    width: 8.6,
    height: 2,
    borderRadius: 1,
    transform: [{ rotate: '-35deg' }],
  },
  homeRoofRight: {
    position: 'absolute',
    right: 0.8,
    top: 3.2,
    width: 8.6,
    height: 2,
    borderRadius: 1,
    transform: [{ rotate: '35deg' }],
  },
  homeBody: {
    width: 12,
    height: 8.5,
    borderLeftWidth: 1.8,
    borderRightWidth: 1.8,
    borderBottomWidth: 1.8,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    marginTop: 0.5,
  },
  // Movies (cinema frame)
  clapTop: {
    width: 15.5,
    height: 3,
    borderRadius: 1.2,
    marginBottom: 1.5,
  },
  clapBody: {
    width: 15.5,
    height: 10,
    borderWidth: 1.8,
    borderRadius: 2,
  },
  // Categories (minimalist lines)
  catWrap: {
    width: 15,
    gap: 3.5,
    alignItems: 'flex-start',
  },
  catBarFull: {
    width: 15,
    height: 2,
    borderRadius: 1,
  },
  catBarShort: {
    width: 10,
    height: 2,
    borderRadius: 1,
  },
  // Series (TV screen + stand)
  tvScreen: {
    width: 16,
    height: 11,
    borderWidth: 1.8,
    borderRadius: 2.2,
  },
  tvStand: {
    width: 8,
    height: 2,
    borderRadius: 1,
    marginTop: 2,
  },
  // Refresh (circular arc + arrowhead)
  refreshArc: {
    width: 13.5,
    height: 13.5,
    borderRadius: 7,
    borderWidth: 1.9,
    borderLeftColor: 'transparent',
    transform: [{ rotate: '-20deg' }],
  },
  refreshArrowTop: {
    position: 'absolute',
    top: 3,
    left: 2.5,
    width: 4.5,
    height: 1.8,
    borderRadius: 1,
    transform: [{ rotate: '20deg' }],
  },
  refreshArrowSide: {
    position: 'absolute',
    top: 2,
    left: 5.5,
    width: 1.8,
    height: 4.5,
    borderRadius: 1,
    transform: [{ rotate: '10deg' }],
  },
  // Watch Party (two minimalist silhouettes)
  wpWrap: {
    width: 18,
    height: 15,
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
    marginLeft: -3,
    marginBottom: 1,
  },
  wpHeadMain: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
    borderWidth: 1.7,
    marginBottom: 1.5,
  },
  wpShouldersMain: {
    width: 11,
    height: 5.5,
    borderTopLeftRadius: 5.5,
    borderTopRightRadius: 5.5,
    borderTopWidth: 1.7,
    borderLeftWidth: 1.7,
    borderRightWidth: 1.7,
  },
  wpHeadSide: {
    width: 5.2,
    height: 5.2,
    borderRadius: 2.6,
    borderWidth: 1.5,
    marginBottom: 1.2,
  },
  wpShouldersSide: {
    width: 8,
    height: 4.5,
    borderTopRightRadius: 4,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
  },
});
