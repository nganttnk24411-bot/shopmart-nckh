import { useMemo, useState } from 'react'
import { CheckCircle2, QrCode, ShieldCheck, X } from 'lucide-react'
import { api, money } from '../api'
import type { CartState, Order, User } from '../types'

export function CheckoutModal({
  cart,
  user,
  onClose,
  onSuccess,
  onRefreshCart,
  onToast,
}: {
  cart: CartState
  user: User | null
  onClose: () => void
  onSuccess: (order: Order) => void
  onRefreshCart: () => Promise<void>
  onToast: (msg: string) => void
}) {
  const [name, setName] = useState(user?.name || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [email, setEmail] = useState(user?.email || '')
  const [address, setAddress] = useState(user?.shippingAddress || '')
  const [note, setNote] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'VIETQR'>('COD')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [doneOrder, setDoneOrder] = useState<Order | null>(null)

  const idempotencyKey = useMemo(() => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, [])

  const vietQrUrl = `https://img.vietqr.io/image/970422-0901234567-compact2.png?amount=${cart.total}&addInfo=${encodeURIComponent(
    `SHOPMART NCKH ${phone || 'DEMO'}`
  )}&accountName=${encodeURIComponent('SHOPMART NCKH DEMO')}`

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setErrorMsg('')
    try {
      const res = await api<{ order: Order }>('/orders', {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({
          customer: { name, phone, email, address, note },
          paymentMethod,
          expectedItems: cart.items.map((it) => ({
            productId: it.productId,
            qty: it.qty,
            unitPrice: it.unitPrice,
          })),
        }),
      })
      setDoneOrder(res.order)
      onSuccess(res.order)
      onToast(`Đặt hàng thành công: ${res.order.code}`)
    } catch (err: any) {
      if (err.code === 'PRICE_CHANGED') {
        setErrorMsg(`${err.message} Hệ thống đang tải lại giá mới nhất trong giỏ hàng.`)
        await onRefreshCart()
      } else {
        setErrorMsg(err.message || 'Không thể tạo đơn hàng.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()} style={{ width: 'min(540px, 100%)' }}>
        <div className="modal-head">
          <h3>{doneOrder ? 'Đặt hàng thành công' : 'Xác nhận đơn hàng'}</h3>
          <button className="close-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {doneOrder ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <CheckCircle2 size={48} color="var(--success)" style={{ margin: '0 auto 10px' }} />
              <h2 style={{ margin: '0 0 6px' }}>Cảm ơn bạn đã trải nghiệm!</h2>
              <p style={{ margin: '0 0 14px', color: 'var(--ink-muted)', fontSize: 13.5 }}>
                Mã đơn: <strong>{doneOrder.code}</strong> · Đã lưu thật vào cơ sở dữ liệu MongoDB.
              </p>
              <div
                style={{
                  textAlign: 'left',
                  background: '#f8faf9',
                  border: '1px solid var(--line)',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 13,
                  marginBottom: 16,
                }}
              >
                <div>Khách hàng: <strong>{doneOrder.customer.name}</strong> ({doneOrder.customer.phone})</div>
                <div>Địa chỉ: {doneOrder.customer.address}</div>
                <div>Tổng thanh toán: <strong style={{ color: 'var(--brand)' }}>{money(doneOrder.total)}</strong></div>
                <div>Phương thức: {doneOrder.paymentMethod === 'VIETQR' ? 'VietQR (Mô phỏng NCKH)' : 'Thanh toán khi nhận hàng (COD)'}</div>
              </div>
              <button className="btn btn-primary w-full" onClick={onClose}>
                Tiếp tục khám phá cửa hàng
              </button>
            </div>
          ) : (
            <form className="form-stack" onSubmit={handleSubmit}>
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 9,
                  padding: '8px 11px',
                  fontSize: 12.5,
                  color: '#92400e',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <ShieldCheck size={16} />
                Hệ thống phục vụ thực nghiệm NCKH — không phát sinh thu tiền thật.
              </div>

              {errorMsg && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: 'var(--danger)',
                    padding: '9px 11px',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                >
                  {errorMsg}
                </div>
              )}

              <div className="form-row-2">
                <div className="field">
                  <label>Họ và tên *</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" />
                </div>
                <div className="field">
                  <label>Số điện thoại *</label>
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901234567" />
                </div>
              </div>
              <div className="field">
                <label>Email (tùy chọn)</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="khach@example.com" />
              </div>
              <div className="field">
                <label>Địa chỉ giao hàng *</label>
                <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Số nhà, đường, quận/huyện, tỉnh/TP" />
              </div>
              <div className="field">
                <label>Ghi chú</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú giao hàng..." />
              </div>

              <div className="field">
                <label>Phương thức thanh toán</label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${paymentMethod === 'COD' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setPaymentMethod('COD')}
                  >
                    COD (Khi nhận hàng)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${paymentMethod === 'VIETQR' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setPaymentMethod('VIETQR')}
                  >
                    <QrCode size={14} /> VietQR (Mô phỏng)
                  </button>
                </div>
              </div>

              {paymentMethod === 'VIETQR' && (
                <div style={{ textAlign: 'center', background: '#f8fafc', border: '1px solid var(--line)', borderRadius: 10, padding: 12 }}>
                  <img src={vietQrUrl} alt="VietQR Demo" style={{ width: 170, margin: '0 auto 6px', borderRadius: 8 }} />
                  <small style={{ color: 'var(--ink-muted)' }}>Mã QR minh họa theo số tiền đơn hàng — không chuyển tiền thật.</small>
                </div>
              )}

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'var(--ink-muted)' }}>Tạm tính ({cart.totalQty} sản phẩm)</span>
                  <span>{money(cart.subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ color: 'var(--ink-muted)' }}>Phí vận chuyển</span>
                  <span>{cart.shippingFee === 0 ? 'Miễn phí' : money(cart.shippingFee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800 }}>
                  <span>Tổng thanh toán</span>
                  <span style={{ color: 'var(--brand)' }}>{money(cart.total)}</span>
                </div>
              </div>

              <button type="submit" className="btn btn-primary w-full" disabled={submitting || cart.items.length === 0}>
                {submitting ? 'Đang xử lý giao dịch...' : 'Xác nhận đặt hàng'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
