import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CalendarDays, ListChecks, Pencil, Plane, Plus, Shirt, StickyNote, Trash2, Truck } from 'lucide-react'
import type { ProductStatus } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import { Fab, PageHeader } from '../../components/PageHeader'
import { Button, IconButton } from '../../components/ui/Button'
import { PaymentStatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Field'
import { Avatar, Card, EmptyState, MoneyStat, SectionTitle } from '../../components/ui/misc'
import { PRODUCT_STATUSES, PRODUCT_STATUS_META } from '../../lib/constants'
import { paymentStatusFor, toCents } from '../../lib/calc'
import { formatDate, formatMoney, pluralize } from '../../lib/format'
import { groupBy } from '../../lib/utils'
import { NotFoundPage } from '../NotFoundPage'
import { ProductRow } from '../products/ProductRow'
import { OrderStageBadge, StatusBar } from './OrderCard'

export function OrderDetailPage() {
  const { orderId = '' } = useParams()
  const { snapshot, derived, actions } = useData()
  const sheets = useSheets()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const [bulkStatus, setBulkStatus] = useState<ProductStatus | ''>('')

  const order = derived.ordersById.get(orderId)
  const info = derived.orderInfo.get(orderId)
  const products = useMemo(() => derived.productsByOrder.get(orderId) ?? [], [derived, orderId])
  const groups = useMemo(() => {
    const byCustomer = groupBy(products, (p) => p.customer_id)
    return [...byCustomer.entries()]
      .map(([customerId, list]) => ({ customer: derived.customersById.get(customerId), list }))
      .sort((a, b) => (a.customer?.name ?? '').localeCompare(b.customer?.name ?? '', 'es'))
  }, [products, derived])
  const unassignedCount = snapshot.products.filter((p) => !p.order_id).length

  if (!order || !info) return <NotFoundPage title="Pedido no encontrado" />

  const applyBulk = () => {
    if (!bulkStatus) return
    const label = PRODUCT_STATUS_META[bulkStatus].label
    void confirm({
      title: `¿Marcar todos como “${label}”?`,
      description: `Se actualizarán los ${products.length} productos de este pedido.`,
      confirmLabel: 'Actualizar',
      onConfirm: async () => {
        await actions.setProductsStatus(
          products.map((p) => p.id),
          bulkStatus,
        )
        toast.success(`Productos actualizados: ${label}`)
        setBulkStatus('')
      },
    })
  }

  const remove = () =>
    void confirm({
      title: `¿Eliminar el pedido ${order.order_number}?`,
      description:
        products.length > 0
          ? `También se eliminarán sus ${pluralize(products.length, 'producto')}. Los pagos de los clientes se conservan.`
          : 'Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar pedido',
      tone: 'danger',
      onConfirm: async () => {
        await actions.deleteOrder(order.id)
        toast.success('Pedido eliminado')
        navigate('/pedidos')
      },
    })

  const addProduct = () => sheets.open({ type: 'productForm', defaults: { order_id: order.id, status: 'ordered' } })

  return (
    <>
      <PageHeader
        back={{ to: '/pedidos', label: 'Pedidos' }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            Pedido {order.order_number} <OrderStageBadge info={info} />
          </span>
        }
        description={order.shein_reference ? <span className="font-mono">{order.shein_reference}</span> : 'Sin referencia de SHEIN'}
        actions={
          <>
            <IconButton label="Eliminar pedido" variant="secondary" onClick={remove}>
              <Trash2 className="size-4 text-rose-600" />
            </IconButton>
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => sheets.open({ type: 'orderForm', orderId: order.id })}>
              Editar
            </Button>
            <Button className="max-md:hidden" icon={<Plus className="size-4" />} onClick={addProduct}>
              Agregar producto
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MoneyStat label="Inversión" value={formatMoney(info.investment)} />
              <MoneyStat label="Venta total" value={formatMoney(info.totalPrice)} />
              <MoneyStat label="Ganancia estimada" value={formatMoney(info.profit)} tone={info.profit >= 0 ? 'positive' : 'negative'} />
              <MoneyStat label="Cobrado" value={formatMoney(info.collected)} />
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-xs text-zinc-500">
                <span>Avance del pedido</span>
                <span>
                  {info.deliveredCount} de {info.productCount} entregados
                </span>
              </div>
              <StatusBar counts={info.statusCounts} total={info.productCount} />
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {PRODUCT_STATUSES.filter((s) => info.statusCounts[s] > 0).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                    <span className={`size-2 rounded-full ${PRODUCT_STATUS_META[s].dot}`} aria-hidden />
                    {PRODUCT_STATUS_META[s].label}: {info.statusCounts[s]}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          <div>
            <SectionTitle
              title={`Productos (${products.length})`}
              action={
                unassignedCount > 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ListChecks className="size-4" />}
                    onClick={() => sheets.open({ type: 'assignProducts', orderId: order.id })}
                  >
                    Agregar sin pedido ({unassignedCount})
                  </Button>
                ) : null
              }
            />
            {products.length === 0 ? (
              <EmptyState
                icon={Shirt}
                title="Este pedido aún no tiene productos"
                description="Agrega lo que compraste y asigna cada prenda a su cliente."
                action={
                  <Button icon={<Plus className="size-4" />} onClick={addProduct}>
                    Agregar producto
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {groups.map(({ customer, list }) => {
                  const total = list.reduce((s, p) => s + toCents(derived.productInfo.get(p.id)?.totalPrice ?? 0), 0)
                  const paid = list.reduce((s, p) => s + toCents(derived.productInfo.get(p.id)?.paid ?? 0), 0)
                  return (
                    <Card key={customer?.id ?? 'sin-cliente'} className="overflow-hidden">
                      <div className="flex items-center gap-3 border-b border-zinc-100 bg-zinc-50/60 px-4 py-3">
                        <Avatar name={customer?.name ?? '?'} size="sm" />
                        <div className="min-w-0 flex-1">
                          {customer ? (
                            <Link to={`/clientes/${customer.id}`} className="block truncate text-sm font-semibold text-zinc-900 hover:underline">
                              {customer.name}
                            </Link>
                          ) : (
                            <span className="text-sm font-semibold">Sin cliente</span>
                          )}
                          <p className="text-xs text-zinc-500 tabular-nums">
                            {pluralize(list.length, 'producto')} · {formatMoney(total / 100)}
                          </p>
                        </div>
                        <PaymentStatusBadge status={paymentStatusFor(total, paid)} />
                      </div>
                      <div className="divide-y divide-zinc-100 p-1.5">
                        {list.map((p) => (
                          <ProductRow key={p.id} product={p} showCustomer={false} showOrder={false} />
                        ))}
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <Card className="divide-y divide-zinc-100 px-4">
            <DetailLine icon={CalendarDays} label="Fecha de compra" value={formatDate(order.purchase_date)} />
            <DetailLine icon={Plane} label="Llegada estimada" value={formatDate(order.estimated_arrival_date, 'Sin fecha')} />
            <DetailLine icon={Truck} label="Costo de envío" value={order.shipping_cost > 0 ? formatMoney(order.shipping_cost) : 'Gratis'} />
            <DetailLine icon={Shirt} label="Costo de productos" value={formatMoney(info.productsCost)} />
            {order.notes && (
              <div className="py-3">
                <p className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
                  <StickyNote className="size-3.5" aria-hidden /> Notas
                </p>
                <p className="text-sm whitespace-pre-line text-zinc-800">{order.notes}</p>
              </div>
            )}
          </Card>

          {products.length > 0 && (
            <Card className="p-4">
              <p className="text-sm font-semibold text-zinc-900">Actualizar todos los productos</p>
              <p className="mt-0.5 text-xs text-zinc-500">Útil cuando el paquete se envía o llega completo.</p>
              <div className="mt-3 flex gap-2">
                <Select
                  aria-label="Nuevo estado para todos los productos"
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as ProductStatus | '')}
                >
                  <option value="">Elige un estado…</option>
                  {PRODUCT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {PRODUCT_STATUS_META[s].label}
                    </option>
                  ))}
                </Select>
                <Button onClick={applyBulk} disabled={!bulkStatus}>
                  Aplicar
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      <Fab label="Producto" icon={<Plus className="size-5" />} onClick={addProduct} />
    </>
  )
}

function DetailLine({ icon: Icon, label, value }: { icon: typeof CalendarDays; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <span className="flex items-center gap-2 text-sm text-zinc-500">
        <Icon className="size-4 text-zinc-400" aria-hidden />
        {label}
      </span>
      <span className="text-sm font-medium text-zinc-900 tabular-nums">{value}</span>
    </div>
  )
}
