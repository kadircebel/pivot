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

const SINE5_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://sine5.tv/',
};

const SINE5_CATEGORIES: CategoryOption[] = [
  { id: 'aksiyon', name: 'Aksiyon Filmleri', path: 'category/aksiyon-filmleri-izle' },
  { id: 'aile', name: 'Aile Filmleri', path: 'category/aile-filmleri-izle' },
  { id: 'animasyon', name: 'Animasyon Filmleri', path: 'category/animasyon-filmleri-izle' },
  { id: 'belgesel', name: 'Belgesel Filmleri', path: 'category/belgesel-filmleri' },
  { id: 'bilim-kurgu', name: 'Bilim Kurgu Filmleri', path: 'category/bilim-kurgu-filmleri-izle' },
  { id: 'biyografi', name: 'Biyografi Filmleri', path: 'category/biyografi-filmleri-izle' },
  { id: 'dram', name: 'Dram Filmleri', path: 'category/dram-filmleri-izle' },
  { id: 'fantastik', name: 'Fantastik Filmler', path: 'category/fantastik-filmleri-izle' },
  { id: 'gerilim', name: 'Gerilim Filmleri', path: 'category/gerilim-filmleri-izle' },
  { id: 'gizem', name: 'Gizem Filmleri', path: 'category/gizem-filmleri-izle' },
  { id: 'guney-kore', name: 'Güney Kore', path: 'category/guney-kore-dizileri-izle' },
  { id: 'hint', name: 'Hint Filmleri', path: 'category/hint-filmleri-izle' },
  { id: 'komedi', name: 'Komedi Filmleri', path: 'category/komedi-filmleri-izle' },
  { id: 'korku', name: 'Korku Filmleri', path: 'category/korku-filmleri-izle' },
  { id: 'macera', name: 'Macera Filmleri', path: 'category/macera-filmleri-izle' },
  { id: 'muzikal', name: 'Müzikal Filmler', path: 'category/muzikal-filmler-izle' },
  { id: 'netflix', name: 'Netflix Filmleri', path: 'category/netflix-filmleri-izle' },
  { id: 'romantik', name: 'Romantik Filmler', path: 'category/romantik-filmler-izle' },
  { id: 'savas', name: 'Savaş Filmleri', path: 'category/savas-filmleri-izle' },
  { id: 'spor', name: 'Spor Filmleri', path: 'category/spor-filmleri-izle' },
  { id: 'suc', name: 'Suç Filmleri', path: 'category/suc-filmleri-izle' },
  { id: 'tarih', name: 'Tarih Filmleri', path: 'category/tarih-filmleri-izle' },
  { id: 'western', name: 'Western Filmler', path: 'category/western-filmleri-izle' },
  { id: 'yerli', name: 'Yerli Filmler', path: 'category/yerli-film-izle' },
  { id: 'editor-secimi', name: 'Editör Seçimi', path: 'category/editor-secimi-filmleri-izle' },
  { id: 'diziler', name: 'Diziler', path: 'category/diziler' },
];

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * React Native (Hermes) ve Node uyumlu saf JS Base64 çözücü.
 */
function decodeBase64(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean) return '';

  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i]);
    const c2 = B64_CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 3]);
    if (c1 < 0 || c2 < 0) break;

    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 3) << 6) | c4);
      }
    }
  }

  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += String.fromCharCode(bytes[i]);
  }
  return result;
}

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

