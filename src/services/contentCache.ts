import { AppState } from 'react-native';
import { logEvent } from './appLogger';
import { MediaItem } from '../types/media';

export const MAX_ITEMS_PER_LIST = 150;
const MAX_ENTRIES = 18;
const MAX_ESTIMATED_BYTES = 1_500_000; // ~1.5 MB hard ceiling (2GB RAM koruması)
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 dakika oturum ömrü

export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
  sizeBytes: number;
}

export interface PaginatedCacheData {
  items: MediaItem[];
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
}

export const cacheKeys = {
  home: (providerId: string) => `${providerId}:home`,
  movies: (providerId: string) => `${providerId}:movies`,
  series: (providerId: string) => `${providerId}:series`,
  category: (providerId: string, path: string) => `${providerId}:category:${path}`,
  searchPopular: (providerId: string) => `${providerId}:search:popular`,
};

export function formatCacheBadgeLabel(
  source: 'fresh' | 'cached',
  fetchedAt: number | null
): string {
  if (source === 'fresh' || !fetchedAt) {
    return '● Güncel';
  }
  const elapsedMinutes = Math.floor((Date.now() - fetchedAt) / 60_000);
  if (elapsedMinutes < 1) {
    return '⚡ Önbellekten • Az önce';
  }
  return `⚡ Önbellekten • ${elapsedMinutes} dk önce`;
}

function estimateBytes(data: unknown): number {
  try {
    return JSON.stringify(data).length * 2;
  } catch {
    return 0;
  }
}

class ContentCache {
  private cache = new Map<string, CacheEntry<unknown>>();
  private totalBytes = 0;

  constructor() {
    try {
      AppState.addEventListener('memoryWarning', () => {
        this.clear();
        logEvent('Cache', 'memory_warning_clear');
      });
    } catch {
      // Test veya AppState desteklenmeyen ortamlar için güvenli geçiş
    }
  }

  get<T>(key: string): CacheEntry<T> | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.fetchedAt > DEFAULT_TTL_MS) {
      this.cache.delete(key);
      this.totalBytes = Math.max(0, this.totalBytes - entry.sizeBytes);
      return null;
    }

    // LRU sırasını güncelle (en son kullanılanı sona taşı)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry as CacheEntry<T>;
  }

  set<T>(key: string, data: T): CacheEntry<T> {
    const existing = this.cache.get(key);
    if (existing) {
      this.cache.delete(key);
      this.totalBytes = Math.max(0, this.totalBytes - existing.sizeBytes);
    }

    const sizeBytes = estimateBytes(data);
    const entry: CacheEntry<T> = {
      data,
      fetchedAt: Date.now(),
      sizeBytes,
    };

    // Tekil kayıt dahi tavanı aşmıyorsa sakla
    if (sizeBytes > MAX_ESTIMATED_BYTES) {
      return entry;
    }

    this.cache.set(key, entry);
    this.totalBytes += sizeBytes;

    // Bellek ve kayıt sayısı tavanı aşılırsa en eski kayıtları çıkar (LRU Eviction)
    while (this.cache.size > MAX_ENTRIES || this.totalBytes > MAX_ESTIMATED_BYTES) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.cache.get(oldestKey);
      this.cache.delete(oldestKey);
      if (oldest) {
        this.totalBytes = Math.max(0, this.totalBytes - oldest.sizeBytes);
      }
    }

    return entry;
  }

  delete(key: string): void {
    const existing = this.cache.get(key);
    if (!existing) return;
    this.cache.delete(key);
    this.totalBytes = Math.max(0, this.totalBytes - existing.sizeBytes);
  }

  clearByPrefix(prefix: string): void {
    for (const [key, entry] of this.cache.entries()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
        this.totalBytes = Math.max(0, this.totalBytes - entry.sizeBytes);
      }
    }
  }

  clear(): void {
    this.cache.clear();
    this.totalBytes = 0;
  }

  getStats(): { entries: number; totalBytes: number } {
    return {
      entries: this.cache.size,
      totalBytes: this.totalBytes,
    };
  }
}

export const contentCache = new ContentCache();
