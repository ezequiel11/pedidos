// Implementación de demostración: datos en memoria guardados en el navegador.
// Imita las reglas de la base de datos real (llaves foráneas, borrados en cascada,
// números de pedido únicos) para que la demo se comporte igual que producción.

import type { Snapshot, TableInput, TableName, TableRow } from '../types'
import { blobToDataUrl } from '../lib/image'
import { uid } from '../lib/utils'
import type { DataApi } from './api'
import { createDemoSnapshot } from './demoSeed'
import { resolveSeedImage } from './demoImages'

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }
}

export const DEMO_DATA_KEY = 'pedidos-shein:demo:v1:data'
export const DEMO_IMAGES_KEY = 'pedidos-shein:demo:v1:images'

interface DemoOptions {
  storage?: KeyValueStorage
  /** Retraso simulado de red (ms). */
  latencyMs?: number
  today?: string
}

function dbError(message: string, code: string): Error {
  return Object.assign(new Error(message), { code })
}

const clone = <T>(value: T): T => structuredClone(value)

export function createDemoApi(options: DemoOptions = {}): DataApi & { resetDemo(): Promise<void> } {
  const storage: KeyValueStorage = options.storage ?? window.localStorage
  const latency = options.latencyMs ?? 0

  let db: Snapshot = load()
  let images: Record<string, string> = loadImages()

  function load(): Snapshot {
    try {
      const raw = storage.getItem(DEMO_DATA_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Snapshot
        if (Array.isArray(parsed.customers) && Array.isArray(parsed.products)) return parsed
      }
    } catch {
      // datos dañados: se regeneran
    }
    const seeded = createDemoSnapshot(options.today)
    persist(seeded)
    return seeded
  }

  function loadImages(): Record<string, string> {
    try {
      return JSON.parse(storage.getItem(DEMO_IMAGES_KEY) ?? '{}') as Record<string, string>
    } catch {
      return {}
    }
  }

  function persist(snapshot: Snapshot = db) {
    storage.setItem(DEMO_DATA_KEY, JSON.stringify(snapshot))
  }

  function persistImages() {
    try {
      storage.setItem(DEMO_IMAGES_KEY, JSON.stringify(images))
    } catch {
      // Sin espacio: la foto se conserva solo mientras la pestaña siga abierta.
      console.warn('[demo] No hay espacio para guardar la foto en el navegador.')
    }
  }

  const wait = () => (latency > 0 ? new Promise((r) => setTimeout(r, latency)) : Promise.resolve())

  function rows<T extends TableName>(table: T): TableRow[T][] {
    return db[table] as TableRow[T][]
  }

  function checkConstraints<T extends TableName>(table: T, row: TableRow[T]) {
    const ref = (t: TableName, id: string | null | undefined) => {
      if (id && !db[t].some((r) => r.id === id)) {
        throw dbError(`insert or update on table "${table}" violates foreign key constraint`, '23503')
      }
    }
    if (table === 'orders') {
      const order = row as TableRow['orders']
      const number = order.order_number.trim().toLowerCase()
      if (db.orders.some((o) => o.id !== order.id && o.order_number.trim().toLowerCase() === number)) {
        throw dbError('duplicate key value violates unique constraint "orders_owner_order_number_key" (order_number)', '23505')
      }
    }
    if (table === 'products') {
      const p = row as TableRow['products']
      ref('customers', p.customer_id)
      ref('orders', p.order_id)
      ref('deliveries', p.delivery_id)
      if (!(p.quantity > 0) || p.unit_cost < 0 || p.unit_price < 0) throw dbError('check constraint', '23514')
    }
    if (table === 'payments') {
      const p = row as TableRow['payments']
      ref('customers', p.customer_id)
      ref('products', p.product_id)
      if (!(p.amount > 0)) throw dbError('check constraint', '23514')
    }
    if (table === 'deliveries') ref('customers', (row as TableRow['deliveries']).customer_id)
  }

  function commit(next: Snapshot) {
    persist(next)
    db = next
  }

  const api: DataApi & { resetDemo(): Promise<void> } = {
    mode: 'demo',

    async loadAll() {
      await wait()
      db = load()
      return clone(db)
    },

    async insert<T extends TableName>(table: T, values: TableInput[T]): Promise<TableRow[T]> {
      await wait()
      const now = new Date().toISOString()
      const row = { ...clone(values), id: uid(), created_at: now, updated_at: now } as unknown as TableRow[T]
      checkConstraints(table, row)
      commit({ ...db, [table]: [...rows(table), row] })
      return clone(row)
    },

    async update<T extends TableName>(table: T, id: string, patch: Partial<TableInput[T]>): Promise<TableRow[T]> {
      const [row] = await api.updateMany(table, [id], patch)
      if (!row) throw dbError('El registro ya no existe.', 'PGRST116')
      return row
    },

    async updateMany<T extends TableName>(table: T, ids: string[], patch: Partial<TableInput[T]>): Promise<TableRow[T][]> {
      await wait()
      const idSet = new Set(ids)
      const now = new Date().toISOString()
      const updated: TableRow[T][] = []
      const next = rows(table).map((r) => {
        if (!idSet.has(r.id)) return r
        const merged = { ...r, ...clone(patch), id: r.id, created_at: r.created_at, updated_at: now } as TableRow[T]
        checkConstraints(table, merged)
        updated.push(merged)
        return merged
      })
      commit({ ...db, [table]: next })
      return clone(updated)
    },

    async remove(table: TableName, id: string) {
      await wait()
      let { customers, orders, products, payments, deliveries } = db
      const unlinkPayments = (removedProducts: Set<string>) => {
        payments = payments.map((p) =>
          p.product_id && removedProducts.has(p.product_id) ? { ...p, product_id: null } : p,
        )
      }
      switch (table) {
        case 'customers': {
          customers = customers.filter((c) => c.id !== id)
          const removed = new Set(products.filter((p) => p.customer_id === id).map((p) => p.id))
          products = products.filter((p) => p.customer_id !== id)
          payments = payments.filter((p) => p.customer_id !== id)
          unlinkPayments(removed)
          const removedDeliveries = new Set(deliveries.filter((d) => d.customer_id === id).map((d) => d.id))
          deliveries = deliveries.filter((d) => d.customer_id !== id)
          products = products.map((p) =>
            p.delivery_id && removedDeliveries.has(p.delivery_id) ? { ...p, delivery_id: null } : p,
          )
          break
        }
        case 'orders': {
          orders = orders.filter((o) => o.id !== id)
          const removed = new Set(products.filter((p) => p.order_id === id).map((p) => p.id))
          products = products.filter((p) => p.order_id !== id)
          unlinkPayments(removed)
          break
        }
        case 'products': {
          products = products.filter((p) => p.id !== id)
          unlinkPayments(new Set([id]))
          break
        }
        case 'payments':
          payments = payments.filter((p) => p.id !== id)
          break
        case 'deliveries':
          deliveries = deliveries.filter((d) => d.id !== id)
          products = products.map((p) => (p.delivery_id === id ? { ...p, delivery_id: null } : p))
          break
      }
      commit({ customers, orders, products, payments, deliveries })
    },

    async uploadImage(image: Blob) {
      await wait()
      const path = `demo-upload:${uid()}`
      images = { ...images, [path]: await blobToDataUrl(image) }
      persistImages()
      return path
    },

    async signImageUrls(paths: string[]) {
      const result: Record<string, string> = {}
      for (const path of paths) {
        const url = images[path] ?? resolveSeedImage(path)
        if (url) result[path] = url
      }
      return result
    },

    async removeImages(paths: string[]) {
      const next = { ...images }
      for (const p of paths) delete next[p]
      images = next
      persistImages()
    },

    subscribe(onChange: () => void) {
      // Sincroniza entre pestañas del mismo navegador.
      if (typeof window === 'undefined') return () => {}
      const handler = (event: StorageEvent) => {
        if (event.key === DEMO_DATA_KEY) onChange()
      }
      window.addEventListener('storage', handler)
      return () => window.removeEventListener('storage', handler)
    },

    async resetDemo() {
      storage.removeItem(DEMO_DATA_KEY)
      storage.removeItem(DEMO_IMAGES_KEY)
      images = {}
      db = load()
    },
  }

  return api
}
