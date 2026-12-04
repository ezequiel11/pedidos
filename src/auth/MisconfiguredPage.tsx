import { Settings2 } from 'lucide-react'
import { AuthLayout } from './LoginPage'

/** Producción sin credenciales: nunca se cae al modo demo en silencio. */
export function MisconfiguredPage({ problem }: { problem: string }) {
  return (
    <AuthLayout title="Falta configurar la aplicación">
      <div className="space-y-4 text-sm text-zinc-600">
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900">
          <Settings2 className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>{problem}</p>
        </div>
        <p>Para usar la aplicación con datos reales configura estas variables de entorno y vuelve a desplegar:</p>
        <ul className="space-y-1 rounded-2xl bg-zinc-50 p-4 font-mono text-xs text-zinc-800">
          <li>VITE_SUPABASE_URL</li>
          <li>VITE_SUPABASE_PUBLISHABLE_KEY</li>
        </ul>
        <p>
          Para una demostración con datos de ejemplo usa <code className="rounded bg-zinc-100 px-1 font-mono text-xs">VITE_DEMO_MODE=true</code>.
          Consulta el archivo README para ver los pasos completos.
        </p>
      </div>
    </AuthLayout>
  )
}
