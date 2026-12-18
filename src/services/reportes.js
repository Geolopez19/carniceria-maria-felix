import { supabase } from '../lib/supabaseClient'
import { useCompanyStore } from '../stores/companyStore'
import { getLocalDateString } from '../utils/dateUtils'
import { round2, summarizeSoldItemsProfit } from '../utils/calculations'

const getClient = () => {
  const store = useCompanyStore()
  return store.getClient()
}

const buildPaidDateFilter = (fechaInicio, fechaFin) =>
  `and(paid_at.gte.${fechaInicio},paid_at.lte.${fechaFin}),and(paid_at.is.null,created_at.gte.${fechaInicio},created_at.lte.${fechaFin})`

const aggregateVentasPorDia = (ventas) => {
  const porDia = {}
  ventas.forEach(venta => {
    const fechaVenta = venta.paid_at || venta.created_at
    if (!fechaVenta) return
    const fecha = getLocalDateString(fechaVenta)
    if (!porDia[fecha]) {
      porDia[fecha] = { fecha, cantidad: 0, total: 0 }
    }
    porDia[fecha].cantidad += 1
    porDia[fecha].total += Number(venta.total || 0)
  })
  return Object.values(porDia).sort((a, b) => a.fecha.localeCompare(b.fecha))
}

const aggregateComprasPorDia = (compras) => {
  const porDia = {}
  compras.forEach(compra => {
    const fechaCompra = compra.completed_at || compra.created_at
    if (!fechaCompra) return
    const fecha = getLocalDateString(fechaCompra)
    if (!porDia[fecha]) {
      porDia[fecha] = { fecha, cantidad: 0, total: 0 }
    }
    porDia[fecha].cantidad += 1
    porDia[fecha].total += Number(compra.total || 0)
  })
  return Object.values(porDia).sort((a, b) => a.fecha.localeCompare(b.fecha))
}

const isDeliveredApartadoSale = (venta) => {
  if (!venta) return false
  if (venta.apartado_id) return true
  const notes = String(venta.notes || '')
  if (notes.startsWith('Venta generada por entrega de apartado ')) return true
  return /\(Apartado [^)]+\)\s*$/i.test(String(venta.customer_name || ''))
}

async function fetchAllPaged(buildQuery, pageSize = 1000) {
  const all = []
  let from = 0
  while (true) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) return { data: null, error }
    const rows = data || []
    all.push(...rows)
    if (rows.length < pageSize) break
    from += pageSize
  }
  return { data: all, error: null }
}

async function fetchPaidSalesOrders(client, fechaInicio, fechaFin, isMotoTech, baseCols, signal = null) {
  const selectWithApt = isMotoTech ? `${baseCols}, notes, apartado_id` : baseCols
  const runPaged = (cols) =>
    fetchAllPaged(() => {
      let q = client
        .from('sales_orders')
        .select(cols)
        .eq('status', 'paid')
        .or(buildPaidDateFilter(fechaInicio, fechaFin))
        .order('created_at', { ascending: false })
      if (signal && typeof q.abortSignal === 'function') {
        q = q.abortSignal(signal)
      }
      return q
    })

  let { data, error } = await runPaged(selectWithApt)

  if (error && isMotoTech && (error.code === 'PGRST204' || error.code === '42703')) {
    const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`
    if (/apartado_id/i.test(msg)) {
      ;({ data, error } = await runPaged(`${baseCols}, notes`))
    }
  }

  return { data, error }
}

export async function getVentasPorFecha(fechaInicio, fechaFin) {
  const store = useCompanyStore()
  const client = getClient()

  const salesCols = store.isMotoTech
    ? 'id, customer_name, status, total, subtotal, discount_total, tax_total, paid_at, created_at, payment_method'
    : 'id, customer_name, status, total, subtotal, discount, tax, paid_at, created_at, payment_method'

  const ventasPromise = fetchPaidSalesOrders(
    client,
    fechaInicio,
    fechaFin,
    store.isMotoTech,
    salesCols
  )

  const abonosPromise = store.isMotoTech
    ? client
        .from('apartados_abonos')
        .select('id, monto, numero_abono, payment_method, created_at, apartado:apartados(customer_name, codigo_apartado, status)')
        .gte('created_at', fechaInicio)
        .lte('created_at', fechaFin)
        .order('created_at', { ascending: false })
    : Promise.resolve({ data: null, error: null })

  const [{ data, error }, { data: abonos, error: abonoErr }] = await Promise.all([ventasPromise, abonosPromise])
  if (error) throw error

  // En MotoTech, excluir ventas generadas al entregar apartados para no duplicar ingresos ya sumados en apartados_abonos
  const baseVentas = (store.isMotoTech
    ? (data || []).filter(v => !isDeliveredApartadoSale(v))
    : (data || [])
  ).map(v => ({
    ...v,
    discount: Number(v.discount ?? v.discount_total ?? 0),
    tax: Number(v.tax ?? v.tax_total ?? 0)
  }))
  const ventas = [...baseVentas]

  // En MotoTech, incluir únicamente primas y abonos de apartados no cancelados/devueltos
  if (store.isMotoTech && !abonoErr && abonos?.length > 0) {
    abonos
      .filter(ab => ab.apartado?.status !== 'cancelado')
      .forEach(ab => {
        ventas.push({
          id: `abono-${ab.id}`,
          customer_name: `${ab.apartado?.customer_name || 'Cliente'} (Abono #${ab.numero_abono} - ${ab.apartado?.codigo_apartado || 'AP'})`,
          status: 'paid',
          total: Number(ab.monto || 0),
          subtotal: Number(ab.monto || 0),
          discount: 0,
          tax: 0,
          paid_at: ab.created_at,
          created_at: ab.created_at,
          payment_method: ab.payment_method || 'efectivo',
          is_abono: true
        })
      })
  }

  return ventas
}

