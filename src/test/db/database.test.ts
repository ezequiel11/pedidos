// @vitest-environment node
//
// Pruebas de la migración real de Supabase (supabase/migrations/*.sql) en un
// Postgres embebido (PGlite) con una réplica mínima de Supabase: roles anon /
// authenticated, auth.uid(), storage y realtime. Verifican RLS, llaves
// foráneas, validaciones, reparto atómico de pagos y entregas atómicas.

import { PGlite, type Transaction } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import shimSql from './supabase-shim.sql?raw'
import verifyInstallationSql from '../../../supabase/checks/verify_installation.sql?raw'
import readme from '../../../README.md?raw'
import { allocatePayments } from '../../lib/calc'
import { LIMITS } from '../../lib/limits'
import type { Payment, Product } from '../../types'
import { makeCustomer, makeDelivery, makeItem, makeOrder, makePayment, makeProduct } from '../fixtures'

/** Migraciones en el mismo orden en que se ejecutan en Supabase (por nombre de archivo). */
const migrationFiles = Object.entries(
  import.meta.glob<string>('../../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }),
).sort(([a], [b]) => a.localeCompare(b))
const migrations = migrationFiles.map(([, sql]) => sql)

/** La consulta de "Verificar Row Level Security" del README, tal como se pega en SQL Editor. */
function readmeRlsSnippet(): string {
  const block = readme
    .split('```sql\n')
    .slice(1)
    .map((part) => part.split('```')[0])
    .find((sql) => sql.includes('clientes_visibles'))
  if (!block) throw new Error('No encontré la consulta de RLS en el README')
  return block.replace(/^ +/gm, '')
}

const ALICE = '0a000000-0000-4000-8000-000000000001'
const BOB = '0b000000-0000-4000-8000-000000000002'

type Row = Record<string, unknown>
let db: PGlite

/** Ejecuta `fn` como un usuario autenticado (o anónimo si uid es null), igual que PostgREST. */
async function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    await tx.exec(uid ? 'set local role authenticated' : 'set local role anon')
    return fn(tx)
  })
}

async function one<T = Row>(uid: string | null, sql: string, params: unknown[] = []): Promise<T> {
  return as(uid, async (tx) => (await tx.query<T>(sql, params)).rows[0])
}

async function all<T = Row>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return as(uid, async (tx) => (await tx.query<T>(sql, params)).rows)
}

async function expectError(promise: Promise<unknown>, match: RegExp | string) {
  await expect(promise).rejects.toThrow(match)
}

async function newCustomer(uid: string, name = 'Ana') {
  return (await one<{ id: string }>(uid, `insert into customers (name) values ($1) returning id`, [name])).id
}

async function newProduct(uid: string, customerId: string, patch: Record<string, unknown> = {}) {
  const values = { name: 'Vestido', quantity: 1, unit_price: 100, unit_cost: 60, order_date: '2026-01-10', status: 'ordered', ...patch }
  const cols = ['customer_id', ...Object.keys(values)]
  const params = [customerId, ...Object.values(values)]
  const sql = `insert into products (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`
  return (await one<{ id: string }>(uid, sql, params)).id
}

async function newPayment(uid: string, customerId: string, amount: number, patch: Record<string, unknown> = {}) {
  const values = { amount, payment_date: '2026-01-15', ...patch }
  const cols = ['customer_id', ...Object.keys(values)]
  const params = [customerId, ...Object.values(values)]
  const sql = `insert into payments (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`
  return (await one<{ id: string }>(uid, sql, params)).id
}

/** Lo pagado por producto según la tabla payment_allocations (centavos). */
async function allocatedByProduct(uid: string): Promise<Map<string, number>> {
  const rows = await all<{ product_id: string; cents: number }>(
    uid,
    `select product_id, (sum(amount) * 100)::int as cents from payment_allocations group by product_id`,
  )
  return new Map(rows.map((r) => [r.product_id, r.cents]))
}

