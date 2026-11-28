import {
  CategoryOption,
  HomeData,
  HomeSection,
  IMovieSourceProvider,
  MediaDetail,
  PaginatedResult,
  VideoSourceOption,
} from '../../core/interfaces/IMovieSourceProvider';
import { logError } from '../../services/appLogger';
import { MediaItem } from '../../types/media';

const IZLEFILM_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://izlefilm.net/',
};

const IZLEFILM_CATEGORIES: CategoryOption[] = [
  { id: 'aile', name: 'Aile', path: 'Aile' },
  { id: 'aksiyon', name: 'Aksiyon', path: 'Aksiyon' },
  { id: 'animasyon', name: 'Animasyon', path: 'Animasyon' },
  { id: 'belgesel', name: 'Belgesel', path: 'Belgesel' },
  { id: 'bilim-kurgu', name: 'Bilim-Kurgu', path: 'Bilim-Kurgu' },
  { id: 'dram', name: 'Dram', path: 'Dram' },
  { id: 'fantastik', name: 'Fantastik', path: 'Fantastik' },
  { id: 'gerilim', name: 'Gerilim', path: 'Gerilim' },
  { id: 'gizem', name: 'Gizem', path: 'Gizem' },
  { id: 'komedi', name: 'Komedi', path: 'Komedi' },
  { id: 'korku', name: 'Korku', path: 'Korku' },
  { id: 'macera', name: 'Macera', path: 'Macera' },
  { id: 'muzik', name: 'Müzik', path: 'Müzik' },
  { id: 'romantik', name: 'Romantik', path: 'Romantik' },
  { id: 'savas', name: 'Savaş', path: 'Savaş' },
  { id: 'suc', name: 'Suç', path: 'Suç' },
  { id: 'tv-film', name: 'TV Film', path: 'TV film' },
  { id: 'tarih', name: 'Tarih', path: 'Tarih' },
  { id: 'vahsi-bati', name: 'Vahşi Batı', path: 'Vahşi Batı' },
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

function normalizeUrl(url: string, baseUrl: string = 'https://izlefilm.net'): string {
  if (!url) return '';
  const clean = decodeHtmlEntities(url.trim()).replace(/\\\//g, '/');
  if (clean.startsWith('//')) return `https:${clean}`;
  if (clean.startsWith('/')) return `${baseUrl}${clean}`;
  return clean;
}

function isYouTubeUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('youtube.com/') ||
    lower.includes('youtube-nocookie.com/') ||
    lower.includes('youtu.be/')
  );
}

function formatIsoDuration(isoDuration: string): string | undefined {
  const match = /PT(?:(\d+)H)?(?:(\d+)M)?/i.exec(isoDuration);
  if (!match) return undefined;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const totalMins = hours * 60 + mins;
  if (totalMins <= 0) return undefined;
  if (hours > 0 && mins > 0) {
    return `${hours} sa ${mins} dk`;
  }
  return `${totalMins} dk`;
}

/**
 * izlefilm.net için çoklu kaynak arayüzü (IMovieSourceProvider) implementasyonu.
 */
export class IzleFilmProvider implements IMovieSourceProvider {
  readonly id = 'izlefilm';
  readonly name = 'İzlefilm';
  readonly baseUrl = 'https://izlefilm.net';
  readonly version = '1.0.0';
  readonly subtitle = 'Sadece Film • TR/EN OK.ru';
  readonly languageLabel = 'TR';
  readonly supportsSeries = false;

  private async fetchHtml(
    url: string,
    customHeaders?: Record<string, string>
  ): Promise<string> {
    const requestInit = {
      method: 'GET',
      headers: {
        ...IZLEFILM_HEADERS,
        ...(customHeaders || {}),
      },
    };

    let response = await fetch(url, requestInit);
    if (response.status === 429 || response.status === 503) {
      await new Promise<void>((resolve) => setTimeout(resolve, 800));
      response = await fetch(url, requestInit);
    }

    if (!response.ok) {
      logError('IzleFilm', 'http_error', undefined, {
        status: response.status,
        url,
      });
      throw new Error(`HTTP error! status: ${response.status} url: ${url}`);
    }

    return await response.text();
  }

