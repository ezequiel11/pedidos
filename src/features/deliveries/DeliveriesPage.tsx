import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalendarPlus, Download, PackageCheck, Plus, SearchX, Truck } from 'lucide-react'
import type { Customer, Product } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { Fab, PageHeader } from '../../components/PageHeader'
import { ProductThumb } from '../../components/ProductThumb'
import { WhatsAppButton } from '../../components/WhatsAppButton'
import { Button } from '../../components/ui/Button'
import { Avatar, EmptyState, SearchInput, Segmented } from '../../components/ui/misc'
import { cardClass } from '../../components/ui/styles'
import { toCents } from '../../lib/calc'
import { DELIVERABLE_STATUSES } from '../../lib/constants'
import { formatMoney, pluralize } from '../../lib/format'
import { matchesQuery } from '../../lib/search'
import { cn } from '../../lib/utils'
import { customerWhatsApp, readyMessage } from '../../lib/whatsapp'
import { exportDeliveries } from '../exports'
import { DeliveryCard } from './DeliveryCard'

type View = 'pendientes' | 'programadas' | 'entregadas'

export function DeliveriesPage() {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')

  const readyGroups = useMemo(() => {
    const map = new Map<string, Product[]>()
    for (const p of snapshot.products) {
      if (DELIVERABLE_STATUSES.includes(p.status) && !derived.deliveryIdByProduct.has(p.id)) {
        const list = map.get(p.customer_id)
        if (list) list.push(p)
        else map.set(p.customer_id, [p])
      }
    }
    return [...map.entries()]
      .map(([customerId, products]) => ({ customer: derived.customersById.get(customerId), products }))
      .filter((g): g is { customer: Customer; products: Product[] } => Boolean(g.customer))
      .sort((a, b) => a.customer.name.localeCompare(b.customer.name, 'es'))
  }, [snapshot.products, derived])

  const scheduled = useMemo(
    () =>
      snapshot.deliveries
        .filter((d) => !d.delivered_date)
        .sort((a, b) => `${a.scheduled_date ?? '9999'}${a.scheduled_time ?? ''}`.localeCompare(`${b.scheduled_date ?? '9999'}${b.scheduled_time ?? ''}`)),
    [snapshot.deliveries],
  )
  const delivered = useMemo(
    () =>
      snapshot.deliveries
        .filter((d) => d.delivered_date)
        .sort((a, b) => (a.delivered_date! < b.delivered_date! ? 1 : -1)),
    [snapshot.deliveries],
  )

  const requested = params.get('vista') as View | null
  const view: View =
    requested && ['pendientes', 'programadas', 'entregadas'].includes(requested)
      ? requested
      : scheduled.length > 0 || readyGroups.length === 0
        ? 'programadas'
        : 'pendientes'

  const matchDelivery = (d: (typeof snapshot.deliveries)[number]) =>
    matchesQuery(query, [
      derived.customersById.get(d.customer_id)?.name,
      d.location,
      d.notes,
      ...(derived.productsByDelivery.get(d.id) ?? []).map((p) => p.name),
    ])

  const visibleReady = readyGroups.filter((g) => matchesQuery(query, [g.customer.name, ...g.products.map((p) => p.name)]))
  const visibleScheduled = scheduled.filter(matchDelivery)
  const visibleDelivered = delivered.filter(matchDelivery)

  const exportable = view === 'programadas' ? visibleScheduled : view === 'entregadas' ? visibleDelivered : []

  return (
    <>
      <PageHeader
        title="Entregas"
        description="Agrupa los productos de cada cliente y avísale por WhatsApp."
        actions={
          <Button className="max-md:hidden" icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'deliveryForm' })}>
            Programar entrega
          </Button>
        }
      />

      <div className="-mx-4 mb-5 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
        <Segmented<View>
          label="Estado de las entregas"
          value={view}
          onChange={(v) => setParams({ vista: v }, { replace: true })}
          options={[
            { value: 'pendientes', label: 'Por programar', count: readyGroups.length },
            { value: 'programadas', label: 'Programadas', count: scheduled.length },
            { value: 'entregadas', label: 'Entregadas', count: delivered.length },
          ]}
          className="min-w-full sm:min-w-0"
        />
      </div>

      <div className="mb-4 flex gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar por cliente, lugar o producto…" className="flex-1" />
        {view !== 'pendientes' && (
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => exportDeliveries(exportable, derived)}
            disabled={exportable.length === 0}
            aria-label="Exportar entregas a CSV"
          >
            <span className="hidden sm:inline">Exportar CSV</span>
          </Button>
        )}
      </div>

      {view === 'pendientes' &&
        (readyGroups.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            title="Nada por programar"
            description="Cuando marques productos como “Recibido” o “Listo para entrega”, aparecerán aquí agrupados por cliente."
          />
        ) : visibleReady.length === 0 ? (
          <EmptyState icon={SearchX} title="Sin resultados" />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibleReady.map(({ customer, products }) => (
              <ReadyGroupCard key={customer.id} customer={customer} products={products} />
            ))}
          </div>
        ))}

      {view === 'programadas' &&
        (scheduled.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No hay entregas programadas"
            description="Programa una entrega para agrupar los productos de un cliente y avisarle por WhatsApp."
            action={
              <Button icon={<CalendarPlus className="size-4" />} onClick={() => sheets.open({ type: 'deliveryForm' })}>
                Programar entrega
              </Button>
            }
          />
        ) : visibleScheduled.length === 0 ? (
          <EmptyState icon={SearchX} title="Sin resultados" />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibleScheduled.map((d) => (
              <DeliveryCard key={d.id} delivery={d} />
            ))}
          </div>
        ))}

      {view === 'entregadas' &&
        (delivered.length === 0 ? (
          <EmptyState icon={PackageCheck} title="Aún no hay entregas realizadas" />
        ) : visibleDelivered.length === 0 ? (
          <EmptyState icon={SearchX} title="Sin resultados" />
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibleDelivered.map((d) => (
              <DeliveryCard key={d.id} delivery={d} />
            ))}
          </div>
        ))}

      <Fab label="Entrega" icon={<Plus className="size-5" />} onClick={() => sheets.open({ type: 'deliveryForm' })} />
    </>
  )
}

