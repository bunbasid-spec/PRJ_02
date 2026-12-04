# EpiTakip — Epilepsi & İlaç Günlüğü (PWA)

Epilepsi hastaları ve yakınları için geliştirilmiş, kurulum veya sunucu gerektirmeyen, çevrimdışı çalışabilen **Progressive Web App (PWA)** uygulaması.

## Özellikler
- **Nöbet / Senkop Mesafe Takibi:** Son olaydan bu yana geçen süreyi ve olaylar arasındaki mesafeyi **Yıl, Ay, Gün** ve toplam gün olarak otomatik hesaplar. Türe göre filtreleme yapar.
- **Dönem Bazlı İlaç Rejimi:** Her gün ilaç girişi yapmadan, başlangıç/bitiş tarihli sabah-öğle-akşam-gece dozlarını ve günlük toplam mg miktarını takip eder. Doz değişimlerinde eski dönemi otomatik kapatır.
- **Otomatik İlaç Eşleştirmesi:** Her olay kaydında, o tarihte aktif olan ilaç dozunu otomatik gösterir.
- **Doktor Sunum Tablosu & PDF Raporu:** Seçilen dönem için yazdırılabilir / PDF kaydedilebilir nöroloji takip raporu üretir.
- **Analiz & Tahlil:** Aylık olay sıklığı + ilaç değişim işaretçileri, saat dağılımı, tetikleyici analizi ve kan seviyesi / EEG / MR kayıtları.
- **Acil Durum Kartı (ICE):** Hasta bilgileri, aktif ilaçlar ve acil telefonlara tek tıkla erişim.
- **Yedekleme & Google Tablolar:** Tek tıkla tam yedek (JSON) alma/geri yükleme ve Google Tablolar / Excel uyumlu CSV dışa aktarma.

## GitHub Pages ile Yayınlama
1. Bu klasördeki tüm dosyaları yeni bir GitHub deposuna yükleyin (`git push`).
2. Depoda **Settings → Pages → Build and deployment** bölümünden **Source: Deploy from a branch** ve **Branch: `main` / `(root)`** seçip kaydedin.
3. Birkaç dakika içinde verilen `https://<kullanici>.github.io/<depo>/` adresinden hem bilgisayarda hem telefonda **PWA olarak cihazınıza kurabilirsiniz** ("Ana Ekrana Ekle" / "Uygulamayı Kur").
