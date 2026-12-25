import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 4000),
  mongodbUri: process.env.MONGODB_URI || '',
  sessionSecret: process.env.SESSION_SECRET || 'shopmart-dev-session-secret-change-in-prod',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000',
  mlTimeoutMs: Number(process.env.ML_TIMEOUT_MS || 1500),
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@shopmart.vn').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI || '',
  autoPriceIntervalMin: Number(process.env.AUTO_PRICE_INTERVAL_MIN || 60),
  shippingFee: 25000,
  freeShipThreshold: 500000,
}
