# Hackathon Fintech & Finansal Analiz Platformu — Codebase Overview

## Summary
Bu repo, **admin** ve **kullanıcı** olmak üzere iki panelden oluşan, **FastAPI + SQLite** tabanlı bir fintech analiz MVP’si sağlar. Admin; firma CRUD, “premium” talep yönetimi, OCR/AI ile form doldurma, finansal rapor/durum verilerini görüntüleme ve PPTX ön sunum üretimi gibi akışları yönetir. Kullanıcı ise kendi firmasının finansal özetlerini görür, premium erişimi için talep oluşturur ve premium/AI/uzman görüşü benzeri çıktılara (onaydan sonra) erişir. AI/OCR tarafı **Ollama** üzerinden çalışır; Ollama başarısızsa **okunabilir fallback** rapor döner.

## Architecture

### Pattern & execution model
- Backend: **“Single entrypoint + route handlers”** yaklaşımı. Asıl uygulama `Fintech/backend/main.py` içinde tanımlı; ayrıca gerçek domain logic `database.py` (SQLAlchemy modelleri/seed) ve `services.py` (Ollama çağrıları + PPTX/OCR yardımcıları) içindedir.
- Frontend: **Static HTML + vanilla JavaScript**. Sayfalar (admin/user) ayrı ayrı HTML’lerdir; JS tarafı `fetch` ile backend endpoint’lerini çağırır. UI içinde “mock fallback” mantığı da vardır.

### Technology stack
- Backend: **Python 3**, **FastAPI**, **SQLAlchemy**, **SQLite**
- AI: **Ollama** (`ollama` python package)
- PPTX: `python-pptx`
- Frontend: Tailwind CDN + vanilla JS + Chart.js + Lucide + Leaflet (leaflet dosyaları repo içinde görünmekle birlikte burada okunan kısımlarda temel kullanım UI bileşenleri düzeyinde)

### Entry points / runtime loop
- Backend çalıştırma: README’de `Fintech/backend/main.py` için `uvicorn main:app --port 8001`.
- Uygulama:
  1. `Base.metadata.create_all(bind=engine)` ile tablolar oluşturulur.
  2. `seed_data()` ve `ensure_demo_data()` çalıştırılarak demo verisi eklenir.
  3. API requestleri FastAPI route handler’lara düşer.
- Auth:
  - `/api/auth/login` endpoint’i token üretir.
  - Token bilgisi hem in-memory `_sessions` sözlüğüne hem `UserSession` tablosuna yazılır.
  - Uygulama restart olduğunda `UserSession` tablosu okunup `_sessions` içine yeniden yüklenir.

## Directory Structure (odaklı)

```
hackhathonkonu2-main/
├── README.md
├── Fintech/
│   ├── backend/
│   │   ├── main.py                — FastAPI app + tüm route’lar (çekirdek)
│   │   ├── database.py           — SQLAlchemy modelleri + seed_data()
│   │   └── services.py           — Ollama AI/OCR + PPTX üretimi
│   │   ├── fintech.db           — SQLite dosyası (persist)
│   │   └── requirements.txt
│   ├── frontend/
│   │   ├── index.html / *.html   — Admin ve user statik sayfaları
│   │   ├── js/
│   │   │   ├── api.js           — fetch wrapper + mock fallback + /api/log client logging
│   │   │   ├── auth.js          — login/register/session + approval gate
│   │   │   ├── mock-data.js     — MockData state + demo veri
│   │   │   ├── notifications.js — bildirim dropdown + okundu güncelleme (server + local)
│   │   │   ├── ocr-upload.js    — OCR yükleme/AI form doldurma
│   │   │   ├── premium-modal.js — premium seçim modalı
│   │   │   ├── user-layout.js   — user panel layout + nav + script injection
│   │   │   └── ai-analysis.js   — markdown render + UI etiketleme
│   │   └── css/…               — Tailwind sınıflarına ek stil
│   └── (opsiyonel) …
└── (repo root)
    ├── fintech.db (başka bir SQLite kopyası)
    └── logs/ outputs/
```

> Not: `Fintech/backend/app/*` altında dosyalar **boş** görünüyor; mevcut çalışan uygulama ana olarak `Fintech/backend/main.py` / `database.py` / `services.py` üzerinde.

## Key Abstractions

