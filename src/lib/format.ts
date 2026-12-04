// Formato de dinero (MXN), fechas y teléfonos para México.

const moneyFormatter = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
const numberFormatter = new Intl.NumberFormat('es-MX')
const percentFormatter = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 0 })

export function formatMoney(value: number): string {
  return moneyFormatter.format(Number.isFinite(value) ? value : 0)
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

export function formatPercent(ratio: number): string {
  return percentFormatter.format(Number.isFinite(ratio) ? ratio : 0)
}

/** Redondea a centavos evitando errores de punto flotante. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Convierte texto capturado ("1,250.50", "99,5") en número. Regresa NaN si no es válido. */
export function parseAmount(input: string): number {
  const raw = input.trim().replace(/\s|\$/g, '')
  if (!raw) return NaN
  let normalized = raw
  if (raw.includes(',') && raw.includes('.')) normalized = raw.replace(/,/g, '')
  else if (raw.includes(',')) {
    // "1,250" → miles; "99,5" → decimal
    normalized = /,\d{3}$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.')
  }
  if (!/^-?\d*\.?\d+$/.test(normalized)) return NaN
  return Number(normalized)
}

// ── Fechas ──────────────────────────────────────────────────────────────
// Las fechas se guardan como 'YYYY-MM-DD'. Siempre se interpretan en hora
// local para evitar que "2026-12-03" se muestre como 2 de diciembre.

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso) ?? new Date()
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export function parseISODate(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Diferencia en días entre una fecha y hoy (negativo = pasado). */
export function daysFromToday(iso: string | null | undefined): number | null {
  const d = parseISODate(iso)
  if (!d) return null
  const today = parseISODate(todayISO())!
  return Math.round((d.getTime() - today.getTime()) / 86_400_000)
}

const shortDate = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const shortDateNoYear = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const longDate = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const longDateYear = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const timeFormatter = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true })
const dateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

export function formatDate(iso: string | null | undefined, fallback = '—'): string {
  const d = parseISODate(iso)
  if (!d) return fallback
  return d.getFullYear() === new Date().getFullYear() ? shortDateNoYear.format(d) : shortDate.format(d)
}

export function formatDateFull(iso: string | null | undefined, fallback = '—'): string {
  const d = parseISODate(iso)
  return d ? shortDate.format(d) : fallback
}

export function formatDateLong(iso: string | null | undefined, fallback = '—'): string {
  const d = parseISODate(iso)
  if (!d) return fallback
  return d.getFullYear() === new Date().getFullYear() ? longDate.format(d) : longDateYear.format(d)
}

/** "Hoy", "Mañana", "Ayer" o la fecha corta. */
export function formatRelativeDay(iso: string | null | undefined, fallback = 'Sin fecha'): string {
  const diff = daysFromToday(iso)
  if (diff === null) return fallback
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  if (diff === -1) return 'Ayer'
  return formatDate(iso)
}

export function formatTime(time: string | null | undefined): string {
  if (!time) return ''
  const m = /^(\d{1,2}):(\d{2})/.exec(time)
  if (!m) return ''
  const d = new Date(2000, 0, 1, Number(m[1]), Number(m[2]))
  return timeFormatter.format(d)
}

export function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—'
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFormatter.format(d)
}

export function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

// ── Personas y teléfonos ────────────────────────────────────────────────

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : ''
  return (first + last).toUpperCase()
}

/**
 * Normaliza un número para WhatsApp (formato internacional sin "+").
 * Números de 10 dígitos se asumen de México (+52).
 */
export function normalizeWhatsAppNumber(input: string | null | undefined): string | null {
  if (!input) return null
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 10) return `52${digits}`
  if (digits.length === 13 && digits.startsWith('521')) return `52${digits.slice(3)}`
  if (digits.length === 12 && digits.startsWith('52')) return digits
  if (digits.length >= 11 && digits.length <= 15) return digits
  return null
}

/** Muestra un número mexicano de 10 dígitos como "33 1234 5678". */
export function formatPhone(input: string | null | undefined): string {
  if (!input) return ''
  const digits = input.replace(/\D/g, '')
  const local = digits.length === 12 && digits.startsWith('52') ? digits.slice(2) : digits
  if (local.length === 10) return `${local.slice(0, 2)} ${local.slice(2, 6)} ${local.slice(6)}`
  return input.trim()
}

export function telLink(input: string | null | undefined): string | null {
  if (!input) return null
  const digits = input.replace(/[^\d+]/g, '')
  return digits.length >= 8 ? `tel:${digits}` : null
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : (plural ?? `${singular}s`)}`
}
