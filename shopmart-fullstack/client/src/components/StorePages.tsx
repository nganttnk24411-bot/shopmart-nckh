import { useState } from 'react'
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Headphones,
  Mail,
  MapPin,
  Phone,
  Quote,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react'

export type PolicyKey = 'return' | 'shipping' | 'privacy'

const MILESTONES = [
  {
    year: '2022',
    quarter: 'Q2 · Khởi nguồn',
    title: 'Góc studio đầu tiên tại TP.HCM',
    short: 'Khởi đầu từ niềm tin vào đồ nội thất tối giản & bền đẹp.',
    detail:
      'ShopMart ra đời trong một căn studio nhỏ ở Thủ Đức với 25 mẫu nội thất và đồ trang trí đầu tiên. Chúng tôi tự tay kiểm tra từng đường may, mặt gỗ và đóng gói cẩn thận từng đơn hàng để gửi tới tay khách hàng đầu tiên.',
    stat: '25 sản phẩm · 180 đơn đầu tiên',
    tag: 'Khởi nghiệp',
  },
  {
    year: '2023',
    quarter: 'Q3 · Mở rộng',
    title: 'Ra mắt nhóm Gia dụng & Đời sống',
    short: 'Đồng hành cùng căn bếp và không gian sinh hoạt hằng ngày.',
    detail:
      'Lắng nghe phản hồi của khách hàng trẻ, chúng tôi mở rộng sang dòng đồ gia dụng nhà bếp thông minh, tối ưu công năng và độ bền. Thời điểm này cũng đánh dấu cột mốc giao hàng toàn quốc 63 tỉnh thành.',
    stat: '60+ sản phẩm · 2.400 khách hàng',
    tag: 'Mở rộng',
  },
  {
    year: '2024',
    quarter: 'Q1 · Đa ngành',
    title: 'Hoàn thiện hệ sinh thái Thời trang & Phụ kiện',
    short: 'Kết hợp phong cách sống hiện đại từ nhà ra phố.',
    detail:
      'Bổ sung bộ sưu tập áo, váy, giày, túi xách, đồng hồ và kính mát tuyển chọn. Toàn bộ sản phẩm đều áp dụng chuẩn kiểm định chất lượng và chính sách đổi trả 30 ngày miễn phí.',
    stat: '105+ sản phẩm · 6.800 khách hàng',
    tag: 'Bứt phá',
  },
  {
    year: '2025',
    quarter: 'Q4 · Công nghệ',
    title: 'Tích hợp ngành Thiết bị Công nghệ & Văn phòng',
    short: 'Giải pháp làm việc gọn gàng, hiệu quả cho mọi góc bàn.',
    detail:
      'Đưa các dòng laptop, máy tính bảng, điện thoại và phụ kiện di động chính hãng lên kệ với mức giá cạnh tranh, minh bạch từng chương trình ưu đãi và cam kết bảo hành rõ ràng.',
    stat: '140+ sản phẩm · 10.200 khách hàng',
    tag: 'Đổi mới',
  },
  {
    year: '2026',
    quarter: 'Hiện tại · Vươn xa',
    title: 'Trải nghiệm mua sắm thông minh & cá nhân hóa',
    short: 'Hơn 12.500 khách hàng tin dùng trên toàn quốc.',
    detail:
      'ShopMart không ngừng nâng cấp trải nghiệm tìm kiếm, gợi ý sản phẩm đúng gu và cập nhật giá ưu đãi minh bạch mỗi ngày để mỗi lần ghé thăm của bạn đều nhẹ nhàng, an tâm và tiết kiệm.',
    stat: '144 sản phẩm · 4.9/5 ★ hài lòng',
    tag: 'Hiện tại',
  },
]

