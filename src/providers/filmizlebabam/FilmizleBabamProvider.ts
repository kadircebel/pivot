import {
  CategoryOption,
  EpisodeItem,
  HomeData,
  HomeSection,
  IMovieSourceProvider,
  MediaDetail,
  PaginatedResult,
  SeasonItem,
  VideoSourceOption,
} from '../../core/interfaces/IMovieSourceProvider';
import { logError } from '../../services/appLogger';
import { MediaItem } from '../../types/media';

const FILMIZLEBABAM_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://filmizlebabam.click/',
};

const FILMIZLEBABAM_CATEGORIES: CategoryOption[] = [
  { id: 'aksiyon', name: 'Aksiyon', path: 'tur/aksiyon' },
  { id: 'aile', name: 'Aile', path: 'tur/aile' },
  { id: 'animasyon', name: 'Animasyon', path: 'tur/animasyon' },
  { id: 'anime', name: 'Anime', path: 'tur/anime' },
  { id: 'belgesel', name: 'Belgesel', path: 'tur/belgesel' },
  { id: 'bilim-kurgu', name: 'Bilim Kurgu', path: 'tur/bilim-kurgu' },
  { id: 'biyografi', name: 'Biyografi', path: 'tur/biyografi' },
  { id: 'dram', name: 'Dram', path: 'tur/dram' },
  { id: 'fantastik', name: 'Fantastik', path: 'tur/fantastik' },
  { id: 'gerilim', name: 'Gerilim', path: 'tur/gerilim' },
  { id: 'gizem', name: 'Gizem', path: 'tur/gizem' },
  { id: 'komedi', name: 'Komedi', path: 'tur/komedi' },
  { id: 'korku', name: 'Korku', path: 'tur/korku' },
  { id: 'macera', name: 'Macera', path: 'tur/macera' },
  { id: 'muzik', name: 'Müzik', path: 'tur/muzik' },
  { id: 'romantik', name: 'Romantik', path: 'tur/romantik' },
  { id: 'savas', name: 'Savaş', path: 'tur/savas' },
  { id: 'suc', name: 'Suç', path: 'tur/suc' },
  { id: 'tarih', name: 'Tarih', path: 'tur/tarih' },
  { id: 'western', name: 'Vahşi Batı', path: 'tur/western' },
  { id: 'netflix', name: 'Netflix', path: 'platform/netflix' },
  { id: 'disney', name: 'Disney+', path: 'platform/disney' },
  { id: 'amazon-prime', name: 'Amazon Prime', path: 'platform/amazon-prime' },
  { id: 'apple-tv', name: 'Apple TV+', path: 'platform/apple-tv' },
  { id: 'hbo-max', name: 'HBO Max', path: 'platform/hbo-max' },
  { id: 'blutv', name: 'BluTV', path: 'platform/blutv' },
  { id: 'exxen', name: 'Exxen', path: 'platform/exxen' },
];

