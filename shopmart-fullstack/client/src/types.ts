export type User = {
  _id: string
  name: string
  email: string
  phone?: string
  role: 'buyer' | 'admin'
  shippingAddress?: string
}

export type Product = {
  _id: string
  sku: string
  slug: string
  name: string
  brand: string
  category: string
  subCategory: string
  description: string
  image: string
  images: string[]
  basePrice: number
  currentPrice: number
  costPrice: number
  minPrice: number
  maxPrice: number
  stock: number
  rating: number
  reviewCount: number
  soldCount: number
  status: 'active' | 'hidden'
  tags: string[]
  elasticity?: {
    gamma: number
    ciLow: number
    ciHigh: number
    kappa: number
    frnCategoryId: number
    modelVersion: string
  }
  dataSource: string
  isSeed: boolean
}

export type CartItem = {
  productId: string
  sku: string
  slug: string
  name: string
  category: string
  image: string
  unitPrice: number
  basePrice: number
  stock: number
  qty: number
  lineTotal: number
}

export type CartState = {
  items: CartItem[]
  subtotal: number
  shippingFee: number
  total: number
  totalQty: number
}

export type Order = {
  _id: string
  code: string
  customer: {
    name: string
    phone: string
    email?: string
    address: string
    note?: string
  }
  items: Array<{
    productId: string
    sku: string
    name: string
    category: string
    image: string
    unitPrice: number
    basePrice: number
    qty: number
    lineTotal: number
  }>
  subtotal: number
  shippingFee: number
  total: number
  paymentMethod: 'COD' | 'VIETQR'
  paymentStatus: string
  status: 'pending' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled'
  isSeed: boolean
  createdAt: string
}

export type Review = {
  _id: string
  userName: string
  rating: number
  comment: string
  at: string
}

export type PricingConfig = {
  storeName: string
  contactEmail: string
  hotline: string
  dynamicPricingEnabled: boolean
  autoUpdate: boolean
  season: number
  demand: number
  inventoryWeight: number
  sensitivity: number
  windowDays: 21 | 42 | 90
  minDiscountPct: number
  maxIncreasePct: number
}

export type PricingSuggestion = {
  _id: string
  sku: string
  name: string
  category: string
  image: string
  stock: number
  basePrice: number
  currentPrice: number
  minPrice: number
  maxPrice: number
  suggestedPrice: number
  deltaPct: number
  gammaUsed: number
  restockQty?: number
  source: 'ml' | 'fallback'
  modelVersion: string
  reasons?: string[]
  explanation?: string
}
