/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { misnamedSupabaseEnv } from './src/envHint.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Aviso si las credenciales tienen un nombre que la app no lee (p. ej. NEXT_PUBLIC_…).
  const envHint = mode === 'test' ? [] : misnamedSupabaseEnv(loadEnv(mode, process.cwd(), ''))
  if (envHint.length > 0) {
    console.warn(
      `\n⚠️  Encontré ${envHint.join(', ')}, pero esta app solo lee VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.\n` +
        '   Cámbiales el nombre en .env.local (o en Vercel) y reinicia.\n',
    )
  }

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __SUPABASE_ENV_HINT__: JSON.stringify(envHint),
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  }
})
