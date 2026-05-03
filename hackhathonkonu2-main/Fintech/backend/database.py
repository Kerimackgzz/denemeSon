from sqlalchemy import create_engine, Column, Integer, String, Float, JSON, ForeignKey
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timezone

DATABASE_URL = "sqlite:///./fintech.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    password = Column(String)
    name = Column(String)
    role = Column(String, index=True)  # "admin" or "user"
    company_id = Column(String, nullable=True, index=True)
    approval_status = Column(String, default="approved", index=True)  # "approved" | "pending" | "rejected"
    unlocked_features = Column(JSON, default=list)


class Company(Base):
    __tablename__ = "companies"
    id = Column(String, primary_key=True)
    name = Column(String, index=True)
    tax_no = Column(String, unique=True, index=True)
    trade_registry_no = Column(String, nullable=True)
    sector = Column(String, nullable=True)
    contact_name = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    address = Column(String, nullable=True)
    group = Column(String, nullable=True)
    contract_type = Column(String, nullable=True)
    contract_value = Column(Float, nullable=True)
    contract_start = Column(String, nullable=True)
    contract_end = Column(String, nullable=True)
    status = Column(String, default="Aktif", index=True)
    score = Column(Integer, default=65)
    estimated_turnover = Column(Float, nullable=True)
    actual_turnover = Column(Float, nullable=True)
    founded_at = Column(String, nullable=True)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat())

    # ---- Financial per-company persistence (JSON) ----
    # Ana amaç: firma bazında farklı finansal özet verilerinin saklanması.
    # SQLite tarafında bu alanlar TEXT olarak tutulur; SQLAlchemy JSON ile serialize/deserialize eder.
    financial_summary = Column(JSON, nullable=True)       # {"summary": {...}, "monthlyData": [...], "bankExposure": [...]}
    business_activities = Column(JSON, nullable=True)     # {"history": "...", "term": "...", "paymentTerm": "...", "tradeLimit": ...}
    history = Column(String, nullable=True)               # Faaliyet alanı & tarihçe (UI textarea)
    banks = Column(JSON, nullable=True)                  # Banka listesi
    pending_collections = Column(JSON, nullable=True)    # Bekleyen tahsilatlar
    paid_collections = Column(JSON, nullable=True)       # Yapılan tahsilatlar
    cashflow = Column(JSON, nullable=True)               # {"labels": [...], "inflow": [...], "outflow": [...]}
    debts_receivables = Column(JSON, nullable=True)      # {"maturity": [...], "totalDebt": ..., "totalReceivable": ...}
    projects = Column(JSON, nullable=True)              # [{name,status,amount,start,end}]


class PendingCompany(Base):
    __tablename__ = "pending_companies"
    id = Column(String, primary_key=True)
    name = Column(String)
    contact_name = Column(String)
    email = Column(String)
    tax_no = Column(String, nullable=True)
    status = Column(String, default="Bekliyor")
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat())


class Group(Base):
    __tablename__ = "groups"
    id = Column(String, primary_key=True)
    name = Column(String)
    company_count = Column(Integer, default=0)
    turnover = Column(Float, default=0)
    debt = Column(Float, default=0)
    risk_score = Column(Integer, default=55)


class FinancialReport(Base):
    __tablename__ = "financial_reports"
    id = Column(Integer, primary_key=True, autoincrement=True)
    company_id = Column(String, ForeignKey("companies.id"), index=True)
    ai_analysis = Column(String, nullable=True)
    raw_data = Column(JSON, nullable=True)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat())


class Contract(Base):
    __tablename__ = "contracts"
    id = Column(String, primary_key=True)
    company = Column(String, index=True)
    type = Column(String)
    start = Column(String)
    end = Column(String)
    value = Column(Float)
    status = Column(String, index=True)


class Subscription(Base):
    __tablename__ = "subscriptions"
    id = Column(String, primary_key=True)
    company = Column(String, index=True)
    plan = Column(String)
    price = Column(Float)
    next_payment = Column(String)
    status = Column(String, index=True)


class FinancialProcess(Base):
    __tablename__ = "financial_process"
    id = Column(String, primary_key=True)
    company = Column(String, index=True)
    amount = Column(Float)
    type = Column(String)
    status = Column(String, index=True)
    paid_at = Column(String)


