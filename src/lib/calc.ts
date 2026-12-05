// Cálculos de negocio: totales, ganancias, saldos y estados derivados.
// Todo se calcula en centavos (enteros) para evitar errores de redondeo.

import type {
  Customer,
  Delivery,
  Order,
  Payment,
  PaymentStatus,
  Product,
  ProductDeliveryStatus,
  ProductStatus,
  Snapshot,
} from '../types'
import { DELIVERABLE_STATUSES, PRODUCT_STATUSES } from './constants'
import { todayISO } from './format'

export const toCents = (value: number): number => Math.round((Number(value) || 0) * 100)
export const fromCents = (cents: number): number => cents / 100

export interface ProductFinancials {
  totalCost: number
  totalPrice: number
  profit: number
  /** Ganancia / venta (0..1). */
  margin: number
}

export function productFinancials(p: Pick<Product, 'quantity' | 'unit_cost' | 'unit_price'>): ProductFinancials {
  const qty = Math.max(0, Math.trunc(Number(p.quantity) || 0))
  const cost = toCents(p.unit_cost) * qty
  const price = toCents(p.unit_price) * qty
  return {
    totalCost: fromCents(cost),
    totalPrice: fromCents(price),
    profit: fromCents(price - cost),
    margin: price > 0 ? (price - cost) / price : 0,
  }
}

export function paymentStatusFor(dueCents: number, paidCents: number): PaymentStatus {
  if (dueCents <= 0 || paidCents >= dueCents) return 'paid'
  return paidCents > 0 ? 'partial' : 'pending'
}

export function productDeliveryStatus(status: ProductStatus, deliveryId: string | null | undefined): ProductDeliveryStatus {
  if (status === 'delivered') return 'delivered'
  return deliveryId ? 'scheduled' : 'unscheduled'
}

export interface ProductInfo extends ProductFinancials {
  product: Product
  paid: number
  balance: number
  paymentStatus: PaymentStatus
  deliveryStatus: ProductDeliveryStatus
  /** Entrega en la que está incluido (null si no está en ninguna). */
  deliveryId: string | null
}

export interface CustomerInfo {
  customer: Customer
  productCount: number
  units: number
  totalPrice: number
  /** Suma de todos los pagos del cliente. */
  totalPaid: number
  /** Lo que aún debe (nunca negativo). */
  balance: number
  /** Saldo a favor cuando pagó de más. */
  credit: number
  /** null cuando todavía no tiene compras. */
  paymentStatus: PaymentStatus | null
  paymentCount: number
  pendingDeliveryCount: number
  lastOrderDate: string | null
}

export interface OrderInfo {
  order: Order
  productCount: number
  units: number
  customerCount: number
  productsCost: number
  shipping: number
  /** Costo de productos + envío. */
  investment: number
  totalPrice: number
  /** Venta − costo de productos − envío. */
  profit: number
  collected: number
  balance: number
  statusCounts: Record<ProductStatus, number>
  deliveredCount: number
}

export interface DeliveryInfo {
  delivery: Delivery
  products: Product[]
  units: number
  totalPrice: number
  paid: number
  balance: number
  isDelivered: boolean
  isOverdue: boolean
}

export interface DashboardStats {
  orderCount: number
  productCount: number
  units: number
  /** Dinero ya invertido: productos comprados (todo excepto "pendiente de compra") + envíos. */
  invested: number
  shippingTotal: number
  /** Costo de productos que aún no se compran. */
  toBuyCost: number
  toBuyCount: number
  totalSales: number
  collected: number
  paymentCount: number
  outstanding: number
  customersWithBalance: number
  estimatedProfit: number
  margin: number
  /** Productos recibidos o listos que aún no se entregan. */
  pendingDeliveryCount: number
  /** Entregas programadas que no se han realizado. */
  scheduledDeliveryCount: number
  unscheduledReadyCount: number
  statusCounts: Record<ProductStatus, number>
}

