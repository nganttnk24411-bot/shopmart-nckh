import { useEffect, useState } from 'react'
import { ShoppingBag, Sparkles, Star, X } from 'lucide-react'
import { api, discountPct, money } from '../api'
import type { Product, Review, User } from '../types'

const FALLBACK_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect fill="#f1f5f9" width="400" height="400"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="16">ShopMart Image</text></svg>'
  )

export function ProductModal({
  productId,
  user,
  onClose,
  onAddCart,
  onSelectProduct,
  onToast,
}: {
  productId: string
  user: User | null
  onClose: () => void
  onAddCart: (productId: string, qty: number) => Promise<void>
  onSelectProduct: (id: string) => void
  onToast: (msg: string) => void
}) {
  const [product, setProduct] = useState<Product | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [recs, setRecs] = useState<Product[]>([])
  const [activeImg, setActiveImg] = useState<string>('')
  const [qty, setQty] = useState(1)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setQty(1)
    Promise.all([
      api<{ product: Product; reviews: Review[] }>(`/products/${productId}`),
      api<{ items: Product[]; source: string }>(`/recommendations/${productId}?limit=4`),
    ])
      .then(([detail, rec]) => {
        if (!alive) return
        setProduct(detail.product)
        setReviews(detail.reviews || [])
        setActiveImg(detail.product.image)
        setRecs(rec.items || [])
        // Log real behavior event (NCKH)
        api('/events', {
          method: 'POST',
          body: JSON.stringify({ productId: detail.product._id, action: 'view', qty: 1 }),
        }).catch(() => {})
      })
      .catch((e) => onToast(e.message || 'Không tải được sản phẩm'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [productId])

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!product) return
    try {
      const res = await api<{ review: Review }>(`/products/${product._id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      })
      setReviews((prev) => [res.review, ...prev])
      setComment('')
      onToast('Đã gửi đánh giá của bạn!')
    } catch (err: any) {
      onToast(err.message)
    }
  }

  const pct = product ? discountPct(product.basePrice, product.currentPrice) : 0

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Chi tiết sản phẩm</h3>
          <button className="close-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          {loading || !product ? (
            <p style={{ color: 'var(--ink-muted)' }}>Đang tải dữ liệu...</p>
          ) : (
            <>
              <div className="detail-grid">
                <div>
                  <img
                    className="detail-img"
                    src={activeImg || product.image}
                    alt={product.name}
                    onError={(e) => {
                      ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
                    }}
                  />
                  {product.images?.length > 1 && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      {product.images.slice(0, 4).map((url) => (
                        <img
                          key={url}
                          src={url}
                          alt=""
                          onClick={() => setActiveImg(url)}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
                          }}
                          style={{
                            width: 56,
                            height: 56,
                            borderRadius: 8,
                            objectFit: 'contain',
                            background: '#f5f6f7',
                            border: url === activeImg ? '2px solid var(--brand)' : '1px solid var(--line)',
                            cursor: 'pointer',
                            padding: 3,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="tag green">{product.category}</span>
                    <span className="tag">{product.sku}</span>
                    <span className="tag">{product.brand}</span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.28 }}>{product.name}</h2>
                  <div className="product-rating">
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    <strong>{product.rating.toFixed(1)}</strong>
                    <span>· Đã bán {product.soldCount}</span>
                    <span>· Còn {product.stock} sản phẩm</span>
                  </div>

                  <div
                    style={{
                      background: '#fff7f5',
                      border: '1px solid #fed7cc',
                      borderRadius: 12,
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 26, fontWeight: 800, color: pct > 0 ? '#dc2626' : 'var(--brand)' }}>
                      {money(product.currentPrice)}
                    </span>
                    {pct > 0 && (
                      <>
                        <span className="price-old">{money(product.basePrice)}</span>
                        <span className="tag red">-{pct}%</span>
                        <span className="save-chip">Tiết kiệm {money(product.basePrice - product.currentPrice)}</span>
                      </>
                    )}
                  </div>

                  <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: 13.5, lineHeight: 1.55 }}>
                    {product.description}
                  </p>

                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'var(--ink-muted)',
                      background: '#f8faf9',
                      border: '1px solid var(--line)',
                      borderRadius: 10,
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <span><strong style={{ color: 'var(--brand)' }}>✓</strong> Sản phẩm chính hãng, kiểm tra trước khi nhận hàng</span>
                    <span><strong style={{ color: 'var(--brand)' }}>✓</strong> Miễn phí giao hàng cho đơn từ 500.000₫</span>
                    <span><strong style={{ color: 'var(--brand)' }}>✓</strong> Đổi trả miễn phí trong vòng 30 ngày</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
                    <div className="qty-box" style={{ marginTop: 0 }}>
                      <button onClick={() => setQty((q) => Math.max(1, q - 1))}>-</button>
                      <span>{qty}</span>
                      <button onClick={() => setQty((q) => Math.min(product.stock, q + 1))}>+</button>
                    </div>
                    <button
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      disabled={product.stock <= 0}
                      onClick={async () => {
                        await onAddCart(product._id, qty)
                        onClose()
                      }}
                    >
                      <ShoppingBag size={16} />
                      {product.stock > 0 ? 'Thêm vào giỏ hàng' : 'Tạm hết hàng'}
                    </button>
                  </div>
                </div>
              </div>

              {recs.length > 0 && (
                <div style={{ marginTop: 26 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={15} color="var(--brand)" /> Có thể bạn cũng thích
                    </h3>
                  </div>
                  <div className="rec-grid">
                    {recs.map((r) => (
                      <div key={r._id} className="rec-card" onClick={() => onSelectProduct(r._id)}>
                        <img
                          src={r.image}
                          alt={r.name}
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
                          }}
                        />
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {r.name}
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)', marginTop: 2 }}>
                          {money(r.currentPrice)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 24 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Đánh giá ({reviews.length})</h3>
                {user ? (
                  <form onSubmit={submitReview} className="form-stack" style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <select
                        className="select"
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} sao
                          </option>
                        ))}
                      </select>
                      <input
                        style={{ flex: 1, height: 36, border: '1px solid var(--line)', borderRadius: 8, padding: '0 10px' }}
                        placeholder="Chia sẻ trải nghiệm sản phẩm..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        required
                      />
                      <button className="btn btn-primary btn-sm" type="submit">
                        Gửi
                      </button>
                    </div>
                  </form>
                ) : (
                  <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 0 }}>
                    Đăng nhập để viết đánh giá sản phẩm.
                  </p>
                )}
                {reviews.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Chưa có đánh giá nào.</p>
                ) : (
                  reviews.map((rv) => (
                    <div key={rv._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <strong>{rv.userName}</strong>
                        <span style={{ color: '#d97706' }}>{'★'.repeat(rv.rating)}</span>
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>{rv.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
