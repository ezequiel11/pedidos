import { expect, test, type Locator, type Page } from '@playwright/test'

// Regresión: los botones del pie de los paneles (Cancelar / Guardar) deben
// verse completos y poder presionarse en cualquier ancho de pantalla, y nada
// dentro del panel debe salirse a lo ancho.

const MOBILE = [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]
const DESKTOP = [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
})

async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}

/** Presiona el primer botón visible de la lista (encabezado en computadora, botón flotante en celular). */
async function clickVisible(page: Page, names: string[]) {
  for (const name of names) {
    const button = page.getByRole('button', { name, exact: true }).filter({ visible: true })
    if ((await button.count()) > 0) return button.first().click()
  }
  throw new Error(`No hay ningún botón visible: ${names.join(', ')}`)
}

/** Revisa que el panel, sus controles y los botones del pie quepan en la pantalla. */
async function expectSheetFits(page: Page, sheet: Locator, where: string) {
  const viewport = page.viewportSize()!
  await expect(sheet).toBeVisible()
  // Si la página de fondo es más ancha que la pantalla, el celular aleja la
  // vista y el panel "fijo" se ensancha con ella.
  const layout = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(layout.scroll, `la página detrás del panel se desborda a lo ancho (${where})`).toBeLessThanOrEqual(layout.client)
  // Espera a que termine la animación de entrada.
  await expect
    .poll(
      async () => {
        const box = await sheet.boundingBox()
        return box !== null && box.x >= -1 && box.x + box.width <= viewport.width + 1 && box.y >= -1 && box.y + box.height <= viewport.height + 1
      },
      { message: `el panel no cabe en la pantalla (${where})` },
    )
    .toBe(true)

  const outside = await sheet.evaluate((panel) => {
    const bounds = panel.getBoundingClientRect()
    const problems: string[] = []
    for (const el of panel.querySelectorAll<HTMLElement>('button, a, input, select, textarea, label, [role="button"]')) {
      const rect = el.getBoundingClientRect()
      if (rect.width <= 1 || rect.height <= 1) continue
      // Las tiras con desplazamiento horizontal intencional (miniaturas) pueden pasarse del borde.
      if (el.parentElement?.closest('.overflow-x-auto')) continue
      if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) {
        const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)
        problems.push(`${el.tagName.toLowerCase()} "${text}" ocupa ${Math.round(rect.left)}–${Math.round(rect.right)}px`)
      }
    }
    for (const el of [panel, ...panel.querySelectorAll<HTMLElement>('*')]) {
      if (el.classList.contains('overflow-x-auto')) continue
      const style = getComputedStyle(el)
      // Los textos recortados con "…" son intencionales (nombres largos).
      if (style.textOverflow === 'ellipsis' && !el.closest('footer')) continue
      if (style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
        problems.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join('.')} se desplaza a lo ancho`)
      }
    }
    return { problems, panel: `${Math.round(bounds.left)}–${Math.round(bounds.right)}px` }
  })
  expect(outside.problems, `elementos fuera del panel (${outside.panel}) en ${where}`).toEqual([])

  const footerButtons = sheet.locator('footer button')
  const count = await footerButtons.count()
  expect(count, `el panel no tiene botones en el pie (${where})`).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const button = footerButtons.nth(i)
    await expect(button, `botón ${i + 1} del pie fuera de la pantalla (${where})`).toBeInViewport({ ratio: 1 })
    // El texto se lee completo: no se recorta ni se sale del botón.
    const clipped = await button.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return [el, ...el.querySelectorAll('*')].some((node) => {
        const r = node.getBoundingClientRect()
        return node.scrollWidth > node.clientWidth + 1 || r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1
      })
    })
    expect(clipped, `texto recortado en "${await button.innerText()}" (${where})`).toBe(false)
    // Que nada lo tape y reciba el clic donde está, sin desplazar la página.
    await button.click({ trial: true, force: false })
  }
}

async function closeSheet(sheet: Locator) {
  const cancel = sheet.locator('footer').getByRole('button', { name: 'Cancelar' })
  if ((await cancel.count()) > 0) await cancel.click()
  else await sheet.getByRole('button', { name: 'Cerrar' }).click()
  await expect(sheet).toBeHidden()
}

for (const viewport of [...MOBILE, ...DESKTOP]) {
  const isPhoneWidth = viewport.width < 768
  const label = `${viewport.width}×${viewport.height}`

  test.describe(`a ${label}`, () => {
    test.beforeEach(async ({ page, isMobile }) => {
      // Anchos de celular en el proyecto "celular" y los demás en "computadora".
      test.skip(isMobile !== isPhoneWidth, 'otro proyecto cubre este ancho')
      await page.setViewportSize(viewport)
    })

    test('crear y editar un cliente con ambos botones visibles', async ({ page }) => {
      const name = `Cliente E2E ${viewport.width}`
      await open(page, '/clientes')

      // Cancelar funciona y cierra sin guardar.
      await clickVisible(page, ['Nuevo cliente', 'Cliente'])
      let sheet = page.getByRole('dialog', { name: 'Nuevo cliente' })
      await expectSheetFits(page, sheet, `nuevo cliente a ${label}`)
      await closeSheet(sheet)

      // Crear: con notas largas para que el contenido necesite desplazarse.
      await clickVisible(page, ['Nuevo cliente', 'Cliente'])
      sheet = page.getByRole('dialog', { name: 'Nuevo cliente' })
      await sheet.getByLabel(/^Nombre/).fill(name)
      await sheet.getByLabel('Teléfono').fill('5512345678')
      await sheet.getByLabel('Dirección de entrega').fill('Av. Siempre Viva 742, Col. Centro, Monterrey, Nuevo León')
      await sheet.getByLabel('Notas').fill('Prefiere entregas por la tarde.\n'.repeat(8))
      await expectSheetFits(page, sheet, `nuevo cliente con datos a ${label}`)
      const save = sheet.getByRole('button', { name: 'Guardar cliente' })
      await expect(sheet.getByRole('button', { name: 'Cancelar' })).toBeInViewport({ ratio: 1 })
      await expect(save).toBeInViewport({ ratio: 1 })
      await save.click()
      await expect(sheet).toBeHidden()

      // Editar desde el detalle del cliente.
      await page.locator('main a[href^="/clientes/"]').filter({ hasText: name }).first().click()
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
      await page.getByRole('button', { name: 'Editar', exact: true }).click()
      sheet = page.getByRole('dialog', { name: 'Editar cliente' })
      await expectSheetFits(page, sheet, `editar cliente a ${label}`)
      await sheet.getByLabel(/^Nombre/).fill(`${name} editado`)
      const saveChanges = sheet.getByRole('button', { name: 'Guardar cambios' })
      await expect(saveChanges).toBeInViewport({ ratio: 1 })
      await saveChanges.click()
      await expect(sheet).toBeHidden()

      // Se guardó de verdad: sobrevive a recargar.
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: `${name} editado` })).toBeVisible()
    })

    test('los demás paneles caben en la pantalla', async ({ page }) => {
      const checks: Array<{ path: string; open: (page: Page) => Promise<unknown>; where: string }> = [
        { path: '/pedidos', where: 'nuevo pedido', open: (p) => clickVisible(p, ['Nuevo pedido', 'Pedido']) },
        { path: '/pedidos?vista=productos', where: 'nuevo producto', open: (p) => clickVisible(p, ['Producto']) },
        {
          path: '/pedidos?vista=productos',
          where: 'detalle de producto',
          open: (p) => p.locator('main [role="button"]').first().click(),
        },
        { path: '/clientes?vista=pagos', where: 'registrar pago', open: (p) => clickVisible(p, ['Registrar pago', 'Pago']) },
        { path: '/entregas', where: 'programar entrega', open: (p) => clickVisible(p, ['Programar entrega', 'Entrega']) },
        {
          path: '/entregas?vista=programadas',
          where: 'detalle de entrega',
          open: (p) => p.locator('main [role="button"]').first().click(),
        },
      ]
      for (const check of checks) {
        await open(page, check.path)
        await check.open(page)
        const sheet = page.getByRole('dialog')
        await expectSheetFits(page, sheet, `${check.where} a ${label}`)
        await closeSheet(sheet)
      }

      // Editar un pedido y agregarle productos sin pedido.
      await open(page, '/pedidos')
      await page.locator('main a[href^="/pedidos/"]').first().click()
      await page.getByRole('button', { name: 'Editar', exact: true }).filter({ visible: true }).first().click()
      let sheet = page.getByRole('dialog')
      await expectSheetFits(page, sheet, `editar pedido a ${label}`)
      await closeSheet(sheet)
      const assign = page.getByRole('button', { name: /Agregar sin pedido/ })
      if ((await assign.count()) > 0) {
        await assign.first().click()
        sheet = page.getByRole('dialog', { name: 'Agregar productos sin pedido' })
        await expectSheetFits(page, sheet, `agregar productos a ${label}`)
        await closeSheet(sheet)
      }
    })
  })
}
