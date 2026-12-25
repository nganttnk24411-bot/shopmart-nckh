"""ShopMart ML Service — wraps Henry's real Model V4-G (pricing_core.py: greedyAW + PN-KM) + TF-IDF Recommender."""
import hashlib
import json
import math
import pathlib
import re
import unicodedata
from typing import List, Optional

import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field

try:
    from pricing_core import MIN_DAYS, recommend as v4_recommend
    HAS_PRICING_CORE = True
except ImportError:
    MIN_DAYS = 10
    HAS_PRICING_CORE = False

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

app = FastAPI(title="ShopMart Model V4-G ML Service", version="4.1.0")

SUMMARY_PATH = pathlib.Path(__file__).resolve().parent.parent / "data" / "model_v4_summary.json"


def round_thousand(val: float) -> int:
    return max(1000, int(round(val / 1000.0) * 1000))


def strip_accents(text: str) -> str:
    s = unicodedata.normalize("NFD", text or "")
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "D").lower()
    return re.sub(r"[^a-z0-9\s]+", " ", s).strip()


def build_reasons(
    stock: int,
    gamma_used: float,
    demand_index: float,
    window_days: int,
    was_clamped: bool,
    engine_label: str,
) -> List[str]:
    reasons: List[str] = []
    if stock <= 10:
        reasons.append(f"Tồn kho thấp (còn {stock} sp) → ưu tiên giữ/tăng nhẹ giá để tránh hết hàng")
    elif stock >= 50:
        reasons.append(f"Tồn kho cao ({stock} sp) → có dư địa giảm giá đẩy vòng quay kho")
    else:
        reasons.append(f"Tồn kho ổn định ({stock} sp)")

    if abs(gamma_used) <= 1.2:
        reasons.append(f"Ít nhạy cảm giá (γ = {gamma_used:.2f}) → có thể tối ưu biên lợi nhuận")
    elif abs(gamma_used) >= 2.2:
        reasons.append(f"Nhạy cảm giá cao (γ = {gamma_used:.2f}) → thận trọng khi tăng giá")
    else:
        reasons.append(f"Độ co giãn trung bình (γ = {gamma_used:.2f})")

    if demand_index >= 1.08:
        reasons.append(f"Nhu cầu/mùa vụ tăng ({demand_index:.2f}x, cửa sổ {engine_label} {window_days} ngày)")
    elif demand_index <= 0.92:
        reasons.append(f"Nhu cầu/mùa vụ giảm ({demand_index:.2f}x, cửa sổ {engine_label} {window_days} ngày)")
    else:
        reasons.append(f"Cầu ổn định ({demand_index:.2f}x, cửa sổ {engine_label} {window_days} ngày)")

    if was_clamped:
        reasons.append("Đã kẹp trong biên an toàn [minPrice, maxPrice] của Model V4-G")
    return reasons


class Day(BaseModel):
    discount: float = Field(ge=0.5, le=1.0)
    sold: int = Field(ge=0)
    stocked: int = Field(ge=1)


class ProductBatchIn(BaseModel):
    id: str
    list_price: float = Field(gt=0)
    cost_ratio: float = Field(0.5, gt=0, lt=0.7)
    history: List[Day] = Field(min_length=MIN_DAYS)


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
    sold_count: int = 20
    history: Optional[List[Day]] = None


class DemandRecoveryRequest(BaseModel):
    hourly_sales: List[float]
    stock_status: List[int]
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
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "model_version": "V4-G (pricing_core: greedyAW + PN-KM)",
        "pricing_core": HAS_PRICING_CORE,
        "sklearn": HAS_SKLEARN,
    }


@app.get("/benchmarks")
def benchmarks():
    if SUMMARY_PATH.exists():
        return json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
    return {"modelVersion": "V4-G", "note": "summary not found"}


@app.post("/api/recommend")
def recommend_batch(products: List[ProductBatchIn]):
    """Exact batch API compatible with thuyanh54/nckh (branch henry_dev)."""
    if not HAS_PRICING_CORE:
        return []
    out = []
    for p in products:
        d = np.array([h.discount for h in p.history], dtype=float)
        s = np.array([h.sold for h in p.history], dtype=float)
        q = np.array([h.stocked for h in p.history], dtype=float)
        r = v4_recommend(d, s, s >= q, q, p.cost_ratio)
        r["order_qty"] = int(r["order_qty"])
        out.append({"id": p.id, "price": round(p.list_price * r["discount"]), **r})
    return out


