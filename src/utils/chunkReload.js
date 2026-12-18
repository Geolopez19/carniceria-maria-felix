const CHUNK_RELOAD_KEY = 'gl_chunk_reload_attempted'

const CHUNK_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'failed to load module script',
  'is not a valid javascript mime type',
  'strict mime',
  'mime type',
  'text/html',
  'unexpected token <',
  "unexpected token '<'"
]

function getStorage() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}

export function isChunkLoadError(error) {
  if (!error) return false
  if (error?.name === 'ChunkLoadError') return true

  const parts = [
    typeof error === 'string' ? error : error?.message,
    error?.cause?.message
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return CHUNK_ERROR_PATTERNS.some((pattern) => parts.includes(pattern))
}

export function triggerChunkReload(targetUrl = null) {
  const storage = getStorage()
  try {
    if (storage?.getItem(CHUNK_RELOAD_KEY) === '1') {
      return false
    }
    storage?.setItem(CHUNK_RELOAD_KEY, '1')
  } catch {
    // Continuar con la recarga aunque sessionStorage esté restringido
  }

  if (typeof window === 'undefined' || !window.location) return false

  if (typeof targetUrl === 'string' && targetUrl.length > 0) {
    window.location.assign(targetUrl)
  } else {
    window.location.reload()
  }
  return true
}

export function clearChunkReloadFlag() {
  try {
    getStorage()?.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // Ignorar si sessionStorage no está disponible
  }
}

export async function loadWithChunkRetry(importer) {
  try {
    return await importer()
  } catch (error) {
    if (isChunkLoadError(error) && triggerChunkReload()) {
      // Mantener la promesa pendiente mientras el navegador recarga
      return new Promise(() => {})
    }
    throw error
  }
}

export function registerPreloadErrorHandler() {
  if (typeof window === 'undefined') return
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    triggerChunkReload()
  })
}
