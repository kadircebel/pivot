import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCacheBadgeLabel } from '../services/contentCache';

interface CacheStatusBadgeProps {
  source: 'fresh' | 'cached';
  fetchedAt: number | null;
  loading?: boolean;
}

export const CacheStatusBadge: React.FC<CacheStatusBadgeProps> = ({
  source,
  fetchedAt,
  loading = false,
}) => {
  const isCached = !loading && source === 'cached';
  const label = loading
    ? 'Yükleniyor...'
    : formatCacheBadgeLabel(source, fetchedAt);

  return (
    <View
      style={[
        styles.badge,
        loading
          ? styles.badgeLoading
          : isCached
          ? styles.badgeCached
          : styles.badgeFresh,
      ]}
    >
      <Text
        style={[
          styles.text,
          loading
            ? styles.textLoading
            : isCached
            ? styles.textCached
            : styles.textFresh,
        ]}
      >
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeFresh: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.45)',
  },
  badgeCached: {
    backgroundColor: 'rgba(245, 197, 24, 0.14)',
    borderColor: 'rgba(245, 197, 24, 0.45)',
  },
  badgeLoading: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
  textFresh: {
    color: '#4ADE80',
  },
  textCached: {
    color: '#F5C518',
  },
  textLoading: {
    color: '#D4D4D8',
  },
});