/** Lo pagado por producto según la lógica de la app (src/lib/calc.ts). */
async function appAllocation(uid: string, customerId: string) {
  const products = await all<Product>(
    uid,
    `select id, customer_id, quantity, unit_price::float8 as unit_price, order_date::text as order_date, created_at::text as created_at
       from products where customer_id = $1`,
    [customerId],
  )
  const payments = await all<Payment>(
    uid,
    `select id, customer_id, product_id, amount::float8 as amount, payment_date::text as payment_date, created_at::text as created_at
       from payments where customer_id = $1`,
    [customerId],
  )
  return allocatePayments(products, payments)
}

async function expectSameAllocation(uid: string, customerId: string) {
  const app = await appAllocation(uid, customerId)
  const dbPaid = await allocatedByProduct(uid)
  for (const [productId, cents] of app.paidByProduct) expect(dbPaid.get(productId) ?? 0).toBe(cents)
  const totals = await one<{ paid: number; allocated: number }>(
    uid,
    `select (select coalesce(sum(amount), 0) * 100 from payments where customer_id = $1)::int as paid,
            (select coalesce(sum(a.amount), 0) * 100 from payment_allocations a join payments p on p.id = a.payment_id where p.customer_id = $1)::int as allocated`,
    [customerId],
  )
  // Lo no asignado es el saldo a favor del cliente.
  expect(totals.paid - totals.allocated).toBe(app.creditCents)
  return app
}

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(shimSql)
  for (const sql of migrations) await db.exec(sql)
  await db.query(`insert into auth.users (id, email) values ($1, 'alice@example.com'), ($2, 'bob@example.com')`, [ALICE, BOB])
}, 60_000)

describe('migración', () => {
  it('crea todas las tablas de negocio con RLS activado', async () => {
    const rows = (
      await db.query<{ relname: string; relrowsecurity: boolean }>(
        `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
      )
    ).rows
    expect(rows.map((r) => r.relname)).toEqual([
      'customers',
      'deliveries',
      'delivery_items',
      'orders',
      'payment_allocations',
      'payments',
      'products',
    ])
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  })

  it('crea el bucket privado de fotos y publica los cambios en tiempo real', async () => {
    const bucket = (await db.query<Row>(`select public, file_size_limit from storage.buckets where id = 'product-images'`)).rows[0]
    expect(bucket).toEqual({ public: false, file_size_limit: 5242880 })
    const tables = (await db.query<{ tablename: string }>(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`))
      .rows
    expect(tables.map((t) => t.tablename)).toEqual(['customers', 'deliveries', 'delivery_items', 'orders', 'payments', 'products'])
  })

  it('se divide en 3 archivos ordenados para el SQL Editor', () => {
    expect(migrationFiles.map(([path]) => path.split('/').pop())).toEqual([
      '20261204000000_pedidos_schema.sql',
      '20261204000100_product_images_storage.sql',
      '20261204000200_realtime.sql',
    ])
  })

  it('las columnas coinciden con el modelo de datos de la app (src/types.ts)', async () => {
    const customer = makeCustomer()
    const product = makeProduct(customer)
    const delivery = makeDelivery(customer)
    const model: Record<string, object> = {
      customers: customer,
      orders: makeOrder(),
      products: product,
      payments: makePayment(customer, 10),
      deliveries: delivery,
      delivery_items: makeItem(delivery, product),
    }
    for (const [table, row] of Object.entries(model)) {
      const columns = (
        await db.query<{ column_name: string }>(
          `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`,
          [table],
        )
      ).rows
        .map((r) => r.column_name)
        .filter((c) => c !== 'owner_id')
      expect(columns.sort(), table).toEqual(Object.keys(row).sort())
    }
  })

  it('el script de verificación de la instalación sale todo en verde', async () => {
    const results = await db.query<{ revision: string; ok: boolean; como_corregir: string }>(verifyInstallationSql)
    const rows = results.rows
    expect(rows.length).toBeGreaterThanOrEqual(30)
    expect(rows.filter((r) => !r.ok)).toEqual([])
  })

  it('el script de verificación no falla en un proyecto sin migrar y dice qué ejecutar', async () => {
    const empty = await PGlite.create()
    try {
      await empty.exec(shimSql)
      const rows = (await empty.query<{ revision: string; ok: boolean; como_corregir: string }>(verifyInstallationSql)).rows
      expect(rows.length).toBeGreaterThanOrEqual(30)
      expect(rows.every((r) => !r.ok)).toBe(true)
      expect(rows[0].como_corregir).toMatch(/migración 1/)
    } finally {
      await empty.close()
    }
  }, 60_000)

  it('las migraciones de fotos y tiempo real se pueden volver a ejecutar', async () => {
    for (const [, sql] of migrationFiles.slice(1)) await db.exec(sql)
    const policies = await db.query<{ n: number }>(
      `select count(*)::int as n from pg_policies where schemaname = 'storage' and policyname like 'product-images:%'`,
    )
    expect(policies.rows[0].n).toBe(4)
    const published = await db.query<{ n: number }>(`select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime'`)
    expect(published.rows[0].n).toBe(6)
  })
})