### 1) FastAPI app & route layer
- **File**: `hackhathonkonu2-main/Fintech/backend/main.py`
- **Responsibility**: Tüm HTTP endpoint’leri, auth/authorization kontrolleri, loglama, demo şema/migrasyon düzeltmeleri.
- **Interface (önemli endpoint’ler)**:
  - `POST /api/auth/login` → token üretir, `_sessions` içine yazar
  - `POST /api/auth/register` → `pending_companies` kaydı oluşturur
  - `GET /api/admin/dashboard` → KPI + recent activities + premium/pending listeleri
  - Admin CRUD:
    - `GET/POST/PUT/DELETE /api/admin/companies...`
    - `GET/POST /api/admin/pending-companies.../{approve|reject}`
    - `GET/POST /api/admin/groups`
  - Finansal veriler:
    - `GET /api/admin/financial-report/{company_id}`
    - `GET /api/admin/financial-status/{company_id}`
    - (ek) `GET /api/admin/investments/{company_id}`
  - Premium:
    - `GET /api/admin/premium-requests`
    - `POST /api/admin/premium-requests/{id}/approve|reject`
    - `GET /api/premium/packages`
    - `POST /api/premium/request`
  - OCR/AI/PPTX:
    - `POST /api/ocr/parse`
    - `POST /api/ai/analyze/{company_id}`
    - `GET /api/pptx/{company_id}`
  - Kullanıcı paneli:
    - `GET /api/user/dashboard`
    - `GET /api/user/financial-status`
  - Log:
    - `POST /api/log` (client-side log gönderir)
    - `GET /api/admin/logs` (admin filtreleyerek okur)
- **Lifecycle**: App başlarken tablolar create edilir, seed çalışır, `ensure_demo_schema()` ile premium_requests kolonu/indexleri eklenir.
- **Used by**: Frontend JS `api.js` wrapper’ı.

### 2) Database models + seed/migration-lite
- **File**: `hackhathonkonu2-main/Fintech/backend/database.py`
- **Responsibility**:
  - SQLAlchemy model tanımları (User, Company, PendingCompany, FinancialReport, PremiumRequest, Notification, Log, UserSession…)
  - Demo seed verisi: `seed_data(db)`
- **Interface (model alanları)**:
  - `User`: `password` plaintext (MVP), `role`, `approval_status`, `unlocked_features` (JSON)
  - `Company`: `contract_*`, `status`, `score`, `estimated_turnover`, `actual_turnover`
  - `PremiumRequest`: premium talebinin paketi/target/istek zamanı
  - `Notification`: `read` flag + `role/user_id` hedefleme
  - `UserSession`: token → `user_data` JSON
- **Used by**: `main.py` route’ları; ayrıca app startup’ta `Base.metadata.create_all`.

### 3) Ollama AI/OCR + PPTX üretim servisi
- **File**: `hackhathonkonu2-main/Fintech/backend/services.py`
- **Responsibility**:
  - `get_ai_analysis(data)` → finansal veriden **Türkçe markdown** rapor üretir
  - `parse_ocr_with_ai(text)` → belge içeriğinden **JSON** alanlar çıkarır
  - `generate_pptx(company_name, analysis)` → `analysis` içindeki `##` başlıklarına göre slaytlar üretir
- **Key behaviors**:
  - `OLLAMA_MODEL` env ile seçilir (varsayılan `qwen3.6:35b-a3b`)
  - Hata durumunda “rapor formatı korunacak” şekilde **fallback markdown** döner.
- **Used by**: `main.py` endpoint’leri (`/api/ocr/parse`, `/api/ai/analyze`, `/api/pptx`)

### 4) Auth / authorization (token + role gate)
- **File**: `hackhathonkonu2-main/Fintech/backend/main.py`
- **Responsibility**:
  - `require_role(*roles)` → `current.get("role")` kontrolü
  - `require_approved_user` → `current.get("approvalStatus")` kontrolü
  - `_assert_company_access(company_id, current)` → admin bypass + kullanıcı companyId eşleşmesi
- **Non-obvious invariants**:
  - `approvalStatus` değerleri içinde encoding varyantları var: `("approved", "OnaylandÄ±", "Onaylandı")`
  - Auth token doğrulaması için yalnızca `_sessions[token]` varlığına bakılıyor (süre/expiry yok).

### 5) Client-side API wrapper + mock fallback
- **File**: `hackhathonkonu2-main/Fintech/frontend/js/api.js`
- **Responsibility**:
  - Token’ı `Authorization: Bearer <token>` olarak ekler
  - Network/API hatasında `USE_MOCK_API=false` olmasına rağmen, hata olursa otomatik mock fallback’e döner (`withFallback`)
  - `/api/log` endpoint’ine client log basar (başarısızlık sessiz yutulur)
- **Why it matters**:
  - Backend çalışmasa bile UI akışı “demo gibi” devam eder; bu jüri demosu için özellikle kritik.