class PremiumRequest(Base):
    __tablename__ = "premium_requests"
    id = Column(String, primary_key=True)
    company = Column(String, index=True)
    contact = Column(String)
    user_id = Column(String, nullable=True, index=True)
    user_email = Column(String, nullable=True, index=True)
    company_id = Column(String, nullable=True, index=True)
    package_id = Column(String, nullable=True)
    package_name = Column(String, nullable=True)
    source = Column(String, nullable=True)
    requested_at = Column(String, index=True)
    status = Column(String, default="Bekliyor", index=True)
    reason = Column(String, nullable=True)


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(String, primary_key=True)
    user_id = Column(String, nullable=True, index=True)
    role = Column(String, nullable=True, index=True)
    type = Column(String, default="system", index=True)
    title = Column(String)
    message = Column(String)
    read = Column(Integer, default=0, index=True)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat(), index=True)


class Log(Base):
    __tablename__ = "logs"
    id = Column(String, primary_key=True)
    action = Column(String, index=True)
    type = Column(String, index=True)
    status = Column(String, default="success", index=True)
    detail = Column(JSON, nullable=True)
    user = Column(String, index=True)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat(), index=True)


class UserSession(Base):
    __tablename__ = "user_sessions"
    token = Column(String, primary_key=True)
    user_data = Column(JSON, nullable=False)
    created_at = Column(String, default=lambda: datetime.now(timezone.utc).isoformat())


