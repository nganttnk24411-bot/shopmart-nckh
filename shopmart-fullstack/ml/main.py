"""ShopMart ML Service — wraps NCKH_FRN50K Model V4 (CDL-H, G-AW, PN-KM) + TF-IDF Recommender."""
import json
import math
import pathlib
import re
import unicodedata
from typing import List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

app = FastAPI(title="ShopMart Model V4 ML Service", version="4.0.0")

SUMMARY_PATH = pathlib.Path(__file__).resolve().parent.parent / "data" / "model_v4_summary.json"


def round_thousand(val: float) -> int:
    return max(1000, int(round(val / 1000.0) * 1000))


def strip_accents(text: str) -> str:
    s = unicodedata.normalize("NFD", text or "")
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "D").lower()
    return re.sub(r"[^a-z0-9\s]+", " ", s).strip()


class PriceRequest(BaseModel):
    sku: str = "SM-000"
    base_price: float = Field(..., gt=0)
    current_price: float = Field(..., gt=0)
    cost_price: float = Field(0, ge=0)
    min_price: float = Field(..., gt=0)
    max_price: float = Field(..., gt=0)
    stock: int = Field(..., ge=0)
    gamma: float = -1.5
    season: float = 1.0
    demand: float = 1.0
    inventory_weight: float = 1.0
    sensitivity: float = 1.0
    window_days: int = 42


class DemandRecoveryRequest(BaseModel):
    hourly_sales: List[float]
    stock_status: List[int]  # 0 = in stock, 1 = stockout
    kd: float = 2.0


class CatalogItem(BaseModel):
    id: str
    name: str
    brand: str = ""
    category: str = ""
    sub_category: str = ""
    description: str = ""
    tags: List[str] = []


class RecommendRequest(BaseModel):
    target_id: str
    limit: int = 6
    catalog: List[CatalogItem]


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_version": "V4 (CDL-H + G-AW + PN-KM)",
        "sklearn": HAS_SKLEARN,
    }


@app.get("/benchmarks")
def benchmarks():
    if SUMMARY_PATH.exists():
        return json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
    return {"modelVersion": "V4", "note": "summary not found"}


@app.post("/predict/price")
def predict_price(req: PriceRequest):
    # Safety clamp from NCKH_FRN50K Model V4: gamma in [-6.0, -0.3]
    gamma_used = max(-6.0, min(-0.3, float(req.gamma) * float(req.sensitivity)))

    # Lerner-inspired optimal price ratio relative to base price
    cost_ratio = req.cost_price / req.base_price if req.base_price > 0 else 0.58
    lerner_factor = abs(gamma_used) / (abs(gamma_used) - 1.0) if abs(gamma_used) > 1.15 else 1.18
    lerner_target = cost_ratio * min(lerner_factor, 1.45)

    # Adaptive window smoothing factor (W = 21 / 42 / 90 days)
    window_alpha = {21: 0.35, 42: 0.25, 90: 0.15}.get(req.window_days, 0.25)

    demand_index = req.demand * req.season
    inv_pressure = (1.0 - min(2.0, req.stock / 30.0)) * 0.08 * req.inventory_weight

    raw_multiplier = (
        (1.0 - window_alpha) * 1.0
        + window_alpha * max(0.75, min(1.25, lerner_target))
        + (demand_index - 1.0) * 0.24
        + inv_pressure
    )
    raw_suggested = round_thousand(req.base_price * raw_multiplier)
    suggested = max(int(req.min_price), min(int(req.max_price), raw_suggested))
    was_clamped = suggested != raw_suggested

    # PN-KM safety restock rule from Model V4: Q <= 2 * max(sales) + 5
    est_daily_sales = max(1.0, (30 - min(28, req.stock)) * 0.4 * demand_index)
    q_cap = int(round(2 * max(est_daily_sales, 4.0) + 5))
    restock_qty = max(0, min(q_cap, int(math.ceil(est_daily_sales * 7)) - req.stock))

    # Explainable Dynamic Pricing reasons (Vietnamese, grounded in Model V4 factors)
    reasons: List[str] = []
    if req.stock <= 10:
        reasons.append(f"Tồn kho thấp (còn {req.stock} sp) → ưu tiên giữ/tăng nhẹ giá để tránh hết hàng")
    elif req.stock >= 50:
        reasons.append(f"Tồn kho cao ({req.stock} sp) → có dư địa giảm giá để đẩy vòng quay kho")
    else:
        reasons.append(f"Tồn kho ổn định ({req.stock} sp)")

    if abs(gamma_used) <= 1.2:
        reasons.append(f"Ít nhạy cảm giá (γ = {gamma_used:.2f}) → có thể tối ưu biên lợi nhuận")
    elif abs(gamma_used) >= 2.2:
        reasons.append(f"Nhạy cảm giá cao (γ = {gamma_used:.2f}) → thận trọng khi tăng giá")
    else:
        reasons.append(f"Độ co giãn trung bình (γ = {gamma_used:.2f})")

    if demand_index >= 1.08:
        reasons.append(f"Nhu cầu/mùa vụ tăng ({demand_index:.2f}x, cửa sổ G-AW {req.window_days} ngày)")
    elif demand_index <= 0.92:
        reasons.append(f"Nhu cầu/mùa vụ giảm ({demand_index:.2f}x, cửa sổ G-AW {req.window_days} ngày)")
    else:
        reasons.append(f"Cầu ổn định ({demand_index:.2f}x, cửa sổ G-AW {req.window_days} ngày)")

    if was_clamped:
        reasons.append("Đã kẹp trong biên an toàn [minPrice, maxPrice] của Model V4")

    return {
        "sku": req.sku,
        "suggested_price": suggested,
        "gamma_used": round(gamma_used, 3),
        "restock_qty": restock_qty,
        "q_cap": q_cap,
        "window_days": req.window_days,
        "model_version": "V4-G-AW",
        "reasons": reasons,
        "explanation": " · ".join(reasons),
    }


