// Turns a chosen picture into a data address small enough to autosave.

const MAX_SIDE = 1200
/** Browsers allow about 5 million characters for the whole saved project. */
const MAX_LENGTH = 1_500_000
/** Redrawing these would lose animation or sharpness. */
const KEEP_AS_IS = ['image/gif', 'image/svg+xml']

function asDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsDataURL(file)
  })
}

async function shrink(file: Blob) {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture this browser can open.')
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/webp', 0.85)
}

export async function readImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose a picture file.')
  }
  const url = KEEP_AS_IS.includes(file.type)
    ? await asDataUrl(file)
    : await shrink(file)
  if (url.length > MAX_LENGTH) {
    throw new Error('That picture is too large. Try a smaller one.')
  }
  return url
}
