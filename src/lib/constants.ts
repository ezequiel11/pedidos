import {
  Baby,
  Dumbbell,
  Footprints,
  Gem,
  Glasses,
  Lamp,
  Moon,
  Package,
  Palette,
  PawPrint,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import type { PaymentMethod, PaymentStatus, ProductDeliveryStatus, ProductStatus } from '../types'

export interface StatusMeta {
  label: string
  /** Clases de Tailwind para la insignia (fondo + texto + borde). */
  badge: string
  /** Color sólido para puntos y barras. */
  dot: string
}

export const PRODUCT_STATUSES: ProductStatus[] = [
  'pending_purchase',
  'ordered',
  'in_transit',
  'received',
  'ready',
  'delivered',
]

export const PRODUCT_STATUS_META: Record<ProductStatus, StatusMeta> = {
  pending_purchase: {
    label: 'Pendiente de compra',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-400',
  },
  ordered: {
    label: 'Pedido en SHEIN',
    badge: 'bg-sky-50 text-sky-800 ring-sky-200',
    dot: 'bg-sky-500',
  },
  in_transit: {
    label: 'En tránsito',
    badge: 'bg-violet-50 text-violet-800 ring-violet-200',
    dot: 'bg-violet-500',
  },
  received: {
    label: 'Recibido',
    badge: 'bg-teal-50 text-teal-800 ring-teal-200',
    dot: 'bg-teal-500',
  },
  ready: {
    label: 'Listo para entrega',
    badge: 'bg-brand-50 text-brand-800 ring-brand-200',
    dot: 'bg-brand-500',
  },
  delivered: {
    label: 'Entregado',
    badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    dot: 'bg-emerald-500',
  },
}

export const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'partial', 'paid']

export const PAYMENT_STATUS_META: Record<PaymentStatus, StatusMeta> = {
  pending: { label: 'Pendiente', badge: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
  partial: { label: 'Pago parcial', badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-400' },
  paid: { label: 'Pagado', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500' },
}

export const DELIVERY_STATUSES: ProductDeliveryStatus[] = ['unscheduled', 'scheduled', 'delivered']

export const DELIVERY_STATUS_META: Record<ProductDeliveryStatus, StatusMeta> = {
  unscheduled: { label: 'Sin programar', badge: 'bg-zinc-100 text-zinc-700 ring-zinc-200', dot: 'bg-zinc-400' },
  scheduled: { label: 'Entrega programada', badge: 'bg-blue-50 text-blue-800 ring-blue-200', dot: 'bg-blue-500' },
  delivered: { label: 'Entregado', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500' },
}

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'transfer', 'deposit', 'card', 'other']

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  deposit: 'Depósito / OXXO',
  card: 'Tarjeta',
  other: 'Otro',
}

export interface CategoryMeta {
  name: string
  icon: LucideIcon
}

export const CATEGORIES: CategoryMeta[] = [
  { name: 'Ropa de mujer', icon: Shirt },
  { name: 'Vestidos', icon: Sparkles },
  { name: 'Ropa de hombre', icon: Shirt },
  { name: 'Niñas, niños y bebés', icon: Baby },
  { name: 'Calzado', icon: Footprints },
  { name: 'Bolsas y mochilas', icon: ShoppingBag },
  { name: 'Accesorios', icon: Glasses },
  { name: 'Joyería y relojes', icon: Gem },
  { name: 'Belleza y cuidado personal', icon: Palette },
  { name: 'Ropa deportiva', icon: Dumbbell },
  { name: 'Trajes de baño', icon: Sun },
  { name: 'Pijamas y lencería', icon: Moon },
  { name: 'Hogar y decoración', icon: Lamp },
  { name: 'Celulares y electrónica', icon: Smartphone },
  { name: 'Mascotas', icon: PawPrint },
  { name: 'Otro', icon: Package },
]

export function categoryIcon(category: string | null | undefined): LucideIcon {
  return CATEGORIES.find((c) => c.name === category)?.icon ?? Package
}

export const SIZE_SUGGESTIONS = ['XS', 'S', 'M', 'L', 'XL', '2XL', 'Unitalla']

/** Estados en los que el producto ya está en manos de la vendedora y puede entregarse. */
export const DELIVERABLE_STATUSES: ProductStatus[] = ['received', 'ready']

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024
export const STORAGE_BUCKET = 'product-images'
