import { useData } from '../../data/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import type { DeliveryInfo } from '../../lib/calc'
import { daysFromToday, pluralize, todayISO } from '../../lib/format'

export type DeliveryTone = 'delivered' | 'overdue' | 'today' | 'scheduled' | 'unscheduled'

export function deliveryTone(info: DeliveryInfo): DeliveryTone {
  if (info.isDelivered) return 'delivered'
  if (info.isOverdue) return 'overdue'
  const diff = daysFromToday(info.delivery.scheduled_date)
  if (diff === null) return 'unscheduled'
  return diff === 0 ? 'today' : 'scheduled'
}

export const DELIVERY_TONE_META: Record<DeliveryTone, { label: string; badge: string }> = {
  delivered: { label: 'Entregada', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  overdue: { label: 'Atrasada', badge: 'bg-rose-50 text-rose-700 ring-rose-200' },
  today: { label: 'Hoy', badge: 'bg-brand-50 text-brand-800 ring-brand-200' },
  scheduled: { label: 'Programada', badge: 'bg-blue-50 text-blue-800 ring-blue-200' },
  unscheduled: { label: 'Sin fecha', badge: 'bg-zinc-100 text-zinc-700 ring-zinc-200' },
}

/** Confirma y marca una entrega como realizada (y sus productos como entregados). */
export function useMarkDelivered() {
  const { actions, derived } = useData()
  const confirm = useConfirm()
  const toast = useToast()
  return (deliveryId: string) => {
    const info = derived.deliveryInfo.get(deliveryId)
    const count = info?.products.length ?? 0
    return confirm({
      title: '¿Marcar como entregada?',
      description: `${count > 0 ? `${pluralize(count, 'producto')} se marcará${count === 1 ? '' : 'n'} como entregado${count === 1 ? '' : 's'}.` : ''} Se registrará la fecha de hoy como fecha de entrega.`,
      confirmLabel: 'Sí, ya se entregó',
      onConfirm: async () => {
        await actions.markDeliveryDelivered(deliveryId, todayISO())
        toast.success('¡Entrega completada!')
      },
    })
  }
}
