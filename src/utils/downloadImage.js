import { showSuccess, handleError } from './errorHandler'
import { formatDateTime, formatDateOnly } from './dateUtils'
import { extractPlazos } from '../services/apartados'
import { buildCustomerOrderPricing, buildDailyReportRows, formatCurrency, round2 } from './calculations'
import { loadWithChunkRetry } from './chunkReload'

const UNSUPPORTED_COLOR_REGEX = /(?:oklch|oklab|lab|lch|color-mix)\([^)]*(?:\([^)]*\)[^)]*)*\)/g

export function formatVoucherCurrency(val) {
  return `C$ ${Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatVoucherPaymentMethod(method) {
  const m = String(method || 'efectivo').toLowerCase()
  if (m === 'tarjeta') return 'Tarjeta'
  if (m === 'transferencia') return 'Transferencia'
  if (m === 'credito' || m === 'crédito') return 'Crédito'
  return 'Efectivo'
}

function formatVoucherQty(qty) {
  const n = Number(qty ?? 0)
  if (!Number.isFinite(n)) return '0'
  return Number(n.toFixed(3)).toString()
}

function resolveQuoteFolio(order, isFactura) {
  const invoiceNum = order?.invoice_number === null || order?.invoice_number === undefined
    ? ''
    : String(order.invoice_number).trim()
  if (invoiceNum) {
    if (/^(OF-|F-|#)/i.test(invoiceNum)) return invoiceNum
    return isFactura ? `F-${invoiceNum}` : `OF-${invoiceNum}`
  }

  const orderNum = order?.number === null || order?.number === undefined
    ? ''
    : String(order.number).trim()
  if (orderNum) {
    if (/^(OF-|F-|#)/i.test(orderNum)) return orderNum
    return isFactura ? `F-${orderNum}` : `OF-${orderNum}`
  }

  return 'BORRADOR'
}

function drawCircularLogo(ctx, { cx, cy, r, logoImg, isMotoTech, fontFam }) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = isMotoTech ? '#000000' : '#FFFFFF'
  ctx.fill()
  ctx.clip()

  if (logoImg && logoImg.naturalWidth > 0) {
    const nw = logoImg.naturalWidth
    const nh = logoImg.naturalHeight
    const maxDim = isMotoTech ? r * 1.92 : r * 1.55
    const scale = Math.min(maxDim / nw, maxDim / nh)
    const dw = nw * scale
    const dh = nh * scale
    ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh)
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    ctx.fillStyle = '#23235B'
    ctx.font = `800 ${Math.round(r * 0.55)}px ${fontFam}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(isMotoTech ? 'MT' : 'MF', cx, cy + 1)
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = '#7FD8BE'
  ctx.stroke()
}

const logoCache = new Map()

export function isIOSDevice(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false
  const ua = String(nav.userAgent || '')
  return /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1)
}

async function waitForFonts(timeoutMs = 350) {
  if (typeof document === 'undefined' || !document.fonts?.ready) return
  await Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, timeoutMs))
  ])
}

function createHiDpiCanvas(width, height, preferredScale = 2) {
  const MAX_CANVAS_PIXELS = 12_000_000
  let scale = preferredScale
  while (scale > 1 && width * height * scale * scale > MAX_CANVAS_PIXELS) {
    scale = Math.max(1, Number((scale - 0.5).toFixed(2)))
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  return { canvas, ctx, scale }
}

function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || '').split(',')
  const mimeMatch = parts[0]?.match(/:(.*?);/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/png'
  const bstr = atob(parts[1] || '')
  const u8 = new Uint8Array(bstr.length)
  for (let i = 0; i < bstr.length; i += 1) {
    u8[i] = bstr.charCodeAt(i)
  }
  return new Blob([u8], { type: mime })
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob)
        } else {
          try {
            resolve(dataUrlToBlob(canvas.toDataURL('image/png', 1.0)))
          } catch {
            resolve(null)
          }
        }
      }, 'image/png', 1.0)
      return
    }
    try {
      resolve(dataUrlToBlob(canvas.toDataURL('image/png', 1.0)))
    } catch {
      resolve(null)
    }
  })
}

function openIosImagePreviewModal({ blob, blobUrl, previewUrl, fileName }) {
  const existing = document.getElementById('gl-ios-image-preview')
  if (existing) existing.remove()

  const overlay = document.createElement('div')
  overlay.id = 'gl-ios-image-preview'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:99999',
    'background:rgba(20,21,58,0.72)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:16px',
    "font-family:'Plus Jakarta Sans',system-ui,sans-serif"
  ].join(';')

  const card = document.createElement('div')
  card.style.cssText = [
    'width:100%',
    'max-width:460px',
    'max-height:90vh',
    'background:#FFFFFF',
    'border:1px solid #E1E4F0',
    'border-radius:24px',
    'display:flex',
    'flex-direction:column',
    'overflow:hidden',
    'box-shadow:0 24px 60px rgba(20,21,58,0.28)'
  ].join(';')

  const header = document.createElement('div')
  header.style.cssText = 'padding:16px 20px;border-bottom:1px solid #EAECF5;display:flex;align-items:center;justify-content:space-between;gap:12px;'

  const titleWrap = document.createElement('div')
  titleWrap.style.cssText = 'min-width:0;'
  const title = document.createElement('div')
  title.textContent = 'Comprobante listo para guardar'
  title.style.cssText = 'font-size:16px;font-weight:800;color:#14153A;'
  const sub = document.createElement('div')
  sub.textContent = fileName
  sub.style.cssText = 'font-size:12px;color:#54587A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'
  titleWrap.append(title, sub)

  const closeIconBtn = document.createElement('button')
  closeIconBtn.type = 'button'
  closeIconBtn.textContent = '✕'
  closeIconBtn.setAttribute('aria-label', 'Cerrar vista previa')
  closeIconBtn.style.cssText = 'width:44px;height:44px;border-radius:999px;border:1px solid #E1E4F0;background:#FFFFFF;color:#43476B;font-size:16px;font-weight:700;cursor:pointer;flex-shrink:0;'

  header.append(titleWrap, closeIconBtn)

  const hint = document.createElement('div')
  hint.textContent = 'Mantén presionada la imagen y toca «Guardar en Fotos», o usa «Compartir / Guardar».'
  hint.style.cssText = 'margin:12px 16px 0;padding:10px 14px;border-radius:14px;background:#E8EAF8;color:#23235B;font-size:12.5px;font-weight:700;line-height:1.35;'

  const body = document.createElement('div')
  body.style.cssText = 'padding:12px 16px;overflow-y:auto;flex:1;min-height:0;background:#F3F5FA;margin-top:12px;'

  const img = document.createElement('img')
  img.src = previewUrl || blobUrl
  img.alt = fileName
  img.style.cssText = 'width:100%;height:auto;display:block;border-radius:14px;-webkit-touch-callout:default;user-select:auto;'
  body.appendChild(img)

  const footer = document.createElement('div')
  footer.style.cssText = 'padding:14px 16px;border-top:1px solid #EAECF5;background:#FFFFFF;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;'

  const shareBtn = document.createElement('button')
  shareBtn.type = 'button'
  shareBtn.textContent = 'Compartir / Guardar'
  shareBtn.style.cssText = 'flex:1 1 auto;min-height:46px;padding:0 18px;border-radius:999px;border:0;background:#7FD8BE;color:#14153A;font-size:14px;font-weight:800;cursor:pointer;'

  const downloadLink = document.createElement('a')
  downloadLink.href = blobUrl || previewUrl
  downloadLink.download = fileName
  downloadLink.textContent = 'Descargar'
  downloadLink.style.cssText = 'min-height:46px;padding:0 16px;border-radius:999px;border:1px solid #E1E4F0;background:#FFFFFF;color:#23235B;font-size:13.5px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;'

  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.textContent = 'Cerrar'
  closeBtn.style.cssText = 'min-height:46px;padding:0 16px;border-radius:999px;border:1px solid #E1E4F0;background:#F3F5FA;color:#43476B;font-size:13.5px;font-weight:700;cursor:pointer;'

  footer.append(shareBtn, downloadLink, closeBtn)
  card.append(header, hint, body, footer)
  overlay.appendChild(card)
  document.body.appendChild(overlay)

  const cleanup = () => {
    document.removeEventListener('keydown', onKeyDown)
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay)
    if (blobUrl) {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
    }
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') cleanup()
  }

  closeIconBtn.addEventListener('click', cleanup)
  closeBtn.addEventListener('click', cleanup)
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) cleanup()
  })
  document.addEventListener('keydown', onKeyDown)

  shareBtn.addEventListener('click', async () => {
    try {
      const file = blob && typeof File !== 'undefined'
        ? new File([blob], fileName, { type: 'image/png' })
        : null
      if (file && typeof navigator?.share === 'function') {
        const canShareFiles = typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })
        if (canShareFiles) {
          await navigator.share({ files: [file], title: fileName })
          cleanup()
          return
        }
      }
      window.open(blobUrl || previewUrl, '_blank', 'noopener')
    } catch (err) {
      if (err?.name === 'AbortError') return
      window.open(blobUrl || previewUrl, '_blank', 'noopener')
    }
  })
}

async function triggerPngDownload(canvas, fileName) {
  const resolvedName = fileName.endsWith('.png') ? fileName : `${fileName}.png`
  const blob = await canvasToPngBlob(canvas)
  const previewUrl = canvas.toDataURL('image/png', 1.0)
  const blobUrl = blob ? URL.createObjectURL(blob) : previewUrl

  if (isIOSDevice()) {
    // 1. Intentar Hoja de Compartir nativa (iOS Safari/Chrome permite Guardar en Fotos o WhatsApp)
    try {
      const file = blob && typeof File !== 'undefined'
        ? new File([blob], resolvedName, { type: 'image/png' })
        : null
      if (file && typeof navigator?.share === 'function') {
        const canShareFiles = typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })
        if (canShareFiles) {
          await navigator.share({ files: [file], title: resolvedName })
          if (blob && blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl), 1500)
          return { url: previewUrl, cancelled: false, method: 'share' }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        if (blob && blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
        return { url: previewUrl, cancelled: true, method: 'share' }
      }
      // Si WebKit bloqueó navigator.share por pérdida de gesto tras async, continuar al modal táctil
    }

    // 2. Fallback garantizado en iOS: modal en pantalla con presión larga + botón síncrono Compartir/Guardar
    openIosImagePreviewModal({
      blob,
      blobUrl: blob ? blobUrl : null,
      previewUrl,
      fileName: resolvedName
    })
    return { url: previewUrl, cancelled: false, method: 'ios-preview' }
  }

  const link = document.createElement('a')
  link.style.display = 'none'
  link.download = resolvedName
  link.href = blobUrl
  document.body.appendChild(link)
  link.click()
  setTimeout(() => {
    if (link.parentNode) link.parentNode.removeChild(link)
    if (blob && blobUrl) URL.revokeObjectURL(blobUrl)
  }, 4000)

  return { url: previewUrl, cancelled: false, method: 'anchor' }
}