const ALL_REVIEWS = [
  {
    initials: 'MH',
    name: 'Nguyễn Minh Hằng',
    city: 'TP.HCM',
    category: 'Nội thất',
    item: 'Nội thất & Trang trí',
    rating: 5,
    date: '18/12/2026',
    quote:
      'Đóng gói cực kỳ chắc chắn, giao nhanh hơn dự kiến 1 ngày. Giá sale trên web rõ ràng, nhận hàng đẹp y như hình nên mình đặt thêm lần 2 ngay!',
  },
  {
    initials: 'QT',
    name: 'Trần Quốc Tuấn',
    city: 'Hà Nội',
    category: 'Văn phòng & Công nghệ',
    item: 'Laptop & Phụ kiện',
    rating: 5,
    date: '15/12/2026',
    quote:
      'Lần đầu mua đồ công nghệ ở ShopMart nhưng rất ấn tượng vì tư vấn nhiệt tình, giá cạnh tranh hơn nhiều chỗ khác và hỗ trợ kiểm tra hàng kỹ trước khi thanh toán.',
  },
  {
    initials: 'TL',
    name: 'Phạm Thùy Linh',
    city: 'Đà Nẵng',
    category: 'Thời trang',
    item: 'Túi xách & Váy nữ',
    rating: 5,
    date: '12/12/2026',
    quote:
      'Giao diện dễ tìm đồ, săn được túi xách với váy giảm gần 20% tiết kiệm kha khá. Có chính sách đổi trả 30 ngày nên mua online cũng rất yên tâm.',
  },
  {
    initials: 'KH',
    name: 'Lê Khắc Huy',
    city: 'Cần Thơ',
    category: 'Gia dụng',
    item: 'Dụng cụ nhà bếp',
    rating: 5,
    date: '09/12/2026',
    quote:
      'Bộ dụng cụ bếp chắc tay, dùng rất thích. Đặt buổi sáng hôm sau bên vận chuyển đã gọi giao tận nhà.',
  },
  {
    initials: 'VA',
    name: 'Võ Lan Anh',
    city: 'Hải Phòng',
    category: 'Phụ kiện',
    item: 'Đồng hồ & Kính mát',
    rating: 4,
    date: '04/12/2026',
    quote:
      'Mẫu mã đẹp và đóng hộp quà sang trọng. Mình muốn đổi size dây và được nhân viên hỗ trợ rất nhanh gọn, thân thiện.',
  },
  {
    initials: 'BN',
    name: 'Đặng Bảo Nam',
    city: 'Bình Dương',
    category: 'Nội thất',
    item: 'Bàn ghế phòng khách',
    rating: 5,
    date: '01/12/2026',
    quote:
      'Giá tốt so với chất lượng hoàn thiện. Mình thích nhất là mọi chi phí ship hay giảm giá đều hiển thị rõ ràng trước khi chốt đơn.',
  },
]

const ROAD_POINTS = [
  { x: 10, y: 74 },
  { x: 30, y: 24 },
  { x: 50, y: 76 },
  { x: 70, y: 26 },
  { x: 90, y: 66 },
]

