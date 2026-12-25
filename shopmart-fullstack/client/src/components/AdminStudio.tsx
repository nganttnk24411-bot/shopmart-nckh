import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Bot,
  Copy,
  Download,
  History,
  Package,
  QrCode,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, money } from '../api'
import type { Order, PricingConfig, PricingSuggestion, Product } from '../types'

type AdminTab = 'overview' | 'pricing' | 'products' | 'orders' | 'history' | 'settings' | 'qr'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
}

export function AdminStudio({
  onBackToStore,
  onToast,
}: {
  onBackToStore: () => void
  onToast: (msg: string) => void
}) {
  const [tab, setTab] = useState<AdminTab>('overview')
  const [overview, setOverview] = useState<any>(null)
  const [config, setConfig] = useState<PricingConfig | null>(null)
  const [suggestions, setSuggestions] = useState<PricingSuggestion[]>([])
  const [mlSource, setMlSource] = useState<string>('fallback')
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [histories, setHistories] = useState<any[]>([])
  const [orderSourceFilter, setOrderSourceFilter] = useState<'all' | 'real' | 'seed'>('all')
  const [lastAutoRun, setLastAutoRun] = useState<string>('')
  const [busy, setBusy] = useState(false)

  const storeUrl = window.location.origin
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(storeUrl)}`

  const loadOverview = async () => {
    const res = await api('/admin/overview')
    setOverview(res)
    setConfig(res.config)
  }

  const loadSuggestions = async () => {
    const res = await api('/admin/pricing/suggestions')
    setSuggestions(res.items || [])
    setMlSource(res.source || 'fallback')
    if (res.config) setConfig(res.config)
  }

  const loadProducts = async () => {
    const res = await api('/admin/products')
    setProducts(res.items || [])
  }

  const loadOrders = async (src = orderSourceFilter) => {
    const res = await api(`/admin/orders?source=${src}`)
    setOrders(res.orders || [])
  }

  const loadHistories = async () => {
    const res = await api('/admin/pricing/histories')
    setHistories(res.histories || [])
  }

  useEffect(() => {
    loadOverview().catch((e) => onToast(e.message))
  }, [])

  useEffect(() => {
    if (tab === 'pricing') loadSuggestions().catch((e) => onToast(e.message))
    if (tab === 'products') loadProducts().catch((e) => onToast(e.message))
    if (tab === 'orders') loadOrders(orderSourceFilter).catch((e) => onToast(e.message))
    if (tab === 'history') loadHistories().catch((e) => onToast(e.message))
  }, [tab, orderSourceFilter])

  const saveConfigAndPreview = async (patch: Partial<PricingConfig>) => {
    if (!config) return
    const next = { ...config, ...patch }
    setConfig(next)
    try {
      await api('/admin/pricing/config', { method: 'PATCH', body: JSON.stringify(patch) })
      if (tab === 'pricing') await loadSuggestions()
    } catch (e: any) {
      onToast(e.message)
    }
  }

  const applyAllDynamicPrices = async () => {
    setBusy(true)
    try {
      const res = await api<{ updatedCount: number }>('/admin/pricing/apply', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      onToast(`Đã áp dụng giá động cho ${res.updatedCount} sản phẩm (lưu MongoDB)!`)
      await Promise.all([loadSuggestions(), loadOverview()])
    } catch (e: any) {
      onToast(e.message)
    } finally {
      setBusy(false)
    }
  }

  const runAutoDynamicPricingNow = async () => {
    setBusy(true)
    try {
      const res = await api<{ updatedCount: number; totalChecked: number; source: string; at: string }>(
        '/admin/pricing/auto-run',
        { method: 'POST', body: JSON.stringify({}) }
      )
      setLastAutoRun(new Date(res.at).toLocaleString('vi-VN'))
      onToast(
        `Chạy tự động V4-G xong: cập nhật ${res.updatedCount}/${res.totalChecked} sản phẩm (${res.source === 'ml' ? 'Python ML' : 'Fallback'})!`
      )
      await Promise.all([loadSuggestions(), loadOverview()])
    } catch (e: any) {
      onToast(e.message)
    } finally {
      setBusy(false)
    }
  }

  const updateOrderStatus = async (id: string, status: string) => {
    try {
      await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      onToast('Đã cập nhật trạng thái đơn hàng.')
      await loadOrders(orderSourceFilter)
    } catch (e: any) {
      onToast(e.message)
    }
  }

  const downloadCsv = (type: 'events' | 'orders' | 'products', source: 'all' | 'real') => {
    window.open(`/api/v1/admin/exports/${type}?source=${source}`, '_blank')
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <div className="logo-mark" style={{ background: '#1e6b50' }}>
            S
          </div>
          <div>
            <div style={{ fontWeight: 800, color: '#fff', fontSize: 15 }}>ShopMart Studio</div>
            <div style={{ fontSize: 11, color: '#9ec4b4' }}>Admin · Model V4-G</div>
          </div>
        </div>

        <button className={`admin-nav-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          <BarChart3 size={16} /> Tổng quan
        </button>
        <button className={`admin-nav-btn ${tab === 'pricing' ? 'active' : ''}`} onClick={() => setTab('pricing')}>
          <Tag size={16} /> Định giá động
        </button>
        <button className={`admin-nav-btn ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
          <Package size={16} /> Sản phẩm ({overview?.kpi?.totalProducts ?? '—'})
        </button>
        <button className={`admin-nav-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
          <ShoppingBag size={16} /> Đơn hàng
        </button>
        <button className={`admin-nav-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <History size={16} /> Lịch sử giá
        </button>
        <button className={`admin-nav-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
          <Settings size={16} /> Cài đặt
        </button>
        <button className={`admin-nav-btn ${tab === 'qr' ? 'active' : ''}`} onClick={() => setTab('qr')}>
          <QrCode size={16} /> Link & Mã QR thật
        </button>

        <div style={{ marginTop: 'auto', paddingTop: 12 }}>
          <button className="admin-nav-btn" onClick={onBackToStore}>
            <ArrowLeft size={16} /> Về cửa hàng khách
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {tab === 'overview' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 22 }}>Tổng quan Hệ thống & Model V4-G</h1>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>
                  Tách bạch rõ dữ liệu mẫu khởi tạo (<code>isSeed: true</code>) và dữ liệu khách thật qua link/QR (<code>isSeed: false</code>).
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={() => downloadCsv('events', 'real')}>
                  <Download size={14} /> CSV Hành vi thật
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => downloadCsv('orders', 'all')}>
                  <Download size={14} /> CSV Đơn hàng
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => downloadCsv('products', 'all')}>
                  <Download size={14} /> CSV Sản phẩm
                </button>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="kpi-label">Sản phẩm đang bán</div>
                <div className="kpi-val">{overview?.kpi?.totalProducts ?? 0}</div>
                <div className="kpi-sub">DummyJSON (MIT) · {overview?.kpi?.lowStockCount ?? 0} sắp hết hàng</div>
              </div>
              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="kpi-label">Đơn hàng (Khách thật / Tổng)</div>
                <div className="kpi-val">
                  {overview?.kpi?.realOrdersCount ?? 0} / {overview?.kpi?.totalOrders ?? 0}
                </div>
                <div className="kpi-sub">Doanh thu thật: {money(overview?.kpi?.realRevenue ?? 0)}</div>
              </div>
              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="kpi-label">Sự kiện hành vi NCKH (Thật)</div>
                <div className="kpi-val">{overview?.kpi?.realEventsCount ?? 0}</div>
                <div className="kpi-sub">Seed mẫu: {overview?.kpi?.seedEventsCount ?? 0} bản ghi</div>
              </div>
              <div className="panel" style={{ marginBottom: 0 }}>
                <div className="kpi-label">Tổng doanh thu (gồm Seed)</div>
                <div className="kpi-val">{money(overview?.kpi?.totalRevenue ?? 0)}</div>
                <div className="kpi-sub">{overview?.kpi?.totalUsers ?? 0} tài khoản khách hàng</div>
              </div>
            </div>

            <div className="panel" style={{ marginTop: 16 }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={16} color="var(--brand)" /> Khoảng cách lợi nhuận tới Oracle (%) — Thực nghiệm FRN-50K (40 seed holdout)
              </h3>
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer>
                  <BarChart data={overview?.modelSummary?.holdoutGapPct || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="V2" name="V2 (CVP)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="V3" name="V3 (CDL+TLC)" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="V4" name="V4 (TLC-AW)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="V4_G" name="V4-G (G-AW + PN-KM)" fill="#134e3a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel">
              <h3>Độ co giãn giá theo danh mục (Model V4 — CDL-H từ FRN-50K)</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Danh mục ShopMart</th>
                      <th>Mã FRN-50K</th>
                      <th>Số quan sát (n_obs)</th>
                      <th>γ Naive</th>
                      <th>γ Model V4</th>
                      <th>Khoảng tin cậy 95%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(overview?.modelSummary?.elasticityByCategory || {}).map(([cat, e]: any) => (
                      <tr key={cat}>
                        <td><strong>{cat}</strong></td>
                        <td>#{e.frnCategoryId}</td>
                        <td>{e.nObs.toLocaleString('vi-VN')}</td>
                        <td>{e.gammaNaive}</td>
                        <td><span className="tag green">{e.gammaV4}</span></td>
                        <td>[{e.ciV4[0]}, {e.ciV4[1]}]</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'pricing' && config && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 22 }}>Studio Định giá động (Model V4-G)</h1>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>
                  Nguồn tính toán:{' '}
                  <span className={`tag ${mlSource === 'ml' ? 'green' : 'amber'}`}>
                    {mlSource === 'ml' ? 'Python FastAPI V4-G (Henry pricing_core)' : 'Rule Fallback (An toàn khi ML tắt)'}
                  </span>
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={loadSuggestions}>
                  <RefreshCw size={14} /> Tính lại
                </button>
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={applyAllDynamicPrices}>
                  {busy ? 'Đang lưu...' : 'Áp dụng giá động vào DB'}
                </button>
              </div>
            </div>

            {/* AUTO DYNAMIC PRICING BAR (Yêu cầu mới của nhóm) */}
            <div className="auto-price-banner">
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="trust-icon" style={{ background: '#134e3a', color: '#fff' }}>
                  <Bot size={20} />
                </div>
                <div>
                  <strong style={{ fontSize: 14.5, display: 'block' }}>
                    Định giá động TỰ ĐỘNG (Model V4-G: greedyAW + PN-KM)
                  </strong>
                  <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    Không cần kéo tay — hệ thống tự đọc tồn kho, độ co giãn γ và cập nhật giá an toàn kèm lý do vào MongoDB.
                    {lastAutoRun ? ` · Chạy gần nhất: ${lastAutoRun}` : ''}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`switch-btn ${config.autoUpdate ? 'on' : ''}`}
                  onClick={() => saveConfigAndPreview({ autoUpdate: !config.autoUpdate })}
                >
                  {config.autoUpdate ? 'Tự động: ĐANG BẬT' : 'Tự động: ĐANG TẮT'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={runAutoDynamicPricingNow}
                >
                  <Zap size={14} /> {busy ? 'Đang chạy V4-G...' : 'Chạy tự động ngay'}
                </button>
              </div>
            </div>

            <div className="panel">
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-muted)', marginBottom: 10 }}>
                TINH CHỈNH THỦ CÔNG (TÙY CHỌN)
              </div>
              <div className="slider-grid">
                <div className="slider-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                    <span>Hệ số mùa vụ</span>
                    <span>{config.season.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.3"
                    step="0.05"
                    value={config.season}
                    onChange={(e) => saveConfigAndPreview({ season: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                    <span>Chỉ số nhu cầu</span>
                    <span>{config.demand.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={config.demand}
                    onChange={(e) => saveConfigAndPreview({ demand: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                    <span>Trọng số tồn kho</span>
                    <span>{config.inventoryWeight.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    value={config.inventoryWeight}
                    onChange={(e) => saveConfigAndPreview({ inventoryWeight: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                    <span>Độ nhạy giá (γ)</span>
                    <span>{config.sensitivity.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.6"
                    max="1.5"
                    step="0.05"
                    value={config.sensitivity}
                    onChange={(e) => saveConfigAndPreview({ sensitivity: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <span>Cửa sổ học thích nghi (G-AW):</span>
                {([21, 42, 90] as const).map((d) => (
                  <button
                    key={d}
                    className={`btn btn-sm ${config.windowDays === d ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => saveConfigAndPreview({ windowDays: d })}
                  >
                    {d} ngày
                  </button>
                ))}
              </div>
            </div>

            <div className="panel">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th>Danh mục</th>
                      <th>Tồn</th>
                      <th>Giá hiện tại</th>
                      <th>Gợi ý Model V4-G</th>
                      <th>Thay đổi</th>
                      <th>γ</th>
                      <th>Nhập kho (PN-KM)</th>
                      <th>Lý do đề xuất (Explainable V4)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestions.slice(0, 30).map((s) => (
                      <tr key={s._id}>
                        <td><strong>{s.name}</strong><div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{s.sku}</div></td>
                        <td>{s.category}</td>
                        <td>{s.stock}</td>
                        <td>{money(s.currentPrice)}</td>
                        <td style={{ fontWeight: 700, color: 'var(--brand)' }}>{money(s.suggestedPrice)}</td>
                        <td>
                          <span className={`tag ${s.deltaPct > 0 ? 'green' : s.deltaPct < 0 ? 'amber' : ''}`}>
                            {s.deltaPct > 0 ? `+${s.deltaPct}%` : `${s.deltaPct}%`}
                          </span>
                        </td>
                        <td>{s.gammaUsed}</td>
                        <td>{s.restockQty !== undefined ? `+${s.restockQty}` : '—'}</td>
                        <td style={{ fontSize: 12, color: 'var(--ink-muted)', minWidth: 240, lineHeight: 1.45 }}>
                          {s.explanation || 'Theo công thức Model V4-G (greedyAW + PN-KM)'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'products' && (
          <div className="panel">
            <h3>Danh mục sản phẩm ({products.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Tên sản phẩm</th>
                    <th>Danh mục</th>
                    <th>Giá gốc</th>
                    <th>Giá bán</th>
                    <th>Tồn kho</th>
                    <th>Đã bán</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p._id}>
                      <td><code>{p.sku}</code></td>
                      <td><strong>{p.name}</strong></td>
                      <td>{p.category}</td>
                      <td>{money(p.basePrice)}</td>
                      <td style={{ color: 'var(--brand)', fontWeight: 700 }}>{money(p.currentPrice)}</td>
                      <td><span className={`tag ${p.stock <= 10 ? 'red' : 'green'}`}>{p.stock}</span></td>
                      <td>{p.soldCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Quản lý đơn hàng ({orders.length})</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['all', 'real', 'seed'] as const).map((src) => (
                  <button
                    key={src}
                    className={`btn btn-sm ${orderSourceFilter === src ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setOrderSourceFilter(src)}
                  >
                    {src === 'all' ? 'Tất cả' : src === 'real' ? 'Khách thật (QR)' : 'Dữ liệu mẫu'}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>Nguồn</th>
                    <th>Khách hàng</th>
                    <th>Tổng tiền</th>
                    <th>Thanh toán</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o._id}>
                      <td><strong>{o.code}</strong></td>
                      <td>
                        <span className={`tag ${o.isSeed ? '' : 'green'}`}>
                          {o.isSeed ? 'Seed mẫu' : 'Khách thật'}
                        </span>
                      </td>
                      <td>
                        {o.customer.name}
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{o.customer.phone}</div>
                      </td>
                      <td style={{ fontWeight: 700 }}>{money(o.total)}</td>
                      <td>{o.paymentMethod}</td>
                      <td>
                        <select
                          className="select"
                          style={{ height: 30, fontSize: 12 }}
                          value={o.status}
                          onChange={(e) => updateOrderStatus(o._id, e.target.value)}
                        >
                          {Object.entries(STATUS_LABEL).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="panel">
            <h3>Lịch sử thay đổi giá động ({histories.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Sản phẩm</th>
                    <th>Giá cũ</th>
                    <th>Giá mới</th>
                    <th>%</th>
                    <th>Phiên bản</th>
                    <th>Lý do ghi nhận</th>
                  </tr>
                </thead>
                <tbody>
                  {histories.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ color: 'var(--ink-muted)', textAlign: 'center', padding: 24 }}>
                        Chưa có đợt đổi giá nào. Hãy vào tab <strong>Định giá động</strong> và bấm <strong>Chạy tự động ngay</strong>!
                      </td>
                    </tr>
                  ) : (
                    histories.map((h) => (
                      <tr key={h._id}>
                        <td style={{ fontSize: 12 }}>{new Date(h.at).toLocaleString('vi-VN')}</td>
                        <td><strong>{h.productName}</strong><div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{h.sku}</div></td>
                        <td>{money(h.oldPrice)}</td>
                        <td style={{ color: 'var(--brand)', fontWeight: 700 }}>{money(h.newPrice)}</td>
                        <td><span className={`tag ${h.deltaPct > 0 ? 'green' : 'amber'}`}>{h.deltaPct > 0 ? `+${h.deltaPct}%` : `${h.deltaPct}%`}</span></td>
                        <td><code>{h.modelVersion}</code></td>
                        <td style={{ fontSize: 12, color: 'var(--ink-muted)', minWidth: 220 }}>{h.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'settings' && config && (
          <div className="panel" style={{ maxWidth: 680 }}>
            <h3>Cài đặt cửa hàng & Lớp an toàn định giá</h3>
            <div className="form-stack">
              <div className="form-row-2">
                <div className="field">
                  <label>Tên cửa hàng</label>
                  <input
                    value={config.storeName}
                    onChange={(e) => setConfig({ ...config, storeName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Hotline</label>
                  <input
                    value={config.hotline}
                    onChange={(e) => setConfig({ ...config, hotline: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label>Mức giảm tối đa (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={config.minDiscountPct}
                    onChange={(e) => setConfig({ ...config, minDiscountPct: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Mức tăng tối đa (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={config.maxIncreasePct}
                    onChange={(e) => setConfig({ ...config, maxIncreasePct: Number(e.target.value) })}
                  />
                </div>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  saveConfigAndPreview({
                    storeName: config.storeName,
                    hotline: config.hotline,
                    minDiscountPct: config.minDiscountPct,
                    maxIncreasePct: config.maxIncreasePct,
                  })
                  onToast('Đã lưu cài đặt hệ thống!')
                }}
              >
                Lưu cài đặt
              </button>
            </div>
          </div>
        )}

        {tab === 'qr' && (
          <div className="panel" style={{ maxWidth: 640 }}>
            <h3>Chia sẻ Link & Mã QR cho khách hàng thật</h3>
            <p style={{ fontSize: 13.5, color: 'var(--ink-muted)', marginTop: 0 }}>
              Mọi khách hàng quét mã QR này trên điện thoại sẽ truy cập thẳng cửa hàng thật — thao tác xem/thêm giỏ/đặt đơn đều lưu vào <strong>MongoDB Atlas</strong> với cờ <code>isSeed: false</code>.
            </p>
            <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap', marginTop: 16 }}>
              <img
                src={qrImgUrl}
                alt="QR Code ShopMart"
                style={{ width: 200, height: 200, borderRadius: 12, border: '1px solid var(--line)', padding: 8, background: '#fff' }}
              />
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="kpi-label" style={{ marginBottom: 6 }}>Đường dẫn hiện tại</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    readOnly
                    value={storeUrl}
                    style={{ flex: 1, height: 38, border: '1px solid var(--line)', borderRadius: 8, padding: '0 10px' }}
                  />
                  <button
                    className="btn btn-primary btn-sm"
                    style={{ height: 38 }}
                    onClick={() => {
                      navigator.clipboard.writeText(storeUrl)
                      onToast('Đã sao chép đường dẫn cửa hàng!')
                    }}
                  >
                    <Copy size={14} /> Copy
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
