// Mensajes prellenados para WhatsApp.

import type { Customer, Delivery, Product } from '../types'
import { capitalize, firstName, formatDateLong, formatMoney, formatTime, normalizeWhatsAppNumber } from './format'

export function whatsappUrl(phone: string | null | undefined, message: string): string | null {
  const number = normalizeWhatsAppNumber(phone)
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export function customerWhatsApp(customer: Pick<Customer, 'whatsapp' | 'phone'>): string | null {
  return customer.whatsapp || customer.phone
}

function productLine(p: Pick<Product, 'name' | 'size' | 'color' | 'quantity'>): string {
  const details = [p.size, p.color].filter(Boolean).join(', ')
  return `• ${p.name}${details ? ` (${details})` : ''}${p.quantity > 1 ? ` ×${p.quantity}` : ''}`
}

interface Money {
  total: number
  paid: number
  balance: number
}

function moneyLines({ total, paid, balance }: Money): string[] {
  if (total <= 0) return []
  if (balance <= 0) return [`💰 Total: ${formatMoney(total)}`, '✅ ¡Ya está pagado! Muchas gracias.']
  const lines = [`💰 Total: ${formatMoney(total)}`]
  if (paid > 0) lines.push(`✅ Pagado: ${formatMoney(paid)}`)
  lines.push(`💵 Saldo pendiente: ${formatMoney(balance)}`)
  return lines
}

export function deliveryMessage(
  customer: Pick<Customer, 'name'>,
  delivery: Pick<Delivery, 'location' | 'scheduled_date' | 'scheduled_time'>,
  products: Pick<Product, 'name' | 'size' | 'color' | 'quantity'>[],
  money: Money,
): string {
  const when = delivery.scheduled_date
    ? `${capitalize(formatDateLong(delivery.scheduled_date))}${delivery.scheduled_time ? ` · ${formatTime(delivery.scheduled_time)}` : ''}`
    : 'Por confirmar'
  return [
    `¡Hola, ${firstName(customer.name)}! 👋`,
    'Tus productos de SHEIN están listos para entregarse 🛍️',
    '',
    ...products.map(productLine),
    '',
    `📍 Lugar: ${delivery.location?.trim() || 'Por confirmar'}`,
    `📅 Fecha: ${when}`,
    ...(money.total > 0 ? ['', ...moneyLines(money)] : []),
    '',
    '¿Me confirmas, por favor? ¡Gracias! 😊',
  ].join('\n')
}

export function readyMessage(
  customer: Pick<Customer, 'name'>,
  products: Pick<Product, 'name' | 'size' | 'color' | 'quantity'>[],
  money: Money,
): string {
  return [
    `¡Hola, ${firstName(customer.name)}! 👋`,
    'Ya llegaron tus productos de SHEIN 🎉',
    '',
    ...products.map(productLine),
    ...(money.total > 0 ? ['', ...moneyLines(money)] : []),
    '',
    '¿Qué día y lugar te queda bien para la entrega?',
  ].join('\n')
}

export function balanceMessage(customer: Pick<Customer, 'name'>, money: Money): string {
  return [
    `¡Hola, ${firstName(customer.name)}! 👋`,
    'Te comparto tu estado de cuenta de tus pedidos de SHEIN:',
    '',
    ...moneyLines(money),
    '',
    money.balance > 0
      ? 'Puedes pagar en efectivo o por transferencia. ¡Muchas gracias! 😊'
      : '¡Gracias por tu preferencia! 😊',
  ].join('\n')
}
