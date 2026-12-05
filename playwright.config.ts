import { defineConfig, devices } from '@playwright/test'

// Pruebas en navegador real (celular y computadora) contra la app en modo
// demostración: nunca tocan datos de producción.
// Usa Google Chrome instalado. Sin Chrome: `npx playwright install chromium`
// y ejecuta con PLAYWRIGHT_CHANNEL=chromium.
const PORT = 4175
const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'chrome'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'], channel } },
    { name: 'computadora', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 }, channel } },
  ],
  webServer: {
    command: `npx vite --mode demo --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
