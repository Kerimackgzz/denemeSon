(function () {
  const fallbackLocales = {
    tr: {
      "common.dashboard": "Dashboard",
      "common.home": "Ana Sayfa",
      "common.companies": "Firmalar",
      "common.notifications": "Bildirimler",
      "common.premium": "Premium",
      "common.settings": "Ayarlar",
      "common.financialReport": "Finansal Rapor",
      "common.financialStatus": "Finansal Durum",
      "common.investment": "Yatırım",
      "common.presentation": "On Sunum",
      "common.logout": "Çıkış",
      "common.save": "Kaydet",
      "common.cancel": "Vazgeç",
      "common.delete": "Sil",
      "common.edit": "Düzenle",
      "common.approve": "Onayla",
      "common.reject": "Reddet",
      "common.export": "Dışa Aktar",
      "common.groups": "Gruplar",
      "layout.demoDataShort": "Demo verisi",
      "layout.demoData": "Demo verisi - gerçek mali veri değildir"
      ,"dashboard": "Dashboard",
      "home": "Ana Sayfa",
      "companies": "Firmalar",
      "financialReport": "Finansal Rapor",
      "financialStatus": "Finansal Durum",
      "investment": "Yatırım",
      "presentation": "On Sunum",
      "premium": "Premium",
      "notifications": "Bildirimler",
      "settings": "Ayarlar",
      "logout": "Çıkış"
    },
    en: {
      "common.dashboard": "Dashboard",
      "common.home": "Home",
      "common.companies": "Companies",
      "common.notifications": "Notifications",
      "common.premium": "Premium",
      "common.settings": "Settings",
      "common.financialReport": "Financial Report",
      "common.financialStatus": "Financial Status",
      "common.investment": "Investment",
      "common.presentation": "Pre-Presentation",
      "common.logout": "Logout",
      "common.save": "Save",
      "common.cancel": "Cancel",
      "common.delete": "Delete",
      "common.edit": "Edit",
      "common.approve": "Approve",
      "common.reject": "Reject",
      "common.export": "Export",
      "common.groups": "Groups",
      "layout.demoDataShort": "Demo data",
      "layout.demoData": "Demo data - not real financial data"
      ,"dashboard": "Dashboard",
      "home": "Home",
      "companies": "Companies",
      "financialReport": "Financial Report",
      "financialStatus": "Financial Status",
      "investment": "Investment",
      "presentation": "Pre-Presentation",
      "premium": "Premium",
      "notifications": "Notifications",
      "settings": "Settings",
      "logout": "Logout"
    }
  };

  const legacyPhrases = {
    "Kaydet": "Save",
    "Vazgeç": "Cancel",
    "Sil": "Delete",
    "Düzenle": "Edit",
    "Onayla": "Approve",
    "Reddet": "Reject",
    "Dışa Aktar": "Export",
    "Satır Ekle": "Add Row",
    "Firma Detay": "Company Detail",
    "Firmalar": "Companies",
    "Sözleşmeler": "Contracts",
    "Abonelik": "Subscription",
    "Finansal Süreç": "Financial Process",
    "Bekleyen Tahsilat": "Pending Collections",
    "Yapılan Tahsilat": "Completed Collections",
    "Premium ile aç": "Unlock with Premium",
    "Bildirimler": "Notifications",
    "Loglar": "Logs",
    "Ayarlar": "Settings",
    "Gruplar": "Groups",
    "Yeni Grup Oluştur": "Create New Group",
    "Tekil Görünüm": "Individual View",
    "Konsolide Görünüm": "Consolidated View",
    "Sunum Oluştur (.pptx)": "Generate Presentation (.pptx)",
    "Önizleme": "Preview",
    "Firma Bilgilerim": "My Company Info",
    "Finansal Raporum": "My Financial Report",
    "Talep Gönder": "Send Request",
    "Onay Bekleyenler": "Pending Companies",
    "Finansal Yönetim": "Financial Management",
    "Finansal Rapor": "Financial Report",
    "Finansal Durum": "Financial Status",
    "Yatırım": "Investment",
    "On Sunum": "Pre-Presentation",
    "Mali Yapımız": "Our Financial Structure",
    "Firmalarımız": "Our Companies",
    "Premium Talepler": "Premium Requests",
    "Çıkış": "Logout",
    "Tümü": "All",
    "Yeni Firma Ekle": "Add New Company",
    "Harita Görünümü": "Map View",
    "Firma adı": "Company Name",
    "Yetkili": "Contact Person",
    "Vergi No": "Tax No",
    "Kayıt tarihi": "Registration Date",
    "Durum": "Status",
    "Aksiyon": "Action",
    "İncele": "Review",
    "Firmalara dön": "Back to Companies",
    "Kullanıcı": "User",
    "Paket": "Package",
    "Tarih": "Date",
    "Onaylandı": "Approved",
    "Reddedildi": "Rejected",
    "Bekliyor": "Pending"
  };

  const dynamicPhrasePairs = [
    ["Ana Sayfa", "Home"],
    ["Dashboard", "Dashboard"],
    ["Firma Bilgilerim", "My Company Info"],
    ["Finansal Raporum", "My Financial Report"],
    ["Firma finansal özetiniz", "Your company financial summary"],
    ["Kısıtlı kullanıcı görünümü ve premium kilitli analiz alanları", "Restricted user view and premium locked analysis areas"],
    ["Kayıt ve güncelleme talepleriniz admin onayına düşer", "Your registration and update requests are sent for admin approval"],
    ["Paket seçimi ve satın alma talep akışı", "Package selection and purchase request flow"],
    ["Hoş geldiniz", "Welcome"],
    ["Firma Paneli", "Company Panel"],
    ["paneli", "panel"],
    ["Finansal görünümünüz, tahsilatlarınız ve premium erişim talepleriniz tek yerde.", "Your financial overview, collections and premium access requests in one place."],
    ["Aktif paket", "Active package"],
    ["Standart", "Standard"],
    ["Bekleyen tahsilat", "Pending collections"],
    ["Banka bakiyesi", "Bank balance"],
    ["Son rapor tarihi", "Last report date"],
    ["Son Aktiviteler", "Recent Activities"],
    ["AI Analizi ile derinlemesine inceleyin", "Review in depth with AI Analysis"],
    ["Riskleri, likiditeyi ve önerileri otomatik yorumlayan premium raporu keşfedin.", "Explore the premium report that automatically interprets risks, liquidity and recommendations."],
    ["Hemen Keşfet", "Explore Now"],
    ["Mali Veriler", "Financial Data"],
    ["Alış-Satış Koşulları", "Purchase and Sales Terms"],
    ["Ortalama vade", "Average term"],
    ["Ödeme", "Payment"],
    ["peşin", "upfront"],
    ["gün", "days"],
    ["Banka ve Banka Verileri", "Banks and Bank Data"],
    ["Tahsilatlar", "Collections"],
    ["Nakit Akış Tablosu", "Cash Flow Table"],
    ["Borç / Alacak", "Debt / Receivable"],
    ["Devam Eden ve Biten İşler", "Ongoing and Completed Works"],
    ["Uzman Görüşü", "Expert Opinion"],
    ["Finans uzmanı tarafından yazılan yorumlu rapor, risk notları ve aksiyon önerileri.", "Commented report, risk notes and action recommendations written by a financial expert."],
    ["AI Analiz", "AI Analysis"],
    ["LLM destekli güçlü/zayıf yönler, riskler, likidite ve öneriler.", "LLM-powered strengths/weaknesses, risks, liquidity and recommendations."],
    ["Premium ile aç", "Unlock with Premium"],
    ["AI Analiz erişimi açık", "AI Analysis access is enabled"],
    ["Güçlü yönler, riskler, likidite ve öneriler premium paketinizle görüntülenebilir.", "Strengths, risks, liquidity and recommendations can be viewed with your premium package."],
    ["Uzman Görüşü erişimi açık", "Expert Opinion access is enabled"],
    ["Finans uzmanı yorumları ve aksiyon önerileri paketinizle aktiftir.", "Financial expert comments and action recommendations are active with your package."],
    ["Hasılat", "Revenue"],
    ["Net kâr", "Net profit"],
    ["Özkaynak", "Equity"],
    ["Banka", "Bank"],
    ["Bakiye", "Balance"],
    ["Kredi Limiti", "Credit Limit"],
    ["Kullanım", "Usage"],
    ["Bekleyen", "Pending"],
    ["Yapılan", "Completed"],
    ["Tutar", "Amount"],
    ["Vade", "Due Date"],
    ["Tarih", "Date"],
    ["Borç", "Debt"],
    ["Alacak", "Receivable"],
    ["Net Nakit", "Net Cash"],
    ["Şirket unvanı", "Company title"],
    ["Vergi no", "Tax no"],
    ["Ticaret sicil", "Trade registry"],
    ["Yetkili kişi", "Contact person"],
    ["Telefon", "Phone"],
    ["E-posta", "Email"],
    ["Adres", "Address"],
    ["Bilgileri Güncelle", "Update Information"],
    ["Belgeyle Otomatik Doldur", "Autofill with Document"],
    ["Vergi levhası, sözleşme veya sicil belgesi yükleyin; alanlar AI ile doldurulsun.", "Upload a tax plate, contract or registry document; fields will be filled with AI."],
    ["PDF, JPG veya PNG yükleyin", "Upload PDF, JPG or PNG"],
    ["Belge analiz ediliyor...", "Document is being analyzed..."],
    ["Firmanız admin onayı bekliyor. Onaylandığında tüm özelliklere erişebileceksiniz.", "Your company is waiting for admin approval. You will access all features after approval."],
    ["Bilgileriniz alındı. Güncelleme talebi admin onayına gönderildi.", "Your information has been received. The update request was sent for admin approval."],
    ["Premium ile finansal kararları hızlandırın", "Accelerate financial decisions with Premium"],
    ["AI Analiz, Uzman Görüşü ve On Sunum talepleriniz admin onayına düşer; onay sonrası erişiminiz açılır.", "Your AI Analysis, Expert Opinion and Pre-Presentation requests are sent for admin approval; access opens after approval."],
    ["Talep Onayı", "Request Confirmation"],
    ["Kart üzerindeki ad", "Name on card"],
    ["Kart no (mock)", "Card no (mock)"],
    ["Vazgeç", "Cancel"],
    ["Talep Gönder", "Send Request"],
    ["Seç", "Select"],
    ["EN POPÜLER", "MOST POPULAR"],
    ["paketi için ödeme bilgilerini onaylayın.", "package payment information."],
    ["Talebiniz alındı! Admin onayından sonra erişiminiz açılacak.", "Your request has been received! Access will open after admin approval."],
    ["Talep gönderiliyor", "Sending request"],
    ["Talep gönderilemedi. Lütfen tekrar deneyin.", "Request could not be sent. Please try again."],
    ["Admin", "Admin"],
    ["Yönetici", "Manager"],
    ["Demo verisi", "Demo data"],
    ["Demo verisi - gerçek mali veri değildir", "Demo data - not real financial data"],
    ["Kullanıcı", "User"],
    ["Çıkış", "Logout"],
    ["Bildirimler", "Notifications"],
    ["Firmalar", "Companies"],
    ["Tümü", "All"],
    ["Onay Bekleyenler", "Pending Companies"],
    ["Gruplar", "Groups"],
    ["Finansal Yönetim", "Financial Management"],
    ["Finansal Rapor", "Financial Report"],
    ["Finansal Durum", "Financial Status"],
    ["Yatırım", "Investment"],
    ["On Sunum", "Pre-Presentation"],
    ["Mali Yapımız", "Our Financial Structure"],
    ["Firmalarımız", "Our Companies"],
    ["Sözleşmeler", "Contracts"],
    ["Abonelik", "Subscription"],
    ["Finansal Süreç", "Financial Process"],
    ["Premium Talepler", "Premium Requests"],
    ["Loglar", "Logs"],
    ["Ayarlar", "Settings"],
    ["Aktif", "Active"],
    ["Pasif", "Passive"],
    ["Onaylandı", "Approved"],
    ["Reddedildi", "Rejected"],
    ["Güncelleme Bekliyor", "Update Pending"],
    ["Ödendi", "Paid"],
    ["Gecikti", "Overdue"],
    ["Riskli", "At Risk"],
    ["Devam", "Ongoing"],
    ["Bitti", "Completed"],
    ["Rapor", "Report"],
    ["Analiz", "Analysis"],
    ["Sistem", "System"],
    ["Diğer", "Other"],
    ["Danışmanlık", "Consulting"],
    ["Temel Rapor", "Basic Report"],
    ["Temel Analiz", "Basic Analysis"],
    ["Premium Bundle", "Premium Bundle"],
    ["AI destekli otomatik finansal analiz raporu", "AI-powered automatic financial analysis report"],
    ["Uzman tarafından yazılan yorumlu rapor", "Commented report written by an expert"],
    ["AI Analiz + Uzman Görüşü + On Sunum", "AI Analysis + Expert Opinion + Pre-Presentation"],
    ["AI finansal analiz", "AI financial analysis"],
    ["Markdown rapor", "Markdown report"],
    ["PDF çıktısı", "PDF export"],
    ["Uzman raporu", "Expert report"],
    ["Risk yorumu", "Risk comment"],
    ["Öncelikli inceleme", "Priority review"],
    ["Premium destek", "Premium support"],
    ["Finansal rapor görüntülendi", "Financial report viewed"],
    ["Firma bilgileri güncellendi", "Company information updated"],
    ["Premium Bundle talebi oluşturuldu", "Premium Bundle request created"],
    ["ERP dönüşüm danışmanlığı", "ERP transformation consulting"],
    ["İhracat finansmanı analizi", "Export finance analysis"],
    ["Kredi limit optimizasyonu", "Credit limit optimization"],
    ["Nakit akış modeli", "Cash flow model"],
    ["Finansal rapor belgesi yüklendi", "Financial report document uploaded"],
    ["sözleşmesini güncelledi", "updated the contract"],
    ["OCR işlemi tamamlandı", "OCR process completed"],
    ["kaydını onayladı", "approved the record"],
    ["Yeşil enerji fonu", "Green energy fund"],
    ["Kısa vadeli bono sepeti", "Short-term bond basket"],
    ["Lojistik depo ortaklığı", "Logistics warehouse partnership"],
    ["Döviz korumalı mevduat", "FX-protected deposit"],
    ["Güneş paneli kapasite artışı", "Solar panel capacity increase"],
    ["Fintech alacak yönetimi pilotu", "Fintech receivables management pilot"],
    ["Depo otomasyon yatırımı", "Warehouse automation investment"],
    ["Enerji", "Energy"],
    ["Finansal araçlar", "Financial instruments"],
    ["Gayrimenkul", "Real estate"],
    ["Teknoloji", "Technology"],
    ["Marmara", "Marmara"],
    ["Ege", "Aegean"],
    ["İç Anadolu", "Central Anatolia"],
    ["Yurt dışı", "International"],
    ["0-30 gün", "0-30 days"],
    ["31-60 gün", "31-60 days"],
    ["61-90 gün", "61-90 days"],
    ["90+ gün", "90+ days"],
    ["Oca", "Jan"],
    ["Şub", "Feb"],
    ["Mar", "Mar"],
    ["Nis", "Apr"],
    ["May", "May"],
    ["Haz", "Jun"],
    ["Tem", "Jul"],
    ["Ağu", "Aug"],
    ["Eyl", "Sep"],
    ["Eki", "Oct"],
    ["Kas", "Nov"],
    ["Ara", "Dec"],
    ["Hata", "Error"],
    ["Başarılı", "Success"],
    ["Uyarı", "Warning"],
    ["Bilgi", "Info"],
    ["Finansal Analiz Platformu", "Financial Analysis Platform"],
    ["Admin veya firma yetkilisi hesabınızla giriş yapın.", "Sign in with your admin or company representative account."],
    ["Şifre", "Password"],
    ["En az 6 karakter", "At least 6 characters"],
    ["Beni hatırla", "Remember me"],
    ["Giriş Yap", "Sign In"],
    ["Demo hesapları", "Demo accounts"],
    ["Hesabınız yok mu?", "Don't have an account?"],
    ["Kayıt olun", "Register"],
    ["Firma Yetkilisi Kaydı", "Company Representative Registration"],
    ["Kaydınız admin onayından sonra tam erişime açılır.", "Full access opens after your registration is approved by admin."],
    ["Ad-soyad", "Full name"],
    ["Şifre tekrar", "Confirm password"],
    ["Firma unvanı", "Company title"],
    ["10 hane", "10 digits"],
    ["Hesap Oluştur", "Create Account"],
    ["Zaten hesabınız var mı?", "Already have an account?"],
    ["Giriş yapın", "Sign in"],
    ["Bu sayfaya erişim yetkiniz yok", "You are not authorized to access this page"],
    ["Rolünüz bu ekranı görüntülemek için yeterli değil.", "Your role is not sufficient to view this screen."],
    ["Ana sayfaya dön", "Back to home"],
    ["Aradığınız sayfa bulunamadı", "The page you are looking for was not found"],
    ["Bu bağlantı taşınmış, silinmiş veya hatalı yazılmış olabilir.", "This link may have been moved, deleted or typed incorrectly."],
    ["Giriş yapılıyor", "Signing in"],
    ["Rolünüze göre panele yönlendiriliyorsunuz.", "You are being redirected to the panel for your role."],
    ["E-posta veya şifre hatalı", "Email or password is incorrect"],
    ["Kayıt alınıyor", "Creating account"],
    ["Kaydınız alındı. Admin onayından sonra giriş yapabilirsiniz.", "Your registration has been received. You can sign in after admin approval."],
    ["Kayıt gönderilemedi. Lütfen bilgileri kontrol edin.", "Registration could not be submitted. Please check the information."],
    ["Misafir", "Guest"],
    ["Premium talebi bekliyor", "Premium request pending"],
    ["Premium talebiniz alındı", "Your premium request has been received"],
    ["talebiniz admin onayına gönderildi.", "request has been sent for admin approval."],
    ["Premium talebiniz admin onayına gönderildi.", "Your premium request has been sent for admin approval."],
    ["Sözleşme bitişi yaklaşıyor", "Contract end date is approaching"],
    ["sözleşmesi", "contract"],
    ["tarihinde bitecek.", "will end on."],
    ["Demo verisi hazır", "Demo data is ready"],
    ["Finansal rapor ve banka verileri örnek veriyle dolduruldu.", "Financial report and bank data were filled with sample data."],
    ["Tümünü okundu işaretle", "Mark all as read"],
    ["Henüz bildirim yok.", "No notifications yet."],
    ["Tüm bildirimleri görüntüle", "View all notifications"]
  ];

  dynamicPhrasePairs.forEach(([trValue, enValue]) => {
    legacyPhrases[trValue] = enValue;
  });

  const dynamicPairsByLength = [...dynamicPhrasePairs].sort((a, b) => b[0].length - a[0].length);
  const trToEn = new Map(dynamicPhrasePairs.map(([trValue, enValue]) => [normalizePhraseKey(trValue), enValue]));
  const enToTr = new Map(dynamicPhrasePairs.map(([trValue, enValue]) => [normalizePhraseKey(enValue), trValue]));

  function normalizePhraseKey(value) {
    return normalizeText(value).toLocaleLowerCase("tr-TR");
  }

  function replaceAllLiteral(source, search, replacement) {
    return String(source).split(search).join(replacement);
  }

  const locales = window.I18N_LOCALES || fallbackLocales;

  function getNestedValue(source, key) {
    if (!source || !key) return undefined;

    if (Object.prototype.hasOwnProperty.call(source, key)) {
      return source[key];
    }

    return key.split(".").reduce((acc, part) => {
      if (acc && Object.prototype.hasOwnProperty.call(acc, part)) {
        return acc[part];
      }

      return undefined;
    }, source);
  }

  function setText(node, value) {
    if (!node || value === undefined || value === null) return;

    node.textContent = value;
  }

  function setHtml(node, value) {
    if (!node || value === undefined || value === null) return;

    node.innerHTML = value;
  }

  function normalizeText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function shouldSkipLegacyNode(node) {
    if (!node) return true;
    if (node.dataset.i18n) return true;
    if (node.dataset.i18nHtml) return true;
    if (node.dataset.i18nSkip === "true") return true;
    if (node.closest("[data-i18n-skip='true']")) return true;
    if (node.children.length) return true;
    if ("langToggle" in node.dataset) return true;

    const tagName = node.tagName ? node.tagName.toLowerCase() : "";

    if (["script", "style", "textarea", "input", "select", "option"].includes(tagName)) {
      return true;
    }

    return false;
  }

  const I18n = {
    locale: window.localStorage.getItem("locale") || "tr",

    locales,

    legacyPhrases,

    l(trValue, enValue) {
      return this.locale === "en" ? enValue : trValue;
    },

    translate(value) {
      if (value === undefined || value === null) return "";
      if (Array.isArray(value)) return value.map((item) => this.translate(item));
      if (typeof value === "object") return this.pick(value);

      const source = String(value);
      const exact = this.locale === "en"
        ? trToEn.get(normalizePhraseKey(source))
        : enToTr.get(normalizePhraseKey(source));

      if (exact) return exact;

      let translated = source;
      dynamicPairsByLength.forEach(([trValue, enValue]) => {
        translated = this.locale === "en"
          ? replaceAllLiteral(translated, trValue, enValue)
          : replaceAllLiteral(translated, enValue, trValue);
      });

      return translated;
    },

    pick(source, field) {
      if (!source || typeof source !== "object") return this.translate(source);

      const locale = this.locale;
      const other = locale === "en" ? "tr" : "en";
      const keys = field
        ? [
            `${field}_${locale}`,
            `${field}${locale.toUpperCase()}`,
            `${field}${locale[0].toUpperCase()}${locale.slice(1)}`,
            `${field}.${locale}`,
            `${field}_${other}`,
            `${field}${other.toUpperCase()}`,
            `${field}${other[0].toUpperCase()}${other.slice(1)}`,
            field
          ]
        : [locale, `${locale}_text`, `${locale}Text`, other, `${other}_text`, `${other}Text`];

      for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined && source[key] !== null) {
          return this.translate(source[key]);
        }
      }

      return "";
    },

    t(key, params = {}) {
      const localeSource = this.locales[this.locale] || {};
      const trSource = this.locales.tr || {};
      const fallbackSource = fallbackLocales[this.locale] || fallbackLocales.tr || {};

      let value =
        getNestedValue(localeSource, key) ??
        getNestedValue(trSource, key) ??
        getNestedValue(fallbackSource, key) ??
        key;

      if (value === key) {
        value = this.translate(key);
      }

      Object.entries(params).forEach(([paramKey, paramValue]) => {
        value = String(value).replaceAll(`{${paramKey}}`, paramValue);
      });

      return value;
    },

    setLocale(locale) {
      if (!this.locales[locale]) {
        console.warn(`Desteklenmeyen dil: ${locale}`);
        return;
      }

      const previousLocale = this.locale;
      this.locale = locale;
      window.localStorage.setItem("locale", this.locale);
      this.apply();
      window.dispatchEvent(new CustomEvent("localechange", {
        detail: { locale: this.locale, previousLocale }
      }));
    },

    toggle() {
      this.setLocale(this.locale === "tr" ? "en" : "tr");
    },

    apply(root = document) {
      this._applying = true;
      document.documentElement.lang = this.locale;

      root.querySelectorAll("[data-i18n]").forEach((node) => {
        setText(node, this.t(node.dataset.i18n));
      });

      root.querySelectorAll("[data-i18n-html]").forEach((node) => {
        setHtml(node, this.t(node.dataset.i18nHtml));
      });

      root.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
        node.placeholder = this.t(node.dataset.i18nPlaceholder);
      });

      root.querySelectorAll("[data-i18n-title]").forEach((node) => {
        node.title = this.t(node.dataset.i18nTitle);
      });

      root.querySelectorAll("[data-i18n-value]").forEach((node) => {
        node.value = this.t(node.dataset.i18nValue);
      });

      root.querySelectorAll("[data-i18n-aria-label]").forEach((node) => {
        node.setAttribute("aria-label", this.t(node.dataset.i18nAriaLabel));
      });

      root.querySelectorAll("[data-lang-toggle]").forEach((node) => {
        node.textContent = this.locale === "tr" ? "TR" : "EN";
      });

      this.applyLegacyPhrases(root);
      window.setTimeout(() => {
        this._applying = false;
      }, 0);
    },

    applyLegacyPhrases(root = document) {
      const nodes = root.querySelectorAll("button, a, h1, h2, h3, h4, label, span, p, th, td, strong");

      nodes.forEach((node) => {
        if (shouldSkipLegacyNode(node)) return;

        const currentText = normalizeText(node.textContent);
        if (!currentText) return;

        if (!node.dataset.i18nOriginal) {
          const reverseMatch = Object.entries(this.legacyPhrases).find(([, enValue]) => enValue === currentText);

          node.dataset.i18nOriginal = reverseMatch ? reverseMatch[0] : currentText;
        }

        const original = node.dataset.i18nOriginal;

        if (this.locale === "tr") {
          node.textContent = original;
          return;
        }

        node.textContent = this.translate(original);
      });
    },

    startObserver() {
      if (this._observer || !document.body || !window.MutationObserver) return;

      let scheduled = false;
      this._observer = new MutationObserver((mutations) => {
        if (this._applying || scheduled) return;
        if (!mutations.some((mutation) => Array.from(mutation.addedNodes || []).some((node) => node.nodeType === 1))) return;

        scheduled = true;
        window.requestAnimationFrame(() => {
          scheduled = false;
          if (!this._applying) this.apply(document);
        });
      });
      this._observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    I18n.apply();
    I18n.startObserver();
  });

  window.I18n = I18n;
})();
