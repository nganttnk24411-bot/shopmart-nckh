import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { api, setCsrfToken } from '../api'
import type { User } from '../types'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.07.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  )
}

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
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)

  useEffect(() => {
    api<{ google: boolean }>('/auth/providers')
      .then((res) => setGoogleEnabled(Boolean(res.google)))
      .catch(() => setGoogleEnabled(false))
  }, [])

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

  const handleGoogle = () => {
    if (googleEnabled === false) {
      setError(
        'Đăng nhập Google đang chờ cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trên server. Bạn có thể đăng nhập/đăng ký nhanh bằng Email ngay bên dưới!'
      )
      return
    }
    window.location.href = '/api/v1/auth/google'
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
          <button type="button" className="btn btn-outline w-full" onClick={handleGoogle} style={{ gap: 10, fontWeight: 600 }}>
            <GoogleIcon />
            Tiếp tục với Google
          </button>

          <div className="auth-divider">
            <span>hoặc bằng Email</span>
          </div>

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
