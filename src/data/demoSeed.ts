// Datos de ejemplo realistas para el modo demostración.
// Las fechas se generan relativas a "hoy" para que la demo siempre se vea actual.

import type { Customer, Delivery, DeliveryItem, Order, Payment, PaymentMethod, Product, ProductStatus, Snapshot } from '../types'
import { addDaysISO, todayISO } from '../lib/format'
import { uid } from '../lib/utils'
import { seedImagePath, type Silhouette } from './demoImages'

export function createDemoSnapshot(today: string = todayISO()): Snapshot {
  const day = (offset: number) => addDaysISO(today, offset)
  const stamp = (offset: number, hour = 12) => `${day(offset)}T${String(hour).padStart(2, '0')}:00:00.000Z`

  // ── Clientes ──
  const customer = (
    offset: number,
    name: string,
    phone: string,
    address: string | null,
    meeting: string | null,
    notes: string | null = null,
  ): Customer => ({
    id: uid(),
    name,
    phone,
    whatsapp: phone,
    address,
    meeting_point: meeting,
    notes,
    created_at: stamp(offset, 10),
    updated_at: stamp(offset, 10),
  })

  const maria = customer(
    -60,
    'María Fernanda López',
    '33 1234 5678',
    'Av. Patria 1520, Jardines Universidad, Zapopan, Jal.',
    'Plaza Galerías, entrada de Liverpool',
    'Prefiere entregas después de las 6 p. m.',
  )
  const ana = customer(
    -58,
    'Ana Sofía Ramírez',
    '33 2345 6789',
    'Calle Morelos 245, Centro, Guadalajara, Jal.',
    'Estación Juárez (Línea 1), salida norte',
  )
  const daniela = customer(
    -50,
    'Daniela Hernández',
    '33 3456 7890',
    'Av. Vallarta 3300, Vallarta Poniente, Guadalajara, Jal.',
    'Andares, estacionamiento de Palacio de Hierro',
  )
  const valeria = customer(-45, 'Valeria Castillo', '33 4567 8901', null, 'OXXO de Av. México y Américas')
  const lupita = customer(
    -44,
    'Lupita Martínez',
    '33 5678 9012',
    'Calle Hidalgo 88, Santa Tere, Guadalajara, Jal.',
    'Hospital Real San José, recepción',
    'Trabaja en turno matutino.',
  )
  const karla = customer(-40, 'Karla Jiménez', '33 6789 0123', 'Privada Los Pinos 18, Tlaquepaque, Jal.', null)
  const ximena = customer(-30, 'Ximena Torres', '33 7890 1234', null, 'Plaza del Sol, frente a Starbucks')
  const roberto = customer(-39, 'Roberto Sánchez', '33 8901 2345', null, 'Torre Chapultepec, recepción')

  // ── Pedidos ──
  const order = (num: number, ref: string, purchase: number, eta: number, shipping: number, notes: string | null): Order => ({
    id: uid(),
    order_number: `P-${String(num).padStart(4, '0')}`,
    shein_reference: ref,
    purchase_date: day(purchase),
    estimated_arrival_date: day(eta),
    shipping_cost: shipping,
    notes,
    created_at: stamp(purchase, 20),
    updated_at: stamp(purchase, 20),
  })

  const o1 = order(1, 'GSU1N82K7QX00A1', -38, -24, 0, 'Envío gratis por compra mayor a $899.')
  const o2 = order(2, 'GSU1P93L8RY01B2', -20, -6, 149, null)
  const o3 = order(3, 'GSU1Q04M9SZ02C3', -9, 4, 99, 'Paquete con número de guía de Estafeta.')
  const o4 = order(4, 'GSU1R15N0TA03D4', -2, 12, 0, 'Se usó cupón de 15% de descuento.')

  // ── Entregas ──
  const delivery = (
    c: Customer,
    location: string,
    scheduled: number,
    time: string | null,
    delivered: number | null,
    notes: string | null = null,
  ): Delivery => ({
    id: uid(),
    customer_id: c.id,
    location,
    scheduled_date: day(scheduled),
    scheduled_time: time,
    delivered_date: delivered === null ? null : day(delivered),
    notes,
    created_at: stamp(scheduled - 2, 9),
    updated_at: stamp(delivered ?? scheduled - 2, 9),
  })

  const d1 = delivery(maria, 'Plaza Galerías, entrada de Liverpool', -23, '18:00', -23)
  const d2 = delivery(ana, 'Estación Juárez (Línea 1), salida norte', -22, '14:30', -22)
  const d3 = delivery(roberto, 'Torre Chapultepec, recepción', -23, '13:00', -23)
  const d4 = delivery(maria, 'Plaza Galerías, entrada de Liverpool', 1, '18:30', null, 'Lleva cambio de $500.')
  const d5 = delivery(daniela, 'Andares, estacionamiento de Palacio de Hierro', 3, '13:00', null)

  // ── Productos ──
  const deliveryItems: DeliveryItem[] = []
  const product = (
    o: Order | null,
    c: Customer,
    name: string,
    category: string,
    size: string,
    color: string,
    hex: string,
    silhouette: Silhouette,
    quantity: number,
    cost: number,
    price: number,
    status: ProductStatus,
    d: Delivery | null = null,
    url: string | null = null,
  ): Product => {
    const orderDate = o ? o.purchase_date : day(-1)
    const id = uid()
    if (d) deliveryItems.push({ id: uid(), delivery_id: d.id, product_id: id, created_at: d.created_at })
    return {
      id,
      order_id: o?.id ?? null,
      customer_id: c.id,
      name,
      image_path: seedImagePath(silhouette, hex),
      shein_url: url,
      category,
      size,
      color,
      quantity,
      unit_cost: cost,
      unit_price: price,
      order_date: orderDate,
      status,
      notes: null,
      created_at: `${orderDate}T15:00:00.000Z`,
      updated_at: `${orderDate}T15:00:00.000Z`,
    }
  }

  const products: Product[] = [
    // Pedido 1 — entregado
    product(o1, maria, 'Blusa satinada manga larga', 'Ropa de mujer', 'M', 'Champagne', '#e8d3b0', 'top', 1, 189, 290, 'delivered', d1),
    product(o1, maria, 'Set de aretes dorados (6 pares)', 'Joyería y relojes', 'Unitalla', 'Dorado', '#d4af37', 'earrings', 2, 79, 130, 'delivered', d1),
    product(o1, ana, 'Vestido midi floral con tirantes', 'Vestidos', 'S', 'Verde salvia', '#9caf88', 'dress', 1, 312, 480, 'delivered', d2),
    product(o1, ana, 'Lentes de sol cat eye', 'Accesorios', 'Unitalla', 'Carey', '#8b5a2b', 'glasses', 1, 65, 120, 'delivered', d2),
    product(o1, roberto, 'Camisa casual de lino', 'Ropa de hombre', 'L', 'Beige', '#d9c7a7', 'top', 1, 260, 400, 'delivered', d3),
    // Pedido 2 — recibido / listo
    product(o2, maria, 'Jeans mom fit tiro alto', 'Ropa de mujer', '28', 'Azul claro', '#9ec5e8', 'pants', 1, 285, 430, 'ready', d4),
    product(o2, maria, 'Bolsa de hombro acolchada', 'Bolsas y mochilas', 'Unitalla', 'Negro', '#27272a', 'bag', 1, 210, 340, 'ready', d4),
    product(o2, daniela, 'Tenis blancos con plataforma', 'Calzado', '24.5', 'Blanco', '#f4f4f5', 'sneaker', 1, 365, 560, 'ready', d5),
    product(o2, valeria, 'Pijama de satín 2 piezas', 'Pijamas y lencería', 'M', 'Rosa palo', '#f4c2c2', 'top', 1, 245, 380, 'received'),
    product(o2, valeria, 'Kit de brochas de maquillaje (12 pzs)', 'Belleza y cuidado personal', 'Unitalla', 'Rosa', '#f9a8d4', 'brushes', 1, 145, 230, 'received'),
    product(o2, lupita, 'Organizador de maquillaje acrílico', 'Hogar y decoración', 'Unitalla', 'Transparente', '#d4d4d8', 'box', 1, 180, 290, 'ready'),
    product(o2, karla, 'Collar ajustable para perro', 'Mascotas', 'M', 'Azul', '#3b82f6', 'collar', 1, 75, 130, 'received'),
    // Pedido 3 — en tránsito
    product(o3, ana, 'Sudadera oversize con capucha', 'Ropa de mujer', 'L', 'Gris jaspe', '#a1a1aa', 'hoodie', 1, 298, 450, 'in_transit'),
    product(o3, daniela, 'Traje de baño de una pieza', 'Trajes de baño', 'M', 'Negro', '#27272a', 'swimsuit', 1, 230, 360, 'in_transit'),
    product(o3, ximena, 'Botas a media pantorrilla', 'Calzado', '25', 'Café', '#7c4a2d', 'boot', 1, 520, 780, 'in_transit'),
    product(o3, ximena, 'Falda plisada midi', 'Ropa de mujer', 'S', 'Negro', '#3f3f46', 'skirt', 1, 199, 320, 'in_transit'),
    product(o3, lupita, 'Conjunto deportivo leggings y top', 'Ropa deportiva', 'S', 'Lila', '#c4b5fd', 'top', 1, 275, 420, 'in_transit'),
    // Pedido 4 — pedido en SHEIN
    product(o4, maria, 'Cárdigan tejido de punto', 'Ropa de mujer', 'M', 'Crema', '#f3e8d0', 'hoodie', 1, 255, 390, 'ordered'),
    product(o4, karla, 'Funda para iPhone 15 con brillos', 'Celulares y electrónica', 'Unitalla', 'Plateado', '#cbd5e1', 'phone', 1, 59, 110, 'ordered'),
    product(o4, roberto, 'Gorro tejido', 'Accesorios', 'Unitalla', 'Vino', '#881337', 'beanie', 2, 69, 120, 'ordered'),
    product(o4, lupita, 'Vestido infantil de tul', 'Niñas, niños y bebés', '6 años', 'Rosa', '#f9a8d4', 'dress', 1, 199, 320, 'ordered'),
    // Sin pedido — pendientes de compra
    product(null, ximena, 'Chamarra de mezclilla oversize', 'Ropa de mujer', 'M', 'Azul mezclilla', '#60a5fa', 'hoodie', 1, 420, 630, 'pending_purchase'),
    product(null, daniela, 'Bolsa tote de lona', 'Bolsas y mochilas', 'Unitalla', 'Beige', '#d9c7a7', 'bag', 1, 160, 260, 'pending_purchase'),
  ]

  const tenis = products.find((p) => p.name.startsWith('Tenis blancos'))!

  // ── Pagos ──
  const payment = (
    c: Customer,
    amount: number,
    offset: number,
    method: PaymentMethod,
    notes: string | null = null,
    productId: string | null = null,
  ): Payment => ({
    id: uid(),
    customer_id: c.id,
    product_id: productId,
    amount,
    payment_date: day(offset),
    method,
    notes,
    created_at: stamp(offset, 17),
    updated_at: stamp(offset, 17),
  })

  const payments: Payment[] = [
    payment(maria, 550, -30, 'transfer', 'Pago completo del primer pedido'),
    payment(maria, 400, -18, 'cash', 'Anticipo'),
    payment(ana, 300, -36, 'deposit', 'Anticipo en OXXO'),
    payment(ana, 300, -22, 'cash', 'Liquidó al entregar'),
    payment(ana, 200, -8, 'transfer', 'Anticipo de la sudadera'),
    payment(roberto, 400, -23, 'cash'),
    payment(daniela, 560, -5, 'transfer', null, tenis.id),
    payment(valeria, 300, -15, 'transfer', 'Anticipo'),
    payment(karla, 240, -2, 'cash'),
    payment(ximena, 500, -8, 'transfer', 'Anticipo de las botas'),
  ]

  return {
    customers: [maria, ana, daniela, valeria, lupita, karla, ximena, roberto],
    orders: [o1, o2, o3, o4],
    products,
    payments,
    deliveries: [d1, d2, d3, d4, d5],
    delivery_items: deliveryItems,
  }
}
