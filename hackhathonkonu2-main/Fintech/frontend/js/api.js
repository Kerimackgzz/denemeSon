(function () {
  const configuredApiBase = window.localStorage.getItem("apiBaseUrl");
  // Backend frontend'i de sunduğunda same-origin relative URL kullan.
  // Farklı bir backend adresi ayarlamak için localStorage'a "apiBaseUrl" yaz.
  const API_BASE = configuredApiBase || "";
  const USE_MOCK_API = false; // Her zaman gerçek backend'i dene, hata olursa mock'a düş
  const DEBUG = false;
  function devLog(...args) {
    if (DEBUG) console.info(...args);
  }

  function delay(value, ms = 220) {
    return new Promise((resolve) => window.setTimeout(() => resolve(value), ms));
  }

  async function request(path, options = {}) {
    const token = window.localStorage.getItem("authToken");
    const headers = new Headers(options.headers || {});
    if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(message || "API isteği başarısız oldu.");
    }
    const contentType = response.headers.get("content-type") || "";
    return contentType.includes("application/json") ? response.json() : response.blob();
  }

  function runFallback(fallback, ms = 0) {
    const value = typeof fallback === "function" ? fallback() : fallback;
    return ms > 0 ? delay(value, ms) : Promise.resolve(value);
  }

  async function withFallback(path, options, fallback) {
    if (USE_MOCK_API) return runFallback(fallback);

    try {
      return await request(path, options);
    } catch (error) {
      devLog("Mock API kullanılıyor:", path, error.message);
      return runFallback(fallback, 80);
    }
  }

  function log(action, detail = {}) {
    const user = JSON.parse(window.localStorage.getItem("authUser") || "null");
    const token = window.localStorage.getItem("authToken");
    window.MockData.logs.unshift({
      id: `log-${Date.now()}`,
      action,
      type: detail.type || inferLogType(action),
      status: detail.status || "success",
      detail,
      user: user?.email || "anonymous",
      createdAt: new Date().toISOString()
    });
    if (window.MockData.save) window.MockData.save();
    if (token && !detail.localOnly) {
      fetch(`${API_BASE}/api/log`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, detail, type: detail.type, status: detail.status || "success" })
      }).catch(() => {});
    }
  }

  function inferLogType(action) {
    if (action.startsWith("auth.")) return "Auth";
    if (action.startsWith("ai.")) return "AI";
    if (action.startsWith("ocr.") || action.includes("ocr")) return "OCR";
    if (action.startsWith("premium.")) return "Premium";
    if (action.startsWith("error.")) return "Hata";
    return "CRUD";
  }

  function markdownAnalysis(companyId, payload = {}) {
    const company = window.MockData.companies.find((item) => item.id === companyId) || window.MockData.companies[0];
    const summary = payload.summary || window.MockData.financial.summary;
    const banks = window.MockData.financial.banks || [];
    const pending = window.MockData.financial.pendingCollections || [];
    const projects = window.MockData.financial.projects || [];
    const debtToEquityNumber = summary.equity ? Number(summary.debt || summary.totalDebt || 0) / Number(summary.equity || 1) : 1.31;
    const debtToEquity = debtToEquityNumber.toFixed(2);
    const profitMargin = Number(summary.revenue || 0) ? Number(summary.netProfit || 0) / Number(summary.revenue || 1) : 0;
    const pendingTotal = pending.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const riskyRows = pending.filter((row) => String(row.status || "").toLocaleLowerCase("tr-TR").includes("risk"));
    const riskyTotal = riskyRows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const highestBank = banks
      .map((bank) => ({ ...bank, ratio: Number(bank.creditLimit || 0) ? Number(bank.usage || 0) / Number(bank.creditLimit || 1) : 0 }))
      .sort((a, b) => b.ratio - a.ratio)[0];
    const money = (value) => window.Utils ? window.Utils.formatCurrency(value || 0) : `${Number(value || 0).toLocaleString("tr-TR")} TL`;
    const pct = (value) => `%${(Number(value || 0) * 100).toFixed(1)}`;
    const isEnglish = (window.I18n?.locale || window.localStorage.getItem("locale")) === "en" || payload.language === "en";

    if (isEnglish) {
      return `## Strengths
- Revenue is ${money(summary.revenue)} and net profit is ${money(summary.netProfit)}; the profit margin is ${pct(profitMargin)}.
- Bank data is monitored across ${banks.length || 3} institutions; the highest utilization is ${highestBank ? pct(highestBank.ratio) + " at " + highestBank.name : "limited"}.
- ${projects.length || 3} project records support a concrete operating view for ${company.name}.

## Weaknesses
- Pending collections total ${money(pendingTotal)}, which can create timing pressure on cash inflows.
- Risk-marked receivables total ${money(riskyTotal)} and should be separated from standard collections.
- Some financing decisions still depend on short-term collection discipline.

## Risks
- The debt-to-equity ratio is ${debtToEquity}; values above 1.20 require stress testing.
- If risk-marked receivables are delayed, working capital pressure may increase.
- High bank utilization should be rebalanced before new borrowing decisions.

## Liquidity Position
- Liquidity should be managed together with the collection calendar, not only the monthly cash total.
- Pending collections of ${money(pendingTotal)} should be matched with weekly payment obligations.

## Debt / Equity Balance
- The current debt/equity ratio is ${debtToEquity}; the level is ${debtToEquityNumber > 1.2 ? "sensitive" : "manageable but should be monitored"}.
- New financing should prioritize longer maturity and predictable cost.

## Recommendations
1. Create a customer-level action list for risky receivables and assign target dates.
2. Rebalance credit utilization by bank, starting from the highest-utilization institution.
3. Update monthly cash-flow projections with base and delayed-collection scenarios.
4. Align project spending with collection timing before approving new expenses.`;
    }

    return `## Güçlü Yönler
- Hasılat ${money(summary.revenue)}, net kâr ${money(summary.netProfit)} seviyesinde; kâr marjı ${pct(profitMargin)} olarak hesaplanıyor.
- Banka verisi ${banks.length || 3} kurum üzerinden izleniyor; en yüksek limit kullanımı ${highestBank ? `${highestBank.name} tarafında ${pct(highestBank.ratio)}` : "veri sınırlı"}.
- ${company.name} için ${projects.length || 3} proje kaydı operasyonel görünümü somutlaştırıyor.

## Zayıf Yönler
- Bekleyen tahsilat toplamı ${money(pendingTotal)}; bu tutar nakit giriş zamanlamasını hassaslaştırıyor.
- Riskli işaretlenen alacak tutarı ${money(riskyTotal)}; standart tahsilatlardan ayrı izlenmeli.
- Finansman kararları kısa vadeli tahsilat disiplinine duyarlı görünüyor.

## Riskler
- Borç/özkaynak oranı ${debtToEquity}; 1.20 üzerindeki seviyeler için stres testi yapılmalı.
- Riskli alacaklarda gecikme yaşanırsa işletme sermayesi baskısı artabilir.
- Banka limit kullanımı yüksek olan kurumlarda yeni kredi kararı öncesi dengeleme yapılmalı.

## Likidite Durumu
- Likidite yalnızca aylık toplam nakit ile değil, tahsilat takvimiyle birlikte yönetilmeli.
- ${money(pendingTotal)} bekleyen tahsilat haftalık ödeme yükümlülükleriyle eşleştirilmeli.

## Borç/Özkaynak Dengesi
- Güncel borç/özkaynak oranı ${debtToEquity}; seviye ${debtToEquityNumber > 1.2 ? "hassas bölgede" : "yönetilebilir ama izlenmeli"}.
- Yeni finansmanda uzun vade ve öngörülebilir maliyet önceliklendirilmeli.

## Öneriler
1. Riskli alacaklar için müşteri bazlı aksiyon listesi oluşturun ve hedef tarih atayın.
2. En yüksek limit kullanımına sahip bankadan başlayarak kredi limitlerini dengeleyin.
3. Nakit akışı projeksiyonuna baz ve tahsilat gecikmesi senaryoları ekleyin.
4. Proje harcamalarını tahsilat takvimiyle eşleştirip önceliklendirin.`;
  }

  function featuresForPackage(packageName = "") {
    if (packageName.includes("Premium Bundle")) return ["all_premium", "ai_analysis", "expert_opinion", "presentation"];
    if (packageName.includes("Uzman")) return ["expert_opinion"];
    return ["ai_analysis"];
  }

  const Api = {
    login(credentials) {
      return withFallback("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials)
      }, () => {
        const found = window.MockData.users.find((user) => user.email === credentials.email && user.password === credentials.password);
        if (!found) throw new Error("E-posta veya şifre hatalı");
        log("auth.login", { email: found.email, role: found.role });
        return {
          token: `mock-token-${found.role}`,
          user: {
            id: found.id,
            email: found.email,
            name: found.name,
            role: found.role,
            companyId: found.companyId,
            approvalStatus: found.approvalStatus,
            unlockedFeatures: found.unlockedFeatures || []
          }
        };
      });
    },
    register(payload) {
      return withFallback("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload)
      }, () => {
        window.MockData.pendingCompanies.unshift({
          id: `pen-${Date.now()}`,
          name: payload.companyName,
          contactName: payload.fullName,
          email: payload.email,
          taxNo: payload.taxNo,
          createdAt: new Date().toISOString(),
          status: "Bekliyor"
        });
        log("auth.register", { email: payload.email, company: payload.companyName });
        window.MockData.save();
        return { ok: true, status: "pending_approval" };
      });
    },
    dashboard() {
      return withFallback("/api/admin/dashboard", {}, () => ({
        kpis: {
          totalCompanies: window.MockData.companies.length,
          companyGrowth: 12,
          activeContracts: 28,
          contractsExpiringSoon: 4,
          pendingCollection: 4180000,
          monthlyRevenue: 910000,
          revenueTrend: 9
        },
        revenueTrend: window.MockData.revenueTrend,
        contractDistribution: window.MockData.contractDistribution,
        recentActivities: window.MockData.recentActivities,
        premiumRequests: window.MockData.premiumRequests,
        pendingCompanies: window.MockData.pendingCompanies
      }));
    },
    companies(params = {}) {
      return withFallback(`/api/admin/companies?${new URLSearchParams(params).toString()}`, {}, () => {
        let rows = [...window.MockData.companies];
        if (params.search) {
          const key = params.search.trim().toLocaleLowerCase("tr-TR");
          const taxKey = key.replace(/\D/g, "");
          rows = rows.filter((company) => {
            const searchableText = `${company.name} ${company.taxNo} ${company.contractType} ${company.contactName || ""}`.toLocaleLowerCase("tr-TR");
            const searchableTax = String(company.taxNo || "").replace(/\D/g, "");
            return searchableText.includes(key) || (taxKey.length > 0 && searchableTax.includes(taxKey));
          });
        }
        if (params.contractType) rows = rows.filter((company) => company.contractType === params.contractType);
        if (params.status) rows = rows.filter((company) => company.status === params.status);
        if (params.contractEndFrom) rows = rows.filter((company) => company.contractEnd && company.contractEnd >= params.contractEndFrom);
        if (params.contractEndTo) rows = rows.filter((company) => company.contractEnd && company.contractEnd <= params.contractEndTo);
        return { rows, total: rows.length, page: Number(params.page || 1), pageSize: 10 };
      });
    },
    company(id) {
      return withFallback(`/api/admin/companies/${id}`, {}, () => window.MockData.companies.find((company) => company.id === id) || window.MockData.companies[0]);
    },
    createCompany(payload) {
      return withFallback("/api/admin/companies", {
        method: "POST",
        body: JSON.stringify(payload)
      }, () => {
        const company = { id: `cmp-${Date.now()}`, score: 68, status: "Aktif", ...payload };
        window.MockData.companies.unshift(company);
        log("company.create", { company: company.name });
        window.MockData.save();
        return company;
      });
    },
    updateCompany(id, payload) {
      return withFallback(`/api/admin/companies/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      }, () => {
        const index = window.MockData.companies.findIndex((company) => company.id === id);
        if (index >= 0) window.MockData.companies[index] = { ...window.MockData.companies[index], ...payload };
        log("company.update", { id, fields: Object.keys(payload) });
        window.MockData.save();
        return window.MockData.companies[index] || payload;
      });
    },
    deleteCompany(id) {
      return withFallback(`/api/admin/companies/${id}`, { method: "DELETE" }, () => {
        const index = window.MockData.companies.findIndex((company) => company.id === id);
        if (index >= 0) window.MockData.companies.splice(index, 1);
        log("company.delete", { id });
        window.MockData.save();
        return { ok: true };
      });
    },
    pendingCompanies() {
      return withFallback("/api/admin/pending-companies", {}, () => window.MockData.pendingCompanies);
    },
    approveCompany(id) {
  return withFallback(`/api/admin/pending-companies/${id}/approve`, { method: "POST" }, () => {
    const item = window.MockData.pendingCompanies.find((company) => company.id === id);

    if (item) {
      item.status = "Onaylandı";

      const alreadyExists = window.MockData.companies.some((company) => {
        const sameTaxNo = item.taxNo && company.taxNo && String(company.taxNo) === String(item.taxNo);
        const sameName = item.name && company.name && String(company.name).trim().toLowerCase() === String(item.name).trim().toLowerCase();

        return sameTaxNo || sameName;
      });

      let approvedCompany = window.MockData.companies.find((company) => {
        const sameTaxNo = item.taxNo && company.taxNo && String(company.taxNo) === String(item.taxNo);
        const sameName = item.name && company.name && String(company.name).trim().toLowerCase() === String(item.name).trim().toLowerCase();

        return sameTaxNo || sameName;
      });

      if (!alreadyExists) {
        approvedCompany = {
          id: `cmp-${Date.now()}`,
          name: item.name || "Yeni Firma",
          taxNo: item.taxNo || "",
          tradeRegistryNo: "",
          foundedAt: "",
          sector: "",
          contactName: item.contactName || "",
          phone: "",
          email: item.email || "",
          address: "",
          branches: [],
          estimatedTurnover: 0,
          actualTurnover: 0,
          contractValue: 0,
          contractStart: "",
          contractEnd: "",
          contractType: "Diğer",
          subsidiaries: [],
          group: "",
          score: 68,
          status: "Aktif"
        };

        window.MockData.companies.unshift(approvedCompany);
      }

      const user = window.MockData.users.find((entry) => entry.email === item.email);

      if (user) {
        user.approvalStatus = "approved";

        if (approvedCompany?.id) {
          user.companyId = approvedCompany.id;
        }
      }
    }

    log("company.approve", { id });
    window.MockData.save();

    return { ok: true };
  });
},
    rejectCompany(id) {
      return withFallback(`/api/admin/pending-companies/${id}/reject`, { method: "POST" }, () => {
        const item = window.MockData.pendingCompanies.find((company) => company.id === id);
        if (item) item.status = "Reddedildi";
        log("company.reject", { id });
        window.MockData.save();
        return { ok: true };
      });
    },
    parseOcr(file) {
      const form = new FormData();
      form.append("file", file);
      return withFallback("/api/ocr/parse", { method: "POST", body: form }, () => {
        log("ai.ocr.parse", { fileName: file?.name, durationMs: 1180 });
        window.MockData.save();
        return {
          fields: {
            name: "Demo OCR Sanayi A.Ş.",
            taxNo: "7890123456",
            tradeRegistryNo: "IST-553901",
            foundedAt: "2017-04-18",
            sector: "Makine imalatı",
            contactName: "Can Özdemir",
            phone: "+90 216 555 44 33",
            email: "can@demoocr.com",
            address: "Ataşehir, İstanbul",
            estimatedTurnover: 68000000,
            actualTurnover: 64200000,
            contractValue: 840000,
            contractStart: "2026-05-01",
            contractEnd: "2027-05-01",
            contractType: "Analiz",
            group: "Demo Grup",
            branches: [
              { city: "İstanbul", address: "Kadıköy Şube, Bağdat Cad. No:42" },
              { city: "Ankara", address: "Çankaya Şube, Tunalı Hilmi Cad. No:78" }
            ],
            subsidiaries: [
              { name: "ABC Tekstil Lojistik A.Ş.", taxId: "1234567890" }
            ]
          }
        };
      });
    },
    financialReport(companyId) {
  return withFallback(`/api/admin/financial-report/${companyId}`, {}, () => {
    const key = `mock-financial-data-${companyId || "default"}`;
    const saved = window.localStorage.getItem(key);

    if (!saved) return window.MockData.financial;

    try {
      const parsed = JSON.parse(saved);

      return {
        ...window.MockData.financial,
        ...parsed,
        summary: {
          ...window.MockData.financial.summary,
          ...(parsed.summary || {})
        }
      };
    } catch {
      return window.MockData.financial;
    }
  });
},
saveFinancialData(companyId, payload) {
  return withFallback(`/api/admin/financial-data/${companyId}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  }, () => {
    const key = `mock-financial-data-${companyId || "default"}`;

    const currentSaved = window.localStorage.getItem(key);
    let currentData = {};

    try {
      currentData = currentSaved ? JSON.parse(currentSaved) : {};
    } catch {
      currentData = {};
    }

    const nextData = {
      ...window.MockData.financial,
      ...currentData,
      ...payload,
      summary: {
        ...window.MockData.financial.summary,
        ...(currentData.summary || {}),
        ...(payload.summary || {})
      }
    };

    window.localStorage.setItem(key, JSON.stringify(nextData));

    log("financial.data_save", {
      type: "CRUD",
      companyId,
      localOnly: true
    });

    return nextData;
  });
},
    analyzeFinancial(companyId, payload = {}) {
      return withFallback(`/api/ai/analyze/${companyId}`, {
        method: "POST",
        body: JSON.stringify(payload)
      }, () => {
        log("ai.financial_analysis", { type: "AI", companyId, responseTimeMs: 4200 });
        return { markdown: markdownAnalysis(companyId, payload), generatedAt: new Date().toISOString() };
      });
    },
    financialStatus(companyId) {
  const user = JSON.parse(window.localStorage.getItem("authUser") || "null");

  const resolvedCompanyId = companyId === "me"
    ? user?.companyId
    : companyId;

  const company = window.MockData.companies.find((item) => {
    return String(item.id) === String(resolvedCompanyId);
  }) || window.MockData.companies[0];

  const path = companyId === "me"
    ? "/api/user/financial-status"
    : `/api/admin/financial-status/${resolvedCompanyId}`;

  return withFallback(path, {}, () => {
    const savedKey = `mock-financial-data-${company?.id || "default"}`;
    const saved = window.localStorage.getItem(savedKey);

    if (saved) {
      try {
        const parsed = JSON.parse(saved);

        return {
          ...window.MockData.financial,
          ...parsed,
          summary: {
            ...window.MockData.financial.summary,
            ...(parsed.summary || {})
          }
        };
      } catch {
        // Kayıt bozuksa demo üretime düş.
      }
    }

    const turnover = Number(company?.actualTurnover || company?.estimatedTurnover || 25000000);
    const contractValue = Number(company?.contractValue || turnover * 0.08);
    const base = Math.max(turnover / 93500000, 0.2);

    return {
      ...window.MockData.financial,

      banks: window.MockData.financial.banks.map((bank, index) => {
        const multiplier = base * (1 + index * 0.08);

        return {
          ...bank,
          name: `${company?.name || "Firma"} - ${bank.name}`,
          balance: Math.round(bank.balance * multiplier),
          creditLimit: Math.round(bank.creditLimit * multiplier),
          usage: Math.round(bank.usage * multiplier),
          spark: (bank.spark || [20, 25, 30]).map((value) => {
            return Math.round(value * multiplier);
          })
        };
      }),

      pendingCollections: window.MockData.financial.pendingCollections.map((row, index) => ({
        ...row,
        customer: `${company?.name || "Firma"} Müşteri ${index + 1}`,
        invoiceNo: `FTR-${company?.id || "CMP"}-${index + 1}`,
        amount: Math.round(row.amount * base)
      })),

      paidCollections: window.MockData.financial.paidCollections.map((row, index) => ({
        ...row,
        customer: `${company?.name || "Firma"} Tahsilat ${index + 1}`,
        amount: Math.round(row.amount * base)
      })),

      cashflow: {
        labels: window.MockData.financial.cashflow.labels,
        inflow: window.MockData.financial.cashflow.inflow.map((value) => {
          return Number((value * base).toFixed(2));
        }),
        outflow: window.MockData.financial.cashflow.outflow.map((value) => {
          return Number((value * base * 0.92).toFixed(2));
        })
      },

      maturity: window.MockData.financial.maturity.map((row) => ({
        ...row,
        debt: Math.round(row.debt * base),
        receivable: Math.round(row.receivable * base)
      })),

      projects: window.MockData.financial.projects.map((project, index) => ({
        ...project,
        name: `${company?.name || "Firma"} - ${project.name}`,
        amount: Math.round(project.amount * base + contractValue * 0.05 * (index + 1))
      })),

      summary: {
        assets: Math.round(turnover * 1.58),
        liabilities: Math.round(turnover * 1.58),
        revenue: Math.round(turnover),
        grossProfit: Math.round(turnover * 0.26),
        netProfit: Math.round(turnover * 0.12),
        equity: Math.round(turnover * 0.68),
        debt: Math.round(turnover * 0.9),
        totalDebt: Math.round(turnover * 0.064),
        totalReceivable: Math.round(turnover * 0.061)
      }
    };
  });
},investments(companyId) {
  return withFallback(`/api/admin/investments/${companyId}`, {}, () => {
    const company = window.MockData.companies.find((item) => {
      return String(item.id) === String(companyId);
    }) || window.MockData.companies[0];

    const turnover = Number(company?.actualTurnover || company?.estimatedTurnover || 25000000);
    const companyName = company?.name || "Seçili Firma";
    const base = Math.max(turnover / 93500000, 0.25);

    const investmentProfiles = {
      "cmp-1": {
        active: [
          {
            name: "Tekstil üretim kapasitesi yatırımı",
            amount: Math.round(4200000 * base),
            marketValue: Math.round(4860000 * base),
            returnRate: 15.7,
            spark: [41, 43, 44, 48, 47, 52]
          },
          {
            name: "İhracat finansmanı fonu",
            amount: Math.round(3100000 * base),
            marketValue: Math.round(3340000 * base),
            returnRate: 7.7,
            spark: [24, 25, 27, 29, 30, 32]
          },
          {
            name: "Lojistik depo ortaklığı",
            amount: Math.round(2600000 * base),
            marketValue: Math.round(2890000 * base),
            returnRate: 11.1,
            spark: [31, 33, 32, 36, 39, 41]
          }
        ],
        sector: {
          labels: ["Tekstil", "Finansal araçlar", "Lojistik", "Yurt dışı"],
          values: [42, 26, 20, 12]
        },
        geography: {
          labels: ["Marmara", "Ege", "İç Anadolu", "Yurt dışı"],
          values: [48, 24, 12, 16]
        },
        planned: [
          {
            name: "Yeni üretim hattı",
            expectedReturn: 18,
            budget: Math.round(7200000 * base),
            quarter: "2026 Q3"
          },
          {
            name: "İhracat pazar genişlemesi",
            expectedReturn: 21,
            budget: Math.round(3900000 * base),
            quarter: "2026 Q4"
          }
        ],
        riskScore: 58,
        healthScore: 82
      },

      "cmp-3": {
        active: [
          {
            name: "Güneş enerjisi kapasite artışı",
            amount: Math.round(9200000 * base),
            marketValue: Math.round(11200000 * base),
            returnRate: 21.7,
            spark: [52, 58, 61, 66, 72, 78]
          },
          {
            name: "Bakım teknolojileri yatırımı",
            amount: Math.round(4800000 * base),
            marketValue: Math.round(5320000 * base),
            returnRate: 10.8,
            spark: [30, 33, 35, 38, 41, 44]
          },
          {
            name: "Enerji depolama pilotu",
            amount: Math.round(6400000 * base),
            marketValue: Math.round(6980000 * base),
            returnRate: 9.1,
            spark: [28, 31, 34, 33, 36, 39]
          }
        ],
        sector: {
          labels: ["Enerji", "Teknoloji", "Bakım", "Finansal araçlar"],
          values: [54, 22, 14, 10]
        },
        geography: {
          labels: ["Ege", "Marmara", "İç Anadolu", "Yurt dışı"],
          values: [46, 20, 18, 16]
        },
        planned: [
          {
            name: "Güneş paneli kapasite artışı",
            expectedReturn: 24,
            budget: Math.round(12800000 * base),
            quarter: "2026 Q3"
          },
          {
            name: "Enerji depolama tesisi",
            expectedReturn: 27,
            budget: Math.round(9800000 * base),
            quarter: "2027 Q1"
          }
        ],
        riskScore: 49,
        healthScore: 89
      },

      delta: {
        active: [
          {
            name: "Soğuk zincir depo yatırımı",
            amount: Math.round(3600000 * base),
            marketValue: Math.round(3940000 * base),
            returnRate: 9.4,
            spark: [22, 24, 25, 27, 29, 31]
          },
          {
            name: "Gıda paketleme hattı",
            amount: Math.round(2900000 * base),
            marketValue: Math.round(3270000 * base),
            returnRate: 12.8,
            spark: [27, 28, 31, 33, 35, 38]
          },
          {
            name: "Bölgesel dağıtım ağı",
            amount: Math.round(2400000 * base),
            marketValue: Math.round(2590000 * base),
            returnRate: 7.9,
            spark: [19, 21, 22, 24, 25, 27]
          }
        ],
        sector: {
          labels: ["Gıda", "Lojistik", "Paketleme", "Finansal araçlar"],
          values: [44, 26, 18, 12]
        },
        geography: {
          labels: ["Marmara", "İç Anadolu", "Ege", "Akdeniz"],
          values: [38, 28, 20, 14]
        },
        planned: [
          {
            name: "Soğuk zincir kapasite artışı",
            expectedReturn: 16,
            budget: Math.round(5200000 * base),
            quarter: "2026 Q4"
          },
          {
            name: "Yeni paketleme otomasyonu",
            expectedReturn: 19,
            budget: Math.round(3400000 * base),
            quarter: "2027 Q1"
          }
        ],
        riskScore: 63,
        healthScore: 74
      }
    };

    const normalizedCompanyName = String(companyName).toLowerCase();

    if (investmentProfiles[company?.id]) {
      return investmentProfiles[company.id];
    }

    if (normalizedCompanyName.includes("delta")) {
      return investmentProfiles.delta;
    }

    return {
      active: [
        {
          name: `${companyName} büyüme yatırımı`,
          amount: Math.round(turnover * 0.045),
          marketValue: Math.round(turnover * 0.052),
          returnRate: 12.4,
          spark: [24, 27, 29, 31, 34, 36]
        },
        {
          name: `${companyName} kısa vadeli fon sepeti`,
          amount: Math.round(turnover * 0.028),
          marketValue: Math.round(turnover * 0.031),
          returnRate: 8.6,
          spark: [18, 19, 21, 22, 23, 25]
        },
        {
          name: `${companyName} operasyonel verimlilik yatırımı`,
          amount: Math.round(turnover * 0.035),
          marketValue: Math.round(turnover * 0.039),
          returnRate: 10.2,
          spark: [21, 23, 24, 26, 28, 30]
        }
      ],
      sector: {
        labels: ["Operasyon", "Finansal araçlar", "Teknoloji", "Diğer"],
        values: [36, 28, 22, 14]
      },
      geography: {
        labels: ["Marmara", "Ege", "İç Anadolu", "Akdeniz"],
        values: [40, 22, 20, 18]
      },
      planned: [
        {
          name: `${companyName} kapasite yatırımı`,
          expectedReturn: 15,
          budget: Math.round(turnover * 0.075),
          quarter: "2026 Q4"
        },
        {
          name: `${companyName} dijital dönüşüm yatırımı`,
          expectedReturn: 18,
          budget: Math.round(turnover * 0.04),
          quarter: "2027 Q1"
        }
      ],
      riskScore: 60,
      healthScore: 76
    };
  });
},
premiumRequests() {
  return withFallback("/api/admin/premium-requests", {}, () => {
    const rows = Array.isArray(window.MockData.premiumRequests)
      ? window.MockData.premiumRequests
      : [];

    return rows.map((row) => ({
      ...row,
      status: row.status || "Bekliyor",
      reviewStatus: row.reviewStatus || "unchecked"
    }));
  });
},
    approvePremium(id) {
  return withFallback(`/api/admin/premium-requests/${id}/approve`, {
    method: "POST"
  }, () => {
    const requestItem = window.MockData.premiumRequests.find((item) => {
      return String(item.id) === String(id);
    });

    if (requestItem) {
      requestItem.status = "Onaylandı";
      requestItem.reviewStatus = "checked";
      requestItem.approvedAt = new Date().toISOString();

      featuresForPackage(requestItem.packageName).forEach((feature) => {
        if (window.Auth?.unlockFeature && requestItem.userId) {
          window.Auth.unlockFeature(requestItem.userId, feature);
        }
      });

      const companyForRequest = window.MockData.companies.find((company) => {
        return String(company.id) === String(requestItem.companyId) ||
               String(company.name) === String(requestItem.company);
      });

      const targetUser = window.MockData.users.find((user) => {
        return String(user.id) === String(requestItem.userId) ||
               String(user.companyId) === String(requestItem.companyId) ||
               String(user.companyId) === String(companyForRequest?.id);
      });

      if (targetUser && !requestItem.userId) {
        requestItem.userId = targetUser.id;

        featuresForPackage(requestItem.packageName).forEach((feature) => {
          window.Auth?.unlockFeature?.(targetUser.id, feature);
        });
      }

      if (targetUser && window.Notifications?.addNotification) {
        window.Notifications.addNotification(targetUser.id, {
          type: "premium_approved",
          title: "Premium talebiniz onaylandı",
          message: `${requestItem.packageName} paketi aktive edildi. Artık ilgili özelliklere erişebilirsiniz.`,
          createdAt: new Date().toISOString()
        });
      }
    }

    log("premium.approve", {
      type: "Premium",
      id,
      reviewStatus: "checked"
    });

    window.MockData.save();

    return {
      ok: true
    };
  });
},
    
   rejectPremium(id, reason = "") {
  return withFallback(`/api/admin/premium-requests/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason })
  }, () => {
    const requestItem = window.MockData.premiumRequests.find((item) => {
      return String(item.id) === String(id);
    });

    if (requestItem) {
      requestItem.status = "Reddedildi";
      requestItem.reviewStatus = "checked";
      requestItem.rejectReason = reason;
      requestItem.rejectedAt = new Date().toISOString();

      const targetUser = window.MockData.users.find((user) => {
        return String(user.id) === String(requestItem.userId) ||
               String(user.companyId) === String(requestItem.companyId);
      });

      if (targetUser && window.Notifications?.addNotification) {
        window.Notifications.addNotification(targetUser.id, {
          type: "premium_rejected",
          title: "Premium talebiniz reddedildi",
          message: reason || `${requestItem.packageName} talebiniz şu anda onaylanamadı.`,
          createdAt: new Date().toISOString()
        });
      }
    }

    log("premium.reject", {
      type: "Premium",
      id,
      reason,
      reviewStatus: "checked"
    });

    window.MockData.save();

    return {
      ok: true
    };
  });
},
    groups() {
      return withFallback("/api/admin/groups", {}, () => window.MockData.groups);
    },
    createGroup(payload) {
      return withFallback("/api/admin/groups", {
        method: "POST",
        body: JSON.stringify(payload)
      }, () => {
        const group = { id: `grp-${Date.now()}`, turnover: 0, debt: 0, riskScore: 55, ...payload };
        window.MockData.groups.unshift(group);
        log("company.group_create", { type: "CRUD", group: group.name });
        window.MockData.save();
        return group;
      });
    },
    myCompany() {
      return withFallback("/api/companies/me", {}, () => {
        const user = JSON.parse(window.localStorage.getItem("authUser") || "null");
        if (user?.companyId === "pending-demo") {
          return {
            id: "pending-demo",
            name: "Onay Bekleyen Demo Ltd.",
            taxNo: "9988776655",
            tradeRegistryNo: "IST-NEW-001",
            contactName: user.name,
            phone: "+90 555 000 00 00",
            email: user.email,
            address: "İstanbul",
            approvalStatus: "Bekliyor",
            packageName: "Standart"
          };
        }
        const company = window.MockData.companies.find((item) => item.id === user?.companyId) || window.MockData.companies[0];
        return { ...company, approvalStatus: "Onaylandı", packageName: "Standart" };
      });
    },
    updateMyCompany(payload) {
      return withFallback("/api/companies/me", {
        method: "PUT",
        body: JSON.stringify(payload)
      }, () => {
        const user = JSON.parse(window.localStorage.getItem("authUser") || "null");
        const index = window.MockData.companies.findIndex((item) => item.id === user?.companyId);
        if (index >= 0) window.MockData.companies[index] = { ...window.MockData.companies[index], ...payload };
        window.MockData.pendingCompanies.unshift({
          id: `upd-${Date.now()}`,
          name: payload.name,
          contactName: payload.contactName,
          email: payload.email,
          taxNo: payload.taxNo,
          createdAt: new Date().toISOString(),
          status: "Güncelleme Bekliyor"
        });
        log("company.user_update_request", { type: "CRUD", company: payload.name });
        window.MockData.save();
        return { ok: true, approvalStatus: "Bekliyor" };
      });
    },
    userDashboard() {
  return withFallback("/api/user/dashboard", {}, () => {
    const user = JSON.parse(window.localStorage.getItem("authUser") || "null");

    const company = window.MockData.companies.find((item) => {
      return String(item.id) === String(user?.companyId);
    }) || window.MockData.companies[0];

    const savedKey = `mock-financial-data-${company?.id || "default"}`;
    let financial = window.MockData.financial;

    try {
      const saved = window.localStorage.getItem(savedKey);
      if (saved) {
        financial = {
          ...window.MockData.financial,
          ...JSON.parse(saved)
        };
      }
    } catch {
      financial = window.MockData.financial;
    }

    const pendingCollection = Array.isArray(financial.pendingCollections)
      ? financial.pendingCollections.reduce((sum, row) => sum + Number(row.amount || 0), 0)
      : 0;

    const bankBalance = Array.isArray(financial.banks)
      ? financial.banks.reduce((sum, row) => sum + Number(row.balance || 0), 0)
      : 0;

    const actionLabels = {
      "auth.login": "Giriş yapıldı",
      "financial.data_save": "Finansal rapor verileri güncellendi",
      "premium.request": "Premium talebi oluşturuldu",
      "premium.approve": "Premium talebi onaylandı",
      "premium.reject": "Premium talebi reddedildi",
      "company.user_update_request": "Firma bilgileri güncelleme talebi gönderildi",
      "notification.read_all": "Bildirimler okundu",
      "ai.financial_analysis": "AI finansal analiz oluşturuldu"
    };

    const userLogs = Array.isArray(window.MockData.logs)
      ? window.MockData.logs
          .filter((logItem) => {
            const sameUser = user?.email && String(logItem.user || "") === String(user.email);

            const detailCompanyId = logItem.detail?.companyId;
            const sameCompany = detailCompanyId && String(detailCompanyId) === String(company?.id);

            const detailCompanyName = logItem.detail?.company;
            const sameCompanyName = detailCompanyName && String(detailCompanyName) === String(company?.name);

            return sameUser || sameCompany || sameCompanyName;
          })
          .slice(0, 6)
          .map((logItem) => {
            const label = actionLabels[logItem.action] || logItem.action || "İşlem yapıldı";

            if (!logItem.createdAt) {
              return label;
            }

            try {
              const date = new Date(logItem.createdAt);

              const formattedDate = new Intl.DateTimeFormat("tr-TR", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
              }).format(date);

              return `${label} · ${formattedDate}`;
            } catch {
              return label;
            }
          })
      : [];

    const activities = userLogs.length
      ? userLogs
      : [
          "Henüz işlem bulunmuyor",
          "Finansal rapor verisi güncellendiğinde burada görünecek",
          "Premium talebi gönderildiğinde burada listelenecek"
        ];

    return {
      company,
      activePackage: user?.unlockedFeatures?.length ? "Premium" : "Standart",
      pendingCollection,
      bankBalance,
      lastReportAt: new Date().toISOString(),
      activities
    };
  });
},
    requestPremium(payload) {
  return withFallback("/api/premium/request", {
    method: "POST",
    body: JSON.stringify(payload)
  }, () => {
    const user = JSON.parse(window.localStorage.getItem("authUser") || "null");

    const company = window.MockData.companies.find((item) => {
      return String(item.id) === String(user?.companyId);
    }) || window.MockData.companies[0];

    const packageItem = window.MockData.premiumPackages.find((item) => {
      return String(item.id) === String(payload.packageId);
    }) || window.MockData.premiumPackages[0];

    const requestItem = {
      id: `pr-${Date.now()}`,
      userId: user?.id,
      companyId: company?.id,
      packageId: packageItem?.id,
      user: user?.name || "Firma Yetkilisi",
      company: company?.name || "Firma",
      packageName: packageItem?.name || "Premium Paket",
      requestedAt: new Date().toISOString(),
      status: "Bekliyor",
      reviewStatus: "unchecked"
    };

    window.MockData.premiumRequests.unshift(requestItem);

    window.MockData.notifications.unshift({
      id: `ntf-${Date.now()}`,
      userId: user?.id,
      type: "premium",
      title: "Premium talebiniz alındı",
      message: `${requestItem.packageName} talebiniz admin onayına gönderildi.`,
      createdAt: new Date().toISOString(),
      read: false
    });

    log("premium.request", {
      type: "Premium",
      packageId: payload.packageId,
      company: requestItem.company,
      reviewStatus: "unchecked"
    });

    window.MockData.save();
    window.dispatchEvent(new CustomEvent("notificationschange"));

    return {
      ok: true,
      request: requestItem
    };
  });
},
    notifications() {
      return withFallback("/api/notifications", {}, () => window.MockData.notifications);
    },
    markNotificationsRead() {
      return withFallback("/api/notifications/read-all", { method: "PUT" }, () => {
        window.MockData.notifications.forEach((item) => { item.read = true; });
        log("notification.read_all", { type: "CRUD" });
        window.MockData.save();
        window.dispatchEvent(new CustomEvent("notificationschange"));
        return { ok: true };
      });
    },
    logs(params = {}) {
      return withFallback(`/api/admin/logs?${new URLSearchParams(params).toString()}`, {}, () => {
        const systemLogs = JSON.parse(window.localStorage.getItem("systemLogs") || "[]");
        let rows = [...systemLogs, ...window.MockData.logs];
        if (params.type) rows = rows.filter((row) => row.type === params.type);
        if (params.user) rows = rows.filter((row) => String(row.user).toLocaleLowerCase("tr-TR").includes(params.user.toLocaleLowerCase("tr-TR")));
        if (params.search) rows = rows.filter((row) => JSON.stringify(row).toLocaleLowerCase("tr-TR").includes(params.search.toLocaleLowerCase("tr-TR")));
        if (params.dateFrom) rows = rows.filter((row) => row.createdAt.slice(0, 10) >= params.dateFrom);
        if (params.dateTo) rows = rows.filter((row) => row.createdAt.slice(0, 10) <= params.dateTo);
        return rows;
      });
    },
    log
  };

  window.Api = Api;
})();
