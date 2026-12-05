// Implementación de demostración: datos en memoria guardados en el navegador.
// Imita las reglas de la base de datos real (llaves foráneas, borrados en cascada,
// números de pedido únicos, validaciones y entregas atómicas) para que la demo se
// comporte igual que producción. Nunca se comunica con Supabase.

import type { Delivery, DeliveryInput, DeliveryItem, Product, Snapshot, TableInput, TableName, TableRow } from '../types'
import { blobToDataUrl } from '../lib/image'
import { LIMITS } from '../lib/limits'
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

const tooLong = (value: string | null | undefined, max: number) => typeof value === 'string' && value.length > max
const outOfRange = (value: number, min: number, max: number) => !Number.isFinite(value) || value < min || value > max

/** Datos guardados por versiones anteriores de la demo (products.delivery_id). */
type LegacySnapshot = Omit<Snapshot, 'delivery_items' | 'products'> & {
  delivery_items?: DeliveryItem[]
  products: Array<Product & { delivery_id?: string | null }>
}

function upgrade(parsed: LegacySnapshot): Snapshot {
  if (Array.isArray(parsed.delivery_items)) return parsed as Snapshot
  const delivery_items: DeliveryItem[] = []
  const products = parsed.products.map(({ delivery_id, ...product }) => {
    if (delivery_id) {
      delivery_items.push({ id: uid(), delivery_id, product_id: product.id, created_at: product.updated_at })
    }
    return product
  })
  return { ...parsed, products, delivery_items }
}

