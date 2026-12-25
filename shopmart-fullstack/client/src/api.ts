let csrfToken = ''

export function setCsrfToken(token: string) {
  csrfToken = token
}

export function getCsrfToken(): string {
  if (csrfToken) return csrfToken
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

export async function api<T = any>(
  path: string,
  options: RequestInit & { idempotencyKey?: string; _retried?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  }
  const method = (options.method || 'GET').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = getCsrfToken()
    if (token) headers['X-XSRF-TOKEN'] = token
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey
  }

  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })
  const text = await res.text()
  let data: any = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { message: text }
  }
  if (!res.ok) {
    // Auto-refresh CSRF token once if session was reset (e.g. after server restart)
    if (res.status === 403 && data.error === 'CSRF_INVALID' && !options._retried) {
      const csrfRes = await fetch('/api/v1/auth/csrf', { credentials: 'include' })
      if (csrfRes.ok) {
        const csrfData = await csrfRes.json()
        if (csrfData.csrfToken) {
          setCsrfToken(csrfData.csrfToken)
          return api<T>(path, { ...options, _retried: true })
        }
      }
    }
    const err: any = new Error(data.message || `HTTP ${res.status}`)
    err.status = res.status
    err.code = data.error
    throw err
  }
  return data as T
}

export function money(val: number): string {
  return `${Math.round(val || 0).toLocaleString('vi-VN')}₫`
}

export function discountPct(base: number, current: number): number {
  if (!base || current >= base) return 0
  return Math.round(((base - current) / base) * 100)
}
