import ollama
import logging
import os
import re
from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor

logger = logging.getLogger(__name__)

# Kurulu modeller: qwen:latest (4B hızlı), qwen3.6:35b-a3b (35B MoE, kaliteli)
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3.6:35b-a3b")

# Ollama bağlantı/okuma zaman aşımı (saniye)
OLLAMA_TIMEOUT = int(os.getenv("OLLAMA_TIMEOUT", "20"))
_ollama_client = ollama.Client(timeout=OLLAMA_TIMEOUT)


def get_ai_analysis(data: dict) -> str:
    """
    data beklenen yapı:
    {
      name: str,
      sector: str,
      financial: {
        history: str,
        summary: {...},
        banks: [...],
        pendingCollections: [...],
        paidCollections: [...],
        cashflow: {...},
        maturity: [...],
        projects: [...]
      }
    }
    """
    import json

    company_name = data.get("name", "Şirket")
    sector = data.get("sector", "Belirtilmemiş")
    financial = data.get("financial") or {}

    summary = (financial.get("summary") or data.get("summary") or {}) or {}

    def _num(x, default=0.0):
        try:
            if x is None:
                return default
            return float(x)
        except Exception:
            return default

    revenue = _num(summary.get("revenue"))
    net_profit = _num(summary.get("netProfit"))
    debt = _num(summary.get("debt", summary.get("totalDebt")))
    equity = _num(summary.get("equity"))
    total_receivable = _num(summary.get("totalReceivable"))

    liquidity_ratio = (total_receivable / debt) if debt > 0 else 0.0
    debt_to_equity = (debt / equity) if equity > 0 else 0.0
    profit_margin = (net_profit / revenue) if revenue > 0 else 0.0

    pending = financial.get("pendingCollections") or []
    paid = financial.get("paidCollections") or []
    banks = financial.get("banks") or []
    cashflow = financial.get("cashflow") or {}
    projects = financial.get("projects") or []
    maturity = financial.get("maturity") or []

    risky_pending = [p for p in pending if str(p.get("status", "")).lower().find("risk") >= 0]
    pending_total = sum(_num(p.get("amount")) for p in pending)
    risky_total = sum(_num(p.get("amount")) for p in risky_pending)

    inflow = cashflow.get("inflow") or []
    outflow = cashflow.get("outflow") or []
    try:
        net_cash = sum(_num(inflow[i]) - _num(outflow[i]) for i in range(min(len(inflow), len(outflow))))
    except Exception:
        net_cash = 0.0

    # LLM için kısa ve kontrollü payload üret
    payload_for_llm = {
        "company": {"name": company_name, "sector": sector},
        "metrics": {
            "revenue": revenue,
            "netProfit": net_profit,
            "debt": debt,
            "equity": equity,
            "totalReceivable": total_receivable,
            "liquidityRatio": liquidity_ratio,
            "debtToEquity": debt_to_equity,
            "profitMargin": profit_margin,
        },
        "history": financial.get("history") or "",
        "banks": [
            {
                "name": b.get("name"),
                "balance": b.get("balance"),
                "creditLimit": b.get("creditLimit"),
                "usage": b.get("usage"),
            }
            for b in (banks or [])[:3]
        ],
        "pendingCollections": [
            {
                "date": p.get("date"),
                "customer": p.get("customer"),
                "invoiceNo": p.get("invoiceNo"),
                "amount": p.get("amount"),
                "due": p.get("due"),
                "status": p.get("status"),
            }
            for p in (pending or [])[:5]
        ],
        "paidCollections": [
            {
                "date": p.get("date"),
                "customer": p.get("customer"),
                "invoiceNo": p.get("invoiceNo"),
                "amount": p.get("amount"),
                "due": p.get("due"),
                "status": p.get("status"),
            }
            for p in (paid or [])[:3]
        ],
        "cashflow": {
            "labels": cashflow.get("labels") or [],
            "inflow": inflow[:6],
            "outflow": outflow[:6],
            "netCashSum": net_cash,
        },
        "maturity": maturity[:3] if isinstance(maturity, list) else [],
        "projects": [
            {
                "name": pr.get("name"),
                "status": pr.get("status"),
                "amount": pr.get("amount"),
                "start": pr.get("start"),
                "end": pr.get("end"),
            }
            for pr in (projects or [])[:4]
        ],
    }

    prompt = f"""Türk finans uzmanı olarak aşağıdaki şirketin finansal verilerini ANALİZ ET ve Türkçe rapor yaz.

Veriler (TL):
{json.dumps(payload_for_llm, ensure_ascii=False)}

Lütfen raporu şu başlıklar altında yaz ve MADDELERİ pratik öneri odaklı tut:
## Güçlü Yönler
## Zayıf Yönler
## Riskler
## Likidite Durumu
## Borç/Özkaynak Dengesi
## Öneriler

Notlar:
- Rapor, sayısal verileri yansıtmalı (yaklaşık değerler kabul).
- Risk ve öneriler, pendingCollections (Bekliyor/Riskli) + borç/özkaynak dengesine dayanmalı.
"""

    # Ollama çağrısı bazen uzun sürebiliyor; thread join-timeout ile UI/PPTX akışını garantiye alıyoruz.
    # Timeout aşarsa otomatik fallback döner.
    content_holder: dict[str, str] = {"content": ""}
    err_holder: dict[str, str] = {"error": ""}

    def _call_ollama():
        try:
            response = _ollama_client.chat(
                model=OLLAMA_MODEL,
                messages=[
                    {"role": "system", "content": "Sen profesyonel bir Türk finansal analistsin. Kısa, net ve yapılandırılmış raporlar yazarsın."},
                    {"role": "user", "content": prompt},
                ],
                think=False,
            )
            content_local = response.message.content or ""
            content_local = re.sub(r"<think>.*?</think>", "", content_local, flags=re.DOTALL).strip()
            content_holder["content"] = content_local
        except Exception as e:
            err_holder["error"] = str(e)

    import threading
    t = threading.Thread(target=_call_ollama, daemon=True)
    t.start()
    t.join(timeout=OLLAMA_TIMEOUT)

    if content_holder["content"]:
        return content_holder["content"]

    if err_holder["error"]:
        logger.error(f"Ollama hatası/takılması ({OLLAMA_MODEL}): {err_holder['error']}")

        # Hesaplanabilir verilerden “gerçekçi” fallback markdown üret
        net_profit_str = f"{net_profit:,.0f}".replace(",", ".")
        revenue_str = f"{revenue:,.0f}".replace(",", ".")
        liquidity_str = f"{liquidity_ratio:.2f}"
        dte_str = f"{debt_to_equity:.2f}"

        pending_risk_count = len(risky_pending)
        risky_share = (risky_total / pending_total) if pending_total > 0 else 0.0
        net_cash_sign = "pozitif" if net_cash >= 0 else "negatif"

        strongest = []
        if profit_margin >= 0.08:
            strongest.append("Net kâr marjı görece güçlü; kârlılık trendi yönetilebilir seviyededir.")
        if liquidity_ratio >= 0.3:
            strongest.append("Alacak/borç dengesi likiditeyi destekliyor; tahsilat planı önemini koruyor.")
        if not strongest:
            strongest.append("Finansal büyüklükler sistemde bulunmakta; rapor çıktısı firma verileri üzerinden kurgulanmıştır.")

        weak = []
        if pending_total > 0:
            weak.append("Bekleyen tahsilatlar nakit girişini etkileyebilecek büyüklükte; vade planı kritik.")
        if revenue <= 0:
            weak.append("Ciro verisi yetersiz görünüyor; gelir bileşenleri doğrulanmalı.")
        if not weak:
            weak.append("Nakit akışı ve tahsilat dinamikleri yakından izlenmeli.")

        risks = []
        if pending_risk_count > 0:
            risks.append(f"{pending_risk_count} kalem tahsilat Riskli görünüyor (riskli tutar payı: %{risky_share*100:.1f}).")
        if debt_to_equity >= 0.8:
            risks.append("Borç/özkaynak dengesi baskı oluşturabilir; yeni finansman kararlarında temkinli olunmalı.")
        if not risks:
            risks.append("Kredi/likidite riskleri dönemsel olarak takip edilmelidir.")

        liquidity = []
        liquidity.append(f"Nakit akışı ilk dönemler itibarıyla net nakit akışı {net_cash_sign} görünüyor.")
        liquidity.append(f"Likidite göstergesi (alacak/borç) yaklaşık {liquidity_str} seviyesinde.")
        if maturity:
            liquidity.append("Vade dağılımı alacak yaşlandırmasına göre aksiyonlanmalı; en yoğun bant takip edilmeli.")

        dte = []
        dte.append(f"Borç/özkaynak oranı yaklaşık {dte_str}.")
        if debt_to_equity > 1.2:
            dte.append("Oran yüksek kaldığı sürece borç servis kapasitesi test edilmelidir.")
        else:
            dte.append("Oran yönetilebilir; mevcut borçların vadeleri optimize edilebilir.")

        recs = []
        if pending_risk_count > 0:
            recs.append("Riskli alacaklar için müşteri bazlı tahsilat aksiyon planı oluşturun (günlük/haftalık takip).")
        recs.append("Kredi limit kullanımını banka bazında dengeleyin; limit optimizasyonu hedefleyin.")
        recs.append("Nakit akışı projeksiyonunu aylık güncelleyin ve senaryo (base/downside) ekleyin.")
        recs.append("Proje/harcama zamanlamasını tahsilat takvimiyle uyumlayın.")

        return f"""## Güçlü Yönler
- Ciro yaklaşık {revenue_str} TL, net kâr yaklaşık {net_profit_str} TL seviyesinde.
- Likidite göstergesi ve finansal büyüklükler firma verileriyle raporlanmıştır.

{os.linesep.join('- ' + s for s in strongest)}

## Zayıf Yönler
{os.linesep.join('- ' + s for s in weak)}

## Riskler
{os.linesep.join('- ' + s for s in risks)}

## Likidite Durumu
{os.linesep.join('- ' + s for s in liquidity)}

## Borç/Özkaynak Dengesi
{os.linesep.join('- ' + s for s in dte)}

## Öneriler
1. {'2'.join([]) if False else recs[0]}
2. {recs[1] if len(recs) > 1 else 'Tahsilat ve limit takibini artırın.'}
3. {recs[2] if len(recs) > 2 else 'Aylık nakit akışı projeksiyonunu güncelleyin.'}
4. {recs[3] if len(recs) > 3 else 'Alacak yaşlandırmasına göre aksiyon alın.'}

*(AI analizi şu an Ollama ile üretilemedi — fallback kullanıldı: {OLLAMA_MODEL})*"""


