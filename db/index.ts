import { drizzle } from 'drizzle-orm/netlify-db'
import * as schema from './schema'

type Database = ReturnType<typeof drizzle>
let instance: Database | undefined
const getInstance = () => {
  if (!instance) instance = drizzle({ schema }) as unknown as Database
  return instance
}

/** Defer Netlify DB initialization until a server route actually queries it.
 * This keeps route-tree imports and SSR component tests independent of secrets.
 */
export const db = new Proxy({} as Database, {
  get(_target, property) {
    const database = getInstance()
    const value = Reflect.get(database, property, database) as unknown
    return typeof value === 'function' ? value.bind(database) : value
  },
})