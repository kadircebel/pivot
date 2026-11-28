import { IMovieSourceProvider } from '../core/interfaces/IMovieSourceProvider';
import { FilmizleBabamProvider } from './filmizlebabam/FilmizleBabamProvider';
import { FilmmoduCafeProvider } from './filmmoducafe/FilmmoduCafeProvider';
import { FilmmoduProvider } from './filmmodu/FilmmoduProvider';
import { HdFilmCehennemiProvider } from './hdfilmcehennemi/HdFilmCehennemiProvider';
import { IzleFilmProvider } from './izlefilm/IzleFilmProvider';
import { OneTwoThreeMoviesProvider } from './onetwothree/OneTwoThreeMoviesProvider';
import { Sine5Provider } from './sine5/Sine5Provider';

class ProviderRegistryService {
  private providers: Map<string, IMovieSourceProvider> = new Map();
  private activeProviderId: string = 'filmmoducafe';

  constructor() {
    // Kayıtlı çoklu kaynak sağlayıcıları ekle
    this.register(new FilmmoduCafeProvider());
    this.register(new FilmmoduProvider());
    this.register(new FilmizleBabamProvider());
    this.register(new Sine5Provider());
    this.register(new IzleFilmProvider());
    this.register(new HdFilmCehennemiProvider());
    this.register(new OneTwoThreeMoviesProvider());
  }

  register(provider: IMovieSourceProvider): void {
    this.providers.set(provider.id, provider);
  }

  getAll(): IMovieSourceProvider[] {
    return Array.from(this.providers.values());
  }

  getActiveProvider(): IMovieSourceProvider {
    const provider = this.providers.get(this.activeProviderId);
    if (!provider) {
      // Güvenli geri dönüş
      const first = this.providers.values().next().value;
      if (first) return first;
      return new HdFilmCehennemiProvider();
    }
    return provider;
  }

  setActiveProvider(providerId: string): boolean {
    if (this.providers.has(providerId)) {
      this.activeProviderId = providerId;
      return true;
    }
    return false;
  }
}

export const ProviderRegistry = new ProviderRegistryService();
