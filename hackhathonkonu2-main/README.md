# BSMT Hackathon Fintech & Finansal Analiz Platformu

Pro Sicht iş birliğiyle hazırlanan AI destekli finansal analiz MVP'si. Platform iki ayrı panelden oluşur:

- Admin Paneli: firma CRUD, OCR/AI form doldurma, finansal rapor, finansal durum, yatırım, PPTX ön sunum, premium talepler, loglar ve mali yapı yönetimi.
- Kullanıcı Paneli: firma bilgileri, kendi finansal raporu, premium özellik talebi, bildirimler ve kısıtlı AI/Uzman Görüşü erişimi.

Demo verileri gerçek mali veri değildir. Tüm firma, finansal rapor, banka, proje, tahsilat ve abonelik kayıtları jüri demosu için oluşturulmuş sahte/örnek verilerdir.

## Kurulum

Backend:

```powershell
cd Fintech\backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Frontend:

```powershell
cd Fintech\frontend
python -m http.server 5500
```

Tarayıcıdan açın:

```text
http://127.0.0.1:5500/index.html
```

Frontend varsayılan olarak backend API adresini `http://localhost:8001` kabul eder. Gerekirse tarayıcı konsolunda şu değer değiştirilebilir:

```js
localStorage.setItem("apiBaseUrl", "http://127.0.0.1:8001")
```

## Demo Hesapları

| Rol | E-posta | Şifre | Not |
|---|---|---|---|
| Admin | `admin@prosicht.com` | `admin123` | Tüm admin sayfaları ve onay akışları |
| Kullanıcı | `user@firma.com` | `user123` | Onaylı firma kullanıcısı |
| Bekleyen kullanıcı | `pending@firma.com` | `user123` | Admin onayı bekleyen demo kullanıcı |

## Kullanılan Teknolojiler

- Frontend: HTML, Tailwind CDN, vanilla JavaScript, Chart.js, Lucide, Leaflet, PptxGenJS
- Backend: FastAPI, SQLAlchemy, SQLite, python-pptx
- AI/OCR demo: Ollama destekli LLM çağrısı; servis yoksa kontrollü demo raporu/fallback üretimi
- Kalıcılık: `Fintech/backend/fintech.db`
- Loglar: `logs` tablosu ve `Fintech/backend/logs/api.log`

## Mimari

- `Fintech/frontend/admin`: Admin panel sayfaları.
- `Fintech/frontend/user`: Kullanıcı panel sayfaları.
- `Fintech/frontend/js/api.js`: Gerçek API çağrısı, hata durumunda çalışır mock fallback.
- `Fintech/backend/main.py`: Auth, RBAC, firma CRUD, finansal veri, premium, bildirim, log, OCR, AI ve PPTX endpointleri.
- `Fintech/backend/database.py`: SQLAlchemy modelleri, indexli alanlar ve seed verisi.
- `Fintech/backend/services.py`: AI analiz, OCR parse ve PPTX üretim servisleri.

## AI Prompt Stratejisi

Platformdaki AI entegrasyonu üç ana akışa ayrılır: belge alan çıkarımı, finansal analiz ve analiz çıktısından sunum üretimi. Promptlar kısa, kontrollü ve jüri demosunda tekrar edilebilir çıktı verecek şekilde tasarlanmıştır.

### Finansal Analiz Promptu

Finansal analiz promptu, modeli profesyonel bir Türk finansal analist rolüne sokar ve firmaya ait sayısal verileri tek bir kontrollü payload içinde verir.

- Amaç: girilen veya OCR/AI ile doldurulan finansal verilerden okunabilir, karar destek odaklı markdown rapor üretmek.
- Girdi: şirket adı, sektör, faaliyet/tarihçe, mali özet, bankalar, bekleyen/yapılan tahsilatlar, nakit akışı, borç/alacak vadeleri ve projeler.
- Hesaplanan sinyaller: likidite oranı, borç/özkaynak dengesi, kâr marjı, riskli tahsilat toplamı ve net nakit akışı.
- Çıktı başlıkları: `Güçlü Yönler`, `Zayıf Yönler`, `Riskler`, `Likidite Durumu`, `Borç/Özkaynak Dengesi`, `Öneriler`.
- Kalite kuralı: rapor yalnızca genel yorum üretmez; sayısal veriler, tahsilat riski, borç dengesi ve nakit akışıyla ilişkilendirilmiş pratik öneriler üretir.

