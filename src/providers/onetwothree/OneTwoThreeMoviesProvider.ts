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

const ONETWOTHREE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://ww8.123moviesfree.net/',
};

const ONETWOTHREE_CATEGORIES: CategoryOption[] = [
  { id: 'action', name: 'Action', path: 'genre/action' },
  { id: 'adventure', name: 'Adventure', path: 'genre/adventure' },
  { id: 'animation', name: 'Animation', path: 'genre/animation' },
  { id: 'biography', name: 'Biography', path: 'genre/biography' },
  { id: 'comedy', name: 'Comedy', path: 'genre/comedy' },
  { id: 'crime', name: 'Crime', path: 'genre/crime' },
  { id: 'documentary', name: 'Documentary', path: 'genre/documentary' },
  { id: 'drama', name: 'Drama', path: 'genre/drama' },
  { id: 'family', name: 'Family', path: 'genre/family' },
  { id: 'fantasy', name: 'Fantasy', path: 'genre/fantasy' },
  { id: 'film-noir', name: 'Film-Noir', path: 'genre/film-noir' },
  { id: 'game-show', name: 'Game-Show', path: 'genre/game-show' },
  { id: 'history', name: 'History', path: 'genre/history' },
  { id: 'horror', name: 'Horror', path: 'genre/horror' },
  { id: 'music', name: 'Music', path: 'genre/music' },
  { id: 'musical', name: 'Musical', path: 'genre/musical' },
  { id: 'mystery', name: 'Mystery', path: 'genre/mystery' },
  { id: 'news', name: 'News', path: 'genre/news' },
  { id: 'reality-tv', name: 'Reality-TV', path: 'genre/reality-tv' },
  { id: 'romance', name: 'Romance', path: 'genre/romance' },
  { id: 'sci-fi', name: 'Sci-Fi', path: 'genre/sci-fi' },
  { id: 'short', name: 'Short', path: 'genre/short' },
  { id: 'sport', name: 'Sport', path: 'genre/sport' },
  { id: 'talk-show', name: 'Talk-Show', path: 'genre/talk-show' },
  { id: 'thriller', name: 'Thriller', path: 'genre/thriller' },
  { id: 'war', name: 'War', path: 'genre/war' },
  { id: 'western', name: 'Western', path: 'genre/western' },
];

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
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

