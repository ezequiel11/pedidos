/** Error con mensaje listo para mostrarse al usuario. */
export class AppError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

interface ErrorLike {
  message?: unknown
  code?: unknown
  status?: unknown
  name?: unknown
}

/** Traduce errores de red, Supabase y Postgres a mensajes claros en español. */
export function toUserMessage(error: unknown, fallback = 'Ocurrió un error inesperado. Inténtalo de nuevo.'): string {
  if (error instanceof AppError) return error.message
  const e = (typeof error === 'object' && error !== null ? error : {}) as ErrorLike
  const message = typeof e.message === 'string' ? e.message : typeof error === 'string' ? error : ''
  const code = typeof e.code === 'string' ? e.code : ''
  const status = typeof e.status === 'number' ? e.status : 0
  const lower = message.toLowerCase()

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'No hay conexión a internet. Revisa tu conexión e inténtalo de nuevo.'
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión; si continúa, verifica que el proyecto de Supabase esté activo.'
  }
  // Mensajes propios de la base de datos (funciones y triggers de la migración), ya en español.
  if ((code === 'P0001' || code === 'P0002') && message) return message
  if (lower.includes('invalid api key') || lower.includes('no api key found')) {
    return 'La llave de Supabase no es válida. Revisa VITE_SUPABASE_PUBLISHABLE_KEY.'
  }
  if (lower.includes('email logins are disabled')) {
    return 'El inicio de sesión con correo está desactivado en Supabase (Authentication → Providers → Email).'
  }
  if (lower.includes('signups not allowed') || lower.includes('signup is disabled')) {
    return 'El registro de usuarios nuevos está desactivado. Pide acceso a la administradora.'
  }
  if (lower.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (lower.includes('email not confirmed')) return 'Tu correo aún no está confirmado. Revisa tu bandeja de entrada.'
  if (lower.includes('rate limit') || status === 429) return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
  if (lower.includes('jwt expired') || lower.includes('invalid jwt') || code === 'PGRST301' || status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.'
  }
  if (lower.includes('password should be') || lower.includes('weak password')) {
    return 'La contraseña es muy débil. Usa al menos 8 caracteres.'
  }
  if (lower.includes('should be different from the old password')) {
    return 'La nueva contraseña debe ser diferente a la anterior.'
  }
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('order_number')) return 'Ya existe un pedido con ese número.'
    if (lower.includes('delivery_items_product_id')) return 'Uno de los productos ya está en otra entrega.'
    return 'Ya existe un registro con esos datos.'
  }
  if (code === '23503') return 'Este registro está relacionado con otros datos y no se puede guardar así.'
  if (code === '23514' || code === '22P02') return 'Algunos datos no son válidos. Revisa el formulario.'
  if (code === '22003') return 'Uno de los montos es demasiado grande.'
  if (code === '22001') return 'Uno de los textos es demasiado largo.'
  if (code === '42501' || lower.includes('row-level security') || status === 403) {
    return 'No tienes permiso para realizar esta acción.'
  }
  if (lower.includes('bucket not found')) {
    return 'No existe el almacenamiento de fotos. Ejecuta las migraciones de Supabase (ver README).'
  }
  if (lower.includes('payload too large') || lower.includes('exceeded the maximum allowed size')) {
    return 'La imagen es demasiado grande.'
  }
  if (lower.includes('quota') && lower.includes('exceeded')) {
    return 'El almacenamiento del navegador está lleno. Restablece los datos de demostración.'
  }
  if (code === '42P01' || lower.includes('does not exist') || lower.includes('schema cache')) {
    return 'La base de datos no está configurada. Ejecuta las migraciones de Supabase (ver README).'
  }
  return fallback
}
