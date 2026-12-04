// Exportación a CSV (se abre en Excel / Google Sheets).

import type { Customer, Delivery, Order, Payment, Product } from '../types'
import type { Derived } from '../lib/calc'
import {
  DELIVERY_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  PRODUCT_STATUS_META,
} from '../lib/constants'
import { downloadCsv, toCsv } from '../lib/csv'
import { todayISO } from '../lib/format'

const file = (name: string) => `${name}-${todayISO()}.csv`

export function exportProducts(products: Product[], d: Derived) {
  const csv = toCsv(products, [
    { header: 'Producto', value: (p) => p.name },
    { header: 'Cliente', value: (p) => d.customersById.get(p.customer_id)?.name },
    { header: 'Pedido', value: (p) => (p.order_id ? d.ordersById.get(p.order_id)?.order_number : '') },
    { header: 'Referencia SHEIN', value: (p) => (p.order_id ? d.ordersById.get(p.order_id)?.shein_reference : '') },
    { header: 'Categoría', value: (p) => p.category },
    { header: 'Talla', value: (p) => p.size },
    { header: 'Color', value: (p) => p.color },
    { header: 'Cantidad', value: (p) => p.quantity },
    { header: 'Costo unitario (MXN)', value: (p) => p.unit_cost },
    { header: 'Precio unitario (MXN)', value: (p) => p.unit_price },
    { header: 'Costo total (MXN)', value: (p) => d.productInfo.get(p.id)?.totalCost },
    { header: 'Venta total (MXN)', value: (p) => d.productInfo.get(p.id)?.totalPrice },
    { header: 'Ganancia estimada (MXN)', value: (p) => d.productInfo.get(p.id)?.profit },
    { header: 'Pagado (MXN)', value: (p) => d.productInfo.get(p.id)?.paid },
    { header: 'Saldo (MXN)', value: (p) => d.productInfo.get(p.id)?.balance },
    { header: 'Estado del producto', value: (p) => PRODUCT_STATUS_META[p.status].label },
    { header: 'Estado de pago', value: (p) => PAYMENT_STATUS_META[d.productInfo.get(p.id)?.paymentStatus ?? 'pending'].label },
    { header: 'Estado de entrega', value: (p) => DELIVERY_STATUS_META[d.productInfo.get(p.id)?.deliveryStatus ?? 'unscheduled'].label },
    { header: 'Fecha de pedido', value: (p) => p.order_date },
    { header: 'Enlace SHEIN', value: (p) => p.shein_url },
    { header: 'Notas', value: (p) => p.notes },
  ])
  downloadCsv(file('productos'), csv)
}

export function exportOrders(orders: Order[], d: Derived) {
  const csv = toCsv(orders, [
    { header: 'Número de pedido', value: (o) => o.order_number },
    { header: 'Referencia SHEIN', value: (o) => o.shein_reference },
    { header: 'Fecha de compra', value: (o) => o.purchase_date },
    { header: 'Llegada estimada', value: (o) => o.estimated_arrival_date },
    { header: 'Productos', value: (o) => d.orderInfo.get(o.id)?.productCount },
    { header: 'Piezas', value: (o) => d.orderInfo.get(o.id)?.units },
    { header: 'Clientes', value: (o) => d.orderInfo.get(o.id)?.customerCount },
    { header: 'Costo de productos (MXN)', value: (o) => d.orderInfo.get(o.id)?.productsCost },
    { header: 'Envío (MXN)', value: (o) => o.shipping_cost },
    { header: 'Inversión total (MXN)', value: (o) => d.orderInfo.get(o.id)?.investment },
    { header: 'Venta total (MXN)', value: (o) => d.orderInfo.get(o.id)?.totalPrice },
    { header: 'Ganancia estimada (MXN)', value: (o) => d.orderInfo.get(o.id)?.profit },
    { header: 'Cobrado (MXN)', value: (o) => d.orderInfo.get(o.id)?.collected },
    { header: 'Por cobrar (MXN)', value: (o) => d.orderInfo.get(o.id)?.balance },
    { header: 'Notas', value: (o) => o.notes },
  ])
  downloadCsv(file('pedidos'), csv)
}

export function exportCustomers(customers: Customer[], d: Derived) {
  const csv = toCsv(customers, [
    { header: 'Cliente', value: (c) => c.name },
    { header: 'Teléfono', value: (c) => c.phone },
    { header: 'WhatsApp', value: (c) => c.whatsapp },
    { header: 'Dirección de entrega', value: (c) => c.address },
    { header: 'Punto de encuentro', value: (c) => c.meeting_point },
    { header: 'Productos', value: (c) => d.customerInfo.get(c.id)?.productCount },
    { header: 'Total comprado (MXN)', value: (c) => d.customerInfo.get(c.id)?.totalPrice },
    { header: 'Pagado (MXN)', value: (c) => d.customerInfo.get(c.id)?.totalPaid },
    { header: 'Saldo pendiente (MXN)', value: (c) => d.customerInfo.get(c.id)?.balance },
    { header: 'Saldo a favor (MXN)', value: (c) => d.customerInfo.get(c.id)?.credit },
    {
      header: 'Estado de pago',
      value: (c) => {
        const s = d.customerInfo.get(c.id)?.paymentStatus
        return s ? PAYMENT_STATUS_META[s].label : 'Sin compras'
      },
    },
    { header: 'Notas', value: (c) => c.notes },
  ])
  downloadCsv(file('clientes'), csv)
}

export function exportPayments(payments: Payment[], d: Derived) {
  const csv = toCsv(payments, [
    { header: 'Fecha', value: (p) => p.payment_date },
    { header: 'Cliente', value: (p) => d.customersById.get(p.customer_id)?.name },
    { header: 'Monto (MXN)', value: (p) => p.amount },
    { header: 'Método', value: (p) => PAYMENT_METHOD_LABEL[p.method] },
    { header: 'Aplicado a', value: (p) => (p.product_id ? d.productsById.get(p.product_id)?.name : 'Saldo general') },
    { header: 'Notas', value: (p) => p.notes },
  ])
  downloadCsv(file('pagos'), csv)
}

export function exportDeliveries(deliveries: Delivery[], d: Derived) {
  const csv = toCsv(deliveries, [
    { header: 'Cliente', value: (x) => d.customersById.get(x.customer_id)?.name },
    { header: 'Estado', value: (x) => (x.delivered_date ? 'Entregada' : 'Programada') },
    { header: 'Lugar', value: (x) => x.location },
    { header: 'Fecha programada', value: (x) => x.scheduled_date },
    { header: 'Hora', value: (x) => x.scheduled_time },
    { header: 'Fecha de entrega', value: (x) => x.delivered_date },
    {
      header: 'Productos',
      value: (x) => (d.productsByDelivery.get(x.id) ?? []).map((p) => `${p.name} ×${p.quantity}`).join('; '),
    },
    { header: 'Total (MXN)', value: (x) => d.deliveryInfo.get(x.id)?.totalPrice },
    { header: 'Saldo por cobrar (MXN)', value: (x) => d.deliveryInfo.get(x.id)?.balance },
    { header: 'Notas', value: (x) => x.notes },
  ])
  downloadCsv(file('entregas'), csv)
}
