import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadCsv, toCsv } from './csv'
import { toUserMessage } from './errors'
import { formatMoney, normalizeWhatsAppNumber, parseAmount, parseISODate, roundMoney } from './format'
import { deliveryMessage, readyMessage, whatsappUrl } from './whatsapp'
import { exportProducts } from '../features/exports'
import { computeDerived } from './calc'
import { makeCustomer, makeOrder, makePayment, makeProduct, snapshotOf } from '../test/fixtures'

/** Captura el CSV que se descargaría (Blob → texto). */
function captureDownloads() {
  const blobs: Blob[] = []
  const names: string[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    blobs.push(blob as Blob)
    return 'blob:test'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download)
  })
  return {
    names,
    async text(i = 0) {
      return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blobs[i].arrayBuffer())
    },
  }
}

describe('exportación CSV', () => {
  afterEach(() => vi.useRealTimers())

  it('escapa comillas, comas y saltos de línea', () => {
    const csv = toCsv([{ a: 'Hola, "mundo"', b: 'línea\n2', c: 12.5, d: null }], [
      { header: 'A', value: (r) => r.a },
      { header: 'B', value: (r) => r.b },
      { header: 'C', value: (r) => r.c },
      { header: 'D', value: (r) => r.d },
    ])
    expect(csv).toBe('A,B,C,D\r\n"Hola, ""mundo""","línea\n2",12.50,')
  })

  it('neutraliza fórmulas para evitar inyección en Excel', () => {
    const csv = toCsv([{ v: '=HYPERLINK("x")' }, { v: '+52 33' }, { v: '-10' }, { v: '@SUM' }], [
      { header: 'V', value: (r) => r.v },
    ])
    expect(csv.split('\r\n').slice(1)).toEqual([`"'=HYPERLINK(""x"")"`, "'+52 33", "'-10", "'@SUM"])
  })

  it('descarga con BOM UTF-8 y extensión .csv', async () => {
    vi.useFakeTimers()
    const downloads = captureDownloads()
    downloadCsv('clientes', 'Nombre\r\nMaría')
    expect(downloads.names).toEqual(['clientes.csv'])
    const bytes = new TextEncoder().encode(await downloads.text())
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    expect((await downloads.text()).slice(1)).toBe('Nombre\r\nMaría')
  })

  it('exporta productos con totales, pagos y estados', async () => {
    vi.useFakeTimers()
    const downloads = captureDownloads()
    const ana = makeCustomer({ name: 'Ana Sofía' })
    const order = makeOrder({ order_number: 'P-0007', shein_reference: 'GSU123' })
    const dress = makeProduct(ana, { order_id: order.id, name: 'Vestido', quantity: 2, unit_cost: 150, unit_price: 249.5 })
    const derived = computeDerived(snapshotOf({ customers: [ana], orders: [order], products: [dress], payments: [makePayment(ana, 100)] }))
    exportProducts([dress], derived)
    const [header, row] = (await downloads.text()).slice(1).split('\r\n')
    expect(header.split(',')).toContain('Saldo (MXN)')
    expect(row).toBe(
      'Vestido,Ana Sofía,P-0007,GSU123,,,,2,150,249.50,300,499,199,100,399,Pedido en SHEIN,Pago parcial,Sin programar,2026-01-10,,',
    )
    expect(downloads.names[0]).toMatch(/^productos-\d{4}-\d{2}-\d{2}\.csv$/)
  })
})

describe('formato mexicano', () => {
  it('formatea pesos mexicanos', () => {
    expect(formatMoney(1250.5)).toBe('$1,250.50')
  })

  it('interpreta montos capturados con comas o punto decimal', () => {
    expect(parseAmount('1,250.50')).toBe(1250.5)
    expect(parseAmount('$ 1,250')).toBe(1250)
    expect(parseAmount('99,5')).toBe(99.5)
    expect(parseAmount('abc')).toBeNaN()
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
  })

  it('interpreta fechas en hora local (sin desfase de un día)', () => {
    const date = parseISODate('2026-12-03')!
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 3])
  })

  it('normaliza teléfonos de México para WhatsApp', () => {
    expect(normalizeWhatsAppNumber('33 1234 5678')).toBe('523312345678')
    expect(normalizeWhatsAppNumber('+52 1 33 1234 5678')).toBe('523312345678')
    expect(normalizeWhatsAppNumber('123')).toBeNull()
  })
})

describe('mensajes de WhatsApp', () => {
  const products = [{ name: 'Vestido', size: 'M', color: 'Negro', quantity: 1 }]

  it('incluye productos, lugar, fecha y saldo pendiente', () => {
    const text = deliveryMessage(
      { name: 'María Fernanda' },
      { location: 'Plaza Galerías', scheduled_date: '2026-12-04', scheduled_time: '18:30' },
      products,
      { total: 770, paid: 400, balance: 370 },
    )
    expect(text).toContain('¡Hola, María! 👋')
    expect(text).toContain('• Vestido (M, Negro)')
    expect(text).toContain('📍 Lugar: Plaza Galerías')
    expect(text).toContain('Viernes, 4 de diciembre')
    expect(text).toContain('💵 Saldo pendiente: $370.00')
  })

  it('agradece cuando ya está pagado y genera el enlace wa.me', () => {
    const text = readyMessage({ name: 'Daniela' }, products, { total: 560, paid: 560, balance: 0 })
    expect(text).toContain('¡Ya está pagado!')
    const url = whatsappUrl('3334567890', text)!
    expect(url.startsWith('https://wa.me/523334567890?text=')).toBe(true)
    expect(decodeURIComponent(url.split('text=')[1])).toBe(text)
    expect(whatsappUrl(null, text)).toBeNull()
  })
})

describe('mensajes de error claros', () => {
  it('traduce errores de conexión, sesión y configuración', () => {
    expect(toUserMessage(new TypeError('Failed to fetch'))).toMatch(/No pudimos conectar/)
    expect(toUserMessage({ message: 'Invalid login credentials', status: 400 })).toBe('Correo o contraseña incorrectos.')
    expect(toUserMessage({ message: 'Invalid API key', status: 401 })).toMatch(/llave de Supabase no es válida/)
    expect(toUserMessage({ code: 'PGRST205', message: "Could not find the table 'public.orders' in the schema cache" })).toMatch(
      /Ejecuta las migraciones/,
    )
    expect(toUserMessage({ code: '42501', message: 'new row violates row-level security policy' })).toMatch(/No tienes permiso/)
  })

  it('traduce errores de la base de datos', () => {
    expect(toUserMessage({ code: '23505', message: 'duplicate key value violates unique constraint "orders_owner_order_number_key"' })).toBe(
      'Ya existe un pedido con ese número.',
    )
    expect(toUserMessage({ code: '23505', message: 'duplicate key ... "delivery_items_product_id_key"' })).toBe(
      'Uno de los productos ya está en otra entrega.',
    )
    expect(toUserMessage({ code: 'P0001', message: 'Elige al menos un producto para entregar.' })).toBe(
      'Elige al menos un producto para entregar.',
    )
    expect(toUserMessage({ code: '23514', message: 'check constraint' })).toMatch(/no son válidos/)
  })
})
