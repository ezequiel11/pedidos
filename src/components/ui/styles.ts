import { cn } from '../../lib/utils'

export type ButtonVariant = 'primary' | 'brand' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'whatsapp'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-zinc-900 text-white shadow-sm hover:bg-zinc-800 active:bg-zinc-950',
  brand: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800',
  secondary: 'bg-white text-zinc-800 shadow-xs ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50 active:bg-zinc-100',
  ghost: 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 active:bg-zinc-200/70',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700 active:bg-rose-800',
  'danger-soft': 'text-rose-600 hover:bg-rose-50 active:bg-rose-100',
  whatsapp: 'bg-whatsapp text-white shadow-sm hover:bg-whatsapp-dark',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-sm',
  md: 'h-11 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-2xl px-5 text-base',
  icon: 'size-10 rounded-xl',
  'icon-sm': 'size-8 rounded-lg',
}

/**
 * Clases de botón. `block` = ancho completo: ocupa todo el ancho disponible y,
 * en una fila con otros botones, se encoge para repartirse el espacio
 * (`min-w-0` deja que baje de su ancho de texto; el texto va en
 * `blockLabelClass` y pasa a dos líneas si no cabe, sin salirse).
 * Sin `block` conserva su tamaño natural y nunca se aplasta (`shrink-0`).
 * Ojo: `w-full` + `shrink-0` en una fila hace que cada botón mida el 100 % y
 * el segundo quede fuera de la pantalla.
 */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
  block = false,
): string {
  return cn(
    'inline-flex select-none items-center justify-center font-semibold whitespace-nowrap transition-colors',
    block ? 'w-full min-w-0 shrink' : 'shrink-0',
    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200',
    'disabled:pointer-events-none disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    className,
  )
}

/** Texto de un botón `block`: en pantallas muy angostas se acomoda en dos líneas dentro del botón. */
export const blockLabelClass = 'min-w-0 text-center leading-tight whitespace-normal'

export const inputClass = cn(
  'block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-base text-zinc-900 shadow-xs sm:text-sm',
  'placeholder:text-zinc-400 transition-shadow',
  'focus:border-zinc-400 focus:outline-none focus:ring-4 focus:ring-brand-100',
  'disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-500',
  'aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:ring-rose-100',
)

export const cardClass = 'rounded-2xl border border-zinc-200/80 bg-white shadow-xs'