function notifyDownloadOutcome(result, defaultSuccessMsg) {
  if (result?.cancelled) return
  if (result?.method === 'share') {
    showSuccess('Imagen lista para guardar o compartir')
    return
  }
  if (result?.method === 'ios-preview') {
    showSuccess('Imagen generada: mantén presionada o toca «Compartir / Guardar»')
    return
  }
  showSuccess(defaultSuccessMsg)
}

/**
 * Calcula totales, historial, saldo, progreso y próxima cuota garantizando
 * consistencia numérica exacta entre la vista de Apartados y el comprobante.
 */
export function computeVoucherMetrics({ apartado = {}, abono = null, items = [] } = {}) {
  const displayItems = items?.length ? items : (apartado?.items || [])

  let historyAbonos = Array.isArray(apartado?.abonos) ? [...apartado.abonos] : []
  if (abono && Number(abono.monto) > 0) {
    const exists = historyAbonos.some(
      (a) =>
        (a.id && abono.id && a.id === abono.id) ||
        Number(a.numero_abono) === Number(abono.numero_abono)
    )
    if (!exists) historyAbonos.push(abono)
  }
  historyAbonos.sort((a, b) => (Number(a.numero_abono) || 0) - (Number(b.numero_abono) || 0))

  const historySum = historyAbonos.reduce((sum, a) => sum + Number(a.monto || 0), 0)
  const total = Math.max(0, Number(apartado?.total || 0))

  const isCancelado = apartado?.status === 'cancelado'
  const isEntregado = apartado?.status === 'entregado'

  let saldoPendiente
  if (abono && abono.saldo_nuevo !== undefined && abono.saldo_nuevo !== null) {
    saldoPendiente = Math.max(0, Number(abono.saldo_nuevo))
  } else if (apartado?.saldo_pendiente !== undefined && apartado?.saldo_pendiente !== null) {
    saldoPendiente = Math.max(0, Number(apartado.saldo_pendiente))
  } else {
    const baseAbonado = apartado?.total_abonado !== undefined && apartado?.total_abonado !== null
      ? Number(apartado.total_abonado)
      : historySum
    saldoPendiente = Math.max(0, total - baseAbonado)
  }

  let totalAbonado
  if (abono && abono.saldo_nuevo !== undefined && abono.saldo_nuevo !== null) {
    totalAbonado = Math.max(0, total - saldoPendiente)
  } else if (apartado?.total_abonado !== undefined && apartado?.total_abonado !== null) {
    totalAbonado = Math.max(0, Number(apartado.total_abonado))
  } else {
    totalAbonado = Math.max(0, historySum)
  }

  const isLiquidado = !isCancelado && (saldoPendiente <= 0 || apartado?.status === 'liquidado' || isEntregado)
  const progressPercent = total > 0
    ? (saldoPendiente <= 0 && !isCancelado ? 100 : Math.min(100, Math.max(0, Math.round((totalAbonado / total) * 100))))
    : 0

  const numPlazos = extractPlazos(apartado)
  let proximaCuota = 0
  if (saldoPendiente > 0 && !isCancelado) {
    const plazos = numPlazos > 0 ? numPlazos : 3
    const abonosHechos = historyAbonos.length > 0 ? historyAbonos.length : (totalAbonado > 0 ? 1 : 0)
    const plazosRestantes = Math.max(1, plazos - abonosHechos)
    proximaCuota = Math.min(saldoPendiente, Math.round((saldoPendiente / plazosRestantes) * 100) / 100)
  }

  return {
    displayItems,
    historyAbonos,
    historySum,
    total,
    totalAbonado: isCancelado ? 0 : totalAbonado,
    saldoPendiente: isCancelado ? 0 : saldoPendiente,
    progressPercent,
    numPlazos,
    proximaCuota,
    isCancelado,
    isEntregado,
    isLiquidado
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return }
    if (logoCache.has(src)) {
      resolve(logoCache.get(src))
      return
    }
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (result) logoCache.set(src, result)
      resolve(result)
    }
    const timer = setTimeout(() => finish(null), 3000)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => finish(img)
    img.onerror = () => finish(null)
    img.src = src
  })
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = typeof r === 'number'
    ? { tl: r, tr: r, br: r, bl: r }
    : { tl: 0, tr: 0, br: 0, bl: 0, ...r }
  ctx.beginPath()
  ctx.moveTo(x + rad.tl, y)
  ctx.lineTo(x + w - rad.tr, y)
  if (rad.tr) ctx.quadraticCurveTo(x + w, y, x + w, y + rad.tr)
  ctx.lineTo(x + w, y + h - rad.br)
  if (rad.br) ctx.quadraticCurveTo(x + w, y + h, x + w - rad.br, y + h)
  ctx.lineTo(x + rad.bl, y + h)
  if (rad.bl) ctx.quadraticCurveTo(x, y + h, x, y + h - rad.bl)
  ctx.lineTo(x, y + rad.tl)
  if (rad.tl) ctx.quadraticCurveTo(x, y, x + rad.tl, y)
  ctx.closePath()
}

function wrapText(ctx, text, maxWidth) {
  const str = String(text || '').trim()
  if (!str) return ['']
  const words = str.split(/\s+/)
  const lines = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      line = test
    } else {
      if (line) lines.push(line)
      // Si una palabra suelta excede el ancho, dividir por caracteres
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = ''
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) chunk += ch
          else { if (chunk) lines.push(chunk); chunk = ch }
        }
        line = chunk
      } else {
        line = word
      }
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawPill(ctx, text, x, y, { bg, color, font, padX = 12, height = 26, radius = null, align = 'left' }) {
  ctx.font = font
  const tw = ctx.measureText(text).width
  const w = Math.max(height, tw + padX * 2)
  const r = radius ?? height / 2
  const drawX = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  roundRectPath(ctx, drawX, y, w, height, r)
  ctx.fillStyle = bg
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, drawX + w / 2, y + height / 2 + 0.5)
  return w
}

/**
 * Genera y descarga el comprobante digital del apartado en PNG usando Canvas 2D nativo
 * (círculos exactos sin deformación y alineación numérica precisa).
 */