Ollama yanıtında modelin düşünme etiketi üretmesi gibi durumlara karşı `<think>...</think>` blokları temizlenir. Model zaman aşımına uğrarsa veya servis yanıt vermezse, aynı başlık yapısını koruyan hesaplanabilir fallback markdown üretilir. Böylece AI servisi kapalıyken bile finansal rapor ve PPTX akışı kırılmaz.

### OCR / Belge Parse Promptu

OCR/document parse promptu, yüklenen PDF veya görselden şirket bilgilerini alan bazlı JSON formatına çevirmeye odaklanır.

- Amaç: ticaret sicili, vergi levhası, sözleşme veya benzeri belgelerden firma formunu otomatik doldurmak.
- Çıktı kuralı: modelden yalnızca JSON dönmesi istenir; açıklama veya serbest metin beklenmez.
- Alanlar: şirket unvanı, vergi no, ticaret sicil no, sektör, yetkili kişi, telefon, e-posta, adres, kuruluş tarihi, tahmini ciro ve sözleşme türü.
- Kullanıcı kontrolü: AI ile doldurulan tüm alanlar formda işaretlenir ve manuel düzenlemeye açık kalır.

Bu akış hackathon MVP kapsamındadır. Dosya yükleme, LLM destekli parse ve güvenli fallback davranışı sağlar; üretim seviyesi yüksek doğruluk için ek OCR motoru veya belge işleme servisiyle genişletilebilir.

### PPTX Üretim Stratejisi

Ön Sunum akışında sistem önce şirketin son AI analiz raporunu arar. Son rapor yoksa aynı finansal payload ile yeni analiz üretir. Daha sonra `python-pptx` ile profesyonel ve marka uyumlu `.pptx` dosyası oluşturulur.

- Sunum girdileri: temel mali veriler, banka/kredi limitleri, finansal rasyolar, mali yapı özeti ve AI yorumları.
- Slayt yapısı: AI analizindeki markdown başlıkları slayt bölümlerine dönüştürülür.
- Dayanıklılık: AI yanıtı yoksa fallback analiz metniyle sunum üretimi devam eder.

### Model, Loglama ve Güvenilirlik

- Model seçimi `OLLAMA_MODEL` ortam değişkeniyle yapılır; varsayılan model backend servisinde tanımlıdır.
- AI çağrıları `model`, `prompt` özeti, `responseTimeMs`, başarı/hata durumu, çıktı uzunluğu ve ilgili şirket bilgisiyle loglanır.
- OCR, finansal analiz ve PPTX üretim adımları ayrı log tipleriyle izlenir.
- Demo güvenilirliği için AI/OCR servis hataları kullanıcıya teknik hata yansıtmaz; sistem kontrollü fallback çıktılarla akışı sürdürür.

## Zorunlu Akışlar

- RBAC: Admin endpointleri admin rolü ister; kullanıcı kendi şirket verisiyle sınırlıdır.
- Firma CRUD: Admin panelinde listeleme, ekleme, düzenleme, silme ve detay görüntüleme.
- OCR/AI form doldurma: PDF/görsel yükleme alanları formu otomatik doldurur, alanlar manuel düzenlenebilir.
- AI finansal analiz: Finansal Rapor sayfasından LLM destekli markdown rapor üretilir.
- PPTX: Ön Sunum sayfası indirilebilir `.pptx` oluşturur.
- Premium: Kullanıcı paket talep eder, admin onaylar/reddeder, kullanıcıya bildirim gider.
- Loglama: Auth, CRUD, premium, OCR, AI, sayfa erişimi ve hata kayıtları loglanır.

## Veritabanı ve Performans

