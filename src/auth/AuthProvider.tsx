import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { DataApi } from '../data/api'
import { AppError, toUserMessage } from '../lib/errors'
import { AuthContext, type AuthContextValue, type AuthStatus, type AuthUser } from './context'

type Props =
  | { mode: 'demo'; api: DataApi; children: ReactNode }
  | { mode: 'supabase'; supabaseUrl: string; supabaseKey: string; children: ReactNode }

const DEMO_USER: AuthUser = { id: 'demo', email: 'demo@pedidos.local' }

function toUser(session: Session | null): AuthUser | null {
  return session ? { id: session.user.id, email: session.user.email ?? '' } : null
}

export function AuthProvider(props: Props) {
  if (props.mode === 'demo') return <DemoAuth api={props.api}>{props.children}</DemoAuth>
  return (
    <SupabaseAuth url={props.supabaseUrl} anonKey={props.supabaseKey}>
      {props.children}
    </SupabaseAuth>
  )
}

function DemoAuth({ api, children }: { api: DataApi; children: ReactNode }) {
  const value = useMemo<AuthContextValue>(
    () => ({
      mode: 'demo',
      status: 'signed-in',
      user: DEMO_USER,
      api,
      error: null,
      signIn: async () => undefined,
      signOut: async () => undefined,
      requestPasswordReset: async () => undefined,
      updatePassword: async () => undefined,
    }),
    [api],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

interface SupabaseState {
  client: SupabaseClient | null
  api: DataApi | null
  status: AuthStatus
  user: AuthUser | null
  error: string | null
}

function SupabaseAuth({ url, anonKey, children }: { url: string; anonKey: string; children: ReactNode }) {
  const [state, setState] = useState<SupabaseState>({
    client: null,
    api: null,
    status: 'loading',
    user: null,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    const recoveryInUrl = window.location.hash.includes('type=recovery')

    void (async () => {
      try {
        // Se carga bajo demanda para que el modo demo no descargue Supabase.
        const [{ createClient }, { createSupabaseApi }] = await Promise.all([
          import('@supabase/supabase-js'),
          import('../data/supabaseApi'),
        ])
        if (cancelled) return
        const client = createClient(url, anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        })
        const api = createSupabaseApi(client)
        const { data: listener } = client.auth.onAuthStateChange((event, session) => {
          if (cancelled) return
          setState((prev) => {
            if (event === 'PASSWORD_RECOVERY') return { ...prev, status: 'recovery', user: toUser(session) }
            if (prev.status === 'recovery' && session && event !== 'SIGNED_OUT') {
              return { ...prev, user: toUser(session) }
            }
            const user = toUser(session)
            return { ...prev, user, status: user ? 'signed-in' : 'signed-out' }
          })
        })
        unsubscribe = () => listener.subscription.unsubscribe()
        const { data } = await client.auth.getSession()
        if (cancelled) return
        const user = toUser(data.session)
        setState((prev) => ({
          client,
          api,
          error: null,
          user: prev.user ?? user,
          status:
            prev.status === 'recovery' || (recoveryInUrl && user) ? 'recovery' : user ? 'signed-in' : 'signed-out',
        }))
      } catch (error) {
        if (!cancelled) setState((prev) => ({ ...prev, status: 'error', error: toUserMessage(error) }))
      }
    })()

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [url, anonKey])

  const { client } = state

  const requireClient = useCallback((): SupabaseClient => {
    if (!client) throw new AppError('La aplicación aún se está iniciando. Inténtalo en un momento.')
    return client
  }, [client])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await requireClient().auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
    },
    [requireClient],
  )

  const signOut = useCallback(async () => {
    const { error } = await requireClient().auth.signOut({ scope: 'local' })
    if (error) throw error
    setState((prev) => ({ ...prev, user: null, status: 'signed-out' }))
  }, [requireClient])

  const requestPasswordReset = useCallback(
    async (email: string) => {
      const { error } = await requireClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/`,
      })
      if (error) throw error
    },
    [requireClient],
  )

  const updatePassword = useCallback(
    async (password: string) => {
      const { error } = await requireClient().auth.updateUser({ password })
      if (error) throw error
      if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
      setState((prev) => ({ ...prev, status: prev.user ? 'signed-in' : 'signed-out' }))
    },
    [requireClient],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: 'supabase',
      status: state.status,
      user: state.user,
      api: state.api,
      error: state.error,
      signIn,
      signOut,
      requestPasswordReset,
      updatePassword,
    }),
    [state, signIn, signOut, requestPasswordReset, updatePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
