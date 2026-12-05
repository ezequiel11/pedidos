// Flujo completo en la interfaz (modo demostración con almacenamiento en memoria):
// pedido → producto con cliente nuevo → cambio de estado → pagos parcial y total →
// entrega programada → entregada → exportación CSV.

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createDemoApi, memoryStorage } from '../data/demoApi'
import { computeDerived } from '../lib/calc'
import { todayISO } from '../lib/format'

function setup() {
  const api = createDemoApi({ storage: memoryStorage() })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <App config={{ mode: 'demo', reason: 'explicit' }} demoApi={api} />
    </MemoryRouter>,
  )
  return { api, user }
}

const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name })

async function data(api: ReturnType<typeof createDemoApi>) {
  const snapshot = await api.loadAll()
  return { snapshot, derived: computeDerived(snapshot) }
}

describe('flujo de trabajo completo', () => {
  it('crea un pedido, registra un producto con cliente nuevo, cobra y entrega', { timeout: 60_000 }, async () => {
    const { api, user } = setup()
    expect(await screen.findByRole('heading', { name: 'Resumen' })).toBeInTheDocument()
    expect(screen.getAllByText('Modo demostración.').length).toBeGreaterThan(0)

    // ── 1. Crear pedido ──
    await user.click(screen.getAllByRole('button', { name: 'Nuevo pedido' })[0])
    let sheet = await dialog('Nuevo pedido')
    expect(within(sheet).getByLabelText(/Número de pedido/)).toHaveValue('P-0005')
    await user.type(within(sheet).getByLabelText(/Referencia de SHEIN/), 'gsu-prueba-1')
    await user.type(within(sheet).getByLabelText(/Costo de envío/), '99')
    await user.click(within(sheet).getByRole('button', { name: 'Crear pedido' }))
    expect(await screen.findByRole('heading', { name: /Pedido P-0005/ })).toBeInTheDocument()
    let { snapshot } = await data(api)
    const order = snapshot.orders.find((o) => o.order_number === 'P-0005')!
    expect(order).toMatchObject({ shein_reference: 'GSU-PRUEBA-1', shipping_cost: 99 })

    // ── 2. Registrar producto y crear la clienta desde el formulario ──
    await user.click(screen.getAllByRole('button', { name: 'Agregar producto' })[0])
    sheet = await dialog('Nuevo producto')
    await user.type(within(sheet).getByLabelText(/Nombre del producto/), 'Vestido de prueba')
    await user.click(within(sheet).getByLabelText(/^Cliente/))
    await user.click(within(sheet).getByRole('button', { name: 'Crear cliente nuevo' }))
    await user.type(within(sheet).getByPlaceholderText('Ej. María López'), 'Clienta Prueba')
    await user.type(within(sheet).getByPlaceholderText('10 dígitos'), '3398765432')
    await user.click(within(sheet).getByRole('button', { name: 'Guardar cliente' }))
    await waitFor(() => expect(within(sheet).getByLabelText(/^Cliente/)).toHaveTextContent('Clienta Prueba'))
    await user.type(within(sheet).getByLabelText('Costo por pieza'), '200')
    await user.type(within(sheet).getByLabelText('Precio de venta'), '350')
    await user.click(within(sheet).getByRole('button', { name: 'Sumar uno' }))
    expect(within(sheet).getByText('$700.00')).toBeInTheDocument() // venta total en vivo (2 × 350)
    await user.click(within(sheet).getByRole('button', { name: 'Guardar producto' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nuevo producto' })).not.toBeInTheDocument())
    expect(await screen.findByText('Vestido de prueba')).toBeInTheDocument()

    ;({ snapshot } = await data(api))
    const customer = snapshot.customers.find((c) => c.name === 'Clienta Prueba')!
    const product = snapshot.products.find((p) => p.name === 'Vestido de prueba')!
    expect(customer.whatsapp).toBe('3398765432')
    expect(product).toMatchObject({ order_id: order.id, customer_id: customer.id, quantity: 2, unit_cost: 200, unit_price: 350, status: 'ordered' })

    // ── 3. Cambiar estado del producto ──
    await user.selectOptions(screen.getByLabelText('Cambiar estado del producto'), 'received')
    await waitFor(async () => expect((await data(api)).snapshot.products.find((p) => p.id === product.id)?.status).toBe('received'))

    // ── 4. Pago parcial y luego total ──
    await user.click(screen.getByRole('link', { name: 'Clienta Prueba' }))
    expect(await screen.findByRole('heading', { name: /Clienta Prueba/ })).toHaveTextContent('Pendiente')
    await user.click(screen.getAllByRole('button', { name: 'Registrar pago' })[0])
    sheet = await dialog('Registrar pago')
    const amount = within(sheet).getByLabelText(/Monto/)
    expect(amount).toHaveValue('700')
    await user.clear(amount)
    await user.type(amount, '250')
    await user.click(within(sheet).getByRole('button', { name: 'Registrar pago' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).not.toBeInTheDocument())
    let derived = (await data(api)).derived
    expect(derived.customerInfo.get(customer.id)).toMatchObject({ totalPaid: 250, balance: 450, paymentStatus: 'partial' })
    await waitFor(() => expect(screen.getByRole('heading', { name: /Clienta Prueba/ })).toHaveTextContent('Pago parcial'))

    await user.click(screen.getAllByRole('button', { name: 'Registrar pago' })[0])
    sheet = await dialog('Registrar pago')
    expect(within(sheet).getByLabelText(/Monto/)).toHaveValue('450')
    await user.click(within(sheet).getByRole('button', { name: 'Registrar pago' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).not.toBeInTheDocument())
    derived = (await data(api)).derived
    expect(derived.customerInfo.get(customer.id)).toMatchObject({ totalPaid: 700, balance: 0, paymentStatus: 'paid' })
    expect(derived.productInfo.get(product.id)?.paymentStatus).toBe('paid')
    await waitFor(() => expect(screen.getByRole('heading', { name: /Clienta Prueba/ })).toHaveTextContent('Pagado'))

    // ── 5. Programar entrega ──
    await user.click(screen.getAllByRole('link', { name: /Entregas/ })[0])
    await user.click(await screen.findByRole('tab', { name: /Por programar/ }))
    const group = (await screen.findByText('Clienta Prueba')).closest('div.p-4') as HTMLElement
    await user.click(within(group).getByRole('button', { name: 'Programar entrega' }))
    sheet = await dialog('Programar entrega')
    expect(within(sheet).getByRole('button', { name: /Vestido de prueba/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: 'Programar entrega' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Programar entrega' })).not.toBeInTheDocument())
    ;({ snapshot, derived } = await data(api))
    const delivery = snapshot.deliveries.find((d) => d.customer_id === customer.id)!
    expect(delivery.location).toBeNull()
    expect(derived.productsByDelivery.get(delivery.id)?.map((p) => p.id)).toEqual([product.id])
    expect(snapshot.products.find((p) => p.id === product.id)?.status).toBe('ready')

    // ── 6. Marcar como entregada ──
    await user.click(await screen.findByRole('tab', { name: /Programadas/ }))
    const card = await screen.findByRole('button', { name: /Clienta Prueba/ })
    await user.click(within(card).getByRole('button', { name: 'Marcar entregada' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Sí, ya se entregó' }))
    await waitFor(async () => {
      const after = (await data(api)).snapshot
      expect(after.deliveries.find((d) => d.id === delivery.id)?.delivered_date).toBe(todayISO())
      expect(after.products.find((p) => p.id === product.id)?.status).toBe('delivered')
    })

    // ── 7. Exportar productos a CSV ──
    const blobs: Blob[] = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blobs.push(b as Blob)
      return 'blob:test'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getAllByRole('link', { name: 'Pedidos' })[0])
    await user.click(await screen.findByRole('tab', { name: /Productos/ }))
    await user.click(screen.getByRole('button', { name: /Exportar CSV/ }))
    const csv = new TextDecoder().decode(await blobs[0].arrayBuffer())
    const line = csv.split('\r\n').find((l) => l.startsWith('Vestido de prueba'))
    expect(line).toContain('Clienta Prueba,P-0005,GSU-PRUEBA-1')
    expect(line).toContain(',2,200,350,400,700,300,700,0,Entregado,Pagado,Entregado,')
  })
})
