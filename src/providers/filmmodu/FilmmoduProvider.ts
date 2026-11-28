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
import { MediaItem } from '../../types/media';

const FILMMODU_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://filmmodu.cc/',
};

const FILMMODU_CATEGORIES: CategoryOption[] = [
  { id: 'aksiyon', name: 'Aksiyon Filmleri', path: 'filmizle/aksiyon-filmleri-izle' },
  { id: 'aile', name: 'Aile Filmleri', path: 'filmizle/aile-filmleri-izle' },
  { id: 'animasyon', name: 'Animasyon Filmleri', path: 'filmizle/animasyon-filmleri-izle' },
  { id: 'belgesel', name: 'Belgesel Filmleri', path: 'filmizle/belgesel-filmleri-izle' },
  { id: 'bilim-kurgu', name: 'Bilim Kurgu Filmleri', path: 'filmizle/bilim-kurgu-filmleri-izle' },
  { id: 'cizgi', name: 'Çizgi Filmler', path: 'filmizle/cizgi-filmler-izle' },
  { id: 'dram', name: 'Dram Filmleri', path: 'filmizle/dram-filmleri-izle' },
  { id: 'fantastik', name: 'Fantastik Filmler', path: 'filmizle/fantastik-filmler-izle' },
  { id: 'gerilim', name: 'Gerilim Filmleri', path: 'filmizle/gerilim-filmleri-hd-izle' },
  { id: 'gizem', name: 'Gizem Filmleri', path: 'filmizle/gizem-filmleri-izle' },
  { id: 'hint', name: 'Hint Filmleri', path: 'filmizle/hint-filmleri-izle' },
  { id: 'komedi', name: 'Komedi Filmleri', path: 'filmizle/komedi-filmlerini-izle' },
  { id: 'korku', name: 'Korku Filmleri', path: 'filmizle/korku-filmleri-izle' },
  { id: 'macera', name: 'Macera Filmleri', path: 'filmizle/macera-filmleri-izle' },
  { id: 'muzikal', name: 'Müzikal Filmler', path: 'filmizle/muzikal-filmler-izle' },
  { id: 'polisiye', name: 'Polisiye Filmleri', path: 'filmizle/polisiye-filmleri-izle' },
  { id: 'psikolojik', name: 'Psikolojik Filmler', path: 'filmizle/psikolojik-filmler-izle' },
  { id: 'romantik', name: 'Romantik Filmler', path: 'filmizle/romantik-filmler-hd-izle' },
  { id: 'savas', name: 'Savaş Filmleri', path: 'filmizle/savas-filmleri-izle' },
  { id: 'suc', name: 'Suç Filmleri', path: 'filmizle/suc-filmleri-izle' },
  { id: 'tarih', name: 'Tarih Filmleri', path: 'filmizle/tarih-filmleri-izle' },
  { id: 'western', name: 'Western Filmler', path: 'filmizle/western-filmler-hd-izle-2' },
  { id: 'yerli', name: 'Yerli Filmler', path: 'filmizle/yerli-film-izle' },
  { id: 'turkce-dublaj', name: 'Türkçe Dublaj', path: 'filmizle/turkce-dublaj-filmler-izle' },
  { id: 'turkce-altyazili', name: 'Türkçe Altyazılı', path: 'filmizle/turkce-altyazili-filmler-izle' },
  { id: '4k-filmler', name: '4K Filmler', path: '4k-filmler-izle' },
  { id: '1080p-filmler', name: '1080p Filmler', path: '1080p-filmler-hd-izle' },
];

// Fix komedi path to match filmmodu.cc live link (/filmizle/komedi-filmleri-hd-izle)
FILMMODU_CATEGORIES.forEach((cat) => {
  if (cat.id === 'komedi') {
    cat.path = 'filmizle/komedi-filmleri-hd-izle';
  }
});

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