describe('Row Level Security: cada usuario solo ve sus datos', () => {
  let customer: string
  let order: string
  let product: string

  beforeAll(async () => {
    customer = await newCustomer(ALICE, 'Clienta de Alice')
    order = (await one<{ id: string }>(ALICE, `insert into orders (order_number) values ('P-0001') returning id`)).id
    product = await newProduct(ALICE, customer, { order_id: order, status: 'received' })
    await newPayment(ALICE, customer, 50)
    await one(ALICE, `select id from save_delivery(null, $1, 'Plaza', '2026-02-01', '18:30', null, null, array[$2]::uuid[])`, [customer, product])
  })

  it('otro usuario no puede leer nada', async () => {
    for (const table of ['customers', 'orders', 'products', 'payments', 'payment_allocations', 'deliveries', 'delivery_items']) {
      const mine = await one<{ n: number }>(ALICE, `select count(*)::int as n from ${table}`)
      const theirs = await one<{ n: number }>(BOB, `select count(*)::int as n from ${table}`)
      expect(mine.n, table).toBeGreaterThan(0)
      expect(theirs.n, table).toBe(0)
    }
  })

  it('otro usuario no puede modificar ni borrar', async () => {
    const updated = await as(BOB, async (tx) => (await tx.query(`update customers set name = 'Hackeado' where id = $1`, [customer])).affectedRows)
    const deleted = await as(BOB, async (tx) => (await tx.query(`delete from orders where id = $1`, [order])).affectedRows)
    expect(updated).toBe(0)
    expect(deleted).toBe(0)
    expect((await one<{ name: string }>(ALICE, `select name from customers where id = $1`, [customer])).name).toBe('Clienta de Alice')
  })

  it('no permite crear registros a nombre de otro usuario', async () => {
    await expectError(one(BOB, `insert into customers (owner_id, name) values ($1, 'X')`, [ALICE]), /row-level security/)
    await expectError(one(ALICE, `update customers set owner_id = $1 where id = $2`, [BOB, customer]), /row-level security/)
  })

  it('no permite enlazar datos con registros de otro usuario', async () => {
    await expectError(newProduct(BOB, customer), /foreign key/)
    await expectError(newPayment(BOB, customer, 10), /foreign key/)
    await expectError(one(BOB, `insert into deliveries (customer_id) values ($1)`, [customer]), /foreign key/)
    const bobCustomer = await newCustomer(BOB, 'Clienta de Bob')
    await expectError(newProduct(BOB, bobCustomer, { order_id: order }), /foreign key/)
    await expectError(
      one(BOB, `select * from save_delivery(null, $1, null, '2026-02-01', null, null, null, array[$2]::uuid[])`, [bobCustomer, product]),
      /no existen o no pertenecen/,
    )
  })

  it('la consulta manual de RLS del README funciona tal cual en SQL Editor', async () => {
    // Igual que el SQL Editor: todo el texto en una sola ejecución; se muestra el último resultado.
    const snippet = readmeRlsSnippet()
    const visible = async (sql: string) => Number((await db.exec(sql)).at(-1)?.rows[0]?.clientes_visibles)
    expect(await visible(snippet)).toBe(0)
    expect(await visible(snippet.replace('00000000-0000-0000-0000-000000000000', ALICE))).toBeGreaterThan(0)
    // El cambio de rol dura solo esa ejecución.
    expect((await db.query<{ current_user: string }>('select current_user')).rows[0].current_user).not.toBe('authenticated')
  })

  it('los usuarios anónimos no tienen acceso', async () => {
    await expectError(one(null, `select count(*) from customers`), /permission denied/)
    await expectError(one(null, `insert into customers (name) values ('X')`), /permission denied/)
    await expectError(one(null, `select * from set_delivery_delivered($1, '2026-02-01')`, [customer]), /permission denied/)
  })

  it('el reparto de pagos es de solo lectura para los usuarios', async () => {
    await expectError(one(ALICE, `delete from payment_allocations`), /permission denied/)
    await expectError(
      one(ALICE, `insert into payment_allocations (owner_id, payment_id, product_id, amount) select owner_id, id, $1, 1 from payments limit 1`, [product]),
      /permission denied/,
    )
  })
})

