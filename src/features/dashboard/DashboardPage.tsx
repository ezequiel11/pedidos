import { useMemo } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Boxes,
  CalendarPlus,
  ChevronRight,
  CircleDollarSign,
  HandCoins,
  PackageCheck,
  Plus,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../../auth/context'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { PaymentStatusBadge } from '../../components/ui/Badge'
import { Avatar, Card, EmptyState, SectionTitle } from '../../components/ui/misc'
import { PRODUCT_STATUSES, PRODUCT_STATUS_META } from '../../lib/constants'
import { capitalize, formatDate, formatDateLong, formatMoney, formatNumber, formatPercent, pluralize, todayISO } from '../../lib/format'
import { cn } from '../../lib/utils'
import { DeliveryCard } from '../deliveries/DeliveryCard'
import { OrderStageBadge, StatusBar } from '../orders/OrderCard'

interface StatProps {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone: string
  to?: string
}

function StatCard({ label, value, hint, icon: Icon, tone, to }: StatProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500 sm:text-sm">{label}</span>
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-xl sm:size-9', tone)}>
          <Icon className="size-4 sm:size-[18px]" aria-hidden />
        </span>
      </div>
      <div className="mt-2 truncate text-lg font-bold tracking-tight text-zinc-900 tabular-nums sm:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{hint}</div>}
    </>
  )
  const className = 'block rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs sm:p-4'
  return to ? (
    <Link to={to} className={cn(className, 'transition-shadow hover:shadow-md')}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}