export async function getComprasPorFecha(fechaInicio, fechaFin) {
  const { data, error } = await getClient()
    .from('purchase_orders')
    .select('id, supplier_name, status, total, completed_at, created_at')
    .eq('status', 'completed')
    .gte('completed_at', fechaInicio)
    .lte('completed_at', fechaFin)
    .order('completed_at', { ascending: false })
  
  if (error) throw error
  return data || []
}

export async function getItemsVentasPorFecha(fechaInicio, fechaFin, signal = null) {
  const client = getClient()

  const { data: orders, error: ordersError } = await fetchPaidSalesOrders(
    client,
    fechaInicio,
    fechaFin,
    false,
    'id',
    signal
  )
  if (ordersError) throw ordersError

  const orderIds = (orders || []).map(o => o.id)
  if (orderIds.length === 0) return []

  const CHUNK_SIZE = 150
  const allItems = []
  let hasCostoColumn = true

  for (let i = 0; i < orderIds.length; i += CHUNK_SIZE) {
    const idChunk = orderIds.slice(i, i + CHUNK_SIZE)
    const cols = hasCostoColumn
      ? 'product_id, product_name, qty, unit_price, line_total, costo_unitario'
      : 'product_id, product_name, qty, unit_price, line_total'

    let { data: items, error } = await fetchAllPaged(() => {
      let q = client.from('sales_order_items').select(cols).in('order_id', idChunk)
      if (signal && typeof q.abortSignal === 'function') q = q.abortSignal(signal)
      return q
    })

    if (error && hasCostoColumn && (error.code === 'PGRST204' || error.code === '42703')) {
      hasCostoColumn = false
      ;({ data: items, error } = await fetchAllPaged(() => {
        let q = client
          .from('sales_order_items')
          .select('product_id, product_name, qty, unit_price, line_total')
          .in('order_id', idChunk)
        if (signal && typeof q.abortSignal === 'function') q = q.abortSignal(signal)
        return q
      }))
    }
    if (error) throw error
    allItems.push(...(items || []))
  }

  const productIds = [...new Set(allItems.map(i => i.product_id).filter(Boolean))]
  const prodMap = new Map()

  for (let i = 0; i < productIds.length; i += CHUNK_SIZE) {
    const pChunk = productIds.slice(i, i + CHUNK_SIZE)
    let q = client.from('productos').select('id, costo, tipo_venta').in('id', pChunk)
    if (signal && typeof q.abortSignal === 'function') q = q.abortSignal(signal)
    const { data: prods } = await q
    for (const p of prods || []) {
      prodMap.set(p.id, p)
    }
  }

  return allItems.map(it => {
    const prod = prodMap.get(it.product_id)
    return {
      ...it,
      tipo_venta: prod?.tipo_venta || 'UNIDAD',
      costo_unitario: it.costo_unitario !== null && it.costo_unitario !== undefined
        ? Number(it.costo_unitario)
        : Number(prod?.costo || 0)
    }
  })
}

export async function getItemsComprasPorFecha(fechaInicio, fechaFin) {
  const { data: purchases, error: purchasesError } = await getClient()
    .from('purchase_orders')
    .select('id')
    .eq('status', 'completed')
    .gte('completed_at', fechaInicio)
    .lte('completed_at', fechaFin)
  
  if (purchasesError) throw purchasesError
  
  if (!purchases || purchases.length === 0) return []
  
  const purchaseIds = purchases.map(p => p.id)
  
  const { data, error } = await getClient()
    .from('purchase_order_items')
    .select('*')
    .in('purchase_id', purchaseIds)
  
  if (error) throw error
  return data || []
}

