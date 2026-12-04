import { CalendarDays, CheckCheck, MapPin } from 'lucide-react'
import type { Delivery } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { ProductThumb } from '../../components/ProductThumb'
import { WhatsAppButton } from '../../components/WhatsAppButton'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Avatar } from '../../components/ui/misc'
import { cardClass } from '../../components/ui/styles'
import { capitalize, formatDateLong, formatMoney, formatRelativeDay, formatTime, pluralize } from '../../lib/format'
import { cn } from '../../lib/utils'
import { customerWhatsApp, deliveryMessage } from '../../lib/whatsapp'
import { DELIVERY_TONE_META, deliveryTone, useMarkDelivered } from './helpers'

export function DeliveryCard({ delivery, showCustomer = true }: { delivery: Delivery; showCustomer?: boolean }) {
  const { derived } = useData()
  const sheets = useSheets()
  const markDelivered = useMarkDelivered()
  const info = derived.deliveryInfo.get(delivery.id)
  const customer = derived.customersById.get(delivery.customer_id)
  if (!info || !customer) return null

  const tone = deliveryTone(info)
  const meta = DELIVERY_TONE_META[tone]
  const when = info.isDelivered
    ? `Entregada el ${formatDateLong(delivery.delivered_date)}`
    : delivery.scheduled_date
      ? `${capitalize(formatRelativeDay(delivery.scheduled_date))}${delivery.scheduled_time ? ` · ${formatTime(delivery.scheduled_time)}` : ''}`
      : 'Sin fecha'

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => sheets.open({ type: 'deliveryDetail', deliveryId: delivery.id })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') sheets.open({ type: 'deliveryDetail', deliveryId: delivery.id })
      }}
      className={cn(
        cardClass,
        'cursor-pointer p-4 transition-shadow hover:shadow-md focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none',
        tone === 'overdue' && 'border-rose-200',
      )}
    >
      <div className="flex items-start gap-3">
        {showCustomer && <Avatar name={customer.name} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {showCustomer && <p className="truncate text-sm font-semibold text-zinc-900">{customer.name}</p>}
              <p className="flex items-center gap-1.5 text-sm text-zinc-700">
                <CalendarDays className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
                <span className="truncate">{when}</span>
              </p>
            </div>
            <Badge className={cn(meta.badge, 'shrink-0')}>{meta.label}</Badge>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
            <MapPin className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
            <span className="truncate">{delivery.location || 'Lugar por definir'}</span>
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {info.products.slice(0, 4).map((p) => (
              <ProductThumb key={p.id} product={p} size="xs" className="ring-2 ring-white" />
            ))}
          </div>
          <span className="text-xs text-zinc-500">{pluralize(info.products.length, 'producto')}</span>
        </div>
        <span className={cn('text-xs font-semibold tabular-nums', info.balance > 0 ? 'text-rose-600' : 'text-emerald-700')}>
          {info.balance > 0 ? `Por cobrar ${formatMoney(info.balance)}` : 'Pagado'}
        </span>
      </div>

      {!info.isDelivered && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
          <WhatsAppButton
            size="sm"
            phone={customerWhatsApp(customer)}
            message={deliveryMessage(customer, delivery, info.products, {
              total: info.totalPrice,
              paid: info.paid,
              balance: info.balance,
            })}
            label="Avisar"
          />
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            icon={<CheckCheck className="size-4" />}
            onClick={(e) => {
              e.stopPropagation()
              void markDelivered(delivery.id)
            }}
          >
            Marcar entregada
          </Button>
        </div>
      )}
    </div>
  )
}
