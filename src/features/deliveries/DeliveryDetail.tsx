import { Link } from 'react-router'
import { CalendarDays, CheckCheck, HandCoins, MapPin, Navigation, Pencil, StickyNote, Trash2, Undo2, User } from 'lucide-react'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import { WhatsAppButton } from '../../components/WhatsAppButton'
import { Button, IconButton } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Sheet } from '../../components/ui/Sheet'
import { Card, InfoRow, MoneyStat } from '../../components/ui/misc'
import { buttonClass } from '../../components/ui/styles'
import { capitalize, formatDateLong, formatMoney, formatTime } from '../../lib/format'
import { cn } from '../../lib/utils'
import { customerWhatsApp, deliveryMessage } from '../../lib/whatsapp'
import { ProductRow } from '../products/ProductRow'
import { DELIVERY_TONE_META, deliveryTone, useMarkDelivered } from './helpers'

export function DeliveryDetail({ deliveryId, onClose }: { deliveryId: string; onClose: () => void }) {
  const { derived, actions } = useData()
  const sheets = useSheets()
  const confirm = useConfirm()
  const toast = useToast()
  const markDelivered = useMarkDelivered()

  const info = derived.deliveryInfo.get(deliveryId)
  const customer = info ? derived.customersById.get(info.delivery.customer_id) : undefined
  if (!info || !customer) {
    return (
      <Sheet title="Entrega" onClose={onClose}>
        <p className="text-sm text-zinc-500">Esta entrega ya no existe.</p>
      </Sheet>
    )
  }

  const delivery = info.delivery
  const tone = deliveryTone(info)
  const meta = DELIVERY_TONE_META[tone]
  const mapsUrl = delivery.location
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(delivery.location)}`
    : null

  const remove = () =>
    void confirm({
      title: '¿Eliminar esta entrega?',
      description: 'Los productos no se eliminan: quedarán como “sin programar” para que puedas reprogramarlos.',
      confirmLabel: 'Eliminar entrega',
      tone: 'danger',
      onConfirm: async () => {
        await actions.deleteDelivery(delivery.id)
        toast.success('Entrega eliminada')
        onClose()
      },
    })

  const undo = () =>
    void confirm({
      title: '¿Deshacer la entrega?',
      description: 'La entrega volverá a quedar pendiente y sus productos pasarán a “Listo para entrega”.',
      confirmLabel: 'Deshacer',
      onConfirm: async () => {
        await actions.undoDeliveryDelivered(delivery.id)
        toast.success('La entrega volvió a quedar pendiente')
      },
    })

  return (
    <Sheet
      title={`Entrega para ${customer.name}`}
      description={<Badge className={meta.badge}>{meta.label}</Badge>}
      onClose={onClose}
      size="lg"
      headerActions={
        <IconButton label="Eliminar entrega" onClick={remove}>
          <Trash2 className="size-4 text-rose-600" />
        </IconButton>
      }
      footer={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            icon={<Pencil className="size-4" />}
            onClick={() => sheets.open({ type: 'deliveryForm', deliveryId: delivery.id })}
          >
            Editar
          </Button>
          {info.isDelivered ? (
            <Button variant="secondary" block icon={<Undo2 className="size-4" />} onClick={undo}>
              Deshacer entrega
            </Button>
          ) : (
            <Button block icon={<CheckCheck className="size-4" />} onClick={() => void markDelivered(delivery.id)}>
              Marcar como entregada
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div
          className={cn(
            'rounded-2xl p-4 text-sm',
            tone === 'delivered' && 'bg-emerald-50 text-emerald-900',
            tone === 'overdue' && 'bg-rose-50 text-rose-900',
            (tone === 'today' || tone === 'scheduled' || tone === 'unscheduled') && 'bg-blue-50 text-blue-900',
          )}
        >
          {info.isDelivered ? (
            <>Entregada el {formatDateLong(delivery.delivered_date)}.</>
          ) : tone === 'overdue' ? (
            <>Estaba programada para el {formatDateLong(delivery.scheduled_date)}. ¿Ya se entregó? Márcala o reprograma la fecha.</>
          ) : (
            <>
              Programada para {tone === 'today' ? 'hoy' : `el ${formatDateLong(delivery.scheduled_date)}`}
              {delivery.scheduled_time ? ` a las ${formatTime(delivery.scheduled_time)}` : ''}.
            </>
          )}
        </div>

        {!info.isDelivered && (
          <WhatsAppButton
            block
            phone={customerWhatsApp(customer)}
            message={deliveryMessage(customer, delivery, info.products, {
              total: info.totalPrice,
              paid: info.paid,
              balance: info.balance,
            })}
            label="Avisar por WhatsApp"
          />
        )}

        <Card className="divide-y divide-zinc-100 px-4">
          <InfoRow icon={User} label="Cliente">
            <Link to={`/clientes/${customer.id}`} className="font-medium text-brand-700 hover:underline">
              {customer.name}
            </Link>
          </InfoRow>
          <InfoRow icon={CalendarDays} label="Fecha programada">
            {delivery.scheduled_date ? capitalize(formatDateLong(delivery.scheduled_date)) : 'Sin fecha'}
            {delivery.scheduled_time ? ` · ${formatTime(delivery.scheduled_time)}` : ''}
          </InfoRow>
          <InfoRow icon={MapPin} label="Lugar">
            <span className="flex items-start justify-between gap-2">
              <span>{delivery.location || 'Por definir'}</span>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass('ghost', 'icon-sm')}
                  aria-label="Abrir en Google Maps"
                  title="Abrir en Google Maps"
                >
                  <Navigation className="size-4" />
                </a>
              )}
            </span>
          </InfoRow>
          {delivery.notes && (
            <InfoRow icon={StickyNote} label="Notas">
              <span className="whitespace-pre-line">{delivery.notes}</span>
            </InfoRow>
          )}
        </Card>

        <div className="grid grid-cols-3 gap-2">
          <MoneyStat label="Total" value={formatMoney(info.totalPrice)} />
          <MoneyStat label="Pagado" value={formatMoney(info.paid)} tone="positive" />
          <MoneyStat label="Por cobrar" value={formatMoney(info.balance)} tone={info.balance > 0 ? 'negative' : 'muted'} />
        </div>
        {info.balance > 0 && (
          <Button
            variant="secondary"
            block
            icon={<HandCoins className="size-4" />}
            onClick={() => sheets.open({ type: 'paymentForm', customerId: customer.id })}
          >
            Registrar pago
          </Button>
        )}

        <div>
          <p className="mb-2 text-sm font-semibold text-zinc-900">Productos ({info.products.length})</p>
          {info.products.length === 0 ? (
            <p className="text-sm text-zinc-500">Esta entrega no tiene productos.</p>
          ) : (
            <Card className="divide-y divide-zinc-100 p-1.5">
              {info.products.map((p) => (
                <ProductRow key={p.id} product={p} showCustomer={false} />
              ))}
            </Card>
          )}
        </div>
      </div>
    </Sheet>
  )
}
