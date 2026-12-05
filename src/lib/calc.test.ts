import { describe, expect, it } from 'vitest'
import {
  allocatePayments,
  computeDerived,
  deliverableProducts,
  nextOrderNumber,
  paymentStatusFor,
  productFinancials,
} from './calc'
import {
  makeCustomer,
  makeDelivery,
  makeItem,
  makeOrder,
  makePayment,
  makeProduct,
  snapshotOf,
} from '../test/fixtures'

describe('cálculos financieros por producto', () => {
  it('calcula costo, venta, ganancia y margen sin errores de redondeo', () => {
    const fin = productFinancials({ quantity: 3, unit_cost: 0.1, unit_price: 19.99 })
    expect(fin.totalCost).toBe(0.3)
    expect(fin.totalPrice).toBe(59.97)
    expect(fin.profit).toBe(59.67)
    expect(fin.margin).toBeCloseTo(59.67 / 59.97, 10)
  })

  it('no genera margen cuando no hay precio de venta', () => {
    expect(productFinancials({ quantity: 2, unit_cost: 50, unit_price: 0 })).toEqual({
      totalCost: 100,
      totalPrice: 0,
      profit: -100,
      margin: 0,
    })
  })

  it('determina el estado de pago', () => {
    expect(paymentStatusFor(10000, 0)).toBe('pending')
    expect(paymentStatusFor(10000, 2500)).toBe('partial')
    expect(paymentStatusFor(10000, 10000)).toBe('paid')
    expect(paymentStatusFor(10000, 12000)).toBe('paid')
    expect(paymentStatusFor(0, 0)).toBe('paid')
  })
})

describe('reparto de pagos (saldo general y pagos dirigidos)', () => {
  const ana = makeCustomer()
  const older = makeProduct(ana, { name: 'Vestido', unit_price: 300, order_date: '2026-01-05' })
  const newer = makeProduct(ana, { name: 'Bolsa', unit_price: 200, order_date: '2026-01-20' })

  it('aplica un pago parcial al producto más antiguo primero', () => {
    const { paidByProduct, creditCents } = allocatePayments([newer, older], [makePayment(ana, 250)])
    expect(paidByProduct.get(older.id)).toBe(25000)
    expect(paidByProduct.get(newer.id)).toBe(0)
    expect(creditCents).toBe(0)
  })

  it('reparte un pago que cubre más de un producto y deja saldo a favor', () => {
    const { paidByProduct, creditCents } = allocatePayments([older, newer], [makePayment(ana, 350), makePayment(ana, 200)])
    expect(paidByProduct.get(older.id)).toBe(30000)
    expect(paidByProduct.get(newer.id)).toBe(20000)
    expect(creditCents).toBe(5000)
  })

  it('aplica primero los pagos dirigidos y manda el excedente al saldo general', () => {
    const targeted = makePayment(ana, 250, { product_id: newer.id })
    const { paidByProduct, creditCents } = allocatePayments([older, newer], [targeted])
    expect(paidByProduct.get(newer.id)).toBe(20000)
    expect(paidByProduct.get(older.id)).toBe(5000)
    expect(creditCents).toBe(0)
  })

  it('usa la fecha de registro para desempatar productos del mismo día', () => {
    const first = makeProduct(ana, { unit_price: 100, order_date: '2026-02-01', created_at: '2026-02-01T10:00:00.000Z' })
    const second = makeProduct(ana, { unit_price: 100, order_date: '2026-02-01', created_at: '2026-02-01T11:00:00.000Z' })
    const { paidByProduct } = allocatePayments([second, first], [makePayment(ana, 100)])
    expect(paidByProduct.get(first.id)).toBe(10000)
    expect(paidByProduct.get(second.id)).toBe(0)
  })

  it('considera la cantidad de piezas al calcular el saldo', () => {
    const socks = makeProduct(ana, { quantity: 3, unit_price: 45.5 })
    const { paidByProduct, creditCents } = allocatePayments([socks], [makePayment(ana, 136.5)])
    expect(paidByProduct.get(socks.id)).toBe(13650)
    expect(creditCents).toBe(0)
  })
})