function normalizeUrl(
  url: string,
  baseUrl: string = 'https://ww8.123moviesfree.net'
): string {
  if (!url) return '';
  const clean = decodeHtmlEntities(url.trim()).replace(/\\\//g, '/');
  if (clean.startsWith('//')) return `https:${clean}`;
  if (clean.startsWith('/')) return `${baseUrl}${clean.replace(/^\/\/+/, '/')}`;
  return clean;
}

function extractSlug(url: string): string {
  const parts = url.replace(/\/+$/, '').split('/');
  return parts[parts.length - 1] || url;
}

/**
 * ww8.123moviesfree.net için çoklu kaynak arayüzü (IMovieSourceProvider) implementasyonu.
 * Tırnaksız HTML5 attribute'ları, /searching JSON API'si ve Ployan/Vidara akış yönlendirmesini destekler.
 */
export class OneTwoThreeMoviesProvider implements IMovieSourceProvider {
  readonly id = '123movies';
  readonly name = '123Movies (EN)';
  readonly baseUrl = 'https://ww8.123moviesfree.net';
  readonly version = '1.0.0';
  readonly subtitle = 'Yabancı Arşiv • Film & Dizi';
  readonly languageLabel = 'EN';
  readonly supportsSeries = true;

  private async fetchText(
    url: string,
    customHeaders?: Record<string, string>
  ): Promise<string> {
    const requestInit = {
      method: 'GET',
      headers: {
        ...ONETWOTHREE_HEADERS,
        ...(customHeaders || {}),
      },
    };

    let response = await fetch(url, requestInit);
    if (response.status === 429 || response.status === 503) {
      await new Promise<void>((resolve) => setTimeout(resolve, 800));
      response = await fetch(url, requestInit);
    }

    if (!response.ok) {
      logError('123Movies', 'http_error', undefined, {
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
      /<a\b([^>]*class=(?:"[^"]*\bposter\b[^"]*"|'[^']*\bposter\b[^']*'|[^\s>]*poster[^\s>]*)[^>]*)>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null) {
      const attrs = match[1];
      const block = match[2];
      const hrefMatch = /\bhref=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(attrs);
      const rawHref = hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '';
      if (!rawHref.includes('/movie/') && !rawHref.includes('/season/')) {
        continue;
      }

      const detailUrl = normalizeUrl(rawHref, this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const dataSrcMatch = /\bdata-src=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(block);
      const rawPoster =
        dataSrcMatch?.[1] || dataSrcMatch?.[2] || dataSrcMatch?.[3] || '';
      let posterUrl = rawPoster ? normalizeUrl(rawPoster, this.baseUrl) : '';
      const slug = extractSlug(detailUrl);
      if (!posterUrl && slug) {
        posterUrl = `https://img.icdn.my.id/thumb/w_200/h_300/${slug}.jpg`;
      }

      const titleMatch =
        /<h2[^>]*class=(?:"[^"]*card-title[^"]*"|'[^']*card-title[^']*'|[^\s>]*card-title[^\s>]*)[^>]*>([\s\S]*?)<\/h2>/i.exec(
          block
        ) || /\balt=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(block);
      const rawTitle =
        titleMatch?.[1] || titleMatch?.[2] || titleMatch?.[3] || '';
      const title = stripTags(rawTitle);
      if (!title) continue;

      const badgeMatch =
        /<span[^>]*class=(?:"[^"]*\bmlbq\b[^"]*"|'[^']*\bmlbq\b[^']*'|mlbq)[^>]*>([\s\S]*?)<\/span>/i.exec(
          block
        );
      const languageBadge = badgeMatch ? stripTags(badgeMatch[1]) : undefined;

      const type: 'movie' | 'series' =
        forceType || (detailUrl.includes('/season/') ? 'series' : 'movie');

      items.push({
        id: `${this.id}-${slug}`,
        title,
        posterUrl,
        backdropUrl: slug
          ? `https://img.icdn.my.id/cover/w_1200/h_500/${slug}.jpg`
          : posterUrl,
        languageBadge,
        type,
        detailUrl,
      });
    }

    return items;
  }

  private parseCarousel(html: string): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const chunks = html.split(/<div\s+class=(?:"carousel-item[^"]*"|carousel-item)[^>]*>/i);
    if (chunks.length <= 1) return items;

    for (let i = 1; i < chunks.length; i++) {
      const chunk = chunks[i].slice(0, 1800);
      const hrefMatch = /\bhref=(?:"([^"]*\/(?:movie|season)\/[^"]+)"|'([^']*\/(?:movie|season)\/[^']+)'|([^\s>]*\/(?:movie|season)\/[^\s>]+))/i.exec(
        chunk
      );
      const rawHref = hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '';
      if (!rawHref) continue;

      const detailUrl = normalizeUrl(rawHref, this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const bgMatch = /\bdata-src=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(chunk);
      const rawBg = bgMatch?.[1] || bgMatch?.[2] || bgMatch?.[3] || '';
      const backdropUrl = rawBg ? normalizeUrl(rawBg, this.baseUrl) : '';

      const titleMatch = /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(chunk);
      const title = titleMatch ? stripTags(titleMatch[1]) : '';
      if (!title) continue;

      const descMatch = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(chunk);
      const overview = descMatch ? stripTags(descMatch[1]) : undefined;

      const slug = extractSlug(detailUrl);
      const posterUrl = slug
        ? `https://img.icdn.my.id/thumb/w_200/h_300/${slug}.jpg`
        : backdropUrl;

      items.push({
        id: `${this.id}-featured-${slug}`,
        title,
        posterUrl,
        backdropUrl: backdropUrl || posterUrl,
        overview,
        type: detailUrl.includes('/season/') ? 'series' : 'movie',
        detailUrl,
      });
    }

    return items;
  }

  private parsePagination(
    html: string,
    currentPage: number
  ): { totalPages: number; hasNextPage: boolean } {
    let totalPages = currentPage;
    const lastMatch =
      /href=(?:"([^"]+)"|'([^']+)'|([^\s>]+))\s+aria-label=(?:"Last"|'Last'|Last)/i.exec(
        html
      );
    const lastUrl = lastMatch?.[1] || lastMatch?.[2] || lastMatch?.[3] || '';
    if (lastUrl) {
      const pageNumMatch = /\/(\d+)\/?$/.exec(lastUrl);
      if (pageNumMatch?.[1]) {
        totalPages = Math.max(1, Number(pageNumMatch[1]));
      }
    } else {
      const pagBlock = /<ul\s+class="[^"]*pagination[^"]*"[^>]*>([\s\S]*?)<\/ul>/i.exec(
        html
      );
      if (pagBlock?.[1]) {
        const numRegex = /aria-label=(?:"Page\s+(\d+)"|'Page\s+(\d+)')/gi;
        let nm: RegExpExecArray | null;
        while ((nm = numRegex.exec(pagBlock[1])) !== null) {
          const n = Number(nm[1] || nm[2]);
          if (n > totalPages) totalPages = n;
        }
      }
    }

    const hasNext =
      currentPage < totalPages || /aria-label=(?:"Next"|'Next'|Next)/i.test(html);
    return {
      totalPages,
      hasNextPage: hasNext,
    };
  }

  private buildSourcesForEpisode(mid: string, eps: string): VideoSourceOption[] {
    if (!mid) return [];
    return [
      {
        id: `123m-vidara-${mid}-${eps}`,
        name: 'Server 1 (Vidara HD)',
        embedUrl: `https://ployan.me/api-resolve?mid=${mid}&eps=${eps}&srv=5`,
        language: 'sub',
      },
      {
        id: `123m-ployan-${mid}-${eps}`,
        name: 'Server 2 (Ployan HD)',
        embedUrl: `https://ployan.me/api-resolve?mid=${mid}&eps=${eps}&srv=1`,
        language: 'sub',
      },
    ];
  }

  private parseSectionEpisodes(
    html: string,
    seasonNumber: number,
    cleanSeasonUrl: string,
    mid: string
  ): EpisodeItem[] {
    const episodes: EpisodeItem[] = [];
    const seen = new Set<number>();
    const epRegex =
      /<button\b([^>]*id=(?:"ep-(\d+)"|'ep-(\d+)'|ep-(\d+))[^>]*)>([\s\S]*?)<\/button>/gi;
    let m: RegExpExecArray | null;

    while ((m = epRegex.exec(html)) !== null) {
      const attrs = m[1];
      const epNum = Number(m[2] || m[3] || m[4]);
      if (!epNum || seen.has(epNum)) continue;
      seen.add(epNum);

      const titleAttr = /\btitle=(?:"([^"]*)"|'([^']*)'|([^\s>]*))/i.exec(attrs);
      const rawTitle =
        titleAttr?.[1] || titleAttr?.[2] || titleAttr?.[3] || stripTags(m[5]);
      const epTitle = decodeHtmlEntities(rawTitle).trim() || `Episode ${epNum}`;

      episodes.push({
        id: `${this.id}-${mid}-s${seasonNumber}e${epNum}`,
        seasonNumber,
        episodeNumber: epNum,
        title: epTitle,
        detailUrl: `${cleanSeasonUrl}#ep=${epNum}&mid=${mid}`,
        hasSubtitles: true,
      });
    }

    episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
    return episodes;
  }

  getCategories(): CategoryOption[] {
    return ONETWOTHREE_CATEGORIES;
  }

  async getHome(): Promise<HomeData> {
    const html = await this.fetchText(`${this.baseUrl}/home/`);
    const featuredCarousel = this.parseCarousel(html);
    const sections: HomeSection[] = [];

    const mainIdx = html.indexOf('<main');
    const mainHtml = mainIdx >= 0 ? html.slice(mainIdx) : html;
    const chunks = mainHtml.split(/<div[^>]*class="[^"]*card-header[^"]*"[^>]*>/i);

    const sectionTitleMap: Record<string, { id: string; title: string; type?: 'movie' | 'series' }> = {
      suggestions: { id: '123m-suggestions', title: 'Önerilenler' },
      'latest movies': { id: '123m-latest-movies', title: 'Son Eklenen Filmler', type: 'movie' },
      'latest tv-series': { id: '123m-latest-series', title: 'Son Eklenen Diziler', type: 'series' },
    };

    for (let i = 1; i < chunks.length; i++) {
      const part = chunks[i];
      const endHeaderIdx = part.indexOf('</div>');
      const headerText =
        endHeaderIdx >= 0 ? stripTags(part.slice(0, endHeaderIdx)) : '';
      const mapped = sectionTitleMap[headerText.toLowerCase()];
      if (!mapped) continue;

      const items = this.parseCards(part, mapped.type);
      if (items.length > 0) {
        sections.push({
          id: mapped.id,
          title: mapped.title,
          items,
        });
      }
    }

    if (sections.length === 0) {
      const fallbackCards = this.parseCards(mainHtml);
      if (fallbackCards.length > 0) {
        sections.push({
          id: '123m-latest',
          title: 'Öne Çıkanlar ve Son Eklenenler',
          items: fallbackCards,
        });
      } else {
        logError('123Movies', 'empty_home_sections');
      }
    }

    const featured =
      featuredCarousel.length > 0
        ? featuredCarousel
        : sections[0]?.items.slice(0, 5) || [];

    return { featured, sections };
  }

  async getMovies(page: number = 1, categorySlug?: string): Promise<PaginatedResult> {
    let url: string;
    if (categorySlug) {
      const cleanCat = categorySlug
        .replace(/^\/?genre\//i, '')
        .replace(/^\/+|\/+$/g, '')
        .trim();
      url = `${this.baseUrl}/genre/${cleanCat}/${page > 1 ? `${page}/` : ''}`;
    } else {
      url = `${this.baseUrl}/movies/${page > 1 ? `${page}/` : ''}`;
    }

    const html = await this.fetchText(url);
    const items = this.parseCards(html);
    const { totalPages, hasNextPage } = this.parsePagination(html, page);

    if (items.length === 0 && page === 1) {
      logError('123Movies', 'empty_movies_page', undefined, { url, categorySlug });
    }

    return {
      items,
      currentPage: page,
      hasNextPage,
      totalPages,
    };
  }

  async getSeries(page: number = 1): Promise<PaginatedResult> {
    const url = `${this.baseUrl}/tv-series/${page > 1 ? `${page}/` : ''}`;
    const html = await this.fetchText(url);
    const items = this.parseCards(html, 'series');
    const { totalPages, hasNextPage } = this.parsePagination(html, page);

    if (items.length === 0 && page === 1) {
      logError('123Movies', 'empty_series_page', undefined, { url });
    }

    return {
      items,
      currentPage: page,
      hasNextPage,
      totalPages,
    };
  }

  async search(query: string, page: number = 1): Promise<PaginatedResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        items: [],
        currentPage: 1,
        hasNextPage: false,
        totalPages: 1,
      };
    }

    const limit = 40;
    const offset = Math.max(0, (page - 1) * limit);
    const url = `${this.baseUrl}/searching?q=${encodeURIComponent(
      trimmed
    )}&limit=${limit}&offset=${offset}`;

    const raw = await this.fetchText(url, {
      Accept: 'application/json',
      Referer: `${this.baseUrl}/search/?q=${encodeURIComponent(trimmed)}`,
    });

    const parsed = JSON.parse(raw);
    const rows: any[] = Array.isArray(parsed?.data) ? parsed.data : [];

    const items: MediaItem[] = [];
    const seen = new Set<string>();

    for (const row of rows) {
      if (!row?.s || !row?.t) continue;
      const slug = String(row.s);
      const isSeries = row.d === 's';
      const detailUrl = `${this.baseUrl}/${isSeries ? 'season' : 'movie'}/${slug}/`;
      if (seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const badge = row.q
        ? String(row.q)
        : isSeries && row.e
          ? `Eps ${row.e}`
          : undefined;

      items.push({
        id: `${this.id}-${slug}`,
        title: decodeHtmlEntities(String(row.t)),
        posterUrl: `https://img.icdn.my.id/thumb/w_200/h_300/${slug}.jpg`,
        backdropUrl: `https://img.icdn.my.id/cover/w_1200/h_500/${slug}.jpg`,
        year: row.y ? String(row.y) : undefined,
        languageBadge: badge,
        type: isSeries ? 'series' : 'movie',
        detailUrl,
      });
    }

    return {
      items,
      currentPage: page,
      hasNextPage: rows.length >= limit,
      totalPages: rows.length >= limit ? page + 1 : page,
    };
  }

  async getDetails(detailUrl: string): Promise<MediaDetail> {
    const fullUrl = normalizeUrl(detailUrl, this.baseUrl);
    const [cleanUrl, hashPart] = fullUrl.split('#');

    // Bölüm oynatma isteği (#ep=N&mid=M)
    if (hashPart) {
      const epMatch = /\bep=(\d+)/i.exec(hashPart);
      const midMatch = /\bmid=(\d+)/i.exec(hashPart);
      if (epMatch?.[1] && midMatch?.[1]) {
        const epNum = epMatch[1];
        const mid = midMatch[1];
        return {
          id: `${this.id}-${mid}-ep${epNum}`,
          title: `Episode ${epNum}`,
          posterUrl: '',
          backdropUrl: '',
          description: '',
          genres: [],
          actors: [],
          sources: this.buildSourcesForEpisode(mid, epNum),
          type: 'series',
          detailUrl: fullUrl,
        };
      }
    }

    const html = await this.fetchText(cleanUrl);
    const midMatch = /\bdata-mid=(?:"(\d+)"|'(\d+)'|(\d+))/i.exec(html);
    const mid = midMatch?.[1] || midMatch?.[2] || midMatch?.[3] || '';

    const modeMatch = /\bdata-mode=(?:"([a-z]+)"|'([a-z]+)'|([a-z]+))/i.exec(html);
    const dataMode = (modeMatch?.[1] || modeMatch?.[2] || modeMatch?.[3] || '').toLowerCase();

    let title = '';
    let description = '';
    let duration: string | undefined;
    let imdbRating: string | undefined;
    let year: string | undefined;
    let director: string | undefined;
    let country: string | undefined;
    let trailerUrl: string | undefined;
    let backdropUrl = '';
    let posterUrl = '';
    const genres: string[] = [];
    const actors: { name: string; url?: string }[] = [];

    // JSON-LD VideoObject & ItemList parse
    const ldRegex = /<script[^>]+type=(?:"application\/ld\+json"|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        if (parsed?.['@type'] === 'VideoObject') {
          if (parsed.description && !description) {
            description = decodeHtmlEntities(String(parsed.description));
          }
          if (parsed.aggregateRating?.ratingValue) {
            imdbRating = String(parsed.aggregateRating.ratingValue);
          }
          if (parsed.embedUrl) {
            trailerUrl = normalizeUrl(String(parsed.embedUrl), this.baseUrl);
          }
          if (Array.isArray(parsed.thumbnailUrl) && parsed.thumbnailUrl[0]) {
            backdropUrl = normalizeUrl(String(parsed.thumbnailUrl[0]), this.baseUrl);
          }
          break;
        }
      } catch {
        // JSON-LD bozuksa HTML fallback kullanılır
      }
    }

    const h1Match = /<h1[^>]*class="[^"]*card-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html) ||
      /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1Match?.[1]) {
      title = stripTags(h1Match[1]);
    }

    const descHtmlMatch = /<div[^>]*class="[^"]*fst-italic[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(
      html
    );
    if (descHtmlMatch?.[1]) {
      description = stripTags(descHtmlMatch[1]);
    }

    const genrePara = /<strong>Genre:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (genrePara?.[1]) {
      const gRegex = /<a[^>]*>([\s\S]*?)<\/a>/gi;
      let gm: RegExpExecArray | null;
      while ((gm = gRegex.exec(genrePara[1])) !== null) {
        const g = stripTags(gm[1]);
        if (g) genres.push(g);
      }
    }

    const actorPara = /<strong>Actor:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (actorPara?.[1]) {
      stripTags(actorPara[1])
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((name) => actors.push({ name }));
    }

    const dirPara = /<strong>Director:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (dirPara?.[1]) director = stripTags(dirPara[1]) || undefined;

    const countryPara = /<strong>Country:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (countryPara?.[1]) country = stripTags(countryPara[1]) || undefined;

    const durPara = /<strong>Duration:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (durPara?.[1]) duration = stripTags(durPara[1]) || undefined;

    const relPara = /<strong>Release:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (relPara?.[1]) {
      const ym = /\b((?:19|20)\d{2})\b/.exec(stripTags(relPara[1]));
      if (ym?.[1]) year = ym[1];
    }

    const imdbPara = /<strong>IMDb:<\/strong>([\s\S]*?)<\/p>/i.exec(html);
    if (imdbPara?.[1]) {
      const rm = /(\d+(?:\.\d+)?)\s*\/\s*10/.exec(stripTags(imdbPara[1]));
      if (rm?.[1]) imdbRating = rm[1];
    }

    if (!backdropUrl) {
      const bgMatch = /\bdata-src=(?:"(https:\/\/img\.icdn\.my\.id\/cover\/[^"]+)"|(https:\/\/img\.icdn\.my\.id\/cover\/[^\s>]+))/i.exec(
        html
      );
      const rawBg = bgMatch?.[1] || bgMatch?.[2];
      if (rawBg) backdropUrl = normalizeUrl(rawBg, this.baseUrl);
    }

    const posterMatch = /\bdata-src=(?:"(https:\/\/img\.icdn\.my\.id\/thumb\/[^"]+)"|(https:\/\/img\.icdn\.my\.id\/thumb\/[^\s>]+))/i.exec(
      html
    );
    const rawPoster = posterMatch?.[1] || posterMatch?.[2];
    posterUrl = rawPoster ? normalizeUrl(rawPoster, this.baseUrl) : backdropUrl;
    if (!backdropUrl) backdropUrl = posterUrl;

    const slug = extractSlug(cleanUrl);
    const isSeries = dataMode === 'serie' || cleanUrl.includes('/season/');

    if (isSeries) {
      const currentSeasonMatch = /-season-0*(\d+)-\d+$/i.exec(slug);
      const currentSeasonNum = currentSeasonMatch?.[1]
        ? Number(currentSeasonMatch[1])
        : 1;

      const seasons: SeasonItem[] = [];
      const firstEpisodes = this.parseSectionEpisodes(
        html,
        currentSeasonNum,
        cleanUrl,
        mid
      );
      if (firstEpisodes.length > 0) {
        seasons.push({
          seasonNumber: currentSeasonNum,
          title: `Sezon ${currentSeasonNum}`,
          episodes: firstEpisodes,
        });
      }

      // Aynı dizinin diğer sezon bağlantılarını bul
      const showPrefixMatch = /^(.+)-season-0*\d+-\d+$/i.exec(slug);
      if (showPrefixMatch?.[1]) {
        const showPrefix = showPrefixMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const siblingRegex = new RegExp(
          `https:\\/\\/ww8\\.123moviesfree\\.net\\/season\\/(${showPrefix}-season-0*(\\d+)-\\d+)\\/`,
          'gi'
        );
        const siblingMap = new Map<number, string>();
        let sm: RegExpExecArray | null;
        while ((sm = siblingRegex.exec(html)) !== null) {
          const sNum = Number(sm[2]);
          if (sNum > 0 && sNum !== currentSeasonNum && !siblingMap.has(sNum)) {
            siblingMap.set(sNum, `${this.baseUrl}/season/${sm[1]}/`);
          }
        }

        const siblingEntries = Array.from(siblingMap.entries())
          .sort((a, b) => a[0] - b[0])
          .slice(0, 6);

        if (siblingEntries.length > 0) {
          const siblingResults = await Promise.allSettled(
            siblingEntries.map(async ([sNum, sUrl]) => {
              const sHtml = await this.fetchText(sUrl);
              const sMidMatch = /\bdata-mid=(?:"(\d+)"|'(\d+)'|(\d+))/i.exec(sHtml);
              const sMid = sMidMatch?.[1] || sMidMatch?.[2] || sMidMatch?.[3] || '';
              const eps = this.parseSectionEpisodes(sHtml, sNum, sUrl, sMid);
              return eps.length > 0
                ? {
                    seasonNumber: sNum,
                    title: `Sezon ${sNum}`,
                    episodes: eps,
                  }
                : null;
            })
          );

          siblingResults.forEach((res) => {
            if (res.status === 'fulfilled' && res.value) {
              seasons.push(res.value);
            }
          });
          seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
        }
      }

      if (seasons.length === 0) {
        logError('123Movies', 'empty_series_episodes', undefined, { detailUrl: cleanUrl });
      }

      return {
        id: `${this.id}-${slug}`,
        title: title || 'TV Series',
        year,
        imdbRating,
        posterUrl,
        backdropUrl,
        description,
        duration,
        genres,
        actors,
        director,
        country,
        trailerUrl,
        sources: [],
        seasons,
        type: 'series',
        detailUrl: cleanUrl,
      };
    }

    const sources = this.buildSourcesForEpisode(mid, '1');
    if (sources.length === 0) {
      logError('123Movies', 'empty_detail_sources', undefined, { detailUrl: cleanUrl });
    }

    return {
      id: `${this.id}-${slug}`,
      title: title || 'Movie',
      year,
      imdbRating,
      posterUrl,
      backdropUrl,
      description,
      duration,
      genres,
      actors,
      director,
      country,
      trailerUrl,
      sources,
      type: 'movie',
      detailUrl: cleanUrl,
    };
  }
}
