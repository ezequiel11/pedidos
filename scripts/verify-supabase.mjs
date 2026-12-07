#!/usr/bin/env node
// @ts-check
/**
 * Verifica la conexión REAL con tu proyecto de Supabase (nunca usa la demo).
 *
 *   npm run verify:supabase
 *       Sin iniciar sesión: conexión, llave, registro público desactivado,
 *       tablas creadas y cerradas para usuarios sin sesión.
 *
 *   npm run verify:supabase -- --login
 *       Además inicia sesión (pide correo y contraseña) y prueba guardar y leer
 *       datos, el reparto atómico de pagos, entregas, fotos privadas y tiempo real.
 *
 *   npm run verify:supabase -- --login --second-user
 *       Además comprueba con un SEGUNDO usuario que no puede ver ni modificar
 *       los datos del primero (Row Level Security).
 *
 * Lee VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY de .env.local, igual que
 * `npm run dev` (usa `--mode production` para leer .env.production.local).
 * Solo usa la llave pública. Los datos de prueba se llaman "Verificación …" y
 * se borran al terminar. Para no escribir credenciales puedes usar las
 * variables VERIFY_EMAIL / VERIFY_PASSWORD (y VERIFY_EMAIL_2 / VERIFY_PASSWORD_2).
 */

import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'

/**
 * En macOS exporta los certificados del llavero del sistema a un archivo
 * temporal. Hace falta en redes de empresa cuyo proxy inspecciona HTTPS con
 * un certificado propio: Chrome y curl lo aceptan porque usan el llavero,
 * pero Node no lo lee.
 * @returns {string | undefined}
 */
function systemCertificatesFile() {
  if (process.platform !== 'darwin') return undefined
  const keychains = ['/Library/Keychains/System.keychain', '/System/Library/Keychains/SystemRootCertificates.keychain']
  const pem = keychains
    .map((keychain) => spawnSync('security', ['find-certificate', '-a', '-p', keychain], { encoding: 'utf8' }).stdout ?? '')
    .join('\n')
  if (!pem.includes('BEGIN CERTIFICATE')) return undefined
  const current = process.env.NODE_EXTRA_CA_CERTS
  const extra = current && existsSync(current) ? readFileSync(current, 'utf8') : ''
  const file = join(tmpdir(), `pedidos-verify-ca-${process.pid}.pem`)
  writeFileSync(file, `${extra}\n${pem}`)
  return file
}

// Redes con proxy (p. ej. de empresa): Node solo usa HTTPS_PROXY si
// NODE_USE_ENV_PROXY=1, así que el script se vuelve a lanzar con esa opción
// (y con los certificados del sistema, por si el proxy inspecciona HTTPS).
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const certificates = systemCertificatesFile()
  const rerun = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_USE_ENV_PROXY: '1',
      ...(certificates ? { NODE_EXTRA_CA_CERTS: certificates } : {}),
    },
  })
  if (certificates) rmSync(certificates, { force: true })
  process.exit(rerun.status ?? 1)
}

/** @typedef {import('@supabase/supabase-js').SupabaseClient} Client */

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log('Uso: npm run verify:supabase [-- --login [--second-user]] [--mode production]')
  process.exit(0)
}
const modeIndex = args.indexOf('--mode')
const mode = modeIndex >= 0 ? (args[modeIndex + 1] ?? 'development') : 'development'
const env = loadEnv(mode, process.cwd(), '')
const wantsLogin = args.includes('--login') || Boolean(env.VERIFY_EMAIL)
const wantsSecondUser = args.includes('--second-user') || Boolean(env.VERIFY_EMAIL_2)

const color = process.stdout.isTTY
const paint = (/** @type {string} */ code, /** @type {string} */ text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text)
const counts = { ok: 0, warn: 0, fail: 0 }

