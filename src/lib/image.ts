import { MAX_IMAGE_BYTES } from './constants'

export class ImageError extends Error {}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Algunos navegadores no soportan opciones o el formato: intentamos con <img>.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new ImageError('No pudimos leer la imagen. Usa una foto JPG, PNG o WEBP.')
  }
}

/**
 * Reduce la foto (máx. `maxSize` px por lado) y la convierte a JPEG.
 * Así las fotos del celular pesan ~200 KB en lugar de varios MB.
 */
export async function prepareImage(file: File, maxSize = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) {
    throw new ImageError('El archivo seleccionado no es una imagen.')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ImageError('La imagen es demasiado grande (máximo 15 MB).')
  }
  const { source, width, height, close } = await decode(file)
  try {
    const scale = Math.min(1, maxSize / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale))
    const h = Math.max(1, Math.round(height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageError('Tu navegador no pudo procesar la imagen.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(source, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new ImageError('No pudimos procesar la imagen.')
    return blob
  } finally {
    close()
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen'))
    reader.readAsDataURL(blob)
  })
}
