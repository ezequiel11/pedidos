import { useEffect, useRef } from 'react'

// Pila global de capas (hojas, diálogos) para que Escape cierre solo la superior
// y el fondo no se desplace mientras haya alguna abierta.
const stack: symbol[] = []

export function useOverlayLayer(onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const token = Symbol('overlay')
    stack.push(token)
    const previousFocus = document.activeElement as HTMLElement | null
    if (stack.length === 1) {
      document.body.style.overflow = 'hidden'
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && stack[stack.length - 1] === token) {
        event.preventDefault()
        closeRef.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const index = stack.indexOf(token)
      if (index >= 0) stack.splice(index, 1)
      if (stack.length === 0) document.body.style.overflow = ''
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus({ preventScroll: true })
    }
  }, [])
}
