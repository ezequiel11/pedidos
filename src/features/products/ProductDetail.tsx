import { Link } from 'react-router'
import {
  CalendarDays,
  ExternalLink,
  Hash,
  HandCoins,
  Palette,
  Pencil,
  Ruler,
  ShoppingBag,
  StickyNote,
  Tag,
  Trash2,
  Truck,
  User,
} from 'lucide-react'
import type { ProductStatus } from '../../types'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import { ProductThumb } from '../../components/ProductThumb'
import { Button } from '../../components/ui/Button'
import { DeliveryStatusBadge, PaymentStatusBadge, ProductStatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { InfoRow, MoneyStat } from '../../components/ui/misc'
import { buttonClass } from '../../components/ui/styles'
import { PRODUCT_STATUSES, PRODUCT_STATUS_META } from '../../lib/constants'
import { formatDate, formatDateLong, formatMoney, formatPercent, formatRelativeDay } from '../../lib/format'
import { isSafeHttpUrl } from '../../lib/utils'
import { useProductStatusChange } from './helpers'

export function ProductDetail({ productId, onClose }: { productId: string; onClose: () => void }) {
  const { derived, actions } = useData()
  const sheets = useSheets()
  const confirm = useConfirm()
  const toast = useToast()
  const changeStatus = useProductStatusChange()

  const info = derived.productInfo.get(productId)
  if (!info) {
    return (
      <Sheet title="Producto" onClose={onClose}>
        <p className="text-sm text-zinc-500">Este producto ya no existe.</p>
      </Sheet>
    )
  }

  const product = info.product
  const customer = derived.customersById.get(product.customer_id)
  const order = product.order_id ? derived.ordersById.get(product.order_id) : undefined
  const delivery = product.delivery_id ? derived.deliveriesById.get(product.delivery_id) : undefined

  const remove = () =>
    void confirm({
      title: '¿Eliminar este producto?',
      description: (
        <>
          Se eliminará <strong>{product.name}</strong> y su foto. Los pagos del cliente se conservan y se aplicarán a sus
          otros productos.
        </>
      ),
      confirmLabel: 'Eliminar',
      tone: 'danger',
      onConfirm: async () => {
        await actions.deleteProduct(product.id)
        toast.success('Producto eliminado')
        onClose()
      },
    })

  return (
    <Sheet
      title={product.name}
      description={product.category ?? 'Producto'}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="danger-soft" icon={<Trash2 className="size-4" />} onClick={remove}>
            Eliminar
          </Button>
          <Button block icon={<Pencil className="size-4" />} onClick={() => sheets.open({ type: 'productForm', productId: product.id })}>
            Editar producto
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row">
          <ProductThumb product={product} size="xl" className="mx-auto max-w-56 sm:mx-0 sm:max-w-40" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <ProductStatusBadge status={product.status} />
              <PaymentStatusBadge status={info.paymentStatus} />
              <DeliveryStatusBadge status={info.deliveryStatus} />
            </div>
            <div>
              <label htmlFor="detail-status" className="mb-1.5 block text-xs font-medium text-zinc-500">
                Cambiar estado
              </label>
              <Select
                id="detail-status"
                value={product.status}
                onChange={(e) => void changeStatus(product, e.target.value as ProductStatus)}
              >
                {PRODUCT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PRODUCT_STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            </div>
            {product.shein_url && isSafeHttpUrl(product.shein_url) && (
              <a
                href={product.shein_url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('secondary', 'sm')}
              >
                <ExternalLink className="size-4" aria-hidden />
                Ver en SHEIN
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <MoneyStat label="Costo por pieza" value={formatMoney(product.unit_cost)} />
          <MoneyStat label="Precio por pieza" value={formatMoney(product.unit_price)} />
          <MoneyStat label="Cantidad" value={`${product.quantity} ${product.quantity === 1 ? 'pieza' : 'piezas'}`} />
          <MoneyStat label="Costo total" value={formatMoney(info.totalCost)} />
          <MoneyStat label="Venta total" value={formatMoney(info.totalPrice)} />
          <MoneyStat
            label={`Ganancia (${formatPercent(info.margin)})`}
            value={formatMoney(info.profit)}
            tone={info.profit >= 0 ? 'positive' : 'negative'}
          />
        </div>

        <div className="rounded-2xl border border-zinc-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-zinc-900">Pago del producto</p>
              <p className="text-xs text-zinc-500">
                Pagado {formatMoney(info.paid)} de {formatMoney(info.totalPrice)}
              </p>
            </div>
            <PaymentStatusBadge status={info.paymentStatus} />
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${info.totalPrice > 0 ? Math.min(100, (info.paid / info.totalPrice) * 100) : 100}%` }}
            />
          </div>
          {info.balance > 0 && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-sm text-zinc-600">
                Saldo: <strong className="text-rose-600 tabular-nums">{formatMoney(info.balance)}</strong>
              </p>
              <Button
                size="sm"
                variant="secondary"
                icon={<HandCoins className="size-4" />}
                onClick={() => sheets.open({ type: 'paymentForm', customerId: product.customer_id, productId: product.id })}
              >
                Registrar pago
              </Button>
            </div>
          )}
        </div>

        <div className="divide-y divide-zinc-100">
          <InfoRow icon={User} label="Cliente">
            {customer ? (
              <Link to={`/clientes/${customer.id}`} className="font-medium text-brand-700 hover:underline">
                {customer.name}
              </Link>
            ) : (
              'Sin cliente'
            )}
          </InfoRow>
          <InfoRow icon={ShoppingBag} label="Pedido">
            {order ? (
              <Link to={`/pedidos/${order.id}`} className="font-medium text-brand-700 hover:underline">
                {order.order_number}
                {order.shein_reference ? ` · ${order.shein_reference}` : ''}
              </Link>
            ) : (
              'Sin pedido todavía'
            )}
          </InfoRow>
          <InfoRow icon={Truck} label="Entrega">
            {delivery ? (
              <button
                type="button"
                className="font-medium text-brand-700 hover:underline"
                onClick={() => sheets.open({ type: 'deliveryDetail', deliveryId: delivery.id })}
              >
                {delivery.delivered_date
                  ? `Entregado el ${formatDateLong(delivery.delivered_date)}`
                  : `Programada: ${formatRelativeDay(delivery.scheduled_date)}`}
              </button>
            ) : product.status === 'delivered' ? (
              'Entregado'
            ) : (
              'Sin programar'
            )}
          </InfoRow>
          <InfoRow icon={CalendarDays} label="Fecha de pedido">
            {formatDate(product.order_date)}
          </InfoRow>
          {product.category && (
            <InfoRow icon={Tag} label="Categoría">
              {product.category}
            </InfoRow>
          )}
          {product.size && (
            <InfoRow icon={Ruler} label="Talla">
              {product.size}
            </InfoRow>
          )}
          {product.color && (
            <InfoRow icon={Palette} label="Color">
              {product.color}
            </InfoRow>
          )}
          <InfoRow icon={Hash} label="Cantidad">
            {product.quantity}
          </InfoRow>
          {product.notes && (
            <InfoRow icon={StickyNote} label="Notas">
              <span className="whitespace-pre-line">{product.notes}</span>
            </InfoRow>
          )}
        </div>
      </div>
    </Sheet>
  )
}
