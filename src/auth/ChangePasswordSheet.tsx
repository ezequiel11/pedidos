import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { Sheet } from '../components/ui/Sheet'
import { useToast } from '../components/feedback/context'
import { PasswordForm } from './PasswordForm'
import { useAuth } from './context'

export function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const { updatePassword } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  return (
    <Sheet
      title="Cambiar contraseña"
      description="Se aplicará en todos tus dispositivos."
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form="change-password-form" block loading={busy}>
            Guardar
          </Button>
        </div>
      }
    >
      <PasswordForm
        formId="change-password-form"
        hideSubmit
        onBusyChange={setBusy}
        onSubmit={async (password) => {
          await updatePassword(password)
          toast.success('Contraseña actualizada')
          onClose()
        }}
      />
    </Sheet>
  )
}
