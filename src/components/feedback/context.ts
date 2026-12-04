import { createContext, useContext, type ReactNode } from 'react'

export interface ConfirmOptions {
  title: string
  description?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'default'
  /** Si se proporciona, el diálogo muestra "cargando" hasta que termine. */
  onConfirm?: () => Promise<void> | void
}

export interface FeedbackContextValue {
  toast: {
    success(message: string): void
    error(message: string): void
    info(message: string): void
  }
  /** Muestra un diálogo de confirmación. Resuelve `true` si se confirmó (y la acción terminó bien). */
  confirm(options: ConfirmOptions): Promise<boolean>
}

export const FeedbackContext = createContext<FeedbackContextValue | null>(null)

export function useFeedback(): FeedbackContextValue {
  const value = useContext(FeedbackContext)
  if (!value) throw new Error('useFeedback debe usarse dentro de <FeedbackProvider>')
  return value
}

export function useToast() {
  return useFeedback().toast
}

export function useConfirm() {
  return useFeedback().confirm
}
