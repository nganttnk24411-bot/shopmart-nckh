import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { fileURLToPath } from 'node:url'
import { env } from './config/env.js'
import { User, Product, PricingConfig, Order, Event, Review } from './models/index.js'
import { stripVietnamese } from './utils/text.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SEED_PRODUCTS_PATH = path.resolve(__dirname, '../../data/products_seed.json')

const SAMPLE_BUYERS = [
  { name: 'Trần Thị Ngọc Ngân', email: 'ngan.tran@demo.shopmart.vn' },
  { name: 'Nguyễn Thùy Anh', email: 'anh.nguyen@demo.shopmart.vn' },
  { name: 'Lê Minh Khôi', email: 'khoi.le@demo.shopmart.vn' },
  { name: 'Phạm Hoàng Yến', email: 'yen.pham@demo.shopmart.vn' },
  { name: 'Võ Quốc Huy', email: 'huy.vo@demo.shopmart.vn' },
  { name: 'Đặng Thảo My', email: 'my.dang@demo.shopmart.vn' },
]

export async function runSeed({ quiet = false } = {}) {
  const log = (...args) => {
    if (!quiet) console.log(...args)
  }

  // 1. Seed Admin account (idempotent)
  let admin = await User.findOne({ email: env.adminEmail })
  if (!admin) {
    admin = await User.create({
      name: 'Quản trị viên ShopMart',
      email: env.adminEmail,
      passwordHash: await bcrypt.hash(env.adminPassword, 10),
      role: 'admin',
      status: 'active',
      isSeed: true,
    })
    log(`>> Created admin: ${env.adminEmail}`)
  }

  // 2. Seed global pricing config
  await PricingConfig.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true }
  )

  // 3. Seed 144 MIT-licensed DummyJSON products with FRN-50K Model V4 elasticity
  const rawProducts = JSON.parse(fs.readFileSync(SEED_PRODUCTS_PATH, 'utf-8'))
  for (const item of rawProducts) {
    const searchText = stripVietnamese(
      `${item.name} ${item.brand} ${item.category} ${item.subCategory} ${item.sku} ${(item.tags || []).join(' ')}`
    )
    await Product.updateOne(
      { sku: item.sku },
      { $setOnInsert: { ...item, searchText } },
      { upsert: true }
    )
  }
  const allProducts = await Product.find().lean()
  log(`>> Seeded/verified ${allProducts.length} products`)

  // 4. Seed demo buyer accounts (isSeed: true)
  const buyers = []
  const buyerPassHash = await bcrypt.hash('Demo@123', 10)
  for (const b of SAMPLE_BUYERS) {
    let doc = await User.findOne({ email: b.email })
    if (!doc) {
      doc = await User.create({
        ...b,
        passwordHash: buyerPassHash,
        role: 'buyer',
        status: 'active',
        phone: '0901234567',
        shippingAddress: '669 Quốc lộ 1, Thủ Đức, TP.HCM',
        isSeed: true,
      })
    }
    buyers.push(doc)
  }

  // 5. Seed initial orders & behavior events ONLY if none exist yet
  const existingSeedOrders = await Order.countDocuments({ isSeed: true })
  if (existingSeedOrders === 0 && allProducts.length > 0) {
    const now = Date.now()
    const seedOrders = []
    const seedEvents = []
    const statuses = ['delivered', 'delivered', 'delivered', 'shipping', 'confirmed']

    for (let i = 0; i < 18; i++) {
      const buyer = buyers[i % buyers.length]
      const p1 = allProducts[(i * 7) % allProducts.length]
      const p2 = allProducts[(i * 11 + 3) % allProducts.length]
      const qty1 = (i % 2) + 1
      const qty2 = 1
      const subtotal = p1.currentPrice * qty1 + p2.currentPrice * qty2
      const shippingFee = subtotal >= env.freeShipThreshold ? 0 : env.shippingFee
      const createdAt = new Date(now - (i + 1) * 24 * 60 * 60 * 1000)

      seedOrders.push({
        code: `SM-SEED-${String(1001 + i)}`,
        buyerId: buyer._id,
        sessionKey: `seed:${buyer._id}`,
        customer: {
          name: buyer.name,
          phone: '0901234567',
          email: buyer.email,
          address: '669 Quốc lộ 1, Thủ Đức, TP.HCM',
          note: 'Đơn hàng mẫu khởi tạo (isSeed: true)',
        },
        items: [
          {
            productId: p1._id,
            sku: p1.sku,
            name: p1.name,
            category: p1.category,
            image: p1.image,
            unitPrice: p1.currentPrice,
            basePrice: p1.basePrice,
            qty: qty1,
            lineTotal: p1.currentPrice * qty1,
          },
          {
            productId: p2._id,
            sku: p2.sku,
            name: p2.name,
            category: p2.category,
            image: p2.image,
            unitPrice: p2.currentPrice,
            basePrice: p2.basePrice,
            qty: qty2,
            lineTotal: p2.currentPrice * qty2,
          },
        ],
        subtotal,
        shippingFee,
        total: subtotal + shippingFee,
        paymentMethod: i % 3 === 0 ? 'VIETQR' : 'COD',
        paymentStatus: i % 3 === 0 ? 'paid_demo' : 'unpaid',
        status: statuses[i % statuses.length],
        isSeed: true,
        createdAt,
        updatedAt: createdAt,
      })

      seedEvents.push(
        {
          userId: buyer._id,
          sessionKey: `seed:${buyer._id}`,
          productId: p1._id,
          action: 'view',
          priceShown: p1.currentPrice,
          basePriceShown: p1.basePrice,
          stockAtTime: p1.stock,
          qty: 1,
          isSeed: true,
          at: new Date(createdAt.getTime() - 1800000),
        },
        {
          userId: buyer._id,
          sessionKey: `seed:${buyer._id}`,
          productId: p1._id,
          action: 'purchase',
          priceShown: p1.currentPrice,
          basePriceShown: p1.basePrice,
          stockAtTime: p1.stock,
          qty: qty1,
          isSeed: true,
          at: createdAt,
        }
      )
    }
    await Order.insertMany(seedOrders)
    await Event.insertMany(seedEvents)
    log(`>> Seeded ${seedOrders.length} orders and ${seedEvents.length} events (isSeed: true)`)
  }

  // 6. Seed a few reviews on top products if empty
  const existingReviews = await Review.countDocuments()
  if (existingReviews === 0 && allProducts.length > 0) {
    const samples = [
      'Sản phẩm đẹp, hoàn thiện tốt, giao hàng nhanh đúng hẹn.',
      'Chất lượng xứng đáng tầm giá, đóng gói cẩn thận.',
      'Màu sắc và kích thước chuẩn như mô tả trên web.',
    ]
    const docs = allProducts.slice(0, 12).map((p, idx) => ({
      productId: p._id,
      userId: buyers[idx % buyers.length]._id,
      userName: buyers[idx % buyers.length].name,
      rating: idx % 4 === 0 ? 4 : 5,
      comment: samples[idx % samples.length],
      isSeed: true,
    }))
    await Review.insertMany(docs)
  }
}

// Run standalone via `npm run seed`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!env.mongodbUri) {
    console.error('Missing MONGODB_URI in .env')
    process.exit(1)
  }
  await mongoose.connect(env.mongodbUri)
  await runSeed()
  await mongoose.disconnect()
  console.log('>> Seed finished!')
}
