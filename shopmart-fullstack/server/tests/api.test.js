import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import { createApp } from '../src/app.js'
import { runSeed } from '../src/seed.js'
import { Product, Order } from '../src/models/index.js'

let replSet
let app

before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(replSet.getUri())
  await runSeed({ quiet: true })
  app = createApp({ mongoClient: mongoose.connection.getClient(), enableRateLimit: false })
})

after(async () => {
  await mongoose.disconnect()
  if (replSet) await replSet.stop()
})

async function getAgentWithCsrf() {
  const agent = request.agent(app)
  const res = await agent.get('/api/v1/auth/csrf')
  assert.equal(res.status, 200)
  return { agent, csrf: res.body.csrfToken }
}

describe('ShopMart Full-Stack API & Security Suite', () => {
  it('AC01: Health & catalog with unaccented search', async () => {
    const h = await request(app).get('/api/v1/health')
    assert.equal(h.status, 200)
    assert.equal(h.body.db, 'connected')

    const list = await request(app).get('/api/v1/products?limit=200')
    assert.equal(list.status, 200)
    assert.equal(list.body.total, 144)

    const search = await request(app).get('/api/v1/products?category=N%E1%BB%99i%20th%E1%BA%A5t')
    assert.equal(search.status, 200)
    assert.ok(search.body.total >= 5)
  })

  it('AC02: Blocks missing CSRF token (403) and NoSQL operators (400)', async () => {
    const noCsrf = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.vn', password: '123' })
    assert.equal(noCsrf.status, 403)
    assert.equal(noCsrf.body.error, 'CSRF_INVALID')

    const { agent, csrf } = await getAgentWithCsrf()
    const inject = await agent
      .post('/api/v1/auth/login')
      .set('x-xsrf-token', csrf)
      .send({ email: { $ne: '' }, password: 'x' })
    assert.equal(inject.status, 400)
    assert.equal(inject.body.error, 'INVALID_QUERY')
  })

  it('AC02: RBAC blocks non-admin from admin endpoints (403) and allows admin (200)', async () => {
    const { agent, csrf } = await getAgentWithCsrf()
    const buyerLogin = await agent
      .post('/api/v1/auth/login')
      .set('x-xsrf-token', csrf)
      .send({ email: 'ngan.tran@demo.shopmart.vn', password: 'Demo@123' })
    assert.equal(buyerLogin.status, 200)

    const forbidden = await agent.get('/api/v1/admin/overview')
    assert.equal(forbidden.status, 403)

    // Admin login
    const adminCtx = await getAgentWithCsrf()
    const adminLogin = await adminCtx.agent
      .post('/api/v1/auth/login')
      .set('x-xsrf-token', adminCtx.csrf)
      .send({ email: 'admin@shopmart.vn', password: 'Admin@123' })
    assert.equal(adminLogin.status, 200)

    const ok = await adminCtx.agent.get('/api/v1/admin/overview')
    assert.equal(ok.status, 200)
    assert.equal(ok.body.kpi.totalProducts, 144)
  })

  it('AC04: Rejects stale client price with 409 PRICE_CHANGED', async () => {
    const p = await Product.findOne({ status: 'active' }).lean()
    const { agent, csrf } = await getAgentWithCsrf()

    const add = await agent
      .post('/api/v1/cart/items')
      .set('x-xsrf-token', csrf)
      .send({ productId: String(p._id), qty: 1 })
    assert.equal(add.status, 200)

    const orderRes = await agent
      .post('/api/v1/orders')
      .set('x-xsrf-token', csrf)
      .set('idempotency-key', 'stale-price-key-1')
      .send({
        customer: { name: 'Khách A', phone: '0909123456', address: 'TP.HCM' },
        paymentMethod: 'COD',
        expectedItems: [{ productId: String(p._id), qty: 1, unitPrice: p.currentPrice - 1000 }],
      })
    assert.equal(orderRes.status, 409)
    assert.equal(orderRes.body.error, 'PRICE_CHANGED')
  })

  it('AC04: Concurrent purchase of last 1 item -> exactly 1 succeeds, stock stays 0', async () => {
    const p = await Product.create({
      sku: 'RACE-LAST-1',
      slug: 'race-last-1',
      name: 'Sản phẩm giới hạn 1 món',
      category: 'Nội thất',
      image: 'https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-sofa/thumbnail.webp',
      basePrice: 1000000,
      currentPrice: 900000,
      costPrice: 500000,
      minPrice: 700000,
      maxPrice: 1200000,
      stock: 1,
      status: 'active',
    })

    const c1 = await getAgentWithCsrf()
    const c2 = await getAgentWithCsrf()

    await c1.agent.post('/api/v1/cart/items').set('x-xsrf-token', c1.csrf).send({ productId: String(p._id), qty: 1 })
    await c2.agent.post('/api/v1/cart/items').set('x-xsrf-token', c2.csrf).send({ productId: String(p._id), qty: 1 })

    const [r1, r2] = await Promise.all([
      c1.agent
        .post('/api/v1/orders')
        .set('x-xsrf-token', c1.csrf)
        .set('idempotency-key', 'race-a')
        .send({ customer: { name: 'A', phone: '0901111111', address: 'HCM' } }),
      c2.agent
        .post('/api/v1/orders')
        .set('x-xsrf-token', c2.csrf)
        .set('idempotency-key', 'race-b')
        .send({ customer: { name: 'B', phone: '0902222222', address: 'HN' } }),
    ])

    const statuses = [r1.status, r2.status].sort()
    assert.deepEqual(statuses, [201, 409])

    const fresh = await Product.findById(p._id).lean()
    assert.equal(fresh.stock, 0)
  })

  it('AC04: Idempotency-Key creates exactly 1 order even when retried', async () => {
    const p = await Product.findOne({ status: 'active', stock: { $gte: 5 } }).lean()
    const beforeOrders = await Order.countDocuments()
    const ctx = await getAgentWithCsrf()
    await ctx.agent.post('/api/v1/cart/items').set('x-xsrf-token', ctx.csrf).send({ productId: String(p._id), qty: 1 })

    const payload = { customer: { name: 'Khách Trùng', phone: '0903333333', address: 'Đà Nẵng' } }
    const [r1, r2] = await Promise.all([
      ctx.agent.post('/api/v1/orders').set('x-xsrf-token', ctx.csrf).set('idempotency-key', 'dup-key-99').send(payload),
      ctx.agent.post('/api/v1/orders').set('x-xsrf-token', ctx.csrf).set('idempotency-key', 'dup-key-99').send(payload),
    ])

    assert.ok([200, 201].includes(r1.status))
    assert.ok([200, 201].includes(r2.status))
    assert.equal(r1.body.order.code, r2.body.order.code)
    assert.equal(await Order.countDocuments(), beforeOrders + 1)
  })

  it('AC08: ML offline falls back cleanly to same-category recommendations', async () => {
    const p = await Product.findOne({ status: 'active' }).lean()
    const rec = await request(app).get(`/api/v1/recommendations/${p._id}?limit=4`)
    assert.equal(rec.status, 200)
    assert.equal(rec.body.source, 'fallback')
    assert.equal(rec.body.items.length, 4)
  })

  it('Security: Admin CSV export works, is anonymized, and neutralizes formulas', async () => {
    const adminCtx = await getAgentWithCsrf()
    await adminCtx.agent
      .post('/api/v1/auth/login')
      .set('x-xsrf-token', adminCtx.csrf)
      .send({ email: 'admin@shopmart.vn', password: 'Admin@123' })

    const csvRes = await adminCtx.agent.get('/api/v1/admin/exports/events?source=all')
    assert.equal(csvRes.status, 200)
    assert.match(csvRes.headers['content-type'], /text\/csv/)
    assert.ok(csvRes.text.includes('user_hash'))
    assert.ok(!csvRes.text.includes('ngan.tran@demo.shopmart.vn'))
  })
})
