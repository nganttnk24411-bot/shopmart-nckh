import { useEffect, useState } from 'react'
import {
  Activity,
  Bot,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileBarChart,
  History,
  House,
  Leaf,
  Package,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Zap,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import '../admin.css'
import { api, money } from '../api'
import type { Order, PricingConfig, PricingSuggestion, Product } from '../types'

type AdminTab = 'overview' | 'orders' | 'pricing' | 'products' | 'reports' | 'history' | 'settings' | 'qr'

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof House }> = [
  { id: 'overview', label: 'Tổng quan', icon: House },
  { id: 'orders', label: 'Đơn hàng', icon: ShoppingBag },
  { id: 'pricing', label: 'Định giá động', icon: Tag },
  { id: 'products', label: 'Sản phẩm', icon: Package },
  { id: 'reports', label: 'Báo cáo', icon: FileBarChart },
  { id: 'history', label: 'Lịch sử giá', icon: History },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
  { id: 'qr', label: 'Link & Mã QR', icon: QrCode },
]

const STATUS_LABEL: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
}

const PIE_COLORS = ['#174b35', '#3d7a5b', '#77a979', '#c6a267', '#b8c4b0']

const TREND_SERIES = [
  { d: 'T2', rev: 34, opt: 42 },
  { d: 'T3', rev: 45, opt: 49 },
  { d: 'T4', rev: 39, opt: 47 },
  { d: 'T5', rev: 56, opt: 61 },
  { d: 'T6', rev: 51, opt: 58 },
  { d: 'T7', rev: 69, opt: 74 },
  { d: 'CN', rev: 77, opt: 82 },
]