export function DashboardPage() {
  const { snapshot, derived } = useData()
  const { mode } = useAuth()
  const sheets = useSheets()
  const s = derived.stats

  const recentOrders = useMemo(
    () =>
      [...snapshot.orders]
        .sort((a, b) =>
          a.purchase_date === b.purchase_date ? (a.created_at < b.created_at ? 1 : -1) : a.purchase_date < b.purchase_date ? 1 : -1,
        )
        .slice(0, 5),
    [snapshot.orders],
  )
  const upcoming = useMemo(
    () =>
      snapshot.deliveries
        .filter((d) => !d.delivered_date)
        .sort((a, b) => (a.scheduled_date ?? '9999').localeCompare(b.scheduled_date ?? '9999'))
        .slice(0, 3),
    [snapshot.deliveries],
  )
  const debtors = useMemo(
    () =>
      [...derived.customerInfo.values()]
        .filter((c) => c.balance > 0)
        .sort((a, b) => b.balance - a.balance)
        .slice(0, 5),
    [derived],
  )

  const isEmpty = snapshot.orders.length === 0 && snapshot.products.length === 0 && snapshot.customers.length === 0

  return (
    <>
      <PageHeader
        title="Resumen"
        description={capitalize(formatDateLong(todayISO()))}
        actions={
          <div className="hidden gap-2 sm:flex">
            <Button variant="secondary" icon={<HandCoins className="size-4" />} onClick={() => sheets.open({ type: 'paymentForm' })}>
              Registrar pago
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'orderForm' })}>
              Nuevo pedido
            </Button>
          </div>
        }
      />

      {/* Acciones rápidas en celular */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 scrollbar-none sm:hidden">
        <QuickAction icon={ShoppingBag} label="Nuevo pedido" onClick={() => sheets.open({ type: 'orderForm' })} />
        <QuickAction icon={Plus} label="Producto" onClick={() => sheets.open({ type: 'productForm' })} />
        <QuickAction icon={HandCoins} label="Pago" onClick={() => sheets.open({ type: 'paymentForm' })} />
        <QuickAction icon={CalendarPlus} label="Entrega" onClick={() => sheets.open({ type: 'deliveryForm' })} />
      </div>

      {isEmpty ? (
        <EmptyState
          icon={Sparkles}
          title="¡Bienvenida! Empecemos"
          description="Crea tu primer pedido de SHEIN y agrega los productos de tus clientes. Aquí verás cuánto inviertes, cobras y ganas."
          action={
            <>
              <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'orderForm' })}>
                Crear pedido
              </Button>
              <Button variant="secondary" onClick={() => sheets.open({ type: 'customerForm' })}>
                Agregar cliente
              </Button>
            </>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Pedidos"
              value={formatNumber(s.orderCount)}
              hint={pluralize(snapshot.customers.length, 'cliente')}
              icon={ShoppingBag}
              tone="bg-zinc-900 text-white"
              to="/pedidos"
            />
            <StatCard
              label="Productos"
              value={formatNumber(s.productCount)}
              hint={pluralize(s.units, 'pieza')}
              icon={Boxes}
              tone="bg-sky-50 text-sky-700"
              to="/pedidos?vista=productos"
            />
            <StatCard
              label="Dinero invertido"
              value={formatMoney(s.invested)}
              hint={s.shippingTotal > 0 ? `Incluye ${formatMoney(s.shippingTotal)} de envíos` : 'Productos comprados'}
              icon={Wallet}
              tone="bg-violet-50 text-violet-700"
            />
            <StatCard
              label="Dinero cobrado"
              value={formatMoney(s.collected)}
              hint={pluralize(s.paymentCount, 'pago')}
              icon={CircleDollarSign}
              tone="bg-emerald-50 text-emerald-700"
              to="/clientes?vista=pagos"
            />
            <StatCard
              label="Pagos pendientes"
              value={formatMoney(s.outstanding)}
              hint={`${pluralize(s.customersWithBalance, 'cliente')} con saldo`}
              icon={Receipt}
              tone="bg-rose-50 text-rose-600"
              to="/clientes"
            />
            <StatCard
              label="Ganancia estimada"
              value={formatMoney(s.estimatedProfit)}
              hint={`Margen ${formatPercent(s.margin)} · venta ${formatMoney(s.totalSales)}`}
              icon={TrendingUp}
              tone="bg-brand-50 text-brand-700"
            />
            <StatCard
              label="Entregas pendientes"
              value={formatNumber(s.pendingDeliveryCount)}
              hint={`${pluralize(s.scheduledDeliveryCount, 'programada')} · ${s.unscheduledReadyCount} sin programar`}
              icon={Truck}
              tone="bg-teal-50 text-teal-700"
              to="/entregas"
            />
            <StatCard
              label="Por comprar"
              value={formatNumber(s.toBuyCount)}
              hint={s.toBuyCount > 0 ? `${formatMoney(s.toBuyCost)} por invertir` : 'Todo comprado'}
              icon={ShoppingCart}
              tone="bg-amber-50 text-amber-700"
              to="/pedidos?vista=productos&estado=pending_purchase"
            />
          </div>

          {s.productCount > 0 && (
            <Card className="p-4 sm:p-5">
              <SectionTitle title="Estado de los productos" />
              <StatusBar counts={s.statusCounts} total={s.productCount} className="h-3" />
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PRODUCT_STATUSES.map((status) => (
                  <Link
                    key={status}
                    to={`/pedidos?vista=productos&estado=${status}`}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-zinc-50"
                  >
                    <span className={cn('size-2.5 shrink-0 rounded-full', PRODUCT_STATUS_META[status].dot)} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-base font-semibold text-zinc-900 tabular-nums">{s.statusCounts[status]}</span>
                      <span className="block truncate text-xs text-zinc-500">{PRODUCT_STATUS_META[status].label}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="min-w-0">
              <SectionTitle
                title="Pedidos recientes"
                action={
                  <Link to="/pedidos" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                    Ver todos <ArrowRight className="size-4" aria-hidden />
                  </Link>
                }
              />
              {recentOrders.length === 0 ? (
                <EmptyState
                  icon={ShoppingBag}
                  title="Sin pedidos"
                  action={
                    <Button size="sm" onClick={() => sheets.open({ type: 'orderForm' })}>
                      Crear pedido
                    </Button>
                  }
                />
              ) : (
                <Card className="divide-y divide-zinc-100 p-1.5">
                  {recentOrders.map((o) => {
                    const info = derived.orderInfo.get(o.id)
                    return (
                      <Link key={o.id} to={`/pedidos/${o.id}`} className="flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-zinc-50">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-600">
                          <ShoppingBag className="size-5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-900">{o.order_number}</span>
                            <OrderStageBadge info={info} />
                          </div>
                          <p className="truncate text-xs text-zinc-500">
                            {formatDate(o.purchase_date)} · {pluralize(info?.productCount ?? 0, 'producto')} ·{' '}
                            {pluralize(info?.customerCount ?? 0, 'cliente')}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-sm font-semibold text-zinc-900 tabular-nums">{formatMoney(info?.totalPrice ?? 0)}</div>
                          <div className="text-xs text-emerald-600 tabular-nums">+{formatMoney(info?.profit ?? 0)}</div>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
                      </Link>
                    )
                  })}
                </Card>
              )}
            </section>

            <div className="min-w-0 space-y-6">
              <section>
                <SectionTitle
                  title="Próximas entregas"
                  action={
                    <Link to="/entregas" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                      Ver todas <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  }
                />
                {upcoming.length === 0 ? (
                  <Card className="flex items-center gap-3 p-4 text-sm text-zinc-500">
                    <PackageCheck className="size-5 text-zinc-400" aria-hidden />
                    {s.unscheduledReadyCount > 0 ? (
                      <span>
                        Tienes {pluralize(s.unscheduledReadyCount, 'producto')} listo{s.unscheduledReadyCount === 1 ? '' : 's'} sin programar.{' '}
                        <Link to="/entregas?vista=pendientes" className="font-medium text-brand-700 hover:underline">
                          Programar
                        </Link>
                      </span>
                    ) : (
                      'No hay entregas programadas.'
                    )}
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {upcoming.map((d) => (
                      <DeliveryCard key={d.id} delivery={d} />
                    ))}
                  </div>
                )}
              </section>

              <section>
                <SectionTitle title="Saldos por cobrar" />
                {debtors.length === 0 ? (
                  <Card className="flex items-center gap-3 p-4 text-sm text-zinc-500">
                    <CircleDollarSign className="size-5 text-emerald-500" aria-hidden />
                    ¡Todos tus clientes están al corriente!
                  </Card>
                ) : (
                  <Card className="divide-y divide-zinc-100 p-1.5">
                    {debtors.map((c) => (
                      <div key={c.customer.id} className="flex items-center gap-3 rounded-2xl p-2.5">
                        <Avatar name={c.customer.name} size="sm" />
                        <Link to={`/clientes/${c.customer.id}`} className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-900 hover:underline">{c.customer.name}</span>
                          {c.paymentStatus && <PaymentStatusBadge status={c.paymentStatus} className="mt-0.5" />}
                        </Link>
                        <span className="text-sm font-semibold text-rose-600 tabular-nums">{formatMoney(c.balance)}</span>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Registrar pago de ${c.customer.name}`}
                          title="Registrar pago"
                          onClick={() => sheets.open({ type: 'paymentForm', customerId: c.customer.id })}
                        >
                          <HandCoins className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </Card>
                )}
              </section>
            </div>
          </div>

          {mode === 'demo' && (
            <p className="text-center text-xs text-zinc-400">
              Estás viendo datos de ejemplo. Configura Supabase para guardar tu información real (ver README).
            </p>
          )}
        </div>
      )}
    </>
  )
}

function QuickAction({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex shrink-0 items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 shadow-xs active:bg-zinc-50"
    >
      <Icon className="size-4 text-brand-600" aria-hidden />
      {label}
    </button>
  )
}
