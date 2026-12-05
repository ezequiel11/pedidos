import { useMemo, useState, type FormEvent } from 'react'
import { Check, Home, MapPin } from 'lucide-react'
import type { DeliveryInput } from '../../types'
import { useData } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { CustomerPicker } from '../../components/CustomerPicker'
import { ProductThumb } from '../../components/ProductThumb'
import { Button } from '../../components/ui/Button'
import { ProductStatusBadge } from '../../components/ui/Badge'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { deliverableProducts } from '../../lib/calc'
import { DELIVERABLE_STATUSES } from '../../lib/constants'
import { toUserMessage } from '../../lib/errors'
import { LIMITS } from '../../lib/limits'
import { addDaysISO, formatMoney, todayISO } from '../../lib/format'
import { cn, emptyToNull } from '../../lib/utils'

export function DeliveryForm({
  deliveryId,
  customerId,
  productIds,
  onClose,
}: {
  deliveryId?: string
  customerId?: string
  productIds?: string[]
  onClose: () => void
}) {
  const { derived, actions } = useData()
  const toast = useToast()
  const existing = deliveryId ? derived.deliveriesById.get(deliveryId) : undefined

  const [customer, setCustomer] = useState(existing?.customer_id ?? customerId ?? '')
  const initialCustomer = derived.customersById.get(existing?.customer_id ?? customerId ?? '')
  const [selected, setSelected] = useState<Set<string>>(() => {
    if (existing) return new Set((derived.productsByDelivery.get(existing.id) ?? []).map((p) => p.id))
    if (productIds) return new Set(productIds)
    const list = derived.productsByCustomer.get(customerId ?? '') ?? []
    return new Set(deliverableProducts(list, derived.deliveryIdByProduct).filter((p) => DELIVERABLE_STATUSES.includes(p.status)).map((p) => p.id))
  })
  const [location, setLocation] = useState(
    existing?.location ?? initialCustomer?.meeting_point ?? initialCustomer?.address ?? '',
  )
  const [date, setDate] = useState(existing?.scheduled_date ?? addDaysISO(todayISO(), 1))
  const [time, setTime] = useState(existing?.scheduled_time ?? '')
  const [deliveredDate, setDeliveredDate] = useState(existing?.delivered_date ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [errors, setErrors] = useState<{ customer?: string; products?: string; date?: string }>({})
  const [saving, setSaving] = useState(false)

  const customerRecord = derived.customersById.get(customer)
  const candidates = useMemo(
    () => deliverableProducts(derived.productsByCustomer.get(customer) ?? [], derived.deliveryIdByProduct, existing?.id),
    [derived, customer, existing?.id],
  )
  // Al editar una entrega ya realizada, sus productos ya están "entregados": se muestran igual.
  const options = useMemo(() => {
    if (!existing) return candidates
    const current = derived.productsByDelivery.get(existing.id) ?? []
    const ids = new Set(candidates.map((p) => p.id))
    return [...candidates, ...current.filter((p) => !ids.has(p.id))]
  }, [candidates, derived, existing])

  const selectedTotal = options
    .filter((p) => selected.has(p.id))
    .reduce((sum, p) => sum + (derived.productInfo.get(p.id)?.balance ?? 0), 0)

  const changeCustomer = (id: string) => {
    setCustomer(id)
    const c = derived.customersById.get(id)
    const list = deliverableProducts(derived.productsByCustomer.get(id) ?? [], derived.deliveryIdByProduct)
    setSelected(new Set(list.filter((p) => DELIVERABLE_STATUSES.includes(p.status)).map((p) => p.id)))
    setLocation(c?.meeting_point ?? c?.address ?? '')
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const e: typeof errors = {}
    if (!customer) e.customer = 'Selecciona el cliente.'
    if (selected.size === 0) e.products = 'Elige al menos un producto para entregar.'
    if (!date) e.date = 'Elige la fecha de entrega.'
    setErrors(e)
    if (Object.keys(e).length) return

    const input: DeliveryInput = {
      customer_id: customer,
      location: emptyToNull(location),
      scheduled_date: date,
      scheduled_time: time || null,
      delivered_date: existing ? deliveredDate || null : null,
      notes: emptyToNull(notes),
    }
    setSaving(true)
    try {
      await actions.saveDelivery(input, [...selected], existing?.id)
      toast.success(existing ? 'Entrega actualizada' : 'Entrega programada')
      onClose()
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const locationChips = [
    customerRecord?.meeting_point ? { icon: MapPin, label: 'Punto de encuentro', value: customerRecord.meeting_point } : null,
    customerRecord?.address ? { icon: Home, label: 'Domicilio', value: customerRecord.address } : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null)

  return (
    <Sheet
      title={existing ? 'Editar entrega' : 'Programar entrega'}
      description="Agrupa en una sola entrega los productos del mismo cliente."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="delivery-form" block loading={saving}>
            {existing ? 'Guardar cambios' : 'Programar entrega'}
          </Button>
        </div>
      }
    >
      <form id="delivery-form" onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
        <Field label="Cliente" required error={errors.customer}>
          {(id, d) =>
            existing ? (
              <Input id={id} value={customerRecord?.name ?? ''} disabled aria-describedby={d} />
            ) : (
              <CustomerPicker id={id} value={customer} onChange={changeCustomer} invalid={Boolean(errors.customer)} describedBy={d} />
            )
          }
        </Field>

        {customer && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-zinc-700">
                Productos a entregar <span className="text-brand-600">*</span>
              </p>
              {options.length > 1 && (
                <button
                  type="button"
                  className="text-xs font-medium text-brand-700 hover:underline"
                  onClick={() =>
                    setSelected(selected.size === options.length ? new Set() : new Set(options.map((p) => p.id)))
                  }
                >
                  {selected.size === options.length ? 'Quitar todos' : 'Seleccionar todos'}
                </button>
              )}
            </div>
            {options.length === 0 ? (
              <p className="rounded-2xl bg-zinc-50 p-4 text-sm text-zinc-500">
                Este cliente no tiene productos pendientes de entregar.
              </p>
            ) : (
              <ul className="space-y-2">
                {options.map((p) => {
                  const checked = selected.has(p.id)
                  const info = derived.productInfo.get(p.id)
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
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <ProductStatusBadge status={p.status} />
                            {info && info.balance > 0 && (
                              <span className="text-xs text-rose-600 tabular-nums">Debe {formatMoney(info.balance)}</span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {errors.products && <p className="text-xs font-medium text-rose-600">{errors.products}</p>}
            {selected.size > 0 && selectedTotal > 0 && (
              <p className="text-xs text-zinc-500">
                Saldo por cobrar en esta entrega: <strong className="text-zinc-900 tabular-nums">{formatMoney(selectedTotal)}</strong>
              </p>
            )}
          </div>
        )}

        <Field label="Lugar de entrega">
          {(id) => (
            <div className="space-y-2">
              <Input
                id={id}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Plaza Galerías, entrada principal"
                maxLength={LIMITS.location}
                autoComplete="off"
              />
              {locationChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {locationChips.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setLocation(chip.value)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
                    >
                      <chip.icon className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{chip.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha programada" required error={errors.date}>
            {(id, d) => (
              <Input
                id={id}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
          <Field label="Hora (opcional)">
            {(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
          </Field>
        </div>

        {existing && (
          <Field label="Fecha real de entrega" hint="Déjala vacía si aún no se entrega.">
            {(id, d) => (
              <Input
                id={id}
                type="date"
                value={deliveredDate}
                max={todayISO()}
                onChange={(e) => setDeliveredDate(e.target.value)}
                aria-describedby={d}
              />
            )}
          </Field>
        )}

        <Field label="Notas de la entrega">
          {(id) => (
            <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Llevar cambio, tocar el timbre 2…" maxLength={LIMITS.notes} />
          )}
        </Field>
      </form>
    </Sheet>
  )
}