/** @param {string} message */
function ok(message) {
  counts.ok += 1
  console.log(`  ${paint('32', '✔')} ${message}`)
}
/** @param {string} message @param {string} [hint] */
function warn(message, hint) {
  counts.warn += 1
  console.log(`  ${paint('33', '⚠')} ${message}`)
  if (hint) console.log(`      → ${hint}`)
}
/** @param {string} message @param {string} [hint] */
function fail(message, hint) {
  counts.fail += 1
  console.log(`  ${paint('31', '✘')} ${message}`)
  if (hint) console.log(`      → ${hint}`)
}
/** @param {boolean} condition @param {string} good @param {string} bad @param {string} [hint] */
function check(condition, good, bad, hint) {
  if (condition) ok(good)
  else fail(bad, hint)
  return condition
}
/** @param {string} title */
function section(title) {
  console.log(`\n${paint('1', title)}`)
}

/** @param {boolean} [loggedIn] @returns {never} */
function finish(loggedIn = false) {
  const summary = `${counts.ok} correctas, ${counts.warn} advertencias, ${counts.fail} con problemas`
  console.log(`\nResultado: ${counts.fail > 0 ? paint('31', summary) : paint('32', summary)}`)
  if (!loggedIn && counts.fail === 0) {
    console.log('Siguiente paso: npm run verify:supabase -- --login   (prueba guardar datos, pagos, fotos y tiempo real)')
  }
  process.exit(counts.fail > 0 ? 1 : 0)
}

/** @param {unknown} error */
const isPermissionDenied = (error) => {
  const e = /** @type {{ code?: string; message?: string } | null} */ (error)
  return Boolean(e && (e.code === '42501' || /permission denied/i.test(e.message ?? '')))
}

/**
 * Pregunta en la terminal; si `hidden`, no muestra lo que se escribe.
 * @param {string} question
 * @returns {Promise<string>}
 */
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    const internals = /** @type {any} */ (rl)
    let muted = false
    if (hidden) {
      const write = internals._writeToOutput.bind(rl)
      internals._writeToOutput = (/** @type {string} */ text) => write(muted ? '' : text)
    }
    rl.question(question, (answer) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer)
    })
    muted = hidden
  })
}

/** @param {string} label @param {string} emailVar @param {string} passwordVar */
async function credentials(label, emailVar, passwordVar) {
  let email = (env[emailVar] ?? '').trim()
  let password = env[passwordVar] ?? ''
  if ((!email || !password) && !process.stdin.isTTY) {
    fail(`Faltan ${emailVar} / ${passwordVar} para iniciar sesión (${label})`)
    return null
  }
  if (!email) email = (await ask(`  Correo (${label}): `)).trim()
  if (!password) password = await ask(`  Contraseña (${label}): `, true)
  return { email, password }
}

/** @param {string} url @param {string} key @returns {Client} */
const newClient = (url, key) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

/** @param {Client} client @param {{ email: string; password: string }} creds */
async function signIn(client, creds) {
  const { data, error } = await client.auth.signInWithPassword(creds)
  if (error || !data.user) {
    const message = error?.message ?? 'sin usuario'
    const hint = /invalid login credentials/i.test(message)
      ? 'Revisa el correo y la contraseña, o crea el usuario en Authentication → Users → Add user (marca Auto Confirm User)'
      : /not confirmed/i.test(message)
        ? 'Confirma el usuario: créalo de nuevo con "Auto Confirm User" marcado'
        : undefined
    fail(`No se pudo iniciar sesión como ${creds.email}: ${message}`, hint)
    return null
  }
  return data.user
}

/**
 * Espera el resultado de una consulta de Supabase; si falla lanza un error con
 * una etiqueta legible.
 * @template T
 * @param {PromiseLike<{ data: T; error: { message: string } | null }>} query
 * @param {string} label
 * @returns {Promise<NonNullable<T>>}
 */
async function must(query, label) {
  const { data, error } = await query
  if (error) throw new Error(`${label}: ${error.message}`)
  if (data == null) throw new Error(`${label}: no regresó datos`)
  return /** @type {NonNullable<T>} */ (data)
}

