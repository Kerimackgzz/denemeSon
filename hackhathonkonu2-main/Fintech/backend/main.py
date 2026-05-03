import uuid
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from sqlalchemy import String, cast, or_, text
from sqlalchemy.orm import Session

from database import (
    SessionLocal, engine, Base,
    User, Company, PendingCompany, Group, FinancialReport,
    Contract, Subscription, FinancialProcess, PremiumRequest, Notification, Log,
    UserSession,
    seed_data,
)
import services

# Dizinleri oluştur
Path("logs").mkdir(exist_ok=True)
Path("outputs").mkdir(exist_ok=True)

logging.basicConfig(
    filename="logs/api.log",
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

# Veritabanı tablolarını oluştur ve seed et
Base.metadata.create_all(bind=engine)


def ensure_demo_schema():
    """SQLite create_all yeni kolon eklemez; demo icin hafif migrasyon."""
    with engine.begin() as conn:
        # ---- premium_requests kolon migrasyonu ----
        existing = {row[1] for row in conn.execute(text("PRAGMA table_info(premium_requests)"))}
        for name, ddl in {
            "user_id": "ALTER TABLE premium_requests ADD COLUMN user_id VARCHAR",
            "user_email": "ALTER TABLE premium_requests ADD COLUMN user_email VARCHAR",
            "company_id": "ALTER TABLE premium_requests ADD COLUMN company_id VARCHAR",
            "package_id": "ALTER TABLE premium_requests ADD COLUMN package_id VARCHAR",
            "package_name": "ALTER TABLE premium_requests ADD COLUMN package_name VARCHAR",
            "source": "ALTER TABLE premium_requests ADD COLUMN source VARCHAR",
        }.items():
            if name not in existing:
                conn.execute(text(ddl))

        # ---- companies JSON/metadata kolon migrasyonu ----
        # SQLite JSON tipi desteklenmediğinden TEXT olarak ekliyoruz; SQLAlchemy JSON serialize/deserialize eder.
        company_existing = {row[1] for row in conn.execute(text("PRAGMA table_info(companies)"))}
        for name, ddl in {
            "financial_summary": "ALTER TABLE companies ADD COLUMN financial_summary TEXT",
            "business_activities": "ALTER TABLE companies ADD COLUMN business_activities TEXT",
            "history": "ALTER TABLE companies ADD COLUMN history TEXT",
            "banks": "ALTER TABLE companies ADD COLUMN banks TEXT",
            "pending_collections": "ALTER TABLE companies ADD COLUMN pending_collections TEXT",
            "paid_collections": "ALTER TABLE companies ADD COLUMN paid_collections TEXT",
            "cashflow": "ALTER TABLE companies ADD COLUMN cashflow TEXT",
            "debts_receivables": "ALTER TABLE companies ADD COLUMN debts_receivables TEXT",
            "projects": "ALTER TABLE companies ADD COLUMN projects TEXT",
        }.items():
            if name not in company_existing:
                conn.execute(text(ddl))

        # Index'ler
        for ddl in [
            "CREATE INDEX IF NOT EXISTS ix_companies_status ON companies(status)",
            "CREATE INDEX IF NOT EXISTS ix_companies_contract_type ON companies(contract_type)",
            "CREATE INDEX IF NOT EXISTS ix_companies_contract_end ON companies(contract_end)",
            "CREATE INDEX IF NOT EXISTS ix_companies_status_contract_end ON companies(status, contract_end)",
            "CREATE INDEX IF NOT EXISTS ix_financial_reports_company_id ON financial_reports(company_id)",
            "CREATE INDEX IF NOT EXISTS ix_financial_reports_company_created_at ON financial_reports(company_id, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_logs_type_created_at ON logs(type, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_logs_user ON logs(user)",
            "CREATE INDEX IF NOT EXISTS ix_logs_user_created_at ON logs(user, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_logs_created_at ON logs(created_at)",
            "CREATE INDEX IF NOT EXISTS ix_premium_requests_status ON premium_requests(status)",
            "CREATE INDEX IF NOT EXISTS ix_notifications_user_read ON notifications(user_id, read)",
            "CREATE INDEX IF NOT EXISTS ix_contracts_status_end ON contracts(status, end)",
            "CREATE INDEX IF NOT EXISTS ix_subscriptions_status_next_payment ON subscriptions(status, next_payment)",
            "CREATE INDEX IF NOT EXISTS ix_financial_process_status_paid_at ON financial_process(status, paid_at)",
            "CREATE INDEX IF NOT EXISTS ix_financial_process_company_paid_at ON financial_process(company, paid_at)",
        ]:
            conn.execute(text(ddl))


def ensure_demo_data(db: Session):
    if not db.query(User).filter(User.email == "pending@firma.com").first():
        db.add(User(id=3, email="pending@firma.com", password="user123",
                    name="Onay Bekleyen", role="user", company_id="pending-demo",
                    approval_status="pending", unlocked_features=[]))

    first_premium = db.query(PremiumRequest).filter(PremiumRequest.id == "pr-001").first()
    if first_premium and not first_premium.package_name:
        first_premium.package_id = "bundle"
        first_premium.package_name = "Premium Bundle"
        first_premium.user_id = "2"
        first_premium.user_email = "user@firma.com"
        first_premium.company_id = "cmp-001"
        first_premium.source = "seed"

    if not db.query(Notification).first():
        db.add_all([
            Notification(id="ntf-001", user_id="2", type="premium",
                         title="Premium talebiniz alindi",
                         message="Premium Bundle talebiniz admin onayina gonderildi.",
                         read=0, created_at="2026-05-02T12:10:00"),
            Notification(id="ntf-002", role="admin", type="premium",
                         title="Yeni premium talebi",
                         message="Demo Firma A.S. icin Premium Bundle talebi bekliyor.",
                         read=0, created_at="2026-05-02T12:11:00"),
        ])
    db.commit()


ensure_demo_schema()
with SessionLocal() as _db:
    seed_data(_db)
    ensure_demo_data(_db)

app = FastAPI(title="Fintech API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s", request.url.path)
    with SessionLocal() as db:
        add_log(db, "error.exception", "system", {
            "path": request.url.path,
            "method": request.method,
            "message": str(exc),
        }, "Hata", status="error")
    return JSONResponse(status_code=500, content={"detail": "Beklenmeyen bir hata olustu. Lutfen tekrar deneyin."})

# ---------- Auth ----------
security = HTTPBearer(auto_error=False)
# token -> user dict (bellek içi önbellek; DB'ye kalıcı olarak da yazılır)
_sessions: dict[str, dict] = {}

# Uygulama başladığında DB'deki mevcut oturumları belleğe yükle
with SessionLocal() as _startup_db:
    Base.metadata.create_all(bind=engine)
    for _s in _startup_db.query(UserSession).all():
        _sessions[_s.token] = _s.user_data


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if not credentials:
        raise HTTPException(status_code=401, detail="Token gerekli")
    user = _sessions.get(credentials.credentials)
    if not user:
        raise HTTPException(status_code=401, detail="Geçersiz veya süresi dolmuş token")
    return user


def require_role(*roles: str):
    def checker(current=Depends(get_current_user)):
        if current.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Bu islem icin yetkiniz yok")
        return current
    return checker


def require_approved_user(current=Depends(require_role("user"))):
    if current.get("approvalStatus") not in ("approved", "OnaylandÄ±", "Onaylandı"):
        raise HTTPException(status_code=403, detail="Firma onayi bekleniyor")
    return current


def add_log(db: Session, action: str, user_email: str, detail: dict = None, log_type: str = None, status: str = "success"):
    if log_type is None:
        if action.startswith("auth."): log_type = "Auth"
        elif action.startswith("ai."): log_type = "AI"
        elif "ocr" in action: log_type = "OCR"
        elif action.startswith("premium."): log_type = "Premium"
        elif action.startswith("error."): log_type = "Hata"
        else: log_type = "CRUD"

    db.add(Log(
        id=f"log-{uuid.uuid4().hex[:8]}",
        action=action,
        type=log_type,
        status=status,
        detail=detail or {},
        user=user_email,
        created_at=datetime.now(timezone.utc).isoformat(),
    ))
    db.commit()


# ===== AUTH =====

@app.post("/api/auth/login")
def login(payload: dict, db: Session = Depends(get_db)):
    email = payload.get("email", "").strip().lower()
    password = payload.get("password", "")

    user = db.query(User).filter(User.email == email).first()
    if not user or user.password != password:
        raise HTTPException(status_code=401, detail="E-posta veya şifre hatalı")

    token = f"tok-{uuid.uuid4().hex}"
    user_dict = {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "companyId": user.company_id,
        "approvalStatus": user.approval_status or "approved",
        "unlockedFeatures": user.unlocked_features or [],
    }
    _sessions[token] = user_dict
    # Kalıcı session: backend restart sonrası da geçerli kalır
    db.merge(UserSession(token=token, user_data=user_dict))
    db.commit()

    add_log(db, "auth.login", user.email, {"role": user.role})
    logger.info(f"Login: {user.email}")

    return {"token": token, "user": user_dict}


@app.get("/api/auth/me")
def get_me(current=Depends(get_current_user)):
    return current


@app.post("/api/auth/register")
def register(payload: dict, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.get("email")).first()
    if existing:
        raise HTTPException(status_code=400, detail="Bu e-posta zaten kayıtlı")

    pending = PendingCompany(
        id=f"pen-{uuid.uuid4().hex[:8]}",
        name=payload.get("companyName", ""),
        contact_name=payload.get("fullName", ""),
        email=payload.get("email", ""),
        tax_no=payload.get("taxNo", ""),
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(pending)
    db.commit()

    add_log(db, "auth.register", payload.get("email", "anonymous"),
            {"company": payload.get("companyName")})

    return {"ok": True, "status": "pending_approval"}


# ===== DASHBOARD =====

@app.get("/api/admin/dashboard")
def dashboard(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    companies = db.query(Company).all()
    contracts = db.query(Contract).all()
    active_contracts = sum(1 for c in contracts if c.status == "Aktif")
    expiring_soon = sum(1 for c in contracts if c.end and c.end <= "2026-08-01" and c.status == "Aktif")

    revenue_trend = [
        {"month": "Oca", "revenue": 720000}, {"month": "Şub", "revenue": 780000},
        {"month": "Mar", "revenue": 850000}, {"month": "Nis", "revenue": 910000},
        {"month": "May", "revenue": 960000}, {"month": "Haz", "revenue": 920000},
    ]
    contract_distribution = [
        {"label": "Danışmanlık", "value": sum(1 for c in contracts if c.type == "Danışmanlık")},
        {"label": "Analiz", "value": sum(1 for c in contracts if c.type == "Analiz")},
    ]
    recent_activities = db.query(Log).order_by(Log.created_at.desc()).limit(10).all()
    premium_requests = db.query(PremiumRequest).filter(PremiumRequest.status == "Bekliyor").all()
    pending_companies = db.query(PendingCompany).filter(PendingCompany.status == "Bekliyor").all()

    return {
        "kpis": {
            "totalCompanies": len(companies),
            "companyGrowth": 12,
            "activeContracts": active_contracts,
            "contractsExpiringSoon": expiring_soon,
            "pendingCollection": 4180000,
            "monthlyRevenue": 910000,
            "revenueTrend": 9,
        },
        "revenueTrend": revenue_trend,
        "contractDistribution": contract_distribution,
        "recentActivities": [
            {"id": r.id, "action": r.action, "type": r.type, "user": r.user, "createdAt": r.created_at, "time": r.created_at}
            for r in recent_activities
        ],
        "premiumRequests": [_pr_to_dict(p) for p in premium_requests],
        "pendingCompanies": [_pending_to_dict(p) for p in pending_companies],
    }


# ===== COMPANIES =====

def _company_to_dict(c: Company) -> dict:
    return {
        "id": c.id, "name": c.name, "taxNo": c.tax_no, "tradeRegistryNo": c.trade_registry_no,
        "sector": c.sector, "contactName": c.contact_name, "phone": c.phone, "email": c.email,
        "address": c.address, "group": c.group, "contractType": c.contract_type,
        "contractValue": c.contract_value, "contractStart": c.contract_start,
        "contractEnd": c.contract_end, "status": c.status, "score": c.score,
        "estimatedTurnover": c.estimated_turnover, "actualTurnover": c.actual_turnover,
        "foundedAt": c.founded_at, "createdAt": c.created_at,
    }


@app.get("/api/admin/companies")
def list_companies(
    search: Optional[str] = None,
    contractType: Optional[str] = None,
    status: Optional[str] = None,
    contractEndFrom: Optional[str] = None,
    contractEndTo: Optional[str] = None,
    page: int = 1,
    db: Session = Depends(get_db),
    _=Depends(require_role("admin")),
):
    q = db.query(Company)
    if search:
        kw = search.strip().lower()
        q = q.filter(
            (Company.name.ilike(f"%{kw}%")) |
            (Company.tax_no.ilike(f"%{kw}%")) |
            (Company.contact_name.ilike(f"%{kw}%"))
        )
    if contractType:
        q = q.filter(Company.contract_type == contractType)
    if status:
        q = q.filter(Company.status == status)
    if contractEndFrom:
        q = q.filter(Company.contract_end >= contractEndFrom)
    if contractEndTo:
        q = q.filter(Company.contract_end <= contractEndTo)

    total = q.count()
    page_size = 10
    rows = q.offset((page - 1) * page_size).limit(page_size).all()

    return {"rows": [_company_to_dict(c) for c in rows], "total": total, "page": page, "pageSize": page_size}


@app.get("/api/admin/companies/{company_id}")
def get_company(company_id: str, db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    c = db.query(Company).filter(Company.id == company_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")
    return _company_to_dict(c)


@app.post("/api/admin/companies")
def create_company(payload: dict, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    company = Company(
        id=f"cmp-{uuid.uuid4().hex[:8]}",
        name=payload.get("name", ""),
        tax_no=payload.get("taxNo", ""),
        trade_registry_no=payload.get("tradeRegistryNo"),
        sector=payload.get("sector"),
        contact_name=payload.get("contactName"),
        phone=payload.get("phone"),
        email=payload.get("email"),
        address=payload.get("address"),
        group=payload.get("group"),
        contract_type=payload.get("contractType"),
        contract_value=payload.get("contractValue"),
        contract_start=payload.get("contractStart"),
        contract_end=payload.get("contractEnd"),
        status=payload.get("status", "Aktif"),
        score=payload.get("score", 65),
        estimated_turnover=payload.get("estimatedTurnover"),
        actual_turnover=payload.get("actualTurnover"),
        founded_at=payload.get("foundedAt"),
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(company)
    db.commit()
    add_log(db, "company.create", current["email"], {"company": company.name})
    return _company_to_dict(company)


@app.put("/api/admin/companies/{company_id}")
def update_company(company_id: str, payload: dict, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    c = db.query(Company).filter(Company.id == company_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")

    field_map = {
        "name": "name", "taxNo": "tax_no", "tradeRegistryNo": "trade_registry_no",
        "sector": "sector", "contactName": "contact_name", "phone": "phone",
        "email": "email", "address": "address", "group": "group",
        "contractType": "contract_type", "contractValue": "contract_value",
        "contractStart": "contract_start", "contractEnd": "contract_end",
        "status": "status", "score": "score",
        "estimatedTurnover": "estimated_turnover", "actualTurnover": "actual_turnover",
        "foundedAt": "founded_at",
    }
    for js_key, db_col in field_map.items():
        if js_key in payload:
            setattr(c, db_col, payload[js_key])

    db.commit()
    add_log(db, "company.update", current["email"], {"id": company_id, "fields": list(payload.keys())})
    return _company_to_dict(c)


@app.delete("/api/admin/companies/{company_id}")
def delete_company(company_id: str, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    c = db.query(Company).filter(Company.id == company_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")
    db.delete(c)
    db.commit()
    add_log(db, "company.delete", current["email"], {"id": company_id})
    return {"ok": True}


# ===== PENDING COMPANIES =====

def _pending_to_dict(p: PendingCompany) -> dict:
    return {"id": p.id, "name": p.name, "contactName": p.contact_name,
            "email": p.email, "taxNo": p.tax_no, "status": p.status, "createdAt": p.created_at}


@app.get("/api/admin/pending-companies")
def list_pending(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    rows = db.query(PendingCompany).all()
    return [_pending_to_dict(p) for p in rows]


@app.post("/api/admin/pending-companies/{pending_id}/approve")
def approve_company(pending_id: str, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    p = db.query(PendingCompany).filter(PendingCompany.id == pending_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Bulunamadi")
    p.status = "Onaylandi"
    user = db.query(User).filter(User.email == p.email).first()
    company = db.query(Company).filter(Company.tax_no == p.tax_no).first() if p.tax_no else None
    if not company:
        company = Company(
            id=f"cmp-{uuid.uuid4().hex[:8]}",
            name=p.name,
            tax_no=p.tax_no or f"demo{uuid.uuid4().hex[:6]}",
            contact_name=p.contact_name,
            email=p.email,
            status="Aktif",
            contract_type="Rapor",
            score=65,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        db.add(company)
    if user:
        user.company_id = company.id
        user.approval_status = "approved"
        for session_user in _sessions.values():
            if session_user.get("email") == user.email:
                session_user["companyId"] = company.id
                session_user["approvalStatus"] = "approved"
    db.commit()
    add_log(db, "company.approve", current["email"], {"id": pending_id, "company": p.name})
    return {"ok": True}


@app.post("/api/admin/pending-companies/{pending_id}/reject")
def reject_company(pending_id: str, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    p = db.query(PendingCompany).filter(PendingCompany.id == pending_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Bulunamadı")
    p.status = "Reddedildi"
    db.commit()
    add_log(db, "company.reject", current["email"], {"id": pending_id})
    return {"ok": True}


# ===== GROUPS =====

def _group_to_dict(g: Group) -> dict:
    return {"id": g.id, "name": g.name, "companyCount": g.company_count,
            "turnover": g.turnover, "debt": g.debt, "riskScore": g.risk_score}


@app.get("/api/admin/groups")
def list_groups(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    return [_group_to_dict(g) for g in db.query(Group).all()]


@app.post("/api/admin/groups")
def create_group(payload: dict, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    g = Group(
        id=f"grp-{uuid.uuid4().hex[:8]}",
        name=payload.get("name", ""),
        company_count=0, turnover=0, debt=0, risk_score=55,
    )
    db.add(g)
    db.commit()
    add_log(db, "company.group_create", current["email"], {"group": g.name})
    return _group_to_dict(g)


# ===== FINANCIAL =====

def _mock_financial(company: Company) -> dict:
    rev = company.actual_turnover or 50000000
    profit = rev * 0.08
    debt = rev * 0.25
    equity = rev * 0.19
    return {
        "summary": {
            "revenue": rev, "netProfit": profit, "debt": debt,
            "equity": equity, "cashFlow": profit * 0.6,
        },
        "monthlyData": [
            {"month": m, "revenue": rev / 12 * (0.9 + i * 0.02), "expense": rev / 12 * 0.75}
            for i, m in enumerate(["Oca", "Şub", "Mar", "Nis", "May", "Haz",
                                    "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"])
        ],
        "bankExposure": [
            {"bank": "Ziraat Bankası", "limit": debt * 0.4, "used": debt * 0.3},
            {"bank": "İş Bankası", "limit": debt * 0.35, "used": debt * 0.25},
            {"bank": "Garanti BBVA", "limit": debt * 0.25, "used": debt * 0.2},
        ],
    }


def _financial_payload(company: Company) -> dict:
    """
    Firma bazlı verileri Company kolonlarından oku.
    Eğer kolonlar boşsa legacy mock üret ve çağrı yapanın UI'ı çalışsın diye return et.
    """
    # ---- Stored (kalıcı) veri ----
    if company.financial_summary and company.banks and company.cashflow:
        try:
            financial_summary = company.financial_summary or {}
            summary = financial_summary.get("summary") or {}

            return {
                "history": company.history or "",
                "businessActivities": company.business_activities or {},
                "term": (company.business_activities or {}).get("term", "45 gün"),
                "paymentTerm": (company.business_activities or {}).get("paymentTerm", "30% peşin, 70% teslim sonrası"),
                "tradeLimit": (company.business_activities or {}).get("tradeLimit", 8500000),

                "summary": {
                    # UI'nın beklediği alanlar
                    "assets": summary.get("assets", summary.get("equity", 0) * 1.2),
                    "liabilities": summary.get("liabilities", summary.get("debt", 0)),
                    "revenue": summary.get("revenue", 0),
                    "grossProfit": summary.get("grossProfit", 0),
                    "netProfit": summary.get("netProfit", 0),
                    "equity": summary.get("equity", 0),
                    "debt": summary.get("debt", 0),
                    "totalDebt": summary.get("totalDebt", summary.get("debt", 0)),
                    "totalReceivable": summary.get("totalReceivable", 0),
                },

                "banks": company.banks or [],
                "pendingCollections": company.pending_collections or [],
                "paidCollections": company.paid_collections or [],
                "cashflow": company.cashflow or {},

                "maturity": (company.debts_receivables or {}).get("maturity", []),
                "projects": company.projects or [],

                "bankExposure": (financial_summary.get("bankExposure") or []),
            }
        except Exception:
            # JSON formatı beklenmeyense fallback'a düş
            pass

    # ---- Legacy fallback mock ----
    base = _mock_financial(company)
    rev = company.actual_turnover or 50000000
    debt = base["summary"]["debt"]
    receivable = rev * 0.18

    banks = [
        {"name": "Garanti BBVA", "accountNo": "TR12 0006 2000", "balance": rev * 0.018, "creditLimit": debt * 0.42, "usage": debt * 0.28, "spark": [32, 35, 34, 39, 44, 42]},
        {"name": "Is Bankasi", "accountNo": "TR44 0006 4000", "balance": rev * 0.012, "creditLimit": debt * 0.35, "usage": debt * 0.20, "spark": [25, 27, 31, 28, 34, 36]},
        {"name": "Akbank", "accountNo": "TR98 0004 6000", "balance": rev * 0.009, "creditLimit": debt * 0.30, "usage": debt * 0.18, "spark": [18, 21, 19, 23, 22, 27]},
    ]

    base["summary"].update({
        "assets": rev * 0.82,
        "liabilities": debt,
        "totalDebt": debt,
        "totalReceivable": receivable,
        "grossProfit": rev * 0.22,
    })

    base.update({
        "history": company.history or "Şirketin faaliyetleri dönemsel olarak istikrarlı nakit akışı ile desteklenmektedir.",
        "term": (company.business_activities or {}).get("term", "45 gün"),
        "paymentTerm": (company.business_activities or {}).get("paymentTerm", "30% peşin, 70% teslim sonrası"),
        "tradeLimit": (company.business_activities or {}).get("tradeLimit", 8500000),

        "banks": banks,
        "pendingCollections": [
            {"date": "2026-05-12", "customer": "ABC Ticaret Ltd.", "invoiceNo": "F-1001", "amount": rev * 0.012, "due": "2026-06-15", "status": "Bekliyor"},
            {"date": "2026-05-18", "customer": "Delta Uretim A.S.", "invoiceNo": "F-1002", "amount": rev * 0.009, "due": "2026-06-22", "status": "Riskli"},
        ],
        "paidCollections": [
            {"date": "2026-05-02", "customer": "Mert Lojistik", "invoiceNo": "F-0933", "amount": rev * 0.008, "due": "2026-05-02", "status": "Odendi"},
            {"date": "2026-05-09", "customer": "Kuzey Market", "invoiceNo": "F-0950", "amount": rev * 0.006, "due": "2026-05-09", "status": "Odendi"},
        ],
        "cashflow": {
            "labels": ["Oca", "Sub", "Mar", "Nis", "May", "Haz", "Tem", "Agu", "Eyl", "Eki", "Kas", "Ara"],
            "inflow": [5.8, 6.1, 6.4, 6.9, 7.2, 7.0, 7.3, 7.6, 7.9, 8.1, 8.2, 8.5],
            "outflow": [4.9, 5.3, 5.5, 5.8, 6.0, 6.1, 6.2, 6.4, 6.6, 6.7, 6.9, 7.0],
        },
        "maturity": [
            {"label": "0-30 gun", "debt": debt * 0.22, "receivable": receivable * 0.35},
            {"label": "31-60 gun", "debt": debt * 0.31, "receivable": receivable * 0.30},
            {"label": "61+ gun", "debt": debt * 0.47, "receivable": receivable * 0.35},
        ],
        "projects": [
            {"name": "ERP entegrasyonu", "status": "Devam", "amount": rev * 0.018, "start": "2026-02-01", "end": "2026-08-30"},
            {"name": "Ihracat kapasite artisi", "status": "Devam", "amount": rev * 0.024, "start": "2026-03-15", "end": "2026-11-30"},
            {"name": "Kredi limit optimizasyonu", "status": "Bitti", "amount": rev * 0.006, "start": "2025-11-01", "end": "2026-01-30"},
        ],
        "bankExposure": [{"bank": b["name"], "limit": b["creditLimit"], "used": b["usage"]} for b in banks],
    })
    return base


def _money_number(value, default=0.0):
    if value is None or value == "":
        return default
    if isinstance(value, (int, float)):
        return float(value)
    cleaned = (
        str(value)
        .replace("₺", "")
        .replace("TL", "")
        .replace("tl", "")
        .replace(" ", "")
    )
    if "," in cleaned and "." in cleaned:
        cleaned = cleaned.replace(".", "").replace(",", ".")
    elif "," in cleaned:
        cleaned = cleaned.replace(",", ".")
    elif cleaned.count(".") > 1:
        cleaned = cleaned.replace(".", "")
    cleaned = "".join(ch for ch in cleaned if ch.isdigit() or ch in ".-")
    try:
        return float(cleaned) if cleaned else default
    except Exception:
        return default


def _as_dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _as_list(value) -> list:
    return value if isinstance(value, list) else []


def _merge_financial_payload(company: Company, payload: dict) -> dict:
    current = _financial_payload(company)
    incoming = payload or {}

    summary = {
        **_as_dict(current.get("summary")),
        **_as_dict(incoming.get("summary")),
    }
    for key in [
        "assets", "liabilities", "revenue", "grossProfit", "netProfit",
        "equity", "debt", "totalDebt", "totalReceivable", "cashFlow",
    ]:
        if key in summary:
            summary[key] = _money_number(summary.get(key))

    history = incoming.get("history", current.get("history") or "")
    term = incoming.get("term", current.get("term") or "")
    payment_term = incoming.get("paymentTerm", current.get("paymentTerm") or "")
    trade_limit = _money_number(incoming.get("tradeLimit", current.get("tradeLimit")))

    banks = incoming["banks"] if "banks" in incoming else current.get("banks", [])
    pending = incoming["pendingCollections"] if "pendingCollections" in incoming else current.get("pendingCollections", [])
    paid = incoming["paidCollections"] if "paidCollections" in incoming else current.get("paidCollections", [])
    cashflow = incoming["cashflow"] if "cashflow" in incoming else current.get("cashflow", {})
    maturity = incoming["maturity"] if "maturity" in incoming else current.get("maturity", [])
    projects = incoming["projects"] if "projects" in incoming else current.get("projects", [])

    normalized_banks = []
    for bank in _as_list(banks):
        if not isinstance(bank, dict):
            continue
        normalized_banks.append({
            **bank,
            "balance": _money_number(bank.get("balance")),
            "creditLimit": _money_number(bank.get("creditLimit")),
            "usage": _money_number(bank.get("usage")),
        })

    def normalize_collections(rows):
        normalized = []
        for row in _as_list(rows):
            if not isinstance(row, dict):
                continue
            normalized.append({**row, "amount": _money_number(row.get("amount"))})
        return normalized

    normalized_maturity = []
    for row in _as_list(maturity):
        if not isinstance(row, dict):
            continue
        normalized_maturity.append({
            **row,
            "debt": _money_number(row.get("debt")),
            "receivable": _money_number(row.get("receivable")),
        })

    normalized_projects = []
    for project in _as_list(projects):
        if not isinstance(project, dict):
            continue
        normalized_projects.append({**project, "amount": _money_number(project.get("amount"))})

    bank_exposure = incoming.get("bankExposure") or [
        {"bank": b.get("name"), "limit": b.get("creditLimit"), "used": b.get("usage")}
        for b in normalized_banks
    ]

    return {
        **current,
        **incoming,
        "history": history,
        "businessActivities": {
            **_as_dict(current.get("businessActivities")),
            **_as_dict(incoming.get("businessActivities")),
            "history": history,
            "term": term,
            "paymentTerm": payment_term,
            "tradeLimit": trade_limit,
        },
        "term": term,
        "paymentTerm": payment_term,
        "tradeLimit": trade_limit,
        "summary": summary,
        "banks": normalized_banks,
        "pendingCollections": normalize_collections(pending),
        "paidCollections": normalize_collections(paid),
        "cashflow": _as_dict(cashflow),
        "maturity": normalized_maturity,
        "projects": normalized_projects,
        "bankExposure": _as_list(bank_exposure),
    }


@app.get("/api/admin/financial-report/{company_id}")
def financial_report(company_id: str, db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")
    return _financial_payload(company)


@app.put("/api/admin/financial-data/{company_id}")
def save_financial_data(company_id: str, payload: dict, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Åirket bulunamadÄ±")

    merged = _merge_financial_payload(company, payload or {})
    summary = _as_dict(merged.get("summary"))

    company.financial_summary = {
        "summary": summary,
        "monthlyData": merged.get("monthlyData") or [],
        "bankExposure": merged.get("bankExposure") or [],
    }
    company.business_activities = merged.get("businessActivities") or {}
    company.history = merged.get("history") or ""
    company.banks = merged.get("banks") or []
    company.pending_collections = merged.get("pendingCollections") or []
    company.paid_collections = merged.get("paidCollections") or []
    company.cashflow = merged.get("cashflow") or {}
    company.debts_receivables = {
        "maturity": merged.get("maturity") or [],
        "totalDebt": summary.get("totalDebt", summary.get("debt", 0)),
        "totalReceivable": summary.get("totalReceivable", 0),
    }
    company.projects = merged.get("projects") or []

    db.commit()
    db.refresh(company)

    add_log(db, "financial.data_save", current["email"], {
        "companyId": company_id,
        "sections": [
            key for key in [
                "summary", "banks", "pendingCollections", "paidCollections",
                "cashflow", "maturity", "projects", "history",
            ] if key in (payload or {})
        ],
    }, "CRUD")

    return _financial_payload(company)


@app.get("/api/admin/financial-status/{company_id}")
def financial_status(company_id: str, db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")
    return _financial_payload(company)


@app.get("/api/admin/investments/{company_id}")
def investments(company_id: str, db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    company = db.query(Company).filter(Company.id == company_id).first()
    rev = float(company.actual_turnover) if company and company.actual_turnover else 50000000
    health_score = 86 if rev >= 10000000 else 76 if rev >= 5000000 else 68 if rev >= 1000000 else 58
    risk_score = max(28, min(88, 100 - health_score + 34))
    return {
        "riskScore": risk_score,
        "healthScore": health_score,
        "active": [
            {"name": "Makine Parkı Yenileme", "amount": rev * 0.05, "marketValue": round(rev * 0.058), "returnRate": 16.5, "spark": [42, 46, 49, 53, 58, 64]},
            {"name": "Dijital Dönüşüm", "amount": rev * 0.03, "marketValue": round(rev * 0.034), "returnRate": 13.3, "spark": [38, 40, 43, 47, 50, 54]},
            {"name": "Depo Genişleme", "amount": rev * 0.04, "marketValue": round(rev * 0.044), "returnRate": 10.0, "spark": [40, 41, 43, 44, 46, 48]},
        ],
        "planned": [
            {"name": "Yeni Üretim Hattı", "budget": round(rev * 0.06), "expectedReturn": 14, "quarter": "Q2"},
            {"name": "Bölgesel Büyüme Planı", "budget": round(rev * 0.04), "expectedReturn": 18, "quarter": "Q3"},
            {"name": "Finansal Otomasyon", "budget": round(rev * 0.025), "expectedReturn": 11, "quarter": "Q4"},
        ],
        "sector": {"labels": ["Teknoloji", "Üretim", "Likidite", "Operasyon"], "values": [35, 25, 22, 18]},
        "geography": {"labels": ["Marmara", "İç Anadolu", "Ege", "Akdeniz"], "values": [42, 24, 19, 15]},
    }


# ===== CONTRACTS & SUBSCRIPTIONS =====

@app.get("/api/admin/contracts")
def list_contracts(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    rows = db.query(Contract).all()
    return [{"id": c.id, "company": c.company, "type": c.type, "start": c.start,
             "end": c.end, "renewal": c.end, "value": c.value, "status": c.status} for c in rows]


@app.get("/api/admin/subscriptions")
def list_subscriptions(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    rows = db.query(Subscription).all()
    return [{"id": s.id, "company": s.company, "plan": s.plan,
             "packageName": s.plan, "price": s.price, "monthlyFee": s.price,
             "nextPayment": s.next_payment, "nextInvoice": s.next_payment,
             "status": s.status, "billingStatus": "Ödendi" if s.status == "Aktif" else s.status} for s in rows]


# ===== FINANCIAL PROCESS =====

@app.get("/api/admin/financial-process")
def financial_process(
    status: Optional[str] = None,
    company: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(require_role("admin")),
):
    q = db.query(FinancialProcess)
    if status:
        q = q.filter(FinancialProcess.status == status)
    if company:
        q = q.filter(FinancialProcess.company.ilike(f"%{company}%"))
    if dateFrom:
        q = q.filter(FinancialProcess.paid_at >= dateFrom)
    if dateTo:
        q = q.filter(FinancialProcess.paid_at <= dateTo)

    rows = q.all()
    return [{"id": r.id, "company": r.company, "payer": r.company, "item": r.type,
             "amount": r.amount, "type": r.type,
             "status": "Ödendi" if r.status in ("Tamamlandı", "TamamlandÄ±") else ("Gecikti" if "Gecik" in r.status else r.status),
             "paidAt": r.paid_at,
             "delayDays": 9 if "Gecik" in r.status else 0} for r in rows]


# ===== PREMIUM REQUESTS =====

PREMIUM_PACKAGES = [
    {"id": "basic-ai", "name": "Temel Analiz", "price": "499 TL/ay", "content": "AI destekli otomatik finansal analiz raporu", "features": ["AI finansal analiz", "Markdown rapor", "PDF ciktisi"], "popular": False},
    {"id": "expert", "name": "Uzman Gorusu", "price": "899 TL/ay", "content": "Yorumlu finansal oneri raporu", "features": ["Uzman yorumu", "Risk notlari", "Aksiyon listesi"], "popular": False},
    {"id": "bundle", "name": "Premium Bundle", "price": "1499 TL/ay", "content": "AI Analiz + Uzman Gorusu + On Sunum", "features": ["AI Analiz", "Uzman Gorusu", "On Sunum", "Premium destek"], "popular": True},
]


def _features_for_package(package_id: str, package_name: str = "") -> list[str]:
    if package_id == "bundle" or "Bundle" in package_name:
        return ["all_premium", "ai_analysis", "expert_opinion", "presentation"]
    if package_id == "expert" or "Uzman" in package_name:
        return ["expert_opinion"]
    return ["ai_analysis"]


def _pr_to_dict(p: PremiumRequest) -> dict:
    return {
        "id": p.id, "company": p.company, "companyId": p.company_id,
        "contact": p.contact, "user": p.contact, "userId": p.user_id,
        "packageId": p.package_id, "packageName": p.package_name or "Premium Bundle",
        "requestedAt": p.requested_at, "status": p.status, "reason": p.reason,
    }


@app.get("/api/admin/premium-requests")
def list_premium_requests(db: Session = Depends(get_db), _=Depends(require_role("admin"))):
    return [_pr_to_dict(p) for p in db.query(PremiumRequest).all()]


@app.post("/api/admin/premium-requests/{req_id}/approve")
def approve_premium(req_id: str, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    p = db.query(PremiumRequest).filter(PremiumRequest.id == req_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Bulunamadi")
    p.status = "Onaylandi"
    target = None
    if p.user_id and str(p.user_id).isdigit():
        target = db.query(User).filter(User.id == int(p.user_id)).first()
    if not target and p.user_email:
        target = db.query(User).filter(User.email == p.user_email).first()
    if not target and p.company_id:
        target = db.query(User).filter(User.company_id == p.company_id).first()
    if target:
        unlocked = set(target.unlocked_features or [])
        unlocked.update(_features_for_package(p.package_id or "", p.package_name or ""))
        target.unlocked_features = list(unlocked)
        for session_user in _sessions.values():
            if session_user.get("email") == target.email:
                session_user["unlockedFeatures"] = target.unlocked_features
        db.add(Notification(
            id=f"ntf-{uuid.uuid4().hex[:8]}",
            user_id=str(target.id),
            type="premium",
            title="Premium talebiniz onaylandi",
            message=f"{p.package_name or 'Premium'} paketi aktive edildi.",
            read=0,
            created_at=datetime.now(timezone.utc).isoformat(),
        ))
    db.commit()
    add_log(db, "premium.approve", current["email"], {"id": req_id, "package": p.package_name, "targetUser": p.user_email}, "Premium")
    return {"ok": True}


@app.post("/api/admin/premium-requests/{req_id}/reject")
def reject_premium(req_id: str, payload: dict = None, db: Session = Depends(get_db), current=Depends(require_role("admin"))):
    p = db.query(PremiumRequest).filter(PremiumRequest.id == req_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Bulunamadi")
    p.status = "Reddedildi"
    if payload:
        p.reason = payload.get("reason", "")
    if p.user_id:
        db.add(Notification(
            id=f"ntf-{uuid.uuid4().hex[:8]}",
            user_id=p.user_id,
            type="premium",
            title="Premium talebiniz reddedildi",
            message=p.reason or "Talebiniz su an onaylanamadi.",
            read=0,
            created_at=datetime.now(timezone.utc).isoformat(),
        ))
    db.commit()
    add_log(db, "premium.reject", current["email"], {"id": req_id, "reason": p.reason}, "Premium")
    return {"ok": True}


@app.get("/api/premium/packages")
def premium_packages(_=Depends(require_role("user", "admin"))):
    return PREMIUM_PACKAGES


@app.post("/api/premium/request")
def request_premium(payload: dict, db: Session = Depends(get_db), current=Depends(require_role("user"))):
    package_id = payload.get("packageId") or "basic-ai"
    package = next((item for item in PREMIUM_PACKAGES if item["id"] == package_id), PREMIUM_PACKAGES[0])
    company = db.query(Company).filter(Company.id == current.get("companyId")).first()
    req = PremiumRequest(
        id=f"pr-{uuid.uuid4().hex[:8]}",
        company=company.name if company else current.get("companyId") or "Firma",
        contact=current.get("name") or current.get("email"),
        user_id=str(current.get("id")),
        user_email=current.get("email"),
        company_id=current.get("companyId"),
        package_id=package["id"],
        package_name=package["name"],
        source=payload.get("source", "user-panel"),
        requested_at=datetime.now(timezone.utc).isoformat(),
        status="Bekliyor",
    )
    db.add(req)
    db.add(Notification(
        id=f"ntf-{uuid.uuid4().hex[:8]}",
        role="admin",
        type="premium",
        title="Yeni premium talebi",
        message=f"{req.company} icin {package['name']} talebi bekliyor.",
        read=0,
        created_at=datetime.now(timezone.utc).isoformat(),
    ))
    db.add(Notification(
        id=f"ntf-{uuid.uuid4().hex[:8]}",
        user_id=str(current.get("id")),
        type="premium",
        title="Premium talebiniz alindi",
        message=f"{package['name']} talebiniz admin onayina gonderildi.",
        read=0,
        created_at=datetime.now(timezone.utc).isoformat(),
    ))
    db.commit()
    add_log(db, "premium.request", current["email"], {"packageId": package_id, "companyId": current.get("companyId"), "source": req.source}, "Premium")
    return {"ok": True, "request": _pr_to_dict(req)}


@app.get("/api/notifications")
def list_notifications(db: Session = Depends(get_db), current=Depends(require_role("user", "admin"))):
    q = db.query(Notification)
    if current.get("role") == "admin":
        q = q.filter((Notification.role == "admin") | (Notification.user_id == str(current.get("id"))))
    else:
        q = q.filter(Notification.user_id == str(current.get("id")))
    rows = q.order_by(Notification.created_at.desc()).limit(50).all()
    return [{"id": n.id, "type": n.type, "title": n.title, "message": n.message, "read": bool(n.read), "createdAt": n.created_at} for n in rows]


@app.put("/api/notifications/read-all")
def mark_notifications_read(db: Session = Depends(get_db), current=Depends(require_role("user", "admin"))):
    q = db.query(Notification)
    if current.get("role") == "admin":
        q = q.filter((Notification.role == "admin") | (Notification.user_id == str(current.get("id"))))
    else:
        q = q.filter(Notification.user_id == str(current.get("id")))
    q.update({Notification.read: 1}, synchronize_session=False)
    db.commit()
    add_log(db, "notification.read_all", current["email"], {"role": current.get("role")})
    return {"ok": True}


# ===== LOGS =====


def _user_company(db: Session, current: dict) -> Company:
    company = db.query(Company).filter(Company.id == current.get("companyId")).first()
    if not company:
        raise HTTPException(status_code=404, detail="Firma bulunamadı")
    return company


def _assert_company_access(company_id: str, current: dict):
    if current.get("role") == "admin":
        return
    if current.get("role") == "user" and current.get("companyId") == company_id:
        return
    raise HTTPException(status_code=403, detail="Bu firma verisine erisim yetkiniz yok")


@app.get("/api/companies/me")
def my_company(db: Session = Depends(get_db), current=Depends(require_role("user"))):
    if current.get("companyId") == "pending-demo" or str(current.get("companyId") or "").startswith("pen-"):
        pending = db.query(PendingCompany).filter(PendingCompany.id == current.get("companyId")).first()
        return {
            "id": current.get("companyId"),
            "name": pending.name if pending else "Onay Bekleyen Demo Ltd.",
            "taxNo": pending.tax_no if pending else "9988776655",
            "tradeRegistryNo": "IST-NEW-001",
            "contactName": pending.contact_name if pending else current.get("name"),
            "phone": "+90 555 000 00 00",
            "email": pending.email if pending else current.get("email"),
            "address": "Istanbul",
            "approvalStatus": "Bekliyor",
            "packageName": "Standart",
        }
    company = _user_company(db, current)
    return {**_company_to_dict(company), "approvalStatus": "Onaylandı", "packageName": "Standart"}


@app.put("/api/companies/me")
def update_my_company(payload: dict, db: Session = Depends(get_db), current=Depends(require_role("user"))):
    if str(current.get("companyId") or "").startswith("pen-") or current.get("companyId") == "pending-demo":
        pending = PendingCompany(
            id=f"upd-{uuid.uuid4().hex[:8]}",
            name=payload.get("name", "Onay Bekleyen Firma"),
            contact_name=payload.get("contactName", current.get("name")),
            email=payload.get("email", current.get("email")),
            tax_no=payload.get("taxNo"),
            status="Güncelleme Bekliyor",
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        db.add(pending)
        db.commit()
        add_log(db, "company.user_update_request", current["email"], {"companyId": current.get("companyId"), "fields": list(payload.keys())})
        return {"ok": True, "approvalStatus": "Bekliyor"}
    company = _user_company(db, current)
    pending = PendingCompany(
        id=f"upd-{uuid.uuid4().hex[:8]}",
        name=payload.get("name", company.name),
        contact_name=payload.get("contactName", company.contact_name),
        email=payload.get("email", company.email),
        tax_no=payload.get("taxNo", company.tax_no),
        status="Güncelleme Bekliyor",
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(pending)
    db.add(User(
        email=payload.get("email", ""),
        password=payload.get("password", "user123"),
        name=payload.get("fullName", ""),
        role="user",
        company_id=pending.id,
        approval_status="pending",
        unlocked_features=[],
    ))
    db.commit()
    add_log(db, "company.user_update_request", current["email"], {"companyId": company.id, "fields": list(payload.keys())})
    return {"ok": True, "approvalStatus": "Bekliyor"}


@app.get("/api/user/dashboard")
def user_dashboard(db: Session = Depends(get_db), current=Depends(require_approved_user)):
    company = _user_company(db, current)
    financial = _financial_payload(company)
    pending_collection = sum(row["amount"] for row in financial["pendingCollections"])
    bank_balance = sum(row["balance"] for row in financial["banks"])
    latest_report = (
        db.query(FinancialReport)
        .filter(FinancialReport.company_id == company.id)
        .order_by(FinancialReport.created_at.desc())
        .first()
    )
    return {
        "company": _company_to_dict(company),
        "activePackage": "Premium" if "all_premium" in (current.get("unlockedFeatures") or []) else "Standart",
        "pendingCollection": pending_collection,
        "bankBalance": bank_balance,
        "lastReportAt": latest_report.created_at if latest_report else "2026-05-02T11:40:00",
        "activities": ["Finansal rapor görüntülendi", "Firma bilgileri güncellendi", "Premium Bundle talebi oluşturuldu"],
    }


@app.get("/api/user/financial-status")
def user_financial_status(db: Session = Depends(get_db), current=Depends(require_approved_user)):
    company = _user_company(db, current)
    return _financial_payload(company)


@app.post("/api/log")
def client_log(payload: dict, db: Session = Depends(get_db), current=Depends(require_role("user", "admin"))):
    add_log(
        db,
        payload.get("action", "client.event"),
        current["email"],
        payload.get("detail", {}),
        payload.get("type"),
        payload.get("status", "success"),
    )
    return {"ok": True}


@app.get("/api/admin/logs")
def list_logs(
    type: Optional[str] = None,
    user: Optional[str] = None,
    search: Optional[str] = None,
    dateFrom: Optional[str] = None,
    dateTo: Optional[str] = None,
    db: Session = Depends(get_db),
    _=Depends(require_role("admin")),
):
    q = db.query(Log)
    if type:
        q = q.filter(Log.type == type)
    if user:
        q = q.filter(Log.user.ilike(f"%{user}%"))
    if dateFrom:
        q = q.filter(Log.created_at >= dateFrom)
    if dateTo:
        q = q.filter(Log.created_at <= dateTo)

    if search:
        kw = f"%{search}%"
        q = q.filter(or_(
            Log.action.ilike(kw),
            Log.user.ilike(kw),
            cast(Log.detail, String).ilike(kw),
        ))

    rows = q.order_by(Log.created_at.desc()).limit(200).all()

    return [{"id": r.id, "action": r.action, "type": r.type, "status": r.status,
             "detail": r.detail, "user": r.user, "createdAt": r.created_at} for r in rows]


# ===== OCR =====

@app.post("/api/ocr/parse")
def parse_ocr(file: UploadFile = File(...), current=Depends(require_role("user", "admin")), db: Session = Depends(get_db)):
    started = time.perf_counter()
    content = file.file.read()

    # Metin tabanlı dosyaysa direkt oku, değilse AI'ya başlık ver
    try:
        text = content.decode("utf-8", errors="ignore")
    except Exception:
        text = f"Dosya adı: {file.filename}"

    fields = services.parse_ocr_with_ai(text)
    add_log(db, "ai.ocr.parse", current["email"], {
        "fileName": file.filename,
        "contentType": file.content_type,
        "bytes": len(content),
        "responseTimeMs": int((time.perf_counter() - started) * 1000),
        "model": services.OLLAMA_MODEL,
        "prompt": "Belgeden şirket bilgilerini JSON formatında çıkar.",
        "fields": list(fields.keys()),
    }, "OCR")

    return {"fields": fields}


# ===== AI ANALYSIS =====

@app.post("/api/ai/analyze/{company_id}")
def analyze_financial(company_id: str, payload: dict = None, db: Session = Depends(get_db), current=Depends(require_role("user", "admin"))):
    _assert_company_access(company_id, current)
    started = time.perf_counter()
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")

    # Firma bazlı stored financial payload
    financial = _financial_payload(company)

    # UI override: financial form'dan gelen sayısal alanlar + history/term/paymentTerm/tradeLimit
    override = (payload or {}).get("summary") or {}
    if isinstance(override, dict) and override:
        def _to_float(v):
            try:
                if v is None or v == "":
                    return None
                return float(v)
            except Exception:
                return None

        # summary sayısal override'ları
        summary_obj = financial.get("summary") or {}
        for key in [
            "assets", "liabilities", "revenue", "grossProfit", "netProfit",
            "equity", "debt", "totalDebt", "totalReceivable",
        ]:
            if key in override:
                val = _to_float(override.get(key))
                if val is not None:
                    summary_obj[key] = val
        financial["summary"] = summary_obj

        # top-level metin/plan override'ları
        if "history" in override:
            financial["history"] = override.get("history") or ""
        if "term" in override:
            financial["term"] = override.get("term") or financial.get("term")
        if "paymentTerm" in override:
            financial["paymentTerm"] = override.get("paymentTerm") or financial.get("paymentTerm")
        if "tradeLimit" in override:
            val = _to_float(override.get("tradeLimit"))
            if val is not None:
                financial["tradeLimit"] = val

        # businessActivities içini de eşitle (varsa)
        ba = financial.get("businessActivities") or {}
        if isinstance(ba, dict):
            if "term" in financial:
                ba["term"] = financial.get("term")
            if "paymentTerm" in financial:
                ba["paymentTerm"] = financial.get("paymentTerm")
            if "tradeLimit" in financial:
                ba["tradeLimit"] = financial.get("tradeLimit")
        financial["businessActivities"] = ba

    data = {"name": company.name, "sector": company.sector, "financial": financial}

    markdown = services.get_ai_analysis(data)
    generated_at = datetime.now(timezone.utc).isoformat()

    # Sonucu DB'ye kaydet
    report = FinancialReport(
        company_id=company_id,
        ai_analysis=markdown,
        raw_data=data,
        created_at=generated_at,
    )
    db.add(report)
    db.commit()

    add_log(db, "ai.financial_analysis", current["email"], {
        "companyId": company_id,
        "company": company.name,
        "model": services.OLLAMA_MODEL,
        "responseTimeMs": int((time.perf_counter() - started) * 1000),
        "prompt": "Finansal verilerden güçlü/zayıf yönler, riskler, likidite ve öneriler üret.",
        "outputLength": len(markdown),
    }, "AI")

    return {"markdown": markdown, "generatedAt": generated_at}


# ===== PPTX =====

@app.get("/api/pptx/{company_id}")
def get_pptx(company_id: str, db: Session = Depends(get_db), current=Depends(require_role("user", "admin"))):
    _assert_company_access(company_id, current)
    started = time.perf_counter()
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Şirket bulunamadı")

    # Son analiz raporunu al, yoksa yeni üret
    report = (
        db.query(FinancialReport)
        .filter(FinancialReport.company_id == company_id)
        .order_by(FinancialReport.created_at.desc())
        .first()
    )

    # Stored financial payload (ve varsa rapordaki raw_data'dan gelen financial)
    financial = None
    if report and report.raw_data and isinstance(report.raw_data, dict):
        financial = report.raw_data.get("financial")

    if not financial:
        financial = _financial_payload(company)

    if report and report.ai_analysis:
        analysis = report.ai_analysis
    else:
        analysis = services.get_ai_analysis({"name": company.name, "sector": company.sector, "financial": financial})

    file_path = services.generate_pptx(company.name, analysis, financial=financial)

    add_log(db, "ai.pptx.generate", current["email"], {
        "companyId": company_id,
        "company": company.name,
        "model": services.OLLAMA_MODEL,
        "responseTimeMs": int((time.perf_counter() - started) * 1000),
        "template": "python-pptx branded summary",
    }, "AI")

    return FileResponse(
        path=file_path,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        filename=f"{company.name}_sunum.pptx",
    )


# ===== ESKI ENDPOINT'LER (geriye dönük uyumluluk) =====

@app.post("/analyze")
def analyze_legacy(payload: dict):
    return {"status": "success", "analysis": services.get_ai_analysis(payload)}


# Frontend static dosyalarını sun — API rotaları önce tanımlandığından /api/... istekleri
# backend'e gider, kalan her şey frontend klasöründen dosya olarak servis edilir.
_frontend_dir = Path(__file__).parent.parent / "frontend"
if _frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(_frontend_dir), html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
