import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Download, PackageSearch, Plus, ShoppingBag } from 'lucide-react'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { Fab, PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { EmptyState, SearchInput, Segmented } from '../../components/ui/misc'
import { matchesQuery } from '../../lib/search'
import { exportOrders } from '../exports'
import { ProductsView } from '../products/ProductsView'
import { OrderCard } from './OrderCard'

type View = 'pedidos' | 'productos'

export function OrdersPage() {
  const { snapshot } = useData()
  const sheets = useSheets()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('vista') === 'productos' ? 'productos' : 'pedidos'

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Tus compras en SHEIN y los productos de cada cliente."
        actions={
          <div className="hidden gap-2 md:flex">
            <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'productForm' })}>
              Producto
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'orderForm' })}>
              Nuevo pedido
            </Button>
          </div>
        }
      />
      <Segmented<View>
        label="Vista"
        value={view}
        onChange={(v) => setParams(v === 'productos' ? { vista: 'productos' } : {}, { replace: true })}
        options={[
          { value: 'pedidos', label: 'Pedidos', count: snapshot.orders.length },
          { value: 'productos', label: 'Productos', count: snapshot.products.length },
        ]}
        className="mb-5 w-full sm:w-auto"
      />
      {view === 'pedidos' ? <OrdersList /> : <ProductsView />}
      {view === 'pedidos' ? (
        <Fab label="Pedido" icon={<Plus className="size-5" />} onClick={() => sheets.open({ type: 'orderForm' })} />
      ) : (
        <Fab label="Producto" icon={<Plus className="size-5" />} onClick={() => sheets.open({ type: 'productForm' })} />
      )}
    </>
  )
}

function OrdersList() {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const [query, setQuery] = useState('')

  const orders = useMemo(
    () =>
      snapshot.orders
        .filter((o) => {
          if (!query) return true
          const products = derived.productsByOrder.get(o.id) ?? []
          return matchesQuery(query, [
            o.order_number,
            o.shein_reference,
            o.notes,
            ...products.map((p) => p.name),
            ...products.map((p) => derived.customersById.get(p.customer_id)?.name),
          ])
        })
        .sort((a, b) =>
          a.purchase_date === b.purchase_date ? (a.created_at < b.created_at ? 1 : -1) : a.purchase_date < b.purchase_date ? 1 : -1,
        ),
    [snapshot.orders, derived, query],
  )

  if (snapshot.orders.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Aún no tienes pedidos"
        description="Crea un pedido por cada compra que hagas en SHEIN y agrega los productos de tus clientes."
        action={
          <Button icon={<Plus className="size-4" />} onClick={() => sheets.open({ type: 'orderForm' })}>
            Crear mi primer pedido
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar por pedido, referencia, cliente o producto…" className="flex-1" />
        <Button
          variant="secondary"
          icon={<Download className="size-4" />}
          onClick={() => exportOrders(orders, derived)}
          disabled={orders.length === 0}
          aria-label="Exportar pedidos a CSV"
        >
          <span className="hidden sm:inline">Exportar CSV</span>
        </Button>
      </div>
      {orders.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Sin resultados" description="Ningún pedido coincide con tu búsqueda." />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      )}
    </div>
  )
}
