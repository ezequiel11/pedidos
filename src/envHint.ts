/**
 * Detecta variables de Supabase con un nombre que esta app (Vite) no lee, por
 * ejemplo las NEXT_PUBLIC_… que el botón "Connect" de Supabase muestra para
 * Next.js. Se ejecuta al iniciar Vite (vite.config.ts) y solo devuelve los
 * NOMBRES para avisar en pantalla: los valores nunca se incluyen en la app.
 */
export function misnamedSupabaseEnv(env: Record<string, string | undefined>): string[] {
  if (env.VITE_SUPABASE_URL && (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)) return []
  return Object.keys(env)
    .filter((name) => !name.startsWith('VITE_') && /SUPABASE_(URL|ANON_KEY|PUBLISHABLE(_DEFAULT)?_KEY)$/.test(name))
    .filter((name) => Boolean(env[name]?.trim()))
    .sort()
}