describe('validaciones', () => {
  it('aplica los mismos límites que los formularios', async () => {
    const c = await newCustomer(ALICE)
    await expect(newCustomer(ALICE, 'x'.repeat(LIMITS.name))).resolves.toBeTruthy()
    await expectError(newCustomer(ALICE, 'x'.repeat(LIMITS.name + 1)), /check constraint/)
    await expectError(newCustomer(ALICE, '   '), /check constraint/)
    await expectError(newProduct(ALICE, c, { quantity: 0 }), /check constraint/)
    await expectError(newProduct(ALICE, c, { quantity: LIMITS.quantity + 1 }), /check constraint/)
    await expectError(newProduct(ALICE, c, { unit_price: -1 }), /check constraint/)
    await expectError(newProduct(ALICE, c, { unit_price: LIMITS.amount + 1 }), /check constraint/)
    await expectError(newProduct(ALICE, c, { status: 'perdido' }), /check constraint/)
    await expectError(newProduct(ALICE, c, { shein_url: 'javascript:alert(1)' }), /check constraint/)
    await expectError(newProduct(ALICE, c, { image_path: `${BOB}/foto.jpg` }), /check constraint/)
    await expect(newProduct(ALICE, c, { image_path: `${ALICE}/foto.jpg` })).resolves.toBeTruthy()
    await expectError(newPayment(ALICE, c, 0), /check constraint/)
    await expectError(newPayment(ALICE, c, 10, { method: 'bitcoin' }), /check constraint/)
    await expectError(
      one(ALICE, `insert into orders (order_number, purchase_date, estimated_arrival_date) values ('P-0900', '2026-02-10', '2026-02-01')`),
      /orders_arrival_after_purchase/,
    )
  })

  it('el número de pedido es único por usuario', async () => {
    await one(ALICE, `insert into orders (order_number) values ('P-0500')`)
    await expectError(one(ALICE, `insert into orders (order_number) values (' p-0500 ')`), /orders_owner_order_number_key/)
    await expect(one(BOB, `insert into orders (order_number) values ('P-0500') returning id`)).resolves.toBeTruthy()
  })

  it('guarda los montos como decimales exactos', async () => {
    const c = await newCustomer(ALICE)
    const p = await newProduct(ALICE, c, { quantity: 3, unit_price: 0.1 })
    const row = await one<{ total: string }>(ALICE, `select (quantity * unit_price)::text as total from products where id = $1`, [p])
    expect(row.total).toBe('0.30')
  })
})

