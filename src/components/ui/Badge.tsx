import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { PaymentStatus, ProductDeliveryStatus, ProductStatus } from '../../types'
import {
  DELIVERY_STATUS_META,
  PAYMENT_STATUS_META,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_META,
  type StatusMeta,
} from '../../lib/constants'
import { cn } from '../../lib/utils'

export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        className,
      )}
    >
      {children}
    </span>
  )
}

function MetaBadge({ meta, className }: { meta: StatusMeta; className?: string }) {
  return (
    <Badge className={cn(meta.badge, className)}>
      <span className={cn('size-1.5 shrink-0 rounded-full', meta.dot)} aria-hidden />
      {meta.label}
    </Badge>
  )
}

export function ProductStatusBadge({ status, className }: { status: ProductStatus; className?: string }) {
  return <MetaBadge meta={PRODUCT_STATUS_META[status]} className={className} />
}

export function PaymentStatusBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  return <MetaBadge meta={PAYMENT_STATUS_META[status]} className={className} />
}

export function DeliveryStatusBadge({ status, className }: { status: ProductDeliveryStatus; className?: string }) {
  return <MetaBadge meta={DELIVERY_STATUS_META[status]} className={className} />
}

/** Insignia de estado que también funciona como selector (select nativo, ideal en celular). */
export function ProductStatusSelect({
  status,
  onChange,
  disabled,
  label = 'Cambiar estado del producto',
}: {
  status: ProductStatus
  onChange: (status: ProductStatus) => void
  disabled?: boolean
  label?: string
}) {
  const meta = PRODUCT_STATUS_META[status]
  return (
    <label
      className={cn(
        'relative inline-flex max-w-full items-center gap-1.5 rounded-full py-0.5 pr-6 pl-2.5 text-xs font-medium ring-1 ring-inset',
        'transition-shadow focus-within:ring-2 hover:shadow-sm',
        meta.badge,
        disabled && 'opacity-60',
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', meta.dot)} aria-hidden />
      <span className="truncate">{meta.label}</span>
      <ChevronDown className="absolute right-1.5 size-3.5 opacity-60" aria-hidden />
      <select
        aria-label={label}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={status}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as ProductStatus)}
      >
        {PRODUCT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {PRODUCT_STATUS_META[s].label}
          </option>
        ))}
      </select>
    </label>
  )
}