function normalizeUrl(url: string, baseUrl: string = 'https://sine5.tv'): string {
  if (!url) return '';
  const clean = url.trim().replace(/\\\//g, '/');
  if (clean.startsWith('//')) return `https:${clean}`;
  if (clean.startsWith('/')) return `${baseUrl}${clean}`;
  return clean;
}

function reverseString(s: string): string {
  let out = '';
  for (let i = s.length - 1; i >= 0; i--) {
    out += s[i];
  }
  return out;
}

function parseLanguageBadge(badgeHtml: string): string | undefined {
  const lower = badgeHtml.toLowerCase();
  const hasTr = lower.includes('icon_flag_tr') || lower.includes('dublaj');
  const hasSub = lower.includes('icon_subtitle') || lower.includes('altyaz');
  const hasTrailer = lower.includes('icon_youtube');

  if (hasTr && hasSub) return 'Dublaj - Altyazı';
  if (hasTr) return 'Türkçe Dublaj';
  if (hasSub) return 'Türkçe Altyazı';
  if (hasTrailer) return 'Fragman';
  return undefined;
}

/**
 * sine5.tv için çoklu kaynak arayüzü (IMovieSourceProvider) implementasyonu.
 */
export class Sine5Provider implements IMovieSourceProvider {
  readonly id = 'sine5';
  readonly name = 'Sine5';
  readonly baseUrl = 'https://sine5.tv';
  readonly version = '1.0.0';
  readonly subtitle = 'Film & Dizi • Güncel';
  readonly languageLabel = 'TR';
  readonly supportsSeries = true;

  private async fetchHtml(
    url: string,
    customHeaders?: Record<string, string>
  ): Promise<string> {
    const doFetch = () =>
      fetch(url, {
        method: 'GET',
        headers: {
          ...SINE5_HEADERS,
          ...(customHeaders || {}),
        },
      });

    let response = await doFetch();
    if (response.status === 503 || response.status === 429) {
      await new Promise<void>((resolve) => setTimeout(() => resolve(), 800));
      response = await doFetch();
    }
    if (!response.ok) {
      logError('Sine5', 'http_error', undefined, { status: response.status, url });
      throw new Error(`HTTP error! status: ${response.status} url: ${url}`);
    }
    return await response.text();
  }

  private parseMovieBoxes(
    html: string,
    forceType?: 'movie' | 'series'
  ): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const chunks = html.split(/<div[^>]*class="[^"]*movie_box[^"]*"[^>]*>/i);

    for (let i = 1; i < chunks.length; i++) {
      // Yalnızca ilgili kart bloğu kadar dilim al
      const rawChunk = chunks[i];
      const nextNavIdx = rawChunk.search(/<\/main>|<nav[^>]*class="[^"]*page_list/i);
      const block = nextNavIdx > 0 ? rawChunk.slice(0, nextNavIdx) : rawChunk.slice(0, 2600);

      const hrefMatch =
        /<a[^>]*class="[^"]*image[^"]*"[^>]*href="([^"]+)"/i.exec(block) ||
        /<a[^>]*href="(https?:\/\/sine5\.tv\/[^"]+)"/i.exec(block);
      if (!hrefMatch) continue;

      const detailUrl = normalizeUrl(hrefMatch[1], this.baseUrl);
      if (!detailUrl || detailUrl.includes('/category/') || seen.has(detailUrl)) {
        continue;
      }
      seen.add(detailUrl);

      let posterUrl = '';
      const dataSrcMatch = /<img[^>]+data-src="([^"]+)"/i.exec(block);
      const srcMatch = /<img[^>]+src="([^"]+)"/i.exec(block);
      const pickedImg =
        dataSrcMatch?.[1] && !dataSrcMatch[1].startsWith('data:')
          ? dataSrcMatch[1]
          : srcMatch?.[1] && !srcMatch[1].startsWith('data:')
            ? srcMatch[1]
            : '';
      posterUrl = pickedImg ? normalizeUrl(pickedImg, this.baseUrl) : '';

      const titleMatch =
        /<h2>([\s\S]*?)<\/h2>/i.exec(block) ||
        /<img[^>]+alt="([^"]+)"/i.exec(block) ||
        /<a[^>]+title="([^"]+)"/i.exec(block);
      let title = titleMatch ? stripTags(titleMatch[1]) : '';
      title = title.replace(/\s+izle$/i, '').trim();
      if (!title) continue;

      const orjMatch = /<span[^>]*class="[^"]*orj[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const originalTitle = orjMatch ? stripTags(orjMatch[1]) : undefined;

      // SVGikon yolu içindeki sayıları eşlememek için önce innerHTML etiketlerini temizle
      const imdbMatch = /<span[^>]*class="[^"]*box coz[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const imdbClean = imdbMatch ? stripTags(imdbMatch[1]).replace(',', '.') : '';
      const imdbScoreMatch = /(\d+(?:\.\d+)?)/.exec(imdbClean);
      const imdbRating = imdbScoreMatch ? imdbScoreMatch[1] : undefined;

      const yearMatch = /<span[^>]*class="[^"]*year[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const year = yearMatch ? stripTags(yearMatch[1]) : undefined;

      const badgeMatch = /<span[^>]*class="[^"]*box type[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const languageBadge = badgeMatch ? parseLanguageBadge(badgeMatch[1]) : undefined;

      items.push({
        id: `${this.id}-${detailUrl}`,
        title,
        originalTitle: originalTitle && originalTitle !== title ? originalTitle : undefined,
        posterUrl,
        backdropUrl: posterUrl,
        year,
        imdbRating,
        languageBadge,
        type: forceType || 'movie',
        detailUrl,
      });
    }

    return items;
  }

  private extractTotalPages(html: string): number {
    const attrMatch = /data-total-pages="(\d+)"/i.exec(html);
    if (attrMatch) {
      return Number(attrMatch[1]);
    }

    const lastRelMatch =
      /<a[^>]*class="[^"]*last[^"]*"[^>]*rel=['"](\d+)['"]/i.exec(html) ||
      /<a[^>]*rel=['"](\d+)['"][^>]*class="[^"]*last[^"]*"/i.exec(html);
    if (lastRelMatch) {
      return Number(lastRelMatch[1]);
    }

    let maxPage = 1;
    const pageRegex = /\/page\/(\d+)\//gi;
    let m: RegExpExecArray | null;
    while ((m = pageRegex.exec(html)) !== null) {
      const n = Number(m[1]);
      if (n > maxPage) maxPage = n;
    }
    return maxPage;
  }

  getCategories(): CategoryOption[] {
    return SINE5_CATEGORIES;
  }

  async getHome(): Promise<HomeData> {
    const [homeRes, popularRes, netflixRes] = await Promise.allSettled([
      this.fetchHtml(`${this.baseUrl}/`),
      this.fetchHtml(`${this.baseUrl}/populer-filmler/`),
      this.fetchHtml(`${this.baseUrl}/category/netflix-filmleri-izle/`),
    ]);

    const sections: HomeSection[] = [];
    let featured: MediaItem[] = [];

    if (homeRes.status === 'fulfilled') {
      const homeHtml = homeRes.value;
      const ctrlIdx = homeHtml.indexOf('own-carousel__control');
      const carouselHtml = ctrlIdx > 0 ? homeHtml.slice(0, ctrlIdx) : '';
      const gridHtml = ctrlIdx > 0 ? homeHtml.slice(ctrlIdx) : homeHtml;

      const carouselItems = carouselHtml ? this.parseMovieBoxes(carouselHtml, 'movie') : [];
      const carouselUrls = new Set(carouselItems.map((it) => it.detailUrl));
      const latestItems = this.parseMovieBoxes(gridHtml, 'movie').filter(
        (it) => !carouselUrls.has(it.detailUrl)
      );

      if (carouselItems.length > 0) {
        featured = carouselItems.slice(0, 5);
        sections.push({
          id: 'sine5-featured',
          title: 'Öne Çıkan Filmler',
          items: carouselItems,
        });
      }

      if (latestItems.length > 0) {
        if (featured.length === 0) {
          featured = latestItems.slice(0, 5);
        }
        sections.push({
          id: 'sine5-latest',
          title: 'Son Eklenen Filmler',
          items: latestItems,
        });
      }
    }

    if (popularRes.status === 'fulfilled') {
      const popItems = this.parseMovieBoxes(popularRes.value, 'movie');
      if (popItems.length > 0) {
        if (featured.length === 0) featured = popItems.slice(0, 5);
        sections.push({
          id: 'sine5-popular',
          title: 'Popüler Filmler',
          items: popItems,
        });
      }
    }

    if (netflixRes.status === 'fulfilled') {
      const netflixItems = this.parseMovieBoxes(netflixRes.value, 'movie');
      if (netflixItems.length > 0) {
        sections.push({
          id: 'sine5-netflix',
          title: 'Netflix Filmleri',
          items: netflixItems,
        });
      }
    }

    return {
      featured,
      sections,
    };
  }

  async getMovies(page: number = 1, categoryPath?: string): Promise<PaginatedResult> {
    let url: string;
    let forceType: 'movie' | 'series' = 'movie';

    if (categoryPath) {
      const cleanPath = categoryPath.replace(/^\/+|\/+$/g, '');
      if (cleanPath.includes('diziler') || cleanPath.includes('dizi')) {
        forceType = 'series';
      }
      url =
        page <= 1
          ? `${this.baseUrl}/${cleanPath}/`
          : `${this.baseUrl}/${cleanPath}/page/${page}/`;
    } else {
      url = page <= 1 ? `${this.baseUrl}/` : `${this.baseUrl}/page/${page}/`;
    }

    const html = await this.fetchHtml(url);
    const items = this.parseMovieBoxes(html, forceType);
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
        ? `${this.baseUrl}/category/diziler/`
        : `${this.baseUrl}/category/diziler/page/${page}/`;

    const html = await this.fetchHtml(url);
    const items = this.parseMovieBoxes(html, 'series');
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
      ? `${this.baseUrl}/arama/?s=${encodeURIComponent(cleanQuery)}`
      : `${this.baseUrl}/populer-filmler/`;

    const html = await this.fetchHtml(url);
    const items = this.parseMovieBoxes(html);

    return {
      items,
      currentPage: 1,
      hasNextPage: false,
    };
  }

  private decodePlayerParts(html: string): Record<string, string> {
    const decodedIframes: Record<string, string> = {};
    const rvaliMatch = /rvali\s*\(\s*['"]([^'"]+)['"]\s*\)/i.exec(html);
    const prefix = rvaliMatch ? reverseString(rvaliMatch[1]) : 'PGlmcmFtZSB';

    const pdataRegex = /pdata\[['"]prt_([^'"]+)['"]\]\s*=\s*['"]([^'"]+)['"]/gi;
    let m: RegExpExecArray | null;
    while ((m = pdataRegex.exec(html)) !== null) {
      const partId = m[1];
      const rawVal = m[2];
      const fullB64 = rawVal.startsWith('PGltZyB3aWR0aD0iMTAwJSIgaGVpZ2')
        ? rawVal
        : `${prefix}${rawVal}`;
      const decodedHtml = decodeBase64(fullB64);
      const srcMatch = /src=['"]([^'"]+)['"]/i.exec(decodedHtml);
      if (srcMatch?.[1]) {
        decodedIframes[partId] = normalizeUrl(srcMatch[1], this.baseUrl);
      }
    }

    if (Object.keys(decodedIframes).length === 0) {
      const ilkMatch = /var\s+ilkpartkod\s*=\s*['"]([^'"]+)['"]/i.exec(html);
      if (ilkMatch?.[1]) {
        const decodedHtml = decodeBase64(ilkMatch[1]);
        const srcMatch = /src=['"]([^'"]+)['"]/i.exec(decodedHtml);
        if (srcMatch?.[1]) {
          decodedIframes.default = normalizeUrl(srcMatch[1], this.baseUrl);
        }
      }
    }

    return decodedIframes;
  }

  async getDetails(detailUrl: string): Promise<MediaDetail> {
    const [fetchUrl, requestedPartId] = detailUrl.split('#s5part=');
    const html = await this.fetchHtml(fetchUrl);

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

    // 1. JSON-LD Schema.org metadata
    const ldRegex = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        if (parsed && (parsed['@type'] === 'Movie' || parsed['@type'] === 'TVSeries')) {
          if (parsed.name) title = decodeHtmlEntities(String(parsed.name));
          if (parsed.description) description = decodeHtmlEntities(String(parsed.description));
          if (parsed.image) posterUrl = normalizeUrl(String(parsed.image), this.baseUrl);
          if (parsed.datePublished && /^\d{4}/.test(String(parsed.datePublished))) {
            year = String(parsed.datePublished).slice(0, 4);
          }
          if (parsed.duration) {
            const dMatch = /PT(\d+)M/i.exec(String(parsed.duration));
            if (dMatch) duration = `${dMatch[1]} dk`;
          }
          if (parsed.aggregateRating?.ratingValue) {
            imdbRating = String(parsed.aggregateRating.ratingValue);
          }
          if (parsed.director?.name) {
            director = decodeHtmlEntities(String(parsed.director.name));
          }
          if (Array.isArray(parsed.genre)) {
            parsed.genre.forEach((g: any) => {
              if (g) genres.push(decodeHtmlEntities(String(g)));
            });
          }
          if (Array.isArray(parsed.actor)) {
            parsed.actor.forEach((a: any) => {
              if (a?.name) {
                actors.push({
                  name: decodeHtmlEntities(String(a.name)),
                });
              }
            });
          }
          break;
        }
      } catch {
        // JSON-LD bozuksa DOM fallback'e geç
      }
    }

    // 2. DOM Fallbacks
    if (!title) {
      const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
      title = h1Match ? stripTags(h1Match[1]).replace(/\s+izle$/i, '').trim() : 'Film';
    }
    if (!description) {
      const metaDesc = /<meta[^>]+name="description"[^>]+content="([^"]+)"/i.exec(html);
      if (metaDesc) description = decodeHtmlEntities(metaDesc[1]);
    }
    const coverMatch = /var\s+cover_imgpar\s*=\s*["']([^"']+)["']/i.exec(html);
    if (coverMatch?.[1]) {
      backdropUrl = normalizeUrl(coverMatch[1], this.baseUrl);
    } else {
      backdropUrl = posterUrl;
    }

    // 3. Kaynak & Bölüm çözümleme (pdata + pgrup/psec)
    const partEmbeds = this.decodePlayerParts(html);

    interface ParsedTab {
      rel: string;
      firstPartId: string;
      label: string;
      subParts: Array<{ id: string; label: string }>;
    }

    const tabs: ParsedTab[] = [];
    const pgrupRegex =
      /<li[^>]*data-fid="([^"]+)"[^>]*rel="(\d+)"[^>]*class="[^"]*pgrup[^"]*"[^>]*>([\s\S]*?)<\/li>|<li[^>]*rel="(\d+)"[^>]*data-fid="([^"]+)"[^>]*class="[^"]*pgrup[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
    let tabM: RegExpExecArray | null;
    while ((tabM = pgrupRegex.exec(html)) !== null) {
      const firstPartId = tabM[1] || tabM[5] || '';
      const rel = tabM[2] || tabM[4] || '0';
      const label = stripTags(tabM[3] || tabM[6] || '') || `Kaynak ${tabs.length + 1}`;
      tabs.push({ rel, firstPartId, label, subParts: [] });
    }

    const tabContentRegex =
      /<ul[^>]*class="[^"]*tab_content[^"]*"[^>]*id="tab(\d+)"[^>]*>([\s\S]*?)<\/ul>/gi;
    let tcM: RegExpExecArray | null;
    while ((tcM = tabContentRegex.exec(html)) !== null) {
      const rel = tcM[1];
      const tabObj = tabs.find((t) => t.rel === rel);
      const psecRegex = /<li[^>]*class="[^"]*psec[^"]*"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/li>/gi;
      let pM: RegExpExecArray | null;
      while ((pM = psecRegex.exec(tcM[2])) !== null) {
        const subId = pM[1];
        const subLabel = stripTags(pM[2]) || subId;
        if (tabObj) {
          tabObj.subParts.push({ id: subId, label: subLabel });
        }
      }
    }

    const inferLang = (label: string): string => {
      const l = label.toLowerCase();
      if (l.includes('dual')) return 'dual';
      if (l.includes('dublaj')) return 'tr';
      if (l.includes('altyaz')) return 'sub';
      return 'tr';
    };

    const isEpisodeList = tabs.some(
      (t) =>
        /sezon/i.test(t.label) ||
        t.subParts.some((sp) => /bölüm|bolum/i.test(sp.label))
    );

    // Tek bir bölüm istenmişse doğrudan kaynak döndür
    if (requestedPartId) {
      const embedUrl = partEmbeds[requestedPartId] || Object.values(partEmbeds)[0];
      const sources: VideoSourceOption[] = embedUrl
        ? [
            {
              id: `sine5-${requestedPartId}`,
              name: 'Sine5 Player (HD)',
              embedUrl,
              language: 'tr',
            },
          ]
        : [];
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
        type: 'series',
        detailUrl,
      };
    }

    // Dizi sayfası ise sezon & bölüm listesi oluştur
    if (isEpisodeList) {
      const seasons: SeasonItem[] = [];
      tabs.forEach((tab, tabIdx) => {
        const sNumMatch = /(\d+)/.exec(tab.label);
        const seasonNumber = sNumMatch ? Number(sNumMatch[1]) : tabIdx + 1;
        const partEntries =
          tab.subParts.length > 0
            ? tab.subParts
            : [{ id: tab.firstPartId, label: '1. Bölüm' }];

        const episodes: EpisodeItem[] = [];
        partEntries.forEach((ep, epIdx) => {
          if (!ep.id) return;
          const eNumMatch = /(\d+)/.exec(ep.label);
          const episodeNumber = eNumMatch ? Number(eNumMatch[1]) : epIdx + 1;
          episodes.push({
            id: `${fetchUrl}#s5part=${ep.id}`,
            seasonNumber,
            episodeNumber,
            title: `${seasonNumber}. Sezon ${ep.label}`,
            detailUrl: `${fetchUrl}#s5part=${ep.id}`,
            hasSubtitles: true,
          });
        });

        if (episodes.length > 0) {
          seasons.push({
            seasonNumber,
            title: `${seasonNumber}. Sezon`,
            episodes,
          });
        }
      });

      return {
        id: `${this.id}-${fetchUrl}`,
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
        detailUrl: fetchUrl,
      };
    }

    // Film sayfası ise oynatma kaynaklarını oluştur
    const sources: VideoSourceOption[] = [];
    const seenEmbeds = new Set<string>();

    const nonTrailerTabs = tabs.filter((t) => !/fragman/i.test(t.label));
    const activeTabs = nonTrailerTabs.length > 0 ? nonTrailerTabs : tabs;

    for (const tab of activeTabs) {
      const candidates =
        tab.subParts.length > 0
          ? tab.subParts
          : [{ id: tab.firstPartId, label: tab.label }];

      for (const cand of candidates) {
        const embedUrl = partEmbeds[cand.id];
        if (!embedUrl || seenEmbeds.has(embedUrl)) continue;
        seenEmbeds.add(embedUrl);
        const label =
          cand.label && cand.label !== tab.label
            ? `${tab.label} • ${cand.label}`
            : tab.label;
        sources.push({
          id: `sine5-${cand.id}`,
          name: label || 'Sine5 Player (HD)',
          embedUrl,
          language: inferLang(label),
        });
      }
    }

    if (sources.length === 0) {
      Object.entries(partEmbeds).forEach(([partId, embedUrl], idx) => {
        if (!embedUrl || seenEmbeds.has(embedUrl)) return;
        seenEmbeds.add(embedUrl);
        sources.push({
          id: `sine5-${partId}`,
          name: `Sine5 Kaynak ${idx + 1}`,
          embedUrl,
          language: 'tr',
        });
      });
    }

    if (sources.length === 0) {
      logError('Sine5', 'empty_detail_sources', undefined, { detailUrl: fetchUrl });
    }

    return {
      id: `${this.id}-${fetchUrl}`,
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
      type: 'movie',
      detailUrl: fetchUrl,
    };
  }

  async resolveVideoUrl(
    source: VideoSourceOption,
    _detailUrl?: string
  ): Promise<string> {
    if (source.embedUrl && source.embedUrl.includes('#s5part=')) {
      const detail = await this.getDetails(source.embedUrl);
      if (detail.sources.length > 0 && detail.sources[0].embedUrl) {
        return detail.sources[0].embedUrl;
      }
    }
    return source.embedUrl;
  }
}