### 6) Notifications aggregation (server DB + local mock)
- **File**: `hackhathonkonu2-main/Fintech/frontend/js/notifications.js`
- **Responsibility**:
  - `getItems()` içinde premium talepleri, localStorage’daki “userNotifications” ve `MockData.notifications` birleştirilir.
  - Dropdown’da okuma sayısı ve “tümü okundu” butonu UI’yi günceller; sunucuya `Api.markNotificationsRead()` ile PUT atılır.
- **Non-obvious behavior**:
  - Client tarafında “local bildirimler” server DB ile birebir sync değil; bu yüzden iki kaynak birlikte listeleniyor.

## Data Flow (primary paths)

1. **Login**
   1) Kullanıcı formu `frontend/js/auth.js` → `window.Api.login()` (fetch `/api/auth/login`)
   2) Backend token üretir, `_sessions[token]` + `UserSession` kaydı yapar.
   3) Frontend `localStorage`’a `authToken`, `authUser` yazar.

2. **Admin dashboard**
   1) `frontend/admin/dashboard.html` → `Api.dashboard()` → `/api/admin/dashboard`
   2) Backend KPI, recent activities (Log) ve pending/premium request tablolarını döner.
   3) UI `charts.js` ile trend grafikleri basar.

3. **Firma CRUD (admin)**
   1) Admin companies sayfası `Api.companies()` / `Api.createCompany()` vb. çağırır
   2) Backend `Company` tablolarına kayıt atar/günceller/siler
   3) Her işlem `add_log()` ile `logs` tablosuna aksiyon kaydı yazar
   4) UI tarafında işlem sonrası liste yenilenir (fetch veya mock fallback)

4. **OCR / AI ile form doldurma**
   1) `frontend/js/ocr-upload.js` dosyayı seçer → `/api/ocr/parse` (multipart)
   2) Backend dosyayı `file.file.read()` ile byte alır, **text decode denener** (PDF için gerçek OCR yok; bu demo/placeholder gibi davranır)
   3) `services.parse_ocr_with_ai(text)` Ollama’ya prompt gönderir ve JSON çıkarır
   4) Backend `fields` map’ini döndürür; UI form alanlarını anahtar adları ile doldurur

5. **AI finansal analiz**
   1) Kullanıcı (admin panelinde) bir company için `/api/ai/analyze/{company_id}` çağırır
   2) Backend `_assert_company_access` ile erişimi doğrular
   3) `_financial_payload(company)` ile özet veri hazırlanır; prompt oluşturulur
   4) `services.get_ai_analysis()` markdown döndürür; `FinancialReport` tablosuna kaydedilir
   5) Client markdown’u `frontend/js/ai-analysis.js` ile render eder

6. **PPTX üretimi**
   1) `GET /api/pptx/{company_id}` çağrılır
   2) Backend son analiz yoksa yeni analiz üretir
   3) `services.generate_pptx(company.name, analysis)` çağrılır
   4) `FileResponse` ile `.pptx` döner (path “outputs/…”)

7. **Premium talebi & onay akışı**
   1) Kullanıcı `premium-modal.js` → `Api.requestPremium()` → `/api/premium/request`
   2) Backend `PremiumRequest` kaydı + iki bildirim kaydı (admin’e ve kullanıcıya) ekler
   3) Admin `premium-requests.html` → approve/reject
   4) Approve: hedef kullanıcı `unlocked_features` alanına paket özellikleri eklenir, ayrıca DB’ye Notification eklenir.

## Non-Obvious Behaviors & Design Decisions

### 1) Auth token doğrulaması “stateless değil, in-memory stateful”
- Backend, `get_current_user()` içinde sadece `_sessions` sözlüğüne bakar.
- Restart sonrasında `UserSession` tablosu okunarak yeniden yükleniyor; fakat:
  - token expiry / refresh mekanizması yok
  - `_sessions` temizliği (logout/expired) bulunmuyor
- Bu tasarım hackathon demo hızlılığı için tercih edilmiş; prod seviyesinde riskli.

### 2) approval gate değerleri encoding’e hassas
- `require_approved_user` içinde `"OnaylandÄ±"` gibi garip bir string var.
- Bu, front-end/DB tarafında karakter seti sorunu yaşandığını gösterir; değerler doğru normalize edilmezse gate yanlış 403 verebilir.

### 3) “Gerçek OCR” yerine demo/placeholder yaklaşımına yakın davranış
- `/api/ocr/parse` endpoint’i:
  - uploaded dosyayı `read()` ile alır
  - sonra `decode("utf-8", errors="ignore")` dener
- PDF gibi gerçek binary dosyalarda decode genellikle anlamsız olabilir; bu durumda Ollama’dan “şekli JSON” üretmesi beklenir (fallback de var).
- UI bunun “auto fill” sağlayacağını varsayar; yani OCR doğruluğu özellikle demo odaklıdır.