  private parseMovieCards(html: string): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const cardRegex = /<article\b[^>]*class="[^"]*movie-card[^"]*"[^>]*>([\s\S]*?)<\/article>/gi;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null) {
      const block = match[1];
      const hrefMatch = /<a[^>]+href="([^"]*\/film\/[^"]+)"/i.exec(block);
      if (!hrefMatch?.[1]) continue;

      const detailUrl = normalizeUrl(hrefMatch[1], this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const imgMatch = /<img[^>]+src="([^"]+)"/i.exec(block);
      const posterUrl = imgMatch?.[1] ? normalizeUrl(imgMatch[1], this.baseUrl) : '';

      const titleMatch =
        /<h3[^>]*class="[^"]*movie-title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i.exec(block) ||
        /<img[^>]+alt="([^"]+)"/i.exec(block);
      let title = titleMatch ? stripTags(titleMatch[1]) : '';
      title = title.replace(/\s+film\s+afişi$/i, '').trim();
      if (!title) continue;

      const yearMatch =
        /<span[^>]*class="[^"]*card-year[^"]*"[^>]*>(\d{4})<\/span>/i.exec(block);
      const year = yearMatch ? yearMatch[1] : undefined;

      const ratingMatch =
        /<span[^>]*class="[^"]*card-imdb[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const ratingNum = ratingMatch
        ? /(\d+(?:\.\d+)?)/.exec(stripTags(ratingMatch[1]).replace(',', '.'))
        : null;
      const imdbRating = ratingNum ? ratingNum[1] : undefined;

      const hasTr = block.includes('card-language-tr');
      const hasCc = block.includes('card-language-cc');
      let languageBadge: string | undefined;
      if (hasTr && hasCc) {
        languageBadge = 'Dublaj - Altyazı';
      } else if (hasTr) {
        languageBadge = 'Türkçe Dublaj';
      } else if (hasCc) {
        languageBadge = 'Türkçe Altyazı';
      }

      const slug = detailUrl.split('/film/').pop() || detailUrl;
      items.push({
        id: `${this.id}-${slug}`,
        title,
        posterUrl,
        backdropUrl: posterUrl,
        year,
        imdbRating,
        languageBadge,
        type: 'movie',
        detailUrl,
      });
    }

    return items;
  }

  private parseEditorShowcase(html: string): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const chunks = html.split('<div class="editor-slide"');
    if (chunks.length <= 1) return items;

    for (let i = 1; i < chunks.length; i++) {
      const chunk = chunks[i];
      const hrefMatch =
        /<a[^>]*class="[^"]*editor-cta[^"]*"[^>]+href="([^"]+)"/i.exec(chunk) ||
        /<a[^>]*class="[^"]*editor-poster[^"]*"[^>]+href="([^"]+)"/i.exec(chunk);
      if (!hrefMatch?.[1]) continue;

      const detailUrl = normalizeUrl(hrefMatch[1], this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const bgMatch =
        /<div[^>]*class="[^"]*editor-backdrop[^"]*"[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"/i.exec(
          chunk
        );
      const posterMatch =
        /<a[^>]*class="[^"]*editor-poster[^"]*"[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"/i.exec(
          chunk
        );
      const backdropUrl = bgMatch?.[1]
        ? normalizeUrl(bgMatch[1], this.baseUrl)
        : '';
      const posterUrl = posterMatch?.[1]
        ? normalizeUrl(posterMatch[1], this.baseUrl)
        : backdropUrl;

      const titleMatch = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(chunk);
      const title = titleMatch ? stripTags(titleMatch[1]) : '';
      if (!title) continue;

      const metaMatch = /<div[^>]*class="[^"]*editor-meta[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(
        chunk
      );
      const metaText = metaMatch ? stripTags(metaMatch[1]) : '';
      const yearMatch = /\b((?:19|20)\d{2})\b/.exec(metaText);
      const imdbMatch = /IMDb\s*(\d+(?:\.\d+)?)/i.exec(metaText);

      const summaryMatch =
        /<p[^>]*class="[^"]*editor-summary[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(chunk);
      const overview = summaryMatch ? stripTags(summaryMatch[1]) : undefined;

      const slug = detailUrl.split('/film/').pop() || detailUrl;
      items.push({
        id: `${this.id}-featured-${slug}`,
        title,
        posterUrl,
        backdropUrl: backdropUrl || posterUrl,
        year: yearMatch?.[1],
        imdbRating: imdbMatch?.[1],
        overview,
        type: 'movie',
        detailUrl,
      });
    }

    return items;
  }

  private parseSidebarPopular(html: string): MediaItem[] {
    const sectionMatch =
      /<section[^>]*class="[^"]*sidebar-popular[^"]*"[^>]*>([\s\S]*?)<\/section>/i.exec(
        html
      );
    if (!sectionMatch?.[1]) return [];

    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const itemRegex =
      /<a[^>]*class="[^"]*sidebar-movie[^"]*"[^>]+href="([^"]*\/film\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;

    while ((match = itemRegex.exec(sectionMatch[1])) !== null) {
      const detailUrl = normalizeUrl(match[1], this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const block = match[2];
      const imgMatch = /<img[^>]+src="([^"]+)"/i.exec(block);
      const posterUrl = imgMatch?.[1] ? normalizeUrl(imgMatch[1], this.baseUrl) : '';

      const titleMatch = /<strong>([\s\S]*?)<\/strong>/i.exec(block);
      const title = titleMatch ? stripTags(titleMatch[1]) : '';
      if (!title) continue;

      const smallMatch = /<small>([\s\S]*?)<\/small>/i.exec(block);
      const smallText = smallMatch ? stripTags(smallMatch[1]) : '';
      const imdbMatch = /IMDb\s*(\d+(?:\.\d+)?)/i.exec(smallText);
      const yearMatch = /^((?:19|20)\d{2})$/.exec(smallText);

      const slug = detailUrl.split('/film/').pop() || detailUrl;
      items.push({
        id: `${this.id}-pop-${slug}`,
        title,
        posterUrl,
        backdropUrl: posterUrl,
        year: yearMatch?.[1],
        imdbRating: imdbMatch?.[1],
        type: 'movie',
        detailUrl,
      });
    }

    return items;
  }

  private parsePagination(
    html: string,
    currentPage: number
  ): { totalPages: number; hasNextPage: boolean } {
    const pageInfo = /Sayfa\s+(\d+)\s*\/\s*(\d+)/i.exec(stripTags(html));
    if (pageInfo?.[2]) {
      const totalPages = Math.max(1, Number(pageInfo[2]));
      return {
        totalPages,
        hasNextPage: currentPage < totalPages,
      };
    }

    const hasNext = /rel="next"/i.test(html);
    return {
      totalPages: hasNext ? currentPage + 1 : currentPage,
      hasNextPage: hasNext,
    };
  }

  getCategories(): CategoryOption[] {
    return IZLEFILM_CATEGORIES;
  }

  async getHome(): Promise<HomeData> {
    const html = await this.fetchHtml(`${this.baseUrl}/`);
    const showcase = this.parseEditorShowcase(html);
    const latestMovies = this.parseMovieCards(html);
    const popularMovies = this.parseSidebarPopular(html);

    const featured = showcase.length > 0 ? showcase : latestMovies.slice(0, 4);
    const sections: HomeSection[] = [];

    if (showcase.length > 0) {
      sections.push({
        id: 'izlefilm-editor',
        title: 'Editörün Önerileri',
        items: showcase,
      });
    }

    if (latestMovies.length > 0) {
      sections.push({
        id: 'izlefilm-latest',
        title: 'Son Eklenen Filmler',
        items: latestMovies,
      });
    }

    if (popularMovies.length > 0) {
      sections.push({
        id: 'izlefilm-popular',
        title: 'Öne Çıkan Filmler',
        items: popularMovies,
      });
    }

    if (sections.length === 0) {
      logError('IzleFilm', 'empty_home_sections');
    }

    return { featured, sections };
  }

  async getMovies(page: number = 1, categorySlug?: string): Promise<PaginatedResult> {
    let url = `${this.baseUrl}/filmler`;
    const params: string[] = [];

    if (page > 1) {
      params.push(`sayfa=${page}`);
    }

    if (categorySlug) {
      const cleanCategory = categorySlug
        .replace(/^\/?filmler\?tur=/i, '')
        .replace(/^\/?tur\//i, '')
        .replace(/^\/+|\/+$/g, '')
        .trim();
      if (cleanCategory) {
        params.push(`tur=${encodeURIComponent(cleanCategory)}`);
      }
    }

    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }

    const html = await this.fetchHtml(url);
    const items = this.parseMovieCards(html);
    const { totalPages, hasNextPage } = this.parsePagination(html, page);

    if (items.length === 0 && page === 1) {
      logError('IzleFilm', 'empty_movies_page', undefined, { url, categorySlug });
    }

    return {
      items,
      currentPage: page,
      hasNextPage,
      totalPages,
    };
  }

  async getSeries(page: number = 1): Promise<PaginatedResult> {
    // izlefilm.net yalnızca film arşivi sunar; dizi bölümü yoktur.
    return {
      items: [],
      currentPage: page,
      hasNextPage: false,
      totalPages: 1,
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

    const url = `${this.baseUrl}/arama?q=${encodeURIComponent(trimmed)}${
      page > 1 ? `&sayfa=${page}` : ''
    }`;
    const html = await this.fetchHtml(url);
    const items = this.parseMovieCards(html);
    const { totalPages, hasNextPage } = this.parsePagination(html, page);

    return {
      items,
      currentPage: page,
      hasNextPage,
      totalPages,
    };
  }

  async getDetails(detailUrl: string): Promise<MediaDetail> {
    const fullUrl = normalizeUrl(detailUrl, this.baseUrl);
    const html = await this.fetchHtml(fullUrl);

    let title = '';
    let originalTitle: string | undefined;
    let description = '';
    let posterUrl = '';
    let backdropUrl = '';
    let year: string | undefined;
    let imdbRating: string | undefined;
    let duration: string | undefined;
    let director: string | undefined;
    let trailerUrl: string | undefined;
    const genres: string[] = [];
    const actors: { name: string; url?: string }[] = [];

    const ldRegex = /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        const nodes = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
        const movieNode = nodes.find((n: any) => n?.['@type'] === 'Movie');
        if (!movieNode) continue;

        if (movieNode.name) title = decodeHtmlEntities(String(movieNode.name));
        if (movieNode.alternateName) {
          originalTitle = decodeHtmlEntities(String(movieNode.alternateName));
        }
        if (movieNode.description) {
          description = decodeHtmlEntities(String(movieNode.description));
        }
        if (movieNode.image) {
          const imgVal = Array.isArray(movieNode.image)
            ? movieNode.image[0]
            : movieNode.image?.url || movieNode.image;
          if (imgVal) posterUrl = normalizeUrl(String(imgVal), this.baseUrl);
        }
        if (movieNode.duration) {
          duration = formatIsoDuration(String(movieNode.duration));
        }
        if (movieNode.director) {
          const dirObj = Array.isArray(movieNode.director)
            ? movieNode.director[0]
            : movieNode.director;
          if (dirObj?.name) director = decodeHtmlEntities(String(dirObj.name));
        }
        if (Array.isArray(movieNode.genre)) {
          movieNode.genre.forEach((g: any) => {
            if (g) genres.push(decodeHtmlEntities(String(g)));
          });
        }
        if (Array.isArray(movieNode.actor)) {
          movieNode.actor.forEach((a: any) => {
            if (a?.name) {
              actors.push({ name: decodeHtmlEntities(String(a.name)) });
            }
          });
        }
        if (movieNode.trailer?.thumbnailUrl) {
          backdropUrl = normalizeUrl(String(movieNode.trailer.thumbnailUrl), this.baseUrl);
        }
        if (movieNode.trailer?.embedUrl) {
          trailerUrl = normalizeUrl(String(movieNode.trailer.embedUrl), this.baseUrl);
        }
        break;
      } catch {
        // JSON-LD parse edilemezse HTML fallback çalışır
      }
    }

    const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1Match?.[1]) {
      const yearInH1 = /\((\d{4})\)/.exec(h1Match[1]);
      if (yearInH1?.[1]) year = yearInH1[1];
      if (!title) {
        title = stripTags(h1Match[1]).replace(/\(\d{4}\)/g, '').trim();
      }
    }

    if (!originalTitle) {
      const origMatch =
        /<p[^>]*class="[^"]*original-title[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(html);
      if (origMatch?.[1]) originalTitle = stripTags(origMatch[1]);
    }

    const imdbMatch =
      /<div[^>]*class="[^"]*imdb-score[^"]*"[^>]*>[\s\S]*?<strong>(\d+(?:\.\d+)?)<\/strong>/i.exec(
        html
      );
    if (imdbMatch?.[1]) imdbRating = imdbMatch[1];

    if (!posterUrl) {
      const ogImg =
        /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html) ||
        /<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i.exec(html);
      if (ogImg?.[1]) posterUrl = normalizeUrl(ogImg[1], this.baseUrl);
    }

    if (!backdropUrl) {
      const w1280Match = /(https:\/\/image\.tmdb\.org\/t\/p\/w1280\/[^"'\s<>]+)/i.exec(
        html
      );
      backdropUrl = w1280Match?.[1] || posterUrl;
    }

    if (!description) {
      const metaDesc =
        /<meta[^>]+name="description"[^>]+content="([^"]+)"/i.exec(html) ||
        /<meta[^>]+content="([^"]+)"[^>]+name="description"/i.exec(html);
      if (metaDesc?.[1]) description = decodeHtmlEntities(metaDesc[1]);
    }

    const sources: VideoSourceOption[] = [];
    const seenEmbedUrls = new Set<string>();
    const buttonRegex = /<button\b([^>]*data-player-url="[^"]+"[^>]*)>/gi;
    let btnMatch: RegExpExecArray | null;

    while ((btnMatch = buttonRegex.exec(html)) !== null) {
      const attrs = btnMatch[1];
      const urlAttr = /data-player-url="([^"]+)"/i.exec(attrs);
      if (!urlAttr?.[1]) continue;

      const embedUrl = normalizeUrl(urlAttr[1], this.baseUrl);
      if (!embedUrl) continue;

      if (isYouTubeUrl(embedUrl)) {
        if (!trailerUrl) trailerUrl = embedUrl;
        continue;
      }

      if (seenEmbedUrls.has(embedUrl)) continue;
      seenEmbedUrls.add(embedUrl);

      const titleAttr = /data-player-title="([^"]*)"/i.exec(attrs);
      const rawBtnTitle = titleAttr?.[1] ? decodeHtmlEntities(titleAttr[1]) : '';
      const lowerBtnTitle = rawBtnTitle.toLowerCase();

      let name = `Kaynak ${sources.length + 1}`;
      let language = 'dual';
      if (/—\s*tr\b|\btr\b|türkçe|dublaj/i.test(lowerBtnTitle)) {
        name = 'Türkçe Dublaj (OK.ru)';
        language = 'tr';
      } else if (/—\s*en\b|\ben\b|altyaz|orijinal/i.test(lowerBtnTitle)) {
        name = 'Altyazılı / Orijinal (OK.ru)';
        language = 'sub';
      }

      sources.push({
        id: `izlefilm-src-${sources.length + 1}`,
        name,
        embedUrl,
        language,
      });
    }

    if (sources.length === 0) {
      const iframeRegex = /<iframe[^>]+src="([^"]+)"/gi;
      let ifMatch: RegExpExecArray | null;
      while ((ifMatch = iframeRegex.exec(html)) !== null) {
        const embedUrl = normalizeUrl(ifMatch[1], this.baseUrl);
        if (!embedUrl || isYouTubeUrl(embedUrl) || seenEmbedUrls.has(embedUrl)) {
          continue;
        }
        seenEmbedUrls.add(embedUrl);
        sources.push({
          id: `izlefilm-src-${sources.length + 1}`,
          name: `Kaynak ${sources.length + 1}`,
          embedUrl,
          language: 'dual',
        });
      }
    }

    if (sources.length === 0) {
      logError('IzleFilm', 'empty_detail_sources', undefined, { detailUrl: fullUrl });
    }

    const badgesMatch =
      /<div[^>]*class="[^"]*watch-badges[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
    const badgesText = badgesMatch ? stripTags(badgesMatch[1]).toLowerCase() : '';
    const hasTr =
      badgesText.includes('türkçe') || sources.some((s) => s.language === 'tr');
    const hasSub =
      badgesText.includes('altyaz') || sources.some((s) => s.language === 'sub');
    let languageBadge: string | undefined;
    if (hasTr && hasSub) {
      languageBadge = 'Dublaj - Altyazı';
    } else if (hasTr) {
      languageBadge = 'Türkçe Dublaj';
    } else if (hasSub) {
      languageBadge = 'Türkçe Altyazı';
    }

    const slug = fullUrl.split('/film/').pop() || fullUrl;
    return {
      id: `${this.id}-${slug}`,
      title: title || 'Film',
      originalTitle,
      year,
      imdbRating,
      languageBadge,
      posterUrl,
      backdropUrl: backdropUrl || posterUrl,
      description,
      duration,
      genres,
      actors,
      director,
      trailerUrl,
      sources,
      type: 'movie',
      detailUrl: fullUrl,
    };
  }
}