const today = new Date().toLocaleDateString('en-CA') // AAAA-MM-DD en hora local
const cents = (/** @type {unknown} */ value) => Math.round(Number(value) * 100)
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)
const BUCKET = 'product-images'
const TABLES = ['customers', 'orders', 'products', 'payments', 'payment_allocations', 'deliveries', 'delivery_items']
const MIGRATIONS = {
  schema: 'supabase/migrations/20261204000000_pedidos_schema.sql',
  storage: 'supabase/migrations/20261204000100_product_images_storage.sql',
  realtime: 'supabase/migrations/20261204000200_realtime.sql',
}

// ─── 1. Configuración ────────────────────────────────────────────────
section(`1. Configuración (.env.local, modo "${mode}")`)

const url = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()
const misnamed = Object.keys(env).filter(
  (name) => !name.startsWith('VITE_') && /SUPABASE_(URL|ANON_KEY|PUBLISHABLE(_DEFAULT)?_KEY)$/.test(name) && env[name],
)

if (['true', '1', 'yes', 'si', 'sí', 'on'].includes((env.VITE_DEMO_MODE ?? '').trim().toLowerCase())) {
  warn('VITE_DEMO_MODE=true: la app usará la DEMO, no Supabase', 'Déjalo vacío (o en false) para usar tus datos reales')
}
if (!url || !key) {
  fail(
    'Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_PUBLISHABLE_KEY',
    misnamed.length > 0
      ? `Encontré ${misnamed.join(', ')}: cámbiales el nombre a VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY`
      : 'Copia .env.example como .env.local y llena los valores',
  )
  finish()
}
try {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) throw new Error('no https')
  ok(`URL del proyecto: ${parsed.origin}`)
} catch {
  fail('VITE_SUPABASE_URL no es una URL válida', 'Debe verse como https://tu-proyecto.supabase.co')
  finish()
}
const isJwt = /^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)
if (key.startsWith('sb_secret_') || (isJwt && /service_role/.test(Buffer.from(key.split('.')[1], 'base64url').toString()))) {
  fail('¡Pusiste una llave SECRETA! Nunca la uses en la app', 'Usa la "Publishable key" (sb_publishable_…) y considera rotar la secreta en Project Settings → API Keys')
  finish()
}
ok(key.startsWith('sb_publishable_') ? 'Llave pública (publishable)' : 'Llave pública (anon)')

// ─── 2. Conexión y autenticación ─────────────────────────────────────
section('2. Conexión y autenticación')

/** @type {{ disable_signup?: boolean; external?: Record<string, boolean> }} */
let settings
try {
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(20_000) })
  if (res.status === 401 || res.status === 403) {
    fail('Supabase rechazó la llave', 'Copia de nuevo la "Publishable key" en Project Settings → API Keys')
    finish()
  }
  if (!res.ok) {
    fail(`Respuesta inesperada de Supabase (HTTP ${res.status})`, '¿El proyecto está pausado? Revísalo en el panel de Supabase')
    finish()
  }
  settings = await res.json()
  ok('Conexión con Supabase y llave aceptada')
} catch (error) {
  const cause = /** @type {{ cause?: { code?: string } }} */ (error).cause?.code ?? ''
  const tlsProblem = /CERT|SELF_SIGNED|ISSUER/.test(cause)
  fail(
    `No se pudo conectar con ${url} (${error instanceof Error ? error.message : String(error)}${cause ? `: ${cause}` : ''})`,
    tlsProblem
      ? 'Tu red inspecciona HTTPS con un certificado propio. Prueba desde otra red (casa o datos del celular) o define NODE_EXTRA_CA_CERTS con el certificado raíz de tu empresa'
      : 'Revisa la URL, tu conexión a internet y que el proyecto no esté pausado (Supabase pausa los proyectos gratuitos inactivos)',
  )
  finish()
}
check(
  settings.disable_signup === true,
  'Registro público desactivado (solo entran los usuarios que tú crees)',
  'El registro público está ACTIVADO: cualquiera podría crear una cuenta',
  'Authentication → Sign In / Providers → desactiva "Allow new users to sign up" → Save',
)
check(
  settings.external?.email === true,
  'Inicio de sesión con correo y contraseña activado',
  'El proveedor "Email" está desactivado',
  'Authentication → Sign In / Providers → Email → actívalo',
)

