import { useId, type ComponentProps, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/utils'
import { inputClass } from './styles'

interface FieldProps {
  label: string
  /** id del control; si no se da, se genera. */
  htmlFor?: string
  hint?: ReactNode
  error?: string | null
  required?: boolean
  className?: string
  children: (id: string, describedBy: string | undefined) => ReactNode
}

/** Etiqueta + control + ayuda/error con accesibilidad correcta. */
export function Field({ label, htmlFor, hint, error, required, className, children }: FieldProps) {
  const autoId = useId()
  const id = htmlFor ?? autoId
  const hintId = `${id}-hint`
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-0.5 text-brand-600">*</span>}
      </label>
      {children(id, error || hint ? hintId : undefined)}
      {error ? (
        <p id={hintId} className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(inputClass, className)} {...rest} />
}

export function Textarea({ className, rows = 3, ...rest }: ComponentProps<'textarea'>) {
  return <textarea rows={rows} className={cn(inputClass, 'resize-y', className)} {...rest} />
}

export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select className={cn(inputClass, 'appearance-none pr-10', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
    </div>
  )
}

/** Campo de dinero con prefijo "$" y teclado decimal en el celular. */
export function MoneyInput({ className, ...rest }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-zinc-400">$</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={cn(inputClass, 'pl-7 tabular-nums', className)}
        {...rest}
      />
    </div>
  )
}
