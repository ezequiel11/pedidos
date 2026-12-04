import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { useData } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { ProductThumb } from '../../components/ProductThumb'
import { Button } from '../../components/ui/Button'
import { Sheet } from '../../components/ui/Sheet'
import { toUserMessage } from '../../lib/errors'
import { formatMoney, pluralize } from '../../lib/format'
import { cn } from '../../lib/utils'

/** Asigna a un pedido productos que se registraron antes de comprarlos. */
export function AssignProductsSheet({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { snapshot, derived, actions } = useData()
  const toast = useToast()
  const order = derived.ordersById.get(orderId)
  const candidates = useMemo(() => snapshot.products.filter((p) => !p.order_id), [snapshot.products])
  const [selected, setSelected] = useState<Set<string>>(() => new Set(candidates.map((p) => p.id)))
  const [saving, setSaving] = useState(false)

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const save = async () => {
    setSaving(true)
    try {
      await actions.assignProductsToOrder([...selected], orderId)
      toast.success(`${pluralize(selected.size, 'producto')} agregado${selected.size === 1 ? '' : 's'} al pedido`)
      onClose()
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      title="Agregar productos sin pedido"
      description={`Se agregarán al pedido ${order?.order_number ?? ''}. Los pendientes de compra pasarán a “Pedido en SHEIN”.`}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button block onClick={() => void save()} loading={saving} disabled={selected.size === 0}>
            Agregar {selected.size > 0 ? `(${selected.size})` : ''}
          </Button>
        </div>
      }
    >
      {candidates.length === 0 ? (
        <p className="text-sm text-zinc-500">No hay productos sin pedido.</p>
      ) : (
        <ul className="space-y-2">
          {candidates.map((p) => {
            const checked = selected.has(p.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => toggle(p.id)}
                  aria-pressed={checked}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-2xl p-2.5 text-left ring-1 transition-colors ring-inset',
                    checked ? 'bg-brand-50/60 ring-brand-300' : 'ring-zinc-200 hover:bg-zinc-50',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-md border',
                      checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-zinc-300 bg-white',
                    )}
                  >
                    {checked && <Check className="size-3.5" />}
                  </span>
                  <ProductThumb product={p} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-900">{p.name}</span>
                    <span className="block truncate text-xs text-zinc-500">
                      {derived.customersById.get(p.customer_id)?.name} · {formatMoney(derived.productInfo.get(p.id)?.totalPrice ?? 0)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
