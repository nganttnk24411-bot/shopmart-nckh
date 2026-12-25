import mongoose from 'mongoose'
import { env } from './config/env.js'
import { createApp } from './app.js'
import { runSeed } from './seed.js'

async function start() {
  let mongoUri = env.mongodbUri
  let replSet = null

  if (!mongoUri || process.argv.includes('--demo')) {
    console.log('>> No MONGODB_URI set -> starting local MongoDB Memory Replica Set (demo mode)')
    const { MongoMemoryReplSet } = await import('mongodb-memory-server')
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
    mongoUri = replSet.getUri()
  }

  await mongoose.connect(mongoUri)
  console.log('>> MongoDB connected')
  await runSeed()

  const app = createApp({ mongoClient: mongoose.connection.getClient() })
  const server = app.listen(env.port, () => {
    console.log(`>> ShopMart API listening on http://localhost:${env.port}/api/v1`)
  })

  const shutdown = async () => {
    server.close()
    await mongoose.disconnect()
    if (replSet) await replSet.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

start().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
