import { useId } from 'react'
import { Link } from 'react-router'
import { cn } from '../../lib/utils'

export function LogoMark({ className }: { className?: string }) {
  // Id único: si dos logos comparten id y uno está oculto, el degradado podría no pintarse.
  const gradientId = `logo-bag-${useId().replace(/:/g, '')}`
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="1" stopColor="#db2777" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#18181b" />
      <path
        d="M17 23h30a2 2 0 0 1 2 2.1l-1.6 23.2A4 4 0 0 1 43.4 52H20.6a4 4 0 0 1-4-3.7L15 25.1A2 2 0 0 1 17 23z"
        fill={`url(#${gradientId})`}
      />
      <path d="M25 31v-9a7 7 0 0 1 14 0v9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="25" cy="31" r="2.2" fill="#fff" />
      <circle cx="39" cy="31" r="2.2" fill="#fff" />
    </svg>
  )
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-xl" aria-label="Pedidos SHEIN, ir al inicio">
      <LogoMark className={compact ? 'size-8' : 'size-9'} />
      <span className="leading-tight">
        <span className="block text-[15px] font-bold tracking-tight text-zinc-900">Pedidos</span>
        <span className="block text-[11px] font-semibold tracking-[0.14em] text-brand-600 uppercase">SHEIN</span>
      </span>
    </Link>
  )
}
