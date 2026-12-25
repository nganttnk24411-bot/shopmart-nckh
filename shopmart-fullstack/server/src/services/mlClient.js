import { env } from '../config/env.js'
import { roundThousand } from '../utils/text.js'

/**
 * Deterministic Model V4 fallback formula (Lerner rule + safety bounds)
 * Used when the Python FastAPI ML service is offline or times out (> 1500ms).
 */
export function computeFallbackPrice(product, config) {
  const rawGamma = Number(product?.elasticity?.gamma ?? -1.5)
  // Safety clamp from Model V4: gamma in [-6.0, -0.3]
  const gamma = Math.min(-0.3, Math.max(-6.0, rawGamma * (config?.sensitivity ?? 1.0)))
  const base = Number(product.basePrice)
  const stockRatio = Number(product.stock) / 30 // normalized inventory level
  const demandIndex = Number(config?.demand ?? 1.0) * Number(config?.season ?? 1.0)
  const invFactor = (1 - Math.min(2, stockRatio)) * 0.08 * Number(config?.inventoryWeight ?? 1.0)

  // Lerner optimal markup adjustment relative to base price
  const lernerAdj = 1 / (1 + 1 / Math.abs(gamma)) - 0.5 // bounded elasticity term
  const multiplier = Math.max(
    1 - (config?.minDiscountPct ?? 30) / 100,
    Math.min(
      1 + (config?.maxIncreasePct ?? 25) / 100,
      1 + (demandIndex - 1) * 0.25 + invFactor + lernerAdj * 0.12
    )
  )
  const suggested = roundThousand(base * multiplier)
  const clamped = Math.max(product.minPrice, Math.min(product.maxPrice, suggested))
  const wasClamped = clamped !== suggested
  const windowDays = config?.windowDays ?? 42

  const reasons = []
  if (product.stock <= 10) {
    reasons.push(`Tồn kho thấp (còn ${product.stock} sp) → ưu tiên giữ/tăng nhẹ giá để tránh hết hàng`)
  } else if (product.stock >= 50) {
    reasons.push(`Tồn kho cao (${product.stock} sp) → có dư địa giảm giá đẩy vòng quay`)
  } else {
    reasons.push(`Tồn kho ổn định (${product.stock} sp)`)
  }

  if (Math.abs(gamma) <= 1.2) {
    reasons.push(`Ít nhạy giá (γ = ${gamma.toFixed(2)}) → có dư địa tăng biên lợi nhuận`)
  } else if (Math.abs(gamma) >= 2.2) {
    reasons.push(`Nhạy giá cao (γ = ${gamma.toFixed(2)}) → hạn chế tăng giá`)
  } else {
    reasons.push(`Độ co giãn trung bình (γ = ${gamma.toFixed(2)})`)
  }

  if (demandIndex >= 1.08) {
    reasons.push(`Nhu cầu/mùa vụ cao (${demandIndex.toFixed(2)}x, cửa sổ G-AW ${windowDays} ngày)`)
  } else if (demandIndex <= 0.92) {
    reasons.push(`Nhu cầu/mùa vụ thấp (${demandIndex.toFixed(2)}x, cửa sổ G-AW ${windowDays} ngày)`)
  } else {
    reasons.push(`Cầu ổn định (${demandIndex.toFixed(2)}x, cửa sổ G-AW ${windowDays} ngày)`)
  }

  if (wasClamped) {
    reasons.push('Đã kẹp trong biên an toàn [minPrice, maxPrice]')
  }

  return {
    suggestedPrice: clamped,
    deltaPct: Number((((clamped - product.currentPrice) / Math.max(1, product.currentPrice)) * 100).toFixed(1)),
    gammaUsed: Number(gamma.toFixed(3)),
    source: 'fallback',
    modelVersion: 'V4-G-AW (fallback)',
    reasons,
    explanation: reasons.join(' · '),
  }
}

export async function callMlPrice(product, config) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.mlTimeoutMs)
  try {
    const res = await fetch(`${env.mlServiceUrl}/predict/price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        sku: product.sku,
        base_price: product.basePrice,
        current_price: product.currentPrice,
        cost_price: product.costPrice,
        min_price: product.minPrice,
        max_price: product.maxPrice,
        stock: product.stock,
        gamma: product.elasticity?.gamma ?? -1.5,
        season: config?.season ?? 1.0,
        demand: config?.demand ?? 1.0,
        inventory_weight: config?.inventoryWeight ?? 1.0,
        sensitivity: config?.sensitivity ?? 1.0,
        window_days: config?.windowDays ?? 42,
        sold_count: product.soldCount ?? 20,
      }),
    })
    if (!res.ok) throw new Error(`ML HTTP ${res.status}`)
    const data = await res.json()
    return {
      suggestedPrice: roundThousand(data.suggested_price),
      deltaPct: Number((((roundThousand(data.suggested_price) - product.currentPrice) / Math.max(1, product.currentPrice)) * 100).toFixed(1)),
      gammaUsed: data.gamma_used,
      restockQty: data.restock_qty,
      source: 'ml',
      modelVersion: data.model_version || 'V4-G-AW',
      reasons: Array.isArray(data.reasons) ? data.reasons : [],
      explanation: data.explanation || '',
    }
  } catch {
    return computeFallbackPrice(product, config)
  } finally {
    clearTimeout(timer)
  }
}

export async function callMlRecommend(productId, catalogDocs, limit = 6) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.mlTimeoutMs)
  try {
    const res = await fetch(`${env.mlServiceUrl}/recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        target_id: String(productId),
        limit,
        catalog: catalogDocs.map((p) => ({
          id: String(p._id),
          name: p.name,
          brand: p.brand,
          category: p.category,
          sub_category: p.subCategory,
          description: p.description,
          tags: p.tags || [],
        })),
      }),
    })
    if (!res.ok) throw new Error(`ML HTTP ${res.status}`)
    const data = await res.json()
    return { ids: data.ids || [], scores: data.scores || [], source: 'ml' }
  } catch {
    // Deterministic fallback: same category + top sold
    const target = catalogDocs.find((p) => String(p._id) === String(productId))
    const others = catalogDocs
      .filter((p) => String(p._id) !== String(productId) && p.status === 'active')
      .sort((a, b) => {
        const sameA = target && a.category === target.category ? 1 : 0
        const sameB = target && b.category === target.category ? 1 : 0
        if (sameA !== sameB) return sameB - sameA
        return (b.soldCount || 0) - (a.soldCount || 0)
      })
      .slice(0, limit)
    return { ids: others.map((p) => String(p._id)), scores: others.map(() => 0), source: 'fallback' }
  } finally {
    clearTimeout(timer)
  }
}