export function createDemoApi(options: DemoOptions = {}): DataApi & { resetDemo(): Promise<void> } {
  const storage: KeyValueStorage = options.storage ?? window.localStorage
  const latency = options.latencyMs ?? 0

  let db: Snapshot = load()
  let images: Record<string, string> = loadImages()

  function load(): Snapshot {
    try {
      const raw = storage.getItem(DEMO_DATA_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as LegacySnapshot
        if (Array.isArray(parsed.customers) && Array.isArray(parsed.products)) {
          const snapshot = upgrade(parsed)
          if (snapshot !== (parsed as unknown)) persist(snapshot)
          return snapshot
        }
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

  function rows<T extends TableName>(state: Snapshot, table: T): TableRow[T][] {
    return state[table] as TableRow[T][]
  }

  /** Mismas validaciones que las llaves foráneas y check constraints de la migración. */
  function checkConstraints<T extends TableName>(state: Snapshot, table: T, row: TableRow[T]) {
    const invalid = () => dbError(`new row for relation "${table}" violates check constraint`, '23514')
    const ref = (t: TableName, id: string | null | undefined) => {
      if (id && !state[t].some((r) => r.id === id)) {
        throw dbError(`insert or update on table "${table}" violates foreign key constraint`, '23503')
      }
    }
    if (table === 'customers') {
      const c = row as TableRow['customers']
      if (!c.name.trim() || tooLong(c.name, LIMITS.name)) throw invalid()
      if (tooLong(c.phone, LIMITS.phone) || tooLong(c.whatsapp, LIMITS.phone)) throw invalid()
      if (tooLong(c.address, LIMITS.address) || tooLong(c.meeting_point, LIMITS.meetingPoint)) throw invalid()
      if (tooLong(c.notes, LIMITS.notes)) throw invalid()
    }
    if (table === 'orders') {
      const order = row as TableRow['orders']
      if (!order.order_number.trim() || tooLong(order.order_number, LIMITS.orderNumber)) throw invalid()
      if (tooLong(order.shein_reference, LIMITS.sheinReference) || tooLong(order.notes, LIMITS.notes)) throw invalid()
      if (outOfRange(order.shipping_cost, 0, LIMITS.amount)) throw invalid()
      if (order.estimated_arrival_date && order.estimated_arrival_date < order.purchase_date) throw invalid()
      const number = order.order_number.trim().toLowerCase()
      if (state.orders.some((o) => o.id !== order.id && o.order_number.trim().toLowerCase() === number)) {
        throw dbError('duplicate key value violates unique constraint "orders_owner_order_number_key" (order_number)', '23505')
      }
    }
    if (table === 'products') {
      const p = row as TableRow['products']
      ref('customers', p.customer_id)
      ref('orders', p.order_id)
      if (!p.name.trim() || tooLong(p.name, LIMITS.name)) throw invalid()
      if (!Number.isInteger(p.quantity) || outOfRange(p.quantity, 1, LIMITS.quantity)) throw invalid()
      if (outOfRange(p.unit_cost, 0, LIMITS.amount) || outOfRange(p.unit_price, 0, LIMITS.amount)) throw invalid()
      if (p.shein_url && (tooLong(p.shein_url, LIMITS.url) || !/^https?:\/\//i.test(p.shein_url))) throw invalid()
      if (tooLong(p.category, LIMITS.category) || tooLong(p.size, LIMITS.size) || tooLong(p.color, LIMITS.color)) {
        throw invalid()
      }
      if (tooLong(p.notes, LIMITS.notes)) throw invalid()
    }
    if (table === 'payments') {
      const p = row as TableRow['payments']
      ref('customers', p.customer_id)
      ref('products', p.product_id)
      if (!(p.amount > 0) || p.amount > LIMITS.amount || tooLong(p.notes, LIMITS.notes)) throw invalid()
      if (p.product_id && state.products.find((x) => x.id === p.product_id)?.customer_id !== p.customer_id) {
        throw dbError('El producto elegido no pertenece a ese cliente.', 'P0001')
      }
    }
    if (table === 'deliveries') {
      const d = row as TableRow['deliveries']
      ref('customers', d.customer_id)
      if (tooLong(d.location, LIMITS.location) || tooLong(d.notes, LIMITS.notes)) throw invalid()
      if (d.scheduled_time && !d.scheduled_date) throw invalid()
    }
  }

  /** Efectos en cascada al editar (igual que los triggers de la base de datos). */
  function afterUpdate<T extends TableName>(state: Snapshot, table: T, before: TableRow[T], after: TableRow[T]): Snapshot {
    if (table === 'products') {
      const prev = before as Product
      const next = after as Product
      if (prev.customer_id === next.customer_id) return state
      const deliveryCustomer = new Map(state.deliveries.map((d) => [d.id, d.customer_id]))
      return {
        ...state,
        delivery_items: state.delivery_items.filter(
          (i) => i.product_id !== next.id || deliveryCustomer.get(i.delivery_id) === next.customer_id,
        ),
        payments: state.payments.map((p) =>
          p.product_id === next.id && p.customer_id !== next.customer_id ? { ...p, product_id: null } : p,
        ),
      }
    }
    if (table === 'deliveries') {
      const prev = before as Delivery
      const next = after as Delivery
      if (prev.customer_id === next.customer_id) return state
      const productCustomer = new Map(state.products.map((p) => [p.id, p.customer_id]))
      return {
        ...state,
        delivery_items: state.delivery_items.filter(
          (i) => i.delivery_id !== next.id || productCustomer.get(i.product_id) === next.customer_id,
        ),
      }
    }
    return state
  }

  function applyUpdate<T extends TableName>(
    state: Snapshot,
    table: T,
    ids: string[],
    patch: Partial<TableInput[T]>,
  ): { state: Snapshot; updated: TableRow[T][] } {
    const idSet = new Set(ids)
    const now = new Date().toISOString()
    const updated: TableRow[T][] = []
    const pairs: Array<[TableRow[T], TableRow[T]]> = []
    const list = rows(state, table).map((r) => {
      if (!idSet.has(r.id)) return r
      const merged = { ...r, ...clone(patch), id: r.id, created_at: r.created_at, updated_at: now } as TableRow[T]
      updated.push(merged)
      pairs.push([r, merged])
      return merged
    })
    let next: Snapshot = { ...state, [table]: list }
    for (const [, merged] of pairs) checkConstraints(next, table, merged)
    for (const [before, after] of pairs) next = afterUpdate(next, table, before, after)
    return { state: next, updated }
  }

  function setStatus(state: Snapshot, ids: Set<string>, from: (s: Product['status']) => boolean, to: Product['status']) {
    const now = new Date().toISOString()
    return {
      ...state,
      products: state.products.map((p) => (ids.has(p.id) && from(p.status) ? { ...p, status: to, updated_at: now } : p)),
    }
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
      const next = { ...db, [table]: [...rows(db, table), row] }
      checkConstraints(next, table, row)
      commit(next)
      return clone(row)
    },

    async update<T extends TableName>(table: T, id: string, patch: Partial<TableInput[T]>): Promise<TableRow[T]> {
      const [row] = await api.updateMany(table, [id], patch)
      if (!row) throw dbError('El registro ya no existe.', 'PGRST116')
      return row
    },

    async updateMany<T extends TableName>(table: T, ids: string[], patch: Partial<TableInput[T]>): Promise<TableRow[T][]> {
      await wait()
      const { state, updated } = applyUpdate(db, table, ids, patch)
      commit(state)
      return clone(updated)
    },

    async remove(table: TableName, id: string) {
      await wait()
      let { customers, orders, products, payments, deliveries, delivery_items } = db
      const removeProducts = (removed: Set<string>) => {
        products = products.filter((p) => !removed.has(p.id))
        delivery_items = delivery_items.filter((i) => !removed.has(i.product_id))
        payments = payments.map((p) => (p.product_id && removed.has(p.product_id) ? { ...p, product_id: null } : p))
      }
      switch (table) {
        case 'customers': {
          customers = customers.filter((c) => c.id !== id)
          removeProducts(new Set(products.filter((p) => p.customer_id === id).map((p) => p.id)))
          payments = payments.filter((p) => p.customer_id !== id)
          const removedDeliveries = new Set(deliveries.filter((d) => d.customer_id === id).map((d) => d.id))
          deliveries = deliveries.filter((d) => d.customer_id !== id)
          delivery_items = delivery_items.filter((i) => !removedDeliveries.has(i.delivery_id))
          break
        }
        case 'orders':
          orders = orders.filter((o) => o.id !== id)
          removeProducts(new Set(products.filter((p) => p.order_id === id).map((p) => p.id)))
          break
        case 'products':
          removeProducts(new Set([id]))
          break
        case 'payments':
          payments = payments.filter((p) => p.id !== id)
          break
        case 'deliveries':
          deliveries = deliveries.filter((d) => d.id !== id)
          delivery_items = delivery_items.filter((i) => i.delivery_id !== id)
          break
      }
      commit({ customers, orders, products, payments, deliveries, delivery_items })
    },

    async saveDelivery(input: DeliveryInput, productIds: string[], id?: string): Promise<Delivery> {
      await wait()
      // Se arma el nuevo estado completo y solo se guarda si todo es válido (atómico).
      const ids = [...new Set(productIds.filter(Boolean))]
      if (ids.length === 0) throw dbError('Elige al menos un producto para entregar.', 'P0001')

      let state = db
      let delivery: Delivery
      let previouslyDelivered: string | null = null
      if (id) {
        const existing = state.deliveries.find((d) => d.id === id)
        if (!existing) throw dbError('La entrega ya no existe.', 'P0002')
        previouslyDelivered = existing.delivered_date
        const result = applyUpdate(state, 'deliveries', [id], input)
        state = result.state
        delivery = result.updated[0]
      } else {
        const now = new Date().toISOString()
        delivery = { ...clone(input), id: uid(), created_at: now, updated_at: now }
        state = { ...state, deliveries: [...state.deliveries, delivery] }
        checkConstraints(state, 'deliveries', delivery)
      }

      const productsById = new Map(state.products.map((p) => [p.id, p]))
      if (ids.some((pid) => productsById.get(pid)?.customer_id !== delivery.customer_id)) {
        throw dbError('Algunos productos ya no existen o no pertenecen a este cliente.', 'P0001')
      }
      if (state.delivery_items.some((i) => ids.includes(i.product_id) && i.delivery_id !== delivery.id)) {
        throw dbError('Uno de los productos ya está en otra entrega.', 'P0001')
      }

      const kept = state.delivery_items.filter((i) => i.delivery_id !== delivery.id || ids.includes(i.product_id))
      const current = new Set(kept.filter((i) => i.delivery_id === delivery.id).map((i) => i.product_id))
      const toAdd = ids.filter((pid) => !current.has(pid))
      const createdAt = new Date().toISOString()
      state = {
        ...state,
        delivery_items: [
          ...kept,
          ...toAdd.map((pid) => ({ id: uid(), delivery_id: delivery.id, product_id: pid, created_at: createdAt })),
        ],
      }

      if (delivery.delivered_date) {
        state = setStatus(state, new Set(ids), (s) => s !== 'delivered', 'delivered')
      } else {
        state = setStatus(state, new Set(toAdd), (s) => s === 'received', 'ready')
        if (previouslyDelivered) state = setStatus(state, new Set(ids), (s) => s === 'delivered', 'ready')
      }

      commit(state)
      return clone(delivery)
    },

    async setDeliveryDelivered(id: string, date: string | null): Promise<Delivery> {
      await wait()
      if (!db.deliveries.some((d) => d.id === id)) throw dbError('La entrega ya no existe.', 'P0002')
      const result = applyUpdate(db, 'deliveries', [id], { delivered_date: date })
      const items = new Set(result.state.delivery_items.filter((i) => i.delivery_id === id).map((i) => i.product_id))
      const state = date
        ? setStatus(result.state, items, (s) => s !== 'delivered', 'delivered')
        : setStatus(result.state, items, (s) => s === 'delivered', 'ready')
      commit(state)
      return clone(result.updated[0])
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
