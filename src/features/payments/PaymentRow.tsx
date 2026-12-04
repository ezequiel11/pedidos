import { Banknote, CreditCard, Landmark, Store, Wallet, type LucideIcon } from 'lucide-react'
import type { Payment, PaymentMethod } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { PAYMENT_METHOD_LABEL } from '../../lib/constants'
import { formatDate, formatMoney } from '../../lib/format'

const METHOD_ICON: Record<PaymentMethod, LucideIcon> = {
  cash: Banknote,
  transfer: Landmark,
  deposit: Store,
  card: CreditCard,
  other: Wallet,
}

export function PaymentRow({ payment, showCustomer = true }: { payment: Payment; showCustomer?: boolean }) {
  const { derived } = useData()
  const sheets = useSheets()
  const Icon = METHOD_ICON[payment.method]
  const customer = derived.customersById.get(payment.customer_id)
  const product = payment.product_id ? derived.productsById.get(payment.product_id) : undefined
  const detail = [
    showCustomer ? customer?.name : null,
    PAYMENT_METHOD_LABEL[payment.method],
    product ? product.name : 'Saldo general',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <button
      type="button"
      onClick={() => sheets.open({ type: 'paymentForm', paymentId: payment.id })}
      className="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-zinc-50"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-zinc-900">{detail}</span>
        <span className="block truncate text-xs text-zinc-500">
          {formatDate(payment.payment_date)}
          {payment.notes ? ` · ${payment.notes}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-emerald-700 tabular-nums">+{formatMoney(payment.amount)}</span>
    </button>
  )
}