describe('reparto de pagos atómico (misma lógica que la app)', () => {
  it('reparte del producto más antiguo al más reciente y deja saldo a favor', async () => {
    const c = await newCustomer(ALICE, 'Reparto 1')
    const old = await newProduct(ALICE, c, { unit_price: 300, order_date: '2026-01-05' })
    const recent = await newProduct(ALICE, c, { unit_price: 200, order_date: '2026-01-20' })
    await newPayment(ALICE, c, 250)
    let app = await expectSameAllocation(ALICE, c)
    expect(app.paidByProduct.get(old)).toBe(25000)
    expect(app.paidByProduct.get(recent)).toBe(0)

    // Pago parcial y luego liquidación con excedente.
    await newPayment(ALICE, c, 300, { payment_date: '2026-01-25' })
    app = await expectSameAllocation(ALICE, c)
    expect(app.paidByProduct.get(old)).toBe(30000)
    expect(app.paidByProduct.get(recent)).toBe(20000)
    expect(app.creditCents).toBe(5000)
  })

  it('aplica primero los pagos dirigidos y el excedente al saldo general', async () => {
    const c = await newCustomer(ALICE, 'Reparto 2')
    const a = await newProduct(ALICE, c, { unit_price: 100, order_date: '2026-01-01', created_at: '2026-01-01T10:00:00Z' })
    // Mismo día y misma hora de registro: desempata por id igual que la app.
    const b = await newProduct(ALICE, c, { unit_price: 80, order_date: '2026-01-02', created_at: '2026-01-02T10:00:00Z' })
    const tie = await newProduct(ALICE, c, { unit_price: 50, order_date: '2026-01-02', created_at: '2026-01-02T10:00:00Z' })
    await newPayment(ALICE, c, 120, { product_id: b, payment_date: '2026-01-03' })
    await newPayment(ALICE, c, 30, { payment_date: '2026-01-03' })
    const app = await expectSameAllocation(ALICE, c)
    expect(app.paidByProduct.get(b)).toBe(8000)
    expect(app.paidByProduct.get(a)).toBe(7000)
    expect(app.paidByProduct.get(tie)).toBe(0)
  })

  it('recalcula al editar precios, borrar pagos o mover productos de cliente', async () => {
    const c = await newCustomer(ALICE, 'Reparto 3')
    const other = await newCustomer(ALICE, 'Reparto 3b')
    const p1 = await newProduct(ALICE, c, { unit_price: 100, order_date: '2026-01-01' })
    const p2 = await newProduct(ALICE, c, { unit_price: 100, order_date: '2026-01-02' })
    const pay = await newPayment(ALICE, c, 150)
    await expectSameAllocation(ALICE, c)

    await one(ALICE, `update products set unit_price = 40, quantity = 2 where id = $1`, [p1])
    expect((await expectSameAllocation(ALICE, c)).paidByProduct.get(p2)).toBe(7000)

    const targeted = await newPayment(ALICE, c, 20, { product_id: p2 })
    await one(ALICE, `update products set customer_id = $1 where id = $2`, [other, p2])
    const moved = await one<{ product_id: string | null }>(ALICE, `select product_id from payments where id = $1`, [targeted])
    expect(moved.product_id).toBeNull()
    expect((await expectSameAllocation(ALICE, c)).creditCents).toBe(17000 - 8000)
    await expectSameAllocation(ALICE, other)

    await one(ALICE, `delete from payments where id = $1`, [pay])
    expect((await expectSameAllocation(ALICE, c)).paidByProduct.get(p1)).toBe(2000)
  })

  it('si el pago falla no queda nada a medias', async () => {
    const c = await newCustomer(ALICE, 'Atómico')
    await newProduct(ALICE, c, { unit_price: 100 })
    const before = await one<{ n: number }>(ALICE, `select count(*)::int as n from payment_allocations`)
    await expectError(
      as(ALICE, async (tx) => {
        await tx.query(`insert into payments (customer_id, amount) values ($1, 60)`, [c])
        // Dentro de la misma transacción el reparto ya existe…
        const inside = await tx.query<{ n: number }>(`select count(*)::int as n from payment_allocations`)
        expect(inside.rows[0].n).toBe(before.n + 1)
        // …y si algo posterior falla, se revierte todo junto.
        await tx.query(`insert into payments (customer_id, amount) values ($1, -5)`, [c])
      }),
      /check constraint/,
    )
    expect((await one<{ n: number }>(ALICE, `select count(*)::int as n from payments where customer_id = $1`, [c])).n).toBe(0)
    expect((await one<{ n: number }>(ALICE, `select count(*)::int as n from payment_allocations`)).n).toBe(before.n)
  })

  it('un pago dirigido debe ser del mismo cliente que el producto', async () => {
    const c1 = await newCustomer(ALICE, 'C1')
    const c2 = await newCustomer(ALICE, 'C2')
    const p = await newProduct(ALICE, c1)
    await expectError(newPayment(ALICE, c2, 10, { product_id: p }), /no pertenece a ese cliente/)
  })
})

