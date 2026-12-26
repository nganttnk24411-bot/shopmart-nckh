import { useEffect, useRef, useState } from 'react'
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  Flame,
  Grid2x2,
  Headphones,
  Landmark,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Quote,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react'
import { api, discountPct, money, setCsrfToken } from './api'
import type { CartState, Order, Product, User } from './types'
import { ProductModal } from './components/ProductModal'
import { CheckoutModal } from './components/CheckoutModal'
import { AuthModal } from './components/AuthModal'
import { AdminStudio } from './components/AdminStudio'
import { AddNotice, type AddNoticeData } from './components/AddNotice'
import {
  BrandRoadmap,
  ContactPage,
  PolicyPage,
  ReviewsPage,
  StoryPage,
  type PolicyKey,
} from './components/StorePages'

const FALLBACK_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect fill="#f1f5f9" width="400" height="400"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="16">ShopMart</text></svg>'
  )

type SubCatMeta = { name: string; count: number; category: string }

export default function App() {
  const [view, setView] = useState<'store' | 'admin' | 'story' | 'reviews' | 'contact' | 'policy'>('store')
  const [activePolicy, setActivePolicy] = useState<PolicyKey>('return')
  const [user, setUser] = useState<User | null>(null)
  const [categories, setCategories] = useState<Array<{ name: string; count: number }>>([])
  const [subCategories, setSubCategories] = useState<SubCatMeta[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [hotDeals, setHotDeals] = useState<Product[]>([])
  const [totalProducts, setTotalProducts] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [category, setCategory] = useState('Tất cả')
  const [subCategory, setSubCategory] = useState('Tất cả')
  const [onSaleOnly, setOnSaleOnly] = useState(false)
  const [sort, setSort] = useState('popular')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<CartState>({ items: [], subtotal: 0, shippingFee: 0, total: 0, totalQty: 0 })
  const [cartOpen, setCartOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [authModal, setAuthModal] = useState<{ open: boolean; tab: 'login' | 'register' }>({ open: false, tab: 'login' })
  const [loginPrompt, setLoginPrompt] = useState<{ productId: string; qty: number } | null>(null)
  const [myOrders, setMyOrders] = useState<Order[] | null>(null)
  const [catMenuOpen, setCatMenuOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 120, left: 16 })
  const catBtnRef = useRef<HTMLButtonElement | null>(null)
  const [addNotice, setAddNotice] = useState<AddNoticeData | null>(null)
  const [toast, setToast] = useState('')

  const toggleCatMenu = () => {
    if (!catMenuOpen && catBtnRef.current) {
      const rect = catBtnRef.current.getBoundingClientRect()
      setMenuPos({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 300)),
      })
    }
    setCatMenuOpen((v) => !v)
  }

  useEffect(() => {
    if (!catMenuOpen) return
    const close = (e: MouseEvent) => {
      if (catBtnRef.current && catBtnRef.current.contains(e.target as Node)) return
      setCatMenuOpen(false)
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [catMenuOpen])

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200)
  }

  const refreshCart = async () => {
    const res = await api<CartState>('/cart')
    setCart(res)
  }

  useEffect(() => {
    let alive = true
    api<{ csrfToken: string; user: User | null }>('/auth/csrf')
      .then((res) => {
        if (!alive) return
        setCsrfToken(res.csrfToken)
        setUser(res.user)
        api<{ categories: Array<{ name: string; count: number }>; subCategories: SubCatMeta[] }>('/products/meta')
          .then((meta) => {
            if (!alive) return
            setCategories(meta.categories || [])
            setSubCategories(meta.subCategories || [])
          })
          .catch(() => {})
        api<{ items: Product[] }>('/products?onSale=true&sort=popular&limit=8')
          .then((deals) => {
            if (!alive) return
            const sortedDeals = (deals.items || [])
              .slice()
              .sort((a, b) => discountPct(b.basePrice, b.currentPrice) - discountPct(a.basePrice, a.currentPrice))
            setHotDeals(sortedDeals.slice(0, 4))
          })
          .catch(() => {})
        refreshCart().catch(() => {})
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1)
      setQuery(searchInput.trim())
    }, 260)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: '16',
      sort,
    })
    if (category !== 'Tất cả') params.set('category', category)
    if (subCategory !== 'Tất cả') params.set('subCategory', subCategory)
    if (onSaleOnly) params.set('onSale', 'true')
    if (query) params.set('q', query)

    api<{ items: Product[]; total: number; pages: number }>(`/products?${params.toString()}`)
      .then((res) => {
        setProducts(res.items || [])
        setTotalProducts(res.total || 0)
        setPages(res.pages || 1)
      })
      .catch((e) => showToast(e.message))
  }, [category, subCategory, onSaleOnly, sort, query, page])

  const openPage = (nextView: 'store' | 'story' | 'reviews' | 'contact') => {
    setCatMenuOpen(false)
    setView(nextView)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openPolicy = (key: PolicyKey) => {
    setCatMenuOpen(false)
    setActivePolicy(key)
    setView('policy')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const selectCategory = (cat: string, sale = false) => {
    setView('store')
    setCategory(cat)
    setSubCategory('Tất cả')
    setOnSaleOnly(sale)
    setPage(1)
    setTimeout(() => {
      document.getElementById('catalog-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const authErr = params.get('auth_error')
    const authOk = params.get('auth_success')
    if (authErr === 'google_not_configured') {
      showToast('Đăng nhập Google chưa cấu hình GOOGLE_CLIENT_ID / SECRET trên server.')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (authErr) {
      showToast('Không thể đăng nhập bằng Google. Vui lòng thử lại.')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (authOk === 'google') {
      showToast('Đăng nhập Google thành công!')
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  const addToCart = async (productId: string, qty = 1, bypassCheck = false) => {
    if (!user && !bypassCheck) {
      setLoginPrompt({ productId, qty })
      return
    }
    try {
      const res = await api<CartState>('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId, qty }),
      })
      setCart(res)
      const matched =
        products.find((p) => p._id === productId) ||
        hotDeals.find((p) => p._id === productId) ||
        res.items.find((i) => i.productId === productId)
      if (matched) {
        setAddNotice({
          id: Date.now(),
          product: { name: matched.name, image: matched.image },
          target: 'cart',
        })
      } else {
        showToast('Đã thêm sản phẩm vào giỏ hàng.')
      }
    } catch (e: any) {
      showToast(e.message)
    }
  }

  const updateCartQty = async (productId: string, qty: number) => {
    try {
      const res = await api<CartState>(`/cart/items/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ qty }),
      })
      setCart(res)
    } catch (e: any) {
      showToast(e.message)
    }
  }

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
    setView('store')
    await refreshCart().catch(() => {})
    showToast('Đã đăng xuất.')
  }

  const loadMyOrders = async () => {
    try {
      const res = await api<{ orders: Order[] }>('/orders/my')
      setMyOrders(res.orders || [])
    } catch (e: any) {
      showToast(e.message)
    }
  }

  if (view === 'admin' && user?.role === 'admin') {
    return (
      <>
        <AdminStudio onBackToStore={() => setView('store')} onToast={showToast} />
        {toast && <div className="toast">{toast}</div>}
      </>
    )
  }

  const visibleSubCats =
    category === 'Tất cả'
      ? subCategories.slice(0, 10)
      : subCategories.filter((s) => s.category === category)

  const heroTiles = (hotDeals.length === 4 ? hotDeals : products.slice(0, 4))

  const renderProductCard = (p: Product, highlightSale = false) => {
    const pct = discountPct(p.basePrice, p.currentPrice)
    const saved = Math.max(0, p.basePrice - p.currentPrice)
    return (
      <article key={p._id} className="product-card">
        <div className="product-thumb" onClick={() => setSelectedId(p._id)}>
          {pct > 0 && <span className={`disc-badge ${highlightSale || pct >= 15 ? 'hot' : ''}`}>-{pct}%</span>}
          <img
            src={p.image}
            alt={p.name}
            loading="lazy"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
            }}
          />
        </div>
        <div className="product-body">
          <div className="product-cat">{p.subCategory || p.category}</div>
          <h3 className="product-title" onClick={() => setSelectedId(p._id)}>
            {p.name}
          </h3>
          <div className="product-rating">
            <Star size={12} fill="#f59e0b" color="#f59e0b" />
            <span>{p.rating.toFixed(1)}</span>
            <span>· Đã bán {p.soldCount}</span>
          </div>
          <div className="price-row">
            <span className={`price-now ${pct > 0 ? 'sale-price' : ''}`}>{money(p.currentPrice)}</span>
            {pct > 0 && <span className="price-old">{money(p.basePrice)}</span>}
          </div>
          {saved > 0 && <div className="save-chip">Tiết kiệm {money(saved)}</div>}
          <div className="card-actions">
            <button
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              disabled={p.stock <= 0}
              onClick={() => addToCart(p._id, 1)}
            >
              {p.stock > 0 ? 'Thêm giỏ' : 'Hết hàng'}
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => setSelectedId(p._id)}>
              Xem
            </button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <>
      {/* Top retail promo strip — NO Admin button */}
      <div className="notice-bar">
        <div className="notice-inner">
          <span>
            <Truck size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Miễn phí vận chuyển cho đơn từ <strong>500.000₫</strong> · Đổi trả dễ dàng trong 30 ngày
          </span>
          <span>
            <Phone size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Hotline hỗ trợ: <strong>1800 1234</strong> (8:00 – 21:00)
          </span>
        </div>
      </div>

      {/* Prominent Brand Header + Category Navigation Bar */}
      <header className="site-header">
        <div className="header-inner">
          <button
            className="logo-btn"
            onClick={() => {
              setCategory('Tất cả')
              setSubCategory('Tất cả')
              setOnSaleOnly(false)
              setSearchInput('')
              setPage(1)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <span className="logo-mark lg">S</span>
            <span className="logo-text lg">
              <strong>ShopMart</strong>
              <span>Mua sắm thông minh</span>
            </span>
          </button>

          <div className="search-wrap">
            <Search size={16} />
            <input
              className="search-input"
              placeholder="Tìm ghế sofa, áo, giày, điện thoại, laptop, đồ bếp..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button className="search-clear" onClick={() => setSearchInput('')} aria-label="Xóa">
                <X size={15} />
              </button>
            )}
          </div>

          <div className="header-actions">
            {user?.role === 'admin' && (
              <button className="icon-pill" onClick={() => setView('admin')} title="Quản trị hệ thống">
                <LayoutDashboard size={15} />
                <span className="hide-mobile">Quản trị</span>
              </button>
            )}
            <button className="icon-pill hide-mobile" onClick={loadMyOrders}>
              Đơn hàng
            </button>
            <button className="icon-pill" data-fly-target="cart" onClick={() => setCartOpen(true)}>
              <ShoppingBag size={16} />
              <span className="hide-mobile">Giỏ</span>
              {cart.totalQty > 0 && <span className="badge-count">{cart.totalQty}</span>}
            </button>
            {user ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="icon-pill" style={{ cursor: 'default' }} title={user.email}>
                  <UserIcon size={15} />
                  <span className="hide-mobile">{user.name.split(' ').slice(-1)[0]}</span>
                </span>
                <button
                  type="button"
                  className="icon-pill"
                  onClick={logout}
                  title={`Đăng xuất (${user.email})`}
                  style={{ color: '#b42318', borderColor: '#fecdca', background: '#fef3f2', fontWeight: 600 }}
                >
                  <LogOut size={14} />
                  <span>Đăng xuất</span>
                </button>
              </div>
            ) : (
              <button className="icon-pill primary" onClick={() => setAuthModal({ open: true, tab: 'login' })}>
                Đăng nhập
              </button>
            )}
          </div>
        </div>

        <nav className="cat-navbar" aria-label="Điều hướng chính">
          <div className="cat-navbar-inner">
            <button
              className={`cat-nav-link ${view === 'store' && category === 'Tất cả' && !onSaleOnly ? 'active' : ''}`}
              onClick={() => {
                setView('store')
                setCategory('Tất cả')
                setSubCategory('Tất cả')
                setOnSaleOnly(false)
                setPage(1)
                setCatMenuOpen(false)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              Trang chủ
            </button>

            <div className="cat-dropdown-wrap">
              <button
                ref={catBtnRef}
                className="cat-nav-link dropdown-trigger featured-cat"
                onClick={toggleCatMenu}
              >
                <Grid2x2 size={15} />
                {category === 'Tất cả' ? 'Danh mục sản phẩm' : category}
                <ChevronDown size={15} style={{ transition: 'transform 0.18s', transform: catMenuOpen ? 'rotate(180deg)' : 'none' }} />
              </button>
            </div>

            <button
              className={`cat-nav-link sale ${view === 'store' && onSaleOnly ? 'active' : ''}`}
              onClick={() => {
                setCatMenuOpen(false)
                selectCategory('Tất cả', true)
              }}
            >
              <Flame size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
              Khuyến mãi hot
            </button>

            <button
              className={`cat-nav-link ${view === 'story' ? 'active' : ''}`}
              onClick={() => openPage('story')}
            >
              Câu chuyện thương hiệu
            </button>

            <button
              className={`cat-nav-link ${view === 'reviews' ? 'active' : ''}`}
              onClick={() => openPage('reviews')}
            >
              Đánh giá khách hàng
            </button>

            <button
              className={`cat-nav-link ${view === 'contact' ? 'active' : ''}`}
              onClick={() => openPage('contact')}
            >
              Liên hệ
            </button>
          </div>
        </nav>

        {catMenuOpen && (
          <div
            className="cat-mega-menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="mega-item"
              onClick={() => {
                setCatMenuOpen(false)
                selectCategory('Tất cả', false)
              }}
            >
              <span>Tất cả sản phẩm</span>
              <span className="count">{categories.reduce((s, c) => s + c.count, 0)}</span>
            </button>
            <button
              className="mega-item"
              style={{ color: '#dc2626' }}
              onClick={() => {
                setCatMenuOpen(false)
                selectCategory('Tất cả', true)
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Flame size={14} /> Đang khuyến mãi hot
              </span>
              <span className="count" style={{ background: '#fee2e2', color: '#dc2626' }}>SALE</span>
            </button>
            <div className="mega-divider" />
            {categories.map((c) => (
              <button
                key={c.name}
                className="mega-item"
                onClick={() => {
                  setCatMenuOpen(false)
                  selectCategory(c.name, false)
                }}
              >
                <span>{c.name}</span>
                <span className="count">{c.count}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {view === 'story' ? (
        <StoryPage onBack={() => openPage('store')} onExplore={() => selectCategory('Tất cả', false)} />
      ) : view === 'reviews' ? (
        <ReviewsPage onBack={() => openPage('store')} onToast={showToast} />
      ) : view === 'contact' ? (
        <ContactPage onBack={() => openPage('store')} onToast={showToast} />
      ) : view === 'policy' ? (
        <PolicyPage policy={activePolicy} onBack={() => openPage('store')} onContact={() => openPage('contact')} />
      ) : (
      <main className="container">
        {!query && category === 'Tất cả' && !onSaleOnly && page === 1 && (
          <>
            <section className="hero-grand">
              <div>
                <div className="hero-grand-badge">
                  <Sparkles size={13} /> Thành lập từ 2022 · Ưu đãi mùa mới đến 40%
                </div>
                <h1>Nâng tầm không gian sống & phong cách mỗi ngày.</h1>
                <p>
                  ShopMart được ra đời từ một mong muốn giản dị: giúp mọi gia đình Việt dễ dàng chọn mua những món đồ Nội thất, Thời trang, Gia dụng và Công nghệ chính hãng với mức giá minh bạch, xứng đáng nhất.
                </p>
                <div className="hero-cta">
                  <button className="btn btn-gold" onClick={() => selectCategory('Tất cả', true)}>
                    <Flame size={16} /> Săn deal giảm giá
                  </button>
                  <button
                    className="btn btn-glass"
                    onClick={() => document.getElementById('brand-story')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    Câu chuyện ShopMart
                  </button>
                </div>
                <div className="hero-stats">
                  <div className="hero-stat">
                    <strong>140+</strong>
                    <span>Sản phẩm tuyển chọn</span>
                  </div>
                  <div className="hero-stat">
                    <strong>12.500+</strong>
                    <span>Khách hàng tin dùng</span>
                  </div>
                  <div className="hero-stat">
                    <strong>4.9/5 ★</strong>
                    <span>Đánh giá hài lòng</span>
                  </div>
                </div>
              </div>
              <div className="hero-mosaic-float">
                {heroTiles.map((item) => {
                  const pct = discountPct(item.basePrice, item.currentPrice)
                  return (
                    <div key={item._id} className="hero-tile" onClick={() => setSelectedId(item._id)}>
                      <img
                        src={item.image}
                        alt={item.name}
                        onError={(e) => {
                          ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
                        }}
                      />
                      <span>
                        {pct > 0 ? `-${pct}% · ` : ''}
                        {money(item.currentPrice)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Trust / Service Guarantees Bar */}
            <section className="trust-bar">
              <div className="trust-item">
                <div className="trust-icon"><Truck size={19} /></div>
                <div><strong>Giao hàng toàn quốc</strong><span>Freeship đơn từ 500.000₫</span></div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><ShieldCheck size={19} /></div>
                <div><strong>Hàng chính hãng</strong><span>Kiểm tra kỹ trước khi giao</span></div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><RotateCcw size={19} /></div>
                <div><strong>Đổi trả 30 ngày</strong><span>Thủ tục nhanh gọn, minh bạch</span></div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><Headphones size={19} /></div>
                <div><strong>Hỗ trợ 24/7</strong><span>Hotline tư vấn: 1800 1234</span></div>
              </div>
            </section>

            {/* Brand Founding Story — Interactive Road Timeline */}
            <section id="brand-story" className="panel" style={{ padding: '30px 28px', borderRadius: 20, marginBottom: 28 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
                <div>
                  <div className="story-eyebrow">
                    <Sparkles size={13} /> Con đường phát triển
                  </div>
                  <h2 style={{ margin: 0, fontSize: 'clamp(22px, 2.4vw, 28px)', letterSpacing: '-0.02em' }}>
                    Câu chuyện thành lập ShopMart (2022 – 2026)
                  </h2>
                  <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    Rê chuột hoặc nhấn vào từng cột mốc trên hành trình để xem chi tiết từng giai đoạn.
                  </p>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => openPage('story')}>
                  Xem trọn câu chuyện →
                </button>
              </div>
              <BrandRoadmap compact />
            </section>

            {/* Hot Sale Showcase */}
            {hotDeals.length > 0 && (
              <section className="promo-section">
                <div className="promo-head">
                  <h2>
                    <Flame size={20} /> Giá tốt hôm nay — Tiết kiệm ngay
                  </h2>
                  <button className="btn btn-outline btn-sm" onClick={() => selectCategory('Tất cả', true)}>
                    Xem tất cả ưu đãi →
                  </button>
                </div>
                <div className="promo-grid">{hotDeals.map((p) => renderProductCard(p, true))}</div>
              </section>
            )}

            {/* Customer Testimonials */}
            <section id="reviews-section" className="reviews-section">
              <div className="section-head-center">
                <h2>Khách hàng nói gì về ShopMart?</h2>
                <p>Hơn 12.500 khách hàng đã trải nghiệm và tin tưởng mua sắm cùng chúng tôi.</p>
              </div>
              <div className="reviews-grid">
                {[
                  {
                    initials: 'MH',
                    name: 'Nguyễn Minh Hằng',
                    city: 'TP.HCM',
                    item: 'Nội thất & Trang trí',
                    quote: 'Đóng gói cực kỳ chắc chắn, giao nhanh hơn dự kiến 1 ngày. Giá sale trên web rõ ràng, nhận hàng đẹp y như hình nên mình đặt thêm lần 2 ngay!',
                  },
                  {
                    initials: 'QT',
                    name: 'Trần Quốc Tuấn',
                    city: 'Hà Nội',
                    item: 'Laptop & Phụ kiện',
                    quote: 'Lần đầu mua đồ công nghệ ở ShopMart nhưng rất ấn tượng vì tư vấn nhiệt tình, giá cạnh tranh hơn nhiều chỗ khác và hỗ trợ kiểm tra hàng kỹ trước khi thanh toán.',
                  },
                  {
                    initials: 'TL',
                    name: 'Phạm Thùy Linh',
                    city: 'Đà Nẵng',
                    item: 'Thời trang & Gia dụng',
                    quote: 'Giao diện dễ tìm đồ, săn được mấy món đồ bếp với túi xách giảm gần 20% tiết kiệm kha khá. Có chính sách đổi trả 30 ngày nên mua online cũng rất yên tâm.',
                  },
                ].map((rv) => (
                  <article key={rv.name} className="review-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#f59e0b', fontSize: 15, letterSpacing: 1 }}>★★★★★</span>
                      <Quote size={18} color="#cbd5e1" />
                    </div>
                    <p className="review-quote">“{rv.quote}”</p>
                    <div className="review-author">
                      <div className="author-avatar">{rv.initials}</div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{rv.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{rv.city} · Mua {rv.item}</div>
                        <div className="verified-pill">
                          <BadgeCheck size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                          Đã mua hàng xác thực
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}

        <div id="catalog-anchor" className="toolbar">
          <div className="pills">
            <button
              className={`pill ${category === 'Tất cả' && !onSaleOnly ? 'active' : ''}`}
              onClick={() => {
                setCategory('Tất cả')
                setSubCategory('Tất cả')
                setOnSaleOnly(false)
                setPage(1)
              }}
            >
              Tất cả
            </button>
            <button
              className={`pill ${onSaleOnly ? 'active' : ''}`}
              onClick={() => {
                setOnSaleOnly((v) => !v)
                setPage(1)
              }}
            >
              Đang giảm giá
            </button>
            {categories.map((c) => (
              <button
                key={c.name}
                className={`pill ${category === c.name ? 'active' : ''}`}
                onClick={() => {
                  setCategory(c.name)
                  setSubCategory('Tất cả')
                  setPage(1)
                }}
              >
                {c.name} ({c.count})
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <span className="result-meta">{totalProducts} sản phẩm</span>
            <select
              className="select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value)
                setPage(1)
              }}
            >
              <option value="popular">Bán chạy nhất</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
              <option value="rating">Đánh giá cao</option>
              <option value="newest">Mới nhất</option>
            </select>
          </div>
        </div>

        {/* Subcategory quick filter chips */}
        {visibleSubCats.length > 0 && (
          <div className="subcat-row">
            <button
              className={`sub-pill ${subCategory === 'Tất cả' ? 'active' : ''}`}
              onClick={() => {
                setSubCategory('Tất cả')
                setPage(1)
              }}
            >
              Tất cả dòng sản phẩm
            </button>
            {visibleSubCats.map((sc) => (
              <button
                key={sc.name}
                className={`sub-pill ${subCategory === sc.name ? 'active' : ''}`}
                onClick={() => {
                  setSubCategory(sc.name)
                  setPage(1)
                }}
              >
                {sc.name} ({sc.count})
              </button>
            ))}
          </div>
        )}

        {products.length === 0 ? (
          <div className="panel" style={{ textAlign: 'center', padding: '44px 16px' }}>
            <h3 style={{ marginBottom: 6 }}>Không tìm thấy sản phẩm phù hợp</h3>
            <p style={{ color: 'var(--ink-muted)', marginTop: 0 }}>
              Thử từ khóa khác như “ghế sofa”, “điện thoại”, “laptop”, “áo”, “giày” hoặc “bếp”.
            </p>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setSearchInput('')
                setCategory('Tất cả')
                setSubCategory('Tất cả')
                setOnSaleOnly(false)
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <section className="product-grid">{products.map((p) => renderProductCard(p))}</section>
        )}

        {pages > 1 && (
          <div className="pagination">
            <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>
              Trước
            </button>
            <span className="result-meta">
              Trang {page} / {pages}
            </span>
            <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => setPage((x) => x + 1)}>
              Sau
            </button>
          </div>
        )}
      </main>
      )}

      {/* Rich 4-column E-commerce Footer */}
      <footer id="contact-footer" className="ecom-footer">
        <div className="ecom-footer-inner">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span className="logo-mark" style={{ background: '#1d7055' }}>S</span>
              <strong style={{ color: '#fff', fontSize: 19, letterSpacing: '-0.02em' }}>ShopMart</strong>
            </div>
            <p>
              Nền tảng mua sắm trực tuyến đa ngành mang đến trải nghiệm chọn lựa tiện lợi, giá cả minh bạch và giao hàng tận nơi nhanh chóng.
            </p>
            <p style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <MapPin size={14} /> 669 Quốc lộ 1, TP. Thủ Đức, TP.HCM
            </p>
            <p style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Phone size={14} /> Hotline: 1800 1234 (Miễn phí)
            </p>
            <p style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Mail size={14} /> shmilu2006@gmail.com
            </p>
          </div>

          <div>
            <h4>Danh mục mua sắm</h4>
            <ul className="footer-links">
              <li><button onClick={() => selectCategory('Tất cả', true)}>Khuyến mãi hot hôm nay</button></li>
              {categories.map((c) => (
                <li key={c.name}>
                  <button onClick={() => selectCategory(c.name, false)}>{c.name}</button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4>Hỗ trợ khách hàng</h4>
            <ul className="footer-links">
              <li><button onClick={loadMyOrders}>Tra cứu đơn hàng</button></li>
              <li><button onClick={() => openPolicy('return')}>Chính sách đổi trả 30 ngày</button></li>
              <li><button onClick={() => openPolicy('shipping')}>Chính sách giao hàng</button></li>
              <li><button onClick={() => openPolicy('privacy')}>Bảo mật thông tin khách hàng</button></li>
              <li><button onClick={() => openPage('contact')}>Liên hệ hỗ trợ</button></li>
            </ul>
          </div>

          <div>
            <h4>Phương thức thanh toán</h4>
            <p>Hỗ trợ đa dạng hình thức thanh toán tiện lợi, an toàn cho mọi đơn hàng.</p>
            <div className="pay-badges">
              <span className="pay-badge"><Banknote size={14} /> COD · Tiền mặt</span>
              <span className="pay-badge"><QrCode size={14} /> VietQR</span>
              <span className="pay-badge"><Landmark size={14} /> Chuyển khoản</span>
              <span className="pay-badge"><Wallet size={14} /> Ví điện tử</span>
            </div>
            <p style={{ marginTop: 14, fontSize: 12, color: '#93b0a4' }}>
              * Bản trải nghiệm phục vụ thực nghiệm học thuật — không phát sinh thu tiền thật.
            </p>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 ShopMart. All rights reserved.</span>
          <span>Mua sắm dễ dàng · Giao nhanh toàn quốc</span>
        </div>
      </footer>

      {/* Cart Slide-over Drawer */}
      {cartOpen && (
        <div className="overlay drawer-mode" onClick={() => setCartOpen(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Giỏ hàng ({cart.totalQty})</h3>
              <button className="close-btn" onClick={() => setCartOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              {cart.items.length === 0 ? (
                <p style={{ color: 'var(--ink-muted)', textAlign: 'center', marginTop: 40 }}>
                  Giỏ hàng của bạn đang trống.
                </p>
              ) : (
                cart.items.map((it) => (
                  <div key={it.productId} className="cart-item">
                    <img
                      src={it.image}
                      alt={it.name}
                      onError={(e) => {
                        ;(e.currentTarget as HTMLImageElement).src = FALLBACK_IMG
                      }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{it.name}</div>
                      <div style={{ color: '#dc2626', fontWeight: 700, fontSize: 13, marginTop: 2 }}>
                        {money(it.unitPrice)}
                      </div>
                      <div className="qty-box">
                        <button onClick={() => updateCartQty(it.productId, it.qty - 1)}>-</button>
                        <span>{it.qty}</span>
                        <button onClick={() => updateCartQty(it.productId, Math.min(it.stock, it.qty + 1))}>+</button>
                      </div>
                    </div>
                    <button
                      className="close-btn"
                      onClick={() => updateCartQty(it.productId, 0)}
                      aria-label="Xóa"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="modal-foot">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13.5 }}>
                <span style={{ color: 'var(--ink-muted)' }}>Tạm tính</span>
                <strong>{money(cart.subtotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 13.5 }}>
                <span style={{ color: 'var(--ink-muted)' }}>Vận chuyển (miễn phí từ 500k)</span>
                <span>{cart.shippingFee === 0 ? 'Miễn phí' : money(cart.shippingFee)}</span>
              </div>
              <button
                className="btn btn-primary w-full"
                disabled={cart.items.length === 0}
                onClick={() => {
                  setCartOpen(false)
                  setCheckoutOpen(true)
                }}
              >
                Đặt hàng · {money(cart.total)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {selectedId && (
        <ProductModal
          productId={selectedId}
          user={user}
          onClose={() => setSelectedId(null)}
          onAddCart={addToCart}
          onSelectProduct={(id) => setSelectedId(id)}
          onToast={showToast}
        />
      )}

      {checkoutOpen && (
        <CheckoutModal
          cart={cart}
          user={user}
          onClose={() => setCheckoutOpen(false)}
          onRefreshCart={refreshCart}
          onToast={showToast}
          onSuccess={() => {
            refreshCart().catch(() => {})
          }}
        />
      )}

      {/* Friendly Login Required Prompt when Guest clicks Add to Cart */}
      {loginPrompt && (
        <div className="overlay" onClick={() => setLoginPrompt(null)}>
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Bạn chưa đăng nhập</h3>
              <button className="close-btn" onClick={() => setLoginPrompt(null)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              <ShoppingBag size={42} color="var(--brand)" style={{ margin: '0 auto 10px' }} />
              <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--ink-muted)', lineHeight: 1.55 }}>
                Vui lòng <strong>đăng nhập</strong> hoặc <strong>đăng ký tài khoản</strong> để thêm sản phẩm vào giỏ hàng và theo dõi đơn hàng dễ dàng hơn.
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => setAuthModal({ open: true, tab: 'login' })}
                >
                  Đăng nhập
                </button>
                <button
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => setAuthModal({ open: true, tab: 'register' })}
                >
                  Đăng ký ngay
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {authModal.open && (
        <AuthModal
          initialTab={authModal.tab}
          onClose={() => setAuthModal({ open: false, tab: 'login' })}
          onAuthed={async (u) => {
            setUser(u)
            setAuthModal({ open: false, tab: 'login' })
            const pending = loginPrompt
            setLoginPrompt(null)
            await refreshCart().catch(() => {})
            if (u.role === 'admin') {
              setView('admin')
              showToast('Đăng nhập Quản trị thành công!')
            } else if (pending) {
              await addToCart(pending.productId, pending.qty, true)
            } else {
              showToast(`Xin chào, ${u.name}!`)
            }
          }}
        />
      )}

      {myOrders !== null && (
        <div className="overlay" onClick={() => setMyOrders(null)}>
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Đơn hàng của bạn ({myOrders.length})</h3>
              <button className="close-btn" onClick={() => setMyOrders(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              {myOrders.length === 0 ? (
                <p style={{ color: 'var(--ink-muted)' }}>Bạn chưa có đơn hàng nào trong phiên này.</p>
              ) : (
                myOrders.map((o) => (
                  <div key={o._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--line-soft)', fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{o.code}</strong>
                      <span className="tag green">{o.status}</span>
                    </div>
                    <div style={{ color: 'var(--ink-muted)', marginTop: 4 }}>
                      {o.items.length} sản phẩm · {money(o.total)} · {o.paymentMethod}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {addNotice && <AddNotice notice={addNotice} setNotice={setAddNotice} />}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