export function BrandRoadmap({ compact = false }: { compact?: boolean }) {
  const [activeIdx, setActiveIdx] = useState(4)
  const active = MILESTONES[activeIdx]

  return (
    <div className="roadmap-wrap">
      <div className="curved-road-stage" role="list" aria-label="Hành trình phát triển ShopMart">
        <svg className="curved-road-svg" viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
          {/* Outer soft road shadow */}
          <path
            d="M 20 175 C 120 175, 190 48, 300 48 C 410 48, 390 175, 500 175 C 610 175, 590 52, 700 52 C 810 52, 820 152, 980 152"
            fill="none"
            stroke="#cfe3d8"
            strokeWidth="44"
            strokeLinecap="round"
          />
          {/* Main emerald-asphalt winding road */}
          <path
            d="M 20 175 C 120 175, 190 48, 300 48 C 410 48, 390 175, 500 175 C 610 175, 590 52, 700 52 C 810 52, 820 152, 980 152"
            fill="none"
            stroke="#134e3a"
            strokeWidth="26"
            strokeLinecap="round"
          />
          {/* Dashed center lane markings */}
          <path
            className="road-dash"
            d="M 20 175 C 120 175, 190 48, 300 48 C 410 48, 390 175, 500 175 C 610 175, 590 52, 700 52 C 810 52, 820 152, 980 152"
            fill="none"
            stroke="#fef3c7"
            strokeWidth="3"
            strokeDasharray="12 12"
            strokeLinecap="round"
          />
        </svg>

        {MILESTONES.map((m, idx) => {
          const isActive = idx === activeIdx
          const pt = ROAD_POINTS[idx]
          return (
            <button
              key={m.year}
              type="button"
              className={`curved-pin ${isActive ? 'active' : ''}`}
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              onMouseEnter={() => setActiveIdx(idx)}
              onFocus={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
            >
              <span className="node-dot">{idx + 1}</span>
              <span className="pin-badge">
                <strong>{m.year}</strong>
                {!compact && <small>{m.tag}</small>}
              </span>
            </button>
          )
        })}
      </div>

      <div key={active.year} className="roadmap-detail-card">
        <div className="roadmap-detail-top">
          <div>
            <span className="tag green">{active.quarter}</span>
            <h3>{active.year} — {active.title}</h3>
          </div>
          <div className="roadmap-stat-pill">{active.stat}</div>
        </div>
        <p className="roadmap-short">{active.short}</p>
        <p className="roadmap-desc">{active.detail}</p>
      </div>
    </div>
  )
}

export function StoryPage({
  onBack,
  onExplore,
}: {
  onBack: () => void
  onExplore: () => void
}) {
  return (
    <div className="subpage-wrap">
      <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Quay lại trang chủ
      </button>

      <section className="subpage-hero">
        <div className="hero-grand-badge">
          <Sparkles size={13} /> Hành trình xây dựng thương hiệu
        </div>
        <h1>Câu chuyện ShopMart: Từ ý tưởng nhỏ đến điểm hẹn mua sắm tin cậy.</h1>
        <p>
          Rê chuột hoặc chạm vào từng cột mốc trên con đường phát triển bên dưới để khám phá những bước ngoặt đã tạo nên ShopMart ngày hôm nay.
        </p>
      </section>

      <section className="panel" style={{ padding: '28px 26px' }}>
        <h3 style={{ marginBottom: 16, fontSize: 18 }}>Con đường phát triển (2022 – 2026)</h3>
        <BrandRoadmap />
      </section>

      <div className="values-grid">
        <div className="panel" style={{ marginBottom: 0 }}>
          <ShieldCheck size={24} color="var(--brand)" />
          <h3 style={{ marginTop: 10 }}>Chất lượng kiểm định</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)', lineHeight: 1.6 }}>
            Mỗi sản phẩm trước khi lên kệ đều được chọn lọc về độ bền, thiết kế và xuất xứ rõ ràng.
          </p>
        </div>
        <div className="panel" style={{ marginBottom: 0 }}>
          <Truck size={24} color="var(--brand)" />
          <h3 style={{ marginTop: 10 }}>Minh bạch & nhanh chóng</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)', lineHeight: 1.6 }}>
            Giá gốc, mức ưu đãi và phí vận chuyển luôn được hiển thị minh bạch trước khi đặt hàng.
          </p>
        </div>
        <div className="panel" style={{ marginBottom: 0 }}>
          <RotateCcw size={24} color="var(--brand)" />
          <h3 style={{ marginTop: 10 }}>Lấy khách hàng làm trung tâm</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)', lineHeight: 1.6 }}>
            Chính sách đổi trả 30 ngày linh hoạt cùng đội ngũ tư vấn luôn sẵn sàng hỗ trợ bạn 24/7.
          </p>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: 26 }}>
        <button className="btn btn-primary" onClick={onExplore}>
          Khám phá toàn bộ sản phẩm ShopMart
        </button>
      </div>
    </div>
  )
}