describe('resumen del negocio (computeDerived)', () => {
  const ana = makeCustomer({ name: 'Ana' })
  const bea = makeCustomer({ name: 'Bea' })
  const order = makeOrder({ shipping_cost: 99 })
  const dress = makeProduct(ana, { order_id: order.id, unit_cost: 200, unit_price: 350, status: 'received' })
  const bag = makeProduct(ana, { order_id: order.id, unit_cost: 100, unit_price: 180, status: 'in_transit' })
  const toBuy = makeProduct(bea, { unit_cost: 80, unit_price: 150, status: 'pending_purchase' })
  const delivery = makeDelivery(ana, { scheduled_date: '2026-01-01' })
  const snapshot = snapshotOf({
    customers: [ana, bea],
    orders: [order],
    products: [dress, bag, toBuy],
    payments: [makePayment(ana, 400), makePayment(bea, 50)],
    deliveries: [delivery],
    delivery_items: [makeItem(delivery, dress)],
  })
  const d = computeDerived(snapshot, '2026-01-31')

  it('calcula dinero invertido, cobrado, pendiente y ganancia estimada', () => {
    // Invertido: productos ya comprados (200 + 100) + envío 99; lo pendiente de compra no cuenta.
    expect(d.stats.invested).toBe(399)
    expect(d.stats.toBuyCost).toBe(80)
    expect(d.stats.collected).toBe(450)
    expect(d.stats.totalSales).toBe(680)
    // Pendiente: Ana debe 530 − 400 = 130; Bea 150 − 50 = 100.
    expect(d.stats.outstanding).toBe(230)
    expect(d.stats.customersWithBalance).toBe(2)
    // Ganancia: 680 − 380 − 99
    expect(d.stats.estimatedProfit).toBe(201)
  })

  it('calcula los totales por pedido y por cliente', () => {
    const info = d.orderInfo.get(order.id)!
    expect(info.investment).toBe(399)
    expect(info.totalPrice).toBe(530)
    expect(info.profit).toBe(131)
    expect(info.customerCount).toBe(1)
    const anaInfo = d.customerInfo.get(ana.id)!
    expect(anaInfo.balance).toBe(130)
    expect(anaInfo.paymentStatus).toBe('partial')
  })

  it('relaciona productos con su entrega y detecta entregas atrasadas', () => {
    expect(d.productInfo.get(dress.id)?.deliveryStatus).toBe('scheduled')
    expect(d.productInfo.get(dress.id)?.deliveryId).toBe(delivery.id)
    expect(d.productInfo.get(bag.id)?.deliveryStatus).toBe('unscheduled')
    expect(d.productsByDelivery.get(delivery.id)?.map((p) => p.id)).toEqual([dress.id])
    expect(d.deliveryInfo.get(delivery.id)?.isOverdue).toBe(true)
    expect(d.stats.pendingDeliveryCount).toBe(1)
    expect(d.stats.unscheduledReadyCount).toBe(0)
  })

  it('lista solo productos que se pueden entregar', () => {
    const list = deliverableProducts([dress, bag, toBuy], d.deliveryIdByProduct)
    expect(list.map((p) => p.id)).toEqual([bag.id, toBuy.id])
    const editing = deliverableProducts([dress, bag], d.deliveryIdByProduct, delivery.id)
    expect(editing.map((p) => p.id)).toEqual([dress.id, bag.id])
  })
})

describe('número de pedido consecutivo', () => {
  it('sugiere el siguiente número disponible', () => {
    expect(nextOrderNumber([])).toBe('P-0001')
    expect(nextOrderNumber([{ order_number: 'P-0009' }, { order_number: 'P-0002' }])).toBe('P-0010')
  })
})
