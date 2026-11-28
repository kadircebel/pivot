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

- ⬇️ **[MovieTvApp-v4-release.apk (v4.0 Güncel Sürüm)](build/MovieTvApp-v4-release.apk)**  
  *(Güncel Sürüm — **Birlikte İzle (Watch Party)** ile farklı şehirlerden aynı filmi/diziyi canlı senkronize izleme, Firebase Realtime Database + Anonymous Auth tabanlı 6 haneli oda kodları, **Bekleme Odası** kurucu onay kapısı (`Kabul Et / Reddet`), 2 kişilik özel oda ve 5 kişilik grup odası, her iki tarafın oynat/duraklat/ileri-geri sarma yapabildiği **Ortak Kontrol**; Netflix / Prime Video tarzı odaklanabilir ilerleme çubuklu video oynatıcı, çekmece/detay odak izolasyonu, tek/çok sezonlu dizi detay sayfası ve 2 GB RAM optimizasyonu.)*

---

## 👥 Birlikte İzle (Watch Party) Ekran Görüntüleri

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/watch-party-hub.png" alt="Birlikte İzle Katılım Ekranı" width="100%" /><br/>
      <sub><b>1. Birlikte İzle Katılım Ekranı</b> (Görünen Ad & 6 Haneli Oda Kodu)</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/watch-party-movie-detail.png" alt="Detay Sayfasında Birlikte İzle" width="100%" /><br/>
      <sub><b>2. Film / Dizi Detayından Tek Tuşla Oda Kurulumu</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/watch-party-room-drawer.png" alt="Oynatıcı İçi Oda Yönetimi" width="100%" /><br/>
      <sub><b>3. Oynatıcı İçi Oda Kodu, Katılımcılar & Oda Kilidi Çekmecesi</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/watch-party-approval.png" alt="Bekleme Odası Katılma İsteği" width="100%" /><br/>
      <sub><b>4. Bekleme Odası Koruması</b> (Kurucu Kabul Et / Reddet Onayı)</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/watch-party-synced-hud.png" alt="Canlı Ortak Kontrol Senkronu" width="75%" /><br/>
  <sub><b>5. Canlı Ortak Kontrol Senkronu</b> (`VMR-BEC • 2 Kişi` ve uzaktan duraklatma HUD bildirimi)</sub>
</p>

---

## 🚀 Özellikler

- **👥 Birlikte İzle (Watch Party — v4.0):**
  - Farklı şehirlerden veya farklı TV Box cihazlarından aynı film ve diziyi milisaniye seviyesinde senkronize izleme.
  - **Bekleme Odası & 4 Katmanlı Güvenlik:** 6 haneli oda kodunu giren misafirler kurucu ekrandan `Kabul Et` diyene kadar akış URL'sine erişemez; kurucu isterse odayı kilitleyebilir veya katılımcıları çıkarabilir.
  - **Özel Oda & Grup Modu:** Varsayılan **2 kişilik özel oda** (ilk katılımdan sonra otomatik kilitlenir) veya **5 kişiye kadar grup odası**.
  - **Ortak Kontrol:** Oda kurucusu ve onaylı katılımcılar videoyu duraklatabilir, oynatabilir veya ileri-geri sarabilir; yapılan işlem tüm cihazlara anlık HUD bildirimiyle (`Merve duraklattı`) yansıtılır.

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
  - `IMovieSourceProvider` ve `ProviderRegistry` altyapısı ile 7 farklı film/dizi kaynağı arasında anında geçiş.

---

## 🛠️ Teknolojiler

- **Framework:** [React Native TVOS](https://github.com/react-native-tvos/react-native-tvos) (v0.83)
- **Dil:** TypeScript
- **Video Çözücü:** `react-native-video` (ExoPlayer / Android Media3)
- **Canlı Senkronizasyon & Güvenlik:** Firebase Realtime Database (`europe-west1`) & Anonymous Authentication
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
