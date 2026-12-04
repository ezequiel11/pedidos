import type { DataApi } from './api'

export interface ImageResolver {
  /** URL en caché (si existe y no ha expirado). */
  peek(path: string): string | undefined
  /** Obtiene la URL agrupando varias solicitudes en una sola llamada. */
  load(path: string): Promise<string | null>
  /** Guarda una URL ya conocida (por ejemplo, la vista previa local tras subir una foto). */
  prime(path: string, url: string): void
}

/**
 * Las fotos son privadas: se muestran con URLs firmadas temporales.
 * Este resolvedor agrupa las solicitudes de una pantalla en una sola petición
 * y las guarda en caché hasta poco antes de que expiren.
 */
export function createImageResolver(api: DataApi): ImageResolver {
  const ttl = api.mode === 'supabase' ? 50 * 60 * 1000 : Number.POSITIVE_INFINITY
  const cache = new Map<string, { url: string; expires: number }>()
  let queue = new Map<string, Array<(url: string | null) => void>>()
  let timer: ReturnType<typeof setTimeout> | null = null

  async function flush() {
    timer = null
    const batch = queue
    queue = new Map()
    let urls: Record<string, string> = {}
    try {
      urls = await api.signImageUrls([...batch.keys()])
    } catch (error) {
      console.warn('No se pudieron obtener las fotos', error)
    }
    for (const [path, resolvers] of batch) {
      const url = urls[path] ?? null
      if (url) cache.set(path, { url, expires: Date.now() + ttl })
      for (const resolve of resolvers) resolve(url)
    }
  }

  function peek(path: string) {
    const entry = cache.get(path)
    return entry && entry.expires > Date.now() ? entry.url : undefined
  }

  return {
    peek,
    load(path) {
      const hit = peek(path)
      if (hit) return Promise.resolve(hit)
      return new Promise((resolve) => {
        const pending = queue.get(path)
        if (pending) pending.push(resolve)
        else queue.set(path, [resolve])
        if (!timer) timer = setTimeout(() => void flush(), 16)
      })
    },
    prime(path, url) {
      cache.set(path, { url, expires: Date.now() + ttl })
    },
  }
}
