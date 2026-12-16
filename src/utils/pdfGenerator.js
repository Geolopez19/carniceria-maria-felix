/**
 * Carga una imagen de forma segura y la convierte a DataURL PNG para jsPDF.
 * Retorna null si no hay DOM, si falla la carga o si hay bloqueo CORS.
 */
async function loadLogoDataUrl(src) {
  if (!src || typeof window === 'undefined' || typeof Image === 'undefined' || typeof document === 'undefined') {
    return null
  }

  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    const timer = setTimeout(() => finish(null), 2500)

    try {
      const img = new Image()
      if (/^https?:\/\//i.test(src)) {
        img.crossOrigin = 'anonymous'
      }

      img.onload = () => {
        try {
          const width = img.naturalWidth || img.width
          const height = img.naturalHeight || img.height
          if (!width || !height) {
            finish(null)
            return
          }
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            finish(null)
            return
          }
          ctx.drawImage(img, 0, 0, width, height)
          const dataUrl = canvas.toDataURL('image/png')
          finish({ dataUrl, width, height })
        } catch {
          finish(null)
        }
      }

      img.onerror = () => finish(null)
      img.src = src
    } catch {
      finish(null)
    }
  })
}

function formatPaymentMethod(method, isFactura) {
  const raw = method === null || method === undefined ? '' : String(method).trim()
  if (!raw) return ''
  const lower = raw.toLowerCase()
  if (lower === 'efectivo') return 'Efectivo'
  if (lower === 'transferencia') return isFactura ? 'Transferencia (Ref. bancaria)' : 'Transferencia bancaria'
  if (lower === 'tarjeta') return 'Tarjeta (POS)'
  if (lower === 'credito') return isFactura ? 'Crédito (Pendiente de pago)' : 'Crédito'
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

function formatFolio(order) {
  const invoiceNum = order?.invoice_number === null || order?.invoice_number === undefined
    ? ''
    : String(order.invoice_number).trim()
  if (invoiceNum) {
    return invoiceNum.startsWith('#') ? invoiceNum : `# ${invoiceNum}`
  }

  const orderNum = order?.number === null || order?.number === undefined
    ? ''
    : String(order.number).trim()
  if (orderNum) {
    if (/^(#|OF-|F-)/i.test(orderNum)) {
      return orderNum.startsWith('#') ? orderNum : `# ${orderNum}`
    }
    return `OF-${orderNum}`
  }

  return 'BORRADOR'
}

function formatDocDate(dateValue) {
  const parsed = dateValue ? new Date(dateValue) : new Date()
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed
  try {
    return safeDate.toLocaleDateString('es-NI', {
      timeZone: 'America/Managua',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  } catch {
    return safeDate.toLocaleDateString('es-NI', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }
}

/**
 * Generates the Invoice/Quote PDF using jsPDF with Noche y Menta styling.
 * Returns the jsPDF object (does not save it).
 */
export async function getInvoicePDF({ order = {}, items = [], business = {} } = {}) {
  const { jsPDF } = await import('jspdf')

  const safeStr = (val, fallback = '') => (val === null || val === undefined ? fallback : String(val))
  const safeNum = (val, fallback = 0) => {
    const n = Number(val)
    return Number.isFinite(n) ? n : fallback
  }

  const safeOrder = order || {}
  const safeItems = Array.isArray(items) ? items : []
  const safeBiz = {
    name: safeStr(business?.name, 'GL Solutions').trim() || 'GL Solutions',
    address: safeStr(business?.address).trim(),
    phone: safeStr(business?.phone).trim(),
    ruc: safeStr(business?.ruc).trim(),
    email: safeStr(business?.email).trim(),
    website: safeStr(business?.website).trim(),
    currency: safeStr(business?.currency, 'C$').trim() || 'C$',
    logo: safeStr(business?.logo || business?.logo_url).trim()
  }

  // Paleta Noche y Menta
  const NAVY = [35, 35, 91]              // #23235B
  const INK = [20, 21, 58]               // #14153A
  const MUTED = [84, 88, 122]            // #54587A
  const SOFT_TINT = [243, 245, 250]      // #F3F5FA
  const BORDER = [225, 228, 240]         // #E1E4F0
  const DIVIDER = [234, 236, 245]        // #EAECF5
  const MENTA = [127, 216, 190]          // #7FD8BE
  const ON_NAVY_MUTED = [201, 204, 235]  // #C9CCEB
  const WARN_FG = [138, 75, 0]           // #8A4B00
  const DANGER_BG = [253, 233, 227]      // #FDE9E3
  const DANGER_FG = [155, 44, 31]        // #9B2C1F

  const statusLower = String(safeOrder.status || '').toLowerCase()
  const isFactura = statusLower === 'paid'
  const isCancelled = statusLower === 'cancelled'
  const docTitle = isFactura ? 'FACTURA' : 'COTIZACIÓN'
  const subBadge = !isFactura ? (isCancelled ? 'ANULADA' : 'OFERTA COMERCIAL') : ''
  const folioText = formatFolio(safeOrder)
  const fechaText = formatDocDate(safeOrder.created_at)

  const fmtMoney = (n) => safeNum(n, 0).toLocaleString('es-NI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
  const fmtQty = (q) => safeNum(q, 0).toLocaleString('es-NI', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  })

  // Cargar logo de forma resiliente antes de dibujar
  const logoAsset = await loadLogoDataUrl(safeBiz.logo)

  // Crear nuevo PDF (A4: 210mm x 297mm)
  const pdf = new jsPDF('p', 'mm', 'a4')
  const pageWidth = pdf.internal.pageSize.width
  const marginX = 16
  const contentWidth = pageWidth - marginX * 2 // 178mm
  const rightEdge = pageWidth - marginX

  // --- CÁLCULO PREVIO DEL ENCABEZADO ---
  const docCardW = 56
  const logoSize = logoAsset ? 17 : 0
  const logoGap = logoAsset ? 4.5 : 0
  const bizTextX = marginX + logoSize + logoGap
  const bizMaxW = contentWidth - docCardW - 8 - logoSize - logoGap

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  const bizNameLines = pdf.splitTextToSize(safeBiz.name, Math.max(55, bizMaxW))

  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8.5)
  const bizInfoLines = []
  if (safeBiz.address) bizInfoLines.push(...pdf.splitTextToSize(safeBiz.address, Math.max(55, bizMaxW)))
  const contactParts = []
  if (safeBiz.ruc) contactParts.push(`RUC: ${safeBiz.ruc}`)
  if (safeBiz.phone) contactParts.push(`Tel: ${safeBiz.phone}`)
  if (contactParts.length > 0) bizInfoLines.push(contactParts.join(' · '))
  if (safeBiz.email) bizInfoLines.push(safeBiz.email)
  if (safeBiz.website) bizInfoLines.push(safeBiz.website)

  const nameStartY = 14.5
  const nameBottomY = nameStartY + (bizNameLines.length - 1) * 6.2
  const infoStartY = nameBottomY + 5.5
  const infoBottomY = bizInfoLines.length > 0
    ? infoStartY + (bizInfoLines.length - 1) * 4.2
    : nameBottomY
  const leftBlockBottom = Math.max(infoBottomY, logoAsset ? 10 + logoSize : 0)

  const docCardTop = subBadge ? 25.5 : 21
  const docCardH = 19.5
  const headerH = Math.max(50, leftBlockBottom + 8, docCardTop + docCardH + 7)

  // --- ENCABEZADO NOCHE Y MENTA ---
  pdf.setFillColor(...NAVY)
  pdf.rect(0, 0, pageWidth, headerH, 'F')

  // Barra de acento inferior en Menta
  pdf.setFillColor(...MENTA)
  pdf.rect(0, headerH - 1.8, pageWidth, 1.8, 'F')

  // Logo empresarial con marco blanco y anillo Menta
  if (logoAsset) {
    const logoBoxY = 10
    pdf.setFillColor(255, 255, 255)
    pdf.setDrawColor(...MENTA)
    pdf.setLineWidth(0.55)
    pdf.roundedRect(marginX, logoBoxY, logoSize, logoSize, 3, 3, 'FD')

    const pad = 1.6
    const innerMax = logoSize - pad * 2
    const ratio = logoAsset.width / logoAsset.height
    const drawW = ratio >= 1 ? innerMax : innerMax * ratio
    const drawH = ratio >= 1 ? innerMax / ratio : innerMax
    const imgX = marginX + (logoSize - drawW) / 2
    const imgY = logoBoxY + (logoSize - drawH) / 2
    pdf.addImage(logoAsset.dataUrl, 'PNG', imgX, imgY, drawW, drawH, undefined, 'FAST')
  }

  // Nombre e información del negocio
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.setTextColor(255, 255, 255)
  bizNameLines.forEach((line, i) => {
    pdf.text(line, bizTextX, nameStartY + i * 6.2)
  })

  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8.5)
  pdf.setTextColor(...ON_NAVY_MUTED)
  bizInfoLines.forEach((line, i) => {
    pdf.text(line, bizTextX, infoStartY + i * 4.2)
  })

  // Título de documento y sub-badge (derecha)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(19)
  pdf.setTextColor(255, 255, 255)
  pdf.text(docTitle, rightEdge, 14.5, { align: 'right' })

  if (subBadge) {
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(7.5)
    const badgeW = Math.max(32, pdf.getTextWidth(subBadge) + 7)
    const badgeX = rightEdge - badgeW
    const badgeY = 17.5
    pdf.setFillColor(...(isCancelled ? DANGER_BG : MENTA))
    pdf.roundedRect(badgeX, badgeY, badgeW, 5.2, 2.5, 2.5, 'F')
    pdf.setTextColor(...(isCancelled ? DANGER_FG : INK))
    pdf.text(subBadge, badgeX + badgeW / 2, badgeY + 3.6, { align: 'center' })
  }

  // Tarjeta blanca de Folio y Fecha
  const docCardX = rightEdge - docCardW
  pdf.setFillColor(255, 255, 255)
  pdf.roundedRect(docCardX, docCardTop, docCardW, docCardH, 2.5, 2.5, 'F')

  pdf.setTextColor(...NAVY)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11.5)
  const folioLines = pdf.splitTextToSize(folioText, docCardW - 6)
  pdf.text(folioLines[0] || folioText, docCardX + docCardW / 2, docCardTop + 8.2, { align: 'center' })

  pdf.setDrawColor(...DIVIDER)
  pdf.setLineWidth(0.3)
  pdf.line(docCardX + 6, docCardTop + 11.2, docCardX + docCardW - 6, docCardTop + 11.2)

  pdf.setTextColor(...MUTED)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8.5)
  pdf.text(fechaText, docCardX + docCardW / 2, docCardTop + 16, { align: 'center' })

  // --- TARJETA DE CLIENTE ---
  let yPos = headerH + 8
  const clientLabel = isFactura ? 'FACTURAR A:' : 'COTIZADO A:'
  const customerName = safeStr(safeOrder.customer_name, 'Consumidor Final').trim() || 'Consumidor Final'
  const customerPhone = safeStr(safeOrder.customer_phone).trim()
  const customerEmail = safeStr(safeOrder.customer_email).trim()
  const paymentMethodText = formatPaymentMethod(safeOrder.payment_method, isFactura)
  const paymentLabel = isFactura ? 'Condición / Forma de pago' : 'Forma de pago cotizada'

  const hasRightCol = Boolean(paymentMethodText) || !isFactura
  const clientColW = hasRightCol ? 104 : contentWidth - 10

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  const customerNameLines = pdf.splitTextToSize(customerName, clientColW)

  const contactLines = []
  if (customerPhone) contactLines.push(`Tel: ${customerPhone}`)
  if (customerEmail) contactLines.push(`Email: ${customerEmail}`)

  const leftCardH = 12 + customerNameLines.length * 4.8 + contactLines.length * 4.4
  const rightCardH = paymentMethodText ? 22 : (!isFactura ? 16 : 0)
  const clientCardH = Math.max(24, leftCardH, rightCardH)

  pdf.setFillColor(...SOFT_TINT)
  pdf.setDrawColor(...BORDER)
  pdf.setLineWidth(0.35)
  pdf.roundedRect(marginX, yPos, contentWidth, clientCardH, 3, 3, 'FD')

  // Columna izquierda: datos del cliente
  let cy = yPos + 6.5
  pdf.setTextColor(...NAVY)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(8)
  pdf.text(clientLabel, marginX + 5, cy)

  cy += 5.2
  pdf.setTextColor(...INK)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  customerNameLines.forEach((line, i) => {
    pdf.text(line, marginX + 5, cy + i * 4.8)
  })
  cy += customerNameLines.length * 4.8

  if (contactLines.length > 0) {
    pdf.setTextColor(...MUTED)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8.8)
    contactLines.forEach((line, i) => {
      pdf.text(line, marginX + 5, cy + 0.5 + i * 4.3)
    })
  }

  // Columna derecha: forma de pago y/o vigencia
  if (hasRightCol) {
    const rightInfoX = rightEdge - 5
    let ry = yPos + 6.5

    if (paymentMethodText) {
      pdf.setTextColor(...MUTED)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(8)
      pdf.text(paymentLabel.toUpperCase(), rightInfoX, ry, { align: 'right' })

      ry += 5
      pdf.setTextColor(...NAVY)
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(9.5)
      const pmLines = pdf.splitTextToSize(paymentMethodText, 62)
      pmLines.forEach((line, i) => {
        pdf.text(line, rightInfoX, ry + i * 4.2, { align: 'right' })
      })
      ry += pmLines.length * 4.2 + 2.5
    }

    if (!isFactura && !isCancelled) {
      pdf.setTextColor(...MUTED)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(8)
      pdf.text('Vigencia: 7 días calendario', rightInfoX, ry, { align: 'right' })
    }
  }

  yPos += clientCardH + 8

  // --- TABLA DE PRODUCTOS ---
  const colNumX = marginX + 4
  const colDescX = marginX + 13
  const colDescMaxW = 86
  const colQtyX = marginX + 114
  const colUnitX = marginX + 144
  const colTotalX = rightEdge - 4

  const drawTableHeader = (headerY) => {
    pdf.setFillColor(...NAVY)
    pdf.roundedRect(marginX, headerY, contentWidth, 9.5, 2, 2, 'F')
    // Borde inferior menta sutil
    pdf.setFillColor(...MENTA)
    pdf.rect(marginX, headerY + 8.6, contentWidth, 0.9, 'F')

    pdf.setTextColor(255, 255, 255)
    pdf.setFontSize(8.2)
    pdf.setFont('helvetica', 'bold')
    pdf.text('#', colNumX, headerY + 6)
    pdf.text('DESCRIPCIÓN', colDescX, headerY + 6)
    pdf.text('CANT.', colQtyX, headerY + 6, { align: 'right' })
    pdf.text('P. UNIT.', colUnitX, headerY + 6, { align: 'right' })
    pdf.text('TOTAL', colTotalX, headerY + 6, { align: 'right' })
  }

  drawTableHeader(yPos)
  yPos += 10.5

  if (safeItems.length === 0) {
    pdf.setFillColor(...SOFT_TINT)
    pdf.rect(marginX, yPos, contentWidth, 12, 'F')
    pdf.setTextColor(...MUTED)
    pdf.setFont('helvetica', 'italic')
    pdf.setFontSize(9.5)
    pdf.text('Sin productos detallados en este documento.', marginX + contentWidth / 2, yPos + 7.5, { align: 'center' })
    yPos += 14
  } else {
    safeItems.forEach((item, idx) => {
      const productName = safeStr(item?.product_name, 'Producto').trim() || 'Producto'
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(9.2)
      const nameLines = pdf.splitTextToSize(productName, colDescMaxW)
      const rowH = Math.max(8.5, nameLines.length * 4.4 + 4)

      if (yPos + rowH > 258) {
        pdf.addPage()
        yPos = 20
        drawTableHeader(yPos)
        yPos += 10.5
      }

      if (idx % 2 === 1) {
        pdf.setFillColor(...SOFT_TINT)
        pdf.rect(marginX, yPos, contentWidth, rowH, 'F')
      }

      const qty = safeNum(item?.qty, 0)
      const unitPrice = safeNum(item?.unit_price, 0)
      const itemDisc = safeNum(item?.discount, 0)
      const rawLineTotal = item?.line_total
      const lineTotal = rawLineTotal !== undefined && rawLineTotal !== null && Number.isFinite(Number(rawLineTotal))
        ? Number(rawLineTotal)
        : Math.max(0, qty * unitPrice - itemDisc)

      const textY = yPos + 5.4
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(9.2)
      pdf.setTextColor(...MUTED)
      pdf.text(`${idx + 1}`, colNumX, textY)

      pdf.setTextColor(...INK)
      nameLines.forEach((line, li) => {
        pdf.text(line, colDescX, textY + li * 4.4)
      })

      pdf.text(fmtQty(qty), colQtyX, textY, { align: 'right' })
      pdf.text(fmtMoney(unitPrice), colUnitX, textY, { align: 'right' })
      pdf.setFont('helvetica', 'bold')
      pdf.text(fmtMoney(lineTotal), colTotalX, textY, { align: 'right' })

      pdf.setDrawColor(...DIVIDER)
      pdf.setLineWidth(0.25)
      pdf.line(marginX, yPos + rowH, rightEdge, yPos + rowH)

      yPos += rowH
    })
  }

  // --- CÁLCULO DE TOTALES CON RESPALDO ---
  const itemsSubtotal = safeItems.reduce((acc, item) => {
    const qty = safeNum(item?.qty, 0)
    const price = safeNum(item?.unit_price, 0)
    const itemDisc = safeNum(item?.discount, 0)
    return acc + Math.max(0, qty * price - itemDisc)
  }, 0)

  const orderSubtotal = safeNum(safeOrder.subtotal, 0)
  const subtotal = orderSubtotal > 0 ? orderSubtotal : (safeItems.length > 0 ? itemsSubtotal : 0)

  const discountPercent = safeNum(safeOrder.discount_percent, 0)
  let discountAmount = safeNum(safeOrder.discount_total ?? safeOrder.discount, 0)
  if (discountAmount <= 0 && discountPercent > 0 && subtotal > 0) {
    discountAmount = subtotal * (discountPercent / 100)
  }

  const taxAmount = safeNum(safeOrder.tax_total ?? safeOrder.tax, 0)
  const baseAfterDiscount = Math.max(0, subtotal - discountAmount)
  const orderTotal = safeNum(safeOrder.total, 0)

  let posFeeAmount = safeNum(safeOrder.pos_fee ?? safeOrder.pos_fee_total, 0)
  if (
    posFeeAmount <= 0 &&
    String(safeOrder.payment_method || '').toLowerCase() === 'tarjeta' &&
    orderTotal > baseAfterDiscount + taxAmount + 0.01 &&
    orderTotal - (baseAfterDiscount + taxAmount) <= Math.max(1, baseAfterDiscount * 0.15)
  ) {
    posFeeAmount = Math.round((orderTotal - (baseAfterDiscount + taxAmount)) * 100) / 100
  }

  const computedTotal = baseAfterDiscount + taxAmount + posFeeAmount
  const total = orderTotal > 0 ? orderTotal : (safeItems.length > 0 ? computedTotal : 0)

  // --- CAJA DE TOTALES ---
  const summaryRows = [
    { label: 'Subtotal:', value: `${safeBiz.currency} ${fmtMoney(subtotal)}`, color: INK }
  ]

  if (discountAmount > 0 || discountPercent > 0) {
    const labelPct = discountPercent > 0 ? ` (${discountPercent}%)` : ''
    summaryRows.push({
      label: `Descuento${labelPct}:`,
      value: `-${safeBiz.currency} ${fmtMoney(discountAmount)}`,
      color: WARN_FG
    })
  }

  if (taxAmount > 0) {
    summaryRows.push({
      label: 'IVA:',
      value: `${safeBiz.currency} ${fmtMoney(taxAmount)}`,
      color: INK
    })
  }

  if (posFeeAmount > 0) {
    summaryRows.push({
      label: 'Cargo tarjeta POS:',
      value: `${safeBiz.currency} ${fmtMoney(posFeeAmount)}`,
      color: INK
    })
  }

  const totalsBoxH = 6 + summaryRows.length * 6.5 + 13
  if (yPos + totalsBoxH > 266) {
    pdf.addPage()
    yPos = 22
  }

  yPos += 6
  const totalsBoxX = 112
  const totalsBoxW = rightEdge - totalsBoxX // 82mm
  const totalsCardY = yPos

  pdf.setFillColor(...SOFT_TINT)
  pdf.setDrawColor(...BORDER)
  pdf.setLineWidth(0.35)
  pdf.roundedRect(totalsBoxX, totalsCardY, totalsBoxW, totalsBoxH, 2.5, 2.5, 'FD')

  let ty = totalsCardY + 6.5
  summaryRows.forEach((row) => {
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9.5)
    pdf.setTextColor(...MUTED)
    pdf.text(row.label, totalsBoxX + 42, ty, { align: 'right' })

    pdf.setFont('helvetica', 'bold')
    pdf.setTextColor(...row.color)
    pdf.text(row.value, rightEdge - 4, ty, { align: 'right' })
    ty += 6.5
  })

  // Barra final TOTAL en Noche y Menta
  const totalBarY = totalsCardY + totalsBoxH - 11.5
  pdf.setFillColor(...NAVY)
  pdf.roundedRect(totalsBoxX + 1.5, totalBarY, totalsBoxW - 3, 10, 2, 2, 'F')

  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.text('TOTAL', totalsBoxX + 6, totalBarY + 6.6)

  pdf.setTextColor(...MENTA)
  pdf.setFontSize(11.5)
  pdf.text(`${safeBiz.currency} ${fmtMoney(total)}`, rightEdge - 4.5, totalBarY + 6.6, { align: 'right' })

  yPos = totalsCardY + totalsBoxH

  // --- OBSERVACIONES / NOTAS ---
  const notesText = safeStr(safeOrder.notes).trim()
  if (notesText) {
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9)
    const noteLines = pdf.splitTextToSize(notesText, contentWidth - 10)
    const notesBoxH = 12 + noteLines.length * 4.3

    yPos += 8
    if (yPos + notesBoxH > 270) {
      pdf.addPage()
      yPos = 22
    }

    pdf.setFillColor(...SOFT_TINT)
    pdf.setDrawColor(...BORDER)
    pdf.setLineWidth(0.35)
    pdf.roundedRect(marginX, yPos, contentWidth, notesBoxH, 2.5, 2.5, 'FD')

    pdf.setTextColor(...NAVY)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8)
    pdf.text('OBSERVACIONES', marginX + 5, yPos + 6)

    pdf.setTextColor(...MUTED)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9)
    noteLines.forEach((line, i) => {
      pdf.text(line, marginX + 5, yPos + 11.2 + i * 4.3)
    })

    yPos += notesBoxH
  }

  // --- PIE DE PÁGINA FORMAL Y AMIGABLE ---
  const footerLine = isFactura
    ? '¡Gracias por su preferencia!'
    : 'Cotización válida por 7 días · Precios sujetos a disponibilidad · ¡Gracias por su preferencia!'

  const pageCount = pdf.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i)
    pdf.setDrawColor(...BORDER)
    pdf.setLineWidth(0.3)
    pdf.line(marginX, 277, rightEdge, 277)

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8)
    pdf.setTextColor(...MUTED)
    pdf.text(footerLine, pageWidth / 2, 282.5, { align: 'center' })

    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(7.5)
    pdf.text(`Página ${i} de ${pageCount}`, pageWidth / 2, 287.5, { align: 'center' })
  }

  return pdf
}