function normalizeFilmmoduUrl(url: string, baseUrl: string = 'https://filmmodu.cc'): string {
  if (!url) return '';
  const clean = url.trim().replace(/\\\//g, '/');
  if (clean.startsWith('//')) return `https:${clean}`;
  if (clean.startsWith('/')) return `${baseUrl}${clean}`;
  return clean;
}

function toBackdropUrl(posterUrl: string): string {
  if (!posterUrl) return '';
  if (posterUrl.includes('/dizi/poster/')) {
    return posterUrl.replace('/dizi/poster/', '/dizi/bg/');
  }
  return posterUrl.replace('/poster/', '/bg/');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

/**
 * filmmodu.cc için çoklu kaynak arayüzü (IMovieSourceProvider) implementasyonu.
 */
export class FilmmoduProvider implements IMovieSourceProvider {
  readonly id = 'filmmodu';
  readonly name = 'Filmmodu';
  readonly baseUrl = 'https://filmmodu.cc';
  readonly version = '1.0.0';
  readonly subtitle = 'Film & Dizi • Yüksek Hız';
  readonly languageLabel = 'TR';
  readonly supportsSeries = true;

  private csrfToken: string = '';

  private updateCsrfFromHtml(html: string): void {
    const match = /<meta[^>]+name="csrf-token"[^>]+content="([^"]+)"/i.exec(html);
    if (match && match[1]) {
      this.csrfToken = match[1].trim();
    }
  }

  private async fetchHtml(
    url: string,
    customHeaders?: Record<string, string>
  ): Promise<string> {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...FILMMODU_HEADERS,
        ...(customHeaders || {}),
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} url: ${url}`);
    }
    const text = await response.text();
    this.updateCsrfFromHtml(text);
    return text;
  }

  private async ensureCsrf(url?: string): Promise<string> {
    if (this.csrfToken) return this.csrfToken;
    await this.fetchHtml(url || `${this.baseUrl}/`);
    return this.csrfToken;
  }

  private async postFormJson<T = any>(
    url: string,
    params: Record<string, string>,
    referer: string
  ): Promise<T> {
    await this.ensureCsrf(referer);
    const body = Object.keys(params)
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
      .join('&');

    const doPost = async () =>
      fetch(url, {
        method: 'POST',
        headers: {
          'User-Agent': FILMMODU_HEADERS['User-Agent'],
          Referer: referer,
          'X-CSRF-TOKEN': this.csrfToken,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

    let response = await doPost();
    if (response.status === 419) {
      this.csrfToken = '';
      await this.ensureCsrf(referer);
      response = await doPost();
    }

    if (!response.ok) {
      throw new Error(`POST HTTP error! status: ${response.status} url: ${url}`);
    }
    return (await response.json()) as T;
  }

  private parseMovieBoxes(
    html: string,
    forceType?: 'movie' | 'series'
  ): MediaItem[] {
    const items: MediaItem[] = [];
    const seen = new Set<string>();
    const cardRegex = /<article[^>]*class="[^"]*movie_box[^"]*"[^>]*>([\s\S]*?)<\/article>/gi;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null) {
      const block = match[1];
      const hrefMatch =
        /<a[^>]*class="[^"]*image[^"]*"[^>]*href="([^"]+)"/i.exec(block) ||
        /<a[^>]*href="([^"]+)"/i.exec(block);
      if (!hrefMatch) continue;

      const detailUrl = normalizeFilmmoduUrl(hrefMatch[1], this.baseUrl);
      if (!detailUrl || seen.has(detailUrl)) continue;
      seen.add(detailUrl);

      const imgMatch =
        /<img[^>]+src="([^"]+)"/i.exec(block) ||
        /<img[^>]+data-src="([^"]+)"/i.exec(block);
      const posterUrl = imgMatch ? normalizeFilmmoduUrl(imgMatch[1], this.baseUrl) : '';
      const backdropUrl = toBackdropUrl(posterUrl);

      const titleMatch =
        /<h2>([\s\S]*?)<\/h2>/i.exec(block) ||
        /<span[^>]*class="[^"]*kart-ad[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block) ||
        /title="([^"]+)"/i.exec(block);
      let title = titleMatch ? stripTags(titleMatch[1]) : '';
      title = title.replace(/\s+izle$/i, '').trim();
      if (!title) continue;

      const orjMatch = /<span[^>]*class="[^"]*orj[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const originalTitle = orjMatch ? stripTags(orjMatch[1]) : undefined;

      const yearMatch = /<span[^>]*class="[^"]*year[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const year = yearMatch ? stripTags(yearMatch[1]) : undefined;

      const imdbMatch = /<span[^>]*class="[^"]*imdb[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const imdbText = imdbMatch ? stripTags(imdbMatch[1]) : '';
      const imdbScoreMatch = /(\d+(?:\.\d+)?)/.exec(imdbText);
      const imdbRating = imdbScoreMatch ? imdbScoreMatch[1] : undefined;

      const badgeMatch = /<span[^>]*class="[^"]*box type[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
      const languageBadge = badgeMatch ? stripTags(badgeMatch[1]) : undefined;

      const type: 'movie' | 'series' =
        forceType || (detailUrl.includes('/dizi/') ? 'series' : 'movie');

      items.push({
        id: `${this.id}-${detailUrl}`,
        title,
        originalTitle: originalTitle && originalTitle !== title ? originalTitle : undefined,
        posterUrl,
        backdropUrl,
        year,
        imdbRating,
        languageBadge: languageBadge || undefined,
        type,
        detailUrl,
      });
    }

    return items;
  }

  private extractTotalPages(html: string): number {
    const navMatch = /<nav[^>]*class="[^"]*page_list[^"]*"[^>]*>([\s\S]*?)<\/nav>/i.exec(html);
    if (!navMatch) return 1;
    let maxPage = 1;
    const numRegex = /<a[^>]*>(\d+)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = numRegex.exec(navMatch[1])) !== null) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxPage) {
        maxPage = n;
      }
    }
    return maxPage;
  }

  async getHome(): Promise<HomeData> {
    const [homeRes, dublajRes, hd4kRes] = await Promise.allSettled([
      this.fetchHtml(`${this.baseUrl}/`),
      this.fetchHtml(`${this.baseUrl}/filmizle/turkce-dublaj-filmler-izle`),
      this.fetchHtml(`${this.baseUrl}/4k-filmler-izle`),
    ]);

    const mainItems =
      homeRes.status === 'fulfilled' ? this.parseMovieBoxes(homeRes.value, 'movie') : [];
    const dublajItems =
      dublajRes.status === 'fulfilled' ? this.parseMovieBoxes(dublajRes.value, 'movie') : [];
    const hd4kItems =
      hd4kRes.status === 'fulfilled' ? this.parseMovieBoxes(hd4kRes.value, 'movie') : [];

    if (mainItems.length === 0 && dublajItems.length === 0 && hd4kItems.length === 0) {
      throw new Error('Filmmodu anasayfa verileri alınamadı.');
    }

    const featured = mainItems.slice(0, 5);
    const sections: HomeSection[] = [];

    if (mainItems.length > 0) {
      sections.push({
        id: 'yeni-eklenenler',
        title: 'Yeni Eklenen Filmler',
        items: mainItems,
      });
    }
    if (dublajItems.length > 0) {
      sections.push({
        id: 'turkce-dublaj',
        title: 'Türkçe Dublaj Filmler',
        items: dublajItems,
      });
    }
    if (hd4kItems.length > 0) {
      sections.push({
        id: '4k-filmler',
        title: '4K & Ultra HD Filmler',
        items: hd4kItems,
      });
    }

    return {
      featured,
      sections,
    };
  }

  async getMovies(page: number = 1, categorySlug?: string): Promise<PaginatedResult> {
    const cleanSlug = categorySlug
      ? categorySlug.replace(/^\/+|\/+$/g, '')
      : 'yeni-filmler';
    const url =
      page <= 1 ? `${this.baseUrl}/${cleanSlug}` : `${this.baseUrl}/${cleanSlug}/${page}`;

    const html = await this.fetchHtml(url, {
      Referer: page <= 1 ? `${this.baseUrl}/` : `${this.baseUrl}/${cleanSlug}`,
    });

    const items = this.parseMovieBoxes(html, 'movie');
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
        ? `${this.baseUrl}/yabanci-dizi-izle-hd`
        : `${this.baseUrl}/yabanci-dizi-izle-hd/${page}`;

    const html = await this.fetchHtml(url, {
      Referer:
        page <= 1 ? `${this.baseUrl}/` : `${this.baseUrl}/yabanci-dizi-izle-hd`,
    });

    const items = this.parseMovieBoxes(html, 'series');
    const totalPages = this.extractTotalPages(html);

    return {
      items,
      currentPage: page,
      totalPages: totalPages > 1 ? totalPages : undefined,
      hasNextPage: totalPages > 1 ? page < totalPages : items.length >= 20,
    };
  }

  getCategories(): CategoryOption[] {
    return FILMMODU_CATEGORIES;
  }

  async search(query: string): Promise<PaginatedResult> {
    const cleanQuery = query.trim();

    if (!cleanQuery) {
      const html = await this.fetchHtml(`${this.baseUrl}/`);
      const popIdx = html.indexOf('populer_aramalar');
      const slice = popIdx !== -1 ? html.slice(popIdx, popIdx + 12000) : html.slice(0, 12000);
      const items: MediaItem[] = [];
      const seen = new Set<string>();
      const linkRegex = /<a[^>]*class="[^"]*search_s[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let m: RegExpExecArray | null;

      while ((m = linkRegex.exec(slice)) !== null) {
        const detailUrl = normalizeFilmmoduUrl(m[1], this.baseUrl);
        if (!detailUrl || seen.has(detailUrl)) continue;
        seen.add(detailUrl);

        const block = m[2];
        const titleM = /<span[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
        const imgM = /<img[^>]+src="([^"]+)"/i.exec(block);
        const yearM = /<span[^>]*class="[^"]*year[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
        const imdbM = /<span[^>]*class="[^"]*box imdb[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
        const imdbScoreM = /(\d+(?:\.\d+)?)/.exec(imdbM ? stripTags(imdbM[1]) : '');
        const posterUrl = imgM ? normalizeFilmmoduUrl(imgM[1], this.baseUrl) : '';

        items.push({
          id: `${this.id}-${detailUrl}`,
          title: titleM ? stripTags(titleM[1]) : 'Film',
          posterUrl,
          backdropUrl: toBackdropUrl(posterUrl),
          year: yearM ? stripTags(yearM[1]) : undefined,
          imdbRating: imdbScoreM ? imdbScoreM[1] : undefined,
          type: detailUrl.includes('/dizi/') ? 'series' : 'movie',
          detailUrl,
        });
      }

      return {
        items,
        currentPage: 1,
        hasNextPage: false,
      };
    }

    const data = await this.postFormJson<{
      films?: Array<{
        title?: string;
        year?: number | string;
        rating?: number | string;
        poster?: string;
        url?: string;
      }>;
      series?: Array<{
        title?: string;
        year?: number | string;
        rating?: number | string;
        poster?: string;
        url?: string;
      }>;
    }>(
      `${this.baseUrl}/arama/oneri`,
      { q: cleanQuery },
      `${this.baseUrl}/`
    );

    const items: MediaItem[] = [];
    const seen = new Set<string>();

    const pushEntry = (
      entry: {
        title?: string;
        year?: number | string;
        rating?: number | string;
        poster?: string;
        url?: string;
      },
      type: 'movie' | 'series'
    ) => {
      if (!entry.url || !entry.title) return;
      const detailUrl = normalizeFilmmoduUrl(entry.url, this.baseUrl);
      if (seen.has(detailUrl)) return;
      seen.add(detailUrl);
      const posterUrl = entry.poster ? normalizeFilmmoduUrl(entry.poster, this.baseUrl) : '';
      items.push({
        id: `${this.id}-${detailUrl}`,
        title: decodeHtmlEntities(entry.title),
        posterUrl,
        backdropUrl: toBackdropUrl(posterUrl),
        year: entry.year ? String(entry.year) : undefined,
        imdbRating: entry.rating ? String(entry.rating) : undefined,
        type,
        detailUrl,
      });
    };

    (data.films || []).forEach((f) => pushEntry(f, 'movie'));
    (data.series || []).forEach((s) => pushEntry(s, 'series'));

    return {
      items,
      currentPage: 1,
      hasNextPage: false,
    };
  }

  private parseSeriesDetail(html: string, detailUrl: string): MediaDetail {
    const titleMatch = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    const title = titleMatch ? stripTags(titleMatch[1]) : 'Dizi';

    const descMatch = /<div[^>]*class="[^"]*fl-ozet[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
    const description = descMatch ? stripTags(descMatch[1]) : '';

    const posterMatch = /<div[^>]*class="[^"]*fl-afis[^"]*"[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"/i.exec(html);
    const posterUrl = posterMatch ? normalizeFilmmoduUrl(posterMatch[1], this.baseUrl) : '';
    const backdropUrl = toBackdropUrl(posterUrl);

    const imdbMatch = /class="[^"]*fl-imdb[^"]*"[\s\S]*?<span>([\d.]+)<\/span>/i.exec(html);
    const imdbRating = imdbMatch ? imdbMatch[1].trim() : undefined;

    const kunyeMatch = /<div[^>]*class="[^"]*fl-kunye[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
    const kunyeHtml = kunyeMatch ? kunyeMatch[1] : '';
    const yearMatch = /(\d{4})(?:\s*[–-]\s*\d{4})?/.exec(stripTags(kunyeHtml));
    const year = yearMatch ? yearMatch[1] : undefined;

    const genres: string[] = [];
    const genreRegex = /<a[^>]+href="[^"]*\/tur\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
    let gMatch: RegExpExecArray | null;
    while ((gMatch = genreRegex.exec(kunyeHtml)) !== null) {
      const g = stripTags(gMatch[1]);
      if (g && !genres.includes(g)) genres.push(g);
    }

    const seasons: SeasonItem[] = [];
    const listRegex = /<ol[^>]*class="[^"]*dz-liste[^"]*"[^>]*data-dz-liste="(\d+)"[^>]*>([\s\S]*?)<\/ol>/gi;
    let lMatch: RegExpExecArray | null;

    while ((lMatch = listRegex.exec(html)) !== null) {
      const seasonNumber = parseInt(lMatch[1], 10) || 1;
      const listHtml = lMatch[2];
      const episodes: EpisodeItem[] = [];
      const epRegex = /<a[^>]*class="[^"]*dz-bolum[^"]*"[^>]*href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>/gi;
      let eMatch: RegExpExecArray | null;

      while ((eMatch = epRegex.exec(listHtml)) !== null) {
        const epUrl = normalizeFilmmoduUrl(eMatch[1], this.baseUrl);
        const attrs = eMatch[2] || '';
        const epBody = eMatch[3] || '';

        const urlEpMatch = /\/bolum-(\d+)/i.exec(epUrl);
        const episodeNumber = urlEpMatch
          ? parseInt(urlEpMatch[1], 10)
          : episodes.length + 1;

        const adMatch = /<b[^>]*class="[^"]*dz-ad[^"]*"[^>]*>([\s\S]*?)<\/b>/i.exec(epBody);
        const attrTitleMatch = /title="([^"]+)"/i.exec(attrs);
        const epTitle =
          (adMatch ? stripTags(adMatch[1]) : '') ||
          (attrTitleMatch ? decodeHtmlEntities(attrTitleMatch[1]) : '') ||
          `${seasonNumber}. Sezon ${episodeNumber}. Bölüm`;

        const timeMatch = /<time[^>]*>([\s\S]*?)<\/time>/i.exec(epBody);
        const episodeDate = timeMatch ? stripTags(timeMatch[1]) : undefined;

        episodes.push({
          id: epUrl,
          seasonNumber,
          episodeNumber,
          title: epTitle,
          episodeDate,
          detailUrl: epUrl,
          isDubbed: epBody.includes('icon_flag_tr'),
          hasSubtitles: epBody.includes('icon_subtitle'),
        });
      }

      if (episodes.length > 0) {
        seasons.push({
          seasonNumber,
          title: `${seasonNumber}. Sezon`,
          episodes,
        });
      }
    }

    seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);

    return {
      id: `${this.id}-${detailUrl}`,
      title,
      year,
      imdbRating,
      posterUrl,
      backdropUrl,
      description,
      genres,
      actors: [],
      sources: [],
      seasons,
      type: 'series',
      detailUrl,
    };
  }

  private parseMovieOrEpisodeDetail(html: string, detailUrl: string): MediaDetail {
    let title = '';
    let description = '';
    let posterUrl = '';
    let backdropUrl = '';
    let duration: string | undefined;
    let imdbRating: string | undefined;
    let year: string | undefined;
    const genres: string[] = [];
    const actors: { name: string; url?: string }[] = [];

    // 1. JSON-LD Schema.org Movie
    const ldRegex = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        if (parsed && parsed['@type'] === 'Movie') {
          if (parsed.name) title = decodeHtmlEntities(String(parsed.name));
          if (parsed.description) description = decodeHtmlEntities(String(parsed.description));
          if (parsed.image) posterUrl = normalizeFilmmoduUrl(String(parsed.image), this.baseUrl);
          if (parsed.dateCreated && /^\d{4}/.test(String(parsed.dateCreated))) {
            year = String(parsed.dateCreated).slice(0, 4);
          }
          if (parsed.duration) {
            const dMatch = /PT(\d+)M/i.exec(String(parsed.duration));
            if (dMatch) duration = `${dMatch[1]} dk`;
          }
          if (parsed.aggregateRating?.ratingValue) {
            imdbRating = String(parsed.aggregateRating.ratingValue);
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
                  url: a.url ? normalizeFilmmoduUrl(String(a.url), this.baseUrl) : undefined,
                });
              }
            });
          }
          break;
        }
      } catch {
        // JSON-LD parse edilemezse DOM fallback'e geç
      }
    }

    // 2. DOM Fallbacks
    if (!title) {
      const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
      title = h1Match ? stripTags(h1Match[1]) : 'Video';
    }
    if (!description) {
      const metaDesc = /<meta[^>]+name="description"[^>]+content="([^"]+)"/i.exec(html);
      if (metaDesc) description = decodeHtmlEntities(metaDesc[1]);
    }
    const bgMatch = /class="[^"]*fm-kapak-resim[^"]*"[\s\S]*?srcset="([^"]+)"/i.exec(html);
    if (bgMatch) {
      backdropUrl = normalizeFilmmoduUrl(bgMatch[1].split(',')[0].trim().split(' ')[0], this.baseUrl);
    } else if (posterUrl) {
      backdropUrl = toBackdropUrl(posterUrl);
    }

    // 3. Player Sources from #f_player data-k
    const sources: VideoSourceOption[] = [];
    const dkMatch = /id="f_player"[^>]+data-k="([^"]+)"/i.exec(html);
    if (dkMatch && dkMatch[1]) {
      try {
        const rawList = JSON.parse(decodeHtmlEntities(dkMatch[1]));
        if (Array.isArray(rawList)) {
          let sourceCounter = 0;
          for (const entry of rawList) {
            if (entry && entry.i && entry.s) {
              sourceCounter += 1;
              sources.push({
                id: String(entry.i),
                name: sourceCounter === 1 ? 'Ana Oynatıcı (HD)' : `Kaynak ${sourceCounter}`,
                embedUrl: `filmmodu-px://${entry.i}/${entry.s}`,
                language: 'tr',
              });
            }
          }
        }
      } catch (err) {
        console.warn('Filmmodu data-k parse error:', err);
      }
    }

    return {
      id: `${this.id}-${detailUrl}`,
      title,
      year,
      duration,
      imdbRating,
      posterUrl,
      backdropUrl,
      description,
      genres,
      actors,
      sources,
      type: detailUrl.includes('/dizi/') ? 'series' : 'movie',
      detailUrl,
    };
  }

  async getDetails(detailUrl: string): Promise<MediaDetail> {
    const html = await this.fetchHtml(detailUrl);
    const isSeriesMain =
      detailUrl.includes('/dizi/') && !detailUrl.includes('/bolum-');
    if (isSeriesMain) {
      return this.parseSeriesDetail(html, detailUrl);
    }
    return this.parseMovieOrEpisodeDetail(html, detailUrl);
  }

  async resolveVideoUrl(
    source: VideoSourceOption,
    detailUrl: string
  ): Promise<string> {
    if (!source.embedUrl.startsWith('filmmodu-px://')) {
      return source.embedUrl;
    }

    const payload = source.embedUrl.slice('filmmodu-px://'.length);
    const slashIdx = payload.indexOf('/');
    if (slashIdx === -1) {
      throw new Error('Geçersiz Filmmodu video kaynağı.');
    }
    const i = payload.slice(0, slashIdx);
    const s = payload.slice(slashIdx + 1);

    const res = await this.postFormJson<{ u?: string }>(
      `${this.baseUrl}/px`,
      { i, s },
      detailUrl
    );
    if (res && res.u) {
      return normalizeFilmmoduUrl(res.u, this.baseUrl);
    }
    throw new Error('Filmmodu /px video bağlantısı alınamadı.');
  }
}
