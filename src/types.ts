// Modelo de dominio. Los nombres de campos coinciden con las columnas de Supabase.

export type ProductStatus = 'pending_purchase' | 'ordered' | 'in_transit' | 'received' | 'ready' | 'delivered'
export type PaymentStatus = 'pending' | 'partial' | 'paid'
export type PaymentMethod = 'cash' | 'transfer' | 'deposit' | 'card' | 'other'
/** Estado de entrega de un producto (derivado). */
export type ProductDeliveryStatus = 'unscheduled' | 'scheduled' | 'delivered'

interface Timestamps {
  created_at: string
  updated_at: string
}

export interface Customer extends Timestamps {
  id: string
  name: string
  phone: string | null
  whatsapp: string | null
  address: string | null
  meeting_point: string | null
  notes: string | null
}

export interface Order extends Timestamps {
  id: string
  order_number: string
  shein_reference: string | null
  /** YYYY-MM-DD */
  purchase_date: string
  /** YYYY-MM-DD */
  estimated_arrival_date: string | null
  shipping_cost: number
  notes: string | null
}

export interface Product extends Timestamps {
  id: string
  order_id: string | null
  customer_id: string
  name: string
  image_path: string | null
  shein_url: string | null
  category: string | null
  size: string | null
  color: string | null
  quantity: number
  unit_cost: number
  unit_price: number
  /** YYYY-MM-DD */
  order_date: string
  status: ProductStatus
  notes: string | null
}

export interface Payment extends Timestamps {
  id: string
  customer_id: string
  /** Si es null, el pago se aplica automáticamente al saldo del cliente (del más antiguo al más reciente). */
  product_id: string | null
  amount: number
  /** YYYY-MM-DD */
  payment_date: string
  method: PaymentMethod
  notes: string | null
}

export interface Delivery extends Timestamps {
  id: string
  customer_id: string
  location: string | null
  /** YYYY-MM-DD */
  scheduled_date: string | null
  /** HH:MM */
  scheduled_time: string | null
  /** YYYY-MM-DD — fecha real de entrega */
  delivered_date: string | null
  notes: string | null
}

/** Producto incluido en una entrega (un producto solo puede estar en una entrega). */
export interface DeliveryItem {
  id: string
  delivery_id: string
  product_id: string
  created_at: string
}

type Editable<T> = Omit<T, 'id' | 'created_at' | 'updated_at'>

export type CustomerInput = Editable<Customer>
export type OrderInput = Editable<Order>
export type ProductInput = Editable<Product>
export type PaymentInput = Editable<Payment>
export type DeliveryInput = Editable<Delivery>

export interface Snapshot {
  customers: Customer[]
  orders: Order[]
  products: Product[]
  payments: Payment[]
  deliveries: Delivery[]
  delivery_items: DeliveryItem[]
}

/** Tablas que se editan directamente. Los productos de cada entrega se guardan con `saveDelivery`. */
export type TableName = Exclude<keyof Snapshot, 'delivery_items'>

export interface TableRow {
  customers: Customer
  orders: Order
  products: Product
  payments: Payment
  deliveries: Delivery
}

export interface TableInput {
  customers: CustomerInput
  orders: OrderInput
  products: ProductInput
  payments: PaymentInput
  deliveries: DeliveryInput
}
