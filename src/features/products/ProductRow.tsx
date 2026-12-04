import type { Product } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { PaymentStatusBadge, ProductStatusSelect } from '../../components/ui/Badge'
import { ProductThumb } from '../../components/ProductThumb'
import { formatMoney } from '../../lib/format'
import { cn } from '../../lib/utils'
import { productVariant, useProductStatusChange } from './helpers'

/** Fila de producto con foto, estado editable y estado de pago. */
export function ProductRow({
  product,
  showCustomer = true,
  showOrder = true,
  className,
}: {
  product: Product
  showCustomer?: boolean
  showOrder?: boolean
  className?: string
}) {
  const { derived } = useData()
  const sheets = useSheets()
  const changeStatus = useProductStatusChange()
  const info = derived.productInfo.get(product.id)
  const customer = derived.customersById.get(product.customer_id)
  const order = product.order_id ? derived.ordersById.get(product.order_id) : undefined
  const variant = productVariant(product)
  const context = [showCustomer ? customer?.name : null, showOrder ? (order?.order_number ?? 'Sin pedido') : null]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => sheets.open({ type: 'productDetail', productId: product.id })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          sheets.open({ type: 'productDetail', productId: product.id })
        }
      }}
      className={cn(
        'flex cursor-pointer gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none',
        className,
      )}
    >
      <ProductThumb product={product} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-900">{product.name}</p>
            {variant && <p className="truncate text-xs text-zinc-500">{variant}</p>}
            {context && <p className="truncate text-xs text-zinc-400">{context}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold text-zinc-900 tabular-nums">{formatMoney(info?.totalPrice ?? 0)}</p>
            {info && (
              <p className={cn('text-xs tabular-nums', info.profit >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                {info.profit >= 0 ? '+' : ''}
                {formatMoney(info.profit)}
              </p>
            )}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <ProductStatusSelect status={product.status} onChange={(s) => void changeStatus(product, s)} />
          {info && <PaymentStatusBadge status={info.paymentStatus} />}
        </div>
      </div>
    </div>
  )
}
