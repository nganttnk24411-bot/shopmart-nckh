import mongoose from 'mongoose'
import { stripVietnamese } from '../utils/text.js'

const { Schema } = mongoose

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['buyer', 'admin'], default: 'buyer' },
    status: { type: String, enum: ['active', 'locked'], default: 'active' },
    shippingAddress: { type: String, default: '', trim: true },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true }
)

const productSchema = new Schema(
  {
    sku: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    brand: { type: String, default: 'ShopMart Studio', trim: true },
    category: {
      type: String,
      required: true,
      enum: ['Nội thất', 'Thời trang', 'Gia dụng', 'Văn phòng & Công nghệ', 'Phụ kiện'],
      index: true,
    },
    subCategory: { type: String, default: '' },
    rawCategory: { type: String, default: '' },
    description: { type: String, default: '' },
    image: { type: String, required: true },
    images: { type: [String], default: [] },
    basePrice: { type: Number, required: true, min: 1000 },
    currentPrice: { type: Number, required: true, min: 1000 },
    costPrice: { type: Number, required: true, min: 0 },
    minPrice: { type: Number, required: true, min: 1000 },
    maxPrice: { type: Number, required: true, min: 1000 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    soldCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['active', 'hidden'], default: 'active', index: true },
    tags: { type: [String], default: [] },
    elasticity: {
      gamma: { type: Number, default: -1.5 },
      ciLow: { type: Number, default: -2.0 },
      ciHigh: { type: Number, default: -1.0 },
      kappa: { type: Number, default: 1.8 },
      frnCategoryId: { type: Number, default: 4 },
      modelVersion: { type: String, default: 'V4-CDLH' },
    },
    searchText: { type: String, default: '', index: true },
    dataSource: { type: String, default: 'DummyJSON (MIT License)' },
    isSeed: { type: Boolean, default: true },
  },
  { timestamps: true }
)

productSchema.pre('save', function (next) {
  this.searchText = stripVietnamese(
    `${this.name} ${this.brand} ${this.category} ${this.subCategory} ${this.sku} ${(this.tags || []).join(' ')}`
  )
  next()
})

const pricingConfigSchema = new Schema(
  {
    key: { type: String, unique: true, default: 'global' },
    storeName: { type: String, default: 'ShopMart Studio' },
    contactEmail: { type: String, default: 'support@shopmart.vn' },
    hotline: { type: String, default: '1800 1234' },
    dynamicPricingEnabled: { type: Boolean, default: true },
    autoUpdate: { type: Boolean, default: false },
    season: { type: Number, default: 1.0, min: 0.7, max: 1.4 },
    demand: { type: Number, default: 1.0, min: 0.6, max: 1.5 },
    inventoryWeight: { type: Number, default: 1.0, min: 0.5, max: 1.5 },
    sensitivity: { type: Number, default: 1.0, min: 0.5, max: 1.6 },
    windowDays: { type: Number, enum: [21, 42, 90], default: 42 },
    minDiscountPct: { type: Number, default: 30, min: 0, max: 60 },
    maxIncreasePct: { type: Number, default: 25, min: 0, max: 60 },
  },
  { timestamps: true }
)

const priceHistorySchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    sku: { type: String, required: true },
    productName: { type: String, required: true },
    oldPrice: { type: Number, required: true },
    newPrice: { type: Number, required: true },
    deltaPct: { type: Number, required: true },
    reason: { type: String, default: 'Cập nhật giá động Model V4' },
    modelVersion: { type: String, default: 'V4-G-AW' },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
)

const cartItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    qty: { type: Number, required: true, min: 1, max: 99 },
  },
  { _id: false }
)

const cartSchema = new Schema(
  {
    ownerKey: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: true }
)

const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    image: { type: String, required: true },
    unitPrice: { type: Number, required: true }, // Immutable price snapshot at checkout
    basePrice: { type: Number, required: true },
    qty: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
)

const orderSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    sessionKey: { type: String, default: '' },
    idempotencyKey: { type: String, default: undefined },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      email: { type: String, default: '', trim: true },
      address: { type: String, required: true, trim: true },
      note: { type: String, default: '', trim: true },
    },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true },
    shippingFee: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['COD', 'VIETQR'], default: 'COD' },
    paymentStatus: { type: String, enum: ['unpaid', 'paid_demo', 'cancelled'], default: 'unpaid' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'],
      default: 'pending',
      index: true,
    },
    stockRestored: { type: Boolean, default: false },
    isSeed: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
)

// Unique partial index for idempotent order creation per buyer/session
orderSchema.index(
  { sessionKey: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
)

const eventSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    sessionKey: { type: String, required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    action: {
      type: String,
      enum: ['view', 'add_to_cart', 'purchase'],
      required: true,
      index: true,
    },
    priceShown: { type: Number, required: true },
    basePriceShown: { type: Number, default: 0 },
    stockAtTime: { type: Number, default: 0 },
    qty: { type: Number, default: 1 },
    isSeed: { type: Boolean, default: false, index: true },
    at: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
)

const reviewSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
    isSeed: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false }
)

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: '' },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, default: '' },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    at: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
)

export const User = mongoose.model('User', userSchema)
export const Product = mongoose.model('Product', productSchema)
export const PricingConfig = mongoose.model('PricingConfig', pricingConfigSchema)
export const PriceHistory = mongoose.model('PriceHistory', priceHistorySchema)
export const Cart = mongoose.model('Cart', cartSchema)
export const Order = mongoose.model('Order', orderSchema)
export const Event = mongoose.model('Event', eventSchema)
export const Review = mongoose.model('Review', reviewSchema)
export const AuditLog = mongoose.model('AuditLog', auditLogSchema)
