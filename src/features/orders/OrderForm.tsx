import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import type { OrderInput } from '../../types'
import { useData } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { Button } from '../../components/ui/Button'
import { Field, Input, MoneyInput, Textarea } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { nextOrderNumber } from '../../lib/calc'
import { toUserMessage } from '../../lib/errors'
import { LIMITS } from '../../lib/limits'
import { addDaysISO, parseAmount, todayISO } from '../../lib/format'
import { emptyToNull } from '../../lib/utils'

interface Errors {
  orderNumber?: string
  purchaseDate?: string
  eta?: string
  shipping?: string
}

export function OrderForm({ orderId, onClose }: { orderId?: string; onClose: () => void }) {
  const { snapshot, derived, actions } = useData()
  const toast = useToast()
  const navigate = useNavigate()
  const existing = orderId ? derived.ordersById.get(orderId) : undefined

  const [orderNumber, setOrderNumber] = useState(existing?.order_number ?? nextOrderNumber(snapshot.orders))
  const [reference, setReference] = useState(existing?.shein_reference ?? '')
  const [purchaseDate, setPurchaseDate] = useState(existing?.purchase_date ?? todayISO())
  const [eta, setEta] = useState(existing?.estimated_arrival_date ?? addDaysISO(todayISO(), 14))
  const [shipping, setShipping] = useState(existing ? String(existing.shipping_cost) : '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const e: Errors = {}
    const shippingCost = shipping.trim() ? parseAmount(shipping) : 0
    if (!orderNumber.trim()) e.orderNumber = 'Escribe un número de pedido.'
    else if (
      snapshot.orders.some(
        (o) => o.id !== existing?.id && o.order_number.trim().toLowerCase() === orderNumber.trim().toLowerCase(),
      )
    ) {
      e.orderNumber = 'Ya existe un pedido con ese número.'
    }
    if (!purchaseDate) e.purchaseDate = 'Elige la fecha de compra.'
    if (eta && purchaseDate && eta < purchaseDate) e.eta = 'La llegada no puede ser antes de la compra.'
    if (!Number.isFinite(shippingCost) || shippingCost < 0) e.shipping = 'Escribe un costo de envío válido.'
    else if (shippingCost > LIMITS.amount) e.shipping = 'El costo de envío es demasiado alto.'
    setErrors(e)
    if (Object.keys(e).length) return

    const input: OrderInput = {
      order_number: orderNumber.trim(),
      shein_reference: emptyToNull(reference)?.toUpperCase() ?? null,
      purchase_date: purchaseDate,
      estimated_arrival_date: eta || null,
      shipping_cost: shippingCost,
      notes: emptyToNull(notes),
    }
    setSaving(true)
    try {
      const order = await actions.saveOrder(input, existing?.id)
      toast.success(existing ? 'Pedido actualizado' : 'Pedido creado. Ahora agrega sus productos.')
      onClose()
      if (!existing) navigate(`/pedidos/${order.id}`)
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      title={existing ? `Editar pedido ${existing.order_number}` : 'Nuevo pedido'}
      description={existing ? undefined : 'Una compra en SHEIN puede incluir productos de varios clientes.'}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="order-form" block loading={saving}>
            {existing ? 'Guardar cambios' : 'Crear pedido'}
          </Button>
        </div>
      }
    >
      <form id="order-form" onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Número de pedido" required error={errors.orderNumber} hint="Tu número interno.">
            {(id, d) => (
              <Input
                id={id}
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                maxLength={LIMITS.orderNumber}
                aria-invalid={errors.orderNumber ? true : undefined}
                aria-describedby={d}
                autoComplete="off"
              />
            )}
          </Field>
          <Field label="Referencia de SHEIN" hint="Número de pedido que aparece en SHEIN.">
            {(id, d) => (
              <Input
                id={id}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej. GSU1N82K7QX00A1"
                maxLength={LIMITS.sheinReference}
                className="uppercase placeholder:normal-case"
                aria-describedby={d}
                autoComplete="off"
                autoCapitalize="characters"
              />
            )}
          </Field>
          <Field label="Fecha de compra" required error={errors.purchaseDate}>
            {(id, d) => (
              <Input
                id={id}
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                aria-invalid={errors.purchaseDate ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
          <Field label="Llegada estimada" error={errors.eta}>
            {(id, d) => (
              <Input
                id={id}
                type="date"
                value={eta}
                min={purchaseDate || undefined}
                onChange={(e) => setEta(e.target.value)}
                aria-invalid={errors.eta ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
          <Field label="Costo de envío" error={errors.shipping} hint="Déjalo vacío si el envío fue gratis.">
            {(id, d) => (
              <MoneyInput
                id={id}
                value={shipping}
                onChange={(e) => setShipping(e.target.value)}
                placeholder="0.00"
                aria-invalid={errors.shipping ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
        </div>
        <Field label="Notas">
          {(id) => (
            <Textarea
              id={id}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cupones usados, paquetería, número de guía…"
              maxLength={LIMITS.notes}
            />
          )}
        </Field>
      </form>
    </Sheet>
  )
}
