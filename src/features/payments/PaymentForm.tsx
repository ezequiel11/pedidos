import { useMemo, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import type { PaymentInput, PaymentMethod } from '../../types'
import { useData } from '../../data/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import { CustomerPicker } from '../../components/CustomerPicker'
import { Button } from '../../components/ui/Button'
import { Field, Input, MoneyInput, Select, Textarea } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from '../../lib/constants'
import { toUserMessage } from '../../lib/errors'
import { LIMITS } from '../../lib/limits'
import { formatMoney, parseAmount, roundMoney, todayISO } from '../../lib/format'
import { cn, emptyToNull } from '../../lib/utils'

export function PaymentForm({
  paymentId,
  customerId,
  productId,
  onClose,
}: {
  paymentId?: string
  customerId?: string
  productId?: string
  onClose: () => void
}) {
  const { snapshot, derived, actions } = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const existing = paymentId ? snapshot.payments.find((p) => p.id === paymentId) : undefined

  const [customer, setCustomer] = useState(existing?.customer_id ?? customerId ?? '')
  const [target, setTarget] = useState(existing?.product_id ?? productId ?? '')
  const [amount, setAmount] = useState(() => {
    if (existing) return String(existing.amount)
    const balance = productId
      ? derived.productInfo.get(productId)?.balance
      : customerId
        ? derived.customerInfo.get(customerId)?.balance
        : undefined
    return balance && balance > 0 ? String(balance) : ''
  })
  const [date, setDate] = useState(existing?.payment_date ?? todayISO())
  const [method, setMethod] = useState<PaymentMethod>(existing?.method ?? 'cash')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [errors, setErrors] = useState<{ customer?: string; amount?: string; date?: string }>({})
  const [saving, setSaving] = useState(false)

  const customerProducts = useMemo(
    () =>
      (derived.productsByCustomer.get(customer) ?? [])
        .slice()
        .sort((a, b) => (a.order_date < b.order_date ? -1 : 1)),
    [derived, customer],
  )
  const customerInfo = derived.customerInfo.get(customer)
  const targetInfo = target ? derived.productInfo.get(target) : undefined
  // Al editar, el saldo mostrado no debe contar este mismo pago.
  const editingOffset = existing && existing.customer_id === customer ? existing.amount : 0
  const customerBalance = roundMoney((customerInfo?.balance ?? 0) + editingOffset)
  const targetBalance = targetInfo ? roundMoney(targetInfo.balance + (existing?.product_id === target ? editingOffset : 0)) : 0

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = parseAmount(amount)
    const e: typeof errors = {}
    if (!customer) e.customer = 'Selecciona el cliente que pagó.'
    if (!Number.isFinite(value) || value <= 0) e.amount = 'Escribe un monto mayor a $0.'
    else if (value > LIMITS.amount) e.amount = 'El monto es demasiado alto.'
    if (!date) e.date = 'Elige la fecha del pago.'
    setErrors(e)
    if (Object.keys(e).length) return

    const input: PaymentInput = {
      customer_id: customer,
      product_id: target && customerProducts.some((p) => p.id === target) ? target : null,
      amount: roundMoney(value),
      payment_date: date,
      method,
      notes: emptyToNull(notes),
    }
    setSaving(true)
    try {
      await actions.savePayment(input, existing?.id)
      const extra = value > customerBalance && customerBalance >= 0 ? ' Quedó saldo a favor del cliente.' : ''
      toast.success(`${existing ? 'Pago actualizado' : `Pago de ${formatMoney(value)} registrado`}.${extra}`)
      onClose()
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const remove = () =>
    existing &&
    void confirm({
      title: '¿Eliminar este pago?',
      description: `Se eliminará el pago de ${formatMoney(existing.amount)} y el saldo del cliente se recalculará.`,
      confirmLabel: 'Eliminar pago',
      tone: 'danger',
      onConfirm: async () => {
        await actions.deletePayment(existing.id)
        toast.success('Pago eliminado')
        onClose()
      },
    })

  return (
    <Sheet
      title={existing ? 'Editar pago' : 'Registrar pago'}
      description="Puedes registrar pagos completos o parciales (anticipos)."
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {existing ? (
            <Button variant="danger-soft" icon={<Trash2 className="size-4" />} onClick={remove} disabled={saving}>
              Eliminar
            </Button>
          ) : (
            <Button variant="secondary" block onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
          )}
          <Button type="submit" form="payment-form" block loading={saving}>
            {existing ? 'Guardar cambios' : 'Registrar pago'}
          </Button>
        </div>
      }
    >
      <form id="payment-form" onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
        <Field label="Cliente" required error={errors.customer}>
          {(id, d) => (
            <CustomerPicker
              id={id}
              value={customer}
              onChange={(v) => {
                setCustomer(v)
                setTarget('')
                const balance = derived.customerInfo.get(v)?.balance ?? 0
                if (!existing) setAmount(balance > 0 ? String(balance) : '')
              }}
              invalid={Boolean(errors.customer)}
              describedBy={d}
            />
          )}
        </Field>

        {customerInfo && (
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-zinc-50 p-3 text-center">
            <div>
              <div className="text-[11px] text-zinc-500">Total comprado</div>
              <div className="text-sm font-semibold tabular-nums">{formatMoney(customerInfo.totalPrice)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Pagado</div>
              <div className="text-sm font-semibold text-emerald-700 tabular-nums">
                {formatMoney(roundMoney(customerInfo.totalPaid - editingOffset))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Saldo</div>
              <div className={cn('text-sm font-semibold tabular-nums', customerBalance > 0 ? 'text-rose-600' : 'text-zinc-900')}>
                {formatMoney(customerBalance)}
              </div>
            </div>
          </div>
        )}

        <Field label="Monto" required error={errors.amount}>
          {(id, d) => (
            <div className="space-y-2">
              <MoneyInput
                id={id}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="text-lg font-semibold"
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={d}
              />
              <div className="flex flex-wrap gap-1.5">
                {customerBalance > 0 && (
                  <QuickAmount label={`Saldo total ${formatMoney(customerBalance)}`} onClick={() => setAmount(String(customerBalance))} />
                )}
                {targetInfo && targetBalance > 0 && (
                  <QuickAmount label={`Saldo del producto ${formatMoney(targetBalance)}`} onClick={() => setAmount(String(targetBalance))} />
                )}
                {customerBalance > 0 && (
                  <QuickAmount label="Mitad" onClick={() => setAmount(String(roundMoney(customerBalance / 2)))} />
                )}
              </div>
            </div>
          )}
        </Field>

        <Field label="Método de pago">
          {() => (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Método de pago">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => setMethod(m)}
                  className={cn(
                    'rounded-xl px-3 py-2.5 text-sm font-medium ring-1 transition-colors ring-inset',
                    method === m ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50',
                  )}
                >
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          )}
        </Field>

        <Field label="Fecha del pago" required error={errors.date}>
          {(id, d) => (
            <Input
              id={id}
              type="date"
              value={date}
              max={todayISO()}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={d}
            />
          )}
        </Field>

        {customer && customerProducts.length > 0 && (
          <Field label="Aplicar a" hint="Si eliges “Saldo general”, el pago se aplica del producto más antiguo al más reciente.">
            {(id, d) => (
              <Select id={id} value={target} onChange={(e) => setTarget(e.target.value)} aria-describedby={d}>
                <option value="">Saldo general del cliente (automático)</option>
                {customerProducts.map((p) => {
                  const info = derived.productInfo.get(p.id)
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} — saldo {formatMoney(info?.balance ?? 0)}
                    </option>
                  )
                })}
              </Select>
            )}
          </Field>
        )}

        <Field label="Notas">
          {(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Anticipo, folio de transferencia…" maxLength={LIMITS.notes} />}
        </Field>
      </form>
    </Sheet>
  )
}

function QuickAmount({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200"
    >
      {label}
    </button>
  )
}
