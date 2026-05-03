(function () {
  function money(value) {
    const number = Number(value || 0);

    if (window.Utils?.formatCurrency) {
      return window.Utils.formatCurrency(number);
    }

    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: "TRY",
      maximumFractionDigits: 0
    }).format(number);
  }

  function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function safeText(value, fallback = "-") {
    if (value === null || value === undefined || value === "") return fallback;
    return String(value);
  }

  function safeSlug(value) {
    const raw = safeText(value, "firma").toLowerCase();

    return raw
      .replaceAll("ı", "i")
      .replaceAll("ğ", "g")
      .replaceAll("ü", "u")
      .replaceAll("ş", "s")
      .replaceAll("ö", "o")
      .replaceAll("ç", "c")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "firma";
  }

  function normalizeCompany(company, financial) {
    const summary = financial?.summary || {};
    const banks = Array.isArray(financial?.banks) ? financial.banks : [];

    const revenue = safeNumber(summary.revenue || company?.actualTurnover || company?.estimatedTurnover, 0);
    const netProfit = safeNumber(summary.netProfit, 0);
    const totalDebt = safeNumber(summary.totalDebt || summary.debt, 0);
    const equity = safeNumber(summary.equity, 0);
    const totalReceivable = safeNumber(summary.totalReceivable, 0);

    return {
      name: safeText(company?.name, "Firma"),
      annualRevenue: revenue,
      netProfit,
      totalDebt,
      equity,
      banks: banks.map((bank) => ({
        name: safeText(bank.name, "Banka"),
        balance: safeNumber(bank.balance, 0),
        limit: safeNumber(bank.creditLimit || bank.limit, 0),
        used: safeNumber(bank.usage || bank.used, 0)
      })),
      liquidityRatio: totalDebt > 0 ? totalReceivable / totalDebt : 1.5,
      profitMargin: revenue > 0 ? netProfit / revenue : 0.15,
      leverageRatio: equity > 0 ? totalDebt / equity : 0.4,
      aiSummary: `${safeText(company?.name, "Firma")} genel olarak izlenebilir ve dengeli bir finansal görünüme sahiptir. Likidite, banka limitleri ve borç/özkaynak dengesi düzenli takip edilmelidir.`
    };
  }

  function addHeader(pptx, slide, title) {
    slide.addText(title, {
      x: 0.55,
      y: 0.35,
      w: 12.1,
      h: 0.45,
      fontSize: 26,
      bold: true,
      color: "1E3A46"
    });

    slide.addShape(pptx.ShapeType.rect, {
      x: 0.55,
      y: 0.95,
      w: 12.1,
      h: 0.03,
      fill: { color: "2DBE8E" },
      line: { color: "2DBE8E", transparency: 100 }
    });
  }

  async function generateRealPPTX(company, financial) {
    const PptxCtor =
  window.pptxgenjs ||
  window.pptxgen ||
  window.PptxGenJS;

    if (!PptxCtor) {
      throw new Error("PptxGenJS yüklenemedi.");
    }

    const companyData = normalizeCompany(company, financial);
    const pptx = new PptxCtor();

    pptx.layout = "LAYOUT_WIDE";
    pptx.author = "Pro Sicht";
    pptx.subject = "Finansal Durum Raporu";
    pptx.title = `${companyData.name} Finansal Durum Raporu`;
    pptx.company = "Pro Sicht";
    pptx.lang = "tr-TR";

    pptx.theme = {
      headFontFace: "Arial",
      bodyFontFace: "Arial",
      lang: "tr-TR"
    };

    const slide1 = pptx.addSlide();
    slide1.background = { color: "1E3A46" };

    slide1.addText(companyData.name, {
      x: 1,
      y: 2.35,
      w: 11.3,
      h: 0.75,
      fontSize: 42,
      bold: true,
      color: "FFFFFF",
      align: "center",
      fit: "shrink"
    });

    slide1.addText("Finansal Durum Raporu", {
      x: 1,
      y: 3.35,
      w: 11.3,
      h: 0.4,
      fontSize: 20,
      color: "2DBE8E",
      align: "center"
    });

    slide1.addText(new Date().toLocaleDateString("tr-TR"), {
      x: 1,
      y: 4.2,
      w: 11.3,
      h: 0.3,
      fontSize: 13,
      color: "D7E4E8",
      align: "center"
    });

    const slide2 = pptx.addSlide();
    addHeader(pptx, slide2, "Mali Veriler");

    slide2.addTable([
      [
        { text: "Kalem", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Tutar", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } }
      ],
      ["Yıllık Ciro", money(companyData.annualRevenue)],
      ["Net Kâr", money(companyData.netProfit)],
      ["Toplam Borç", money(companyData.totalDebt)],
      ["Özkaynak", money(companyData.equity)]
    ], {
      x: 0.75,
      y: 1.35,
      w: 11.8,
      fontSize: 14,
      border: { type: "solid", color: "D8E1E4", pt: 1 },
      margin: 0.08
    });

    const slide3 = pptx.addSlide();
    addHeader(pptx, slide3, "Banka Durumu ve Kredi Limitleri");

    const bankRows = [
      [
        { text: "Banka", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Bakiye", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Limit", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Kullanım", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } }
      ]
    ];

    const banks = companyData.banks.length
      ? companyData.banks
      : [{ name: "Demo Banka", balance: 0, limit: 0, used: 0 }];

    banks.slice(0, 6).forEach((bank) => {
      bankRows.push([
        safeText(bank.name, "Banka"),
        money(bank.balance),
        money(bank.limit),
        money(bank.used)
      ]);
    });

    slide3.addTable(bankRows, {
      x: 0.65,
      y: 1.35,
      w: 12,
      fontSize: 11,
      border: { type: "solid", color: "D8E1E4", pt: 1 },
      margin: 0.06
    });

    const slide4 = pptx.addSlide();
    addHeader(pptx, slide4, "Finansal Rasyolar");

    slide4.addTable([
      [
        { text: "Rasyo", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Değer", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } },
        { text: "Yorum", options: { bold: true, fill: { color: "2DBE8E" }, color: "FFFFFF" } }
      ],
      ["Likidite Oranı", companyData.liquidityRatio.toFixed(2), "İzlenebilir"],
      ["Kârlılık", `${(companyData.profitMargin * 100).toFixed(1)}%`, "Takip edilmeli"],
      ["Kaldıraç Oranı", companyData.leverageRatio.toFixed(2), "Kontrol altında"]
    ], {
      x: 0.75,
      y: 1.35,
      w: 11.8,
      fontSize: 14,
      border: { type: "solid", color: "D8E1E4", pt: 1 },
      margin: 0.08
    });

    const slide5 = pptx.addSlide();
    addHeader(pptx, slide5, "Mali Yapı Özeti ve Trendler");

    slide5.addText(
      "• Son 12 ayda ciro ve tahsilat ritmi takip edilmektedir.\n" +
      "• Operasyonel kârlılık karar destek açısından izlenmelidir.\n" +
      "• Borç/özkaynak dengesi düzenli banka limiti takibi gerektirir.\n" +
      "• Nakit akışı ve alacak yaşlandırması periyodik olarak kontrol edilmelidir.",
      {
        x: 0.9,
        y: 1.45,
        w: 11.2,
        h: 3.8,
        fontSize: 18,
        color: "4A4A4A",
        fit: "shrink",
        breakLine: false
      }
    );

    const slide6 = pptx.addSlide();
    addHeader(pptx, slide6, "AI Finansal Analizi - Özet");

    slide6.addText(companyData.aiSummary, {
      x: 0.9,
      y: 1.45,
      w: 11.2,
      h: 3.2,
      fontSize: 16,
      color: "4A4A4A",
      valign: "top",
      fit: "shrink"
    });

    slide6.addText("AI destekli ön değerlendirme çıktısıdır.", {
      x: 0.9,
      y: 5.85,
      w: 11.2,
      h: 0.3,
      fontSize: 12,
      italic: true,
      color: "2DBE8E",
      align: "right"
    });

    await pptx.writeFile({
      fileName: `${safeSlug(companyData.name)}-on-sunum.pptx`
    });
  }

  window.PptxGenerator = {
    generateRealPPTX
  };
})();