const NON_MEDIA_SEGMENTS = [
  '/locale/',
  '/platform/',
  '/tur/',
  '/film-izle/',
  '/yabanci-dizi-izle/',
  '/animes',
  '/kesfet',
  '/takvim',
  '/canli-diziler',
  '/bolum/',
  '/ara',
];

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function normalizeUrl(url: string, baseUrl: string = 'https://filmizlebabam.click'): string {
  if (!url) return '';
  const clean = url.trim().replace(/\\\//g, '/');
  if (clean.startsWith('//')) return `https:${clean}`;
  if (clean.startsWith('/')) return `${baseUrl}${clean}`;
  return clean;
}

/**
 * filmizlebabam.click için çoklu kaynak arayüzü (IMovieSourceProvider) implementasyonu.
 */
export class FilmizleBabamProvider implements IMovieSourceProvider {
  readonly id = 'filmizlebabam';
  readonly name = 'FilmizleBabam';
  readonly baseUrl = 'https://filmizlebabam.click';
  readonly version = '1.0.0';
  readonly subtitle = 'Film & Dizi • Platformlar';
  readonly languageLabel = 'TR';
  readonly supportsSeries = true;

  private async fetchHtml(
    url: string,
    customHeaders?: Record<string, string>
  ): Promise<string> {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...FILMIZLEBABAM_HEADERS,
        ...(customHeaders || {}),
      },
    });
    if (!response.ok) {
      logError('FilmizleBabam', 'http_error', undefined, {
        status: response.status,
        url,
      });
      throw new Error(`HTTP error! status: ${response.status} url: ${url}`);
    }
    return await response.text();
  }

  private parseCards(
    html: string,
    forceType?: 'movie' | 'series'
  ): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const cardRegex =
      /<a\s+href="(https?:\/\/filmizlebabam\.click\/[^"]+)"[^>]*class="[^"]*group block[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null) {
      const detailUrl = normalizeUrl(match[1], this.baseUrl);
      if (
        !detailUrl ||
        seen.has(detailUrl) ||
        NON_MEDIA_SEGMENTS.some((seg) => detailUrl.includes(seg))
      ) {
        continue;
      }

      const block = match[2];
      // Sadece afiş kartlarını (aspect-[2/3]) al; bölüm kartlarını atla
      if (!block.includes('aspect-[2/3]')) {
        continue;
      }
      seen.add(detailUrl);

      const imgMatch =
        /<img[^>]+src="([^"]+)"/i.exec(block) ||
        /<img[^>]+data-src="([^"]+)"/i.exec(block);
      const rawPoster =
        imgMatch?.[1] && !imgMatch[1].startsWith('data:') ? imgMatch[1] : '';
      const posterUrl = rawPoster ? normalizeUrl(rawPoster, this.baseUrl) : '';

      const titleMatch =
        /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(block) ||
        /<img[^>]+alt="([^"]+)"/i.exec(block);
      let title = titleMatch ? stripTags(titleMatch[1]) : '';
      title = title
        .replace(/\s+(?:Film|Dizi|Anime)\s+izle$/i, '')
        .replace(/\s+izle$/i, '')
        .trim();
      if (!title) continue;

      const yearMatch =
        /<p[^>]*class="[^"]*text-content-muted[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(block);
      const yearNum = yearMatch ? /(\d{4})/.exec(stripTags(yearMatch[1])) : null;
      const year = yearNum ? yearNum[1] : undefined;

      const ratingMatch =
        /<span[^>]*class="[^"]*badge-rating[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const ratingClean = ratingMatch
        ? stripTags(ratingMatch[1]).replace(',', '.')
        : '';
      const ratingNum = /(\d+(?:\.\d+)?)/.exec(ratingClean);
      const imdbRating = ratingNum ? ratingNum[1] : undefined;

      const blockLower = block.toLowerCase();
      let languageBadge: string | undefined;
      if (blockLower.includes('dublaj') && blockLower.includes('altyaz')) {
        languageBadge = 'Dublaj - Altyazı';
      } else if (blockLower.includes('dublaj')) {
        languageBadge = 'Türkçe Dublaj';
      } else if (blockLower.includes('altyaz')) {
        languageBadge = 'Türkçe Altyazı';
      } else if (block.includes('badge-hd')) {
        languageBadge = 'HD';
      }

      const type: 'movie' | 'series' =
        forceType ||
        (detailUrl.includes('/dizi/') || detailUrl.includes('/anime/')
          ? 'series'
          : 'movie');

      items.push({
        id: `${this.id}-${detailUrl}`,
        title,
        posterUrl,
        backdropUrl: posterUrl,
        year,
        imdbRating,
        languageBadge,
        type,
        detailUrl,
      });
    }

    return items;
  }

  private extractTotalPages(html: string): number {
    let maxPage = 1;
    const pageRegex = /[?&]page=(\d+)/gi;
    let m: RegExpExecArray | null;
    while ((m = pageRegex.exec(html)) !== null) {
      const n = Number(m[1]);
      if (n > maxPage) maxPage = n;
    }
    return maxPage;
  }

  getCategories(): CategoryOption[] {
    return FILMIZLEBABAM_CATEGORIES;
  }

  async getHome(): Promise<HomeData> {
    const html = await this.fetchHtml(`${this.baseUrl}/`);
    const sections: HomeSection[] = [];
    const targetSections = [
      { key: 'trend filmler', id: 'fb-trend-movies', title: 'Trend Filmler', type: 'movie' as const },
      { key: 'son eklenen filmler', id: 'fb-latest-movies', title: 'Son Eklenen Filmler', type: 'movie' as const },
      { key: 'trend diziler', id: 'fb-trend-series', title: 'Trend Diziler', type: 'series' as const },
      { key: 'son eklenen diziler', id: 'fb-latest-series', title: 'Son Eklenen Diziler', type: 'series' as const },
    ];

    const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
    const markers: Array<{ title: string; start: number }> = [];
    let hm: RegExpExecArray | null;
    while ((hm = h2Regex.exec(html)) !== null) {
      markers.push({ title: stripTags(hm[1]), start: hm.index });
    }

    for (let i = 0; i < markers.length; i++) {
      const headingLower = markers[i].title.toLowerCase();
      const matched = targetSections.find((t) => headingLower === t.key);
      if (!matched) continue;

      const sliceEnd = i + 1 < markers.length ? markers[i + 1].start : html.length;
      const chunk = html.slice(markers[i].start, sliceEnd);
      const items = this.parseCards(chunk, matched.type);
      if (items.length > 0) {
        sections.push({
          id: matched.id,
          title: matched.title,
          items,
        });
      }
    }

    if (sections.length === 0) {
      const fallbackItems = this.parseCards(html);
      if (fallbackItems.length > 0) {
        sections.push({
          id: 'fb-home-all',
          title: 'Öne Çıkan İçerikler',
          items: fallbackItems.slice(0, 24),
        });
      }
    }

    const trendMoviesSection = sections.find((s) => s.id === 'fb-trend-movies');
    const featured = (trendMoviesSection?.items || sections[0]?.items || []).slice(0, 5);

    return {
      featured,
      sections,
    };
  }

  async getMovies(page: number = 1, categoryPath?: string): Promise<PaginatedResult> {
    let url: string;
    let forceType: 'movie' | 'series' | undefined = 'movie';

    if (categoryPath) {
      const cleanPath = categoryPath.replace(/^\/+|\/+$/g, '');
      forceType = undefined; // Tür ve platform sayfaları hem film hem dizi içerebilir
      url =
        page <= 1
          ? `${this.baseUrl}/${cleanPath}`
          : `${this.baseUrl}/${cleanPath}?page=${page}`;
    } else {
      url =
        page <= 1
          ? `${this.baseUrl}/film-izle/`
          : `${this.baseUrl}/film-izle/?page=${page}`;
    }

    const html = await this.fetchHtml(url);
    const items = this.parseCards(html, forceType);
    const totalPages = this.extractTotalPages(html);

    return {
      items,
      currentPage: page,
      totalPages,
      hasNextPage: page < totalPages,
    };
  }

  async getSeries(page: number = 1): Promise<PaginatedResult> {
    const url =
      page <= 1
        ? `${this.baseUrl}/yabanci-dizi-izle/`
        : `${this.baseUrl}/yabanci-dizi-izle/?page=${page}`;

    const html = await this.fetchHtml(url);
    const items = this.parseCards(html, 'series');
    const totalPages = this.extractTotalPages(html);

    return {
      items,
      currentPage: page,
      totalPages,
      hasNextPage: page < totalPages,
    };
  }

  async search(query: string): Promise<PaginatedResult> {
    const cleanQuery = query.trim();
    const url = cleanQuery
      ? `${this.baseUrl}/ara?q=${encodeURIComponent(cleanQuery)}`
      : `${this.baseUrl}/film-izle/`;

    const html = await this.fetchHtml(url);
    const items = this.parseCards(html);

    return {
      items,
      currentPage: 1,
      hasNextPage: false,
    };
  }

  private parseSectionEpisodes(
    html: string,
    seasonNumber: number
  ): EpisodeItem[] {
    const bIdx = html.indexOf('id="bolumler"');
    if (bIdx === -1) return [];
    const endIdx = html.indexOf('</section>', bIdx);
    const slice = endIdx > bIdx ? html.slice(bIdx, endIdx) : html.slice(bIdx, bIdx + 25000);

    const episodes: EpisodeItem[] = [];
    const seen = new Set<string>();
    const epRegex =
      /<a[^>]+href="(https?:\/\/filmizlebabam\.click\/bolum\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;

    while ((m = epRegex.exec(slice)) !== null) {
      const epUrl = normalizeUrl(m[1], this.baseUrl);
      if (!epUrl || seen.has(epUrl)) continue;
      seen.add(epUrl);

      const block = m[2];
      const nameMatch = /<p[^>]*class="[^"]*mt-2[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(block);
      const labelMatch = /<p[^>]*class="[^"]*text-content-muted[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(block);
      const labelText = labelMatch ? stripTags(labelMatch[1]) : '';

      const numMatch =
        /(\d+)\.\s*Bölüm/i.exec(labelText) ||
        /-(\d+)-bolum/i.exec(epUrl);
      const episodeNumber = numMatch ? Number(numMatch[1]) : episodes.length + 1;
      const epName = nameMatch ? stripTags(nameMatch[1]) : '';
      const epTitle = epName
        ? `${episodeNumber}. Bölüm • ${epName}`
        : `${episodeNumber}. Bölüm`;

      episodes.push({
        id: epUrl,
        seasonNumber,
        episodeNumber,
        title: epTitle,
        detailUrl: epUrl,
        hasSubtitles: true,
      });
    }

    episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
    return episodes;
  }

  private extractPlayerSources(html: string): VideoSourceOption[] {
    const sources: VideoSourceOption[] = [];
    const seen = new Set<string>();

    const templateRegex = /<template[^>]*data-tbx-defer[^>]*>([\s\S]*?)<\/template>/gi;
    let tMatch: RegExpExecArray | null;
    const chunks: string[] = [];
    while ((tMatch = templateRegex.exec(html)) !== null) {
      chunks.push(tMatch[1]);
    }
    if (chunks.length === 0) {
      chunks.push(html);
    }

    for (const chunk of chunks) {
      const pvMatch = /data-pv="([^"]+)"/i.exec(chunk);
      const scriptMatch =
        /<script[^>]+src="([^"]+(?:assets\/js\/core|e\/c)\.js[^"]*)"/i.exec(chunk);
      if (pvMatch?.[1] && scriptMatch?.[1]) {
        const playerBase = normalizeUrl(scriptMatch[1], this.baseUrl).replace(
          /\/(?:e\/c|assets\/js\/core)\.js.*$/,
          ''
        );
        const embedUrl = `${playerBase}/assets/js/s.php?s=${encodeURIComponent(pvMatch[1])}`;
        if (!seen.has(embedUrl)) {
          seen.add(embedUrl);
          sources.push({
            id: `fb-pv-${sources.length + 1}`,
            name: `Pilavyer Player (HD)`,
            embedUrl,
            language: 'tr',
          });
        }
      }

      const iframeRegex = /<iframe[^>]+src="([^"]+)"/gi;
      let im: RegExpExecArray | null;
      while ((im = iframeRegex.exec(chunk)) !== null) {
        const src = normalizeUrl(im[1], this.baseUrl);
        if (!src || /youtube\.com|youtu\.be/i.test(src) || seen.has(src)) {
          continue;
        }
        seen.add(src);
        sources.push({
          id: `fb-ifr-${sources.length + 1}`,
          name: `Oynatıcı ${sources.length + 1}`,
          embedUrl: src,
          language: 'tr',
        });
      }
    }

    return sources;
  }

  async getDetails(detailUrl: string): Promise<MediaDetail> {
    const html = await this.fetchHtml(detailUrl);

    let title = '';
    let description = '';
    let posterUrl = '';
    let backdropUrl = '';
    let duration: string | undefined;
    let imdbRating: string | undefined;
    let year: string | undefined;
    let director: string | undefined;
    const genres: string[] = [];
    const actors: { name: string; url?: string }[] = [];

    // 1. JSON-LD Schema.org (@graph destekli)
    const ldRegex = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        const nodes = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
        const mediaNode = nodes.find((n: any) =>
          ['Movie', 'TVSeries', 'TVEpisode'].includes(n?.['@type'])
        );
        if (!mediaNode) continue;

        if (mediaNode.name) title = decodeHtmlEntities(String(mediaNode.name));
        if (mediaNode.description) {
          description = decodeHtmlEntities(String(mediaNode.description));
        }
        if (mediaNode.image) {
          const imgVal = Array.isArray(mediaNode.image)
            ? mediaNode.image[0]
            : mediaNode.image?.url || mediaNode.image;
          if (imgVal) posterUrl = normalizeUrl(String(imgVal), this.baseUrl);
        }
        const dateStr = mediaNode.datePublished || mediaNode.dateCreated;
        if (dateStr && /^\d{4}/.test(String(dateStr))) {
          year = String(dateStr).slice(0, 4);
        }
        if (mediaNode.duration) {
          const dMatch = /PT(?:(\d+)H)?(?:(\d+)M)?/i.exec(String(mediaNode.duration));
          if (dMatch) {
            const mins = Number(dMatch[1] || 0) * 60 + Number(dMatch[2] || 0);
            if (mins > 0) duration = `${mins} dk`;
          }
        }
        if (mediaNode.aggregateRating?.ratingValue) {
          imdbRating = String(mediaNode.aggregateRating.ratingValue);
        }
        if (mediaNode.director) {
          const dirObj = Array.isArray(mediaNode.director)
            ? mediaNode.director[0]
            : mediaNode.director;
          if (dirObj?.name) director = decodeHtmlEntities(String(dirObj.name));
        }
        if (Array.isArray(mediaNode.genre)) {
          mediaNode.genre.forEach((g: any) => {
            if (g) genres.push(decodeHtmlEntities(String(g)));
          });
        }
        if (Array.isArray(mediaNode.actor)) {
          mediaNode.actor.forEach((a: any) => {
            if (a?.name) {
              actors.push({ name: decodeHtmlEntities(String(a.name)) });
            }
          });
        }
        break;
      } catch {
        // JSON-LD parse edilemezse DOM fallback
      }
    }

    // 2. DOM Fallbacks
    if (!title) {
      const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
      title = h1Match ? stripTags(h1Match[1]).replace(/\s+izle$/i, '').trim() : 'İçerik';
    }
    if (!description) {
      const metaDesc = /<meta[^>]+name="description"[^>]+content="([^"]+)"/i.exec(html);
      if (metaDesc) description = decodeHtmlEntities(metaDesc[1]);
    }
    const bgMatch = /(https?:\/\/filmizlebabam\.click\/storage\/tmdb\/backdrops\/[^"'\s)]+)/i.exec(html);
    if (bgMatch?.[1]) {
      backdropUrl = normalizeUrl(bgMatch[1], this.baseUrl);
    } else {
      backdropUrl = posterUrl;
    }

    const isSeriesRoot =
      (detailUrl.includes('/dizi/') || detailUrl.includes('/anime/')) &&
      !detailUrl.includes('/bolum/');

    // 3. Dizi ana sayfası ise sezonları ve bölümleri çek
    if (isSeriesRoot) {
      const bIdx = html.indexOf('id="bolumler"');
      const bolumlerHtml = bIdx >= 0 ? html.slice(bIdx, bIdx + 30000) : '';
      const seasonTabMap = new Map<number, string>();
      const sTabRegex =
        /<a[^>]+href="(https?:\/\/filmizlebabam\.click\/[^"]+\?sezon=(\d+)[^"]*)"/gi;
      let sm: RegExpExecArray | null;
      while ((sm = sTabRegex.exec(bolumlerHtml)) !== null) {
        const sNum = Number(sm[2]);
        if (sNum > 0 && !seasonTabMap.has(sNum)) {
          seasonTabMap.set(sNum, normalizeUrl(sm[1].split('#')[0], this.baseUrl));
        }
      }

      const seasonNumbers =
        seasonTabMap.size > 0
          ? Array.from(seasonTabMap.keys()).sort((a, b) => a - b).slice(0, 12)
          : [1];

      const seasons: SeasonItem[] = [];
      const firstSeasonNum = seasonNumbers[0] || 1;
      const firstEpisodes = this.parseSectionEpisodes(html, firstSeasonNum);
      if (firstEpisodes.length > 0) {
        seasons.push({
          seasonNumber: firstSeasonNum,
          title: `${firstSeasonNum}. Sezon`,
          episodes: firstEpisodes,
        });
      }

      const extraSeasons = seasonNumbers.slice(1);
      if (extraSeasons.length > 0) {
        const extraResults = await Promise.allSettled(
          extraSeasons.map(async (sNum) => {
            const sUrl = seasonTabMap.get(sNum);
            if (!sUrl) return null;
            const sHtml = await this.fetchHtml(sUrl);
            const eps = this.parseSectionEpisodes(sHtml, sNum);
            return eps.length > 0
              ? {
                  seasonNumber: sNum,
                  title: `${sNum}. Sezon`,
                  episodes: eps,
                }
              : null;
          })
        );

        extraResults.forEach((res) => {
          if (res.status === 'fulfilled' && res.value) {
            seasons.push(res.value);
          }
        });
        seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
      }

      return {
        id: `${this.id}-${detailUrl}`,
        title,
        year,
        imdbRating,
        posterUrl,
        backdropUrl,
        description,
        duration,
        genres,
        actors,
        director,
        sources: [],
        seasons,
        type: 'series',
        detailUrl,
      };
    }

    // 4. Film veya tekil bölüm sayfası oynatıcı kaynakları
    const sources = this.extractPlayerSources(html);
    if (sources.length === 0) {
      logError('FilmizleBabam', 'empty_detail_sources', undefined, { detailUrl });
    }

    return {
      id: `${this.id}-${detailUrl}`,
      title,
      year,
      imdbRating,
      posterUrl,
      backdropUrl,
      description,
      duration,
      genres,
      actors,
      director,
      sources,
      type: detailUrl.includes('/bolum/') ? 'series' : 'movie',
      detailUrl,
    };
  }
}
