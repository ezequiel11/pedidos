import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface FilterOption {
  value: string
  label: string
}

/** Filtro compacto tipo "píldora" (select nativo, cómodo en celular). */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
}: {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  allLabel: string
}) {
  const active = value !== ''
  return (
    <div className="relative shrink-0">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'h-9 appearance-none rounded-full border py-0 pr-8 pl-3.5 text-sm font-medium transition-colors focus:ring-4 focus:ring-brand-100 focus:outline-none',
          active
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300',
        )}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className={cn(
          'pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2',
          active ? 'text-white' : 'text-zinc-400',
        )}
        aria-hidden
      />
    </div>
  )
}
