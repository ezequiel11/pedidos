import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { Download, PackageSearch, Plus, Shirt } from 'lucide-react'
import type { PaymentStatus, ProductDeliveryStatus, ProductStatus } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { Button } from '../../components/ui/Button'
import { FilterSelect } from '../../components/ui/FilterSelect'
import { Card, EmptyState, SearchInput } from '../../components/ui/misc'
import {
  DELIVERY_STATUSES,
  DELIVERY_STATUS_META,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_META,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_META,
} from '../../lib/constants'
import { formatMoney, pluralize } from '../../lib/format'
import { matchesQuery } from '../../lib/search'
import { exportProducts } from '../exports'
import { ProductRow } from './ProductRow'

export function ProductsView() {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const status = (params.get('estado') ?? '') as ProductStatus | ''
  const payment = (params.get('pago') ?? '') as PaymentStatus | ''
  const delivery = (params.get('entrega') ?? '') as ProductDeliveryStatus | ''
  const orderFilter = params.get('pedido') ?? ''

  const setParam = (key: string, value: string) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const filtered = useMemo(() => {
    return snapshot.products
      .filter((p) => {
        const info = derived.productInfo.get(p.id)
        if (status && p.status !== status) return false
        if (payment && info?.paymentStatus !== payment) return false
        if (delivery && info?.deliveryStatus !== delivery) return false
        if (orderFilter === 'none' && p.order_id) return false
        if (orderFilter && orderFilter !== 'none' && p.order_id !== orderFilter) return false
        const customer = derived.customersById.get(p.customer_id)
        const order = p.order_id ? derived.ordersById.get(p.order_id) : undefined
        return matchesQuery(query, [
          p.name,
          p.category,
          p.size,
          p.color,
          p.notes,
          customer?.name,
          customer?.phone,
          order?.order_number,
          order?.shein_reference,
        ])
      })
      .sort((a, b) => (a.order_date === b.order_date ? (a.created_at < b.created_at ? 1 : -1) : a.order_date < b.order_date ? 1 : -1))
  }, [snapshot.products, derived, status, payment, delivery, orderFilter, query])

  const totals = useMemo(() => {
    let sales = 0
    let profit = 0
    for (const p of filtered) {
      const info = derived.productInfo.get(p.id)
      sales += info?.totalPrice ?? 0
      profit += info?.profit ?? 0
    }
    return { sales, profit }
  }, [filtered, derived])

  const hasFilters = Boolean(query || status || payment || delivery || orderFilter)
  const orders = [...snapshot.orders].sort((a, b) => (a.purchase_date < b.purchase_date ? 1 : -1))

  if (snapshot.products.length === 0) {
    return (
      <EmptyState
        icon={Shirt}
        title="Aún no tienes productos"
        description="Registra cada prenda que compras para tus clientes y lleva el control de costos, ventas y ganancias."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'productForm' })}>
            Agregar producto
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput
          value={query}
          onChange={(v) => setParam('q', v)}
          placeholder="Buscar producto, cliente o pedido…"
          className="flex-1"
        />
        <div className="flex gap-2">
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => exportProducts(filtered, derived)}
            disabled={filtered.length === 0}
          >
            Exportar CSV
          </Button>
          <Button className="max-md:hidden" icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'productForm' })}>
            Nuevo producto
          </Button>
        </div>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
        <FilterSelect
          label="Estado del producto"
          allLabel="Todos los estados"
          value={status}
          onChange={(v) => setParam('estado', v)}
          options={PRODUCT_STATUSES.map((s) => ({ value: s, label: PRODUCT_STATUS_META[s].label }))}
        />
        <FilterSelect
          label="Estado de pago"
          allLabel="Todos los pagos"
          value={payment}
          onChange={(v) => setParam('pago', v)}
          options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_META[s].label }))}
        />
        <FilterSelect
          label="Estado de entrega"
          allLabel="Todas las entregas"
          value={delivery}
          onChange={(v) => setParam('entrega', v)}
          options={DELIVERY_STATUSES.map((s) => ({ value: s, label: DELIVERY_STATUS_META[s].label }))}
        />
        <FilterSelect
          label="Pedido"
          allLabel="Todos los pedidos"
          value={orderFilter}
          onChange={(v) => setParam('pedido', v)}
          options={[{ value: 'none', label: 'Sin pedido' }, ...orders.map((o) => ({ value: o.id, label: o.order_number }))]}
        />
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => setParams(new URLSearchParams({ vista: 'productos' }), { replace: true })}
          >
            Limpiar filtros
          </Button>
        )}
      </div>

      <p className="text-sm text-zinc-500">
        {pluralize(filtered.length, 'producto')} · Venta {formatMoney(totals.sales)} · Ganancia{' '}
        <span className="font-medium text-emerald-700">{formatMoney(totals.profit)}</span>
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="Sin resultados"
          description="No hay productos que coincidan con la búsqueda o los filtros."
          action={
            <Button variant="secondary" onClick={() => setParams(new URLSearchParams({ vista: 'productos' }), { replace: true })}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <Card className="divide-y divide-zinc-100 p-1.5">
          {filtered.map((p) => (
            <ProductRow key={p.id} product={p} />
          ))}
        </Card>
      )}
    </div>
  )
}
