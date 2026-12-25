import { User } from '../models/index.js'

export async function loadUser(req, _res, next) {
  req.user = null
  const userId = req.session?.userId
  if (!userId) return next()
  try {
    const user = await User.findById(userId).select('-passwordHash').lean()
    if (!user || user.status !== 'active') {
      // Immediately revoke session if account was locked by Admin (FarmTable TC21)
      delete req.session.userId
      return next()
    }
    req.user = user
  } catch {
    req.user = null
  }
  return next()
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Vui lòng đăng nhập để thực hiện thao tác này.',
    })
  }
  return next()
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Vui lòng đăng nhập bằng tài khoản Quản trị viên.',
    })
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Bạn không có quyền truy cập khu vực Quản trị.',
    })
  }
  return next()
}
