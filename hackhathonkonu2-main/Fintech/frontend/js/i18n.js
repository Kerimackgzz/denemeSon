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
      "common.groups": "Gruplar"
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
      "common.groups": "Groups"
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

    t(key, params = {}) {
      const localeSource = this.locales[this.locale] || {};
      const trSource = this.locales.tr || {};
      const fallbackSource = fallbackLocales[this.locale] || fallbackLocales.tr || {};

      let value =
        getNestedValue(localeSource, key) ??
        getNestedValue(trSource, key) ??
        getNestedValue(fallbackSource, key) ??
        key;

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

      this.locale = locale;
      window.localStorage.setItem("locale", this.locale);
      this.apply();
    },

    toggle() {
      this.setLocale(this.locale === "tr" ? "en" : "tr");
    },

    apply(root = document) {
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

        node.textContent = this.legacyPhrases[original] || original;
      });
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    I18n.apply();
  });

  window.I18n = I18n;
})();