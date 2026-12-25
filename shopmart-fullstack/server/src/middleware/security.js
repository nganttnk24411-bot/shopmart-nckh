import crypto from 'node:crypto'

export function hasUnsafeKey(value) {
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(hasUnsafeKey)
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) return true
    if (hasUnsafeKey(value[key])) return true
  }
  return false
}

// Reject MongoDB operators ($ne, $gt, dotted keys) — inherited from FarmTable TC22
export function rejectMongoOperators(req, res, next) {
  if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query) || hasUnsafeKey(req.params)) {
    return res.status(400).json({
      error: 'INVALID_QUERY',
      message: 'Yêu cầu chứa ký tự truy vấn không hợp lệ.',
    })
  }
  return next()
}

export function ensureCsrfToken(req) {
  if (!req.session) return ''
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(24).toString('hex')
  }
  return req.session.csrfToken
}

export function attachCsrfCookie(req, res, next) {
  if (req.session) {
    const token = ensureCsrfToken(req)
    res.cookie('XSRF-TOKEN', token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    })
  }
  return next()
}

const CSRF_SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const CSRF_EXEMPT_PATHS = new Set(['/api/v1/health', '/api/v1/events'])

export function verifyCsrf(req, res, next) {
  if (CSRF_SAFE_METHODS.has(req.method)) return next()
  if (CSRF_EXEMPT_PATHS.has(req.path)) return next()
  const expected = req.session?.csrfToken
  const received = req.get('x-xsrf-token') || req.get('x-csrf-token')
  if (!expected || !received || expected !== received) {
    return res.status(403).json({
      error: 'CSRF_INVALID',
      message: 'Thiếu hoặc sai mã bảo mật CSRF. Vui lòng tải lại trang.',
    })
  }
  return next()
}

export function errorHandler(err, _req, res, _next) {
  if (err?.code === 11000) {
    return res.status(409).json({
      error: 'DUPLICATE_KEY',
      message: 'Dữ liệu đã tồn tại trong hệ thống.',
    })
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: 'INVALID_ID',
      message: 'Mã định danh không hợp lệ.',
    })
  }
  if (err?.name === 'ValidationError') {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: Object.values(err.errors || {})
        .map((e) => e.message)
        .join('; ') || 'Dữ liệu đầu vào không hợp lệ.',
    })
  }
  const status = err?.status || 500
  return res.status(status).json({
    error: err?.code || 'INTERNAL_ERROR',
    message: status < 500 ? err.message : 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.',
  })
}
