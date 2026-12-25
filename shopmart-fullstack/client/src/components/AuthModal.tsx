import { useState } from 'react'
import { X } from 'lucide-react'
import { api, setCsrfToken } from '../api'
import type { User } from '../types'

export function AuthModal({
  initialTab = 'login',
  onClose,
  onAuthed,
}: {
  initialTab?: 'login' | 'register'
  adminHint?: boolean
  onClose: () => void
  onAuthed: (user: User) => void
}) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const path = tab === 'login' ? '/auth/login' : '/auth/register'
      const body = tab === 'login' ? { email, password } : { name, email, password }
      const res = await api<{ user: User; csrfToken: string }>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      if (res.csrfToken) setCsrfToken(res.csrfToken)
      onAuthed(res.user)
    } catch (err: any) {
      setError(err.message || 'Email hoặc mật khẩu không chính xác.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{tab === 'login' ? 'Đăng nhập ShopMart' : 'Đăng ký tài khoản'}</h3>
          <button className="close-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'login' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('login')}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'register' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('register')}
            >
              Đăng ký
            </button>
          </div>

          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: 'var(--danger)',
                padding: '8px 11px',
                borderRadius: 8,
                fontSize: 13,
                marginBottom: 12,
              }}
            >
              {error}
            </div>
          )}

          <form className="form-stack" onSubmit={submit}>
            {tab === 'register' && (
              <div className="field">
                <label>Họ và tên</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Mật khẩu</label>
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Nhập mật khẩu" />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? 'Đang xử lý...' : tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