- SQLite üzerinde indexler: kullanıcı rolü, şirket durumu, firma adı/vergi no, finansal rapor şirket id, log türü/tarih, premium durum ve bildirim okundu alanları.
- Firma listeleme backend tarafında pagination ile döner.
- Demo için hafif migration mantığı `main.py` içinde yeni kolon/indexleri mevcut SQLite dosyasına ekler.
- Hassas veri şifreleme üretim seviyesinde uygulanmamıştır; hackathon MVP kapsamında README'de açıkça belirtilmiştir.

## Değerlendirme Kriterlerine Karşılık

Bu proje jüri değerlendirme başlıklarına doğrudan cevap verecek şekilde hazırlanmıştır:

- Çalışırlık & İşlevsellik: Admin ve kullanıcı panelleri ayrıdır; RBAC, firma CRUD, kullanıcı kayıt/onay, premium talep/onay, finansal veri kaydı, AI analiz ve PPTX indirme akışları uçtan uca gösterilebilir.
- Tasarım Özgünlüğü & UX: Admin ve kullanıcı tarafında ayrı layout kullanılır; grafikler, tablolar, KPI kartları, tema seçimi, responsive düzen ve kilitli premium alanlar ile demo odaklı modern bir deneyim sunulur.
- Yapay Zeka Entegrasyonu: OCR/AI form doldurma, finansal analiz promptu, AI destekli uzman yorumu mantığı ve analizden PPTX üretimi aynı veri akışı üstünde çalışır. AI servis hatalarında fallback çıktılarla demo sürekliliği korunur.
- Loglama & Veritabanı: Auth, CRUD, premium, OCR, AI, PPTX, hata ve client event kayıtları loglanır. SQLite üzerinde indeksler, pagination ve mevcut veriyi silmeden çalışan hafif migration yaklaşımı bulunur.
- Sunum & Demo: README içindeki demo senaryosu, jüriye problem-çözüm bağını gösterecek sırayla hazırlanmıştır: firma yönetimi, belgeyle doldurma, finansal rapor, finansal durum, PPTX ve premium onay akışı.

## Ek Puan Özellikleri

- Grup / konsolide raporlama: Grup ekranı, holding altında firma seçimi, tekil/konsolide görünüm ve konsolide metrik kartlarıyla demo seviyesinde uygulanmıştır. Backend tarafında grup kaydı bulunur; konsolide rapor görünümü frontend üzerinde çalışır.
- Karanlık mod / responsive arayüz: Tema değiştirme, admin/user layout uyumu ve mobil kırılımlar mevcuttur.
- Bildirim sistemi: Kullanıcı premium talebi oluşturduğunda admin bildirimi üretilir; admin onay/red verdiğinde kullanıcıya bildirim düşer.
- CSV / Excel dışa aktarım: Tablo verileri CSV olarak dışa aktarılır; `XLSX` kütüphanesi sayfada mevcutsa Excel çıktısına da fallback destek verilir.
- AI prompt dokümantasyonu: Finansal analiz, OCR parse, PPTX üretimi, model/fallback ve loglama stratejisi bu README içinde ayrı başlıklarla dokümante edilmiştir.

## Demo Senaryosu

1. Admin ile giriş yapın.
2. Firmalar ekranında CRUD, harita ve export özelliklerini gösterin.
3. Firma detayında belge yükleyip OCR/AI otomatik doldurma akışını gösterin.
4. Finansal Rapor sayfasında AI analiz üretin.
5. Finansal Durum sayfasında 3 banka, tahsilatlar, nakit akışı ve projeleri gösterin.
6. Ön Sunum sayfasından `.pptx` indirin.
7. Kullanıcı hesabıyla giriş yapıp AI/Uzman Görüşü kilidini ve premium talep modalını gösterin.
8. Admin panelinde premium talebi onaylayıp kullanıcı bildirimini gösterin.

## Teslim Notları

- Canlı demo veya ekran kaydı teslim paketine ayrıca eklenmelidir.
- Jüri sunumu için uygulama içi PPTX üretimi mevcuttur; ayrıca 5-7 slaytlık kısa yarışma sunumu hazırlanmalıdır.
- Repo public veya jüri erişimine açık şekilde paylaşılmalıdır.
