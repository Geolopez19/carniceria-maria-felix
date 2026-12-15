import { showSuccess, handleError } from './errorHandler'
import { formatDateTime, formatDateOnly } from './dateUtils'
import { extractPlazos } from '../services/apartados'

const UNSUPPORTED_COLOR_REGEX = /(?:oklch|oklab|lab|lch|color-mix)\([^)]*(?:\([^)]*\)[^)]*)*\)/g

export function formatVoucherCurrency(val) {
  return `C$ ${Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatVoucherPaymentMethod(method) {
  const m = String(method || 'efectivo').toLowerCase()
  if (m === 'tarjeta') return 'Tarjeta'
  if (m === 'transferencia') return 'Transferencia'
  return 'Efectivo'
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
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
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
    if (document.fonts?.ready) {
      await document.fonts.ready
    }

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
    const SCALE = 2
    const canvas = document.createElement('canvas')
    canvas.width = W * SCALE
    canvas.height = totalH * SCALE
    const ctx = canvas.getContext('2d')
    ctx.scale(SCALE, SCALE)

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

    const imageURL = canvas.toDataURL('image/png', 1.0)
    const link = document.createElement('a')
    link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`
    link.href = imageURL
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    showSuccess('Comprobante descargado como imagen con éxito')
    return imageURL
  } catch (err) {
    console.error('Error al generar imagen:', err)
    handleError(err, 'No se pudo descargar la imagen del comprobante')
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
    if (document.fonts?.ready) {
      await document.fonts.ready
    }
    await waitForImages(element)

    const { default: html2canvas } = await import('html2canvas')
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

    const imageURL = canvas.toDataURL('image/png', 1.0)
    const link = document.createElement('a')
    link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`
    link.href = imageURL
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    showSuccess('Comprobante descargado como imagen con éxito')
    return imageURL
  } catch (err) {
    console.error('Error al capturar imagen:', err)
    handleError(err, 'No se pudo descargar la imagen del comprobante')
    throw err
  }
}
