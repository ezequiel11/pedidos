import { describe, expect, it } from 'vitest'
import { looksLikeSecretKey, resolveConfig } from './config'
import { misnamedSupabaseEnv } from './envHint'

const URL_OK = 'https://abcdefgh.supabase.co'
const KEY_OK = 'sb_publishable_abc123'
const jwt = (role: string) => `xx.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.yy`

describe('modo de la aplicación', () => {
  it('usa Supabase cuando hay credenciales', () => {
    expect(resolveConfig({ VITE_SUPABASE_URL: `${URL_OK}/`, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK })).toEqual({
      mode: 'supabase',
      supabaseUrl: URL_OK,
      supabaseKey: KEY_OK,
    })
    expect(resolveConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_ANON_KEY: jwt('anon') }).mode).toBe('supabase')
    expect(resolveConfig({ MODE: 'production', VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK, VITE_DEMO_MODE: 'false' }).mode).toBe(
      'supabase',
    )
  })

  it('sin credenciales muestra el problema y nunca cae en modo demo (ni en desarrollo)', () => {
    for (const MODE of ['production', 'development']) {
      expect(resolveConfig({ MODE })).toEqual({
        mode: 'misconfigured',
        problem: 'Faltan las variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.',
      })
    }
    expect(resolveConfig({ VITE_SUPABASE_URL: URL_OK })).toMatchObject({ mode: 'misconfigured', problem: expect.stringContaining('PUBLISHABLE_KEY') })
    expect(resolveConfig({ VITE_DEMO_MODE: 'false' }).mode).toBe('misconfigured')
  })

  it('la demo solo se activa a propósito y tiene prioridad (datos aislados de producción)', () => {
    expect(resolveConfig({ MODE: 'demo' })).toEqual({ mode: 'demo', reason: 'explicit' })
    expect(resolveConfig({ VITE_DEMO_MODE: 'true', VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK })).toEqual({
      mode: 'demo',
      reason: 'explicit',
    })
  })

  it('explica cuando las variables tienen el nombre de Next.js (NEXT_PUBLIC_…)', () => {
    const misnamed = misnamedSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: URL_OK,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: KEY_OK,
      VITE_SUPABASE_URL: '',
      PATH: '/usr/bin',
    })
    expect(misnamed).toEqual(['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_URL'])
    const config = resolveConfig({}, misnamed)
    expect(config).toMatchObject({ mode: 'misconfigured' })
    expect(config.mode === 'misconfigured' && config.problem).toMatch(/NEXT_PUBLIC_SUPABASE_URL.*VITE_SUPABASE_URL/)
    // Con las variables correctas no hay aviso, y nunca se exponen valores.
    expect(misnamedSupabaseEnv({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK, NEXT_PUBLIC_SUPABASE_URL: URL_OK })).toEqual([])
    expect(misnamed.join()).not.toContain(KEY_OK)
  })

  it('rechaza URLs inválidas y llaves secretas', () => {
    expect(resolveConfig({ VITE_SUPABASE_URL: 'http://example.com', VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }).mode).toBe('misconfigured')
    expect(resolveConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc' }).mode).toBe('misconfigured')
    expect(resolveConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_ANON_KEY: jwt('service_role') }).mode).toBe('misconfigured')
    expect(looksLikeSecretKey(jwt('service_role'))).toBe(true)
    expect(looksLikeSecretKey(jwt('anon'))).toBe(false)
    expect(looksLikeSecretKey(KEY_OK)).toBe(false)
  })
})
