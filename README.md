# Ortak Kasa & Harcama Takip

Ortak havuz, kişi bazlı borç-alacak hesaplama, fiş fotoğrafı yükleme, yönetici-katılımcı özel mesajlaşma ve **Google Sheets / Drive / Docs** entegrasyonuna sahip, mobil uyumlu (PWA) modern Türkçe kasa ve harcama takip uygulaması.

## Canlı Uygulama (PWA)

- **Canlı Adres:** [https://fearfestiwal.github.io/ortak-kasa-takip/](https://fearfestiwal.github.io/ortak-kasa-takip/)

### Telefona Uygulama Olarak Kurulum (PWA)

#### iPhone (Safari)
1. **Safari** tarayıcısında [`https://fearfestiwal.github.io/ortak-kasa-takip/`](https://fearfestiwal.github.io/ortak-kasa-takip/) adresini açın.
2. Alt araç çubuğundaki **Paylaş** simgesine (yukarı ok içeren kare) dokunun.
3. Menüden **Ana Ekrana Ekle (Add to Home Screen)** seçeneğine dokunun.
4. Sağ üstten **Ekle** diyerek kurulumu tamamlayın — uygulama ana ekranınızda tam ekran simgesiyle açılır.

#### Android (Chrome)
1. **Google Chrome** tarayıcısında [`https://fearfestiwal.github.io/ortak-kasa-takip/`](https://fearfestiwal.github.io/ortak-kasa-takip/) adresini açın.
2. Sağ üstteki **⋮ (Üç Nokta)** menüsüne dokunun (veya ekranda beliren yükleme çubuğunu kullanın).
3. **Uygulamayı yükle (Install app)** veya **Ana ekrana ekle (Add to Home screen)** seçeneğine dokunun.
4. **Yükle** diyerek onaylayın — uygulama telefonunuzun uygulama çekmecesine ve ana ekranına eklenir.

## Özellikler

- **İki Rol Sistemi:**
  - **Ana Takipçi (Yönetici):** Tüm gelir/gider ve ortak havuz işlemleri, kişi bazlı borç/alacak listesi, bildirim zili (yeni fiş ve mesajlar), aylık raporlar, Google Docs/CSV/PDF dışa aktarım ve ayarlar.
  - **Katılımcı Paneli:** Kendi bakiye ve borç durumu, fiş fotoğraflı harcama/ödeme ekleme, ortak havuzu canlı izleme, Ana Takipçi ile birebir özel mesajlaşma ve tek tıkla WhatsApp/Gmail bildirimi.
- **3 Çalışma Modu (Otomatik Geçiş):**
  1. **Google Sheets + Drive + Docs Modu:** Tüm veriler Google E-Tablo'da, fişler Google Drive'da (`OrtakKasa_Fisler`), aylık raporlar Google Docs'ta (`OrtakKasa_Raporlar`) saklanır.
  2. **Yerel Ağ (Wi-Fi) Sunucu Modu:** `sunucu.py` ile veriler `veriler.json` dosyasında, fiş fotoğrafları `uploads/` klasöründe güvenle tutulur; aynı Wi-Fi'deki telefonlardan erişilebilir.
  3. **Çevrimdışı (Offline PWA) Modu:** İnternet veya sunucu yokken tarayıcı `localStorage` üzerinden çalışmaya devam eder.

## Hızlı Başlangıç

1. Klasördeki **`Baslat.bat`** dosyasına çift tıklayın (veya terminalde `python sunucu.py` çalıştırın).
2. Tarayıcı otomatik olarak `http://localhost:8090` adresini açacaktır.
3. Terminalde gösterilen `http://192.168.x.x:8090` adresini aynı Wi-Fi'deki telefonlardan açabilir, "Ana Ekrana Ekle" ile uygulama (PWA) gibi kurabilirsiniz.

### Varsayılan Giriş Bilgileri

- **Ana Takipçi (Yönetici) Şifresi:** `1978` (Ayarlar'dan değiştirilebilir)
- **Örnek Katılımcı PIN Kodları:**
  - Ahmet Yılmaz: `1111`
  - Ayşe Demir: `2222`
  - Mehmet Kaya: `3333`

## Google Sheets, Drive & Docs Kurulumu

Uygulamayı farklı konumlardan internet üzerinden eşzamanlı kullanmak ve tek tıkla **Google Docs Aylık Rapor** oluşturmak için:

1. Google Drive'ınızda yeni bir **Google E-Tablo (Google Sheets)** oluşturun.
2. Üst menüden **Uzantılar (Extensions) -> Apps Script** seçeneğine tıklayın.
3. Bu klasördeki **`google-apps-script.gs`** dosyasının tüm içeriğini kopyalayıp Apps Script editörüne yapıştırın ve kaydedin (`Ctrl + S`).
4. Sağ üstten **Dağıt (Deploy) -> Yeni dağıtım (New deployment)** tıklayın.
5. Tür olarak **Web uygulaması (Web app)** seçin:
   - **Yürütücü (Execute as):** Ben (Me)
   - **Erişimi olanlar (Who has access):** Herkes (Anyone)
6. **Dağıt** butonuna basın, Google izin ekranında **Gelişmiş -> (Proje adına) git** diyerek Sheets, Drive ve Docs izinlerini onaylayın.
7. Size verilen `https://script.google.com/macros/s/.../exec` bağlantısını kopyalayın.
8. Yönetici panelinde **Ayarlar -> Google Docs/Sheets/Drive Bağlantısı** alanına yapıştırıp kaydedin ve **Şimdi Eşitle** butonuna basın.

### Oluşturulan Google Kaynakları

- **Google Sheets Sekmeleri:** `Islemler`, `Kisiler`, `Mesajlar`, `Ayarlar` (ilk eşitlemede otomatik oluşturulur).
- **Google Drive Fiş Klasörü:** `OrtakKasa_Fisler`
- **Google Drive Rapor Klasörü:** `OrtakKasa_Raporlar` (Aylık Rapor sekmesinden "Google Docs'ta Aylık Rapor Oluştur" butonuna basıldığında formatlı doküman buraya kaydedilir).

## Dosya Yapısı

- `sunucu.py` — Python 3 standart kütüphaneli yerel sunucu (Port 8090)
- `veriler.json` — Yerel veri deposu (atomik kayıt + bozuk dosya yedeği)
- `shared.js` — Ortak veri, hesaplama, eşitleme, görsel sıkıştırma ve dışa aktarım çekirdeği (`window.KasaApp`)
- `google-apps-script.gs` — Google Sheets, Drive ve Docs Apps Script arka ucu
- `index.html`, `index.js` — Giriş portalı
- `yonetici.html`, `yonetici.js` — Ana Takipçi (Yönetici) paneli
- `katilimci.html`, `katilimci.js` — Katılımcı paneli
- `styles.css` — Ortak tasarım sistemi
- `manifest.json`, `sw.js`, `logo.svg`, `favicon.svg` — PWA dosyaları
- `Baslat.bat` — Windows tek tık başlatıcı