describe('entregas atómicas', () => {
  it('programa, marca como entregada y deshace', async () => {
    const c = await newCustomer(ALICE, 'Entregas')
    const received = await newProduct(ALICE, c, { status: 'received' })
    const transit = await newProduct(ALICE, c, { status: 'in_transit' })
    const d = await one<{ id: string; scheduled_time: string }>(
      ALICE,
      `select * from save_delivery(null, $1, 'Plaza Galerías', '2026-02-01', '18:30', null, 'Lleva cambio', array[$2, $3]::uuid[])`,
      [c, received, transit],
    )
    expect(d.scheduled_time).toBe('18:30:00')
    const status = async () =>
      Object.fromEntries(
        (await all<{ id: string; status: string }>(ALICE, `select id, status from products where id = any($1)`, [[received, transit]])).map(
          (r) => [r.id, r.status],
        ),
      )
    expect(await status()).toEqual({ [received]: 'ready', [transit]: 'in_transit' })

    await one(ALICE, `select * from set_delivery_delivered($1, '2026-02-01')`, [d.id])
    expect(await status()).toEqual({ [received]: 'delivered', [transit]: 'delivered' })

    await one(ALICE, `select * from set_delivery_delivered($1, null)`, [d.id])
    expect(await status()).toEqual({ [received]: 'ready', [transit]: 'ready' })

    // Editar: quitar un producto de la entrega.
    await one(ALICE, `select * from save_delivery($1, $2, 'Plaza', '2026-02-02', null, null, null, array[$3]::uuid[])`, [d.id, c, received])
    const items = await all<{ product_id: string }>(ALICE, `select product_id from delivery_items where delivery_id = $1`, [d.id])
    expect(items.map((i) => i.product_id)).toEqual([received])
  })

  it('rechaza productos de otro cliente o que ya están en otra entrega, sin guardar nada', async () => {
    const c1 = await newCustomer(ALICE, 'E1')
    const c2 = await newCustomer(ALICE, 'E2')
    const p1 = await newProduct(ALICE, c1, { status: 'received' })
    const p2 = await newProduct(ALICE, c2, { status: 'received' })
    const count = async () => (await one<{ n: number }>(ALICE, `select count(*)::int as n from deliveries where customer_id = $1`, [c1])).n

    await expectError(
      one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-01', null, null, null, array[$2, $3]::uuid[])`, [c1, p1, p2]),
      /no pertenecen a este cliente/,
    )
    expect(await count()).toBe(0)

    await one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-01', null, null, null, array[$2]::uuid[])`, [c1, p1])
    await expectError(
      one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-03', null, null, null, array[$2]::uuid[])`, [c1, p1]),
      /ya está en otra entrega/,
    )
    expect(await count()).toBe(1)
    await expectError(
      one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-03', null, null, null, '{}'::uuid[])`, [c1]),
      /al menos un producto/,
    )
  })

  it('al cambiar el cliente de un producto, sale de su entrega', async () => {
    const c1 = await newCustomer(ALICE, 'M1')
    const c2 = await newCustomer(ALICE, 'M2')
    const p = await newProduct(ALICE, c1, { status: 'ready' })
    await one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-01', null, null, null, array[$2]::uuid[])`, [c1, p])
    await one(ALICE, `update products set customer_id = $1 where id = $2`, [c2, p])
    expect((await one<{ n: number }>(ALICE, `select count(*)::int as n from delivery_items where product_id = $1`, [p])).n).toBe(0)
  })
})

