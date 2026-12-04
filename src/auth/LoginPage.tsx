import { useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail, MailCheck } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { LogoMark } from '../components/layout/Logo'
import { toUserMessage } from '../lib/errors'
import { useAuth } from './context'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-zinc-50 px-4 py-10">
      <div
        className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-brand-200/40 blur-3xl"
        aria-hidden
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoMark className="size-14 shadow-lg shadow-brand-600/20" />
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-zinc-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-zinc-500">{subtitle}</p>}
        </div>
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-zinc-900/5 sm:p-7">{children}</div>
      </div>
    </div>
  )
}

export function LoginPage() {
  const { signIn, requestPasswordReset, status, error: initError } = useAuth()
  const [view, setView] = useState<'login' | 'reset' | 'reset-sent'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submitLogin = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!EMAIL_RE.test(email.trim())) return setError('Escribe un correo válido.')
    if (!password) return setError('Escribe tu contraseña.')
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (err) {
      setError(toUserMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!EMAIL_RE.test(email.trim())) return setError('Escribe un correo válido.')
    setBusy(true)
    try {
      await requestPasswordReset(email)
      setView('reset-sent')
    } catch (err) {
      setError(toUserMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (view === 'reset-sent') {
    return (
      <AuthLayout title="Revisa tu correo">
        <div className="text-center">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
            <MailCheck className="size-6" aria-hidden />
          </div>
          <p className="text-sm text-zinc-600">
            Si <strong className="text-zinc-900">{email.trim()}</strong> tiene una cuenta, recibirás un enlace para crear
            una nueva contraseña.
          </p>
          <Button variant="secondary" block className="mt-6" onClick={() => setView('login')}>
            Volver a iniciar sesión
          </Button>
        </div>
      </AuthLayout>
    )
  }

  if (view === 'reset') {
    return (
      <AuthLayout title="Recupera tu acceso" subtitle="Te enviaremos un enlace para crear una nueva contraseña.">
        <form onSubmit={submitReset} className="space-y-4" noValidate>
          <Field label="Correo electrónico" error={error}>
            {(id, describedBy) => (
              <Input
                id={id}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-describedby={describedBy}
                placeholder="tu@correo.com"
              />
            )}
          </Field>
          <Button type="submit" block size="lg" loading={busy}>
            Enviar enlace
          </Button>
          <Button variant="ghost" block onClick={() => setView('login')} disabled={busy}>
            Volver
          </Button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Bienvenida de nuevo" subtitle="Inicia sesión para administrar tus pedidos.">
      <form onSubmit={submitLogin} className="space-y-4" noValidate>
        {(status === 'error' || initError) && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{initError}</p>
        )}
        <Field label="Correo electrónico">
          {(id) => (
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <Input
                id={id}
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="pl-10"
              />
            </div>
          )}
        </Field>
        <Field label="Contraseña">
          {(id) => (
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <Input
                id={id}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pr-11 pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" block size="lg" loading={busy || status === 'loading'}>
          Entrar
        </Button>
        <button
          type="button"
          onClick={() => {
            setError(null)
            setView('reset')
          }}
          className="block w-full text-center text-sm font-medium text-brand-700 hover:text-brand-800"
        >
          ¿Olvidaste tu contraseña?
        </button>
      </form>
      <p className="mt-6 border-t border-zinc-100 pt-4 text-center text-xs text-zinc-500">
        El acceso es solo por invitación. Si necesitas una cuenta, pídela a la persona administradora.
      </p>
    </AuthLayout>
  )
}
