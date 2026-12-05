import { describe, expect, it } from 'vitest'
import { computeDerived } from '../lib/calc'
import { createDemoApi, DEMO_DATA_KEY, memoryStorage } from './demoApi'

const TODAY = '2026-12-04'

async function setup() {
  const storage = memoryStorage()
  const api = createDemoApi({ storage, today: TODAY })
  const customer = await api.insert('customers', {
    name: 'Ana Sofía',
    phone: '3312345678',
    whatsapp: '3312345678',
    address: null,
    meeting_point: 'Plaza del Sol',
    notes: null,
  })
  const order = await api.insert('orders', {
    order_number: 'P-0100',
    shein_reference: 'GSU999',
    purchase_date: '2026-11-20',
    estimated_arrival_date: '2026-12-05',
    shipping_cost: 99,
    notes: null,
  })
  const product = (name: string, status: 'ordered' | 'received' = 'received', price = 300) =>
    api.insert('products', {
      order_id: order.id,
      customer_id: customer.id,
      name,
      image_path: null,
      shein_url: null,
      category: null,
      size: 'M',
      color: 'Negro',
      quantity: 1,
      unit_cost: 180,
      unit_price: price,
      order_date: '2026-11-20',
      status,
      notes: null,
    })
  return { storage, api, customer, order, product }
}

const delivery = (customerId: string, delivered: string | null = null) => ({
  customer_id: customerId,
  location: 'Plaza del Sol',
  scheduled_date: '2026-12-06',
  scheduled_time: '18:00',
  delivered_date: delivered,
  notes: null,
})

describe('persistencia de la demo', () => {
  it('genera datos de ejemplo y los conserva entre sesiones', async () => {
    const storage = memoryStorage()
    const first = await createDemoApi({ storage, today: TODAY }).loadAll()
    expect(first.customers.length).toBeGreaterThan(0)
    expect(first.delivery_items.length).toBeGreaterThan(0)

    const again = createDemoApi({ storage, today: TODAY })
    const created = await again.insert('customers', {
      name: 'Nueva',
      phone: null,
      whatsapp: null,
      address: null,
      meeting_point: null,
      notes: null,
    })
    const reloaded = await createDemoApi({ storage, today: TODAY }).loadAll()
    expect(reloaded.customers.map((c) => c.id)).toContain(created.id)
    expect(reloaded.customers.length).toBe(first.customers.length + 1)
  })

  it('actualiza datos guardados por la versión anterior (products.delivery_id)', async () => {
    const storage = memoryStorage()
    const legacy = await createDemoApi({ storage, today: TODAY }).loadAll()
    const old = {
      ...legacy,
      delivery_items: undefined,
      products: legacy.products.map((p) => ({
        ...p,
        delivery_id: legacy.delivery_items.find((i) => i.product_id === p.id)?.delivery_id ?? null,
      })),
    }
    storage.setItem(DEMO_DATA_KEY, JSON.stringify(old))
    const upgraded = await createDemoApi({ storage, today: TODAY }).loadAll()
    expect(upgraded.delivery_items.map((i) => [i.product_id, i.delivery_id]).sort()).toEqual(
      legacy.delivery_items.map((i) => [i.product_id, i.delivery_id]).sort(),
    )
    expect(upgraded.products.some((p) => 'delivery_id' in p)).toBe(false)
  })

  it('restablecer la demo vuelve a los datos de ejemplo', async () => {
    const { api } = await setup()
    await api.resetDemo()
    const data = await api.loadAll()
    expect(data.customers.some((c) => c.name === 'Ana Sofía')).toBe(false)
    expect(data.orders.map((o) => o.order_number)).toEqual(['P-0001', 'P-0002', 'P-0003', 'P-0004'])
  })
})

