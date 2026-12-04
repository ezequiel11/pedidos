import { Link } from 'react-router'
import { CalendarDays, ChevronRight, Plane } from 'lucide-react'
import type { Order, ProductStatus } from '../../types'
import { useData } from '../../data/context'
import { ProductThumb } from '../../components/ProductThumb'
import { Badge, ProductStatusBadge } from '../../components/ui/Badge'
import { cardClass } from '../../components/ui/styles'
import { PRODUCT_STATUSES, PRODUCT_STATUS_META } from '../../lib/constants'
import type { OrderInfo } from '../../lib/calc'
import { daysFromToday, formatDate, formatMoney, pluralize } from '../../lib/format'
import { cn } from '../../lib/utils'

/** Etapa general del pedido = el estado menos avanzado de sus productos. */
function orderStage(info: OrderInfo | undefined): ProductStatus | 'empty' | 'done' {
  if (!info || info.productCount === 0) return 'empty'
  if (info.deliveredCount === info.productCount) return 'done'
  return PRODUCT_STATUSES.find((s) => info.statusCounts[s] > 0) ?? 'done'
}

export function OrderStageBadge({ info }: { info: OrderInfo | undefined }) {
  const stage = orderStage(info)
  if (stage === 'empty') return <Badge className="bg-zinc-100 text-zinc-600 ring-zinc-200">Sin productos</Badge>
  if (stage === 'done') return <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">Completado</Badge>
  return <ProductStatusBadge status={stage} />
}

export function StatusBar({ counts, total, className }: { counts: Record<ProductStatus, number>; total: number; className?: string }) {
  if (total === 0) return <div className={cn('h-2 rounded-full bg-zinc-100', className)} />
  return (
    <div className={cn('flex h-2 gap-0.5 overflow-hidden rounded-full bg-zinc-100', className)}>
      {PRODUCT_STATUSES.map((s) =>
        counts[s] > 0 ? (
          <div
            key={s}
            className={cn('h-full', PRODUCT_STATUS_META[s].dot)}
            style={{ width: `${(counts[s] / total) * 100}%` }}
            title={`${PRODUCT_STATUS_META[s].label}: ${counts[s]}`}
          />
        ) : null,
      )}
    </div>
  )
}

function arrivalText(order: Order, info: OrderInfo | undefined): string | null {
  if (!order.estimated_arrival_date) return null
  const arrived = info && info.productCount > 0 && PRODUCT_STATUSES.slice(0, 3).every((s) => info.statusCounts[s] === 0)
  if (arrived) return null
  const diff = daysFromToday(order.estimated_arrival_date)
  if (diff === null) return null
  if (diff > 1) return `Llega en ${diff} días`
  if (diff === 1) return 'Llega mañana'
  if (diff === 0) return 'Llega hoy'
  return `Llegada estimada: ${formatDate(order.estimated_arrival_date)}`
}

export function OrderCard({ order }: { order: Order }) {
  const { derived } = useData()
  const info = derived.orderInfo.get(order.id)
  const products = derived.productsByOrder.get(order.id) ?? []
  const arrival = arrivalText(order, info)

  return (
    <Link
      to={`/pedidos/${order.id}`}
      className={cn(cardClass, 'group block p-4 transition-shadow hover:shadow-md focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-zinc-900">{order.order_number}</h3>
            <OrderStageBadge info={info} />
          </div>
          {order.shein_reference && <p className="mt-0.5 truncate font-mono text-xs text-zinc-400">{order.shein_reference}</p>}
        </div>
        <ChevronRight className="mt-1 size-5 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5" aria-hidden />
          Comprado el {formatDate(order.purchase_date)}
        </span>
        {arrival && (
          <span className="inline-flex items-center gap-1 text-violet-700">
            <Plane className="size-3.5" aria-hidden />
            {arrival}
          </span>
        )}
      </div>

      <StatusBar counts={info?.statusCounts ?? ({} as Record<ProductStatus, number>)} total={info?.productCount ?? 0} className="mt-4" />

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {products.slice(0, 4).map((p) => (
              <ProductThumb key={p.id} product={p} size="xs" className="ring-2 ring-white" />
            ))}
          </div>
          <div className="text-xs text-zinc-500">
            {pluralize(info?.productCount ?? 0, 'producto')}
            <br />
            {pluralize(info?.customerCount ?? 0, 'cliente')}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-semibold text-zinc-900 tabular-nums">{formatMoney(info?.totalPrice ?? 0)}</div>
          <div className={cn('text-xs tabular-nums', (info?.profit ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
            Ganancia {formatMoney(info?.profit ?? 0)}
          </div>
        </div>
      </div>
    </Link>
  )
}
