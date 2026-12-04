import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Search, ShoppingBag } from 'lucide-react'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { ProductThumb } from '../../components/ProductThumb'
import { ProductStatusBadge } from '../../components/ui/Badge'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, SearchInput } from '../../components/ui/misc'
import { formatDate, formatMoney, formatPhone } from '../../lib/format'
import { matchesQuery } from '../../lib/search'

const LIMIT = 6

/** Búsqueda general por cliente, producto o pedido. */
export function GlobalSearch({ onClose }: { onClose: () => void }) {
  const { snapshot, derived } = useData()
  const sheets = useSheets()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  const results = useMemo(() => {
    if (!query.trim()) return null
    const customers = snapshot.customers.filter((c) => matchesQuery(query, [c.name, c.phone, c.whatsapp, c.address]))
    const orders = snapshot.orders.filter((o) => matchesQuery(query, [o.order_number, o.shein_reference, o.notes]))
    const products = snapshot.products.filter((p) =>
      matchesQuery(query, [
        p.name,
        p.category,
        p.color,
        p.size,
        derived.customersById.get(p.customer_id)?.name,
        p.order_id ? derived.ordersById.get(p.order_id)?.order_number : null,
      ]),
    )
    return { customers, orders, products }
  }, [query, snapshot, derived])

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  const total = results ? results.customers.length + results.orders.length + results.products.length : 0

  return (
    <Sheet title="Buscar" description="Clientes, productos y pedidos" onClose={onClose}>
      <div className="space-y-5">
        <SearchInput value={query} onChange={setQuery} placeholder="Escribe un nombre, producto o número de pedido…" autoFocus />

        {!results && (
          <div className="flex flex-col items-center py-10 text-center text-sm text-zinc-500">
            <Search className="mb-3 size-8 text-zinc-300" aria-hidden />
            Busca por nombre de cliente, teléfono, producto, color, número de pedido o referencia de SHEIN.
          </div>
        )}

        {results && total === 0 && (
          <p className="py-10 text-center text-sm text-zinc-500">No encontramos nada con “{query.trim()}”.</p>
        )}

        {results && results.customers.length > 0 && (
          <ResultGroup title="Clientes" count={results.customers.length}>
            {results.customers.slice(0, LIMIT).map((c) => {
              const info = derived.customerInfo.get(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => go(`/clientes/${c.id}`)}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-zinc-50"
                >
                  <Avatar name={c.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-900">{c.name}</span>
                    <span className="block truncate text-xs text-zinc-500">{formatPhone(c.whatsapp || c.phone) || 'Sin teléfono'}</span>
                  </span>
                  {info && info.balance > 0 && (
                    <span className="text-xs font-semibold text-rose-600 tabular-nums">Debe {formatMoney(info.balance)}</span>
                  )}
                </button>
              )
            })}
          </ResultGroup>
        )}

        {results && results.orders.length > 0 && (
          <ResultGroup title="Pedidos" count={results.orders.length}>
            {results.orders.slice(0, LIMIT).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => go(`/pedidos/${o.id}`)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-zinc-50"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-zinc-100 text-zinc-600">
                  <ShoppingBag className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-zinc-900">{o.order_number}</span>
                  <span className="block truncate text-xs text-zinc-500">
                    {formatDate(o.purchase_date)}
                    {o.shein_reference ? ` · ${o.shein_reference}` : ''}
                  </span>
                </span>
              </button>
            ))}
          </ResultGroup>
        )}

        {results && results.products.length > 0 && (
          <ResultGroup title="Productos" count={results.products.length}>
            {results.products.slice(0, LIMIT).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => sheets.open({ type: 'productDetail', productId: p.id })}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-zinc-50"
              >
                <ProductThumb product={p} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-zinc-900">{p.name}</span>
                  <span className="block truncate text-xs text-zinc-500">{derived.customersById.get(p.customer_id)?.name}</span>
                </span>
                <ProductStatusBadge status={p.status} className="max-sm:hidden" />
              </button>
            ))}
            {results.products.length > LIMIT && (
              <button
                type="button"
                onClick={() => go(`/pedidos?vista=productos&q=${encodeURIComponent(query.trim())}`)}
                className="w-full rounded-xl p-2 text-center text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                Ver los {results.products.length} productos
              </button>
            )}
          </ResultGroup>
        )}
      </div>
    </Sheet>
  )
}

function ResultGroup({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 px-2 text-xs font-semibold tracking-wide text-zinc-400 uppercase">
        {title} · {count}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </section>
  )
}