describe('reglas de la base de datos en la demo', () => {
  it('impide números de pedido repetidos y datos inválidos', async () => {
    const { api } = await setup()
    await expect(
      api.insert('orders', {
        order_number: ' p-0100 ',
        shein_reference: null,
        purchase_date: '2026-11-20',
        estimated_arrival_date: null,
        shipping_cost: 0,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: '23505' })
    await expect(api.update('orders', (await api.loadAll()).orders.find((o) => o.order_number === 'P-0100')!.id, { shipping_cost: -1 })).rejects.toMatchObject({
      code: '23514',
    })
  })

  it('no permite pagos dirigidos a productos de otro cliente', async () => {
    const { api, product } = await setup()
    const p = await product('Vestido')
    const other = await api.insert('customers', { name: 'Bea', phone: null, whatsapp: null, address: null, meeting_point: null, notes: null })
    await expect(
      api.insert('payments', { customer_id: other.id, product_id: p.id, amount: 50, payment_date: TODAY, method: 'cash', notes: null }),
    ).rejects.toThrow('no pertenece a ese cliente')
  })

  it('al borrar un cliente borra en cascada sus productos, pagos y entregas', async () => {
    const { api, customer, product } = await setup()
    const p = await product('Vestido')
    await api.insert('payments', { customer_id: customer.id, product_id: p.id, amount: 100, payment_date: TODAY, method: 'cash', notes: null })
    await api.saveDelivery(delivery(customer.id), [p.id])
    await api.remove('customers', customer.id)
    const data = await api.loadAll()
    expect(data.products.some((x) => x.customer_id === customer.id)).toBe(false)
    expect(data.payments.some((x) => x.customer_id === customer.id)).toBe(false)
    expect(data.deliveries.some((x) => x.customer_id === customer.id)).toBe(false)
    expect(data.delivery_items.some((x) => x.product_id === p.id)).toBe(false)
  })
})

describe('entregas', () => {
  it('programar pasa lo recibido a "Listo para entrega" y marcar entregada actualiza los productos', async () => {
    const { api, customer, product } = await setup()
    const received = await product('Vestido', 'received')
    const ordered = await product('Bolsa', 'ordered')
    const d = await api.saveDelivery(delivery(customer.id), [received.id, ordered.id])
    let data = await api.loadAll()
    const status = (id: string) => data.products.find((p) => p.id === id)?.status
    expect(status(received.id)).toBe('ready')
    expect(status(ordered.id)).toBe('ordered')
    expect(computeDerived(data, TODAY).productsByDelivery.get(d.id)?.length).toBe(2)

    await api.setDeliveryDelivered(d.id, TODAY)
    data = await api.loadAll()
    expect(data.deliveries.find((x) => x.id === d.id)?.delivered_date).toBe(TODAY)
    expect([status(received.id), status(ordered.id)]).toEqual(['delivered', 'delivered'])

    await api.setDeliveryDelivered(d.id, null)
    data = await api.loadAll()
    expect([status(received.id), status(ordered.id)]).toEqual(['ready', 'ready'])
  })

  it('es atómico: si un producto no es válido no se guarda nada', async () => {
    const { api, customer, product } = await setup()
    const p = await product('Vestido')
    const other = await api.insert('customers', { name: 'Bea', phone: null, whatsapp: null, address: null, meeting_point: null, notes: null })
    const before = await api.loadAll()
    await expect(api.saveDelivery(delivery(other.id), [p.id])).rejects.toThrow('no pertenecen a este cliente')
    await expect(api.saveDelivery(delivery(customer.id), [])).rejects.toThrow('al menos un producto')
    const after = await api.loadAll()
    expect(after.deliveries.length).toBe(before.deliveries.length)
    expect(after.delivery_items.length).toBe(before.delivery_items.length)
  })

  it('un producto no puede estar en dos entregas y sale de su entrega si cambia de cliente', async () => {
    const { api, customer, product } = await setup()
    const p = await product('Vestido')
    await api.saveDelivery(delivery(customer.id), [p.id])
    await expect(api.saveDelivery(delivery(customer.id), [p.id])).rejects.toThrow('ya está en otra entrega')
    const other = await api.insert('customers', { name: 'Bea', phone: null, whatsapp: null, address: null, meeting_point: null, notes: null })
    await api.update('products', p.id, { customer_id: other.id })
    expect((await api.loadAll()).delivery_items.some((i) => i.product_id === p.id)).toBe(false)
  })
})
