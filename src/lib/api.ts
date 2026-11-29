export type ApiError = { error?: string }

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'same-origin', headers: { ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...init.headers } })
  const data = await response.json().catch(() => ({})) as T & ApiError
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
  return data
}

export const jsonBody = (value: unknown) => JSON.stringify(value)
