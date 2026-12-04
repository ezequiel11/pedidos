import { createContext, useContext } from 'react'
import type { DataApi } from '../data/api'

export interface AuthUser {
  id: string
  email: string
}

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'recovery' | 'error'

export interface AuthContextValue {
  mode: 'demo' | 'supabase'
  status: AuthStatus
  user: AuthUser | null
  api: DataApi | null
  error: string | null
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return value
}
