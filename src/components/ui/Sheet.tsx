import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { IconButton } from './Button'
import { useOverlayLayer } from './overlay'

interface SheetProps {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  headerActions?: ReactNode
  /** Ancho en escritorio. */
  size?: 'md' | 'lg'
}

/**
 * Panel para agregar/editar/ver registros.
 * Celular: hoja que sube desde abajo. Escritorio: panel lateral derecho.
 */
export function Sheet({ title, description, onClose, children, footer, headerActions, size = 'md' }: SheetProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  useOverlayLayer(onClose)

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end">
      <div className="absolute inset-0 animate-fade-in bg-zinc-950/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[94dvh] w-full min-w-0 animate-sheet-up flex-col rounded-t-3xl bg-white shadow-2xl outline-none',
          'sm:max-h-none sm:h-dvh sm:animate-sheet-left sm:rounded-none sm:rounded-l-3xl',
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg',
        )}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-zinc-200 sm:hidden" aria-hidden />
        <header className="flex shrink-0 items-start gap-3 border-b border-zinc-100 px-5 pt-3 pb-4 sm:px-6 sm:pt-6">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-lg font-semibold tracking-tight text-zinc-900">
              {title}
            </h2>
            {description && <div className="mt-0.5 text-sm text-zinc-500">{description}</div>}
          </div>
          {headerActions}
          <IconButton label="Cerrar" onClick={onClose} className="-mr-2">
            <X className="size-5" />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <footer className="shrink-0 border-t border-zinc-100 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}
