import { IVA_PORCENTAJE } from '../constants.js'

export function round2(value) {
  const n = Number(value) || 0
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function calculateOrderTotals(items, discountPercent = 0, posFeePercent = 0) {
  const subtotal = round2(
    (items || []).reduce((acc, item) => {
      const qty = Number(item.qty) || 0
      const price = Number(item.unit_price) || 0
      const itemDiscount = Number(item.discount) || 0
      const lineBase = round2(Math.max(0, qty * price - itemDiscount))
      return acc + lineBase
    }, 0)
  )

  const pct = typeof discountPercent === 'number' ? Math.max(0, discountPercent) : 0
  const discount_total = round2(subtotal * (pct / 100))
  const baseAfterDiscount = round2(Math.max(0, subtotal - discount_total))

  const tax_total = round2(
    (items || []).reduce((acc, item) => {
      const qty = Number(item.qty) || 0
      const price = Number(item.unit_price) || 0
      const itemDiscount = Number(item.discount) || 0
      const lineBase = Math.max(0, qty * price - itemDiscount)
      const rate = Number(item.tax_rate) || 0
      return acc + (rate > 0 ? lineBase * (rate / 100) : 0)
    }, 0)
  )

  const taxableBase = round2(baseAfterDiscount + tax_total)
  const feePct = Math.max(0, Number(posFeePercent) || 0)
  const pos_fee_total = round2(taxableBase * (feePct / 100))
  const total = round2(taxableBase + pos_fee_total)

  return {
    subtotal,
    discount_percent: pct,
    discount_total,
    tax_total,
    pos_fee_percent: feePct,
    pos_fee_total,
    total,
  }
}

export function calculatePurchaseTotal(items) {
  return items.reduce((acc, item) => acc + (Number(item.line_total) || 0), 0)
}

export function calculatePurchaseTotals(items) {
  return items.reduce((acc, item) => {
    const qty = Number(item.qty) || 0
    const cost = Number(item.unit_cost) || 0
    const base = qty * cost
    const tax = base * ((item.tax_rate || 0) / 100)
    
    acc.subtotal += base
    acc.tax_total += tax
    acc.total = acc.subtotal + acc.tax_total
    
    return acc
  }, { subtotal: 0, tax_total: 0, total: 0 })
}

export function calculateLineTotal(item) {
  const base = Math.max(0, (Number(item.qty) || 0) * (Number(item.unit_price) || 0) - (Number(item.discount) || 0))
  const tax = base * ((Number(item.tax_rate) || 0) / 100)
  return round2(base + tax)
}

export function applyTax(price, taxRate = IVA_PORCENTAJE) {
  return price * (1 + taxRate / 100)
}

export function formatCurrency(amount, currency = 'C$', locale = 'es-NI') {
  const num = round2(Number(amount || 0))
  const sign = num < 0 ? '-' : ''
  const formatted = Math.abs(num).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${sign}${currency}${formatted}`
}

/**
 * Calcula los precios y totales de una orden de forma homogénea para Ofertas,
 * Facturas, PDF, Ticket e Imagen PNG:
 * Subtotal − Descuento + IVA (si > 0) + Comisión tarjeta POS (si aplica) = Total.
 */
export function buildCustomerOrderPricing(order = {}, items = []) {
  const safeOrder = order || {}
  const safeItems = Array.isArray(items) ? items : []
  const isCard = String(safeOrder.payment_method || '').toLowerCase() === 'tarjeta'

  const pricedItems = safeItems.map((item) => {
    const qty = Number(item?.qty) || 0
    const rawPrice = Number(item?.unit_price ?? item?.price ?? 0) || 0
    const rawDisc = Number(item?.discount || 0) || 0
    const displayLineTotal = round2(Math.max(0, qty * rawPrice - rawDisc))
    const displayUnitPrice = qty > 0 ? displayLineTotal / qty : rawPrice
    return {
      ...item,
      displayUnitPrice,
      displayLineTotal
    }
  })

  const itemsSubtotal = round2(pricedItems.reduce((sum, it) => sum + it.displayLineTotal, 0))
  const rawOrderSubtotal = round2(safeOrder.subtotal || 0)
  const subtotal = rawOrderSubtotal > 0 ? rawOrderSubtotal : itemsSubtotal

  const discountPercent = Math.max(0, Number(safeOrder.discount_percent || 0))
  const rawDiscount = Math.max(0, round2(safeOrder.discount_total ?? safeOrder.discount ?? 0))
  const discount = rawDiscount > 0
    ? rawDiscount
    : (discountPercent > 0 && subtotal > 0 ? round2(subtotal * (discountPercent / 100)) : 0)

  const itemsTax = round2(
    safeItems.reduce((sum, it) => {
      const qty = Number(it?.qty || 0)
      const rawPrice = Number(it?.unit_price ?? it?.price ?? 0) || 0
      const rawDisc = Number(it?.discount || 0) || 0
      const rate = Number(it?.tax_rate || 0)
      if (rate <= 0) return sum
      const lineBase = Math.max(0, qty * rawPrice - rawDisc)
      return sum + (lineBase * rate) / 100
    }, 0)
  )
  const rawTax = Math.max(0, round2(safeOrder.tax_total ?? safeOrder.tax ?? 0))
  const tax = rawTax > 0 ? rawTax : (safeItems.length > 0 ? itemsTax : 0)

  const baseWithTax = round2(Math.max(0, subtotal - discount) + tax)
  const rawOrderTotal = Math.max(0, round2(safeOrder.total || 0))
  const explicitPosFee = Math.max(0, round2(safeOrder.pos_fee_total ?? safeOrder.pos_fee ?? 0))

  let posFee = explicitPosFee
  if (posFee <= 0 && isCard) {
    if (rawOrderTotal > baseWithTax + 0.005) {
      posFee = round2(rawOrderTotal - baseWithTax)
    } else if (rawOrderTotal <= 0 && baseWithTax > 0) {
      posFee = round2(baseWithTax * 0.053)
    }
  }

  const computedTotal = round2(Math.max(0, baseWithTax + posFee))
  const total = rawOrderTotal > 0 ? rawOrderTotal : (safeItems.length > 0 ? computedTotal : 0)

  return {
    cardFactor: 1,
    items: pricedItems,
    subtotal,
    discountPercent,
    discount,
    tax,
    posFee,
    total
  }
}

/**
 * Combina ventasPorDia y comprasPorDia en una sola serie diaria ordenada
 * cronológicamente (ascendente), redondeando totales y calculando ticket promedio.
 */
export function buildDailyReportRows(ventasPorDia = [], comprasPorDia = []) {
  const byDate = new Map()
  const ensureRow = (fecha) => {
    const key = String(fecha || '').trim()
    if (!key) return null
    if (!byDate.has(key)) {
      byDate.set(key, {
        fecha: key,
        ventasCount: 0,
        facturado: 0,
        comprasCount: 0,
        comprasTotal: 0,
        ticketPromedio: 0
      })
    }
    return byDate.get(key)
  }

  for (const v of ventasPorDia || []) {
    const row = ensureRow(v?.fecha)
    if (!row) continue
    row.ventasCount += Number(v?.cantidad || 0)
    row.facturado = round2(row.facturado + Number(v?.total || 0))
  }

  for (const c of comprasPorDia || []) {
    const row = ensureRow(c?.fecha)
    if (!row) continue
    row.comprasCount += Number(c?.cantidad || 0)
    row.comprasTotal = round2(row.comprasTotal + Number(c?.total || 0))
  }

  return Array.from(byDate.values())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((row) => ({
      ...row,
      ticketPromedio: row.ventasCount > 0 ? round2(row.facturado / row.ventasCount) : 0
    }))
}

/**
 * Calcula el costo total de lo vendido y el top de productos con su costo y ganancia
 * a partir del precio de compra (costo_unitario) y venta por cada ítem vendido.
 */
export function summarizeSoldItemsProfit(items = [], limit = 10) {
  let costoVendido = 0
  const productos = {}

  for (const item of items || []) {
    const qty = Number(item?.qty || 0)
    const unitCost = Number(item?.costo_unitario || 0)
    const itemCost = qty * unitCost
    costoVendido += itemCost

    const isServicio = String(item?.tipo_venta || '').trim().toUpperCase() === 'SERVICIO'
    if (isServicio) continue

    const key = item?.product_id || String(item?.product_name || '').trim().toLowerCase()
    if (!productos[key]) {
      productos[key] = {
        product_id: item?.product_id,
        product_name: item?.product_name,
        cantidad: 0,
        ingresos: 0,
        costo: 0
      }
    }
    productos[key].cantidad += qty
    productos[key].ingresos += Number(item?.line_total || 0)
    productos[key].costo += itemCost
  }

  const productosMasVendidos = Object.values(productos)
    .map((p) => {
      const cantidad = round2(p.cantidad)
      const ingresos = round2(p.ingresos)
      const costo = round2(p.costo)
      return {
        product_id: p.product_id,
        product_name: p.product_name,
        cantidad,
        ingresos,
        costo,
        ganancia: round2(ingresos - costo)
      }
    })
    .sort((a, b) => (b.ingresos - a.ingresos) || (b.cantidad - a.cantidad))
    .slice(0, limit)

  return {
    costoVendido: round2(costoVendido),
    productosMasVendidos
  }
}

