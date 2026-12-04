import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { toUserMessage } from '../lib/errors'

export const MIN_PASSWORD_LENGTH = 8

/** Formulario para definir una nueva contraseña (recuperación o cambio). */
export function PasswordForm({
  onSubmit,
  submitLabel = 'Guardar contraseña',
  formId,
  hideSubmit,
  onBusyChange,
}: {
  onSubmit: (password: string) => Promise<void>
  submitLabel?: string
  formId?: string
  hideSubmit?: boolean
  onBusyChange?: (busy: boolean) => void
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
    if (password !== confirmation) return setError('Las contraseñas no coinciden.')
    setBusy(true)
    onBusyChange?.(true)
    try {
      await onSubmit(password)
    } catch (err) {
      setError(toUserMessage(err))
    } finally {
      setBusy(false)
      onBusyChange?.(false)
    }
  }

  return (
    <form id={formId} onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Nueva contraseña" hint={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres.`}>
        {(id, describedBy) => (
          <Input
            id={id}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      <Field label="Confirma la contraseña">
        {(id) => (
          <Input
            id={id}
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        )}
      </Field>
      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {error}
        </p>
      )}
      {!hideSubmit && (
        <Button type="submit" block size="lg" loading={busy}>
          {submitLabel}
        </Button>
      )}
    </form>
  )
}
