import express from 'express'
import crypto from 'node:crypto'
import helmet from 'helmet'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import session from 'express-session'
import MongoStore from 'connect-mongo'
import bcrypt from 'bcryptjs'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { fileURLToPath } from 'node:url'

import { env } from './config/env.js'
import {
  User,
  Product,
  PricingConfig,
  PriceHistory,
  Cart,
  Order,
  Event,
  Review,
  AuditLog,
} from './models/index.js'
import {
  rejectMongoOperators,
  attachCsrfCookie,
  verifyCsrf,
  ensureCsrfToken,
  errorHandler,
} from './middleware/security.js'
import { loadUser, requireAuth, requireAdmin } from './middleware/auth.js'
import { callMlPrice, callMlRecommend } from './services/mlClient.js'
import {
  stripVietnamese,
  expandSearchTerms,
  roundThousand,
  csvCell,
  makeOrderCode,
  shortHash,
} from './utils/text.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const V4_SUMMARY_PATH = path.resolve(__dirname, '../../data/model_v4_summary.json')

function loadV4Summary() {
  try {
    return JSON.parse(fs.readFileSync(V4_SUMMARY_PATH, 'utf-8'))
  } catch {
    return { modelVersion: 'V4 (CDL-H + G-AW + PN-KM)', holdoutGapPct: [], elasticityByCategory: {} }
  }
}

function getCartOwnerKey(req) {
  return req.user ? `user:${req.user._id}` : `sess:${req.sessionID}`
}

async function getGlobalConfig() {
  let cfg = await PricingConfig.findOne({ key: 'global' }).lean()
  if (!cfg) {
    cfg = (await PricingConfig.create({ key: 'global' })).toObject()
  }
  return cfg
}

async function populateCartResponse(cartDoc) {
  if (!cartDoc || !cartDoc.items?.length) {
    return { items: [], subtotal: 0, shippingFee: 0, total: 0, totalQty: 0 }
  }
  const ids = cartDoc.items.map((i) => i.productId)
  const products = await Product.find({ _id: { $in: ids }, status: 'active' }).lean()
  const byId = new Map(products.map((p) => [String(p._id), p]))
  const items = []
  let subtotal = 0
  let totalQty = 0
  for (const line of cartDoc.items) {
    const p = byId.get(String(line.productId))
    if (!p || p.stock <= 0) continue
    const qty = Math.min(line.qty, p.stock)
    const lineTotal = p.currentPrice * qty
    subtotal += lineTotal
    totalQty += qty
    items.push({
      productId: String(p._id),
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      category: p.category,
      image: p.image,
      unitPrice: p.currentPrice,
      basePrice: p.basePrice,
      stock: p.stock,
      qty,
      lineTotal,
    })
  }
  const shippingFee =
    items.length === 0 || subtotal >= env.freeShipThreshold ? 0 : env.shippingFee
  return {
    items,
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    totalQty,
  }
}

