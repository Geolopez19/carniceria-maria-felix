import { getActiveSupabase } from '../lib/supabaseClient'

const FACTURA_UUID_RE = /Factura #([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi
const ORDEN_UUID_RE = /Orden #([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi

function collectMatches(rows, regex) {
  const ids = new Set()
  for (const row of rows) {
    if (!row?.motivo) continue
    regex.lastIndex = 0
    let match
    while ((match = regex.exec(row.motivo)) !== null) {
      ids.add(match[1].toLowerCase())
    }
  }
  return [...ids]
}

/**
 * Reemplaza en el motivo de movimientos históricos cualquier UUID interno de factura/orden
 * por su numeración real (invoice_number / number) en un único batch por tipo.
 */
export async function resolveMovimientosMotivos(rows, supabaseClient = null) {
  if (!Array.isArray(rows) || rows.length === 0) return rows || []
  const supabase = supabaseClient || getActiveSupabase()

  const orderIds = collectMatches(rows, FACTURA_UUID_RE)
  const purchaseIds = collectMatches(rows, ORDEN_UUID_RE)
  if (orderIds.length === 0 && purchaseIds.length === 0) return rows

  const orderMap = new Map()
  const purchaseMap = new Map()

  const lookups = []
  if (orderIds.length > 0) {
    lookups.push(
      supabase
        .from('sales_orders')
        .select('id, invoice_number')
        .in('id', orderIds)
        .then(({ data }) => {
          for (const o of data || []) {
            if (o?.id && o.invoice_number !== null && o.invoice_number !== undefined) {
              orderMap.set(String(o.id).toLowerCase(), o.invoice_number)
            }
          }
        })
        .catch(() => {})
    )
  }

  if (purchaseIds.length > 0) {
    lookups.push(
      supabase
        .from('purchase_orders')
        .select('id, number')
        .in('id', purchaseIds)
        .then(({ data }) => {
          for (const p of data || []) {
            if (p?.id && p.number !== null && p.number !== undefined) {
              purchaseMap.set(String(p.id).toLowerCase(), p.number)
            }
          }
        })
        .catch(() => {})
    )
  }

  await Promise.all(lookups)

  return rows.map((row) => {
    if (!row?.motivo) return row
    let motivo = row.motivo
    if (orderMap.size > 0) {
      FACTURA_UUID_RE.lastIndex = 0
      motivo = motivo.replace(FACTURA_UUID_RE, (full, id) => {
        const num = orderMap.get(String(id).toLowerCase())
        return num !== undefined ? `Factura #${num}` : full
      })
    }
    if (purchaseMap.size > 0) {
      ORDEN_UUID_RE.lastIndex = 0
      motivo = motivo.replace(ORDEN_UUID_RE, (full, id) => {
        const num = purchaseMap.get(String(id).toLowerCase())
        return num !== undefined ? `Orden #${num}` : full
      })
    }
    return motivo === row.motivo ? row : { ...row, motivo }
  })
}

export async function registrarMovimiento({ producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo = null }) {
  try {
    const supabase = getActiveSupabase()
    const { data, error } = await supabase
      .from('inventario_movimientos')
      .insert([{
        producto_id,
        producto_nombre,
        tipo,
        cantidad: Math.abs(cantidad),
        stock_anterior,
        stock_nuevo,
        motivo: motivo || null
      }])
      .select()
      .single()

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        console.warn('⚠️ Tabla inventario_movimientos no existe. Ejecuta el SQL de creación primero.')
        return null
      }
      console.error('❌ Error al registrar movimiento:', error.message)
      throw error
    }

    return data
  } catch (err) {
    console.warn('⚠️ No se pudo registrar el movimiento:', err.message || err)
    return null
  }
}

export async function getHistorialMovimientos({ producto_id = null, limit = 100 } = {}) {
  try {
    const supabase = getActiveSupabase()
    let query = supabase
      .from('inventario_movimientos')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (producto_id) {
      query = query.eq('producto_id', producto_id)
    }

    const { data, error } = await query

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        console.warn('⚠️ Tabla inventario_movimientos no existe. Ejecuta el SQL de creación primero.')
        return []
      }
      console.error('❌ Error al obtener historial:', error.message)
      throw error
    }

    return await resolveMovimientosMotivos(data || [], supabase)
  } catch (err) {
    console.warn('⚠️ No se pudo obtener el historial:', err.message || err)
    return []
  }
}