export function AdminStudio({
  onBackToStore,
  onToast,
}: {
  onBackToStore: () => void
  onToast: (msg: string) => void
}) {
  const [tab, setTab] = useState<AdminTab>('overview')
  const [pricingSub, setPricingSub] = useState<'suggest' | 'rules'>('suggest')
  const [overview, setOverview] = useState<any>(null)
  const [config, setConfig] = useState<PricingConfig | null>(null)
  const [suggestions, setSuggestions] = useState<PricingSuggestion[]>([])
  const [mlSource, setMlSource] = useState<string>('fallback')
  const [products, setProducts] = useState<Product[]>([])
  const [searchText, setSearchText] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [histories, setHistories] = useState<any[]>([])
  const [orderSourceFilter, setOrderSourceFilter] = useState<'all' | 'real' | 'seed'>('all')
  const [lastAutoRun, setLastAutoRun] = useState('')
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
    setConfig({ ...config, ...patch })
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

  const activeNav = NAV_ITEMS.find((n) => n.id === tab)
  const filteredProducts = searchText.trim()
    ? products.filter((p) => `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(searchText.toLowerCase()))
    : products

  const pieData = (overview?.categoryStats || []).map((c: any) => ({
    name: c._id,
    value: c.products,
  }))

  return (
    <div className="ta-shell">
      {/* Thùy Anh's signature forest-green sidebar */}
      <aside className="ta-sidebar">
        <button className="ta-brand" onClick={() => setTab('overview')}>
          <span className="ta-brand-mark">
            <Leaf size={19} />
          </span>
          <span className="ta-brand-name">
            ShopMart
            <small>PRICING STUDIO</small>
          </span>
        </button>

        <div className="ta-side-caption">Quản trị hệ thống</div>
        <nav className="ta-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`ta-nav-item ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
              {tab === id && <i className="ta-active-dot" />}
            </button>
          ))}
        </nav>

        <div className="ta-side-bottom">
          <div className="ta-sys-status">
            <i className="ta-status-dot" />
            <span>MongoDB Atlas kết nối</span>
            <Check size={14} style={{ marginLeft: 'auto', color: '#a5c4a0' }} />
          </div>
          <button className="ta-store-switch" onClick={onBackToStore}>
            <span className="ta-store-avatar">
              <Store size={17} />
            </span>
            <span>
              <b>Về cửa hàng khách</b>
              <small>Xem giao diện mua sắm</small>
            </span>
            <ChevronRight size={15} />
          </button>
        </div>
      </aside>

      {/* Main Cream Paper Workspace */}
      <div className="ta-workspace">
        <header className="ta-topbar">
          <div className="ta-crumb">
            <span>ShopMart</span>
            <ChevronRight size={14} />
            <b>{activeNav?.label}</b>
          </div>

          <div className="ta-search">
            <Search size={14} />
            <input
              placeholder="Tìm sản phẩm, SKU, danh mục..."
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value)
                if (tab !== 'products' && e.target.value.trim()) setTab('products')
              }}
            />
          </div>

          <div className="ta-profile">
            <span className="ta-profile-avatar">TA</span>
            <span>
              <b>Admin Studio</b>
              <small>Model V4-G Live</small>
            </span>
          </div>
        </header>

        <main className="ta-main">
          {tab === 'overview' && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Không gian quản trị & định giá</span>
                  <h1>Tổng quan kinh doanh</h1>
                  <p>Tách bạch rõ dữ liệu mẫu khởi tạo (<code>isSeed: true</code>) và dữ liệu khách thật (<code>isSeed: false</code>).</p>
                </div>
                <button className="ta-btn ta-btn-primary" onClick={() => setTab('pricing')}>
                  <Zap size={15} /> Mở Định giá động V4-G
                </button>
              </div>

              <div className="ta-welcome">
                <div className="ta-welcome-copy">
                  <span className="ta-eyebrow"><i /> ShopMart Pricing Studio</span>
                  <h2>Điều hành giá thông minh, dựa trên dữ liệu thực nghiệm.</h2>
                  <p>
                    Hệ thống kết nối trực tiếp <strong>MongoDB Atlas</strong> và lõi thuật toán <strong>Model V4-G (greedyAW + PN-KM)</strong> — hỗ trợ cả định giá tự động lẫn tinh chỉnh thủ công kèm giải thích lý do từng mức giá.
                  </p>
                  <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
                    <button className="ta-btn ta-btn-primary" onClick={() => setTab('pricing')}>
                      Quản lý giá động
                    </button>
                    <button className="ta-btn ta-btn-outline" onClick={() => setTab('qr')}>
                      <QrCode size={14} /> Lấy Link & Mã QR
                    </button>
                  </div>
                </div>
                <div className="ta-welcome-photo">
                  <span>
                    <i className="ta-status-dot" /> Dữ liệu đồng bộ thời gian thực
                  </span>
                </div>
              </div>

              <div className="ta-metrics">
                <div className="ta-metric">
                  <div className="ta-metric-top">
                    <span>Sản phẩm đang bán</span>
                    <i className="ta-metric-icon sage"><Package size={16} /></i>
                  </div>
                  <div className="ta-metric-val">{overview?.kpi?.totalProducts ?? 0}</div>
                  <div className="ta-metric-sub">{overview?.kpi?.lowStockCount ?? 0} sản phẩm sắp hết kho</div>
                </div>
                <div className="ta-metric">
                  <div className="ta-metric-top">
                    <span>Đơn thật / Tổng đơn</span>
                    <i className="ta-metric-icon peach"><ShoppingBag size={16} /></i>
                  </div>
                  <div className="ta-metric-val">{overview?.kpi?.realOrdersCount ?? 0} / {overview?.kpi?.totalOrders ?? 0}</div>
                  <div className="ta-metric-sub">Doanh thu thật: {money(overview?.kpi?.realRevenue ?? 0)}</div>
                </div>
                <div className="ta-metric">
                  <div className="ta-metric-top">
                    <span>Hành vi khách thật</span>
                    <i className="ta-metric-icon lilac"><Activity size={16} /></i>
                  </div>
                  <div className="ta-metric-val">{overview?.kpi?.realEventsCount ?? 0}</div>
                  <div className="ta-metric-sub">Seed nền: {overview?.kpi?.seedEventsCount ?? 0} sự kiện</div>
                </div>
                <div className="ta-metric">
                  <div className="ta-metric-top">
                    <span>Tổng doanh thu</span>
                    <i className="ta-metric-icon yellow"><TrendingUp size={16} /></i>
                  </div>
                  <div className="ta-metric-val">{money(overview?.kpi?.totalRevenue ?? 0)}</div>
                  <div className="ta-metric-sub">{overview?.kpi?.totalUsers ?? 0} tài khoản khách</div>
                </div>
              </div>

              <div className="ta-grid-2">
                <div className="ta-panel" style={{ marginBottom: 0 }}>
                  <h3>Khoảng cách lợi nhuận tới Oracle (%) — Model V4-G</h3>
                  <div style={{ width: '100%', height: 265 }}>
                    <ResponsiveContainer>
                      <BarChart data={overview?.modelSummary?.holdoutGapPct || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e8e5dc" />
                        <XAxis dataKey="label" tick={{ fontSize: 11.5 }} />
                        <YAxis unit="%" tick={{ fontSize: 11.5 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="V2" name="V2 (CVP)" fill="#c6a267" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="V3" name="V3 (CDL+TLC)" fill="#77a979" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="V4" name="V4 (TLC-AW)" fill="#3d7a5b" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="V4_G" name="V4-G (G-AW + PN-KM)" fill="#174b35" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="ta-panel" style={{ marginBottom: 0 }}>
                  <h3>Cơ cấu sản phẩm theo ngành</h3>
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={2}>
                          {pieData.map((_: any, idx: number) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: 'grid', gap: 5, fontSize: 12 }}>
                    {pieData.map((c: any, idx: number) => (
                      <div key={c.name} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <i style={{ width: 8, height: 8, borderRadius: 2, background: PIE_COLORS[idx % PIE_COLORS.length], display: 'inline-block' }} />
                          {c.name}
                        </span>
                        <strong>{c.value} sp</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'pricing' && config && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Thuật toán Henry (pricing_core.py)</span>
                  <h1>Định giá động Model V4-G</h1>
                  <p>
                    Nguồn tính toán:{' '}
                    <span className={`tag ${mlSource === 'ml' ? 'green' : 'amber'}`}>
                      {mlSource === 'ml' ? 'Python FastAPI V4-G (Online)' : 'Fallback V4-G (An toàn)'}
                    </span>
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="ta-btn ta-btn-outline" onClick={loadSuggestions}>
                    <RefreshCw size={14} /> Tính lại
                  </button>
                  <button className="ta-btn ta-btn-primary" disabled={busy} onClick={applyAllDynamicPrices}>
                    {busy ? 'Đang lưu...' : 'Áp dụng giá động vào DB'}
                  </button>
                </div>
              </div>

              {/* AUTO DYNAMIC PRICING */}
              <div className="auto-price-banner" style={{ background: '#e9eee2', borderColor: '#d0dcc8' }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div className="trust-icon" style={{ background: '#174b35', color: '#fff' }}>
                    <Bot size={20} />
                  </div>
                  <div>
                    <strong style={{ fontSize: 14.5, display: 'block', color: '#23372b' }}>
                      Chế độ định giá động TỰ ĐỘNG (greedyAW + PN-KM)
                    </strong>
                    <span style={{ fontSize: 12.5, color: '#5b695d' }}>
                      Hệ thống tự đọc tồn kho, độ co giãn γ và cập nhật giá an toàn kèm lý do vào MongoDB.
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
                    className="ta-btn ta-btn-primary"
                    disabled={busy}
                    onClick={runAutoDynamicPricingNow}
                  >
                    <Zap size={14} /> {busy ? 'Đang chạy...' : 'Chạy tự động ngay'}
                  </button>
                </div>
              </div>

              <div className="ta-tabs">
                <button className={pricingSub === 'suggest' ? 'active' : ''} onClick={() => setPricingSub('suggest')}>
                  Bảng đề xuất giá & Lý do (Explainable V4)
                </button>
                <button className={pricingSub === 'rules' ? 'active' : ''} onClick={() => setPricingSub('rules')}>
                  Tinh chỉnh thủ công & Cửa sổ học
                </button>
              </div>

              {pricingSub === 'rules' && (
                <div className="ta-panel">
                  <div className="slider-grid">
                    <div className="slider-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                        <span>Hệ số mùa vụ</span><span>{config.season.toFixed(2)}x</span>
                      </div>
                      <input type="range" min="0.8" max="1.3" step="0.05" value={config.season}
                        onChange={(e) => saveConfigAndPreview({ season: Number(e.target.value) })} />
                    </div>
                    <div className="slider-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                        <span>Chỉ số nhu cầu</span><span>{config.demand.toFixed(2)}x</span>
                      </div>
                      <input type="range" min="0.7" max="1.4" step="0.05" value={config.demand}
                        onChange={(e) => saveConfigAndPreview({ demand: Number(e.target.value) })} />
                    </div>
                    <div className="slider-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                        <span>Trọng số tồn kho</span><span>{config.inventoryWeight.toFixed(2)}x</span>
                      </div>
                      <input type="range" min="0.5" max="1.5" step="0.05" value={config.inventoryWeight}
                        onChange={(e) => saveConfigAndPreview({ inventoryWeight: Number(e.target.value) })} />
                    </div>
                    <div className="slider-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                        <span>Độ nhạy giá (γ)</span><span>{config.sensitivity.toFixed(2)}x</span>
                      </div>
                      <input type="range" min="0.6" max="1.5" step="0.05" value={config.sensitivity}
                        onChange={(e) => saveConfigAndPreview({ sensitivity: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                    <span>Cửa sổ học thích nghi (G-AW):</span>
                    {([21, 42, 90] as const).map((d) => (
                      <button
                        key={d}
                        className={`ta-btn ${config.windowDays === d ? 'ta-btn-primary' : 'ta-btn-outline'}`}
                        onClick={() => saveConfigAndPreview({ windowDays: d })}
                      >
                        {d} ngày
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="ta-panel">
                <div className="ta-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Sản phẩm</th>
                        <th>Danh mục</th>
                        <th>Tồn</th>
                        <th>Giá hiện tại</th>
                        <th>Gợi ý V4-G</th>
                        <th>Thay đổi</th>
                        <th>γ</th>
                        <th>Nhập (PN-KM)</th>
                        <th>Lý do đề xuất (Explainable V4)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suggestions.slice(0, 30).map((s) => (
                        <tr key={s._id}>
                          <td><strong>{s.name}</strong><div style={{ fontSize: 11, color: '#8b9086' }}>{s.sku}</div></td>
                          <td>{s.category}</td>
                          <td>{s.stock}</td>
                          <td>{money(s.currentPrice)}</td>
                          <td style={{ fontWeight: 700, color: '#174b35' }}>{money(s.suggestedPrice)}</td>
                          <td>
                            <span className={`tag ${s.deltaPct > 0 ? 'green' : s.deltaPct < 0 ? 'amber' : ''}`}>
                              {s.deltaPct > 0 ? `+${s.deltaPct}%` : `${s.deltaPct}%`}
                            </span>
                          </td>
                          <td>{s.gammaUsed}</td>
                          <td>{s.restockQty !== undefined ? `+${s.restockQty}` : '—'}</td>
                          <td style={{ fontSize: 12, color: '#656d63', minWidth: 240, lineHeight: 1.45 }}>
                            {s.explanation || 'Theo công thức Model V4-G'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'orders' && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Đồng bộ MongoDB Atlas</span>
                  <h1>Quản lý đơn hàng ({orders.length})</h1>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['all', 'real', 'seed'] as const).map((src) => (
                    <button
                      key={src}
                      className={`ta-btn ${orderSourceFilter === src ? 'ta-btn-primary' : 'ta-btn-outline'}`}
                      onClick={() => setOrderSourceFilter(src)}
                    >
                      {src === 'all' ? 'Tất cả' : src === 'real' ? 'Khách thật (QR)' : 'Dữ liệu mẫu'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ta-panel">
                <div className="ta-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Mã đơn</th><th>Nguồn</th><th>Khách hàng</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th></tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o._id}>
                          <td><strong>{o.code}</strong></td>
                          <td><span className={`tag ${o.isSeed ? '' : 'green'}`}>{o.isSeed ? 'Seed mẫu' : 'Khách thật'}</span></td>
                          <td>{o.customer.name}<div style={{ fontSize: 11, color: '#8b9086' }}>{o.customer.phone}</div></td>
                          <td style={{ fontWeight: 700 }}>{money(o.total)}</td>
                          <td>{o.paymentMethod}</td>
                          <td>
                            <select className="select" style={{ height: 30, fontSize: 12 }} value={o.status}
                              onChange={(e) => updateOrderStatus(o._id, e.target.value)}>
                              {Object.entries(STATUS_LABEL).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
                            </select>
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
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Catalog đa ngành</span>
                  <h1>Danh mục sản phẩm ({filteredProducts.length})</h1>
                </div>
              </div>
              <div className="ta-panel">
                <div className="ta-table-wrap">
                  <table>
                    <thead><tr><th>SKU</th><th>Tên sản phẩm</th><th>Danh mục</th><th>Giá gốc</th><th>Giá bán</th><th>Tồn kho</th><th>Đã bán</th></tr></thead>
                    <tbody>
                      {filteredProducts.map((p) => (
                        <tr key={p._id}>
                          <td><code>{p.sku}</code></td>
                          <td><strong>{p.name}</strong></td>
                          <td>{p.category}</td>
                          <td>{money(p.basePrice)}</td>
                          <td style={{ color: '#174b35', fontWeight: 700 }}>{money(p.currentPrice)}</td>
                          <td><span className={`tag ${p.stock <= 10 ? 'red' : 'green'}`}>{p.stock}</span></td>
                          <td>{p.soldCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'reports' && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Báo cáo & Xuất dữ liệu NCKH</span>
                  <h1>Báo cáo hiệu quả & Xu hướng</h1>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="ta-btn ta-btn-outline" onClick={() => downloadCsv('events', 'real')}>
                    <Download size={14} /> CSV Hành vi thật
                  </button>
                  <button className="ta-btn ta-btn-outline" onClick={() => downloadCsv('orders', 'all')}>
                    <Download size={14} /> CSV Đơn hàng
                  </button>
                  <button className="ta-btn ta-btn-outline" onClick={() => downloadCsv('products', 'all')}>
                    <Download size={14} /> CSV Sản phẩm
                  </button>
                </div>
              </div>

              <div className="ta-panel">
                <h3>Xu hướng doanh thu mẫu theo tuần (minh họa)</h3>
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <AreaChart data={TREND_SERIES}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e8e5dc" />
                      <XAxis dataKey="d" />
                      <YAxis />
                      <Tooltip />
                      <Area type="monotone" dataKey="rev" name="Giá cố định" stroke="#c6a267" fill="#f5efd9" />
                      <Area type="monotone" dataKey="opt" name="Giá động V4-G" stroke="#174b35" fill="#dce7d5" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="ta-panel">
                <h3>Độ co giãn giá theo danh mục (Model V4 — FRN-50K)</h3>
                <div className="ta-table-wrap">
                  <table>
                    <thead><tr><th>Danh mục</th><th>Mã FRN-50K</th><th>n_obs</th><th>γ Naive</th><th>γ Model V4</th><th>CI 95%</th></tr></thead>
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

          {tab === 'history' && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Đối chứng nghiên cứu</span>
                  <h1>Lịch sử thay đổi giá động ({histories.length})</h1>
                </div>
              </div>
              <div className="ta-panel">
                <div className="ta-table-wrap">
                  <table>
                    <thead><tr><th>Thời gian</th><th>Sản phẩm</th><th>Giá cũ</th><th>Giá mới</th><th>%</th><th>Phiên bản</th><th>Lý do ghi nhận</th></tr></thead>
                    <tbody>
                      {histories.length === 0 ? (
                        <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#8b9086' }}>
                          Chưa có đợt đổi giá nào. Vào <strong>Định giá động</strong> → bấm <strong>Chạy tự động ngay</strong>!
                        </td></tr>
                      ) : histories.map((h) => (
                        <tr key={h._id}>
                          <td style={{ fontSize: 12 }}>{new Date(h.at).toLocaleString('vi-VN')}</td>
                          <td><strong>{h.productName}</strong><div style={{ fontSize: 11, color: '#8b9086' }}>{h.sku}</div></td>
                          <td>{money(h.oldPrice)}</td>
                          <td style={{ color: '#174b35', fontWeight: 700 }}>{money(h.newPrice)}</td>
                          <td><span className={`tag ${h.deltaPct > 0 ? 'green' : 'amber'}`}>{h.deltaPct > 0 ? `+${h.deltaPct}%` : `${h.deltaPct}%`}</span></td>
                          <td><code>{h.modelVersion}</code></td>
                          <td style={{ fontSize: 12, color: '#656d63', minWidth: 220 }}>{h.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'settings' && config && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Cấu hình hệ thống</span>
                  <h1>Cài đặt cửa hàng & Lớp an toàn</h1>
                </div>
              </div>
              <div className="ta-panel" style={{ maxWidth: 680 }}>
                <div className="form-stack">
                  <div className="form-row-2">
                    <div className="field"><label>Tên cửa hàng</label>
                      <input value={config.storeName} onChange={(e) => setConfig({ ...config, storeName: e.target.value })} />
                    </div>
                    <div className="field"><label>Hotline</label>
                      <input value={config.hotline} onChange={(e) => setConfig({ ...config, hotline: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-row-2">
                    <div className="field"><label>Mức giảm tối đa (%)</label>
                      <input type="number" min={0} max={60} value={config.minDiscountPct}
                        onChange={(e) => setConfig({ ...config, minDiscountPct: Number(e.target.value) })} />
                    </div>
                    <div className="field"><label>Mức tăng tối đa (%)</label>
                      <input type="number" min={0} max={60} value={config.maxIncreasePct}
                        onChange={(e) => setConfig({ ...config, maxIncreasePct: Number(e.target.value) })} />
                    </div>
                  </div>
                  <button className="ta-btn ta-btn-primary" onClick={() => {
                    saveConfigAndPreview({
                      storeName: config.storeName, hotline: config.hotline,
                      minDiscountPct: config.minDiscountPct, maxIncreasePct: config.maxIncreasePct,
                    })
                    onToast('Đã lưu cài đặt hệ thống!')
                  }}>Lưu cài đặt</button>
                </div>
              </div>
            </>
          )}

          {tab === 'qr' && (
            <>
              <div className="ta-heading">
                <div>
                  <span className="ta-eyebrow"><i /> Kênh thu thập dữ liệu thật</span>
                  <h1>Chia sẻ Link & Mã QR cho khách hàng</h1>
                </div>
              </div>
              <div className="ta-panel" style={{ maxWidth: 640 }}>
                <p style={{ fontSize: 13.5, color: '#5b695d', marginTop: 0 }}>
                  Mọi khách hàng quét mã QR này trên điện thoại sẽ vào thẳng cửa hàng thật — thao tác xem/thêm giỏ/đặt đơn đều lưu vào <strong>MongoDB Atlas</strong> với cờ <code>isSeed: false</code>.
                </p>
                <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap', marginTop: 16 }}>
                  <img src={qrImgUrl} alt="QR Code ShopMart"
                    style={{ width: 200, height: 200, borderRadius: 12, border: '1px solid #e8e5dc', padding: 8, background: '#fff' }} />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div className="kpi-label" style={{ marginBottom: 6 }}>Đường dẫn hiện tại</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input readOnly value={storeUrl}
                        style={{ flex: 1, height: 38, border: '1px solid #e6e4dc', borderRadius: 6, padding: '0 10px', background: '#fffefa' }} />
                      <button className="ta-btn ta-btn-primary" onClick={() => {
                        navigator.clipboard.writeText(storeUrl)
                        onToast('Đã sao chép đường dẫn cửa hàng!')
                      }}><Copy size={14} /> Copy</button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>

        <footer className="ta-footer">
          <span>© 2026 ShopMart Pricing Studio</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <i className="ta-status-dot" /> Dữ liệu MongoDB Atlas đồng bộ trực tiếp
          </span>
        </footer>
      </div>
    </div>
  )
}
