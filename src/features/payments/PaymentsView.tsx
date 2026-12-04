import { useMemo, useState } from 'react'
import { Download, HandCoins, Plus, SearchX } from 'lucide-react'
import type { PaymentMethod } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { Button } from '../../components/ui/Button'
import { FilterSelect } from '../../components/ui/FilterSelect'
import { Card, EmptyState, SearchInput } from '../../components/ui/misc'
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from '../../lib/constants'
import { toCents } from '../../lib/calc'
import { formatMoney, pluralize } from '../../lib/format'
import { matchesQuery } from '../../lib/search'
import { exportPayments } from '../exports'
import { PaymentRow } from './PaymentRow'

export function PaymentsView() {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState<PaymentMethod | ''>('')

  const payments = useMemo(
    () =>
      snapshot.payments
        .filter((p) => (method ? p.method === method : true))
        .filter((p) =>
          matchesQuery(query, [
            derived.customersById.get(p.customer_id)?.name,
            p.notes,
            p.product_id ? derived.productsById.get(p.product_id)?.name : null,
          ]),
        )
        .sort((a, b) =>
          a.payment_date === b.payment_date ? (a.created_at < b.created_at ? 1 : -1) : a.payment_date < b.payment_date ? 1 : -1,
        ),
    [snapshot.payments, derived, query, method],
  )
  const total = payments.reduce((sum, p) => sum + toCents(p.amount), 0) / 100

  if (snapshot.payments.length === 0) {
    return (
      <EmptyState
        icon={HandCoins}
        title="Aún no hay pagos registrados"
        description="Registra anticipos y pagos completos para saber cuánto te debe cada cliente."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'paymentForm' })}>
            Registrar pago
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar por cliente o nota…" className="flex-1" />
        <div className="flex gap-2">
          <FilterSelect
            label="Método de pago"
            allLabel="Todos los métodos"
            value={method}
            onChange={(v) => setMethod(v as PaymentMethod | '')}
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))}
          />
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => exportPayments(payments, derived)}
            disabled={payments.length === 0}
            aria-label="Exportar pagos a CSV"
          >
            <span className="hidden sm:inline">Exportar CSV</span>
          </Button>
        </div>
      </div>
      <p className="text-sm text-zinc-500">
        {pluralize(payments.length, 'pago')} · Total <span className="font-medium text-emerald-700">{formatMoney(total)}</span>
      </p>
      {payments.length === 0 ? (
        <EmptyState icon={SearchX} title="Sin resultados" description="No hay pagos que coincidan con tu búsqueda." />
      ) : (
        <Card className="divide-y divide-zinc-100 p-1.5">
          {payments.map((p) => (
            <PaymentRow key={p.id} payment={p} />
          ))}
        </Card>
      )}
    </div>
  )
}
