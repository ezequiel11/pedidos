import { AuthLayout } from './LoginPage'
import { PasswordForm } from './PasswordForm'
import { useAuth } from './context'

/** Se muestra al abrir el enlace de "olvidé mi contraseña" enviado por correo. */
export function RecoveryPage() {
  const { updatePassword } = useAuth()
  return (
    <AuthLayout title="Crea una nueva contraseña" subtitle="Escríbela dos veces para confirmar.">
      <PasswordForm onSubmit={updatePassword} submitLabel="Guardar y entrar" />
    </AuthLayout>
  )
}
