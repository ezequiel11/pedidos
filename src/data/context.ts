import { createContext, useContext, useEffect, useState } from 'react'
import type {
  Customer,
  CustomerInput,
  Delivery,
  DeliveryInput,
  Order,
  OrderInput,
  Payment,
  PaymentInput,
  Product,
  ProductInput,
  ProductStatus,
  Snapshot,
} from '../types'
import type { Derived } from '../lib/calc'
import type { DataApi } from './api'
import type { ImageResolver } from './imageUrls'

export type ImageChange = { type: 'keep' } | { type: 'remove' } | { type: 'replace'; blob: Blob }

export interface DataActions {
  saveCustomer(input: CustomerInput, id?: string): Promise<Customer>
  deleteCustomer(id: string): Promise<void>
  saveOrder(input: OrderInput, id?: string): Promise<Order>
  deleteOrder(id: string): Promise<void>
  saveProduct(input: ProductInput, id?: string, image?: ImageChange): Promise<Product>
  deleteProduct(id: string): Promise<void>
  setProductsStatus(ids: string[], status: ProductStatus): Promise<void>
  assignProductsToOrder(ids: string[], orderId: string): Promise<void>
  savePayment(input: PaymentInput, id?: string): Promise<Payment>
  deletePayment(id: string): Promise<void>
  saveDelivery(input: DeliveryInput, productIds: string[], id?: string): Promise<Delivery>
  deleteDelivery(id: string): Promise<void>
  markDeliveryDelivered(id: string, date: string): Promise<void>
  undoDeliveryDelivered(id: string): Promise<void>
  resetDemo(): Promise<void>
}

export interface DataContextValue {
  api: DataApi
  images: ImageResolver
  snapshot: Snapshot
  derived: Derived
  status: 'loading' | 'ready' | 'error'
  error: string | null
  reload(): Promise<void>
  actions: DataActions
}

export const DataContext = createContext<DataContextValue | null>(null)

export function useData(): DataContextValue {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData debe usarse dentro de <DataProvider>')
  return value
}

/** URL para mostrar una foto privada (firmada) del producto. */
export function useImageUrl(path: string | null | undefined): { url: string | null; loading: boolean } {
  const { images } = useData()
  const [loaded, setLoaded] = useState<{ path: string; url: string | null } | null>(null)
  const cached = path ? images.peek(path) : undefined

  useEffect(() => {
    if (!path || cached) return
    let active = true
    void images.load(path).then((url) => {
      if (active) setLoaded({ path, url })
    })
    return () => {
      active = false
    }
  }, [path, cached, images])

  if (!path) return { url: null, loading: false }
  if (cached) return { url: cached, loading: false }
  if (loaded?.path === path) return { url: loaded.url, loading: false }
  return { url: null, loading: true }
}
