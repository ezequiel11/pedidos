import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  HandCoins,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  StickyNote,
  Trash2,
  Truck,
} from 'lucide-react'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { useConfirm, useToast } from '../../components/feedback/context'
import { PageHeader } from '../../components/PageHeader'
import { WhatsAppButton } from '../../components/WhatsAppButton'
import { Button, IconButton } from '../../components/ui/Button'
import { Badge, PaymentStatusBadge } from '../../components/ui/Badge'
import { Avatar, Card, EmptyState, InfoRow, MoneyStat, Segmented } from '../../components/ui/misc'
import { buttonClass } from '../../components/ui/styles'
import { deliverableProducts } from '../../lib/calc'
import { formatMoney, formatPhone, pluralize, telLink } from '../../lib/format'
import { balanceMessage, customerWhatsApp } from '../../lib/whatsapp'
import { NotFoundPage } from '../NotFoundPage'
import { DeliveryCard } from '../deliveries/DeliveryCard'
import { PaymentRow } from '../payments/PaymentRow'
import { ProductRow } from '../products/ProductRow'

type Tab = 'compras' | 'pagos' | 'entregas'

export function CustomerDetailPage() {
  const { customerId = '' } = useParams()
  const { derived, actions } = useData()
  const sheets = useSheets()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('compras')

  const customer = derived.customersById.get(customerId)
  const info = derived.customerInfo.get(customerId)
  const products = useMemo(
    () =>
      [...(derived.productsByCustomer.get(customerId) ?? [])].sort((a, b) =>
        a.order_date === b.order_date ? (a.created_at < b.created_at ? 1 : -1) : a.order_date < b.order_date ? 1 : -1,
      ),
    [derived, customerId],
  )
  const payments = useMemo(
    () =>
      [...(derived.paymentsByCustomer.get(customerId) ?? [])].sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1)),
    [derived, customerId],
  )
  const deliveries = useMemo(
    () =>
      [...(derived.deliveriesByCustomer.get(customerId) ?? [])].sort((a, b) =>
        (a.delivered_date ?? a.scheduled_date ?? '') < (b.delivered_date ?? b.scheduled_date ?? '') ? 1 : -1,
      ),
    [derived, customerId],
  )

  if (!customer || !info) return <NotFoundPage title="Cliente no encontrado" />

  const deliverable = deliverableProducts(products, derived.deliveryIdByProduct).filter((p) => p.status === 'received' || p.status === 'ready')
  const phoneLink = telLink(customer.phone || customer.whatsapp)
  const mapsUrl = customer.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(customer.address)}`
    : null

  const remove = () =>
    void confirm({
      title: `¿Eliminar a ${customer.name}?`,
      description:
        info.productCount + info.paymentCount + deliveries.length > 0 ? (
          <>
            También se eliminarán sus <strong>{pluralize(info.productCount, 'producto')}</strong>,{' '}
            <strong>{pluralize(info.paymentCount, 'pago')}</strong> y{' '}
            <strong>{pluralize(deliveries.length, 'entrega')}</strong>. Esta acción no se puede deshacer.
          </>
        ) : (
          'Esta acción no se puede deshacer.'
        ),
      confirmLabel: 'Eliminar cliente',
      tone: 'danger',
      onConfirm: async () => {
        await actions.deleteCustomer(customer.id)
        toast.success('Cliente eliminado')
        navigate('/clientes')
      },
    })

  return (
    <>
      <PageHeader
        back={{ to: '/clientes', label: 'Clientes' }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={customer.name} size="lg" />
            <span className="min-w-0">
              <span className="block truncate">{customer.name}</span>
              <span className="mt-1 block">
                {info.paymentStatus ? (
                  <PaymentStatusBadge status={info.paymentStatus} />
                ) : (
                  <Badge className="bg-zinc-100 text-zinc-600 ring-zinc-200">Sin compras</Badge>
                )}
              </span>
            </span>
          </span>
        }
        actions={
          <>
            <IconButton label="Eliminar cliente" variant="secondary" onClick={remove}>
              <Trash2 className="size-4 text-rose-600" />
            </IconButton>
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => sheets.open({ type: 'customerForm', customerId: customer.id })}>
              Editar
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-2 gap-2">
              <MoneyStat label="Total comprado" value={formatMoney(info.totalPrice)} />
              <MoneyStat label="Pagado" value={formatMoney(info.totalPaid)} tone="positive" />
              {info.credit > 0 ? (
                <MoneyStat label="Saldo a favor" value={formatMoney(info.credit)} tone="positive" className="col-span-2" />
              ) : (
                <MoneyStat
                  label="Saldo pendiente"
                  value={formatMoney(info.balance)}
                  tone={info.balance > 0 ? 'negative' : 'muted'}
                  className="col-span-2"
                />
              )}
            </div>
            {/* En lg la columna izquierda es angosta: los botones van uno debajo del otro. */}
            <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1 xl:grid-cols-2">
              <Button
                variant="primary"
                block
                icon={<HandCoins className="size-4" />}
                onClick={() => sheets.open({ type: 'paymentForm', customerId: customer.id })}
              >
                Registrar pago
              </Button>
              <WhatsAppButton
                block
                phone={customerWhatsApp(customer)}
                message={balanceMessage(customer, { total: info.totalPrice, paid: info.totalPaid, balance: info.balance })}
                label="Estado de cuenta"
              />
            </div>
          </Card>

          <Card className="px-4 py-1">
            <div className="divide-y divide-zinc-100">
              <InfoRow icon={Phone} label="Teléfono">
                {customer.phone ? (
                  phoneLink ? (
                    <a href={phoneLink} className="font-medium text-brand-700 hover:underline">
                      {formatPhone(customer.phone)}
                    </a>
                  ) : (
                    formatPhone(customer.phone)
                  )
                ) : (
                  <span className="text-zinc-400">Sin teléfono</span>
                )}
              </InfoRow>
              <InfoRow icon={MessageCircle} label="WhatsApp">
                {customer.whatsapp ? formatPhone(customer.whatsapp) : <span className="text-zinc-400">Sin WhatsApp</span>}
              </InfoRow>
              <InfoRow icon={MapPin} label="Dirección de entrega">
                {customer.address ? (
                  <span className="flex items-start justify-between gap-2">
                    <span>{customer.address}</span>
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonClass('ghost', 'icon-sm')}
                        aria-label="Abrir en Google Maps"
                        title="Abrir en Google Maps"
                      >
                        <Navigation className="size-4" />
                      </a>
                    )}
                  </span>
                ) : (
                  <span className="text-zinc-400">Sin dirección</span>
                )}
              </InfoRow>
              <InfoRow icon={Truck} label="Punto de encuentro preferido">
                {customer.meeting_point ?? <span className="text-zinc-400">Sin punto de encuentro</span>}
              </InfoRow>
              {customer.notes && (
                <InfoRow icon={StickyNote} label="Notas">
                  <span className="whitespace-pre-line">{customer.notes}</span>
                </InfoRow>
              )}
            </div>
            {phoneLink && (
              <div className="pb-3">
                <a href={phoneLink} className={buttonClass('secondary', 'sm', undefined, true)}>
                  <Phone className="size-4" aria-hidden /> Llamar
                </a>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Con contadores grandes en pantallas muy angostas, las pestañas se desplazan en vez de ensanchar la página. */}
            <div className="w-full min-w-0 overflow-x-auto scrollbar-none sm:w-auto">
              <Segmented<Tab>
                label="Historial del cliente"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'compras', label: 'Compras', count: products.length },
                  { value: 'pagos', label: 'Pagos', count: payments.length },
                  { value: 'entregas', label: 'Entregas', count: deliveries.length },
                ]}
                className="min-w-full sm:min-w-0"
              />
            </div>
            <div className="flex gap-2">
              {deliverable.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Truck className="size-4" />}
                  onClick={() =>
                    sheets.open({ type: 'deliveryForm', customerId: customer.id, productIds: deliverable.map((p) => p.id) })
                  }
                >
                  Programar entrega
                </Button>
              )}
              <Button
                size="sm"
                icon={<Plus className="size-4" />}
                onClick={() => sheets.open({ type: 'productForm', defaults: { customer_id: customer.id } })}
              >
                Producto
              </Button>
            </div>
          </div>

          {tab === 'compras' &&
            (products.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="Sin compras todavía" description="Los productos que le asignes aparecerán aquí." />
            ) : (
              <Card className="divide-y divide-zinc-100 p-1.5">
                {products.map((p) => (
                  <ProductRow key={p.id} product={p} showCustomer={false} />
                ))}
              </Card>
            ))}

          {tab === 'pagos' &&
            (payments.length === 0 ? (
              <EmptyState
                icon={HandCoins}
                title="Sin pagos registrados"
                action={
                  <Button size="sm" onClick={() => sheets.open({ type: 'paymentForm', customerId: customer.id })}>
                    Registrar pago
                  </Button>
                }
              />
            ) : (
              <Card className="divide-y divide-zinc-100 p-1.5">
                {payments.map((p) => (
                  <PaymentRow key={p.id} payment={p} showCustomer={false} />
                ))}
              </Card>
            ))}

          {tab === 'entregas' &&
            (deliveries.length === 0 ? (
              <EmptyState icon={Truck} title="Sin entregas" description="Programa una entrega cuando sus productos estén listos." />
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {deliveries.map((d) => (
                  <DeliveryCard key={d.id} delivery={d} showCustomer={false} />
                ))}
              </div>
            ))}
        </div>
      </div>
    </>
  )
}
