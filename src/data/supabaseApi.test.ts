import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { createSupabaseApi } from './supabaseApi'

type Call = { table: string; op: string; args: unknown[] }

/** Cliente de Supabase simulado: registra las llamadas y regresa respuestas predefinidas. */
function fakeClient(responses: Record<string, unknown[]> = {}) {
  const calls: Call[] = []
  const from = (table: string) => {
    const state: { op: string; args: unknown[] } = { op: 'select', args: [] }
    const builder: Record<string, unknown> = {}
    const chain = (name: string) =>
      (...args: unknown[]) => {
        if (['select', 'insert', 'update', 'delete'].includes(name) && state.op === 'select') {
          state.op = name
          state.args = args
        }
        calls.push({ table, op: name, args })
        return builder
      }
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'in', 'order']) builder[m] = chain(m)
    const result = () => {
      const data = responses[table] ?? []
      return { data: state.op === 'select' ? data : (data[0] ?? null), error: null }
    }
    builder.range = (fromIdx: number, toIdx: number) => {
      calls.push({ table, op: 'range', args: [fromIdx, toIdx] })
      const data = (responses[table] ?? []).slice(fromIdx, toIdx + 1)
      return Promise.resolve({ data, error: null })
    }
    builder.single = () => Promise.resolve(result())
    builder.maybeSingle = () => Promise.resolve(result())
    builder.then = (resolve: (v: unknown) => unknown) => resolve({ data: responses[table] ?? [], error: null })
    return builder
  }
  const upload = vi.fn().mockResolvedValue({ data: {}, error: null })
  const createSignedUrls = vi.fn().mockResolvedValue({
    data: [{ path: 'u1/a.jpg', signedUrl: 'https://x.supabase.co/sign/a' }],
    error: null,
  })
  const rpc = vi.fn().mockResolvedValue({
    data: { id: 'd1', owner_id: 'u1', customer_id: 'c1', scheduled_time: '18:30:00', delivered_date: null },
    error: null,
  })
  const client = {
    from,
    rpc,
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'u1' } } } }) },
    storage: { from: vi.fn(() => ({ upload, createSignedUrls, remove: vi.fn().mockResolvedValue({ error: null }) })) },
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() })),
    removeChannel: vi.fn(),
  }
  return { client: client as unknown as SupabaseClient, calls, rpc, upload, createSignedUrls }
}

describe('persistencia en Supabase', () => {
  it('carga todas las tablas, normaliza montos y horas y oculta owner_id', async () => {
    const { client, calls } = fakeClient({
      products: [{ id: 'p1', owner_id: 'u1', quantity: '2', unit_cost: '150.50', unit_price: '249.00' }],
      payments: [{ id: 'x', owner_id: 'u1', amount: '100.00' }],
      deliveries: [{ id: 'd1', owner_id: 'u1', scheduled_time: '18:30:00' }],
      delivery_items: [{ id: 'i1', owner_id: 'u1', delivery_id: 'd1', product_id: 'p1' }],
    })
    const data = await createSupabaseApi(client).loadAll()
    expect(Object.keys(data).sort()).toEqual(['customers', 'deliveries', 'delivery_items', 'orders', 'payments', 'products'])
    expect(data.products[0]).toEqual({ id: 'p1', quantity: 2, unit_cost: 150.5, unit_price: 249 })
    expect(data.payments[0].amount).toBe(100)
    expect(data.deliveries[0].scheduled_time).toBe('18:30')
    expect(data.delivery_items[0]).not.toHaveProperty('owner_id')
    expect(calls.filter((c) => c.op === 'range').length).toBe(6)
  })

  it('pagina tablas grandes de 1000 en 1000', async () => {
    const many = Array.from({ length: 1500 }, (_, i) => ({ id: `c${i}`, owner_id: 'u1' }))
    const { client, calls } = fakeClient({ customers: many })
    const data = await createSupabaseApi(client).loadAll()
    expect(data.customers.length).toBe(1500)
    expect(calls.filter((c) => c.table === 'customers' && c.op === 'range').map((c) => c.args)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('nunca envía columnas administradas por la base de datos', async () => {
    const { client, calls } = fakeClient({ customers: [{ id: 'c1', owner_id: 'u1', name: 'Ana' }] })
    await createSupabaseApi(client).insert('customers', {
      id: 'hack',
      owner_id: 'otro',
      created_at: 'x',
      name: 'Ana',
    } as never)
    const insert = calls.find((c) => c.op === 'insert')!
    expect(insert.args[0]).toEqual({ name: 'Ana' })
  })

  it('guarda entregas con una sola llamada atómica (RPC)', async () => {
    const { client, rpc } = fakeClient()
    const api = createSupabaseApi(client)
    const saved = await api.saveDelivery(
      { customer_id: 'c1', location: 'Plaza', scheduled_date: '2026-12-06', scheduled_time: '18:30', delivered_date: null, notes: null },
      ['p1', 'p2'],
    )
    expect(rpc).toHaveBeenCalledWith('save_delivery', {
      p_delivery_id: null,
      p_customer_id: 'c1',
      p_location: 'Plaza',
      p_scheduled_date: '2026-12-06',
      p_scheduled_time: '18:30',
      p_delivered_date: null,
      p_notes: null,
      p_product_ids: ['p1', 'p2'],
    })
    expect(saved).toMatchObject({ id: 'd1', scheduled_time: '18:30' })
    expect(saved).not.toHaveProperty('owner_id')
    await api.setDeliveryDelivered('d1', '2026-12-06')
    expect(rpc).toHaveBeenLastCalledWith('set_delivery_delivered', { p_delivery_id: 'd1', p_delivered_date: '2026-12-06' })
  })

  it('sube fotos a la carpeta privada del usuario y las muestra con URLs firmadas', async () => {
    const { client, upload, createSignedUrls } = fakeClient()
    const api = createSupabaseApi(client)
    const path = await api.uploadImage(new Blob(['x'], { type: 'image/jpeg' }))
    expect(path).toMatch(/^u1\/[0-9a-f-]{36}\.jpg$/)
    expect(upload).toHaveBeenCalledWith(path, expect.any(Blob), expect.objectContaining({ upsert: false, contentType: 'image/jpeg' }))
    expect(client.storage.from).toHaveBeenCalledWith('product-images')
    expect(await api.signImageUrls(['u1/a.jpg'])).toEqual({ 'u1/a.jpg': 'https://x.supabase.co/sign/a' })
    expect(createSignedUrls).toHaveBeenCalledWith(['u1/a.jpg'], 3600)
  })

  it('escucha cambios en tiempo real para sincronizar dispositivos', () => {
    const { client } = fakeClient()
    const stop = createSupabaseApi(client).subscribe(() => {})
    expect(client.channel).toHaveBeenCalled()
    stop()
    expect(client.removeChannel).toHaveBeenCalled()
  })
})