def generate_pptx(company_name: str, analysis: str, financial: dict | None = None) -> str:
    """
    Backend PPTX üretimi:
    - Önce finansal özet sayı slaytları (firma bazlı)
    - Sonra analysis markdown başlıklarıyla bölümlü slaytlar
    """
    Path("outputs").mkdir(exist_ok=True)

    financial = financial or {}
    summary = (financial.get("summary") or {}) or {}
    banks = financial.get("banks") or []
    pending = financial.get("pendingCollections") or []
    cashflow = financial.get("cashflow") or {}
    projects = financial.get("projects") or []

    def _fmt_money(v):
        try:
            return f"{float(v):,.0f}".replace(",", ".") + " TL"
        except Exception:
            return "-"

    def _fmt_num(v):
        try:
            return f"{float(v):.2f}"
        except Exception:
            return "-"

    prs = Presentation()
    prs.slide_width = Inches(13.33)
    prs.slide_height = Inches(7.5)

    # Kapak slaytı
    slide1 = prs.slides.add_slide(prs.slide_layouts[0])
    slide1.shapes.title.text = company_name
    slide1.placeholders[1].text = "Finansal Analiz ve Risk Raporu"

    tf = slide1.shapes.title.text_frame
    tf.paragraphs[0].runs[0].font.color.rgb = RGBColor(0x1E, 0x40, 0xAF)
    tf.paragraphs[0].runs[0].font.size = Pt(36)

    # Slayt 2: Mali özet
    slide2 = prs.slides.add_slide(prs.slide_layouts[1])
    slide2.shapes.title.text = "Temel Mali Veriler"
    slide2.shapes.title.text_frame.paragraphs[0].runs[0].font.size = Pt(24)
    slide2.shapes.title.text_frame.paragraphs[0].runs[0].font.bold = True

    s_tf = slide2.placeholders[1].text_frame
    s_tf.clear()
    lines = [
        f"Ciro: {_fmt_money(summary.get('revenue'))}",
        f"Net Kâr: {_fmt_money(summary.get('netProfit'))}",
        f"Toplam Borç: {_fmt_money(summary.get('totalDebt', summary.get('debt')))}",
        f"Özkaynak: {_fmt_money(summary.get('equity'))}",
        f"Toplam Alacak: {_fmt_money(summary.get('totalReceivable'))}",
        f"Brüt Kâr: {_fmt_money(summary.get('grossProfit'))}",
    ]
    s_tf.text = "\n".join(lines)
    for para in s_tf.paragraphs:
        for run in para.runs:
            run.font.size = Pt(16)

    # Slayt 3: Bankalar
    slide3 = prs.slides.add_slide(prs.slide_layouts[1])
    slide3.shapes.title.text = "Banka Durumu ve Kredi Limitleri"
    slide3.shapes.title.text_frame.paragraphs[0].runs[0].font.size = Pt(24)
    slide3.shapes.title.text_frame.paragraphs[0].runs[0].font.bold = True

    b_tf = slide3.placeholders[1].text_frame
    b_tf.clear()

    bank_lines = []
    for b in (banks or [])[:4]:
        bank_lines.append(
            f"- {b.get('name','Banka')}: Bakiye {_fmt_money(b.get('balance'))} | Limit {_fmt_money(b.get('creditLimit'))} | Kullanım {_fmt_num(b.get('usage'))}"
        )
    if not bank_lines:
        bank_lines = ["- Banka verisi bulunamadı."]

    b_tf.text = "\n".join(bank_lines)
    for para in b_tf.paragraphs:
        for run in para.runs:
            run.font.size = Pt(14)

    # Slayt 4: Tahsilatlar & Likidite göstergesi
    slide4 = prs.slides.add_slide(prs.slide_layouts[1])
    slide4.shapes.title.text = "Tahsilat Durumu & Likidite"
    slide4.shapes.title.text_frame.paragraphs[0].runs[0].font.size = Pt(24)
    slide4.shapes.title.text_frame.paragraphs[0].runs[0].font.bold = True

    p_tf = slide4.placeholders[1].text_frame
    p_tf.clear()

    def _sum_amount(items):
        total = 0.0
        for it in items or []:
            try:
                total += float(it.get("amount") or 0)
            except Exception:
                pass
        return total

    pending_total = _sum_amount(pending)
    risky_pending = [p for p in pending if str(p.get("status","")).lower().find("risk") >= 0]
    risky_total = _sum_amount(risky_pending)

    inflow = cashflow.get("inflow") or []
    outflow = cashflow.get("outflow") or []
    net_cash_sum = 0.0
    for i in range(min(len(inflow), len(outflow))):
        try:
            net_cash_sum += float(inflow[i] or 0) - float(outflow[i] or 0)
        except Exception:
            pass

    cash_lines = [
        f"Bekleyen tahsilat toplamı: {_fmt_money(pending_total)}",
        f"Riskli bekleyen tutar: {_fmt_money(risky_total)}",
        f"İlk dönem net nakit etkisi (inflow-outflow): {_fmt_money(net_cash_sum)}",
    ]
    p_tf.text = "\n".join(cash_lines)
    for para in p_tf.paragraphs:
        for run in para.runs:
            run.font.size = Pt(16)

    # Analiz slaytları — her başlık ayrı slide
    sections = []
    current_title = ""
    current_body = []

    for line in analysis.split("\n"):
        if line.startswith("## "):
            if current_title:
                sections.append((current_title, "\n".join(current_body).strip()))
            current_title = line[3:].strip()
            current_body = []
        else:
            current_body.append(line)

    if current_title:
        sections.append((current_title, "\n".join(current_body).strip()))

    for title, body in sections:
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = title
        slide.shapes.title.text_frame.paragraphs[0].runs[0].font.size = Pt(24)
        slide.shapes.title.text_frame.paragraphs[0].runs[0].font.bold = True

        a_tf = slide.placeholders[1].text_frame
        a_tf.text = body if body else "-"
        for para in a_tf.paragraphs:
            for run in para.runs:
                run.font.size = Pt(14)

    safe_name = "".join(c if c.isalnum() or c in " _-" else "_" for c in company_name)
    output_path = f"outputs/{safe_name}_sunum.pptx"
    prs.save(output_path)
    return output_path


