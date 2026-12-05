// Constructores de datos de prueba con ids y fechas deterministas.
import type { Customer, Delivery, DeliveryItem, Order, Payment, Product, Snapshot } from '../types'

let counter = 0
/** UUID válido y ordenable (para que el desempate por id sea predecible). */
export function testId(): string {
  counter += 1
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`
}

const stamp = (n: number) => `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.000Z`
let tick = 0
const nextStamp = () => stamp(++tick)

export function makeCustomer(patch: Partial<Customer> = {}): Customer {
  const at = nextStamp()
  return {
    id: testId(),
    name: 'Ana López',
    phone: '3312345678',
    whatsapp: '3312345678',
    address: null,
    meeting_point: 'Plaza Galerías',
    notes: null,
    created_at: at,
    updated_at: at,
    ...patch,
  }
}

export function makeOrder(patch: Partial<Order> = {}): Order {
  const at = nextStamp()
  return {
    id: testId(),
    order_number: 'P-0001',
    shein_reference: null,
    purchase_date: '2026-01-10',
    estimated_arrival_date: null,
    shipping_cost: 0,
    notes: null,
    created_at: at,
    updated_at: at,
    ...patch,
  }
}

export function makeProduct(customer: Customer, patch: Partial<Product> = {}): Product {
  const at = nextStamp()
  return {
    id: testId(),
    order_id: null,
    customer_id: customer.id,
    name: 'Producto',
    image_path: null,
    shein_url: null,
    category: null,
    size: null,
    color: null,
    quantity: 1,
    unit_cost: 0,
    unit_price: 100,
    order_date: '2026-01-10',
    status: 'ordered',
    notes: null,
    created_at: at,
    updated_at: at,
    ...patch,
  }
}

export function makePayment(customer: Customer, amount: number, patch: Partial<Payment> = {}): Payment {
  const at = nextStamp()
  return {
    id: testId(),
    customer_id: customer.id,
    product_id: null,
    amount,
    payment_date: '2026-01-15',
    method: 'cash',
    notes: null,
    created_at: at,
    updated_at: at,
    ...patch,
  }
}

export function makeDelivery(customer: Customer, patch: Partial<Delivery> = {}): Delivery {
  const at = nextStamp()
  return {
    id: testId(),
    customer_id: customer.id,
    location: 'Plaza Galerías',
    scheduled_date: '2026-02-01',
    scheduled_time: '18:30',
    delivered_date: null,
    notes: null,
    created_at: at,
    updated_at: at,
    ...patch,
  }
}

export function makeItem(delivery: Delivery, product: Product): DeliveryItem {
  return { id: testId(), delivery_id: delivery.id, product_id: product.id, created_at: nextStamp() }
}

export function snapshotOf(patch: Partial<Snapshot>): Snapshot {
  return { customers: [], orders: [], products: [], payments: [], deliveries: [], delivery_items: [], ...patch }
}
