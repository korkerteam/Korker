const DEFAULT_MAX_WIDTH = 1920
const DEFAULT_MAX_HEIGHT = 1920
const DEFAULT_MAX_SIZE_MB = 5
const DEFAULT_QUALITY = 0.85
const MIN_QUALITY = 0.4
const MAX_ATTEMPTS = 5

export function formatSize(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value < 0) return '0 B'
  if (value < 1024) return value + ' B'
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB'
  return (value / (1024 * 1024)).toFixed(1) + ' MB'
}

function clampDimension(value, fallback) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.round(parsed)
}

function validateQuality(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_QUALITY
  return Math.min(1, Math.max(0.1, parsed))
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Nie udało się przetworzyć obrazu'))
            return
          }
          resolve(blob)
        },
        type,
        quality,
      )
    } catch (error) {
      reject(error)
    }
  })
}

function loadImage(objectUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Nie udało się odczytać obrazu'))
    image.src = objectUrl
  })
}

/**
 * Compress an image in the browser.
 *
 * - `maxSizeMB` has a default but is validated (non-finite/<=0 falls back).
 * - Transparency is preserved by encoding PNG when `preserveTransparency` is
 *   set for a source format that supports it.
 * - Object URLs are always revoked; canvas/context/toBlob nulls are handled.
 * - EXIF metadata is intentionally stripped because the image is re-encoded.
 */
export async function compressImage(
  file,
  {
    maxWidth = DEFAULT_MAX_WIDTH,
    maxHeight = DEFAULT_MAX_HEIGHT,
    maxSizeMB = DEFAULT_MAX_SIZE_MB,
    quality = DEFAULT_QUALITY,
    preserveTransparency = false,
  } = {},
) {
  if (!file || typeof file !== 'object' || typeof file.type !== 'string') {
    throw new Error('Nieprawidłowy plik obrazu')
  }
  if (!file.type.startsWith('image/')) return file
  if (typeof document === 'undefined' || typeof URL === 'undefined') return file

  const safeMaxWidth = clampDimension(maxWidth, DEFAULT_MAX_WIDTH)
  const safeMaxHeight = clampDimension(maxHeight, DEFAULT_MAX_HEIGHT)
  const safeMaxSizeMB =
    Number.isFinite(Number(maxSizeMB)) && Number(maxSizeMB) > 0
      ? Number(maxSizeMB)
      : DEFAULT_MAX_SIZE_MB
  const maxBytes = safeMaxSizeMB * 1024 * 1024
  const initialQuality = validateQuality(quality)
  const keepTransparency =
    preserveTransparency && ['image/png', 'image/webp', 'image/gif'].includes(file.type)
  const outputType = keepTransparency ? 'image/png' : 'image/jpeg'

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const sourceWidth = Math.round(image.naturalWidth || image.width)
    const sourceHeight = Math.round(image.naturalHeight || image.height)
    if (!sourceWidth || !sourceHeight) {
      throw new Error('Obraz ma nieprawidłowe wymiary')
    }

    let w = sourceWidth
    let h = sourceHeight
    const factor = Math.min(safeMaxWidth / w, safeMaxHeight / h, 1)
    if (factor < 1) {
      w = Math.max(1, Math.round(w * factor))
      h = Math.max(1, Math.round(h * factor))
    }

    const canvas = document.createElement('canvas')
    if (!canvas) throw new Error('Nie udało się utworzyć obszaru roboczego obrazu')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Nie udało się przetworzyć obrazu')

    let blob = null

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      canvas.width = w
      canvas.height = h
      ctx.clearRect(0, 0, w, h)
      if (!keepTransparency) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
      }
      ctx.drawImage(image, 0, 0, w, h)

      if (keepTransparency) {
        // PNG ignores the quality argument; shrink dimensions instead.
        blob = await canvasToBlob(canvas, outputType)
        if (blob.size <= maxBytes) break
      } else {
        let q = Math.max(initialQuality, MIN_QUALITY)
        do {
          blob = await canvasToBlob(canvas, outputType, q)
          if (blob.size <= maxBytes) break
          q = Math.round((q - 0.1) * 100) / 100
        } while (q >= MIN_QUALITY)
        if (blob.size <= maxBytes) break
      }

      w = Math.max(1, Math.round(w * 0.7))
      h = Math.max(1, Math.round(h * 0.7))
    }

    if (!blob) throw new Error('Nie udało się przetworzyć obrazu')

    // If re-encoding made the file larger and it already fits, keep the original.
    if (
      blob.size >= file.size &&
      file.size <= maxBytes &&
      w === sourceWidth &&
      h === sourceHeight
    ) {
      return file
    }

    const extension = outputType === 'image/png' ? '.png' : '.jpg'
    const name = String(file.name || 'obraz').replace(/\.[^.]+$/, '') + extension
    return new File([blob], name, { type: outputType })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
