import { useCallback, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { toUserMessage } from '../../lib/errors'
import { cn } from '../../lib/utils'
import { Button } from '../ui/Button'
import { useOverlayLayer } from '../ui/overlay'
import { FeedbackContext, type ConfirmOptions, type FeedbackContextValue } from './context'

interface Toast {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const push = useCallback(
    (type: Toast['type'], message: string) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-2), { id, type, message }])
      setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500)
    },
    [dismiss],
  )

  const toast = useMemo(
    () => ({
      success: (m: string) => push('success', m),
      error: (m: string) => push('error', m),
      info: (m: string) => push('info', m),
    }),
    [push],
  )

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  )

  const value = useMemo<FeedbackContextValue>(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {pending && (
        <ConfirmDialog
          options={pending}
          onDone={(result) => {
            pending.resolve(result)
            setPending(null)
          }}
          onError={(error) => toast.error(toUserMessage(error))}
        />
      )}
      {createPortal(
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-sm text-white shadow-xl"
            >
              {t.type === 'success' && <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />}
              {t.type === 'error' && <CircleAlert className="mt-0.5 size-4 shrink-0 text-rose-400" aria-hidden />}
              {t.type === 'info' && <Info className="mt-0.5 size-4 shrink-0 text-sky-400" aria-hidden />}
              <p className="flex-1">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="-mr-1 rounded-md p-0.5 text-zinc-400 hover:text-white"
                aria-label="Cerrar aviso"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </FeedbackContext.Provider>
  )
}

function ConfirmDialog({
  options,
  onDone,
  onError,
}: {
  options: ConfirmOptions
  onDone: (result: boolean) => void
  onError: (error: unknown) => void
}) {
  const [busy, setBusy] = useState(false)
  const titleId = useId()
  const cancel = () => {
    if (!busy) onDone(false)
  }
  useOverlayLayer(cancel)
  const danger = options.tone === 'danger'

  const accept = async () => {
    if (!options.onConfirm) return onDone(true)
    setBusy(true)
    try {
      await options.onConfirm()
      onDone(true)
    } catch (error) {
      onError(error)
      onDone(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center">
      <div className="absolute inset-0 animate-fade-in bg-zinc-950/50 backdrop-blur-[2px]" onClick={cancel} aria-hidden />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-sm animate-pop-in rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div
          className={cn(
            'mb-4 grid size-12 place-items-center rounded-2xl',
            danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600',
          )}
        >
          {danger ? <TriangleAlert className="size-6" aria-hidden /> : <Info className="size-6" aria-hidden />}
        </div>
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-zinc-900">
          {options.title}
        </h2>
        {options.description && <div className="mt-2 text-sm text-zinc-600">{options.description}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={cancel} disabled={busy}>
            {options.cancelLabel ?? 'Cancelar'}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => void accept()} loading={busy} autoFocus>
            {options.confirmLabel ?? 'Confirmar'}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
