/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Nombre anterior de la llave pública; se acepta por compatibilidad. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_DEMO_MODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Nombres (nunca valores) de variables de Supabase mal nombradas; lo define vite.config.ts. */
declare const __SUPABASE_ENV_HINT__: string[]