// ─── 3. Base de datos sin sesión ─────────────────────────────────────
section('3. Base de datos (sin iniciar sesión)')

const anonymous = newClient(url, key)
let missingTables = 0
let openTables = 0
for (const table of TABLES) {
  const { data, error } = await anonymous.from(table).select('id').limit(1)
  if (error && (error.code === 'PGRST205' || error.code === '42P01')) missingTables += 1
  else if (error && isPermissionDenied(error)) continue
  else if (error) fail(`${table}: ${error.message}`)
  else if ((data ?? []).length > 0) {
    openTables += 1
    fail(`${table}: ¡se pueden leer datos SIN iniciar sesión!`, `Ejecuta otra vez ${MIGRATIONS.schema}`)
  } else {
    warn(`${table}: los usuarios sin sesión tienen permiso de consulta (RLS no les devuelve datos)`, `Ejecuta ${MIGRATIONS.schema} completo`)
  }
}
if (missingTables === TABLES.length) {
  fail('Las tablas de la app no existen todavía', `En SQL Editor ejecuta, en orden: ${Object.values(MIGRATIONS).join(' → ')}`)
  finish()
} else if (missingTables > 0) {
  fail(`Faltan ${missingTables} tabla(s) de la app`, `Ejecuta ${MIGRATIONS.schema} completo`)
} else if (openTables === 0) {
  ok('Las 7 tablas existen y están cerradas para usuarios sin sesión')
}
{
  const { error } = await anonymous.rpc('set_delivery_delivered', { p_delivery_id: randomUUID(), p_delivered_date: null })
  if (error?.code === 'PGRST202') fail('No existe la función set_delivery_delivered', `Ejecuta ${MIGRATIONS.schema}`)
  else check(isPermissionDenied(error), 'Las funciones de entregas no se pueden usar sin sesión', 'Las funciones de entregas se pueden llamar sin sesión', `Ejecuta ${MIGRATIONS.schema}`)
}

if (!wantsLogin) finish(false)

// ─── 4. Sesión ───────────────────────────────────────────────────────
section('4. Inicio de sesión')

const firstCreds = await credentials('usuario principal', 'VERIFY_EMAIL', 'VERIFY_PASSWORD')
if (!firstCreds) finish(true)
const client = newClient(url, key)
const user = await signIn(client, firstCreds)
if (!user) finish(true)
ok(`Sesión iniciada como ${user.email ?? firstCreds.email}`)