### 4) AI/Ollama başarısızlığında fallback UI’ı kırmamak için tasarlanmış
- `services.get_ai_analysis()` exception yakaladığında bile **markdown başlıklarıyla** fallback döner.
- Bu sayede `ai-analysis.js` markdown render akışı devam eder, PPTX üretimindeki `##` parse da bozulmaz.

### 5) PPTX üretimi, AI çıktısının formatına bağımlı
- `generate_pptx()` yalnızca `analysis` içindeki `## ` ile başlayan başlıkları slayt başlığı yapar.
- Bu nedenle prompt/format fallback stratejisi ile birlikte “format sözleşmesi” kritik bir invariant.

### 6) Notifications çift kaynaklı
- Frontend tarafında `notifications.js` hem server’dan gelen/premium talepleri hem localStorage `userNotifications` hem de `MockData.notifications` birleştiriyor.
- Sonuç: UI’da “çift bildirim” hissi veya tutarsız okundu durumları görülebilir.

### 7) Mock fallback mekanizması “hata durumunda demo üretme” amaçlı
- `api.js` içinde `withFallback`:
  - Backend hata verirse mock’a geçer.
- Bu, jüri demosu sırasında bağlantı/servis sorunlarını minimize etmek için bilinçli bir UX tasarımı.

### 8) “Eski endpoint” (`/analyze`) var ama UI muhtemelen kullanmıyor
- `main.py` en altta `POST /analyze` “legacy” olarak kalmış.
- Üretim/aktif UI akışı büyük ihtimalle `/api/ai/analyze/{company_id}` üzerinden gidiyor.

## Module Reference (önemli dosyalar)

| File | Purpose |
|---|---|
| `hackhathonkonu2-main/Fintech/backend/main.py` | FastAPI entry + tüm route’lar + auth/log + demo schema/data |
| `hackhathonkonu2-main/Fintech/backend/database.py` | SQLAlchemy modelleri, SQLite engine/session, seed_data |
| `hackhathonkonu2-main/Fintech/backend/services.py` | Ollama AI/OCR, markdown fallback, PPTX generator |
| `hackhathonkonu2-main/Fintech/frontend/js/api.js` | fetch wrapper, Authorization, mock fallback ve client log gönderimi |
| `hackhathonkonu2-main/Fintech/frontend/js/auth.js` | session yönetimi, approval gate ve role redirect |
| `hackhathonkonu2-main/Fintech/frontend/js/ocr-upload.js` | dosya upload → `/api/ocr/parse` → form auto-fill |
| `hackhathonkonu2-main/Fintech/frontend/js/notifications.js` | dropdown bildirimleri, okundu işaretleme (server + local merge) |
| `hackhathonkonu2-main/Fintech/frontend/js/premium-modal.js` | premium paketi seçimi → premium talep post’u |
| `hackhathonkonu2-main/Fintech/frontend/js/ai-analysis.js` | markdown render ve UI vurgulama |

## Suggested Reading Order

1. `hackhathonkonu2-main/Fintech/backend/main.py`  
   - Sistem akışının (auth, şirket CRUD, premium, OCR/AI/PPTX) tamamını görürsün.
2. `hackhathonkonu2-main/Fintech/backend/database.py`  
   - Hangi alanların “source of truth” olduğu (unlocked_features, notification, report history) netleşir.
3. `hackhathonkonu2-main/Fintech/backend/services.py`  
   - AI/OCR/PPTX format sözleşmelerini (markdown başlıkları, JSON parse) öğren.
4. `hackhathonkonu2-main/Fintech/frontend/js/api.js`  
   - Frontend’in backend ile nasıl konuştuğu ve neden mock fallback’e düştüğü anlaşılır.
5. `hackhathonkonu2-main/Fintech/frontend/js/auth.js`  
   - approval gate ve role bazlı erişim davranışını UI tarafında görürsün.
6. `hackhathonkonu2-main/Fintech/frontend/js/ocr-upload.js` + `notifications.js`  
   - “AI doldurma” ve “bildirim birleştirme” gibi demo odaklı non-obvious davranışlar burada.

## Geliştirici İçin Kritik Notlar (başlamadan önce)
- Hackathon MVP olduğu için:
  - şifreler plaintext saklanıyor,
  - auth token için expiry yok,
  - OCR için “decode + LLM extraction” yaklaşımı var (gerçek OCR değil).
- AI çıktısı format sözleşmesine bağlı (özellikle `##` başlıkları) olduğu için `services.get_ai_analysis()` prompt/fallback değişimleri PPTX’i etkiler.
- Frontend mock fallback yüzünden “gerçek backend davranışı” ile “demo davranışı” karışabilir; backend doğrulaması için mock’u kapatmak gerekir (`USE_MOCK_API`).
