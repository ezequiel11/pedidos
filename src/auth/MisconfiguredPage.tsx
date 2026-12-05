import { Settings2 } from 'lucide-react'
import { AuthLayout } from './LoginPage'

const code = 'rounded bg-zinc-100 px-1 font-mono text-xs'

/** Falta configuración: se explica el problema y nunca se cae al modo demo en silencio. */
export function MisconfiguredPage({ problem }: { problem: string }) {
  return (
    <AuthLayout title="Falta configurar la aplicación">
      <div className="space-y-4 text-sm text-zinc-600">
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900">
          <Settings2 className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="min-w-0 break-words">{problem}</p>
        </div>
        <p>
          Para usar tus datos reales configura estas variables con los valores de tu proyecto de Supabase (Project
          Settings → API Keys):
        </p>
        <ul className="space-y-1 rounded-2xl bg-zinc-50 p-4 font-mono text-xs text-zinc-800">
          <li>VITE_SUPABASE_URL</li>
          <li>VITE_SUPABASE_PUBLISHABLE_KEY</li>
        </ul>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            En tu computadora: en el archivo <code className={code}>.env.local</code> y reinicia{' '}
            <code className={code}>npm run dev</code>.
          </li>
          <li>En Vercel: Settings → Environment Variables y vuelve a desplegar.</li>
        </ul>
        <p>
          ¿Solo quieres probar con datos de ejemplo? Usa <code className={code}>npm run dev:demo</code>. Consulta el
          archivo README para ver los pasos completos.
        </p>
      </div>
    </AuthLayout>
  )
}