const tag = `Verificación ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
/** @type {{ customerId?: string; orderId?: string; deliveryId?: string; productId?: string; images: string[] }} */
const created = { images: [] }
const bucket = client.storage.from(BUCKET)

try {
  // ─── 5. Guardar y leer ─────────────────────────────────────────────
  section('5. Guardar y leer datos reales')

  const customer = await must(
    client.from('customers').insert({ name: tag, notes: 'Dato de prueba de npm run verify:supabase (se borra solo).' }).select().single(),
    'Crear cliente',
  )
  created.customerId = customer.id
  check(customer.owner_id === user.id, 'Cliente guardado a tu nombre (owner_id = tu usuario)', 'El cliente no quedó a tu nombre')

  const order = await must(
    client.from('orders').insert({ order_number: `VER-${Date.now().toString(36).toUpperCase()}`, shipping_cost: 99.9 }).select().single(),
    'Crear pedido',
  )
  created.orderId = order.id
  const product = await must(
    client
      .from('products')
      .insert({ order_id: order.id, customer_id: customer.id, name: `${tag} · producto`, quantity: 2, unit_cost: 50, unit_price: 100.1, status: 'received' })
      .select()
      .single(),
    'Crear producto',
  )
  created.productId = product.id
  ok('Pedido y producto guardados (2 × $100.10 = $200.20)')

  /** Lo repartido a un producto según la base de datos, en centavos. */
  const allocatedCents = async (/** @type {string} */ productId) => {
    const rows = await must(client.from('payment_allocations').select('amount').eq('product_id', productId), 'Leer reparto de pagos')
    return rows.reduce((sum, row) => sum + cents(row.amount), 0)
  }

  await must(client.from('payments').insert({ customer_id: customer.id, amount: 150.15, method: 'cash' }).select().single(), 'Registrar pago parcial')
  check((await allocatedCents(product.id)) === 15015, 'Pago parcial registrado y repartido en la misma operación ($150.15)', 'El pago parcial no se repartió como se esperaba')
  await must(client.from('payments').insert({ customer_id: customer.id, amount: 50.05, method: 'transfer' }).select().single(), 'Registrar pago final')
  check((await allocatedCents(product.id)) === 20020, 'Pago final: producto pagado completo ($200.20, decimales exactos)', 'El pago final no se repartió como se esperaba')

  {
    const { error } = await client.from('payment_allocations').delete().eq('product_id', product.id)
    const remaining = await allocatedCents(product.id)
    check(isPermissionDenied(error) || remaining === 20020, 'El reparto de pagos no se puede alterar a mano', 'Se pudo borrar el reparto de pagos')
  }
  {
    const { error } = await client.from('payments').insert({ customer_id: customer.id, amount: -5 })
    check(Boolean(error), 'La base de datos rechaza montos inválidos', 'Se aceptó un pago negativo', `Ejecuta ${MIGRATIONS.schema}`)
  }
  {
    const { error } = await client.from('customers').insert({ name: tag, owner_id: randomUUID() })
    check(isPermissionDenied(error) || /row-level security/i.test(error?.message ?? ''), 'No se pueden crear datos a nombre de otro usuario (RLS)', 'RLS no bloqueó un registro a nombre de otro usuario')
  }

  const delivery = await must(
    client.rpc('save_delivery', {
      p_delivery_id: null,
      p_customer_id: customer.id,
      p_location: 'Verificación',
      p_scheduled_date: today,
      p_scheduled_time: '18:30',
      p_delivered_date: null,
      p_notes: null,
      p_product_ids: [product.id],
    }),
    'Programar entrega',
  )
  created.deliveryId = delivery.id
  const statusOf = async () => (await must(client.from('products').select('status').eq('id', product.id).single(), 'Leer producto')).status
  check((await statusOf()) === 'ready', 'Entrega programada: el producto pasó a "Listo para entrega"', 'La entrega no actualizó el producto')
  await must(client.rpc('set_delivery_delivered', { p_delivery_id: delivery.id, p_delivered_date: today }), 'Marcar entregada')
  check((await statusOf()) === 'delivered', 'Entrega marcada como realizada: el producto quedó "Entregado"', 'Marcar la entrega no actualizó el producto')

  {
    // Persistencia: otra sesión (como otro dispositivo) lee lo guardado.
    const device = newClient(url, key)
    if (await signIn(device, firstCreds)) {
      const { data } = await device.from('customers').select('name').eq('id', customer.id).maybeSingle()
      check(data?.name === tag, 'Los datos persisten: otra sesión (otro dispositivo) los lee', 'Otra sesión no encontró los datos guardados')
      await device.auth.signOut({ scope: 'local' })
    }
  }

  // ─── 6. Tiempo real ────────────────────────────────────────────────
  section('6. Tiempo real (sincronización entre dispositivos)')
  if (typeof WebSocket === 'undefined') {
    warn('Esta versión de Node no tiene WebSocket; no puedo probar el tiempo real', 'Usa Node 22 o más reciente')
  } else {
    /**
     * received: llegó el aviso · no-event: hubo conexión pero no llegó el aviso
     * (falta la migración 3) · no-connection: no se pudo abrir la conexión
     * WebSocket (p. ej. un proxy de empresa que la bloquea).
     * @type {'received' | 'no-event' | 'no-connection'}
     */
    const outcome = await new Promise((resolve) => {
      /** @type {ReturnType<typeof setTimeout>[]} */
      const timers = []
      let subscribed = false
      let finished = false
      const touch = () => void client.from('customers').update({ notes: `Prueba de tiempo real ${Date.now()}` }).eq('id', customer.id)
      const done = (/** @type {'received' | 'no-event' | 'no-connection'} */ value) => {
        if (finished) return
        finished = true
        timers.forEach(clearTimeout)
        void client.removeChannel(channel)
        resolve(value)
      }
      const channel = client
        .channel(`verificacion-${randomUUID()}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'customers', filter: `id=eq.${customer.id}` }, () => done('received'))
        .subscribe((status) => {
          const state = String(status)
          if (state === 'SUBSCRIBED') {
            subscribed = true
            timers.push(setTimeout(touch, 1_000), setTimeout(touch, 8_000))
          }
          if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') done(subscribed ? 'no-event' : 'no-connection')
        })
      timers.push(setTimeout(() => done(subscribed ? 'no-event' : 'no-connection'), 20_000))
    })
    if (outcome === 'received') ok('Los cambios llegan al instante a los demás dispositivos')
    else if (outcome === 'no-event') fail('Hubo conexión de tiempo real, pero no llegó el aviso del cambio en 20 s', `Ejecuta ${MIGRATIONS.realtime}`)
    else {
      warn(
        'No se pudo abrir la conexión de tiempo real desde esta red, así que no pude comprobarlo',
        'Algunas redes de empresa bloquean WebSocket. Repite la prueba desde otra red (casa o datos del celular) y revisa en verify_installation.sql la fila "Tiempo real activado en 6 tablas"',
      )
    }
  }

  // ─── 7. Fotos privadas ─────────────────────────────────────────────
  section('7. Fotos privadas (Storage)')
  const imagePath = `${user.id}/verificacion-${randomUUID()}.png`
  const upload = await bucket.upload(imagePath, new Blob([PNG_1x1], { type: 'image/png' }), { contentType: 'image/png', upsert: false })
  if (upload.error) {
    fail(
      `No se pudo subir una foto: ${upload.error.message}`,
      /not found/i.test(upload.error.message) ? `Ejecuta ${MIGRATIONS.storage} (crea el bucket)` : `Ejecuta ${MIGRATIONS.storage} (políticas de fotos)`,
    )
  } else {
    created.images.push(imagePath)
    ok('Foto subida a tu carpeta privada')
    const signed = await bucket.createSignedUrl(imagePath, 60)
    const signedOk = signed.data ? (await fetch(signed.data.signedUrl)).ok : false
    check(signedOk, 'La foto se abre con un enlace firmado temporal', 'No se pudo abrir la foto con enlace firmado')
    const publicRes = await fetch(bucket.getPublicUrl(imagePath).data.publicUrl)
    check(
      !publicRes.ok,
      'La foto NO se puede abrir sin permiso (bucket privado)',
      '¡La foto se puede abrir sin permiso! El bucket es público',
      'Storage → product-images → Edit bucket → desactiva "Public bucket"',
    )
    const intruder = `${randomUUID()}/intruso.png`
    const foreign = await bucket.upload(intruder, new Blob([PNG_1x1], { type: 'image/png' }), { contentType: 'image/png' })
    if (!foreign.error) created.images.push(intruder)
    check(Boolean(foreign.error), 'No se puede subir a la carpeta de otro usuario', 'Se pudo subir a una carpeta ajena', `Ejecuta ${MIGRATIONS.storage}`)
    const textPath = `${user.id}/verificacion-${randomUUID()}.txt`
    const notImage = await bucket.upload(textPath, new Blob(['hola'], { type: 'text/plain' }), { contentType: 'text/plain' })
    if (!notImage.error) {
      created.images.push(textPath)
      warn('El bucket acepta archivos que no son imágenes', 'Storage → product-images → Edit bucket → Allowed MIME types: image/jpeg, image/png, image/webp')
    } else ok('Solo se aceptan imágenes (JPG, PNG, WebP)')
  }

  // ─── 8. Aislamiento entre usuarios ─────────────────────────────────
  section('8. Aislamiento entre usuarios (Row Level Security)')
  if (!wantsSecondUser) {
    console.log('  · Para probarlo crea un segundo usuario de prueba y ejecuta: npm run verify:supabase -- --login --second-user')
  } else {
    const secondCreds = await credentials('SEGUNDO usuario', 'VERIFY_EMAIL_2', 'VERIFY_PASSWORD_2')
    const other = newClient(url, key)
    const otherUser = secondCreds ? await signIn(other, secondCreds) : null
    if (otherUser && otherUser.id === user.id) fail('El segundo usuario es el mismo que el primero', 'Usa otra cuenta')
    else if (otherUser) {
      const ids = /** @type {Record<string, string>} */ ({
        customers: customer.id,
        orders: order.id,
        products: product.id,
        deliveries: delivery.id,
      })
      let seen = 0
      for (const [table, id] of Object.entries(ids)) {
        const { data } = await other.from(table).select('id').eq('id', id)
        seen += (data ?? []).length
      }
      for (const table of ['payments', 'deliveries']) {
        const { data } = await other.from(table).select('id').eq('customer_id', customer.id)
        seen += (data ?? []).length
      }
      for (const table of ['payment_allocations', 'delivery_items']) {
        const { data } = await other.from(table).select('id').eq('product_id', product.id)
        seen += (data ?? []).length
      }
      check(seen === 0, 'El segundo usuario NO ve tus clientes, pedidos, productos, pagos ni entregas', '¡El segundo usuario puede ver tus datos!')

      const updated = await other.from('customers').update({ name: 'Modificado por otro usuario' }).eq('id', customer.id).select()
      const deleted = await other.from('orders').delete().eq('id', order.id).select()
      check(
        (updated.data ?? []).length === 0 && (deleted.data ?? []).length === 0,
        'El segundo usuario NO puede modificar ni borrar tus datos',
        '¡El segundo usuario pudo modificar o borrar tus datos!',
      )
      const linked = await other.from('products').insert({ customer_id: customer.id, name: 'Intruso' }).select()
      check(Boolean(linked.error), 'El segundo usuario NO puede ligar datos a tus clientes', '¡El segundo usuario ligó un producto a tu cliente!')
      if (created.images[0]) {
        const download = await other.storage.from(BUCKET).download(created.images[0])
        check(Boolean(download.error), 'El segundo usuario NO puede ver tus fotos', '¡El segundo usuario pudo descargar tu foto!')
      }
      await other.auth.signOut({ scope: 'local' })
    }
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  // ─── Limpieza ──────────────────────────────────────────────────────
  section('Limpieza')
  let leftovers = 0
  if (created.images.length > 0) {
    const { error } = await bucket.remove(created.images)
    if (error) leftovers += 1
  }
  // Borrar el cliente borra en cascada sus productos, pagos, repartos y entregas.
  if (created.customerId) {
    const { error } = await client.from('customers').delete().eq('id', created.customerId)
    if (error) leftovers += 1
  }
  if (created.orderId) {
    const { error } = await client.from('orders').delete().eq('id', created.orderId)
    if (error) leftovers += 1
  }
  if (created.customerId) {
    const { data } = await client.from('customers').select('id').eq('id', created.customerId)
    leftovers += (data ?? []).length
  }
  if (leftovers === 0) ok('Datos de prueba borrados')
  else warn('No se pudieron borrar algunos datos de prueba', `Bórralos desde la app: cliente "${tag}" y su pedido VER-…`)
  await client.auth.signOut({ scope: 'local' })
}

finish(true)
