import { IVA_PORCENTAJE } from '../constants'

export function calculateOrderTotals(items, discountPercent = 0, posFeePercent = 0) {
  const subtotal = (items || []).reduce((acc, item) => {
    const qty = Number(item.qty) || 0
    const price = Number(item.unit_price) || 0
    const itemDiscount = Number(item.discount) || 0
    return acc + (qty * price - itemDiscount)
  }, 0)

  const pct = typeof discountPercent === 'number' ? Math.max(0, discountPercent) : 0
  const discount_total = subtotal * (pct / 100)
  const baseAfterDiscount = Math.max(0, subtotal - discount_total)

  const feePct = Math.max(0, Number(posFeePercent) || 0)
  const pos_fee_total = baseAfterDiscount * (feePct / 100)

  const tax_total = 0
  const total = baseAfterDiscount + pos_fee_total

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
  const base = (item.qty || 0) * (item.unit_price || 0) - (item.discount || 0)
  const tax = base * ((item.tax_rate || 0) / 100)
  return base + tax
}

export function applyTax(price, taxRate = IVA_PORCENTAJE) {
  return price * (1 + taxRate / 100)
}

export function formatCurrency(amount, currency = 'C$', locale = 'es-NI') {
  return `${currency}${Number(amount || 0).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Calcula los precios y totales orientados al cliente para cotizaciones/facturas
 * (PDF e Imagen PNG) igual que ReceiptTicket.vue: cuando el método de pago es
 * tarjeta, el recargo del 5.3% se integra al precio de los ítems sin mostrar
 * una línea separada de "Cargo POS".
 */
export function buildCustomerOrderPricing(order = {}, items = []) {
  const safeOrder = order || {}
  const safeItems = Array.isArray(items) ? items : []
  const isCard = String(safeOrder.payment_method || '').toLowerCase() === 'tarjeta'
  const cardFactor = isCard ? 1.053 : 1
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

  const pricedItems = safeItems.map((item) => {
    const qty = Number(item?.qty) || 0
    const rawPrice = Number(item?.unit_price ?? item?.price ?? 0) || 0
    const rawDisc = Number(item?.discount || 0) || 0
    const scaledDisc = rawDisc * cardFactor
    const displayLineTotal = round2(Math.max(0, qty * rawPrice * cardFactor - scaledDisc))
    const displayUnitPrice = qty > 0 ? displayLineTotal / qty : rawPrice * cardFactor
    return {
      ...item,
      displayUnitPrice,
      displayLineTotal
    }
  })

  const itemsSubtotal = pricedItems.reduce((sum, it) => sum + it.displayLineTotal, 0)
  const rawOrderSubtotal = Number(safeOrder.subtotal || 0)
  const subtotal = safeItems.length > 0
    ? round2(itemsSubtotal)
    : round2(rawOrderSubtotal * cardFactor)

  const discountPercent = Math.max(0, Number(safeOrder.discount_percent || 0))
  const rawDiscount = Math.max(0, Number(safeOrder.discount_total ?? safeOrder.discount ?? 0))
  const discount = rawDiscount > 0
    ? round2(rawDiscount * cardFactor)
    : (discountPercent > 0 && subtotal > 0 ? round2(subtotal * (discountPercent / 100)) : 0)

  const itemsTax = safeItems.reduce((sum, it) => {
    const qty = Number(it?.qty || 0)
    const rawPrice = Number(it?.unit_price ?? it?.price ?? 0) || 0
    const rawDisc = Number(it?.discount || 0) || 0
    const rate = Number(it?.tax_rate || 0)
    if (rate <= 0) return sum
    const lineBase = Math.max(0, qty * rawPrice * cardFactor - rawDisc * cardFactor)
    return sum + (lineBase * rate) / 100
  }, 0)
  const rawTax = Math.max(0, Number(safeOrder.tax_total ?? safeOrder.tax ?? 0))
  const tax = rawTax > 0
    ? round2(rawTax * cardFactor)
    : (safeItems.length > 0 ? round2(itemsTax) : 0)

  const computedTotal = round2(Math.max(0, subtotal - discount + tax))
  const rawOrderTotal = Math.max(0, Number(safeOrder.total || 0))
  const total = rawOrderTotal > 0 ? round2(rawOrderTotal) : (safeItems.length > 0 ? computedTotal : 0)

  return {
    cardFactor,
    items: pricedItems,
    subtotal,
    discountPercent,
    discount,
    tax,
    total
  }
}

