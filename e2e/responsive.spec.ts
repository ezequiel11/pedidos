import { expect, test, type Page } from '@playwright/test'

// Navegador real en celular (Pixel 7) y computadora, en modo demostración.

const ROUTES = ['/', '/pedidos', '/clientes', '/entregas']

async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}

async function expectNoHorizontalScroll(page: Page, where: string) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll, `desbordamiento horizontal en ${where}`).toBeLessThanOrEqual(client)
  // Ningún botón o enlace tiene texto que se salga de su caja.
  const overflowing = await page.evaluate(() => {
    const problems: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('button, a, [role="button"]')) {
      if (!el.checkVisibility()) continue
      if (getComputedStyle(el).textOverflow === 'ellipsis') continue
      if (el.scrollWidth > el.clientWidth + 1) {
        problems.push(`"${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${el.scrollWidth}>${el.clientWidth}px`)
      }
    }
    return problems
  })
  expect(overflowing, `botones con texto desbordado en ${where}`).toEqual([])
}

async function detailPaths(page: Page) {
  await open(page, '/pedidos')
  const order = await page.locator('main a[href^="/pedidos/"]').first().getAttribute('href')
  await open(page, '/clientes')
  const customer = await page.locator('main a[href^="/clientes/"]').first().getAttribute('href')
  return [order, customer].filter((p): p is string => Boolean(p))
}

test.beforeEach(async ({ page }) => {
  // Cada prueba empieza con los datos de ejemplo recién generados.
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
})

test('ninguna pantalla se desborda a lo ancho', async ({ page, isMobile }) => {
  const paths = [...ROUTES, ...(await detailPaths(page))]
  expect(paths.length).toBe(ROUTES.length + 2)
  const widths = isMobile ? [320, 360, 390, 412] : [768, 1024, 1280, page.viewportSize()!.width, 1440, 1920]
  for (const width of widths) {
    await page.setViewportSize({ width, height: page.viewportSize()!.height })
    for (const path of paths) {
      await open(page, path)
      await expectNoHorizontalScroll(page, `${path} a ${width}px`)
    }
  }
})

test('la navegación se adapta al dispositivo', async ({ page, isMobile }) => {
  await open(page, '/')
  const sidebar = page.locator('aside')
  const bottomNav = page.locator('nav.fixed')
  if (isMobile) {
    await expect(bottomNav).toBeVisible()
    await expect(sidebar).toBeHidden()
    await bottomNav.getByRole('link', { name: /Clientes/ }).click()
  } else {
    await expect(sidebar).toBeVisible()
    await expect(bottomNav).toBeHidden()
    await sidebar.getByRole('link', { name: /Clientes/ }).click()
  }
  await expect(page).toHaveURL(/\/clientes$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible()
})

test('los formularios caben en la pantalla y los datos sobreviven a recargar', async ({ page, isMobile }) => {
  await open(page, '/pedidos')
  // En celular se usa el botón flotante "Pedido"; en computadora, el botón del encabezado.
  const trigger = isMobile
    ? page.getByRole('button', { name: 'Pedido', exact: true })
    : page.getByRole('button', { name: 'Nuevo pedido' }).filter({ visible: true }).first()
  await trigger.click()
  const sheet = page.getByRole('dialog', { name: 'Nuevo pedido' })
  await expect(sheet).toBeVisible()
  const viewport = page.viewportSize()!
  // Espera a que termine la animación de entrada y revisa que el panel quepa a lo ancho.
  await expect
    .poll(async () => {
      const box = await sheet.boundingBox()
      return box !== null && box.x >= -1 && box.x + box.width <= viewport.width + 1
    })
    .toBe(true)
  await expectNoHorizontalScroll(page, 'formulario de pedido')

  const save = sheet.getByRole('button', { name: 'Crear pedido' })
  await save.scrollIntoViewIfNeeded()
  await expect(save).toBeInViewport()
  await sheet.getByLabel(/Referencia de SHEIN/).fill('E2E-REF')
  await save.click()
  await expect(page.getByRole('heading', { name: /Pedido P-0005/ })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: /Pedido P-0005/ })).toBeVisible()
  await expect(page.getByText('E2E-REF').first()).toBeVisible()
})