@app.post("/predict/demand-recovery")
def demand_recovery(req: DemandRecoveryRequest):
    """CDL-H inspired hourly censored demand recovery (kd shrinkage)."""
    sales = req.hourly_sales
    st = req.stock_status
    in_stock = [s for s, flag in zip(sales, st) if flag == 0]
    base_rate = sum(in_stock) / len(in_stock) if in_stock else 1.0
    # Frailty shrinkage controlled by kd (default 2.0 from Model V4 ablation)
    day_frailty = (sum(in_stock) + req.kd) / (max(1, len(in_stock)) + req.kd)
    recovered = [
        round(s if flag == 0 else max(s, base_rate * 0.85 + day_frailty * 0.15), 2)
        for s, flag in zip(sales, st)
    ]
    return {
        "observed_total": round(sum(sales), 2),
        "recovered_total": round(sum(recovered), 2),
        "lost_demand_est": round(sum(recovered) - sum(sales), 2),
        "hourly_recovered": recovered,
        "kd": req.kd,
        "model_version": "V4-CDL-H",
    }


@app.post("/recommend")
def recommend(req: RecommendRequest):
    catalog = req.catalog
    if not catalog:
        return {"ids": [], "scores": [], "source": "empty"}

    target_idx: Optional[int] = None
    for idx, item in enumerate(catalog):
        if item.id == req.target_id:
            target_idx = idx
            break
    if target_idx is None:
        return {"ids": [], "scores": [], "source": "not_found"}

    if HAS_SKLEARN and len(catalog) > 1:
        # Weighted text representation inherited from FarmTable (name x3, category x2)
        docs = [
            strip_accents(
                f"{(it.name + ' ') * 3}{(it.category + ' ') * 2}{it.sub_category} {it.brand} {' '.join(it.tags)} {it.description}"
            )
            for it in catalog
        ]
        vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)
        mat = vec.fit_transform(docs)
        sims = cosine_similarity(mat[target_idx : target_idx + 1], mat).flatten()
        sims[target_idx] = -1.0
        order = sims.argsort()[::-1][: req.limit]
        ids = [catalog[i].id for i in order if sims[i] >= 0]
        scores = [round(float(sims[i]), 4) for i in order if sims[i] >= 0]
        return {"ids": ids, "scores": scores, "source": "ml"}

    # Lightweight token-overlap fallback if sklearn isn't installed
    target_tokens = set(strip_accents(f"{catalog[target_idx].name} {catalog[target_idx].category}").split())
    scored = []
    for idx, it in enumerate(catalog):
        if idx == target_idx:
            continue
        toks = set(strip_accents(f"{it.name} {it.category}").split())
        score = len(target_tokens & toks) / max(1, len(target_tokens | toks))
        scored.append((score, it.id))
    scored.sort(reverse=True)
    top = scored[: req.limit]
    return {"ids": [x[1] for x in top], "scores": [round(x[0], 4) for x in top], "source": "ml-lite"}