function ReadyGroupCard({ customer, products }: { customer: Customer; products: Product[] }) {
  const { derived } = useData()
  const sheets = useSheets()
  let totalCents = 0
  let paidCents = 0
  for (const p of products) {
    const info = derived.productInfo.get(p.id)
    totalCents += toCents(info?.totalPrice ?? 0)
    paidCents += toCents(info?.paid ?? 0)
  }
  const balance = Math.max(0, totalCents - paidCents) / 100

  return (
    <div className={cn(cardClass, 'p-4')}>
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} />
        <div className="min-w-0 flex-1">
          <Link to={`/clientes/${customer.id}`} className="block truncate text-sm font-semibold text-zinc-900 hover:underline">
            {customer.name}
          </Link>
          <p className="text-xs text-zinc-500">
            {pluralize(products.length, 'producto')} listo{products.length === 1 ? '' : 's'} ·{' '}
            <span className={balance > 0 ? 'text-rose-600' : 'text-emerald-700'}>
              {balance > 0 ? `debe ${formatMoney(balance)}` : 'pagado'}
            </span>
          </p>
        </div>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-none">
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => sheets.open({ type: 'productDetail', productId: p.id })}
            className="shrink-0"
            title={p.name}
          >
            <ProductThumb product={p} size="md" />
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
        <WhatsAppButton
          size="sm"
          phone={customerWhatsApp(customer)}
          message={readyMessage(customer, products, {
            total: totalCents / 100,
            paid: paidCents / 100,
            balance,
          })}
          label="Avisar"
        />
        <Button
          size="sm"
          className="flex-1"
          icon={<CalendarPlus className="size-4" />}
          onClick={() => sheets.open({ type: 'deliveryForm', customerId: customer.id, productIds: products.map((p) => p.id) })}
        >
          Programar entrega
        </Button>
      </div>
    </div>
  )
}