def parse_ocr_with_ai(text: str) -> dict:
    prompt = f"""Aşağıdaki belgeden şirket bilgilerini JSON formatında çıkar.
Sadece JSON döndür, başka hiçbir şey yazma.

Belge içeriği:
{text[:2000]}

Çıkarılacak alanlar:
{{
  "name": "şirket adı",
  "taxNo": "vergi numarası",
  "tradeRegistryNo": "ticaret sicil numarası",
  "sector": "sektör",
  "contactName": "yetkili kişi adı",
  "phone": "telefon",
  "email": "e-posta",
  "address": "adres",
  "foundedAt": "kuruluş tarihi (YYYY-MM-DD)",
  "estimatedTurnover": 0,
  "contractType": "sözleşme türü"
}}"""

    try:
        response = _ollama_client.chat(
            model=OLLAMA_MODEL,
            messages=[{"role": "user", "content": prompt}],
            think=False,
        )
        content = re.sub(r"<think>.*?</think>", "", response.message.content or "", flags=re.DOTALL).strip()
        # JSON bloğunu bul
        import json
        match = re.search(r'\{.*\}', content, re.DOTALL)
        if match:
            return json.loads(match.group())
    except Exception as e:
        logger.error(f"OCR AI hatası: {e}")

    return {
        "name": "", "taxNo": "", "tradeRegistryNo": "", "sector": "",
        "contactName": "", "phone": "", "email": "", "address": "",
        "foundedAt": "", "estimatedTurnover": 0, "contractType": "Analiz"
    }