export interface Derived {
  customersById: Map<string, Customer>
  ordersById: Map<string, Order>
  productsById: Map<string, Product>
  deliveriesById: Map<string, Delivery>
  productInfo: Map<string, ProductInfo>
  customerInfo: Map<string, CustomerInfo>
  orderInfo: Map<string, OrderInfo>
  deliveryInfo: Map<string, DeliveryInfo>
  productsByCustomer: Map<string, Product[]>
  productsByOrder: Map<string, Product[]>
  productsByDelivery: Map<string, Product[]>
  /** productId → deliveryId */
  deliveryIdByProduct: Map<string, string>
  paymentsByCustomer: Map<string, Payment[]>
  deliveriesByCustomer: Map<string, Delivery[]>
  stats: DashboardStats
}

export function emptyStatusCounts(): Record<ProductStatus, number> {
  return Object.fromEntries(PRODUCT_STATUSES.map((s) => [s, 0])) as Record<ProductStatus, number>
}

/** Orden cronológico: fecha, luego fecha de registro y, en empate, el id (igual que en la base de datos). */
function byDateThenCreated<T extends { id: string; created_at: string }>(dateOf: (item: T) => string | null) {
  return (a: T, b: T) => {
    const da = dateOf(a) ?? ''
    const db = dateOf(b) ?? ''
    if (da !== db) return da < db ? -1 : 1
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

/**
 * Reparte los pagos de un cliente entre sus productos.
 * 1. Los pagos dirigidos a un producto se aplican primero a ese producto.
 * 2. Los pagos generales (y cualquier excedente) se aplican del producto más
 *    antiguo al más reciente.
 * Regresa lo pagado por producto (centavos) y el saldo a favor sobrante.
 */
export function allocatePayments(
  products: Product[],
  payments: Payment[],
): { paidByProduct: Map<string, number>; creditCents: number } {
  const sorted = [...products].sort(byDateThenCreated((p) => p.order_date))
  const due = new Map(sorted.map((p) => [p.id, toCents(p.unit_price) * Math.max(0, p.quantity)]))
  const paid = new Map(sorted.map((p) => [p.id, 0]))
  let pool = 0

  for (const payment of [...payments].sort(byDateThenCreated((p) => p.payment_date))) {
    const amount = toCents(payment.amount)
    const target = payment.product_id
    if (target && due.has(target)) {
      const room = Math.max(0, due.get(target)! - paid.get(target)!)
      const applied = Math.min(room, amount)
      paid.set(target, paid.get(target)! + applied)
      pool += amount - applied
    } else {
      pool += amount
    }
  }

  for (const p of sorted) {
    if (pool <= 0) break
    const room = Math.max(0, due.get(p.id)! - paid.get(p.id)!)
    const applied = Math.min(room, pool)
    paid.set(p.id, paid.get(p.id)! + applied)
    pool -= applied
  }

  return { paidByProduct: paid, creditCents: pool }
}

export function nextOrderNumber(orders: Pick<Order, 'order_number'>[]): string {
  let max = 0
  for (const o of orders) {
    const m = /(\d+)\s*$/.exec(o.order_number)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `P-${String(max + 1).padStart(4, '0')}`
}

export function computeDerived(snapshot: Snapshot, today: string = todayISO()): Derived {
  const { customers, orders, products, payments, deliveries, delivery_items } = snapshot

  const customersById = new Map(customers.map((c) => [c.id, c]))
  const ordersById = new Map(orders.map((o) => [o.id, o]))
  const productsById = new Map(products.map((p) => [p.id, p]))
  const deliveriesById = new Map(deliveries.map((d) => [d.id, d]))

  const deliveryIdByProduct = new Map<string, string>()
  for (const item of delivery_items) {
    if (productsById.has(item.product_id) && deliveriesById.has(item.delivery_id)) {
      deliveryIdByProduct.set(item.product_id, item.delivery_id)
    }
  }

  const productsByCustomer = new Map<string, Product[]>()
  const productsByOrder = new Map<string, Product[]>()
  const productsByDelivery = new Map<string, Product[]>()
  for (const p of products) {
    push(productsByCustomer, p.customer_id, p)
    if (p.order_id) push(productsByOrder, p.order_id, p)
    const deliveryId = deliveryIdByProduct.get(p.id)
    if (deliveryId) push(productsByDelivery, deliveryId, p)
  }

  const paymentsByCustomer = new Map<string, Payment[]>()
  for (const pay of payments) push(paymentsByCustomer, pay.customer_id, pay)

  const deliveriesByCustomer = new Map<string, Delivery[]>()
  for (const d of deliveries) push(deliveriesByCustomer, d.customer_id, d)

  // ── Productos y clientes ──
  const productInfo = new Map<string, ProductInfo>()
  const customerInfo = new Map<string, CustomerInfo>()

  for (const customer of customers) {
    const list = productsByCustomer.get(customer.id) ?? []
    const pays = paymentsByCustomer.get(customer.id) ?? []
    const { paidByProduct, creditCents } = allocatePayments(list, pays)

    let totalCents = 0
    let units = 0
    let pendingDeliveryCount = 0
    let lastOrderDate: string | null = null
    for (const p of list) {
      const fin = productFinancials(p)
      const dueCents = toCents(fin.totalPrice)
      const paidCents = paidByProduct.get(p.id) ?? 0
      totalCents += dueCents
      units += p.quantity
      if (DELIVERABLE_STATUSES.includes(p.status)) pendingDeliveryCount++
      if (!lastOrderDate || p.order_date > lastOrderDate) lastOrderDate = p.order_date
      productInfo.set(p.id, {
        product: p,
        ...fin,
        paid: fromCents(paidCents),
        balance: fromCents(Math.max(0, dueCents - paidCents)),
        paymentStatus: paymentStatusFor(dueCents, paidCents),
        deliveryStatus: productDeliveryStatus(p.status, deliveryIdByProduct.get(p.id)),
        deliveryId: deliveryIdByProduct.get(p.id) ?? null,
      })
    }

    const paidTotalCents = pays.reduce((sum, p) => sum + toCents(p.amount), 0)
    const balanceCents = Math.max(0, totalCents - paidTotalCents)
    customerInfo.set(customer.id, {
      customer,
      productCount: list.length,
      units,
      totalPrice: fromCents(totalCents),
      totalPaid: fromCents(paidTotalCents),
      balance: fromCents(balanceCents),
      credit: fromCents(creditCents),
      paymentStatus: list.length === 0 ? null : paymentStatusFor(totalCents, paidTotalCents),
      paymentCount: pays.length,
      pendingDeliveryCount,
      lastOrderDate,
    })
  }

  // Productos huérfanos (cliente inexistente) — no debería ocurrir, pero no deben romper la vista.
  for (const p of products) {
    if (productInfo.has(p.id)) continue
    const fin = productFinancials(p)
    productInfo.set(p.id, {
      product: p,
      ...fin,
      paid: 0,
      balance: fin.totalPrice,
      paymentStatus: paymentStatusFor(toCents(fin.totalPrice), 0),
      deliveryStatus: productDeliveryStatus(p.status, deliveryIdByProduct.get(p.id)),
      deliveryId: deliveryIdByProduct.get(p.id) ?? null,
    })
  }

  // ── Pedidos ──
  const orderInfo = new Map<string, OrderInfo>()
  for (const order of orders) {
    const list = productsByOrder.get(order.id) ?? []
    const statusCounts = emptyStatusCounts()
    let cost = 0
    let price = 0
    let collected = 0
    let units = 0
    const customerIds = new Set<string>()
    for (const p of list) {
      const info = productInfo.get(p.id)!
      cost += toCents(info.totalCost)
      price += toCents(info.totalPrice)
      collected += toCents(info.paid)
      units += p.quantity
      customerIds.add(p.customer_id)
      statusCounts[p.status]++
    }
    const shipping = toCents(order.shipping_cost)
    orderInfo.set(order.id, {
      order,
      productCount: list.length,
      units,
      customerCount: customerIds.size,
      productsCost: fromCents(cost),
      shipping: fromCents(shipping),
      investment: fromCents(cost + shipping),
      totalPrice: fromCents(price),
      profit: fromCents(price - cost - shipping),
      collected: fromCents(collected),
      balance: fromCents(Math.max(0, price - collected)),
      statusCounts,
      deliveredCount: statusCounts.delivered,
    })
  }

  // ── Entregas ──
  const deliveryInfo = new Map<string, DeliveryInfo>()
  for (const delivery of deliveries) {
    const list = productsByDelivery.get(delivery.id) ?? []
    let price = 0
    let paid = 0
    let units = 0
    for (const p of list) {
      const info = productInfo.get(p.id)!
      price += toCents(info.totalPrice)
      paid += toCents(info.paid)
      units += p.quantity
    }
    const isDelivered = Boolean(delivery.delivered_date)
    deliveryInfo.set(delivery.id, {
      delivery,
      products: list,
      units,
      totalPrice: fromCents(price),
      paid: fromCents(paid),
      balance: fromCents(Math.max(0, price - paid)),
      isDelivered,
      isOverdue: !isDelivered && Boolean(delivery.scheduled_date) && delivery.scheduled_date! < today,
    })
  }

  // ── Resumen general ──
  const statusCounts = emptyStatusCounts()
  let investedCents = 0
  let toBuyCents = 0
  let toBuyCount = 0
  let salesCents = 0
  let costCents = 0
  let units = 0
  let pendingDeliveryCount = 0
  let unscheduledReadyCount = 0
  for (const p of products) {
    const info = productInfo.get(p.id)!
    statusCounts[p.status]++
    units += p.quantity
    const c = toCents(info.totalCost)
    costCents += c
    salesCents += toCents(info.totalPrice)
    if (p.status === 'pending_purchase') {
      toBuyCents += c
      toBuyCount++
    } else {
      investedCents += c
    }
    if (DELIVERABLE_STATUSES.includes(p.status)) {
      pendingDeliveryCount++
      if (!deliveryIdByProduct.has(p.id)) unscheduledReadyCount++
    }
  }
  const shippingCents = orders.reduce((sum, o) => sum + toCents(o.shipping_cost), 0)
  investedCents += shippingCents
  const collectedCents = payments.reduce((sum, p) => sum + toCents(p.amount), 0)
  let outstandingCents = 0
  let customersWithBalance = 0
  for (const info of customerInfo.values()) {
    if (info.balance > 0) {
      outstandingCents += toCents(info.balance)
      customersWithBalance++
    }
  }
  const profitCents = salesCents - costCents - shippingCents

  const stats: DashboardStats = {
    orderCount: orders.length,
    productCount: products.length,
    units,
    invested: fromCents(investedCents),
    shippingTotal: fromCents(shippingCents),
    toBuyCost: fromCents(toBuyCents),
    toBuyCount,
    totalSales: fromCents(salesCents),
    collected: fromCents(collectedCents),
    paymentCount: payments.length,
    outstanding: fromCents(outstandingCents),
    customersWithBalance,
    estimatedProfit: fromCents(profitCents),
    margin: salesCents > 0 ? profitCents / salesCents : 0,
    pendingDeliveryCount,
    scheduledDeliveryCount: deliveries.filter((d) => !d.delivered_date).length,
    unscheduledReadyCount,
    statusCounts,
  }

  return {
    customersById,
    ordersById,
    productsById,
    deliveriesById,
    productInfo,
    customerInfo,
    orderInfo,
    deliveryInfo,
    productsByCustomer,
    productsByOrder,
    productsByDelivery,
    deliveryIdByProduct,
    paymentsByCustomer,
    deliveriesByCustomer,
    stats,
  }
}

/** Productos de un cliente que se pueden agregar a una entrega (no entregados y sin otra entrega). */
export function deliverableProducts(
  products: Product[],
  deliveryIdByProduct: Map<string, string>,
  deliveryId?: string,
): Product[] {
  return products.filter((p) => {
    if (p.status === 'delivered') return false
    const current = deliveryIdByProduct.get(p.id)
    return !current || (deliveryId !== undefined && current === deliveryId)
  })
}