def seed_data(db):
    if db.query(User).first():
        return

    db.add_all([
        User(id=1, email="admin@prosicht.com", password="admin123", name="Admin", role="admin"),
        User(id=2, email="user@firma.com", password="user123", name="Kullanıcı", role="user", company_id="cmp-001"),
    ])

    def _mk_company_financial(company: Company, idx: int) -> dict:
        rev = company.actual_turnover or company.estimated_turnover or 50_000_000
        # Firma bazında küçük sapmalar (aynı oranlar her firmada birebir olmasın)
        profit = rev * (0.075 + (idx * 0.004))
        debt = rev * (0.23 + (idx * 0.01))
        equity = rev * (0.18 + (idx * 0.005))
        cash_flow = profit * 0.6

        # Bankalar: isim/bakiye/usage/spark değerleri idx'e göre farklılaşsın
        bank_multipliers = [
            (0.42 + idx * 0.01, 0.28 + idx * 0.008, [32, 35, 34, 39, 44, 42]),
            (0.35 + idx * 0.006, 0.20 + idx * 0.006, [25, 27, 31, 28, 34, 36]),
            (0.31 + idx * 0.004, 0.18 + idx * 0.004, [18, 21, 19, 23, 22, 27]),
        ]
        bank_names = [
            ("Garanti BBVA", "TR12 0006 2000"),
            ("İş Bankası", "TR44 0006 4000"),
            ("Akbank", "TR98 0004 6000"),
        ]
        banks = []
        for i, (limit_factor, usage_factor, spark) in enumerate(bank_multipliers):
            limit = debt * limit_factor
            used = debt * usage_factor
            balance = rev * (0.010 + idx * 0.0015) * (1.0 - i * 0.15)
            banks.append({
                "name": bank_names[i][0],
                "accountNo": bank_names[i][1],
                "balance": balance,
                "creditLimit": limit,
                "usage": used,
                "spark": spark,
            })

        receivable = rev * (0.17 + idx * 0.004)
        summary = {
            "revenue": rev,
            "netProfit": profit,
            "debt": debt,
            "equity": equity,
            "cashFlow": cash_flow,
            # UI/rapor tarafının beklediği ek alanlar:
            "assets": rev * (0.80 + idx * 0.005),
            "liabilities": debt,
            "totalDebt": debt,
            "totalReceivable": receivable,
            "grossProfit": rev * (0.21 + idx * 0.005),
        }

        cashflow = {
            "labels": ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
            "inflow": [5.6 + i * 0.15 + idx * 0.12 for i in range(12)],
            "outflow": [4.7 + i * 0.12 + idx * 0.10 for i in range(12)],
        }

        pending_collections = [
            {"date": "2026-05-12", "customer": f"ABC Ticaret Ltd. (Şube-{idx+1})", "invoiceNo": f"F-1001-{idx}",
             "amount": rev * (0.011 + idx * 0.001), "due": f"2026-06-1{idx}", "status": "Bekliyor" if idx != 1 else "Riskli"},
            {"date": "2026-05-18", "customer": f"Delta Üretim A.Ş. (Seri-{idx+1})", "invoiceNo": f"F-1002-{idx}",
             "amount": rev * (0.008 + idx * 0.0007), "due": f"2026-06-2{idx}", "status": "Riskli" if idx == 0 else "Bekliyor"},
        ]

        paid_collections = [
            {"date": "2026-05-02", "customer": f"Mert Lojistik (Alım-{idx+1})", "invoiceNo": f"F-0933-{idx}",
             "amount": rev * (0.007 + idx * 0.0005), "due": "2026-05-02", "status": "Odendi"},
            {"date": "2026-05-09", "customer": f"Kuzey Market (Plan-{idx+1})", "invoiceNo": f"F-0950-{idx}",
             "amount": rev * (0.005 + idx * 0.0004), "due": "2026-05-09", "status": "Odendi"},
        ]

        maturity = [
            {"label": "0-30 gün", "debt": debt * 0.20 + idx * 0.005 * debt, "receivable": receivable * 0.33},
            {"label": "31-60 gün", "debt": debt * 0.32, "receivable": receivable * 0.29 + idx * 0.001 * receivable},
            {"label": "61+ gün", "debt": debt * 0.48 - idx * 0.002 * debt, "receivable": receivable * 0.38},
        ]

        projects = [
            {"name": f"ERP entegrasyonu (Faz {idx+1})", "status": "Devam", "amount": rev * (0.016 + idx * 0.001),
             "start": "2026-02-01", "end": "2026-08-30"},
            {"name": f"İhracat kapasite artışı (Dönem {idx+1})", "status": "Devam" if idx != 2 else "Bitti",
             "amount": rev * (0.022 + idx * 0.0012),
             "start": "2026-03-15", "end": "2026-11-30"},
            {"name": f"Kredi limit optimizasyonu (Rev {idx+1})", "status": "Bitti" if idx == 1 else "Devam",
             "amount": rev * (0.006 + idx * 0.0003),
             "start": "2025-11-01", "end": "2026-01-30"},
        ]

        monthly_data = [
            {"month": m, "revenue": rev / 12 * (0.9 + i * 0.02 + idx * 0.01), "expense": rev / 12 * (0.75 + idx * 0.005)}
            for i, m in enumerate(["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"])
        ]

        bank_exposure = [
            {"bank": banks[0]["name"], "limit": banks[0]["creditLimit"], "used": banks[0]["usage"]},
            {"bank": banks[1]["name"], "limit": banks[1]["creditLimit"], "used": banks[1]["usage"]},
            {"bank": banks[2]["name"], "limit": banks[2]["creditLimit"], "used": banks[2]["usage"]},
        ]

        history = f"{company.name}, ihracat odaklı büyüyen bir müşteri portföyüne ve dönemsel üretim kapasitesi yatırımlarına sahiptir. " \
                   f"{'Tedarik zinciri optimizasyonu' if idx == 0 else ('kredi limit optimizasyonu' if idx == 1 else 'likidite tamponu güçlendirme')} " \
                   f"odaklı ilerlemektedir."

        return {
            "history": history,
            "business_activities": {
                "term": f"{40 + idx * 5} gün",
                "paymentTerm": f"{30 + idx*5}% peşin, {70 - idx*5}% teslim sonrası",
                "tradeLimit": int(7_500_000 + idx * 1_200_000),
            },
            "financial_summary": {
                "summary": summary,
                "monthlyData": monthly_data,
                "bankExposure": bank_exposure,
            },
            "banks": banks,
            "pending_collections": pending_collections,
            "paid_collections": paid_collections,
            "cashflow": cashflow,
            "debts_receivables": {"maturity": maturity, "totalDebt": debt, "totalReceivable": receivable},
            "projects": projects,
        }

    # Önce şirketleri kur, sonra finansal alanları setle (helper idx’e göre farklılaştırır)
    cmp1 = Company(id="cmp-001", name="Yıldız Holding A.Ş.", tax_no="1234567890",
                sector="Gıda", contact_name="Ahmet Yıldız", phone="+90 212 555 01 01",
                email="ahmet@yildiz.com", address="Levent, İstanbul", group="Grup A",
                contract_type="Danışmanlık", contract_value=1200000,
                contract_start="2025-01-01", contract_end="2026-07-01",
                status="Aktif", score=82, estimated_turnover=500000000,
                actual_turnover=480000000, founded_at="2001-03-15")
    cmp2 = Company(id="cmp-002", name="Tekno Yazılım Ltd.", tax_no="9876543210",
                sector="Teknoloji", contact_name="Zeynep Kaya", phone="+90 216 555 02 02",
                email="zeynep@tekno.com", address="Ataşehir, İstanbul", group="Grup B",
                contract_type="Analiz", contract_value=850000,
                contract_start="2025-03-01", contract_end="2026-03-01",
                status="Aktif", score=74, estimated_turnover=120000000,
                actual_turnover=115000000, founded_at="2015-07-22")
    cmp3 = Company(id="cmp-003", name="Güneş Enerji A.Ş.", tax_no="5555666677",
                sector="Enerji", contact_name="Mehmet Güneş", phone="+90 312 555 03 03",
                email="mehmet@gunes.com", address="Çankaya, Ankara", group="Grup A",
                contract_type="Danışmanlık", contract_value=2100000,
                contract_start="2024-06-01", contract_end="2025-06-01",
                status="Pasif", score=61, estimated_turnover=350000000,
                actual_turnover=320000000, founded_at="2010-11-05")

    db.add_all([cmp1, cmp2, cmp3])
    for idx, cmp in enumerate([cmp1, cmp2, cmp3]):
        fin = _mk_company_financial(cmp, idx)
        cmp.history = fin["history"]
        cmp.business_activities = fin["business_activities"]
        cmp.financial_summary = fin["financial_summary"]
        cmp.banks = fin["banks"]
        cmp.pending_collections = fin["pending_collections"]
        cmp.paid_collections = fin["paid_collections"]
        cmp.cashflow = fin["cashflow"]
        cmp.debts_receivables = fin["debts_receivables"]
        cmp.projects = fin["projects"]

    db.add_all([
        Group(id="grp-001", name="Grup A", company_count=2, turnover=800000000, debt=120000000, risk_score=45),
        Group(id="grp-002", name="Grup B", company_count=1, turnover=115000000, debt=20000000, risk_score=60),
    ])

    db.add_all([
        Contract(id="con-001", company="Yıldız Holding A.Ş.", type="Danışmanlık",
                 start="2025-01-01", end="2026-07-01", value=1200000, status="Aktif"),
        Contract(id="con-002", company="Tekno Yazılım Ltd.", type="Analiz",
                 start="2025-03-01", end="2026-03-01", value=850000, status="Aktif"),
        Contract(id="con-003", company="Güneş Enerji A.Ş.", type="Danışmanlık",
                 start="2024-06-01", end="2025-06-01", value=2100000, status="Sona Erdi"),
    ])

    db.add_all([
        Subscription(id="sub-001", company="Yıldız Holding A.Ş.", plan="Premium",
                     price=15000, next_payment="2026-06-01", status="Aktif"),
        Subscription(id="sub-002", company="Tekno Yazılım Ltd.", plan="Standart",
                     price=8000, next_payment="2026-06-01", status="Aktif"),
    ])

    db.add_all([
        FinancialProcess(id="fp-001", company="Yıldız Holding A.Ş.", amount=100000,
                         type="Tahsilat", status="Tamamlandı", paid_at="2026-04-01"),
        FinancialProcess(id="fp-002", company="Tekno Yazılım Ltd.", amount=70833,
                         type="Tahsilat", status="Bekliyor", paid_at="2026-05-01"),
        FinancialProcess(id="fp-003", company="Güneş Enerji A.Ş.", amount=175000,
                         type="Tahsilat", status="Gecikmiş", paid_at="2026-03-01"),
    ])

    db.add_all([
        PremiumRequest(id="pr-001", company="Demo Firma A.Ş.", contact="Ali Veli",
                       requested_at="2026-04-15", status="Bekliyor"),
        PremiumRequest(id="pr-002", company="Başka Firma Ltd.", contact="Fatma Demir",
                       requested_at="2026-04-20", status="Bekliyor"),
    ])

    db.commit()