describe('borrados en cascada', () => {
  it('al borrar un cliente se borran sus productos, pagos, entregas y repartos', async () => {
    const c = await newCustomer(ALICE, 'Cascada')
    const p = await newProduct(ALICE, c, { status: 'received' })
    await newPayment(ALICE, c, 40)
    await one(ALICE, `select * from save_delivery(null, $1, null, '2026-02-01', null, null, null, array[$2]::uuid[])`, [c, p])
    await one(ALICE, `delete from customers where id = $1`, [c])
    const left = await one<Row>(
      ALICE,
      `select (select count(*) from products where id = $2)::int as products,
              (select count(*) from payments where customer_id = $1)::int as payments,
              (select count(*) from deliveries where customer_id = $1)::int as deliveries,
              (select count(*) from delivery_items where product_id = $2)::int as items,
              (select count(*) from payment_allocations where product_id = $2)::int as allocations`,
      [c, p],
    )
    expect(left).toEqual({ products: 0, payments: 0, deliveries: 0, items: 0, allocations: 0 })
  })

  it('al borrar un producto, sus pagos dirigidos pasan al saldo general', async () => {
    const c = await newCustomer(ALICE, 'Cascada 2')
    const p = await newProduct(ALICE, c, { unit_price: 100 })
    const keep = await newProduct(ALICE, c, { unit_price: 100, order_date: '2026-03-01' })
    const pay = await newPayment(ALICE, c, 100, { product_id: p })
    await one(ALICE, `delete from products where id = $1`, [p])
    expect((await one<{ product_id: string | null }>(ALICE, `select product_id from payments where id = $1`, [pay])).product_id).toBeNull()
    expect((await expectSameAllocation(ALICE, c)).paidByProduct.get(keep)).toBe(10000)
  })
})

describe('fotos privadas (Storage)', () => {
  const insertObject = (uid: string, name: string) =>
    one(uid, `insert into storage.objects (bucket_id, name, owner) values ('product-images', $1, $2) returning id`, [name, uid])

  it('cada usuario solo puede subir y ver fotos en su carpeta', async () => {
    await expect(insertObject(ALICE, `${ALICE}/vestido.jpg`)).resolves.toBeTruthy()
    await expectError(insertObject(ALICE, `${BOB}/intruso.jpg`), /row-level security/)
    await expectError(insertObject(ALICE, `vestido-sin-carpeta.jpg`), /row-level security/)
    const seenByBob = await all(BOB, `select name from storage.objects where bucket_id = 'product-images'`)
    expect(seenByBob).toEqual([])
    const deletedByBob = await as(BOB, async (tx) => (await tx.query(`delete from storage.objects`)).affectedRows)
    expect(deletedByBob).toBe(0)
    // Usuarios anónimos: RLS no les devuelve ninguna foto.
    expect(await all(null, `select name from storage.objects where bucket_id = 'product-images'`)).toEqual([])
  })
})
