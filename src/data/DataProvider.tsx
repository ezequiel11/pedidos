import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product, ProductStatus, Snapshot, TableName, TableRow } from '../types'
import { computeDerived } from '../lib/calc'
import { toUserMessage } from '../lib/errors'
import type { DataApi } from './api'
import { DataContext, type DataActions, type DataContextValue } from './context'
import { createImageResolver } from './imageUrls'

const EMPTY: Snapshot = { customers: [], orders: [], products: [], payments: [], deliveries: [] }
const FOCUS_REFRESH_MS = 15_000
const REMOTE_DEBOUNCE_MS = 400

interface State {
  status: 'loading' | 'ready' | 'error'
  snapshot: Snapshot
  error: string | null
}

function upsert<T extends { id: string }>(list: T[], rows: T[]): T[] {
  if (rows.length === 0) return list
  const byId = new Map(rows.map((r) => [r.id, r]))
  const next = list.map((item) => byId.get(item.id) ?? item)
  for (const row of rows) if (!list.some((item) => item.id === row.id)) next.push(row)
  return next
}

const isDeletableImage = (path: string | null): path is string => Boolean(path && !path.startsWith('demo-seed:'))

export function DataProvider({ api, children }: { api: DataApi; children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading', snapshot: EMPTY, error: null })
  const images = useMemo(() => createImageResolver(api), [api])

  const snapshotRef = useRef<Snapshot>(EMPTY)
  const versionRef = useRef(0)
  const lastLoadRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    snapshotRef.current = state.snapshot
  }, [state.snapshot])

  const reload = useCallback(async () => {
    const version = versionRef.current
    try {
      const snapshot = await api.loadAll()
      lastLoadRef.current = Date.now()
      // Si hubo cambios locales mientras cargábamos, esta respuesta podría estar desactualizada.
      if (version !== versionRef.current) return
      snapshotRef.current = snapshot
      setState({ status: 'ready', snapshot, error: null })
    } catch (error) {
      setState((prev) =>
        prev.status === 'ready' ? prev : { status: 'error', snapshot: prev.snapshot, error: toUserMessage(error) },
      )
      if (snapshotRef.current !== EMPTY) console.warn('No se pudo sincronizar', error)
    }
  }, [api])

  const scheduleReload = useCallback(
    (delay = REMOTE_DEBOUNCE_MS) => {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        void reload()
      }, delay)
    },
    [reload],
  )

  // Carga inicial + sincronización con otros dispositivos.
  useEffect(() => {
    void reload()
    const unsubscribe = api.subscribe(() => scheduleReload())
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoadRef.current > FOCUS_REFRESH_MS) {
        scheduleReload(0)
      }
    }
    const onOnline = () => scheduleReload(0)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [api, reload, scheduleReload])

  const applyRows = useCallback(<T extends TableName>(table: T, rows: TableRow[T][]) => {
    versionRef.current++
    setState((prev) => {
      const snapshot = { ...prev.snapshot, [table]: upsert(prev.snapshot[table] as TableRow[T][], rows) }
      snapshotRef.current = snapshot
      return { ...prev, snapshot }
    })
  }, [])

  const removeLocal = useCallback((table: TableName, id: string) => {
    versionRef.current++
    setState((prev) => {
      const snapshot = { ...prev.snapshot, [table]: prev.snapshot[table].filter((r) => r.id !== id) }
      snapshotRef.current = snapshot
      return { ...prev, snapshot }
    })
  }, [])

  /** Recarga completa tras operaciones con efectos en cascada. */
  const reloadAfterChange = useCallback(async () => {
    versionRef.current++
    await reload()
  }, [reload])

  const removeImagesQuietly = useCallback(
    (paths: Array<string | null>) => {
      const valid = paths.filter(isDeletableImage)
      if (valid.length) void api.removeImages(valid).catch((e) => console.warn('No se pudo borrar la foto', e))
    },
    [api],
  )

  const actions = useMemo<DataActions>(() => {
    const productsById = () => new Map(snapshotRef.current.products.map((p) => [p.id, p]))

    async function updateProducts(ids: string[], patch: Partial<Product>) {
      if (ids.length === 0) return
      const rows = await api.updateMany('products', ids, patch)
      applyRows('products', rows)
    }

    return {
      async saveCustomer(input, id) {
        const row = id ? await api.update('customers', id, input) : await api.insert('customers', input)
        applyRows('customers', [row])
        return row
      },

      async deleteCustomer(id) {
        const paths = snapshotRef.current.products.filter((p) => p.customer_id === id).map((p) => p.image_path)
        await api.remove('customers', id)
        await reloadAfterChange()
        removeImagesQuietly(paths)
      },

      async saveOrder(input, id) {
        const row = id ? await api.update('orders', id, input) : await api.insert('orders', input)
        applyRows('orders', [row])
        return row
      },

      async deleteOrder(id) {
        const paths = snapshotRef.current.products.filter((p) => p.order_id === id).map((p) => p.image_path)
        await api.remove('orders', id)
        await reloadAfterChange()
        removeImagesQuietly(paths)
      },

      async saveProduct(input, id, image = { type: 'keep' }) {
        const previous = id ? productsById().get(id) : undefined
        let imagePath = image.type === 'keep' ? (previous?.image_path ?? input.image_path ?? null) : null
        let uploaded: string | null = null
        if (image.type === 'replace') {
          uploaded = await api.uploadImage(image.blob)
          imagePath = uploaded
          images.prime(uploaded, URL.createObjectURL(image.blob))
        }
        const values = { ...input, image_path: imagePath }
        let row: Product
        try {
          row = id ? await api.update('products', id, values) : await api.insert('products', values)
        } catch (error) {
          if (uploaded) removeImagesQuietly([uploaded])
          throw error
        }
        if (previous?.image_path && previous.image_path !== imagePath) removeImagesQuietly([previous.image_path])
        applyRows('products', [row])
        return row
      },

      async deleteProduct(id) {
        const path = productsById().get(id)?.image_path ?? null
        await api.remove('products', id)
        removeLocal('products', id)
        await reloadAfterChange()
        removeImagesQuietly([path])
      },

      async setProductsStatus(ids, status: ProductStatus) {
        await updateProducts(ids, { status })
      },

      async assignProductsToOrder(ids, orderId) {
        const map = productsById()
        const pending = ids.filter((pid) => map.get(pid)?.status === 'pending_purchase')
        const others = ids.filter((pid) => !pending.includes(pid))
        await updateProducts(pending, { order_id: orderId, status: 'ordered' })
        await updateProducts(others, { order_id: orderId })
      },

      async savePayment(input, id) {
        const row = id ? await api.update('payments', id, input) : await api.insert('payments', input)
        applyRows('payments', [row])
        return row
      },

      async deletePayment(id) {
        await api.remove('payments', id)
        removeLocal('payments', id)
      },

      async saveDelivery(input, productIds, id) {
        const snapshot = snapshotRef.current
        const previous = id ? snapshot.deliveries.find((d) => d.id === id) : undefined
        const delivery = id ? await api.update('deliveries', id, input) : await api.insert('deliveries', input)
        const map = productsById()
        const current = snapshot.products.filter((p) => p.delivery_id === delivery.id).map((p) => p.id)
        const toAdd = productIds.filter((pid) => !current.includes(pid))
        const toRemove = current.filter((pid) => !productIds.includes(pid))
        try {
          if (delivery.delivered_date) {
            await api.updateMany('products', productIds, { delivery_id: delivery.id, status: 'delivered' })
          } else {
            const received = toAdd.filter((pid) => map.get(pid)?.status === 'received')
            const rest = toAdd.filter((pid) => !received.includes(pid))
            if (received.length) await api.updateMany('products', received, { delivery_id: delivery.id, status: 'ready' })
            if (rest.length) await api.updateMany('products', rest, { delivery_id: delivery.id })
            if (previous?.delivered_date) {
              const delivered = productIds.filter((pid) => map.get(pid)?.status === 'delivered')
              if (delivered.length) await api.updateMany('products', delivered, { status: 'ready' })
            }
          }
          if (toRemove.length) await api.updateMany('products', toRemove, { delivery_id: null })
        } catch (error) {
          if (!id) await api.remove('deliveries', delivery.id).catch(() => undefined)
          throw error
        }
        await reloadAfterChange()
        return delivery
      },

      async deleteDelivery(id) {
        await api.remove('deliveries', id)
        await reloadAfterChange()
      },

      async markDeliveryDelivered(id, date) {
        await api.update('deliveries', id, { delivered_date: date })
        const ids = snapshotRef.current.products.filter((p) => p.delivery_id === id).map((p) => p.id)
        if (ids.length) await api.updateMany('products', ids, { status: 'delivered' })
        await reloadAfterChange()
      },

      async undoDeliveryDelivered(id) {
        await api.update('deliveries', id, { delivered_date: null })
        const ids = snapshotRef.current.products
          .filter((p) => p.delivery_id === id && p.status === 'delivered')
          .map((p) => p.id)
        if (ids.length) await api.updateMany('products', ids, { status: 'ready' })
        await reloadAfterChange()
      },

      async resetDemo() {
        if (!api.resetDemo) return
        await api.resetDemo()
        await reloadAfterChange()
      },
    }
  }, [api, applyRows, images, reloadAfterChange, removeImagesQuietly, removeLocal])

  const derived = useMemo(() => computeDerived(state.snapshot), [state.snapshot])

  const value = useMemo<DataContextValue>(
    () => ({
      api,
      images,
      snapshot: state.snapshot,
      derived,
      status: state.status,
      error: state.error,
      reload: reloadAfterChange,
      actions,
    }),
    [api, images, state, derived, reloadAfterChange, actions],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}
