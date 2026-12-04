import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { CustomerForm } from '../features/customers/CustomerForm'
import { DeliveryDetail } from '../features/deliveries/DeliveryDetail'
import { DeliveryForm } from '../features/deliveries/DeliveryForm'
import { AssignProductsSheet } from '../features/orders/AssignProductsSheet'
import { OrderForm } from '../features/orders/OrderForm'
import { PaymentForm } from '../features/payments/PaymentForm'
import { ProductDetail } from '../features/products/ProductDetail'
import { ProductForm } from '../features/products/ProductForm'
import { GlobalSearch } from '../features/search/GlobalSearch'
import { ChangePasswordSheet } from '../auth/ChangePasswordSheet'
import { SheetsContext, type SheetDescriptor } from './context'

interface Entry {
  key: number
  pathname: string
  sheet: SheetDescriptor
}

function renderSheet(sheet: SheetDescriptor, onClose: () => void) {
  switch (sheet.type) {
    case 'productForm':
      return <ProductForm productId={sheet.productId} defaults={sheet.defaults} onClose={onClose} />
    case 'productDetail':
      return <ProductDetail productId={sheet.productId} onClose={onClose} />
    case 'orderForm':
      return <OrderForm orderId={sheet.orderId} onClose={onClose} />
    case 'customerForm':
      return <CustomerForm customerId={sheet.customerId} onClose={onClose} />
    case 'paymentForm':
      return (
        <PaymentForm
          paymentId={sheet.paymentId}
          customerId={sheet.customerId}
          productId={sheet.productId}
          onClose={onClose}
        />
      )
    case 'deliveryForm':
      return (
        <DeliveryForm
          deliveryId={sheet.deliveryId}
          customerId={sheet.customerId}
          productIds={sheet.productIds}
          onClose={onClose}
        />
      )
    case 'deliveryDetail':
      return <DeliveryDetail deliveryId={sheet.deliveryId} onClose={onClose} />
    case 'assignProducts':
      return <AssignProductsSheet orderId={sheet.orderId} onClose={onClose} />
    case 'search':
      return <GlobalSearch onClose={onClose} />
    case 'password':
      return <ChangePasswordSheet onClose={onClose} />
  }
}

export function SheetsProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [entries, setEntries] = useState<Entry[]>([])
  const nextKey = useRef(1)

  const open = useCallback(
    (sheet: SheetDescriptor) => {
      const key = nextKey.current++
      setEntries((list) => [...list.filter((e) => e.pathname === pathname), { key, pathname, sheet }])
    },
    [pathname],
  )

  const close = useCallback((key: number) => setEntries((list) => list.filter((e) => e.key !== key)), [])

  const value = useMemo(() => ({ open }), [open])

  // Al cambiar de pantalla se ocultan las hojas abiertas en la pantalla anterior.
  const visible = entries.filter((e) => e.pathname === pathname)

  return (
    <SheetsContext.Provider value={value}>
      {children}
      {visible.map((entry) => (
        <SheetSlot key={entry.key}>{renderSheet(entry.sheet, () => close(entry.key))}</SheetSlot>
      ))}
    </SheetsContext.Provider>
  )
}

function SheetSlot({ children }: { children: ReactNode }) {
  return <>{children}</>
}
