/**
 * Generates the Invoice/Offer PDF using jsPDF.
 * Returns the jsPDF object (does not save it).
 */
export async function getInvoicePDF({ order = {}, items = [], business = {} } = {}) {
  // Dynamic import for Lazy Loading (Carga Perezosa)
  const { jsPDF } = await import('jspdf')

  const safeStr = (val, fallback = '') => (val === null || val === undefined ? fallback : String(val))
  const safeOrder = order || {}
  const safeItems = Array.isArray(items) ? items : []
  const safeBiz = {
    name: safeStr(business?.name, 'GL Solutions') || 'GL Solutions',
    address: safeStr(business?.address),
    phone: safeStr(business?.phone),
    ruc: safeStr(business?.ruc),
    email: safeStr(business?.email),
    website: safeStr(business?.website),
    currency: safeStr(business?.currency, 'C$') || 'C$'
  }

  // Colores del tema
  const PRIMARY_COLOR = [5, 150, 105] // #059669 (emerald-600)
  const LIGHT_BG = [236, 253, 245]    // #ecfdf5 (emerald-50)
  const TEXT_GRAY = [75, 85, 99]      // #4b5563 (gray-600)
  const TEXT_DARK = [17, 24, 39]      // #111827 (gray-900)

  const isFactura = String(safeOrder.status || '').toLowerCase() === 'paid'
  const titulo = isFactura ? 'FACTURA' : 'OFERTA'
  const fmt = (n) => (Number(n || 0)).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  // Crear nuevo PDF (A4 size: 210mm x 297mm)
  const pdf = new jsPDF('p', 'mm', 'a4')
  const pageWidth = pdf.internal.pageSize.width

  // Medir líneas del encabezado antes de dibujar el fondo
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(20)
  const bizNameLines = pdf.splitTextToSize(safeBiz.name, 112)

  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  const bizInfoLines = []
  if (safeBiz.address) bizInfoLines.push(...pdf.splitTextToSize(safeBiz.address, 112))
  if (safeBiz.ruc) bizInfoLines.push(`RUC: ${safeBiz.ruc}`)
  if (safeBiz.phone) bizInfoLines.push(`Tel: ${safeBiz.phone}`)
  if (safeBiz.email) bizInfoLines.push(safeBiz.email)
  if (safeBiz.website) bizInfoLines.push(safeBiz.website)

  const nameBottomY = 16 + (bizNameLines.length - 1) * 7.5
  const infoStartY = nameBottomY + 7
  const infoBottomY = infoStartY + Math.max(0, bizInfoLines.length - 1) * 4.8
  const headerH = Math.max(54, infoBottomY + 9)

  // --- HEADER ---
  pdf.setFillColor(...PRIMARY_COLOR)
  pdf.rect(0, 0, pageWidth, headerH, 'F')

  // Nombre del Negocio (Blanco)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(20)
  pdf.setTextColor(255, 255, 255)
  bizNameLines.forEach((line, i) => {
    pdf.text(line, 20, 16 + i * 7.5)
  })

  // Info del Negocio
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(236, 253, 245)
  bizInfoLines.forEach((line, i) => {
    pdf.text(line, 20, infoStartY + i * 4.8)
  })

  // Título del Doc (Derecha, Blanco)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(22)
  pdf.setTextColor(255, 255, 255)
  pdf.text(titulo, pageWidth - 20, 17, { align: 'right' })

  // Número y Fecha (Box blanco flotante)
  const boxTop = 24
  pdf.setFillColor(255, 255, 255)
  pdf.roundedRect(pageWidth - 72, boxTop, 52, 21, 3, 3, 'F')

  pdf.setTextColor(...PRIMARY_COLOR)
  pdf.setFontSize(13)
  pdf.setFont('helvetica', 'bold')
  pdf.text(`# ${safeStr(safeOrder.invoice_number || safeOrder.number, '---') || '---'}`, pageWidth - 46, boxTop + 8.5, { align: 'center' })

  pdf.setTextColor(...TEXT_GRAY)
  pdf.setFontSize(9)
  pdf.setFont('helvetica', 'normal')
  const parsedDate = safeOrder.created_at ? new Date(safeOrder.created_at) : new Date()
  const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate
  const fecha = safeDate.toLocaleDateString('es-NI', {
    year: 'numeric', month: 'long', day: 'numeric'
  })
  pdf.text(fecha, pageWidth - 46, boxTop + 15.5, { align: 'center' })

  // --- INFO CLIENTE ---
  let yPos = headerH + 14
  pdf.setTextColor(...PRIMARY_COLOR)
  pdf.setFontSize(10.5)
  pdf.setFont('helvetica', 'bold')
  pdf.text('FACTURAR A:', 20, yPos)

  yPos += 6.5
  pdf.setTextColor(...TEXT_DARK)
  pdf.setFontSize(12)
  const customerLines = pdf.splitTextToSize(safeStr(safeOrder.customer_name, 'Consumidor Final') || 'Consumidor Final', 170)
  customerLines.forEach((line, i) => {
    pdf.text(line, 20, yPos + i * 5.5)
  })
  yPos += (customerLines.length - 1) * 5.5

  if (safeOrder.customer_phone) {
    yPos += 6
    pdf.setTextColor(...TEXT_GRAY)
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    pdf.text(`Tel: ${safeStr(safeOrder.customer_phone)}`, 20, yPos)
  }

  if (safeOrder.payment_method) {
    yPos += 6
    pdf.setTextColor(...TEXT_GRAY)
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'bold')
    let pm = String(safeOrder.payment_method).toUpperCase()
    if (String(safeOrder.payment_method).toLowerCase() === 'transferencia') {
      pm = 'TRANSFERENCIA (REF. BANCARIA)'
    } else if (String(safeOrder.payment_method).toLowerCase() === 'credito') {
      pm = 'CRÉDITO (PENDIENTE DE PAGO)'
    }
    pdf.text(`Condición / Método de Pago: ${pm}`, 20, yPos)
  }

  // --- TABLA PRODUCTOS ---
  const drawTableHeader = (headerY) => {
    pdf.setFillColor(...PRIMARY_COLOR)
    pdf.rect(20, headerY, 170, 10, 'F')
    pdf.setTextColor(255, 255, 255)
    pdf.setFontSize(9)
    pdf.setFont('helvetica', 'bold')
    pdf.text('#', 24, headerY + 6.4)
    pdf.text('DESCRIPCIÓN', 34, headerY + 6.4)
    pdf.text('CANT', 124, headerY + 6.4, { align: 'center' })
    pdf.text('PRECIO', 156, headerY + 6.4, { align: 'right' })
    pdf.text('TOTAL', 186, headerY + 6.4, { align: 'right' })
  }

  yPos = Math.max(headerH + 40, yPos + 10)
  drawTableHeader(yPos)
  yPos += 11

  // Rows
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9.5)
  pdf.setTextColor(...TEXT_DARK)

  safeItems.forEach((item, idx) => {
    const productName = safeStr(item?.product_name)
    const nameLines = pdf.splitTextToSize(productName || 'Producto', 78)
    const rowH = Math.max(8, nameLines.length * 4.6 + 3.6)

    // Página nueva si la fila no cabe con margen para pie
    if (yPos + rowH > 260) {
      pdf.addPage()
      yPos = 24
      drawTableHeader(yPos)
      yPos += 11
      pdf.setTextColor(...TEXT_DARK)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(9.5)
    }

    // Zebra striping alineada al alto real de la fila
    if (idx % 2 === 1) {
      pdf.setFillColor(...LIGHT_BG)
      pdf.rect(20, yPos, 170, rowH, 'F')
    }

    const textY = yPos + 5.4
    pdf.text(`${idx + 1}`, 24, textY)
    nameLines.forEach((line, li) => {
      pdf.text(line, 34, textY + li * 4.6)
    })

    pdf.text(`${item?.qty ?? 0}`, 124, textY, { align: 'center' })
    pdf.text(fmt(item?.unit_price), 156, textY, { align: 'right' })
    pdf.text(fmt(item?.line_total ?? (Number(item?.qty || 0) * Number(item?.unit_price || 0))), 186, textY, { align: 'right' })

    yPos += rowH
  })

  // --- TOTALES ---
  if (yPos > 235) {
    pdf.addPage()
    yPos = 24
  }

  yPos += 4
  const startTotalsX = 112
  const endTotalsX = 190

  // Línea separadora total
  pdf.setDrawColor(...PRIMARY_COLOR)
  pdf.setLineWidth(0.5)
  pdf.line(startTotalsX, yPos, endTotalsX, yPos)
  yPos += 7.5

  pdf.setFontSize(10)

  // Subtotal
  pdf.setFont('helvetica', 'normal')
  pdf.setTextColor(...TEXT_GRAY)
  pdf.text('Subtotal:', 146, yPos, { align: 'right' })
  pdf.setTextColor(...TEXT_DARK)
  pdf.setFont('helvetica', 'bold')
  pdf.text(`${safeBiz.currency} ${fmt(safeOrder.subtotal)}`, 186, yPos, { align: 'right' })
  yPos += 7

  // Descuento (solo si aplica)
  const discountAmount = Number(safeOrder.discount_total || safeOrder.discount || 0)
  const discountPercent = Number(safeOrder.discount_percent || 0)

  if (discountAmount > 0 || discountPercent > 0) {
    const labelPct = discountPercent > 0 ? ` (${discountPercent}%)` : ''
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(217, 119, 6)
    pdf.text(`Descuento${labelPct}:`, 146, yPos, { align: 'right' })
    pdf.setFont('helvetica', 'bold')
    pdf.text(`-${safeBiz.currency} ${fmt(discountAmount)}`, 186, yPos, { align: 'right' })
    yPos += 7
  }

  // IVA (si aplica)
  const taxAmount = Number(safeOrder.tax_total || 0)
  if (taxAmount > 0) {
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(...TEXT_GRAY)
    pdf.text('IVA:', 146, yPos, { align: 'right' })
    pdf.setTextColor(...TEXT_DARK)
    pdf.setFont('helvetica', 'bold')
    pdf.text(`${safeBiz.currency} ${fmt(taxAmount)}`, 186, yPos, { align: 'right' })
    yPos += 7
  }

  // Total Final (Resaltado, sin solapar con Subtotal)
  yPos += 1.5
  const totalBoxY = yPos
  pdf.setFillColor(...PRIMARY_COLOR)
  pdf.roundedRect(startTotalsX, totalBoxY, endTotalsX - startTotalsX, 11, 2.5, 2.5, 'F')

  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(12)
  pdf.text('TOTAL:', 146, totalBoxY + 7.2, { align: 'right' })
  pdf.text(`${safeBiz.currency} ${fmt(safeOrder.total)}`, 186, totalBoxY + 7.2, { align: 'right' })
  yPos = totalBoxY + 11

  // --- NOTAS ---
  if (safeOrder.notes) {
    yPos += 14
    if (yPos > 258) {
      pdf.addPage()
      yPos = 24
    }

    pdf.setTextColor(...PRIMARY_COLOR)
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'bold')
    pdf.text('OBSERVACIONES:', 20, yPos)
    yPos += 5.5

    pdf.setTextColor(...TEXT_GRAY)
    pdf.setFont('helvetica', 'italic')
    pdf.setFontSize(9)
    const lines = pdf.splitTextToSize(safeStr(safeOrder.notes), 170)
    if (Array.isArray(lines) && lines.length > 0) {
      pdf.text(lines, 20, yPos)
    }
  }

  // --- FOOTER ---
  const pageCount = pdf.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i)
    pdf.setFontSize(8)
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(156, 163, 175)

    pdf.text('Gracias por su preferencia', pageWidth / 2, 285, { align: 'center' })
    pdf.text(`Página ${i} de ${pageCount}`, pageWidth / 2, 290, { align: 'center' })
  }

  return pdf
}
