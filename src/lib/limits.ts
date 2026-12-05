// Límites de captura. Coinciden con las validaciones (check constraints) de
// supabase/migrations: si cambias uno aquí, cámbialo también en el SQL.

export const LIMITS = {
  name: 120,
  phone: 30,
  address: 300,
  meetingPoint: 300,
  location: 300,
  notes: 1000,
  orderNumber: 30,
  sheinReference: 60,
  category: 60,
  size: 40,
  color: 40,
  url: 2048,
  quantity: 9999,
  /** Monto máximo por campo (MXN). */
  amount: 1_000_000,
} as const
