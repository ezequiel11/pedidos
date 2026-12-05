/**
 * Resolución del modo de la aplicación.
 *
 * - `supabase`: datos reales y persistentes (Supabase Postgres + Auth + Storage).
 * - `demo`: datos de ejemplo guardados solo en este navegador, separados por
 *   completo de Supabase. SOLO se activa a propósito: `npm run dev:demo`
 *   (modo "demo" de Vite) o VITE_DEMO_MODE=true.
 * - `misconfigured`: falta configuración o es inválida. Se muestra el problema
 *   en pantalla; nunca se cae en silencio al modo demo.
 */
export type AppConfig =
  | { mode: 'demo'; reason: 'explicit' }
  | { mode: 'supabase'; supabaseUrl: string; supabaseKey: string }
  | { mode: 'misconfigured'; problem: string }

export interface EnvLike {
  MODE?: string
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
  VITE_SUPABASE_ANON_KEY?: string
  VITE_DEMO_MODE?: string
}

const TRUTHY = ['true', '1', 'yes', 'si', 'sí', 'on']

function isValidSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return true
    // Supabase CLI local (http://127.0.0.1:54321)
    return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  } catch {
    return false
  }
}

/** Detecta llaves que jamás deben llegar al navegador (secret / service_role). */
export function looksLikeSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return payload.role === 'service_role'
  } catch {
    return false
  }
}

/**
 * @param misnamed nombres de variables de Supabase que la app no lee (p. ej.
 *   NEXT_PUBLIC_SUPABASE_URL), para explicar el problema en pantalla.
 */
export function resolveConfig(env: EnvLike, misnamed: readonly string[] = []): AppConfig {
  const demoFlag = (env.VITE_DEMO_MODE ?? '').trim().toLowerCase()
  const url = (env.VITE_SUPABASE_URL ?? '').trim()
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()

  if (env.MODE === 'demo' || TRUTHY.includes(demoFlag)) return { mode: 'demo', reason: 'explicit' }

  if (!url && !key) {
    return {
      mode: 'misconfigured',
      problem:
        misnamed.length > 0
          ? `Encontré ${misnamed.join(', ')}, pero esta aplicación solo lee VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY. Cámbiales el nombre y reinicia.`
          : 'Faltan las variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.',
    }
  }
  if (!url) return { mode: 'misconfigured', problem: 'Falta la variable VITE_SUPABASE_URL.' }
  if (!key) return { mode: 'misconfigured', problem: 'Falta la variable VITE_SUPABASE_PUBLISHABLE_KEY.' }
  if (!isValidSupabaseUrl(url)) {
    return {
      mode: 'misconfigured',
      problem: 'VITE_SUPABASE_URL no es una URL válida. Debe verse como https://tu-proyecto.supabase.co',
    }
  }
  if (looksLikeSecretKey(key)) {
    return {
      mode: 'misconfigured',
      problem: 'Configuraste una llave secreta (secret/service_role). Por seguridad usa la llave pública (publishable o anon).',
    }
  }
  return { mode: 'supabase', supabaseUrl: url.replace(/\/+$/, ''), supabaseKey: key }
}

export const appConfig: AppConfig = resolveConfig(import.meta.env, __SUPABASE_ENV_HINT__)
