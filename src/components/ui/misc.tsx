import type { ReactNode } from 'react'
import { LoaderCircle, Search, X, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'
import { initials } from '../../lib/format'
import { cardClass, inputClass } from './styles'

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-5 animate-spin text-zinc-400', className)} aria-label="Cargando" />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-zinc-200/70', className)} aria-hidden />
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn(cardClass, className)}>{children}</div>
}

export function SectionTitle({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-base font-semibold tracking-tight text-zinc-900">{title}</h2>
      {action}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
        <Icon className="size-7" aria-hidden />
      </div>
      <h3 className="text-base font-semibold text-zinc-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-zinc-500">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

const AVATAR_COLORS = [
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-800',
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-800',
  'bg-brand-100 text-brand-800',
  'bg-teal-100 text-teal-800',
  'bg-orange-100 text-orange-800',
]

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold',
        AVATAR_COLORS[hash % AVATAR_COLORS.length],
        size === 'sm' && 'size-8 text-xs',
        size === 'md' && 'size-10 text-sm',
        size === 'lg' && 'size-14 text-lg',
        className,
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Buscar…',
  className,
  autoFocus,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
}) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        className={cn(inputClass, 'pr-9 pl-10 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpiar búsqueda"
          className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

export interface SegmentOption<T extends string> {
  value: T
  label: string
  count?: number
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  label,
}: {
  value: T
  options: SegmentOption<T>[]
  onChange: (value: T) => void
  className?: string
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className={cn('inline-flex rounded-xl bg-zinc-100 p-1', className)}>
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium whitespace-nowrap transition-all sm:px-3',
              active ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-800',
            )}
          >
            {opt.label}
            {opt.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  active ? 'bg-brand-100 text-brand-700' : 'bg-zinc-200 text-zinc-600',
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Fila etiqueta / valor para fichas de detalle. */
export function InfoRow({ icon: Icon, label, children }: { icon?: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-zinc-400" aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className="text-xs text-zinc-500">{label}</div>
        <div className="text-sm break-words text-zinc-900">{children}</div>
      </div>
    </div>
  )
}

/** Resumen de dinero pequeño (etiqueta arriba, monto abajo). */
export function MoneyStat({
  label,
  value,
  tone = 'default',
  className,
}: {
  label: string
  value: string
  tone?: 'default' | 'positive' | 'negative' | 'muted'
  className?: string
}) {
  return (
    <div className={cn('min-w-0 rounded-xl bg-zinc-50 px-3 py-2.5', className)}>
      <div className="truncate text-xs text-zinc-500">{label}</div>
      <div
        className={cn(
          'truncate text-sm font-semibold tabular-nums',
          tone === 'positive' && 'text-emerald-700',
          tone === 'negative' && 'text-rose-600',
          tone === 'muted' && 'text-zinc-500',
          tone === 'default' && 'text-zinc-900',
        )}
      >
        {value}
      </div>
    </div>
  )
}