const isNotServicioProducto = (item) =>
  String(item?.tipo_venta || '').trim().toUpperCase() !== 'SERVICIO'

export async function getProductosStockBajo(umbral = 10, signal = null) {
  let query = getClient()
    .from('productos')
    .select('id, nombre, codigo, categoria, stock, unidad_medida, tipo_venta')
    .gt('stock', 0)
    .lte('stock', umbral)
    .or('tipo_venta.is.null,tipo_venta.neq.SERVICIO')
    .order('stock', { ascending: true })

  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error } = await query
  if (error) throw error
  return (data || []).filter(isNotServicioProducto)
}

export async function getDashboardSummary(start7d, startToday, end, stockUmbral = 10, signal = null) {
  const client = getClient()
  try {
    let rpcCall = client.rpc('get_dashboard_summary', {
      p_start_7d: start7d,
      p_start_today: startToday,
      p_end: end,
      p_stock_umbral: stockUmbral
    })
    if (signal && typeof rpcCall.abortSignal === 'function') {
      rpcCall = rpcCall.abortSignal(signal)
    }
    const { data, error } = await rpcCall
    if (!error && data) {
      return {
        salesByDay: data.salesByDay || [],
        topProducts: (data.topProducts || []).filter(isNotServicioProducto),
        lowStockProducts: (data.lowStockProducts || [])
          .filter(isNotServicioProducto)
          .filter(p => Number(p.stock || 0) > 0 && Number(p.stock || 0) <= stockUmbral),
        recentPurchases: data.recentPurchases || []
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || String(err?.message).includes('AbortError')) throw err
    console.warn('RPC get_dashboard_summary no disponible, usando consultas paralelas:', err)
  }

  const [salesByDay, topProducts, lowStockProducts, recentPurchasesRes] = await Promise.all([
    getVentasPorDia(start7d, end),
    getProductosMasVendidos(startToday, end, 4),
    getProductosStockBajo(stockUmbral),
    client
      .from('purchase_orders')
      .select('id, number, supplier_name, status, total, created_at')
      .order('created_at', { ascending: false })
      .limit(8)
  ])

  return {
    salesByDay: salesByDay || [],
    topProducts: topProducts || [],
    lowStockProducts: lowStockProducts || [],
    recentPurchases: recentPurchasesRes?.data || []
  }
}

export async function getResumenFinanciero(fechaInicio, fechaFin) {
  try {
    const { data: rpcData, error: rpcError } = await getClient().rpc('get_reportes_completos', {
      p_fecha_inicio: fechaInicio,
      p_fecha_fin: fechaFin
    })

    if (!rpcError && rpcData?.resumen) {
      const resumenData = rpcData.resumen
      const ingresos = Number(resumenData.ingresos || 0)
      const gastos = Number(resumenData.gastos || 0)
      const hasCostoVendido = resumenData.costoVendido !== undefined || resumenData.costo_vendido !== undefined

      let costoVendido = Number(resumenData.costoVendido ?? resumenData.costo_vendido ?? 0)
      let ganancia = Number(resumenData.ganancia || 0)

      if (!hasCostoVendido) {
        const items = await getItemsVentasPorFecha(fechaInicio, fechaFin)
        ;({ costoVendido } = summarizeSoldItemsProfit(items))
        ganancia = round2(ingresos - costoVendido)
      }

      return {
        ingresos,
        gastos,
        costoVendido,
        ganancia,
        totalVentas: Number(resumenData.totalVentas || resumenData.total_ventas || 0),
        totalCompras: Number(resumenData.totalCompras || resumenData.total_compras || 0)
      }
    }
  } catch (error) {
    console.warn('Función RPC no disponible, usando método manual:', error)
  }

  const [ventas, compras, items] = await Promise.all([
    getVentasPorFecha(fechaInicio, fechaFin),
    getComprasPorFecha(fechaInicio, fechaFin),
    getItemsVentasPorFecha(fechaInicio, fechaFin)
  ])

  const ingresos = round2(ventas.reduce((sum, v) => sum + Number(v.total || 0), 0))
  const gastos = round2(compras.reduce((sum, c) => sum + Number(c.total || 0), 0))
  const { costoVendido } = summarizeSoldItemsProfit(items)
  const ganancia = round2(ingresos - costoVendido)

  return {
    ingresos,
    gastos,
    costoVendido,
    ganancia,
    totalVentas: ventas.length,
    totalCompras: compras.length
  }
}

export async function getReportesCompletos(fechaInicio, fechaFin, signal = null) {
  try {
    let rpcCall = getClient().rpc('get_reportes_completos', {
      p_fecha_inicio: fechaInicio,
      p_fecha_fin: fechaFin
    })
    if (signal && typeof rpcCall.abortSignal === 'function') {
      rpcCall = rpcCall.abortSignal(signal)
    }
    const { data, error } = await rpcCall

    if (!error && data) {
      const resumenData = data.resumen || {}
      const ingresos = Number(resumenData.ingresos || 0)
      const gastos = Number(resumenData.gastos || 0)
      const hasCostoVendido = resumenData.costoVendido !== undefined || resumenData.costo_vendido !== undefined

      let costoVendido = Number(resumenData.costoVendido ?? resumenData.costo_vendido ?? 0)
      let ganancia = Number(resumenData.ganancia || 0)
      let productosMasVendidos = (data.productos_mas_vendidos || data.productosMasVendidos || [])
        .filter(isNotServicioProducto)

      if (!hasCostoVendido) {
        const items = await getItemsVentasPorFecha(fechaInicio, fechaFin, signal)
        const itemSummary = summarizeSoldItemsProfit(items)
        costoVendido = itemSummary.costoVendido
        ganancia = round2(ingresos - costoVendido)
        productosMasVendidos = itemSummary.productosMasVendidos
      }

      return {
        resumen: {
          ingresos,
          gastos,
          costoVendido,
          ganancia,
          totalVentas: Number(resumenData.totalVentas || 0),
          totalCompras: Number(resumenData.totalCompras || 0)
        },
        ventasPorDia: data.ventas_por_dia || data.ventasPorDia || [],
        comprasPorDia: data.compras_por_dia || data.comprasPorDia || [],
        productosMasVendidos
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || String(err?.message).includes('AbortError')) throw err
    console.warn('RPC get_reportes_completos falló, usando cálculo manual:', err)
  }

  // Fallback manual cuando el RPC aún no existe en BD
  try {
    const [ventas, compras, items] = await Promise.all([
      getVentasPorFecha(fechaInicio, fechaFin),
      getComprasPorFecha(fechaInicio, fechaFin),
      getItemsVentasPorFecha(fechaInicio, fechaFin, signal)
    ])

    const ingresos = round2(ventas.reduce((sum, v) => sum + Number(v.total || 0), 0))
    const gastos = round2(compras.reduce((sum, c) => sum + Number(c.total || 0), 0))
    const { costoVendido, productosMasVendidos } = summarizeSoldItemsProfit(items)

    return {
      resumen: {
        ingresos,
        gastos,
        costoVendido,
        ganancia: round2(ingresos - costoVendido),
        totalVentas: ventas.length,
        totalCompras: compras.length
      },
      ventasPorDia: aggregateVentasPorDia(ventas),
      comprasPorDia: aggregateComprasPorDia(compras),
      productosMasVendidos
    }
  } catch (error) {
    console.error('Error generando reportes manuales:', error)
    throw error
  }
}

export async function getProductosMasVendidos(fechaInicio, fechaFin, limit = 10) {
  const items = await getItemsVentasPorFecha(fechaInicio, fechaFin)
  return summarizeSoldItemsProfit(items, limit).productosMasVendidos
}

export async function getVentasPorDia(fechaInicio, fechaFin) {
  const ventas = await getVentasPorFecha(fechaInicio, fechaFin)
  return aggregateVentasPorDia(ventas)
}

export async function getComprasPorDia(fechaInicio, fechaFin) {
  const compras = await getComprasPorFecha(fechaInicio, fechaFin)
  return aggregateComprasPorDia(compras)
}

export function getFechaInicioMes(fecha = new Date()) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), 1, 0, 0, 0, 0)
  return d.toISOString()
}

export function getFechaFinMes(fecha = new Date()) {
  const año = fecha.getFullYear()
  const mes = fecha.getMonth()
  const ultimoDia = new Date(año, mes + 1, 0).getDate()
  const fechaFin = new Date(año, mes, ultimoDia, 23, 59, 59, 999)
  return fechaFin.toISOString()
}

export function getFechaInicioMesAnterior() {
  const fecha = new Date()
  fecha.setMonth(fecha.getMonth() - 1)
  return getFechaInicioMes(fecha)
}

export function getFechaFinMesAnterior() {
  const fecha = new Date()
  fecha.setMonth(fecha.getMonth() - 1)
  return getFechaFinMes(fecha)
}

