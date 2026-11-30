import { drizzle } from 'drizzle-orm/netlify-db'
import * as schema from './schema'

type Database = ReturnType<typeof drizzle>
let instance: Database | undefined

/** Defer Netlify DB initialization until a server route actually queries it.
 * This keeps route-tree imports and SSR component tests independent of secrets.
 */
export const db = new Proxy({} as Database, {
  get(_target, property) {
    instance ??= drizzle({ schema })
    const value = Reflect.get(instance, property, instance) as unknown
    return typeof value === 'function' ? value.bind(instance) : value
  },
})