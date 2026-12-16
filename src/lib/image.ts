export const AVATAR_INPUT_MAX_BYTES = 1_000_000
export const AVATAR_INPUT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export interface ImageDimensions {
  width: number
  height: number
}

export interface DownscaleOptions {
  max?: number
  type?: string
  quality?: number
}

export function fitWithin(width: number, height: number, max: number): ImageDimensions {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 }
  if (width <= max && height <= max) return { width, height }
  const scale = Math.min(max / width, max / height)
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

async function loadSource(file: Blob): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not decode image'))
      image.src = url
    })
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

export async function downscaleImage(file: Blob, opts: DownscaleOptions = {}): Promise<Blob> {
  const { max = 256, type = 'image/webp', quality = 0.78 } = opts
  const loaded = await loadSource(file)
  try {
    const { width, height } = fitWithin(loaded.width, loaded.height, max)
    if (width === 0 || height === 0) throw new Error('Image has no dimensions')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is unavailable')
    context.drawImage(loaded.source, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image'))),
        type,
        quality,
      )
    })
  } finally {
    loaded.cleanup()
  }
}
