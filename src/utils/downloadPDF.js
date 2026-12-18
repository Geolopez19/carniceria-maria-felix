import { useToastStore } from '../stores/toastStore'
import { getInvoicePDF } from './pdfGenerator'
import { getLocalDateString, parseDate } from './dateUtils'
import { loadWithChunkRetry } from './chunkReload'

const MANAGUA_TZ = 'America/Managua'

const fmtNIO = (value) => {
  const formatted = (Number(value) || 0).toLocaleString('es-NI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
  return `C$ ${formatted}`
}

const formatFechaManagua = (dateStr) => {
  if (!dateStr) return '---'
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const [, y, m, d] = match
    const noonUtc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0))
    return noonUtc.toLocaleDateString('es-NI', {
      timeZone: MANAGUA_TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }
  const parsed = parseDate(dateStr)
  if (!parsed) return String(dateStr)
  return parsed.toLocaleDateString('es-NI', {
    timeZone: MANAGUA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const formatDateTimeManagua = (dateInput) => {
  const parsed = parseDate(dateInput)
  if (!parsed) return '---'
  return parsed.toLocaleString('es-NI', {
    timeZone: MANAGUA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}

const formatTimeManagua = (dateInput) => {
  const parsed = parseDate(dateInput)
  if (!parsed) return '--:--'
  return parsed.toLocaleTimeString('es-NI', {
    timeZone: MANAGUA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}

export async function downloadInvoicePDF({ order, items, business }) {
  const toastStore = useToastStore()
  try {
    const pdf = await getInvoicePDF({ order, items, business })
    
    // Generar nombre de archivo sanitizado (solo caracteres seguros)
    const isFactura = String(order?.status || '').toLowerCase() === 'paid'
    const titulo = isFactura ? 'FACTURA' : 'OFERTA'
    const safeNumber = String(order.invoice_number || order.number || '000').replace(/[^a-zA-Z0-9_-]+/g, '_')
    const safeCustomer = String(order.customer_name || 'cliente').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'cliente'
    const fileName = `${titulo}_${safeNumber}_${safeCustomer}.pdf`
    
    pdf.save(fileName)
    return Promise.resolve()
  } catch (error) {
    console.error('Error al descargar PDF:', error)
    toastStore.showError('Error PDF', error.message)
    return Promise.reject(error)
  }
}

export async function downloadCierreCajaPDF({
  fecha,
  cierre = null,
  resumen = {},
  movimientos = [],
  businessName = '',
  company = ''
} = {}) {
  const toastStore = useToastStore()
  try {
    const { jsPDF } = await loadWithChunkRetry(() => import('jspdf'))

    // Paleta Noche y Menta
    const BRAND = [35, 35, 91]            // #23235B
    const INK = [20, 21, 58]              // #14153A
    const MUTED = [84, 88, 122]           // #54587A
    const BORDER = [225, 228, 240]        // #E1E4F0
    const BG_SUBTLE = [243, 245, 250]     // #F3F5FA
    const ACCENT = [127, 216, 190]        // #7FD8BE
    const ON_BRAND_MUTED = [201, 204, 235]// #C9CCEB
    const SUCCESS_BG = [227, 246, 236]    // #E3F6EC
    const SUCCESS_FG = [23, 113, 74]      // #17714A
    const BRAND_BG = [232, 234, 248]      // #E8EAF8
    const DANGER_BG = [253, 233, 227]     // #FDE9E3
    const DANGER_FG = [155, 44, 31]       // #9B2C1F
    const WARN_BG = [255, 241, 224]       // #FFF1E0
    const WARN_FG = [138, 75, 0]          // #8A4B00

    const isMotoTech = String(company || '').toLowerCase() === 'mototech'
    const resolvedBizName =
      String(businessName || '').trim() ||
      (isMotoTech ? 'JyG MotoTech' : company === 'carniceria' ? 'Carnicería María Félix' : 'GL Solutions')

    const safeFecha =
      String(fecha || cierre?.fecha_cierre || resumen?.fecha || getLocalDateString()).trim() || getLocalDateString()
    const isCerrado = String(cierre?.status || resumen?.status || '').toLowerCase() === 'cerrado'

    const pickNum = (key) => {
      const primary = isCerrado ? cierre : resumen
      const secondary = isCerrado ? resumen : cierre
      const val = primary?.[key] ?? secondary?.[key] ?? 0
      const parsed = Number(val)
      return Number.isFinite(parsed) ? parsed : 0
    }

    const fondoInicial = pickNum('fondo_inicial')
    const ventasEfectivo = pickNum('ventas_efectivo')
    const ventasTarjeta = pickNum('ventas_tarjeta')
    const ventasTransferencia = pickNum('ventas_transferencia')
    const ventasCredito = pickNum('ventas_credito')
    const ventasOtro = pickNum('ventas_otro')
    const explicitVentasTotal = isCerrado
      ? cierre?.ventas_total ?? resumen?.ventas_total
      : resumen?.ventas_total ?? cierre?.ventas_total
    const ventasTotal =
      explicitVentasTotal !== undefined && explicitVentasTotal !== null
        ? Number(explicitVentasTotal) || 0
        : ventasEfectivo + ventasTarjeta + ventasTransferencia + ventasCredito + ventasOtro

    const cantidadVentas = pickNum('cantidad_ventas')
    const totalCancelado = pickNum('total_cancelado')
    const cantidadCanceladas = pickNum('cantidad_canceladas')
    const abonosEfectivo = pickNum('abonos_efectivo')
    const abonosOtros = pickNum('abonos_otros')
    const abonosTotal = abonosEfectivo + abonosOtros
    const apartadosEntregados = pickNum('apartados_entregados_total')
    const ingresosCaja = pickNum('ingresos_caja')
    const egresosCaja = pickNum('egresos_caja')
    const comprasEfectivo = pickNum('compras_efectivo')
    const efectivoEsperado = pickNum('efectivo_esperado')

    const rawContado = cierre?.efectivo_contado ?? resumen?.efectivo_contado
    const hasContado = rawContado !== null && rawContado !== undefined && rawContado !== '' && Number.isFinite(Number(rawContado))
    const efectivoContado = hasContado ? Number(rawContado) : null

    const rawDiff = cierre?.diferencia ?? resumen?.diferencia
    const diferencia =
      rawDiff !== null && rawDiff !== undefined && rawDiff !== '' && Number.isFinite(Number(rawDiff))
        ? Number(rawDiff)
        : hasContado
          ? Math.round((efectivoContado - efectivoEsperado) * 100) / 100
          : null

    let diffLabel = 'Pendiente'
    let diffDisplay = 'Pendiente'
    let diffBg = WARN_BG
    let diffFg = WARN_FG
    if (diferencia !== null) {
      if (Math.abs(diferencia) < 0.005) {
        diffLabel = 'Cuadrado'
        diffDisplay = fmtNIO(0)
        diffBg = SUCCESS_BG
        diffFg = SUCCESS_FG
      } else if (diferencia > 0) {
        diffLabel = 'Sobrante'
        diffDisplay = `+${fmtNIO(diferencia)}`
        diffBg = BRAND_BG
        diffFg = BRAND
      } else {
        diffLabel = 'Faltante'
        diffDisplay = `-${fmtNIO(Math.abs(diferencia))}`
        diffBg = DANGER_BG
        diffFg = DANGER_FG
      }
    }

    const pdf = new jsPDF('p', 'mm', 'a4')
    const pageWidth = pdf.internal.pageSize.width
    const marginX = 16
    const contentWidth = pageWidth - marginX * 2

    const ensureSpace = (neededH) => {
      if (yPos + neededH > 274) {
        pdf.addPage()
        yPos = 18
      }
    }

    // --- HEADER NOCHE Y MENTA ---
    const headerH = 38
    pdf.setFillColor(...BRAND)
    pdf.rect(0, 0, pageWidth, headerH, 'F')
    // Acento sutil inferior
    pdf.setFillColor(...ACCENT)
    pdf.rect(0, headerH - 1.5, pageWidth, 1.5, 'F')

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(17)
    pdf.setTextColor(255, 255, 255)
    pdf.text(resolvedBizName, marginX, 15)

    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(10.5)
    pdf.setTextColor(...ON_BRAND_MUTED)
    pdf.text('CIERRE DE CAJA DIARIO', marginX, 23)

    pdf.setFontSize(8.5)
    pdf.text(`Generado: ${formatDateTimeManagua(new Date())}`, marginX, 30)

    // Caja blanca flotante derecha: Fecha y Estado
    const cardW = 54
    const cardX = pageWidth - marginX - cardW
    pdf.setFillColor(255, 255, 255)
    pdf.roundedRect(cardX, 7, cardW, 23, 2.5, 2.5, 'F')

    pdf.setTextColor(...MUTED)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(7.5)
    pdf.text('FECHA DE CIERRE', cardX + cardW / 2, 13, { align: 'center' })

    pdf.setTextColor(...INK)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(10.5)
    pdf.text(formatFechaManagua(safeFecha), cardX + cardW / 2, 19.5, { align: 'center' })

    const statusBadgeBg = isCerrado ? SUCCESS_BG : WARN_BG
    const statusBadgeFg = isCerrado ? SUCCESS_FG : WARN_FG
    pdf.setFillColor(...statusBadgeBg)
    pdf.roundedRect(cardX + 11, 22, cardW - 22, 5.5, 2.5, 2.5, 'F')
    pdf.setTextColor(...statusBadgeFg)
    pdf.setFontSize(7.5)
    pdf.text(isCerrado ? 'CERRADO' : 'ABIERTO', cardX + cardW / 2, 25.8, { align: 'center' })

    // --- METADATA DEL TURNO ---
    let yPos = headerH + 8
    pdf.setFillColor(...BG_SUBTLE)
    pdf.setDrawColor(...BORDER)
    pdf.setLineWidth(0.3)
    pdf.roundedRect(marginX, yPos, contentWidth, 16, 2.5, 2.5, 'FD')

    const responsable = cierre?.closed_by_name || cierre?.opened_by_name || '---'
    const aperturaTxt = cierre?.opened_at ? formatDateTimeManagua(cierre.opened_at) : '---'
    const cierreTxt = cierre?.closed_at ? formatDateTimeManagua(cierre.closed_at) : 'En curso'

    pdf.setFontSize(8)
    pdf.setFont('helvetica', 'bold')
    pdf.setTextColor(...MUTED)
    pdf.text('RESPONSABLE', marginX + 4, yPos + 5.5)
    pdf.text('APERTURA', marginX + 66, yPos + 5.5)
    pdf.text('CIERRE', marginX + 124, yPos + 5.5)

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(9)
    pdf.setTextColor(...INK)
    pdf.text(String(responsable).slice(0, 30), marginX + 4, yPos + 11.5)
    pdf.text(aperturaTxt, marginX + 66, yPos + 11.5)
    pdf.text(cierreTxt, marginX + 124, yPos + 11.5)

    yPos += 23

    // --- ARQUEO: ESPERADO VS CONTADO VS DIFERENCIA ---
    pdf.setFillColor(...BRAND)
    pdf.roundedRect(marginX, yPos, contentWidth, 24, 3, 3, 'F')

    const colW = contentWidth / 3
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8)
    pdf.setTextColor(...ON_BRAND_MUTED)
    pdf.text('EFECTIVO ESPERADO', marginX + 6, yPos + 7.5)
    pdf.text('EFECTIVO CONTADO', marginX + colW + 6, yPos + 7.5)
    pdf.text('DIFERENCIA', marginX + colW * 2 + 6, yPos + 7.5)

    pdf.setFontSize(13)
    pdf.setTextColor(255, 255, 255)
    pdf.text(fmtNIO(efectivoEsperado), marginX + 6, yPos + 16.5)
    pdf.text(hasContado ? fmtNIO(efectivoContado) : 'Pendiente', marginX + colW + 6, yPos + 16.5)

    // Badge de diferencia dentro de la tarjeta héroe
    pdf.setFillColor(...diffBg)
    pdf.roundedRect(marginX + colW * 2 + 6, yPos + 10.5, colW - 12, 8.5, 2.5, 2.5, 'F')
    pdf.setTextColor(...diffFg)
    pdf.setFontSize(9.5)
    pdf.text(`${diffLabel}: ${diffDisplay}`, marginX + colW * 2 + 6 + (colW - 12) / 2, yPos + 16, {
      align: 'center'
    })

    yPos += 31

    // Helper para tablas limpias
    const drawSectionTable = (title, rows, highlightLast = false) => {
      ensureSpace(18 + rows.length * 7.5)

      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(10)
      pdf.setTextColor(...BRAND)
      pdf.text(title, marginX, yPos)
      yPos += 3.5

      pdf.setDrawColor(...BORDER)
      pdf.setLineWidth(0.3)

      rows.forEach((row, idx) => {
        ensureSpace(9)
        const isTotal = highlightLast && idx === rows.length - 1
        const rowH = isTotal ? 8.5 : 7.2

        if (isTotal) {
          pdf.setFillColor(...BRAND_BG)
          pdf.rect(marginX, yPos, contentWidth, rowH, 'F')
        } else if (idx % 2 === 1) {
          pdf.setFillColor(...BG_SUBTLE)
          pdf.rect(marginX, yPos, contentWidth, rowH, 'F')
        }

        pdf.setFont('helvetica', isTotal || row.bold ? 'bold' : 'normal')
        pdf.setFontSize(isTotal ? 9.5 : 9)
        pdf.setTextColor(...(isTotal ? BRAND : INK))
        pdf.text(row.label, marginX + 4, yPos + 5)

        if (row.sub) {
          pdf.setFont('helvetica', 'normal')
          pdf.setFontSize(8)
          pdf.setTextColor(...MUTED)
          pdf.text(row.sub, marginX + 108, yPos + 5, { align: 'right' })
        }

        pdf.setFont('helvetica', isTotal || row.bold ? 'bold' : 'normal')
        pdf.setFontSize(isTotal ? 9.5 : 9)
        pdf.setTextColor(...(row.color || (isTotal ? BRAND : INK)))
        pdf.text(row.value, marginX + contentWidth - 4, yPos + 5, { align: 'right' })

        yPos += rowH
      })

      yPos += 7
    }

    // --- 1. RESUMEN DE EFECTIVO EN CAJA ---
    const cashRows = [
      { label: 'Fondo inicial de apertura', value: fmtNIO(fondoInicial) },
      { label: '(+) Ventas cobradas en efectivo', value: fmtNIO(ventasEfectivo) }
    ]
    if (abonosEfectivo > 0 || isMotoTech) {
      cashRows.push({ label: '(+) Abonos de apartados en efectivo', value: fmtNIO(abonosEfectivo) })
    }
    cashRows.push(
      { label: '(+) Ingresos manuales de caja', value: fmtNIO(ingresosCaja) },
      { label: '(-) Retiros y gastos de caja', value: `-${fmtNIO(egresosCaja)}`, color: DANGER_FG },
      { label: '(-) Compras pagadas con efectivo de caja', value: `-${fmtNIO(comprasEfectivo)}`, color: DANGER_FG },
      { label: 'Efectivo esperado en caja', value: fmtNIO(efectivoEsperado), bold: true }
    )
    drawSectionTable('RESUMEN DE FLUJO DE EFECTIVO', cashRows, true)

    // --- 2. DESGLOSE POR MÉTODO DE PAGO ---
    const paymentRows = [
      { label: 'Efectivo', value: fmtNIO(ventasEfectivo) },
      { label: 'Tarjeta', value: fmtNIO(ventasTarjeta) },
      { label: 'Transferencia bancaria', value: fmtNIO(ventasTransferencia) },
      { label: 'Crédito (por cobrar)', value: fmtNIO(ventasCredito) },
      { label: 'Otro método', value: fmtNIO(ventasOtro) },
      {
        label: 'Total ventas registradas',
        sub: `${cantidadVentas} ${cantidadVentas === 1 ? 'venta' : 'ventas'}`,
        value: fmtNIO(ventasTotal),
        bold: true
      }
    ]
    drawSectionTable('DESGLOSE DE VENTAS POR MÉTODO DE PAGO', paymentRows, true)

    // --- 3. APARTADOS (MOTOTECH) Y ANULACIONES ---
    const extraRows = []
    if (abonosTotal > 0 || apartadosEntregados > 0 || isMotoTech) {
      extraRows.push(
        { label: 'Abonos de apartados (efectivo)', value: fmtNIO(abonosEfectivo) },
        { label: 'Abonos de apartados (otros métodos)', value: fmtNIO(abonosOtros) },
        {
          label: 'Apartados entregados (informativo)',
          sub: 'No suma doble a ventas',
          value: fmtNIO(apartadosEntregados)
        }
      )
    }
    extraRows.push({
      label: 'Ventas anuladas en la fecha',
      sub: `${cantidadCanceladas} ${cantidadCanceladas === 1 ? 'anulación' : 'anulaciones'}`,
      value: fmtNIO(totalCancelado),
      color: cantidadCanceladas > 0 ? DANGER_FG : INK
    })
    drawSectionTable('OTROS CONCEPTOS Y ANULACIONES', extraRows, false)

    // --- 4. DENOMINACIONES (SI EXISTEN) ---
    const rawDenoms = cierre?.denominaciones
    if (rawDenoms && typeof rawDenoms === 'object') {
      const denomEntries = Object.entries(rawDenoms)
        .filter(([, count]) => Number(count) > 0)
        .sort((a, b) => Number(b[0]) - Number(a[0]))
      if (denomEntries.length > 0) {
        const denomRows = denomEntries.map(([val, count]) => ({
          label: `Denominación ${fmtNIO(Number(val))}`,
          sub: `x ${Number(count)}`,
          value: fmtNIO(Number(val) * Number(count))
        }))
        drawSectionTable('ARQUEO POR DENOMINACIÓN', denomRows, false)
      }
    }

    // --- 5. MOVIMIENTOS MANUALES DE CAJA ---
    const safeMovs = Array.isArray(movimientos) ? movimientos : []
    ensureSpace(26)

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(10)
    pdf.setTextColor(...BRAND)
    pdf.text(`MOVIMIENTOS DE CAJA (${safeMovs.length})`, marginX, yPos)
    yPos += 3.5

    const drawMovHeader = (headerY) => {
      pdf.setFillColor(...BRAND)
      pdf.rect(marginX, headerY, contentWidth, 8, 'F')
      pdf.setTextColor(255, 255, 255)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(8.5)
      pdf.text('HORA', marginX + 4, headerY + 5.4)
      pdf.text('TIPO', marginX + 26, headerY + 5.4)
      pdf.text('MOTIVO', marginX + 52, headerY + 5.4)
      pdf.text('RESPONSABLE', marginX + 124, headerY + 5.4)
      pdf.text('MONTO', marginX + contentWidth - 4, headerY + 5.4, { align: 'right' })
    }

    drawMovHeader(yPos)
    yPos += 8

    if (safeMovs.length === 0) {
      pdf.setFillColor(...BG_SUBTLE)
      pdf.rect(marginX, yPos, contentWidth, 9, 'F')
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(8.5)
      pdf.setTextColor(...MUTED)
      pdf.text('No se registraron movimientos manuales en esta fecha.', marginX + contentWidth / 2, yPos + 5.8, {
        align: 'center'
      })
      yPos += 14
    } else {
      safeMovs.forEach((mov, idx) => {
        const motivoLines = pdf.splitTextToSize(String(mov?.motivo || 'Sin motivo'), 68)
        const rowH = Math.max(7.5, motivoLines.length * 4.2 + 3)

        if (yPos + rowH > 266) {
          pdf.addPage()
          yPos = 18
          drawMovHeader(yPos)
          yPos += 8
        }

        if (idx % 2 === 1) {
          pdf.setFillColor(...BG_SUBTLE)
          pdf.rect(marginX, yPos, contentWidth, rowH, 'F')
        }

        const tipoRaw = String(mov?.tipo || '').toLowerCase()
        const tipoLabel =
          tipoRaw === 'ingreso' ? 'Ingreso' : tipoRaw === 'retiro' ? 'Retiro' : tipoRaw === 'gasto' ? 'Gasto' : 'Mov.'
        const isIngreso = tipoRaw === 'ingreso'
        const textY = yPos + 4.9

        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(8.5)
        pdf.setTextColor(...MUTED)
        pdf.text(formatTimeManagua(mov?.created_at), marginX + 4, textY)

        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(...(isIngreso ? SUCCESS_FG : DANGER_FG))
        pdf.text(tipoLabel, marginX + 26, textY)

        pdf.setFont('helvetica', 'normal')
        pdf.setTextColor(...INK)
        motivoLines.forEach((line, li) => {
          pdf.text(line, marginX + 52, textY + li * 4.2)
        })

        pdf.setTextColor(...MUTED)
        pdf.text(String(mov?.created_by_name || '---').slice(0, 20), marginX + 124, textY)

        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(...(isIngreso ? SUCCESS_FG : DANGER_FG))
        pdf.text(`${isIngreso ? '+' : '-'}${fmtNIO(mov?.monto)}`, marginX + contentWidth - 4, textY, {
          align: 'right'
        })

        yPos += rowH
      })
      yPos += 8
    }

    // --- NOTAS ---
    if (cierre?.notas) {
      const noteLines = pdf.splitTextToSize(String(cierre.notas), contentWidth - 8)
      ensureSpace(14 + noteLines.length * 4.5)

      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(9.5)
      pdf.setTextColor(...BRAND)
      pdf.text('OBSERVACIONES', marginX, yPos)
      yPos += 4

      pdf.setFillColor(...BG_SUBTLE)
      pdf.setDrawColor(...BORDER)
      const boxH = Math.max(10, noteLines.length * 4.5 + 5)
      pdf.roundedRect(marginX, yPos, contentWidth, boxH, 2, 2, 'FD')
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(8.5)
      pdf.setTextColor(...INK)
      pdf.text(noteLines, marginX + 4, yPos + 5.5)
      yPos += boxH + 8
    }

    // --- FIRMAS ---
    ensureSpace(26)
    yPos += 8
    pdf.setDrawColor(...MUTED)
    pdf.setLineWidth(0.4)
    pdf.line(marginX + 8, yPos + 10, marginX + 78, yPos + 10)
    pdf.line(pageWidth - marginX - 78, yPos + 10, pageWidth - marginX - 8, yPos + 10)

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8.5)
    pdf.setTextColor(...INK)
    pdf.text('Cajero / Responsable', marginX + 43, yPos + 15, { align: 'center' })
    pdf.text('Supervisor / Administración', pageWidth - marginX - 43, yPos + 15, { align: 'center' })

    // --- FOOTER EN TODAS LAS PÁGINAS ---
    const pageCount = pdf.internal.getNumberOfPages()
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(8)
      pdf.setTextColor(...MUTED)
      pdf.text(`GL Solutions · Cierre de Caja Diario (${resolvedBizName})`, marginX, 288)
      pdf.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, 288, { align: 'right' })
    }

    const sanitizedFecha = safeFecha.replace(/[^a-zA-Z0-9_-]+/g, '_')
    const fileName = `cierre-caja-${sanitizedFecha}.pdf`
    pdf.save(fileName)
    return Promise.resolve()
  } catch (error) {
    console.error('Error al descargar PDF de cierre:', error)
    toastStore.showError('Error PDF', error.message)
    return Promise.reject(error)
  }
}
