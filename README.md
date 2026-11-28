# 🛋️ PIVOT (Android TV & TV Box)

> *"PIVOT! PIVOT! PIIIVVOOOTTT!!" — Ross Geller*  
> Koltuğunuzdan kalkmadan, uzaktan kumandanızla film ve diziler arasında akıcı ve keyifli geçiş yapabileceğiniz modern Android TV medya uygulaması.

---

<p align="center">
  <img src="docs/pivot-home.png" alt="PIVOT TV Arayüzü" width="100%" />
</p>

---

## 📥 İndir & Hazır Sürümler (Pre-built APKs)

Uygulamayı herhangi bir derleme yapmadan doğrudan Android TV veya TV Box cihazınızda denemek için hazır derlenmiş bağımsız (standalone) APK dosyasını kullanabilirsiniz:

- ⬇️ **[MovieTvApp-v3-release.apk (v3.0 Güncel Sürüm)](build/MovieTvApp-v3-release.apk)**  
  *(Güncel Sürüm — Netflix / Prime Video tarzı yenilenmiş video oynatıcı ve kumandadan odaklanabilir ilerleme çubuğu (scrubber), monokrom sol navigasyon rayı, tek/çok sezonlu dizi detay sayfası ve çerçevesiz soft-focus bölüm listesi, 7 çoklu içerik kaynağı, 2 GB RAM dostu oturum önbelleği, akıcı native odak animasyonları, otomatik satır merkezleme ve modern Geri tuşu + çıkış onay penceresi.)*

---

## 🚀 Özellikler

- **%100 Uzaktan Kumanda (D-Pad) Navigasyonu:** Dokunmatik ekran gerektirmez; standart Android TV ve Bluetooth kumandalarla (Yukarı, Aşağı, Sol, Sağ, OK, Geri) odak kaybolması ve tuzak olmadan akıcı gezinme, anasayfada Geri tuşuyla sol menüye geçiş ve çıkış onay penceresi.
- **Netflix / Prime Video Tarzı Modern TV Arayüzü:**
  - Saf koyu sinematik tema (`#0D0E12` / `#121212`) ve profil seçimi olmadan doğrudan içerik açılışı.
  - Monokrom ikonlu sol navigasyon rayı, sabit satır başlı anasayfa satırları ve 5 kolonlu simetrik film/dizi/arama ızgaraları (otomatik satır merkezleme ile kesilmesiz görünüm).
  - Akıllı dizi detay ekranı: tek sezonlu dizilerde doğrudan çerçevesiz soft-focus bölüm listesi, çok sezonlu dizilerde sol dikey sezon rayı.
  - Android TV yerel sistem klavyesi (Gboard) ve kumanda mikrofonuyla sesli arama desteği.
- **Native ExoPlayer Video Oynatıcı:**
  - **Sinematik Kontrol Çubuğu & Odaklanabilir İlerleme Çubuğu:** Kenardan kenara yumuşak karartma, Netflix Kırmızısı (`#E50914`) ray üzerinde kumandayla hızlanan ve basılı tutma destekli serbest ileri/geri sarma, anlık zaman balonu.
  - **16:9 Tam Ekran Modu:** `SurfaceView` donanım katmanını piksel bazında dinamik boyutlandırarak sinemaskop siyah barları tamamen yok eden `cover` / `zoom` / `stretch` / `contain` modları.
  - **Yerel Altyazı Motoru (Native Subtitle Engine):** WebVTT ayrıştırıcı, saydam arka plan, 24px yüksek kontrastlı gölgelendirme ve otomatik Türkçe altyazı önceliği.
  - **Sağ Yan Çekmece Menüsü:** Video oynatılırken ses kanalı, altyazı, görüntü oranı ve video kaynağı değiştirme menüsü (`#111218`).
- **2GB RAM ve Mali-G31 Optimizasyonu:**
  - Düşük donanımlı TV kutuları (Next Start 4K, Xiaomi Mi Box vb.) için `backBufferDurationMs: 0`, sabitlenmiş `useMemo` kaynak referansları, tam ekran oynatmada sıfır gereksiz re-render ve bellek uyarılarına duyarlı oturum önbelleği.
- **Çoklu Kaynak Mimarisi (Multi-Source Provider Pattern):**
  - `IMovieSourceProvider` ve `ProviderRegistry` altyapısı ile 7 farklı film/dizi kaynağı arasında anında geçiş (`Filmmodu Cafe`, `Filmmodu`, `FilmizleBabam`, `Sine5`, `İzlefilm`, `HDFilmCehennemi`, `123Movies (EN)`).

---

## 🛠️ Teknolojiler

- **Framework:** [React Native TVOS](https://github.com/react-native-tvos/react-native-tvos) (v0.83)
- **Dil:** TypeScript
- **Video Çözücü:** `react-native-video` (ExoPlayer / Android Media3)
- **Ayrıştırma (Parser):** `cheerio`
- **Hedef Cihazlar:** Android TV 7.0+ (API 24 - API 36), Next Start 4K, Xiaomi Mi Box / Stick, Google TV, AOSP TV Box'lar.

---

## 📦 Kurulum ve Çalıştırma

### Gereksinimler
- Node.js (v18+)
- Android SDK (API 34 veya 36)
- Java 17

### 1. Bağımlılıkları Yükleyin
```bash
npm install
```

### 2. JS Paketini Derleyin
```bash
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res
```

### 3. Debug APK Derleyin
```bash
cd android
./gradlew assembleDebug
```

Derlenen APK: `android/app/build/outputs/apk/debug/app-debug.apk` yolunda oluşturulacaktır.

### 4. TV Kutusuna veya Emülatöre Yükleyin
```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 📄 Lisans (License)

Bu proje **GNU General Public License v3.0 (GPL-3.0)** altında lisanslanmıştır.

- Bu yazılımın kaynak kodları herkese açıktır.
- Kodlar ticari amaçla satılamaz, ücretli dağıtılamaz veya kapalı devre bir ürün haline getirilemez.
- Kod üzerinde yapılan herhangi bir değişiklik ve geliştirme yine GPL-3.0 lisansı ile açık kaynak olarak paylaşılmak zorundadır.

---

## ⚖️ Yasal Uyarı (Disclaimer)

Bu uygulama yalnızca **eğitim ve hobi** amaçlı geliştirilmiş bir medya oynatıcı istemcisidir. Uygulama kendi sunucularında hiçbir video veya telifli medya dosyası barındırmaz; yalnızca internette herkese açık olarak sağlanan kaynakları ayrıştırır. Tüm telif hakları ilgili hak sahiplerine aittir.