def _synth_history_from_product(req: PriceRequest, days: int = 45):
    """Deterministic pseudo-history anchored on SKU when real daily history isn't supplied yet."""
    seed_int = int(hashlib.md5(req.sku.encode("utf-8")).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed_int)
    d = np.clip(rng.choice([0.75, 0.85, 0.90, 0.95, 1.0], size=days), 0.70, 1.0)
    g0 = float(np.clip(req.gamma * req.sensitivity, -5.8, -0.4))
    base_demand = max(2.0, (req.sold_count / 30.0) * req.demand * req.season)
    lam = np.maximum(0.8, base_demand * (d ** g0))
    true_demand = rng.poisson(lam)
    stocked = np.maximum(2, np.round(lam * 1.15 + rng.integers(-1, 3, size=days))).astype(float)
    sold = np.minimum(true_demand, stocked).astype(float)
    censored = sold >= stocked
    return d, sold, censored, stocked, g0


@app.post("/predict/price")
def predict_price(req: PriceRequest):
    demand_index = float(req.demand) * float(req.season)
    cost_ratio = float(np.clip(req.cost_price / req.base_price if req.base_price > 0 else 0.58, 0.2, 0.69))

    if HAS_PRICING_CORE:
        if req.history and len(req.history) >= MIN_DAYS:
            d = np.array([h.discount for h in req.history], dtype=float)
            s = np.array([h.sold for h in req.history], dtype=float)
            q = np.array([h.stocked for h in req.history], dtype=float)
            c = s >= q
            g0 = float(np.clip(req.gamma * req.sensitivity, -5.8, -0.4))
        else:
            d, s, c, q, g0 = _synth_history_from_product(req, days=max(28, int(req.window_days)))

        res = v4_recommend(d, s, c, q, cost_ratio=cost_ratio, gamma0=g0)
        # Apply gentle inventory pressure adjustment on top of V4-G Lerner discount
        inv_pressure = (1.0 - min(2.0, req.stock / 30.0)) * 0.05 * req.inventory_weight
        raw_suggested = round_thousand(req.base_price * (res["discount"] + inv_pressure))
        suggested = max(int(req.min_price), min(int(req.max_price), raw_suggested))
        gamma_used = float(res["elasticity"])
        window_days = int(res["window_days"])
        restock_qty = int(max(0, round(res["order_qty"])))
        engine = "V4-G (pricing_core)"
        reasons = build_reasons(
            req.stock, gamma_used, demand_index, window_days, suggested != raw_suggested, "G-AW"
        )
        return {
            "sku": req.sku,
            "suggested_price": suggested,
            "gamma_used": round(gamma_used, 3),
            "restock_qty": restock_qty,
            "expected_demand": round(float(res["expected_demand"]), 2),
            "window_days": window_days,
            "model_version": engine,
            "reasons": reasons,
            "explanation": " · ".join(reasons),
        }

    # Safety fallback if scipy isn't available
    gamma_used = max(-6.0, min(-0.3, float(req.gamma) * float(req.sensitivity)))
    raw_suggested = round_thousand(req.base_price * max(0.7, min(1.25, 1.0 + (demand_index - 1.0) * 0.24)))
    suggested = max(int(req.min_price), min(int(req.max_price), raw_suggested))
    reasons = build_reasons(req.stock, gamma_used, demand_index, req.window_days, suggested != raw_suggested, "G-AW")
    return {
        "sku": req.sku,
        "suggested_price": suggested,
        "gamma_used": round(gamma_used, 3),
        "restock_qty": 0,
        "window_days": req.window_days,
        "model_version": "V4-G (lite)",
        "reasons": reasons,
        "explanation": " · ".join(reasons),
    }


@app.post("/predict/demand-recovery")
def demand_recovery(req: DemandRecoveryRequest):
    sales = req.hourly_sales
    st = req.stock_status
    in_stock = [s for s, flag in zip(sales, st) if flag == 0]
    base_rate = sum(in_stock) / len(in_stock) if in_stock else 1.0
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
def recommend_similar(req: RecommendRequest):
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