export function createApp({ mongoClient = null, enableRateLimit = true } = {}) {
  const app = express()

  app.set('trust proxy', 1)
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(
    cors({
      origin: env.clientOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  )
  app.use(express.json({ limit: '250kb' }))

  const sessionConfig = {
    name: 'shopmart.sid',
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }
  if (mongoClient) {
    sessionConfig.store = MongoStore.create({
      client: mongoClient,
      collectionName: 'sessions',
      ttl: 7 * 24 * 60 * 60,
    })
  }
  app.use(session(sessionConfig))
  app.use(attachCsrfCookie)

  if (enableRateLimit) {
    app.use(
      '/api/v1',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 400,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'RATE_LIMITED', message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.' },
      })
    )
  }

  const loginLimiter = enableRateLimit
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 12,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'TOO_MANY_ATTEMPTS', message: 'Đăng nhập sai quá nhiều lần. Vui lòng đợi 15 phút.' },
      })
    : (_req, _res, next) => next()

  app.use('/api/v1', rejectMongoOperators)
  app.use('/api/v1', loadUser)
  app.use('/api/v1', verifyCsrf)

  // ================= HEALTH =================
  app.get('/api/v1/health', async (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1
    let mlOk = false
    try {
      const controller = new AbortController()
      const t = setTimeout(() => controller.abort(), 800)
      const r = await fetch(`${env.mlServiceUrl}/health`, { signal: controller.signal })
      clearTimeout(t)
      mlOk = r.ok
    } catch {
      mlOk = false
    }
    res.json({
      status: dbReady ? 'ok' : 'degraded',
      db: dbReady ? 'connected' : 'disconnected',
      ml: mlOk ? 'online' : 'fallback',
      time: new Date().toISOString(),
    })
  })

  // ================= AUTH =================
  app.get('/api/v1/auth/providers', (_req, res) => {
    res.json({
      google: Boolean(env.googleClientId && env.googleClientSecret),
    })
  })

  app.get('/api/v1/auth/google', (req, res) => {
    if (!env.googleClientId || !env.googleClientSecret) {
      return res.redirect(`${env.clientOrigin.split(',')[0].trim()}/?auth_error=google_not_configured`)
    }
    const state = crypto.randomBytes(20).toString('hex')
    req.session.oauthState = state
    const redirectUri =
      env.googleRedirectUri ||
      `${req.protocol}://${req.get('host')}/api/v1/auth/google/callback`
    const params = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    })
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  })

  app.get('/api/v1/auth/google/callback', async (req, res) => {
    const clientBase = env.clientOrigin.split(',')[0].trim()
    try {
      const { code, state } = req.query
      if (!code || !state || state !== req.session.oauthState) {
        return res.redirect(`${clientBase}/?auth_error=invalid_oauth_state`)
      }
      delete req.session.oauthState

      const redirectUri =
        env.googleRedirectUri ||
        `${req.protocol}://${req.get('host')}/api/v1/auth/google/callback`

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: env.googleClientId,
          client_secret: env.googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      })
      if (!tokenRes.ok) {
        return res.redirect(`${clientBase}/?auth_error=google_token_failed`)
      }
      const tokenData = await tokenRes.json()
      const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      })
      if (!userInfoRes.ok) {
        return res.redirect(`${clientBase}/?auth_error=google_profile_failed`)
      }
      const profile = await userInfoRes.json()
      if (!profile.email || profile.email_verified === false) {
        return res.redirect(`${clientBase}/?auth_error=google_email_unverified`)
      }

      const normEmail = String(profile.email).toLowerCase().trim()
      let user = await User.findOne({ email: normEmail })
      if (!user) {
        const randomHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10)
        user = await User.create({
          name: String(profile.name || normEmail.split('@')[0]).trim(),
          email: normEmail,
          passwordHash: randomHash,
          role: 'buyer',
          status: 'active',
          isSeed: false,
        })
      }
      if (user.status !== 'active') {
        return res.redirect(`${clientBase}/?auth_error=account_locked`)
      }

      const guestOwner = `sess:${req.sessionID}`
      await new Promise((resolve, reject) =>
        req.session.regenerate((err) => (err ? reject(err) : resolve()))
      )
      req.session.userId = String(user._id)
      const csrfToken = ensureCsrfToken(req)

      const guestCart = await Cart.findOne({ ownerKey: guestOwner })
      if (guestCart?.items?.length) {
        const userCart = await Cart.findOne({ ownerKey: `user:${user._id}` })
        const map = new Map()
        for (const it of [...(userCart?.items || []), ...guestCart.items]) {
          const k = String(it.productId)
          map.set(k, Math.min(99, (map.get(k) || 0) + it.qty))
        }
        await Cart.findOneAndUpdate(
          { ownerKey: `user:${user._id}` },
          {
            userId: user._id,
            items: Array.from(map.entries()).map(([productId, qty]) => ({ productId, qty })),
          },
          { upsert: true }
        )
        await guestCart.deleteOne()
      }

      res.cookie('XSRF-TOKEN', csrfToken, {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.isProd,
        path: '/',
      })
      return res.redirect(`${clientBase}/?auth_success=google`)
    } catch {
      return res.redirect(`${clientBase}/?auth_error=google_callback_error`)
    }
  })

  app.get('/api/v1/auth/csrf', (req, res) => {
    const token = ensureCsrfToken(req)
    res.json({ csrfToken: token, user: req.user })
  })

  app.get('/api/v1/auth/me', (req, res) => {
    res.json({ user: req.user })
  })

  app.post('/api/v1/auth/register', async (req, res, next) => {
    try {
      const { name, email, password, phone = '', shippingAddress = '' } = req.body || {}
      if (!name || !email || !password || String(password).length < 6) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Vui lòng nhập họ tên, email và mật khẩu tối thiểu 6 ký tự.',
        })
      }
      const normEmail = String(email).toLowerCase().trim()
      const existing = await User.findOne({ email: normEmail }).lean()
      if (existing) {
        return res.status(409).json({
          error: 'EMAIL_EXISTS',
          message: 'Email này đã được đăng ký.',
        })
      }
      const passwordHash = await bcrypt.hash(String(password), 10)
      const user = await User.create({
        name: String(name).trim(),
        email: normEmail,
        phone: String(phone).trim(),
        shippingAddress: String(shippingAddress).trim(),
        passwordHash,
        role: 'buyer',
        isSeed: false,
      })

      const guestOwner = `sess:${req.sessionID}`
      await new Promise((resolve, reject) =>
        req.session.regenerate((err) => (err ? reject(err) : resolve()))
      )
      req.session.userId = String(user._id)
      const csrfToken = ensureCsrfToken(req)

      // Merge guest cart into user cart
      const guestCart = await Cart.findOne({ ownerKey: guestOwner })
      if (guestCart?.items?.length) {
        await Cart.findOneAndUpdate(
          { ownerKey: `user:${user._id}` },
          { userId: user._id, items: guestCart.items },
          { upsert: true }
        )
        await guestCart.deleteOne()
      }

      res.cookie('XSRF-TOKEN', csrfToken, {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.isProd,
        path: '/',
      })
      res.status(201).json({
        csrfToken,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          shippingAddress: user.shippingAddress,
        },
      })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/auth/login', loginLimiter, async (req, res, next) => {
    try {
      const { email, password } = req.body || {}
      if (!email || !password) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Vui lòng nhập email và mật khẩu.',
        })
      }
      const normEmail = String(email).toLowerCase().trim()
      const user = await User.findOne({ email: normEmail })
      if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
        return res.status(401).json({
          error: 'INVALID_CREDENTIALS',
          message: 'Email hoặc mật khẩu không chính xác.',
        })
      }
      if (user.status !== 'active') {
        return res.status(403).json({
          error: 'ACCOUNT_LOCKED',
          message: 'Tài khoản đã bị khóa bởi Quản trị viên.',
        })
      }

      const guestOwner = `sess:${req.sessionID}`
      await new Promise((resolve, reject) =>
        req.session.regenerate((err) => (err ? reject(err) : resolve()))
      )
      req.session.userId = String(user._id)
      const csrfToken = ensureCsrfToken(req)

      // Merge guest cart
      const guestCart = await Cart.findOne({ ownerKey: guestOwner })
      if (guestCart?.items?.length) {
        const userCart = await Cart.findOne({ ownerKey: `user:${user._id}` })
        const map = new Map()
        for (const it of [...(userCart?.items || []), ...guestCart.items]) {
          const k = String(it.productId)
          map.set(k, Math.min(99, (map.get(k) || 0) + it.qty))
        }
        await Cart.findOneAndUpdate(
          { ownerKey: `user:${user._id}` },
          {
            userId: user._id,
            items: Array.from(map.entries()).map(([productId, qty]) => ({ productId, qty })),
          },
          { upsert: true }
        )
        await guestCart.deleteOne()
      }

      res.cookie('XSRF-TOKEN', csrfToken, {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.isProd,
        path: '/',
      })
      res.json({
        csrfToken,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          shippingAddress: user.shippingAddress,
        },
      })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/auth/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err)
      res.clearCookie('shopmart.sid', { path: '/' })
      return res.json({ ok: true })
    })
  })

  // ================= CATALOG =================
  app.get('/api/v1/products/meta', async (_req, res, next) => {
    try {
      const [agg, subAgg] = await Promise.all([
        Product.aggregate([
          { $match: { status: 'active' } },
          { $group: { _id: '$category', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        Product.aggregate([
          { $match: { status: 'active', subCategory: { $ne: '' } } },
          { $group: { _id: '$subCategory', count: { $sum: 1 }, category: { $first: '$category' } } },
          { $sort: { count: -1 } },
        ]),
      ])
      const cfg = await getGlobalConfig()
      res.json({
        categories: agg.map((x) => ({ name: x._id, count: x.count })),
        subCategories: subAgg.map((x) => ({ name: x._id, count: x.count, category: x.category })),
        total: agg.reduce((s, x) => s + x.count, 0),
        storeName: cfg.storeName,
        hotline: cfg.hotline,
        freeShipThreshold: env.freeShipThreshold,
        shippingFee: env.shippingFee,
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/products', async (req, res, next) => {
    try {
      const {
        q = '',
        category = '',
        subCategory = '',
        onSale = '',
        sort = 'popular',
        minPrice,
        maxPrice,
        inStock,
        page = '1',
        limit = '24',
      } = req.query

      const filter = { status: 'active' }
      if (category && category !== 'Tất cả') filter.category = String(category)
      if (subCategory && subCategory !== 'Tất cả') filter.subCategory = String(subCategory)
      if (onSale === 'true') filter.$expr = { $lt: ['$currentPrice', '$basePrice'] }
      if (inStock === 'true') filter.stock = { $gt: 0 }
      if (q && String(q).trim()) {
        const terms = expandSearchTerms(String(q))
        filter.$or = terms.map((t) => ({
          searchText: { $regex: t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
        }))
      }
      if (minPrice !== undefined || maxPrice !== undefined) {
        filter.currentPrice = {}
        if (minPrice !== undefined && minPrice !== '') filter.currentPrice.$gte = Number(minPrice)
        if (maxPrice !== undefined && maxPrice !== '') filter.currentPrice.$lte = Number(maxPrice)
      }

      const sortMap = {
        popular: { soldCount: -1, rating: -1 },
        newest: { createdAt: -1 },
        price_asc: { currentPrice: 1 },
        price_desc: { currentPrice: -1 },
        rating: { rating: -1, soldCount: -1 },
      }
      const pNum = Math.max(1, Number(page) || 1)
      const pLimit = Math.min(100, Math.max(1, Number(limit) || 24))
      const [items, total] = await Promise.all([
        Product.find(filter)
          .sort(sortMap[sort] || sortMap.popular)
          .skip((pNum - 1) * pLimit)
          .limit(pLimit)
          .lean(),
        Product.countDocuments(filter),
      ])

      res.json({
        items,
        total,
        page: pNum,
        limit: pLimit,
        pages: Math.max(1, Math.ceil(total / pLimit)),
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/products/:idOrSlug', async (req, res, next) => {
    try {
      const key = String(req.params.idOrSlug)
      const query = mongoose.isValidObjectId(key) ? { _id: key } : { slug: key }
      const product = await Product.findOne(query).lean()
      if (!product || product.status !== 'active') {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy sản phẩm.' })
      }
      const reviews = await Review.find({ productId: product._id }).sort({ at: -1 }).limit(30).lean()
      res.json({ product, reviews })
    } catch (err) {
      next(err)
    }
  })

  // ================= RECOMMENDATIONS (ML + Fallback) =================
  app.get('/api/v1/recommendations/:productId', async (req, res, next) => {
    try {
      const { productId } = req.params
      const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 6))
      const catalog = await Product.find({ status: 'active' }).lean()
      const rec = await callMlRecommend(productId, catalog, limit)
      const byId = new Map(catalog.map((p) => [String(p._id), p]))
      const items = rec.ids.map((id) => byId.get(id)).filter(Boolean)
      res.json({ items, source: rec.source })
    } catch (err) {
      next(err)
    }
  })

  // ================= BEHAVIOR EVENTS (NCKH RESEARCH LOGS) =================
  app.post('/api/v1/events', async (req, res, next) => {
    try {
      const { productId, action, qty = 1 } = req.body || {}
      if (!mongoose.isValidObjectId(productId) || !['view', 'add_to_cart'].includes(action)) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Sự kiện không hợp lệ.' })
      }
      const product = await Product.findById(productId).lean()
      if (!product) return res.status(404).json({ error: 'NOT_FOUND' })
      await Event.create({
        userId: req.user?._id || null,
        sessionKey: req.sessionID,
        productId: product._id,
        action,
        priceShown: product.currentPrice,
        basePriceShown: product.basePrice,
        stockAtTime: product.stock,
        qty: Math.max(1, Math.min(99, Number(qty) || 1)),
        isSeed: false,
      })
      res.status(201).json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // ================= CART (Guest + User) =================
  app.get('/api/v1/cart', async (req, res, next) => {
    try {
      const cart = await Cart.findOne({ ownerKey: getCartOwnerKey(req) }).lean()
      res.json(await populateCartResponse(cart))
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/cart/items', async (req, res, next) => {
    try {
      const { productId, qty = 1 } = req.body || {}
      if (!mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ error: 'INVALID_ID', message: 'Mã sản phẩm không hợp lệ.' })
      }
      const p = await Product.findOne({ _id: productId, status: 'active' }).lean()
      if (!p || p.stock <= 0) {
        return res.status(409).json({ error: 'OUT_OF_STOCK', message: 'Sản phẩm hiện đã hết hàng.' })
      }
      const addQty = Math.max(1, Math.min(99, Number(qty) || 1))
      const ownerKey = getCartOwnerKey(req)
      let cart = await Cart.findOne({ ownerKey })
      if (!cart) {
        cart = new Cart({ ownerKey, userId: req.user?._id || null, items: [] })
      }
      const idx = cart.items.findIndex((i) => String(i.productId) === String(p._id))
      if (idx >= 0) {
        cart.items[idx].qty = Math.min(p.stock, cart.items[idx].qty + addQty)
      } else {
        cart.items.push({ productId: p._id, qty: Math.min(p.stock, addQty) })
      }
      await cart.save()

      // Record real user behavior event
      await Event.create({
        userId: req.user?._id || null,
        sessionKey: req.sessionID,
        productId: p._id,
        action: 'add_to_cart',
        priceShown: p.currentPrice,
        basePriceShown: p.basePrice,
        stockAtTime: p.stock,
        qty: addQty,
        isSeed: false,
      })

      res.json(await populateCartResponse(cart.toObject()))
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/v1/cart/items/:productId', async (req, res, next) => {
    try {
      const { productId } = req.params
      const qty = Math.max(0, Math.min(99, Number(req.body?.qty ?? 1)))
      const ownerKey = getCartOwnerKey(req)
      const cart = await Cart.findOne({ ownerKey })
      if (!cart) return res.json(await populateCartResponse(null))
      if (qty === 0) {
        cart.items = cart.items.filter((i) => String(i.productId) !== String(productId))
      } else {
        const p = await Product.findById(productId).lean()
        const idx = cart.items.findIndex((i) => String(i.productId) === String(productId))
        if (idx >= 0 && p) {
          cart.items[idx].qty = Math.min(p.stock, qty)
        }
      }
      await cart.save()
      res.json(await populateCartResponse(cart.toObject()))
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/v1/cart/items/:productId', async (req, res, next) => {
    try {
      const ownerKey = getCartOwnerKey(req)
      const cart = await Cart.findOne({ ownerKey })
      if (cart) {
        cart.items = cart.items.filter((i) => String(i.productId) !== String(req.params.productId))
        await cart.save()
      }
      res.json(await populateCartResponse(cart?.toObject()))
    } catch (err) {
      next(err)
    }
  })

  // ================= ORDERS (Transaction + Idempotency + PRICE_CHANGED) =================
  app.post('/api/v1/orders', async (req, res, next) => {
    const idempotencyKey = (req.get('idempotency-key') || '').trim() || undefined
    const sessionKey = req.user ? `user:${req.user._id}` : `sess:${req.sessionID}`

    if (idempotencyKey) {
      const existing = await Order.findOne({ sessionKey, idempotencyKey }).lean()
      if (existing) {
        return res.status(200).json({ order: existing, replayed: true })
      }
    }

    const { customer, paymentMethod = 'COD', expectedItems = [] } = req.body || {}
    if (!customer?.name || !customer?.phone || !customer?.address) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.',
      })
    }

    const dbSession = await mongoose.startSession()
    try {
      let createdOrder = null
      await dbSession.withTransaction(async () => {
        const cart = await Cart.findOne({ ownerKey: sessionKey }).session(dbSession)
        const requestedItems =
          cart?.items?.length > 0
            ? cart.items.map((i) => ({ productId: String(i.productId), qty: i.qty }))
            : Array.isArray(expectedItems)
              ? expectedItems
              : []

        if (!requestedItems.length) {
          const e = new Error('Giỏ hàng đang trống.')
          e.status = 400
          e.code = 'EMPTY_CART'
          throw e
        }

        const expectedPriceMap = new Map(
          (Array.isArray(expectedItems) ? expectedItems : [])
            .filter((x) => x.productId && x.unitPrice !== undefined)
            .map((x) => [String(x.productId), Number(x.unitPrice)])
        )

        const orderItems = []
        const eventsToWrite = []
        let subtotal = 0

        for (const reqItem of requestedItems) {
          const qty = Math.max(1, Math.min(99, Number(reqItem.qty) || 1))
          const product = await Product.findOne({
            _id: reqItem.productId,
            status: 'active',
          }).session(dbSession)
          if (!product) {
            const e = new Error('Một sản phẩm trong giỏ hiện không còn kinh doanh.')
            e.status = 409
            e.code = 'PRODUCT_UNAVAILABLE'
            throw e
          }

          // Server price verification (FarmTable TC02) — critical for Dynamic Pricing!
          if (expectedPriceMap.has(String(product._id))) {
            const clientPrice = expectedPriceMap.get(String(product._id))
            if (clientPrice !== product.currentPrice) {
              const e = new Error(
                `Giá sản phẩm "${product.name}" vừa thay đổi từ ${clientPrice.toLocaleString('vi-VN')}₫ thành ${product.currentPrice.toLocaleString('vi-VN')}₫. Vui lòng kiểm tra lại giỏ hàng.`
              )
              e.status = 409
              e.code = 'PRICE_CHANGED'
              throw e
            }
          }

          // Conditional atomic stock decrement (FarmTable TC03)
          const updated = await Product.findOneAndUpdate(
            { _id: product._id, status: 'active', stock: { $gte: qty } },
            { $inc: { stock: -qty, soldCount: qty } },
            { new: true, session: dbSession }
          )
          if (!updated) {
            const e = new Error(`Sản phẩm "${product.name}" không đủ số lượng tồn kho.`)
            e.status = 409
            e.code = 'OUT_OF_STOCK'
            throw e
          }

          const lineTotal = product.currentPrice * qty
          subtotal += lineTotal
          orderItems.push({
            productId: product._id,
            sku: product.sku,
            name: product.name,
            category: product.category,
            image: product.image,
            unitPrice: product.currentPrice,
            basePrice: product.basePrice,
            qty,
            lineTotal,
          })
          eventsToWrite.push({
            userId: req.user?._id || null,
            sessionKey: req.sessionID,
            productId: product._id,
            action: 'purchase',
            priceShown: product.currentPrice,
            basePriceShown: product.basePrice,
            stockAtTime: product.stock,
            qty,
            isSeed: false,
          })
        }

        const shippingFee = subtotal >= env.freeShipThreshold ? 0 : env.shippingFee
        const total = subtotal + shippingFee

        const [orderDoc] = await Order.create(
          [
            {
              code: makeOrderCode(),
              buyerId: req.user?._id || null,
              sessionKey,
              idempotencyKey,
              customer: {
                name: String(customer.name).trim(),
                phone: String(customer.phone).trim(),
                email: String(customer.email || '').trim(),
                address: String(customer.address).trim(),
                note: String(customer.note || '').trim(),
              },
              items: orderItems,
              subtotal,
              shippingFee,
              total,
              paymentMethod: paymentMethod === 'VIETQR' ? 'VIETQR' : 'COD',
              paymentStatus: paymentMethod === 'VIETQR' ? 'paid_demo' : 'unpaid',
              status: 'pending',
              isSeed: false,
            },
          ],
          { session: dbSession }
        )

        if (eventsToWrite.length) {
          await Event.insertMany(eventsToWrite, { session: dbSession })
        }
        if (cart) {
          cart.items = []
          await cart.save({ session: dbSession })
        }
        createdOrder = orderDoc.toObject()
      })

      return res.status(201).json({ order: createdOrder, replayed: false })
    } catch (err) {
      if (idempotencyKey) {
        const existing = await Order.findOne({ sessionKey, idempotencyKey }).lean()
        if (existing) {
          return res.status(200).json({ order: existing, replayed: true })
        }
      }
      return next(err)
    } finally {
      await dbSession.endSession()
    }
  })

  app.get('/api/v1/orders/my', async (req, res, next) => {
    try {
      const ownerQuery = req.user
        ? { $or: [{ buyerId: req.user._id }, { sessionKey: `sess:${req.sessionID}` }] }
        : { sessionKey: `sess:${req.sessionID}` }
      const orders = await Order.find(ownerQuery).sort({ createdAt: -1 }).limit(50).lean()
      res.json({ orders })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/orders/:id/cancel', async (req, res, next) => {
    const dbSession = await mongoose.startSession()
    try {
      let updatedOrder = null
      await dbSession.withTransaction(async () => {
        const order = await Order.findById(req.params.id).session(dbSession)
        if (!order) {
          const e = new Error('Không tìm thấy đơn hàng.')
          e.status = 404
          throw e
        }
        const isOwner =
          (req.user && String(order.buyerId) === String(req.user._id)) ||
          order.sessionKey === `sess:${req.sessionID}` ||
          req.user?.role === 'admin'
        if (!isOwner) {
          const e = new Error('Bạn không có quyền hủy đơn hàng này.')
          e.status = 404
          throw e
        }
        if (order.status === 'cancelled') {
          updatedOrder = order.toObject()
          return
        }
        if (order.status !== 'pending' && req.user?.role !== 'admin') {
          const e = new Error('Chỉ có thể hủy đơn khi đang chờ xác nhận.')
          e.status = 409
          throw e
        }
        if (!order.stockRestored) {
          for (const it of order.items) {
            await Product.updateOne(
              { _id: it.productId },
              { $inc: { stock: it.qty, soldCount: -Math.min(it.qty, 0) } },
              { session: dbSession }
            )
          }
          order.stockRestored = true
        }
        order.status = 'cancelled'
        await order.save({ session: dbSession })
        updatedOrder = order.toObject()
      })
      res.json({ order: updatedOrder })
    } catch (err) {
      next(err)
    } finally {
      await dbSession.endSession()
    }
  })

  // ================= REVIEWS =================
  app.post('/api/v1/products/:id/reviews', requireAuth, async (req, res, next) => {
    try {
      const { rating, comment } = req.body || {}
      const rNum = Math.max(1, Math.min(5, Number(rating) || 5))
      if (!comment || String(comment).trim().length < 4) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Nội dung đánh giá tối thiểu 4 ký tự.' })
      }
      const product = await Product.findById(req.params.id)
      if (!product) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy sản phẩm.' })

      const review = await Review.create({
        productId: product._id,
        userId: req.user._id,
        userName: req.user.name,
        rating: rNum,
        comment: String(comment).trim(),
        isSeed: false,
      })

      const agg = await Review.aggregate([
        { $match: { productId: product._id } },
        { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ])
      if (agg[0]) {
        product.rating = Number(agg[0].avg.toFixed(1))
        product.reviewCount = agg[0].count
        await product.save()
      }
      res.status(201).json({ review })
    } catch (err) {
      next(err)
    }
  })

  // ================= ADMIN (RBAC STRICT) =================
  app.get('/api/v1/admin/overview', requireAdmin, async (_req, res, next) => {
    try {
      const [
        totalProducts,
        lowStockCount,
        ordersAll,
        realOrdersCount,
        realEventsCount,
        seedEventsCount,
        totalUsers,
        cfg,
        recentHistories,
      ] = await Promise.all([
        Product.countDocuments({ status: 'active' }),
        Product.countDocuments({ status: 'active', stock: { $lte: 10 } }),
        Order.find({ status: { $ne: 'cancelled' } }).select('total isSeed createdAt status').lean(),
        Order.countDocuments({ isSeed: false }),
        Event.countDocuments({ isSeed: false }),
        Event.countDocuments({ isSeed: true }),
        User.countDocuments({ role: 'buyer' }),
        getGlobalConfig(),
        PriceHistory.find().sort({ at: -1 }).limit(12).lean(),
      ])

      const totalRevenue = ordersAll.reduce((s, o) => s + (o.total || 0), 0)
      const realRevenue = ordersAll.filter((o) => !o.isSeed).reduce((s, o) => s + (o.total || 0), 0)

      const categoryStats = await Product.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$category',
            products: { $sum: 1 },
            avgPrice: { $avg: '$currentPrice' },
            totalStock: { $sum: '$stock' },
            totalSold: { $sum: '$soldCount' },
          },
        },
        { $sort: { totalSold: -1 } },
      ])

      res.json({
        kpi: {
          totalProducts,
          lowStockCount,
          totalOrders: ordersAll.length,
          realOrdersCount,
          totalRevenue,
          realRevenue,
          totalUsers,
          realEventsCount,
          seedEventsCount,
        },
        config: cfg,
        categoryStats,
        recentPriceHistories: recentHistories,
        modelSummary: loadV4Summary(),
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/admin/products', requireAdmin, async (req, res, next) => {
    try {
      const { q = '', category = '' } = req.query
      const filter = {}
      if (category && category !== 'Tất cả') filter.category = String(category)
      if (q && String(q).trim()) {
        filter.searchText = { $regex: stripVietnamese(String(q)), $options: 'i' }
      }
      const items = await Product.find(filter).sort({ updatedAt: -1 }).lean()
      res.json({ items })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/admin/products', requireAdmin, async (req, res, next) => {
    try {
      const b = req.body || {}
      const basePrice = roundThousand(b.basePrice || b.currentPrice || 100000)
      const currentPrice = roundThousand(b.currentPrice || basePrice)
      const sku = String(b.sku || `SM-${Date.now().toString().slice(-6)}`).trim()
      const product = await Product.create({
        sku,
        slug: `${stripVietnamese(b.name || 'san-pham').replace(/[^a-z0-9]+/g, '-')}-${sku.toLowerCase()}`,
        name: String(b.name).trim(),
        brand: String(b.brand || 'ShopMart Studio').trim(),
        category: b.category,
        subCategory: b.subCategory || '',
        description: b.description || '',
        image: b.image || 'https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-sofa/thumbnail.webp',
        images: b.image ? [b.image] : [],
        basePrice,
        currentPrice,
        costPrice: roundThousand(b.costPrice || basePrice * 0.58),
        minPrice: roundThousand(b.minPrice || basePrice * 0.7),
        maxPrice: roundThousand(b.maxPrice || basePrice * 1.25),
        stock: Math.max(0, Number(b.stock) || 0),
        status: b.status === 'hidden' ? 'hidden' : 'active',
        dataSource: 'Admin Created',
        isSeed: false,
      })
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'CREATE_PRODUCT',
        targetType: 'Product',
        targetId: String(product._id),
        after: { sku: product.sku, name: product.name, currentPrice: product.currentPrice },
      })
      res.status(201).json({ product })
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/v1/admin/products/:id', requireAdmin, async (req, res, next) => {
    try {
      const product = await Product.findById(req.params.id)
      if (!product) return res.status(404).json({ error: 'NOT_FOUND' })
      const before = {
        currentPrice: product.currentPrice,
        stock: product.stock,
        status: product.status,
      }
      const allowed = ['name', 'brand', 'category', 'description', 'image', 'stock', 'status']
      for (const k of allowed) {
        if (req.body[k] !== undefined) product[k] = req.body[k]
      }
      if (req.body.basePrice !== undefined) product.basePrice = roundThousand(req.body.basePrice)
      if (req.body.minPrice !== undefined) product.minPrice = roundThousand(req.body.minPrice)
      if (req.body.maxPrice !== undefined) product.maxPrice = roundThousand(req.body.maxPrice)
      if (req.body.currentPrice !== undefined) {
        const nextPrice = roundThousand(req.body.currentPrice)
        if (nextPrice !== product.currentPrice) {
          await PriceHistory.create({
            productId: product._id,
            sku: product.sku,
            productName: product.name,
            oldPrice: product.currentPrice,
            newPrice: nextPrice,
            deltaPct: Number((((nextPrice - product.currentPrice) / product.currentPrice) * 100).toFixed(1)),
            reason: req.body.reason || 'Admin chỉnh sửa thủ công',
            modelVersion: 'manual',
            actorId: req.user._id,
          })
          product.currentPrice = nextPrice
        }
      }
      await product.save()
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'UPDATE_PRODUCT',
        targetType: 'Product',
        targetId: String(product._id),
        before,
        after: {
          currentPrice: product.currentPrice,
          stock: product.stock,
          status: product.status,
        },
      })
      res.json({ product })
    } catch (err) {
      next(err)
    }
  })

  app.delete('/api/v1/admin/products/:id', requireAdmin, async (req, res, next) => {
    try {
      const deleted = await Product.findByIdAndDelete(req.params.id).lean()
      if (!deleted) return res.status(404).json({ error: 'NOT_FOUND' })
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'DELETE_PRODUCT',
        targetType: 'Product',
        targetId: String(deleted._id),
        before: { sku: deleted.sku, name: deleted.name },
      })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // Dynamic Pricing (Model V4)
  app.get('/api/v1/admin/pricing/suggestions', requireAdmin, async (req, res, next) => {
    try {
      const cfg = await getGlobalConfig()
      const category = req.query.category
      const filter = { status: 'active' }
      if (category && category !== 'Tất cả') filter.category = String(category)
      const products = await Product.find(filter).sort({ soldCount: -1 }).limit(60).lean()

      const rows = await Promise.all(
        products.map(async (p) => {
          const pred = await callMlPrice(p, cfg)
          return {
            _id: p._id,
            sku: p.sku,
            name: p.name,
            category: p.category,
            image: p.image,
            stock: p.stock,
            basePrice: p.basePrice,
            currentPrice: p.currentPrice,
            minPrice: p.minPrice,
            maxPrice: p.maxPrice,
            elasticity: p.elasticity,
            ...pred,
          }
        })
      )
      res.json({
        config: cfg,
        source: rows[0]?.source || 'fallback',
        items: rows,
      })
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/v1/admin/pricing/config', requireAdmin, async (req, res, next) => {
    try {
      const allowed = [
        'storeName',
        'contactEmail',
        'hotline',
        'dynamicPricingEnabled',
        'autoUpdate',
        'season',
        'demand',
        'inventoryWeight',
        'sensitivity',
        'windowDays',
        'minDiscountPct',
        'maxIncreasePct',
      ]
      const patch = {}
      for (const k of allowed) {
        if (req.body[k] !== undefined) patch[k] = req.body[k]
      }
      const cfg = await PricingConfig.findOneAndUpdate(
        { key: 'global' },
        { $set: patch },
        { new: true, upsert: true }
      ).lean()
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'UPDATE_PRICING_CONFIG',
        targetType: 'PricingConfig',
        targetId: 'global',
        after: patch,
      })
      res.json({ config: cfg })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/admin/pricing/apply', requireAdmin, async (req, res, next) => {
    try {
      const cfg = await getGlobalConfig()
      const { productIds = [] } = req.body || {}
      const filter = { status: 'active' }
      if (Array.isArray(productIds) && productIds.length > 0) {
        filter._id = { $in: productIds }
      }
      const products = await Product.find(filter)
      let updatedCount = 0
      const histories = []

      for (const p of products) {
        const pred = await callMlPrice(p.toObject(), cfg)
        if (pred.suggestedPrice !== p.currentPrice) {
          histories.push({
            productId: p._id,
            sku: p.sku,
            productName: p.name,
            oldPrice: p.currentPrice,
            newPrice: pred.suggestedPrice,
            deltaPct: pred.deltaPct,
            reason: pred.explanation || `Áp dụng giá động (${pred.modelVersion})`,
            modelVersion: pred.modelVersion,
            actorId: req.user._id,
          })
          p.currentPrice = pred.suggestedPrice
          await p.save()
          updatedCount++
        }
      }
      if (histories.length) {
        await PriceHistory.insertMany(histories)
      }
      res.json({ ok: true, updatedCount })
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/v1/admin/pricing/auto-run', requireAdmin, async (req, res, next) => {
    try {
      const cfg = await getGlobalConfig()
      const products = await Product.find({ status: 'active' })
      let updatedCount = 0
      let sourceUsed = 'fallback'
      const histories = []

      for (const p of products) {
        const pred = await callMlPrice(p.toObject(), cfg)
        sourceUsed = pred.source
        if (pred.suggestedPrice !== p.currentPrice) {
          histories.push({
            productId: p._id,
            sku: p.sku,
            productName: p.name,
            oldPrice: p.currentPrice,
            newPrice: pred.suggestedPrice,
            deltaPct: pred.deltaPct,
            reason: `[Tự động V4-G] ${pred.explanation || pred.modelVersion}`,
            modelVersion: pred.modelVersion,
            actorId: req.user._id,
          })
          p.currentPrice = pred.suggestedPrice
          await p.save()
          updatedCount++
        }
      }
      if (histories.length) {
        await PriceHistory.insertMany(histories)
      }
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'AUTO_DYNAMIC_PRICING_RUN',
        targetType: 'PricingConfig',
        targetId: 'global',
        after: { updatedCount, totalChecked: products.length, source: sourceUsed },
      })
      res.json({
        ok: true,
        updatedCount,
        totalChecked: products.length,
        source: sourceUsed,
        at: new Date().toISOString(),
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/admin/pricing/histories', requireAdmin, async (_req, res, next) => {
    try {
      const histories = await PriceHistory.find().sort({ at: -1 }).limit(80).lean()
      res.json({ histories })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/admin/orders', requireAdmin, async (req, res, next) => {
    try {
      const { status = '', source = 'all' } = req.query
      const filter = {}
      if (status && status !== 'all') filter.status = String(status)
      if (source === 'real') filter.isSeed = false
      if (source === 'seed') filter.isSeed = true
      const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).lean()
      res.json({ orders })
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/v1/admin/orders/:id/status', requireAdmin, async (req, res, next) => {
    try {
      const { status } = req.body || {}
      if (!['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'].includes(status)) {
        return res.status(400).json({ error: 'INVALID_STATUS', message: 'Trạng thái không hợp lệ.' })
      }
      const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true }).lean()
      if (!order) return res.status(404).json({ error: 'NOT_FOUND' })
      await AuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        action: 'UPDATE_ORDER_STATUS',
        targetType: 'Order',
        targetId: order.code,
        after: { status },
      })
      res.json({ order })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/v1/admin/audit-logs', requireAdmin, async (_req, res, next) => {
    try {
      const logs = await AuditLog.find().sort({ at: -1 }).limit(100).lean()
      res.json({ logs })
    } catch (err) {
      next(err)
    }
  })

  // Anonymized CSV export with formula-injection protection & isSeed separation
  app.get('/api/v1/admin/exports/:type', requireAdmin, async (req, res, next) => {
    try {
      const { type } = req.params
      const source = req.query.source || 'all'
      const srcFilter =
        source === 'real' ? { isSeed: false } : source === 'seed' ? { isSeed: true } : {}

      let header = []
      let rows = []

      if (type === 'events') {
        header = ['timestamp', 'user_hash', 'action', 'product_id', 'price_shown', 'base_price', 'stock_at_time', 'qty', 'is_seed']
        const docs = await Event.find(srcFilter).sort({ at: -1 }).limit(5000).lean()
        rows = docs.map((e) => [
          e.at.toISOString(),
          shortHash(e.userId || e.sessionKey),
          e.action,
          String(e.productId),
          e.priceShown,
          e.basePriceShown,
          e.stockAtTime,
          e.qty,
          e.isSeed,
        ])
      } else if (type === 'orders') {
        header = ['order_code', 'created_at', 'buyer_hash', 'subtotal', 'shipping_fee', 'total', 'payment_method', 'status', 'is_seed']
        const docs = await Order.find(srcFilter).sort({ createdAt: -1 }).limit(2000).lean()
        rows = docs.map((o) => [
          o.code,
          o.createdAt.toISOString(),
          shortHash(o.buyerId || o.sessionKey),
          o.subtotal,
          o.shippingFee,
          o.total,
          o.paymentMethod,
          o.status,
          o.isSeed,
        ])
      } else if (type === 'products') {
        header = ['sku', 'name', 'category', 'base_price', 'current_price', 'cost_price', 'stock', 'sold_count', 'gamma_v4', 'data_source']
        const docs = await Product.find().sort({ sku: 1 }).lean()
        rows = docs.map((p) => [
          p.sku,
          p.name,
          p.category,
          p.basePrice,
          p.currentPrice,
          p.costPrice,
          p.stock,
          p.soldCount,
          p.elasticity?.gamma ?? -1.5,
          p.dataSource,
        ])
      } else {
        return res.status(400).json({ error: 'INVALID_EXPORT', message: 'Loại xuất không hợp lệ.' })
      }

      const csvLines = [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))]
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="shopmart_${type}_${source}.csv"`)
      res.send('\uFEFF' + csvLines.join('\n'))
    } catch (err) {
      next(err)
    }
  })

  app.use(errorHandler)
  return app
}
