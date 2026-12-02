import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'

type D1Binding = Parameters<typeof drizzle>[0]
type Database = ReturnType<typeof drizzle<typeof schema>>

let instance: Database | undefined

function getInstance(): Database {
  if (instance) return instance

  const binding = (env as unknown as { DB?: D1Binding }).DB
  if (!binding) {
    throw new Error('Cloudflare D1 binding DB is not configured.')
  }

  instance = drizzle(binding, { schema }) as Database
  return instance
}

/** Lazy initialization keeps route imports and tests independent of Worker bindings. */
export const db = new Proxy({} as Database, {
  get(_target, property) {
    const database = getInstance()
    const value = Reflect.get(database, property, database) as unknown
    return typeof value === 'function' ? value.bind(database) : value
  },
})