export function ReviewsPage({
  onBack,
  onToast,
}: {
  onBack: () => void
  onToast: (msg: string) => void
}) {
  const [filterCat, setFilterCat] = useState('Tất cả')
  const cats = ['Tất cả', 'Nội thất', 'Thời trang', 'Gia dụng', 'Văn phòng & Công nghệ', 'Phụ kiện']
  const list = filterCat === 'Tất cả' ? ALL_REVIEWS : ALL_REVIEWS.filter((r) => r.category === filterCat)

  const bars = [
    { star: 5, pct: 86 },
    { star: 4, pct: 11 },
    { star: 3, pct: 2 },
    { star: 2, pct: 1 },
    { star: 1, pct: 0 },
  ]

  return (
    <div className="subpage-wrap">
      <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Quay lại trang chủ
      </button>

      <div className="panel" style={{ display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: 28, alignItems: 'center' }}>
        <div style={{ textAlign: 'center', borderRight: '1px solid var(--line-soft)', paddingRight: 20 }}>
          <div style={{ fontSize: 44, fontWeight: 800, color: 'var(--brand)', lineHeight: 1 }}>4.9</div>
          <div style={{ color: '#f59e0b', fontSize: 18, margin: '6px 0' }}>★★★★★</div>
          <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Dựa trên 12.500+ đánh giá</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {bars.map((b) => (
            <div key={b.star} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <span style={{ width: 42 }}>{b.star} ★</span>
              <div style={{ flex: 1, height: 9, background: '#eef1f0', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: `${b.pct}%`, height: '100%', background: '#f59e0b', borderRadius: 999 }} />
              </div>
              <span style={{ width: 38, textAlign: 'right', color: 'var(--ink-muted)' }}>{b.pct}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="pills" style={{ marginBottom: 16 }}>
        {cats.map((c) => (
          <button key={c} className={`pill ${filterCat === c ? 'active' : ''}`} onClick={() => setFilterCat(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="reviews-grid">
        {list.map((rv) => (
          <article key={rv.name} className="review-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: '#f59e0b', fontSize: 15 }}>{'★'.repeat(rv.rating)}</span>
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{rv.date}</span>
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

      <div className="panel" style={{ marginTop: 22, textAlign: 'center' }}>
        <Quote size={22} color="var(--brand)" style={{ margin: '0 auto 6px' }} />
        <h3 style={{ marginBottom: 6 }}>Bạn đã mua sắm tại ShopMart?</h3>
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--ink-muted)' }}>
          Mở chi tiết sản phẩm đã mua để gửi đánh giá thực tế giúp cộng đồng chọn lựa dễ dàng hơn.
        </p>
        <button className="btn btn-primary btn-sm" onClick={() => { onBack(); onToast('Chọn một sản phẩm để xem hoặc viết đánh giá!'); }}>
          Chọn sản phẩm để đánh giá
        </button>
      </div>
    </div>
  )
}

export function ContactPage({
  onBack,
  onToast,
}: {
  onBack: () => void
  onToast: (msg: string) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    setSent(true)
    onToast('ShopMart đã nhận được tin nhắn của bạn!')
  }

  return (
    <div className="subpage-wrap">
      <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Quay lại trang chủ
      </button>

      <div className="detail-grid" style={{ alignItems: 'start' }}>
        <div className="panel">
          <h2 style={{ margin: '0 0 8px' }}>Liên hệ ShopMart</h2>
          <p style={{ color: 'var(--ink-muted)', fontSize: 14, marginTop: 0, lineHeight: 1.6 }}>
            Đội ngũ chăm sóc khách hàng luôn sẵn sàng lắng nghe và giải đáp mọi thắc mắc về đơn hàng, đổi trả hoặc tư vấn sản phẩm.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 18, fontSize: 14 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="trust-icon"><MapPin size={18} /></div>
              <div><strong>Showroom & Văn phòng</strong><div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>669 Quốc lộ 1, TP. Thủ Đức, TP.HCM</div></div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="trust-icon"><Phone size={18} /></div>
              <div><strong>Hotline miễn phí</strong><div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>1800 1234</div></div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="trust-icon"><Mail size={18} /></div>
              <div><strong>Email hỗ trợ</strong><div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>shmilu2006@gmail.com</div></div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div className="trust-icon"><Clock size={18} /></div>
              <div><strong>Giờ hoạt động</strong><div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>Thứ 2 – Chủ nhật (8:00 – 21:00)</div></div>
            </div>
          </div>
        </div>

        <div className="panel">
          {sent ? (
            <div style={{ textAlign: 'center', padding: '28px 12px' }}>
              <CheckCircle2 size={46} color="var(--success)" style={{ margin: '0 auto 10px' }} />
              <h3 style={{ marginBottom: 6 }}>Đã gửi yêu cầu thành công!</h3>
              <p style={{ color: 'var(--ink-muted)', fontSize: 13.5 }}>
                Cảm ơn {name || 'bạn'}. Nhân viên hỗ trợ sẽ phản hồi qua email <strong>{email}</strong> trong thời gian sớm nhất.
              </p>
              <button className="btn btn-outline btn-sm" onClick={() => { setSent(false); setMessage('') }}>
                Gửi tin nhắn khác
              </button>
            </div>
          ) : (
            <form className="form-stack" onSubmit={handleSend}>
              <h3 style={{ margin: 0 }}>Gửi tin nhắn cho chúng tôi</h3>
              <div className="field">
                <label>Họ và tên *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" />
              </div>
              <div className="field">
                <label>Email liên hệ *</label>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="field">
                <label>Nội dung cần hỗ trợ *</label>
                <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Nhập câu hỏi về sản phẩm, vận chuyển hoặc đổi trả..." />
              </div>
              <button type="submit" className="btn btn-primary w-full">
                <Send size={15} /> Gửi tin nhắn
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

const POLICY_CONTENT: Record<PolicyKey, { title: string; subtitle: string; icon: typeof RotateCcw; sections: Array<{ h: string; p: string }> }> = {
  return: {
    title: 'Chính sách đổi trả trong 30 ngày',
    subtitle: 'Mua sắm an tâm — hỗ trợ đổi size, đổi mẫu hoặc hoàn tiền minh bạch.',
    icon: RotateCcw,
    sections: [
      { h: '1. Điều kiện áp dụng', p: 'Sản phẩm còn nguyên tem mác, chưa qua sử dụng, còn đủ hộp và phụ kiện đi kèm trong vòng 30 ngày kể từ ngày nhận hàng.' },
      { h: '2. Trường hợp miễn phí đổi trả', p: 'Giao nhầm mẫu/màu, sản phẩm bị hư hỏng trong quá trình vận chuyển hoặc lỗi kỹ thuật từ nhà sản xuất.' },
      { h: '3. Quy trình xử lý nhanh', p: 'Liên hệ Hotline 1800 1234 hoặc mục Liên hệ kèm mã đơn hàng. Nhân viên sẽ xác nhận và điều phối thu hồi tận nơi trong 24–48 giờ.' },
    ],
  },
  shipping: {
    title: 'Chính sách giao hàng toàn quốc',
    subtitle: 'Đóng gói kỹ lưỡng, giao nhanh tận nơi với biểu phí rõ ràng.',
    icon: Truck,
    sections: [
      { h: '1. Phí vận chuyển', p: 'Miễn phí vận chuyển cho mọi đơn hàng từ 500.000₫ trở lên. Các đơn dưới 500.000₫ áp dụng mức phí đồng giá 25.000₫ toàn quốc.' },
      { h: '2. Thời gian giao hàng dự kiến', p: 'Nội thành TP.HCM & Hà Nội: 1–2 ngày làm việc. Các tỉnh thành khác: 2–4 ngày làm việc tùy khu vực.' },
      { h: '3. Kiểm tra hàng khi nhận', p: 'Khách hàng được quyền kiểm tra tình trạng bên ngoài, số lượng và mẫu mã sản phẩm trước khi ký nhận thanh toán.' },
    ],
  },
  privacy: {
    title: 'Chính sách bảo mật thông tin khách hàng',
    subtitle: 'Cam kết bảo vệ quyền riêng tư và dữ liệu cá nhân của bạn.',
    icon: ShieldCheck,
    sections: [
      { h: '1. Mục đích thu thập dữ liệu', p: 'Thông tin tên, số điện thoại và địa chỉ giao hàng chỉ được sử dụng để xác nhận, xử lý và giao đơn hàng cùng hỗ trợ sau bán.' },
      { h: '2. Bảo mật tài khoản', p: 'Mật khẩu của người dùng được mã hóa một chiều an toàn; hệ thống không lưu trữ thông tin thẻ ngân hàng nhạy cảm.' },
      { h: '3. Cam kết không chia sẻ', p: 'ShopMart tuyệt đối không bán hoặc chia sẻ thông tin cá nhân của khách hàng cho bên thứ ba vì mục đích quảng cáo trái phép.' },
    ],
  },
}

export function PolicyPage({
  policy,
  onBack,
  onContact,
}: {
  policy: PolicyKey
  onBack: () => void
  onContact: () => void
}) {
  const data = POLICY_CONTENT[policy]
  const Icon = data.icon
  return (
    <div className="subpage-wrap" style={{ maxWidth: 860 }}>
      <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Quay lại trang chủ
      </button>
      <div className="panel" style={{ padding: '30px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
          <div className="trust-icon" style={{ width: 48, height: 48 }}><Icon size={24} /></div>
          <div>
            <h1 style={{ margin: 0, fontSize: 24 }}>{data.title}</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--ink-muted)', fontSize: 14 }}>{data.subtitle}</p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {data.sections.map((s) => (
            <div key={s.h} style={{ padding: '14px 16px', background: '#f7f9f8', borderRadius: 12, border: '1px solid var(--line-soft)' }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 15, color: 'var(--brand)' }}>{s.h}</h3>
              <p style={{ margin: 0, fontSize: 13.8, color: 'var(--ink-muted)', lineHeight: 1.65 }}>{s.p}</p>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--line-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Headphones size={15} /> Cần hỗ trợ thêm? Gọi miễn phí 1800 1234
          </span>
          <button className="btn btn-primary btn-sm" onClick={onContact}>
            Liên hệ hỗ trợ ngay
          </button>
        </div>
      </div>
    </div>
  )
}