export async function downloadApartadoVoucherPNG({
  apartado,
  abono = null,
  items = [],
  business = {},
  isMotoTech = true,
  fileName = 'comprobante.png'
}) {
  if (!apartado) {
    handleError(new Error('No se encontró el apartado para generar el comprobante'))
    return
  }

  try {
    await waitForFonts()

    const metrics = computeVoucherMetrics({ apartado, abono, items })
    const logoSrc = business?.logo || (isMotoTech ? '/mototech_logo.png' : '/logo.png')
    const logoImg = await loadImage(logoSrc)

    const businessName = business?.name || (isMotoTech ? 'JyG MotoTech' : 'Carnicería María Félix')
    const contactLine = [
      business?.ruc ? `RUC: ${business.ruc}` : '',
      `Tel: ${business?.phone || '+505 8675-8928'}`
    ].filter(Boolean).join(' · ')
    const addressLine = business?.address || ''

    const W = 560
    const PAD = 24
    const CARD_X = PAD
    const CARD_W = W - PAD * 2 // 512
    const IN_PAD = 28
    const LX = CARD_X + IN_PAD // 52
    const RX = CARD_X + CARD_W - IN_PAD // 508
    const IN_W = RX - LX // 456
    const CX = W / 2
    const FONT_FAM = "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif"

    const mCanvas = document.createElement('canvas')
    const mCtx = mCanvas.getContext('2d')

    const measureOrDraw = (ctx, isDraw) => {
      let y = PAD

      // 1. HEADER (#23235B)
      const headerStartY = y
      ctx.font = `500 11.5px ${FONT_FAM}`
      const addrLines = addressLine ? wrapText(ctx, addressLine, IN_W - 20) : []
      const headerTopH = 26 + 80 + 14 + 24 + 18 + (addrLines.length * 15) + (addrLines.length ? 4 : 0)
      const headerDocH = 16 + 44 + 20
      const headerH = headerTopH + headerDocH

      if (isDraw) {
        roundRectPath(ctx, CARD_X, headerStartY, CARD_W, headerH, { tl: 24, tr: 24, br: 0, bl: 0 })
        ctx.fillStyle = '#23235B'
        ctx.fill()

        // Logo circular perfecto (r = 40)
        const logoCx = CX
        const logoCy = headerStartY + 26 + 40
        const logoR = 40
        ctx.save()
        ctx.beginPath()
        ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2)
        ctx.closePath()
        ctx.fillStyle = isMotoTech ? '#000000' : '#FFFFFF'
        ctx.fill()
        ctx.clip()

        if (logoImg && logoImg.naturalWidth > 0) {
          const nw = logoImg.naturalWidth
          const nh = logoImg.naturalHeight
          const maxDim = isMotoTech ? logoR * 1.92 : logoR * 1.55
          const scale = Math.min(maxDim / nw, maxDim / nh)
          const dw = nw * scale
          const dh = nh * scale
          ctx.drawImage(logoImg, logoCx - dw / 2, logoCy - dh / 2, dw, dh)
        } else {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2)
          ctx.fillStyle = '#23235B'
          ctx.font = `800 22px ${FONT_FAM}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(isMotoTech ? 'MT' : 'MF', logoCx, logoCy + 1)
        }
        ctx.restore()

        // Aro exterior menta exacto
        ctx.beginPath()
        ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2)
        ctx.lineWidth = 2.5
        ctx.strokeStyle = '#7FD8BE'
        ctx.stroke()

        // Nombre y contacto
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 20px ${FONT_FAM}`
        ctx.fillText(businessName, CX, headerStartY + 136, IN_W)

        ctx.fillStyle = '#C9CCEB'
        ctx.font = `500 12px ${FONT_FAM}`
        ctx.fillText(contactLine, CX, headerStartY + 155, IN_W)

        addrLines.forEach((line, idx) => {
          ctx.font = `500 11.5px ${FONT_FAM}`
          ctx.fillText(line, CX, headerStartY + 172 + idx * 15)
        })

        // Divisor sutil header
        const divY = headerStartY + headerTopH
        ctx.strokeStyle = 'rgba(201, 204, 235, 0.25)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(LX, divY)
        ctx.lineTo(RX, divY)
        ctx.stroke()

        // Título y código
        const docTitle = metrics.isCancelado
          ? 'COMPROBANTE DE DEVOLUCIÓN'
          : metrics.isEntregado
            ? 'COMPROBANTE DE ENTREGA'
            : metrics.isLiquidado
              ? 'COMPROBANTE LIQUIDADO'
              : 'COMPROBANTE DE APARTADO'

        ctx.textAlign = 'left'
        ctx.fillStyle = '#7FD8BE'
        ctx.font = `800 10.5px ${FONT_FAM}`
        ctx.fillText(docTitle, LX, divY + 26)

        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 22px ${FONT_FAM}`
        ctx.fillText(`#${apartado.codigo_apartado || 'MT-APT'}`, LX, divY + 51)

        const badge = metrics.isCancelado
          ? { label: 'Cancelado', bg: '#FDE9E3', color: '#9B2C1F' }
          : metrics.isEntregado
            ? { label: 'Entregado', bg: '#7FD8BE', color: '#14153A' }
            : metrics.isLiquidado
              ? { label: 'Liquidado', bg: '#7FD8BE', color: '#14153A' }
              : { label: 'Activo', bg: '#FFF1E0', color: '#8A4B00' }

        drawPill(ctx, badge.label, RX, divY + 25, {
          bg: badge.bg,
          color: badge.color,
          font: `800 12px ${FONT_FAM}`,
          padX: 14,
          height: 28,
          align: 'right'
        })
      }

      y += headerH

      // 2. RESUMEN FINANCIERO + PROGRESO
      const heroTopY = y
      const hasAbonoHoy = Boolean(abono && Number(abono.monto) > 0)
      const heroH = 22 + 52 + (metrics.isCancelado ? 10 : 40) + (hasAbonoHoy ? 66 : 0) + 18

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, heroTopY, CARD_W, heroH)

        ctx.textBaseline = 'alphabetic'
        ctx.textAlign = 'left'
        ctx.fillStyle = '#54587A'
        ctx.font = `600 12px ${FONT_FAM}`
        ctx.fillText('Total del apartado', LX, heroTopY + 34)

        ctx.fillStyle = '#14153A'
        ctx.font = `800 21px ${FONT_FAM}`
        ctx.fillText(formatVoucherCurrency(metrics.total), LX, heroTopY + 60)

        ctx.textAlign = 'right'
        ctx.fillStyle = '#54587A'
        ctx.font = `600 12px ${FONT_FAM}`
        ctx.fillText(
          metrics.isCancelado ? 'Estado final' : (metrics.saldoPendiente <= 0 ? 'Saldo pendiente' : 'Por cancelar'),
          RX,
          heroTopY + 34
        )

        ctx.fillStyle = metrics.isCancelado ? '#9B2C1F' : (metrics.saldoPendiente <= 0 ? '#17714A' : '#23235B')
        ctx.font = `800 25px ${FONT_FAM}`
        ctx.fillText(
          metrics.isCancelado ? 'Cancelado' : formatVoucherCurrency(metrics.saldoPendiente),
          RX,
          heroTopY + 61
        )

        let curY = heroTopY + 76
        if (!metrics.isCancelado) {
          roundRectPath(ctx, LX, curY, IN_W, 9, 4.5)
          ctx.fillStyle = '#E4E7F2'
          ctx.fill()

          const fillW = Math.max(metrics.progressPercent > 0 ? 9 : 0, (IN_W * metrics.progressPercent) / 100)
          if (fillW > 0) {
            roundRectPath(ctx, LX, curY, fillW, 9, 4.5)
            ctx.fillStyle = metrics.saldoPendiente <= 0 ? '#7FD8BE' : '#23235B'
            ctx.fill()
          }

          ctx.textAlign = 'left'
          ctx.fillStyle = '#17714A'
          ctx.font = `700 12px ${FONT_FAM}`
          ctx.fillText(
            `Abonado: ${formatVoucherCurrency(metrics.totalAbonado)} (${metrics.progressPercent}%)`,
            LX,
            curY + 26
          )

          ctx.textAlign = 'right'
          if (metrics.numPlazos > 1 && metrics.saldoPendiente > 0) {
            ctx.fillStyle = '#54587A'
            ctx.font = `600 12px ${FONT_FAM}`
            ctx.fillText(`Plan de ${metrics.numPlazos} plazos`, RX, curY + 26)
          } else if (metrics.saldoPendiente <= 0) {
            ctx.fillStyle = '#17714A'
            ctx.font = `700 12px ${FONT_FAM}`
            ctx.fillText('100% cubierto', RX, curY + 26)
          }
          curY += 38
        } else {
          curY += 8
        }

        if (hasAbonoHoy) {
          const boxY = curY + 4
          roundRectPath(ctx, LX, boxY, IN_W, 54, 14)
          ctx.fillStyle = '#E3F6EC'
          ctx.fill()

          ctx.textAlign = 'left'
          ctx.fillStyle = '#17714A'
          ctx.font = `800 11px ${FONT_FAM}`
          ctx.fillText('ABONO RECIBIDO HOY', LX + 16, boxY + 22)
          ctx.font = `600 12px ${FONT_FAM}`
          ctx.fillText(`Método: ${formatVoucherPaymentMethod(abono.payment_method)}`, LX + 16, boxY + 40)

          ctx.textAlign = 'right'
          ctx.font = `800 18px ${FONT_FAM}`
          ctx.fillText(`+ ${formatVoucherCurrency(abono.monto)}`, RX - 16, boxY + 33)
        }
      }

      y += heroH

      // 3. SEPARADOR PERFORADO
      const perfH = 24
      const perfMidY = y + perfH / 2
      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, perfH)

        ctx.save()
        ctx.setLineDash([5, 5])
        ctx.strokeStyle = '#E1E4F0'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(LX, perfMidY)
        ctx.lineTo(RX, perfMidY)
        ctx.stroke()
        ctx.restore()
      }
      y += perfH

      // 4. DATOS DEL CLIENTE Y FECHAS
      ctx.font = `800 14px ${FONT_FAM}`
      const clientLines = wrapText(ctx, apartado.customer_name || 'Cliente general', 235)
      const hasSecondMetaRow = Boolean(apartado.fecha_limite || (metrics.numPlazos > 1 && metrics.saldoPendiente > 0 && !metrics.isCancelado))
      const row1H = 18 + clientLines.length * 18 + (apartado.customer_phone ? 18 : 0)
      const row2H = hasSecondMetaRow ? 50 : 0
      const metaH = 8 + Math.max(row1H, 42) + row2H + 10

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, metaH)

        let my = y + 18
        ctx.textAlign = 'left'
        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.fillText('CLIENTE', LX, my)

        ctx.fillStyle = '#14153A'
        ctx.font = `800 14px ${FONT_FAM}`
        clientLines.forEach((line, idx) => {
          ctx.fillText(line, LX, my + 18 + idx * 18)
        })
        if (apartado.customer_phone) {
          ctx.fillStyle = '#54587A'
          ctx.font = `600 12px ${FONT_FAM}`
          ctx.fillText(String(apartado.customer_phone), LX, my + 18 + clientLines.length * 18)
        }

        ctx.textAlign = 'right'
        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.fillText('FECHA DE EMISIÓN', RX, my)

        ctx.fillStyle = '#14153A'
        ctx.font = `700 12.5px ${FONT_FAM}`
        ctx.fillText(
          formatDateTime(abono?.created_at || apartado.created_at || new Date()),
          RX,
          my + 18
        )

        if (hasSecondMetaRow) {
          const r2Y = y + 8 + Math.max(row1H, 42) + 14
          if (apartado.fecha_limite) {
            ctx.textAlign = 'left'
            ctx.fillStyle = '#54587A'
            ctx.font = `800 10px ${FONT_FAM}`
            ctx.fillText('FECHA LÍMITE', LX, r2Y)

            ctx.fillStyle = metrics.saldoPendiente > 0 && !metrics.isCancelado ? '#8A4B00' : '#43476B'
            ctx.font = `800 13px ${FONT_FAM}`
            ctx.fillText(formatDateOnly(apartado.fecha_limite), LX, r2Y + 18)
          }

          if (metrics.numPlazos > 1 && metrics.saldoPendiente > 0 && !metrics.isCancelado) {
            ctx.textAlign = 'right'
            ctx.fillStyle = '#54587A'
            ctx.font = `800 10px ${FONT_FAM}`
            ctx.fillText('PRÓXIMA CUOTA SUGERIDA', RX, r2Y)

            ctx.fillStyle = '#23235B'
            ctx.font = `800 14px ${FONT_FAM}`
            ctx.fillText(formatVoucherCurrency(metrics.proximaCuota), RX, r2Y + 18)
          }
        }
      }
      y += metaH

      // 5. TABLA DE ARTÍCULOS APARTADOS
      ctx.font = `700 13px ${FONT_FAM}`
      const preparedItems = metrics.displayItems.map((item) => {
        const nameLines = wrapText(ctx, item.product_name || 'Producto', 196)
        const rowH = Math.max(40, 18 + nameLines.length * 17)
        return { item, nameLines, rowH }
      })
      const itemsTableH = 26 + 32 + preparedItems.reduce((s, r) => s + r.rowH, 0) + 14

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, itemsTableH)

        ctx.textAlign = 'left'
        ctx.fillStyle = '#54587A'
        ctx.font = `800 10.5px ${FONT_FAM}`
        ctx.fillText('ARTÍCULOS APARTADOS', LX, y + 14)

        const thY = y + 24
        roundRectPath(ctx, LX, thY, IN_W, 30, 8)
        ctx.fillStyle = '#F3F5FA'
        ctx.fill()

        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.fillText('CANT', LX + 20, thY + 15)
        ctx.textAlign = 'left'
        ctx.fillText('DESCRIPCIÓN', LX + 48, thY + 15)
        ctx.textAlign = 'right'
        ctx.fillText('P.U.', LX + 344, thY + 15)
        ctx.fillText('TOTAL', RX - 6, thY + 15)
        ctx.textBaseline = 'alphabetic'

        let ry = thY + 32
        preparedItems.forEach(({ item, nameLines, rowH }, idx) => {
          // Badge de cantidad cuadrado redondeado (sin deformar círculos)
          drawPill(ctx, String(item.qty ?? 1), LX + 20, ry + 10, {
            bg: '#E8EAF8',
            color: '#23235B',
            font: `800 12px ${FONT_FAM}`,
            padX: 7,
            height: 24,
            radius: 8,
            align: 'center'
          })

          ctx.textBaseline = 'alphabetic'
          ctx.textAlign = 'left'
          ctx.fillStyle = '#14153A'
          ctx.font = `700 13px ${FONT_FAM}`
          nameLines.forEach((line, li) => {
            ctx.fillText(line, LX + 48, ry + 23 + li * 17)
          })

          ctx.textAlign = 'right'
          ctx.fillStyle = '#54587A'
          ctx.font = `500 12px ${FONT_FAM}`
          ctx.fillText(formatVoucherCurrency(item.unit_price), LX + 344, ry + 23)

          const lineTotal = item.line_total ?? (Number(item.qty || 1) * Number(item.unit_price || 0))
          ctx.fillStyle = '#14153A'
          ctx.font = `800 13px ${FONT_FAM}`
          ctx.fillText(formatVoucherCurrency(lineTotal), RX - 6, ry + 23)

          if (idx < preparedItems.length - 1) {
            ctx.strokeStyle = '#EAECF5'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(LX, ry + rowH)
            ctx.lineTo(RX, ry + rowH)
            ctx.stroke()
          }
          ry += rowH
        })
      }
      y += itemsTableH

      // 6. HISTORIAL DE PAGOS Y PRIMA
      if (metrics.historyAbonos.length > 0) {
        const abonoRowH = 48
        const histCardH = 42 + metrics.historyAbonos.length * abonoRowH + 8
        const histSectionH = histCardH + 16

        if (isDraw) {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(CARD_X, y, CARD_W, histSectionH)

          roundRectPath(ctx, LX, y, IN_W, histCardH, 16)
          ctx.fillStyle = '#F3F5FA'
          ctx.fill()
          ctx.strokeStyle = '#EAECF5'
          ctx.lineWidth = 1
          ctx.stroke()

          ctx.textAlign = 'left'
          ctx.fillStyle = '#54587A'
          ctx.font = `800 10px ${FONT_FAM}`
          ctx.fillText('HISTORIAL DE PAGOS Y PRIMA', LX + 16, y + 24)

          const countText = `${metrics.historyAbonos.length} ${metrics.historyAbonos.length === 1 ? 'pago' : 'pagos'}`
          drawPill(ctx, countText, RX - 16, y + 10, {
            bg: '#E8EAF8',
            color: '#23235B',
            font: `800 11px ${FONT_FAM}`,
            padX: 10,
            height: 22,
            align: 'right'
          })

          let ay = y + 42
          metrics.historyAbonos.forEach((ab, idx) => {
            const label = (Number(ab.numero_abono) === 1 || ab.is_prima)
              ? 'Prima inicial'
              : `Abono #${ab.numero_abono}`
            const sub = `${formatDateOnly(ab.created_at || apartado.created_at)} · ${formatVoucherPaymentMethod(ab.payment_method)}`

            ctx.textBaseline = 'alphabetic'
            ctx.textAlign = 'left'
            ctx.fillStyle = '#14153A'
            ctx.font = `800 13px ${FONT_FAM}`
            ctx.fillText(label, LX + 16, ay + 18)

            ctx.fillStyle = '#54587A'
            ctx.font = `500 11.5px ${FONT_FAM}`
            ctx.fillText(sub, LX + 16, ay + 35)

            ctx.textAlign = 'right'
            ctx.fillStyle = '#17714A'
            ctx.font = `800 13.5px ${FONT_FAM}`
            ctx.fillText(`+ ${formatVoucherCurrency(ab.monto)}`, RX - 16, ay + 26)

            if (idx < metrics.historyAbonos.length - 1) {
              ctx.strokeStyle = '#E1E4F0'
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(LX + 16, ay + abonoRowH)
              ctx.lineTo(RX - 16, ay + abonoRowH)
              ctx.stroke()
            }
            ay += abonoRowH
          })
        }
        y += histSectionH
      }

      // 7. TOTALES Y CAJA FINAL
      const totalsH = 14 + 48 + 70 + 18
      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, totalsH)

        ctx.strokeStyle = '#EAECF5'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(LX, y + 4)
        ctx.lineTo(RX, y + 4)
        ctx.stroke()

        ctx.textBaseline = 'alphabetic'
        ctx.textAlign = 'left'
        ctx.fillStyle = '#54587A'
        ctx.font = `600 13px ${FONT_FAM}`
        ctx.fillText('Total facturado', LX, y + 26)
        ctx.textAlign = 'right'
        ctx.fillStyle = '#14153A'
        ctx.font = `800 13px ${FONT_FAM}`
        ctx.fillText(formatVoucherCurrency(metrics.total), RX, y + 26)

        ctx.textAlign = 'left'
        ctx.fillStyle = metrics.isCancelado ? '#9B2C1F' : '#17714A'
        ctx.font = `700 13px ${FONT_FAM}`
        ctx.fillText(metrics.isCancelado ? 'Total reembolsado' : 'Total abonado acumulado', LX, y + 48)
        ctx.textAlign = 'right'
        ctx.font = `800 13px ${FONT_FAM}`
        ctx.fillText(
          metrics.isCancelado
            ? formatVoucherCurrency(metrics.historySum || 0)
            : `- ${formatVoucherCurrency(metrics.totalAbonado)}`,
          RX,
          y + 48
        )

        const box = metrics.isCancelado
          ? { bg: '#FDE9E3', kicker: '#9B2C1F', sub: '#9B2C1F', amt: '#9B2C1F', title: 'APARTADO CANCELADO', subtitle: 'Devolución registrada y stock reincorporado' }
          : metrics.isEntregado
            ? { bg: '#E3F6EC', kicker: '#17714A', sub: '#17714A', amt: '#17714A', title: 'PRODUCTO ENTREGADO', subtitle: 'Apartado cancelado al 100% y retirado' }
            : metrics.saldoPendiente <= 0
              ? { bg: '#E3F6EC', kicker: '#17714A', sub: '#17714A', amt: '#17714A', title: 'ESTADO: LIQUIDADO', subtitle: 'Listo para entrega en tienda' }
              : { bg: '#23235B', kicker: '#7FD8BE', sub: '#C9CCEB', amt: '#FFFFFF', title: 'SALDO PENDIENTE', subtitle: 'Restante por cancelar' }

        const boxY = y + 62
        roundRectPath(ctx, LX, boxY, IN_W, 66, 16)
        ctx.fillStyle = box.bg
        ctx.fill()

        ctx.textAlign = 'left'
        ctx.fillStyle = box.kicker
        ctx.font = `800 11px ${FONT_FAM}`
        ctx.fillText(box.title, LX + 18, boxY + 25)

        ctx.fillStyle = box.sub
        ctx.font = `600 12px ${FONT_FAM}`
        ctx.fillText(box.subtitle, LX + 18, boxY + 45)

        ctx.textAlign = 'right'
        ctx.fillStyle = box.amt
        ctx.font = `800 23px ${FONT_FAM}`
        ctx.fillText(
          metrics.isCancelado ? 'C$ 0.00' : formatVoucherCurrency(metrics.saldoPendiente),
          RX - 18,
          boxY + 41
        )
      }
      y += totalsH

      // 8. PIE DEL COMPROBANTE
      ctx.font = `500 11px ${FONT_FAM}`
      const footerNoteLines = wrapText(
        ctx,
        'Conserva este comprobante digital para tus próximos abonos o retiro del producto.',
        IN_W
      )
      const footerH = 44 + footerNoteLines.length * 15 + 14
      if (isDraw) {
        roundRectPath(ctx, CARD_X, y, CARD_W, footerH, { tl: 0, tr: 0, br: 24, bl: 24 })
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        ctx.strokeStyle = '#EAECF5'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(LX, y)
        ctx.lineTo(RX, y)
        ctx.stroke()

        ctx.textAlign = 'center'
        ctx.fillStyle = '#14153A'
        ctx.font = `800 13px ${FONT_FAM}`
        ctx.fillText('¡Gracias por tu preferencia!', CX, y + 26)

        ctx.fillStyle = '#54587A'
        ctx.font = `500 11px ${FONT_FAM}`
        footerNoteLines.forEach((line, idx) => {
          ctx.fillText(line, CX, y + 46 + idx * 15)
        })
      }
      y += footerH

      return { totalH: y + PAD, perfMidY }
    }

    const { totalH } = measureOrDraw(mCtx, false)
    const { canvas, ctx } = createHiDpiCanvas(W, totalH, 2)

    // Fondo exterior #F3F5FA
    ctx.fillStyle = '#F3F5FA'
    ctx.fillRect(0, 0, W, totalH)

    // Sombra suave exterior
    ctx.save()
    ctx.shadowColor = 'rgba(20, 21, 58, 0.08)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    roundRectPath(ctx, CARD_X, PAD, CARD_W, totalH - PAD * 2, 24)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.restore()

    const { perfMidY } = measureOrDraw(ctx, true)

    // Borde nítido tarjeta 1px
    roundRectPath(ctx, CARD_X, PAD, CARD_W, totalH - PAD * 2, 24)
    ctx.strokeStyle = '#E1E4F0'
    ctx.lineWidth = 1
    ctx.stroke()

    // Muescas circulares del boleto encima del borde para recorte limpio
    for (const isLeft of [true, false]) {
      const notchX = isLeft ? CARD_X : CARD_X + CARD_W
      ctx.beginPath()
      ctx.arc(notchX, perfMidY, 10, 0, Math.PI * 2)
      ctx.fillStyle = '#F3F5FA'
      ctx.fill()

      ctx.beginPath()
      ctx.arc(
        notchX,
        perfMidY,
        10,
        isLeft ? -Math.PI / 2 : Math.PI / 2,
        isLeft ? Math.PI / 2 : (Math.PI * 3) / 2
      )
      ctx.strokeStyle = '#E1E4F0'
      ctx.lineWidth = 1
      ctx.stroke()
    }

    const downloadResult = await triggerPngDownload(canvas, fileName)
    notifyDownloadOutcome(downloadResult, 'Comprobante descargado como imagen con éxito')
    return downloadResult.url
  } catch (err) {
    console.error('Error al generar imagen:', err)
    handleError(err, 'No se pudo descargar la imagen del comprobante')
    throw err
  }
}

