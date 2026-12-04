import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronRight, Download, HandCoins, Plus, SearchX, Users } from 'lucide-react'
import type { PaymentStatus } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { Fab, PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge, PaymentStatusBadge } from '../../components/ui/Badge'
import { FilterSelect } from '../../components/ui/FilterSelect'
import { Avatar, Card, EmptyState, SearchInput, Segmented } from '../../components/ui/misc'
import { PAYMENT_STATUSES, PAYMENT_STATUS_META } from '../../lib/constants'
import { formatMoney, formatPhone, pluralize } from '../../lib/format'
import { matchesQuery } from '../../lib/search'
import { exportCustomers } from '../exports'
import { PaymentsView } from '../payments/PaymentsView'

type View = 'clientes' | 'pagos'

export function CustomersPage() {
  const { snapshot } = useData()
  const sheets = useSheets()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('vista') === 'pagos' ? 'pagos' : 'clientes'

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Contactos, historial de compras y saldos."
        actions={
          <div className="hidden gap-2 md:flex">
            <Button variant="secondary" icon={<HandCoins className="size-4" />} onClick={() => sheets.open({ type: 'paymentForm' })}>
              Registrar pago
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'customerForm' })}>
              Nuevo cliente
            </Button>
          </div>
        }
      />
      <Segmented<View>
        label="Vista"
        value={view}
        onChange={(v) => setParams(v === 'pagos' ? { vista: 'pagos' } : {}, { replace: true })}
        options={[
          { value: 'clientes', label: 'Clientes', count: snapshot.customers.length },
          { value: 'pagos', label: 'Pagos', count: snapshot.payments.length },
        ]}
        className="mb-5 w-full sm:w-auto"
      />
      {view === 'clientes' ? <CustomersList /> : <PaymentsView />}
      {view === 'clientes' ? (
        <Fab label="Cliente" icon={<Plus className="size-5" />} onClick={() => sheets.open({ type: 'customerForm' })} />
      ) : (
        <Fab label="Pago" icon={<Plus className="size-5" />} onClick={() => sheets.open({ type: 'paymentForm' })} />
      )}
    </>
  )
}

function CustomersList() {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const [query, setQuery] = useState('')
  const [payment, setPayment] = useState<PaymentStatus | ''>('')

  const customers = useMemo(
    () =>
      snapshot.customers
        .filter((c) => {
          const info = derived.customerInfo.get(c.id)
          if (payment && info?.paymentStatus !== payment) return false
          return matchesQuery(query, [c.name, c.phone, c.whatsapp, c.address, c.meeting_point])
        })
        .sort((a, b) => {
          const ba = derived.customerInfo.get(a.id)?.balance ?? 0
          const bb = derived.customerInfo.get(b.id)?.balance ?? 0
          return bb - ba || a.name.localeCompare(b.name, 'es')
        }),
    [snapshot.customers, derived, query, payment],
  )

  if (snapshot.customers.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Aún no tienes clientes"
        description="Agrega a tus clientes para asignarles productos, registrar sus pagos y avisarles por WhatsApp."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'customerForm' })}>
            Agregar cliente
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar por nombre o teléfono…" className="flex-1" />
        <div className="flex gap-2">
          <FilterSelect
            label="Estado de pago"
            allLabel="Todos los saldos"
            value={payment}
            onChange={(v) => setPayment(v as PaymentStatus | '')}
            options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_META[s].label }))}
          />
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => exportCustomers(customers, derived)}
            disabled={customers.length === 0}
            aria-label="Exportar clientes a CSV"
          >
            <span className="hidden sm:inline">Exportar CSV</span>
          </Button>
        </div>
      </div>
      <p className="text-sm text-zinc-500">{pluralize(customers.length, 'cliente')}</p>
      {customers.length === 0 ? (
        <EmptyState icon={SearchX} title="Sin resultados" description="Ningún cliente coincide con tu búsqueda." />
      ) : (
        <Card className="divide-y divide-zinc-100 p-1.5">
          {customers.map((c) => {
            const info = derived.customerInfo.get(c.id)
            return (
              <Link
                key={c.id}
                to={`/clientes/${c.id}`}
                className="group flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-zinc-50"
              >
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-900">{c.name}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {[formatPhone(c.whatsapp || c.phone), pluralize(info?.productCount ?? 0, 'producto')].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {info && info.balance > 0 ? (
                    <span className="text-sm font-semibold text-rose-600 tabular-nums">{formatMoney(info.balance)}</span>
                  ) : info && info.credit > 0 ? (
                    <span className="text-sm font-semibold text-emerald-700 tabular-nums">+{formatMoney(info.credit)}</span>
                  ) : (
                    <span className="text-sm font-medium text-zinc-400 tabular-nums">{formatMoney(0)}</span>
                  )}
                  {info?.paymentStatus ? (
                    <PaymentStatusBadge status={info.paymentStatus} />
                  ) : (
                    <Badge className="bg-zinc-100 text-zinc-600 ring-zinc-200">Sin compras</Badge>
                  )}
                </div>
                <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
              </Link>
            )
          })}
        </Card>
      )}
    </div>
  )
}
