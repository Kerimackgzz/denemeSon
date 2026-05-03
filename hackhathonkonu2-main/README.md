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

Finansal analiz promptu kısa, yapılandırılmış ve jüri demosunda okunabilir çıktı üretmeye odaklanır:

- Rol: profesyonel Türk finansal analist.
- Girdi: şirket adı, sektör, özet mali veriler, borç, özkaynak, karlılık ve nakit akışı.
- Çıktı: güçlü yönler, zayıf yönler, riskler, likidite, borç/özkaynak dengesi ve öneriler.

OCR/document parse promptu belge içinden firma bilgilerini JSON alanlarına çıkarmaya odaklanır:

- Şirket unvanı, vergi no, sicil no, kuruluş tarihi, faaliyet alanı.
- Yetkili kişi, telefon, e-posta, adres.
- Ciro, sözleşme bedeli, sözleşme başlangıç/bitiş ve sözleşme türü.

AI çağrıları `model`, `prompt`, `responseTimeMs`, çıktı uzunluğu ve başarı/hata bilgisiyle loglanır. Ollama çalışmıyorsa demo akışı bozulmasın diye finansal analiz ve OCR için okunabilir fallback çıktı döner.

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
