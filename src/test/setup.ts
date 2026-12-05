import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Las pruebas de base de datos corren en Node (sin DOM).
if (typeof window !== 'undefined') {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })

  // jsdom no implementa scrollTo
  window.scrollTo = () => {}
}
