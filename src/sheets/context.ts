import { createContext, useContext } from 'react'
import type { ProductInput } from '../types'

/** Paneles (hojas) que se pueden abrir desde cualquier pantalla. */
export type SheetDescriptor =
  | { type: 'productForm'; productId?: string; defaults?: Partial<ProductInput> }
  | { type: 'productDetail'; productId: string }
  | { type: 'orderForm'; orderId?: string }
  | { type: 'customerForm'; customerId?: string }
  | { type: 'paymentForm'; paymentId?: string; customerId?: string; productId?: string }
  | { type: 'deliveryForm'; deliveryId?: string; customerId?: string; productIds?: string[] }
  | { type: 'deliveryDetail'; deliveryId: string }
  | { type: 'assignProducts'; orderId: string }
  | { type: 'search' }
  | { type: 'password' }

export interface SheetsContextValue {
  open(sheet: SheetDescriptor): void
}

export const SheetsContext = createContext<SheetsContextValue | null>(null)

export function useSheets(): SheetsContextValue {
  const value = useContext(SheetsContext)
  if (!value) throw new Error('useSheets debe usarse dentro de <SheetsProvider>')
  return value
}