/**
 * Genera y descarga una cotización (oferta) o factura formal en PNG usando Canvas 2D nativo,
 * optimizada para compartir directamente por WhatsApp con diseño GL Solutions · Noche y Menta.
 */
export async function downloadQuoteVoucherPNG({
  order,
  items = [],
  business = {},
  isMotoTech = false,
  fileName = null
} = {}) {
  if (!order) {
    handleError(new Error('No se encontró la orden para generar la imagen'))
    return
  }

  try {
    await waitForFonts()

    const statusLower = String(order?.status || '').toLowerCase()
    const isFactura = statusLower === 'paid'
    const isCancelled = statusLower === 'cancelled'
    const folio = resolveQuoteFolio(order, isFactura)
    const safeFolioSlug = folio.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'borrador'
    const resolvedFileName = fileName || (isFactura ? `factura-${safeFolioSlug}.png` : `cotizacion-${safeFolioSlug}.png`)

    const logoSrc = business?.logo || (isMotoTech ? '/mototech_logo.png' : '/logo.png')
    const logoImg = await loadImage(logoSrc)

    const businessName = business?.name || (isMotoTech ? 'JyG MotoTech' : 'Carnicería María Félix')
    const contactLine = [
      business?.ruc ? `RUC: ${business.ruc}` : '',
      business?.phone ? `Tel: ${business.phone}` : ''
    ].filter(Boolean).join(' · ')
    const addressLine = business?.address ? String(business.address).trim() : ''

    const pricing = buildCustomerOrderPricing(order, items)
    const safeItems = pricing.items
    const subtotal = pricing.subtotal
    const discountPercent = pricing.discountPercent
    const discount = pricing.discount
    const tax = pricing.tax
    const posFee = pricing.posFee
    const total = pricing.total

    const paymentLabel = order?.payment_method
      ? formatVoucherPaymentMethod(order.payment_method)
      : 'Por definir'
    const isCredit = String(order?.payment_method || '').toLowerCase().startsWith('credit')
    const formattedDate = formatDateTime(order?.created_at || new Date())
    const notesText = order?.notes ? String(order.notes).trim() : ''

    const W = 640
    const PAD = 24
    const CARD_X = PAD
    const CARD_W = W - PAD * 2 // 592
    const IN_PAD = 28
    const LX = CARD_X + IN_PAD // 52
    const RX = CARD_X + CARD_W - IN_PAD // 588
    const IN_W = RX - LX // 536
    const CX = W / 2
    const FONT_FAM = "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif"

    const mCanvas = document.createElement('canvas')
    const mCtx = mCanvas.getContext('2d')

    const measureOrDraw = (ctx, isDraw) => {
      let y = PAD

      // 1. HEADER (#23235B)
      const headerStartY = y
      const logoR = 32
      const infoX = LX + logoR * 2 + 16
      const infoMaxW = 248

      ctx.font = `800 18px ${FONT_FAM}`
      const bizNameLines = wrapText(ctx, businessName, infoMaxW)
      ctx.font = `500 11.5px ${FONT_FAM}`
      const contactLines = contactLine ? wrapText(ctx, contactLine, infoMaxW) : []
      const addrLines = addressLine ? wrapText(ctx, addressLine, infoMaxW) : []

      const bizTextH =
        24 +
        bizNameLines.length * 22 +
        (contactLines.length ? 4 + contactLines.length * 15 : 0) +
        (addrLines.length ? 3 + addrLines.length * 15 : 0) +
        22
      const logoMinH = 26 + logoR * 2 + 24
      const rightHeaderH = 26 + 24 + 26 + 22 + 20 + 22
      const headerH = Math.max(bizTextH, logoMinH, rightHeaderH)

      if (isDraw) {
        roundRectPath(ctx, CARD_X, headerStartY, CARD_W, headerH, { tl: 24, tr: 24, br: 0, bl: 0 })
        ctx.fillStyle = '#23235B'
        ctx.fill()

        // Logo circular con aro menta
        drawCircularLogo(ctx, {
          cx: LX + logoR,
          cy: headerStartY + 26 + logoR,
          r: logoR,
          logoImg,
          isMotoTech,
          fontFam: FONT_FAM
        })

        // Datos del negocio (izquierda)
        let ty = headerStartY + 38
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 18px ${FONT_FAM}`
        bizNameLines.forEach((line, idx) => {
          ctx.fillText(line, infoX, ty + idx * 22)
        })
        ty += bizNameLines.length * 22

        ctx.fillStyle = '#C9CCEB'
        ctx.font = `500 11.5px ${FONT_FAM}`
        if (contactLines.length) {
          ty += 2
          contactLines.forEach((line, idx) => {
            ctx.fillText(line, infoX, ty + idx * 15)
          })
          ty += contactLines.length * 15
        }
        if (addrLines.length) {
          ty += 2
          addrLines.forEach((line, idx) => {
            ctx.fillText(line, infoX, ty + idx * 15)
          })
        }

        // Bloque derecho: pill + tipo de documento + folio + fecha
        const statusPill = isFactura
          ? { label: 'PAGADA', bg: '#7FD8BE', color: '#14153A' }
          : isCancelled
            ? { label: 'ANULADA', bg: '#FDE9E3', color: '#9B2C1F' }
            : { label: 'OFERTA COMERCIAL', bg: '#E8EAF8', color: '#23235B' }
        drawPill(ctx, statusPill.label, RX, headerStartY + 24, {
          bg: statusPill.bg,
          color: statusPill.color,
          font: `800 10.5px ${FONT_FAM}`,
          padX: 12,
          height: 24,
          align: 'right'
        })

        ctx.textAlign = 'right'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 20px ${FONT_FAM}`
        ctx.fillText(isFactura ? 'FACTURA' : 'COTIZACIÓN', RX, headerStartY + 72)

        ctx.fillStyle = '#7FD8BE'
        ctx.font = `800 14.5px ${FONT_FAM}`
        ctx.fillText(folio, RX, headerStartY + 93)

        ctx.fillStyle = '#C9CCEB'
        ctx.font = `500 11px ${FONT_FAM}`
        ctx.fillText(formattedDate, RX, headerStartY + 112)
      }
      y += headerH

      // 2. TARJETA DE CLIENTE Y CONDICIÓN DE PAGO
      const clientTopGap = 20
      const clientPad = 16
      ctx.font = `800 15px ${FONT_FAM}`
      const clientNameLines = wrapText(ctx, order?.customer_name || 'Consumidor Final', 310)
      const hasPhone = Boolean(order?.customer_phone && String(order.customer_phone).trim())
      const hasEmail = Boolean(order?.customer_email && String(order.customer_email).trim())
      const leftClientH =
        16 +
        clientNameLines.length * 19 +
        (hasPhone ? 17 : 0) +
        (hasEmail ? 16 : 0)
      const rightPayH = 44
      const clientBoxH = Math.max(leftClientH, rightPayH) + clientPad * 2
      const clientSectionH = clientTopGap + clientBoxH

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, clientSectionH)

        const boxY = y + clientTopGap
        roundRectPath(ctx, LX, boxY, IN_W, clientBoxH, 16)
        ctx.fillStyle = '#F3F5FA'
        ctx.fill()
        ctx.strokeStyle = '#E1E4F0'
        ctx.lineWidth = 1
        ctx.stroke()

        let cy = boxY + clientPad + 10
        ctx.textBaseline = 'alphabetic'
        ctx.textAlign = 'left'
        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.fillText(isFactura ? 'FACTURAR A:' : 'COTIZADO A:', LX + clientPad, cy)

        cy += 19
        ctx.fillStyle = '#14153A'
        ctx.font = `800 15px ${FONT_FAM}`
        clientNameLines.forEach((line, idx) => {
          ctx.fillText(line, LX + clientPad, cy + idx * 19)
        })
        cy += (clientNameLines.length - 1) * 19

        if (hasPhone) {
          cy += 17
          ctx.fillStyle = '#54587A'
          ctx.font = `600 12px ${FONT_FAM}`
          ctx.fillText(`Tel: ${String(order.customer_phone).trim()}`, LX + clientPad, cy)
        }
        if (hasEmail) {
          cy += 16
          ctx.fillStyle = '#54587A'
          ctx.font = `500 11.5px ${FONT_FAM}`
          ctx.fillText(String(order.customer_email).trim(), LX + clientPad, cy)
        }

        // Condición de pago (derecha)
        ctx.textAlign = 'right'
        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.fillText('CONDICIÓN DE PAGO', RX - clientPad, boxY + clientPad + 10)

        drawPill(ctx, paymentLabel, RX - clientPad, boxY + clientPad + 18, {
          bg: isCredit ? '#FFF1E0' : '#E8EAF8',
          color: isCredit ? '#8A4B00' : '#23235B',
          font: `800 12px ${FONT_FAM}`,
          padX: 12,
          height: 26,
          align: 'right'
        })
      }
      y += clientSectionH

      // 3. TABLA DE PRODUCTOS
      const tableTopGap = 18
      const thH = 34
      ctx.font = `700 12.5px ${FONT_FAM}`
      const preparedItems = safeItems.length
        ? safeItems.map((item) => {
            const nameLines = wrapText(ctx, item?.product_name || item?.name || 'Producto', 224)
            const rowH = Math.max(38, 16 + nameLines.length * 17)
            return { item, nameLines, rowH }
          })
        : []
      const emptyRowH = preparedItems.length === 0 ? 44 : 0
      const rowsTotalH = preparedItems.reduce((s, r) => s + r.rowH, 0) + emptyRowH
      const tableSectionH = tableTopGap + thH + rowsTotalH

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, tableSectionH)

        const thY = y + tableTopGap
        roundRectPath(ctx, LX, thY, IN_W, thH, 10)
        ctx.fillStyle = '#F3F5FA'
        ctx.fill()

        ctx.fillStyle = '#54587A'
        ctx.font = `800 10px ${FONT_FAM}`
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.fillText('#', LX + 18, thY + thH / 2)
        ctx.textAlign = 'left'
        ctx.fillText('PRODUCTO / DESCRIPCIÓN', LX + 38, thY + thH / 2)
        ctx.textAlign = 'right'
        ctx.fillText('CANT.', LX + 332, thY + thH / 2)
        ctx.fillText('PRECIO', LX + 428, thY + thH / 2)
        ctx.fillText('SUBTOTAL', RX - 10, thY + thH / 2)

        let ry = thY + thH
        if (preparedItems.length === 0) {
          ctx.textAlign = 'center'
          ctx.fillStyle = '#54587A'
          ctx.font = `500 12.5px ${FONT_FAM}`
          ctx.fillText('Sin productos registrados', CX, ry + emptyRowH / 2)
        } else {
          ctx.textBaseline = 'alphabetic'
          preparedItems.forEach(({ item, nameLines, rowH }, idx) => {
            if (idx % 2 === 1) {
              roundRectPath(ctx, LX, ry, IN_W, rowH, 8)
              ctx.fillStyle = '#F3F5FA'
              ctx.fill()
            }

            const textY = ry + 23
            ctx.textAlign = 'center'
            ctx.fillStyle = '#54587A'
            ctx.font = `700 12px ${FONT_FAM}`
            ctx.fillText(String(idx + 1), LX + 18, textY)

            ctx.textAlign = 'left'
            ctx.fillStyle = '#14153A'
            ctx.font = `700 12.5px ${FONT_FAM}`
            nameLines.forEach((line, li) => {
              ctx.fillText(line, LX + 38, textY + li * 17)
            })

            const qtyStr = formatVoucherQty(item?.qty ?? 0)
            const unitPrice = Number(item?.displayUnitPrice ?? item?.unit_price ?? item?.price ?? 0)
            const lineTotal = Number(item?.displayLineTotal ?? 0)

            ctx.textAlign = 'right'
            ctx.fillStyle = '#14153A'
            ctx.font = `700 12.5px ${FONT_FAM}`
            ctx.fillText(qtyStr, LX + 332, textY)

            ctx.fillStyle = '#54587A'
            ctx.font = `500 12px ${FONT_FAM}`
            ctx.fillText(formatVoucherCurrency(unitPrice), LX + 428, textY)

            ctx.fillStyle = '#14153A'
            ctx.font = `800 12.5px ${FONT_FAM}`
            ctx.fillText(formatVoucherCurrency(lineTotal), RX - 10, textY)

            ctx.strokeStyle = '#EAECF5'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(LX, ry + rowH)
            ctx.lineTo(RX, ry + rowH)
            ctx.stroke()

            ry += rowH
          })
        }
      }
      y += tableSectionH

      // 4. RESUMEN DE TOTALES
      const summaryLines = [{ label: 'Subtotal', value: formatVoucherCurrency(subtotal), color: '#14153A' }]
      if (discount > 0) {
        const pct = discountPercent > 0 ? ` (${discountPercent}%)` : ''
        summaryLines.push({ label: `Descuento${pct}`, value: `- ${formatVoucherCurrency(discount)}`, color: '#8A4B00' })
      }
      if (tax > 0) {
        summaryLines.push({ label: 'IVA', value: formatVoucherCurrency(tax), color: '#14153A' })
      }
      if (posFee > 0) {
        summaryLines.push({ label: 'Comisión tarjeta POS (5.3%)', value: `+ ${formatVoucherCurrency(posFee)}`, color: '#23235B' })
      }

      const totalsTopGap = 18
      const lineStep = 24
      const totalBarH = 54
      const totalsBoxW = 350
      const totalsBoxX = RX - totalsBoxW
      const totalsSectionH = totalsTopGap + summaryLines.length * lineStep + 10 + totalBarH + 8

      if (isDraw) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(CARD_X, y, CARD_W, totalsSectionH)

        let sy = y + totalsTopGap + 14
        ctx.textBaseline = 'alphabetic'
        summaryLines.forEach((row) => {
          ctx.textAlign = 'left'
          ctx.fillStyle = '#54587A'
          ctx.font = `600 12.5px ${FONT_FAM}`
          ctx.fillText(row.label, totalsBoxX + 12, sy)

          ctx.textAlign = 'right'
          ctx.fillStyle = row.color
          ctx.font = `800 13px ${FONT_FAM}`
          ctx.fillText(row.value, RX - 12, sy)
          sy += lineStep
        })

        const barY = sy - 2
        roundRectPath(ctx, totalsBoxX, barY, totalsBoxW, totalBarH, 14)
        ctx.fillStyle = '#23235B'
        ctx.fill()

        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 12.5px ${FONT_FAM}`
        ctx.fillText(isFactura ? 'TOTAL FACTURA' : 'TOTAL COTIZADO', totalsBoxX + 18, barY + totalBarH / 2)

        ctx.textAlign = 'right'
        ctx.fillStyle = '#7FD8BE'
        ctx.font = `800 20px ${FONT_FAM}`
        ctx.fillText(formatVoucherCurrency(total), RX - 18, barY + totalBarH / 2, totalsBoxW - 150)
      }
      y += totalsSectionH

      // 5. OBSERVACIONES OPCIONALES
      if (notesText) {
        ctx.font = `500 12px ${FONT_FAM}`
        const noteLines = wrapText(ctx, notesText, IN_W - 32)
        const noteTopGap = 14
        const noteBoxH = 32 + noteLines.length * 16 + 10
        const noteSectionH = noteTopGap + noteBoxH

        if (isDraw) {
          ctx.fillStyle = '#FFFFFF'
          ctx.fillRect(CARD_X, y, CARD_W, noteSectionH)

          const boxY = y + noteTopGap
          roundRectPath(ctx, LX, boxY, IN_W, noteBoxH, 14)
          ctx.fillStyle = '#F3F5FA'
          ctx.fill()
          ctx.strokeStyle = '#E1E4F0'
          ctx.lineWidth = 1
          ctx.stroke()

          ctx.textBaseline = 'alphabetic'
          ctx.textAlign = 'left'
          ctx.fillStyle = '#54587A'
          ctx.font = `800 10px ${FONT_FAM}`
          ctx.fillText('OBSERVACIONES', LX + 16, boxY + 20)

          ctx.fillStyle = '#43476B'
          ctx.font = `500 12px ${FONT_FAM}`
          noteLines.forEach((line, idx) => {
            ctx.fillText(line, LX + 16, boxY + 38 + idx * 16)
          })
        }
        y += noteSectionH
      }

      // 6. PIE FORMAL Y CORTESÍA
      const footerMain = isCancelled
        ? 'Documento anulado'
        : isFactura
          ? '¡Gracias por su compra!'
          : 'Cotización válida por 7 días · Precios sujetos a disponibilidad'
      const footerSub = isCancelled
        ? 'Este comprobante corresponde a una orden anulada y no tiene validez comercial.'
        : isFactura
          ? 'Conserva este comprobante digital para cualquier consulta o garantía.'
          : '¡Gracias por su preferencia! Será un gusto atenderle.'

      ctx.font = `700 12px ${FONT_FAM}`
      const footerMainLines = wrapText(ctx, footerMain, IN_W)
      ctx.font = `500 11px ${FONT_FAM}`
      const footerSubLines = wrapText(ctx, footerSub, IN_W)
      const footerTopGap = 18
      const footerH = footerTopGap + 18 + footerMainLines.length * 17 + footerSubLines.length * 15 + 18

      if (isDraw) {
        roundRectPath(ctx, CARD_X, y, CARD_W, footerH, { tl: 0, tr: 0, br: 24, bl: 24 })
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        const divY = y + footerTopGap
        ctx.strokeStyle = '#EAECF5'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(LX, divY)
        ctx.lineTo(RX, divY)
        ctx.stroke()

        let fy = divY + 22
        ctx.textBaseline = 'alphabetic'
        ctx.textAlign = 'center'
        ctx.fillStyle = isCancelled ? '#9B2C1F' : (isFactura ? '#14153A' : '#23235B')
        ctx.font = isFactura ? `800 13.5px ${FONT_FAM}` : `700 12px ${FONT_FAM}`
        footerMainLines.forEach((line, idx) => {
          ctx.fillText(line, CX, fy + idx * 17)
        })
        fy += footerMainLines.length * 17 + 2

        ctx.fillStyle = '#54587A'
        ctx.font = `500 11px ${FONT_FAM}`
        footerSubLines.forEach((line, idx) => {
          ctx.fillText(line, CX, fy + idx * 15)
        })
      }
      y += footerH

      return { totalH: y + PAD }
    }

    const { totalH } = measureOrDraw(mCtx, false)
    const { canvas, ctx } = createHiDpiCanvas(W, totalH, 2)

    // Fondo exterior #F3F5FA
    ctx.fillStyle = '#F3F5FA'
    ctx.fillRect(0, 0, W, totalH)

    // Sombra suave exterior
    ctx.save()
    ctx.shadowColor = 'rgba(20, 21, 58, 0.08)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    roundRectPath(ctx, CARD_X, PAD, CARD_W, totalH - PAD * 2, 24)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.restore()

    measureOrDraw(ctx, true)

    // Borde nítido tarjeta 1px
    roundRectPath(ctx, CARD_X, PAD, CARD_W, totalH - PAD * 2, 24)
    ctx.strokeStyle = '#E1E4F0'
    ctx.lineWidth = 1
    ctx.stroke()

    const downloadResult = await triggerPngDownload(canvas, resolvedFileName)
    notifyDownloadOutcome(
      downloadResult,
      isFactura ? 'Imagen de factura descargada con éxito' : 'Imagen de cotización descargada con éxito'
    )
    return downloadResult.url
  } catch (err) {
    console.error('Error al generar imagen de cotización/factura:', err)
    handleError(err, 'No se pudo descargar la imagen del documento')
    throw err
  }
}

async function waitForImages(element) {
  const images = Array.from(element.querySelectorAll('img'))
  await Promise.all(
    images.map((img) => {
      if (img.complete) return Promise.resolve()
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true })
        img.addEventListener('error', resolve, { once: true })
      })
    })
  )
}

/**
 * Convierte un elemento HTML en imagen PNG de alta resolución y lo descarga.
 * Sanitiza funciones de color modernas no soportadas por html2canvas (oklch, oklab, color-mix).
 */
export async function downloadElementAsImage(element, fileName = 'comprobante.png', options = {}) {
  if (!element) {
    handleError(new Error('No se encontró el elemento para generar la imagen'))
    return
  }

  try {
    await waitForFonts()
    await waitForImages(element)

    const { default: html2canvas } = await loadWithChunkRetry(() => import('html2canvas'))
    const width = element.offsetWidth || element.scrollWidth || 480
    const height = element.offsetHeight || element.scrollHeight || 760

    const canvas = await html2canvas(element, {
      scale: options.scale || 2.5,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: options.backgroundColor || '#F3F5FA',
      width,
      height,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc) => {
        clonedDoc.querySelectorAll('style').forEach((styleTag) => {
          if (styleTag.innerHTML && UNSUPPORTED_COLOR_REGEX.test(styleTag.innerHTML)) {
            UNSUPPORTED_COLOR_REGEX.lastIndex = 0
            styleTag.innerHTML = styleTag.innerHTML.replace(UNSUPPORTED_COLOR_REGEX, '#23235B')
          }
        })

        clonedDoc.querySelectorAll('[style]').forEach((el) => {
          const styleAttr = el.getAttribute('style')
          if (styleAttr && UNSUPPORTED_COLOR_REGEX.test(styleAttr)) {
            UNSUPPORTED_COLOR_REGEX.lastIndex = 0
            el.setAttribute('style', styleAttr.replace(UNSUPPORTED_COLOR_REGEX, '#23235B'))
          }
        })
      },
    })

    const downloadResult = await triggerPngDownload(canvas, fileName)
    notifyDownloadOutcome(downloadResult, 'Comprobante descargado como imagen con éxito')
    return downloadResult.url
  } catch (err) {
    console.error('Error al capturar imagen:', err)
    handleError(err, 'No se pudo descargar la imagen del comprobante')
    throw err
  }
}

function fitFontSize(ctx, text, maxWidth, maxSize, minSize, weight = '800', fontFam = "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif") {
  let size = maxSize
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontFam}`
    if (ctx.measureText(text).width <= maxWidth) return size
    size -= 1
  }
  return minSize
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || '').trim()
  if (!str) return ''
  if (ctx.measureText(str).width <= maxWidth) return str
  let out = str
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out.trim()}…`
}

function formatCompactAxisCurrency(val) {
  const n = Number(val || 0)
  if (n >= 1000000) return `C$${(n / 1000000).toFixed(1)}M`
  if (n >= 1000) return `C$${Math.round(n / 1000)}k`
  return `C$${Math.round(n)}`
}

function formatReportDay(fechaStr) {
  if (!fechaStr) return '---'
  return formatDateOnly(fechaStr, { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatShortDayAxis(fechaStr) {
  const parts = String(fechaStr || '').split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : String(fechaStr || '')
}

/**
 * Genera y descarga una imagen PNG estilo Dashboard ejecutivo GL Solutions · Noche y Menta
 * con KPIs, gráfico diario, top más vendidos, desglose de facturación diaria y alertas de stock.
 */
export async function downloadReportDashboardPNG({
  business = {},
  isMotoTech = false,
  periodoLabel = 'Mes actual',
  rangoLabel = '',
  resumen = {},
  ventasPorDia = [],
  comprasPorDia = [],
  productosMasVendidos = [],
  productosStockBajo = [],
  stockBajoUmbral = 10,
  fileName = null
} = {}) {
  try {
    await waitForFonts()

    const logoSrc = business?.logo || (isMotoTech ? '/mototech_logo.png' : '/logo.png')
    const logoImg = await loadImage(logoSrc)
    const businessName = business?.name || (isMotoTech ? 'JyG MotoTech' : 'Carnicería María Félix')
    const contactLine = [
      business?.ruc ? `RUC: ${business.ruc}` : '',
      business?.phone ? `Tel: ${business.phone}` : ''
    ].filter(Boolean).join(' · ')

    const dailyAsc = buildDailyReportRows(ventasPorDia, comprasPorDia)
    const dailyDescAll = [...dailyAsc].reverse()
    const MAX_TABLE_ROWS = 31
    const dailyRows = dailyDescAll.slice(0, MAX_TABLE_ROWS)
    const extraDaysCount = Math.max(0, dailyDescAll.length - dailyRows.length)
    const topProducts = (productosMasVendidos || []).slice(0, 7)
    const lowStockList = (productosStockBajo || []).slice(0, 5)

    const ingresos = round2(resumen?.ingresos || 0)
    const gastos = round2(resumen?.gastos || 0)
    const costoVendido = round2(resumen?.costoVendido || 0)
    const ganancia = round2(resumen?.ganancia || 0)
    const totalVentas = Number(resumen?.totalVentas || 0)
    const totalCompras = Number(resumen?.totalCompras || 0)
    const ticketPromedioGeneral = totalVentas > 0 ? round2(ingresos / totalVentas) : 0
    const margenPct = ingresos > 0 ? Math.round((ganancia / ingresos) * 100) : 0

    const W = 1080
    const PAD = 32
    const INNER_W = W - PAD * 2 // 1016
    const FONT_FAM = "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif"
    const mCanvas = document.createElement('canvas')
    const mCtx = mCanvas.getContext('2d')

    const render = (ctx, isDraw) => {
      let y = PAD

      // 1. HEADER BANNER (#23235B)
      const headerH = 108
      if (isDraw) {
        roundRectPath(ctx, PAD, y, INNER_W, headerH, 24)
        ctx.fillStyle = '#23235B'
        ctx.fill()

        drawCircularLogo(ctx, {
          cx: PAD + 28 + 28,
          cy: y + headerH / 2,
          r: 28,
          logoImg,
          isMotoTech,
          fontFam: FONT_FAM
        })

        const textX = PAD + 28 + 56 + 18
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `800 22px ${FONT_FAM}`
        ctx.fillText(truncateText(ctx, businessName, 450), textX, y + 46)

        ctx.fillStyle = '#C9CCEB'
        ctx.font = `500 13px ${FONT_FAM}`
        const subHeader = contactLine ? `Reporte financiero · ${contactLine}` : 'Reporte financiero y operativo'
        ctx.fillText(truncateText(ctx, subHeader, 450), textX, y + 70)

        drawPill(ctx, periodoLabel.toUpperCase(), PAD + INNER_W - 26, y + 22, {
          bg: '#7FD8BE',
          color: '#14153A',
          font: `800 11.5px ${FONT_FAM}`,
          padX: 14,
          height: 26,
          align: 'right'
        })

        ctx.textAlign = 'right'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = '#FFFFFF'
        ctx.font = `700 13.5px ${FONT_FAM}`
        ctx.fillText(rangoLabel || periodoLabel, PAD + INNER_W - 26, y + 68)

        ctx.fillStyle = '#C9CCEB'
        ctx.font = `500 11.5px ${FONT_FAM}`
        ctx.fillText(`Generado: ${formatDateTime(new Date())}`, PAD + INNER_W - 26, y + 88)
      }
      y += headerH + 18

      // 2. 3 KPI CARDS
      const kpiGap = 16
      const kpiW = (INNER_W - kpiGap * 2) / 3
      const kpiH = 122
      const kpis = [
        {
          dark: true,
          label: 'Ingresos (Facturado)',
          value: formatCurrency(ingresos),
          sub: `${totalVentas} ${totalVentas === 1 ? 'venta' : 'ventas'} · Prom. ${formatCurrency(ticketPromedioGeneral)}`,
          valueColor: '#FFFFFF'
        },
        {
          dark: false,
          label: 'Compras del período',
          value: formatCurrency(gastos),
          sub: `${totalCompras} ${totalCompras === 1 ? 'orden de compra' : 'órdenes de compra'}`,
          valueColor: '#14153A'
        },
        {
          dark: false,
          label: 'Ganancia neta',
          value: formatCurrency(ganancia),
          sub: `Costo vendido: ${formatCurrency(costoVendido)} · Margen ${margenPct}%`,
          valueColor: ganancia >= 0 ? '#17714A' : '#9B2C1F'
        }
      ]

      if (isDraw) {
        kpis.forEach((kpi, idx) => {
          const kx = PAD + idx * (kpiW + kpiGap)
          roundRectPath(ctx, kx, y, kpiW, kpiH, 22)
          ctx.fillStyle = kpi.dark ? '#23235B' : '#FFFFFF'
          ctx.fill()
          if (!kpi.dark) {
            ctx.strokeStyle = '#E1E4F0'
            ctx.lineWidth = 1
            ctx.stroke()
          }

          ctx.textAlign = 'left'
          ctx.textBaseline = 'alphabetic'
          ctx.fillStyle = kpi.dark ? '#C9CCEB' : '#54587A'
          ctx.font = `700 13px ${FONT_FAM}`
          ctx.fillText(kpi.label, kx + 22, y + 32)

          const valSize = fitFontSize(ctx, kpi.value, kpiW - 44, 30, 18, '800', FONT_FAM)
          ctx.fillStyle = kpi.valueColor
          ctx.font = `800 ${valSize}px ${FONT_FAM}`
          ctx.fillText(kpi.value, kx + 22, y + 72)

          ctx.fillStyle = kpi.dark ? '#C9CCEB' : '#54587A'
          ctx.font = `500 12px ${FONT_FAM}`
          ctx.fillText(truncateText(ctx, kpi.sub, kpiW - 44), kx + 22, y + 100)
        })
      }
      y += kpiH + 18

      // 3. MIDDLE ROW: DAILY BAR CHART + TOP PRODUCTS
      const midGap = 18
      const leftW = 582
      const rightW = INNER_W - leftW - midGap // 416
      const midH = Math.max(320, 92 + Math.max(topProducts.length, 3) * 38)

      if (isDraw) {
        // Left Card: Bar Chart
        roundRectPath(ctx, PAD, y, leftW, midH, 24)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#E1E4F0'
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.textAlign = 'left'
        ctx.fillStyle = '#14153A'
        ctx.font = `800 17px ${FONT_FAM}`
        ctx.fillText('Tendencia diaria', PAD + 24, y + 36)

        // Legend on right
        ctx.font = `600 11.5px ${FONT_FAM}`
        ctx.textAlign = 'right'
        ctx.fillStyle = '#54587A'
        ctx.fillText('Compras', PAD + leftW - 24, y + 34)
        ctx.fillStyle = '#C9CCEB'
        roundRectPath(ctx, PAD + leftW - 86, y + 25, 10, 10, 3)
        ctx.fill()

        ctx.fillStyle = '#54587A'
        ctx.fillText('Facturado', PAD + leftW - 102, y + 34)
        ctx.fillStyle = '#23235B'
        roundRectPath(ctx, PAD + leftW - 172, y + 25, 10, 10, 3)
        ctx.fill()

        const chartX = PAD + 74
        const chartY = y + 64
        const chartW = leftW - 98
        const chartH = midH - 110

        if (dailyAsc.length === 0) {
          ctx.textAlign = 'center'
          ctx.fillStyle = '#54587A'
          ctx.font = `500 13.5px ${FONT_FAM}`
          ctx.fillText('Sin ventas ni compras registradas en este período.', PAD + leftW / 2, y + midH / 2)
        } else {
          const maxVal = Math.max(
            ...dailyAsc.map((d) => Math.max(d.facturado, d.comprasTotal)),
            1
          )
          const gridSteps = 4
          for (let s = 0; s <= gridSteps; s++) {
            const ratio = s / gridSteps
            const gy = chartY + chartH - ratio * chartH
            ctx.strokeStyle = '#EAECF5'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(chartX, gy)
            ctx.lineTo(chartX + chartW, gy)
            ctx.stroke()

            ctx.textAlign = 'right'
            ctx.fillStyle = '#54587A'
            ctx.font = `600 10.5px ${FONT_FAM}`
            ctx.fillText(formatCompactAxisCurrency(maxVal * ratio), chartX - 10, gy + 3.5)
          }

          const n = dailyAsc.length
          const slotW = chartW / n
          const barGap = Math.max(2, Math.min(5, slotW * 0.08))
          const barW = Math.max(3, Math.min(18, (slotW - barGap * 3) / 2))
          const labelStep = Math.max(1, Math.ceil(n / 9))

          dailyAsc.forEach((d, idx) => {
            const groupCenter = chartX + idx * slotW + slotW / 2
            const hSales = d.facturado > 0 ? Math.max(3, (d.facturado / maxVal) * chartH) : 0
            const hPurch = d.comprasTotal > 0 ? Math.max(3, (d.comprasTotal / maxVal) * chartH) : 0

            if (hSales > 0) {
              roundRectPath(ctx, groupCenter - barW - barGap / 2, chartY + chartH - hSales, barW, hSales, { tl: 4, tr: 4, br: 0, bl: 0 })
              ctx.fillStyle = '#23235B'
              ctx.fill()
            }
            if (hPurch > 0) {
              roundRectPath(ctx, groupCenter + barGap / 2, chartY + chartH - hPurch, barW, hPurch, { tl: 4, tr: 4, br: 0, bl: 0 })
              ctx.fillStyle = '#C9CCEB'
              ctx.fill()
            }

            if (idx % labelStep === 0 || idx === n - 1) {
              ctx.textAlign = 'center'
              ctx.fillStyle = '#54587A'
              ctx.font = `600 10px ${FONT_FAM}`
              ctx.fillText(formatShortDayAxis(d.fecha), groupCenter, chartY + chartH + 20)
            }
          })
        }

        // Right Card: Top Products
        const rx = PAD + leftW + midGap
        roundRectPath(ctx, rx, y, rightW, midH, 24)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#E1E4F0'
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.textAlign = 'left'
        ctx.fillStyle = '#14153A'
        ctx.font = `800 17px ${FONT_FAM}`
        ctx.fillText('Más vendidos', rx + 24, y + 36)

        drawPill(ctx, 'TOP', rx + rightW - 24, y + 18, {
          bg: '#E8EAF8',
          color: '#23235B',
          font: `800 11px ${FONT_FAM}`,
          padX: 11,
          height: 24,
          align: 'right'
        })

        if (topProducts.length === 0) {
          ctx.textAlign = 'center'
          ctx.fillStyle = '#54587A'
          ctx.font = `500 13.5px ${FONT_FAM}`
          ctx.fillText('Sin productos vendidos en este período.', rx + rightW / 2, y + midH / 2)
        } else {
          const maxIngreso = Math.max(...topProducts.map((p) => Number(p.ingresos || 0)), 1)
          let py = y + 66
          topProducts.forEach((item, idx) => {
            const qtyTxt = Number(item.cantidad || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 })
            const amtTxt = formatCurrency(item.ingresos || 0)
            const rightMetric = `${qtyTxt} · ${amtTxt}`

            ctx.font = `700 12.5px ${FONT_FAM}`
            const metricW = ctx.measureText(rightMetric).width
            const maxNameW = rightW - 48 - metricW - 12

            ctx.textAlign = 'left'
            ctx.fillStyle = '#14153A'
            ctx.fillText(truncateText(ctx, item.product_name || 'Producto', Math.max(80, maxNameW)), rx + 24, py)

            ctx.textAlign = 'right'
            ctx.fillStyle = '#54587A'
            ctx.font = `600 12px ${FONT_FAM}`
            ctx.fillText(`${qtyTxt} · `, rx + rightW - 24 - ctx.measureText(amtTxt).width - 2, py)
            ctx.fillStyle = '#14153A'
            ctx.font = `800 12px ${FONT_FAM}`
            ctx.fillText(amtTxt, rx + rightW - 24, py)

            const trackW = rightW - 48
            const fillW = Math.max(12, Math.round((Number(item.ingresos || 0) / maxIngreso) * trackW))
            roundRectPath(ctx, rx + 24, py + 7, trackW, 8, 4)
            ctx.fillStyle = '#E4E7F2'
            ctx.fill()

            roundRectPath(ctx, rx + 24, py + 7, fillW, 8, 4)
            ctx.fillStyle = idx === 0 ? '#7FD8BE' : '#23235B'
            ctx.fill()

            py += 36
          })
        }
      }
      y += midH + 18

      // 4. FULL-WIDTH DAILY BILLING TABLE
      const rowH = 34
      const tableHeaderH = 62
      const colHeaderH = 32
      const totalRowH = 40
      const emptyTableH = 72
      const extraNoteH = extraDaysCount > 0 ? 28 : 0
      const tableCardH = dailyRows.length === 0
        ? tableHeaderH + emptyTableH + 16
        : tableHeaderH + colHeaderH + dailyRows.length * rowH + totalRowH + extraNoteH + 18

      if (isDraw) {
        roundRectPath(ctx, PAD, y, INNER_W, tableCardH, 24)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#E1E4F0'
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.textAlign = 'left'
        ctx.fillStyle = '#14153A'
        ctx.font = `800 17px ${FONT_FAM}`
        ctx.fillText('Facturación y ventas por día', PAD + 24, y + 36)

        drawPill(ctx, `${dailyDescAll.length} ${dailyDescAll.length === 1 ? 'día' : 'días'} · ${totalVentas} ventas`, PAD + INNER_W - 24, y + 18, {
          bg: '#E8EAF8',
          color: '#23235B',
          font: `700 11.5px ${FONT_FAM}`,
          padX: 12,
          height: 26,
          align: 'right'
        })

        let ty = y + tableHeaderH
        if (dailyRows.length === 0) {
          ctx.textAlign = 'center'
          ctx.fillStyle = '#54587A'
          ctx.font = `500 13.5px ${FONT_FAM}`
          ctx.fillText('Sin facturación registrada en este período.', PAD + INNER_W / 2, ty + 38)
        } else {
          // Column headers
          roundRectPath(ctx, PAD + 18, ty, INNER_W - 36, colHeaderH, 10)
          ctx.fillStyle = '#F3F5FA'
          ctx.fill()

          const colFechaX = PAD + 34
          const colVentasX = PAD + 360
          const colFacturadoX = PAD + 575
          const colPromX = PAD + 775
          const colComprasX = PAD + INNER_W - 34

          ctx.fillStyle = '#54587A'
          ctx.font = `800 11.5px ${FONT_FAM}`
          ctx.textAlign = 'left'
          ctx.fillText('FECHA', colFechaX, ty + 20)
          ctx.textAlign = 'right'
          ctx.fillText('VENTAS', colVentasX, ty + 20)
          ctx.fillText('FACTURADO (VENDIDO)', colFacturadoX, ty + 20)
          ctx.fillText('TICKET PROM.', colPromX, ty + 20)
          ctx.fillText('COMPRAS', colComprasX, ty + 20)

          ty += colHeaderH + 4

          dailyRows.forEach((row, idx) => {
            if (idx % 2 === 1) {
              ctx.fillStyle = '#FAFBFD'
              ctx.fillRect(PAD + 18, ty, INNER_W - 36, rowH)
            }

            const textY = ty + 22
            ctx.textAlign = 'left'
            ctx.fillStyle = '#14153A'
            ctx.font = `700 13px ${FONT_FAM}`
            ctx.fillText(formatReportDay(row.fecha), colFechaX, textY)

            ctx.textAlign = 'right'
            ctx.fillStyle = '#43476B'
            ctx.font = `700 13px ${FONT_FAM}`
            ctx.fillText(`${row.ventasCount} ${row.ventasCount === 1 ? 'venta' : 'ventas'}`, colVentasX, textY)

            ctx.fillStyle = row.facturado > 0 ? '#14153A' : '#54587A'
            ctx.font = `800 13.5px ${FONT_FAM}`
            ctx.fillText(formatCurrency(row.facturado), colFacturadoX, textY)

            ctx.fillStyle = '#54587A'
            ctx.font = `600 13px ${FONT_FAM}`
            ctx.fillText(formatCurrency(row.ticketPromedio), colPromX, textY)

            ctx.fillStyle = row.comprasTotal > 0 ? '#43476B' : '#54587A'
            ctx.font = `600 13px ${FONT_FAM}`
            ctx.fillText(formatCurrency(row.comprasTotal), colComprasX, textY)

            ty += rowH
          })

          // Totals row
          roundRectPath(ctx, PAD + 18, ty + 4, INNER_W - 36, totalRowH - 4, 12)
          ctx.fillStyle = '#E8EAF8'
          ctx.fill()

          const totY = ty + 26
          ctx.textAlign = 'left'
          ctx.fillStyle = '#23235B'
          ctx.font = `800 13px ${FONT_FAM}`
          ctx.fillText('TOTAL DEL PERÍODO', colFechaX, totY)

          ctx.textAlign = 'right'
          ctx.fillText(`${totalVentas} ${totalVentas === 1 ? 'venta' : 'ventas'}`, colVentasX, totY)
          ctx.fillText(formatCurrency(ingresos), colFacturadoX, totY)
          ctx.fillText(formatCurrency(ticketPromedioGeneral), colPromX, totY)
          ctx.fillText(formatCurrency(gastos), colComprasX, totY)

          if (extraDaysCount > 0) {
            ctx.textAlign = 'center'
            ctx.fillStyle = '#54587A'
            ctx.font = `500 11.5px ${FONT_FAM}`
            ctx.fillText(`Mostrando los últimos ${MAX_TABLE_ROWS} días con actividad (+${extraDaysCount} días anteriores incluidos en los totales).`, W / 2, ty + totalRowH + 18)
          }
        }
      }
      y += tableCardH + 16

      // 5. COMPACT LOW STOCK ALERT STRIP (optional if items exist)
      if (lowStockList.length > 0) {
        const alertH = 58
        if (isDraw) {
          roundRectPath(ctx, PAD, y, INNER_W, alertH, 18)
          ctx.fillStyle = '#FFFFFF'
          ctx.fill()
          ctx.strokeStyle = '#E1E4F0'
          ctx.lineWidth = 1
          ctx.stroke()

          const totalLow = (productosStockBajo || []).length
          const pillW = drawPill(ctx, `Stock bajo (≤${stockBajoUmbral}): ${totalLow}`, PAD + 16, y + 16, {
            bg: '#FFF1E0',
            color: '#8A4B00',
            font: `800 12px ${FONT_FAM}`,
            padX: 12,
            height: 26,
            align: 'left'
          })

          const summaryItems = lowStockList
            .map((p) => `${p.nombre} (${Number(p.stock || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 })})`)
            .join('  ·  ')
          ctx.textAlign = 'left'
          ctx.fillStyle = '#43476B'
          ctx.font = `600 12.5px ${FONT_FAM}`
          ctx.fillText(truncateText(ctx, summaryItems, INNER_W - pillW - 48), PAD + 28 + pillW, y + 33)
        }
        y += alertH + 14
      }

      // 6. FOOTER
      if (isDraw) {
        ctx.textAlign = 'center'
        ctx.fillStyle = '#54587A'
        ctx.font = `600 11.5px ${FONT_FAM}`
        ctx.fillText(`GL Solutions · ${businessName}`, W / 2, y + 14)
      }
      y += 26

      return { totalH: y + PAD - 12 }
    }

    const { totalH } = render(mCtx, false)
    const { canvas, ctx } = createHiDpiCanvas(W, totalH, 2)

    ctx.fillStyle = '#F3F5FA'
    ctx.fillRect(0, 0, W, totalH)

    render(ctx, true)

    const resolvedName = fileName || `reporte-dashboard-${new Date().toISOString().slice(0, 10)}.png`
    const downloadResult = await triggerPngDownload(canvas, resolvedName)
    notifyDownloadOutcome(downloadResult, 'Imagen del reporte descargada con éxito')
    return downloadResult.url
  } catch (err) {
    console.error('Error al generar imagen del reporte:', err)
    handleError(err, 'No se pudo descargar la imagen del reporte')
    throw err
  }
}
