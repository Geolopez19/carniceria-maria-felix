import { getActiveSupabase } from '../lib/supabaseClient'
import { registrarMovimiento } from './inventarioMovimientos'
import { crearLote, crearPaquete } from './paquetes'

const PURCHASE_SELECT_FULL =
  'id, number, supplier_id, supplier_name, supplier_phone, supplier_email, supplier_invoice_number, status, total, notes, completed_at, created_at'
const PURCHASE_SELECT_BASE =
  'id, number, supplier_id, supplier_name, supplier_phone, supplier_email, status, total, notes, completed_at, created_at'

// ponytail: cachea por esquema si supplier_invoice_number aun no existe en BD; reintenta sin romper si falta la migracion
const missingOptionalColsByCompany = new Map()

function getMissingSet() {
  const company = localStorage.getItem('active_company_id') || 'carniceria'
  if (!missingOptionalColsByCompany.has(company)) {
    missingOptionalColsByCompany.set(company, new Set())
  }
  return missingOptionalColsByCompany.get(company)
}

function extractMissingColumn(error) {
  const msg = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`
  if (error?.code !== '42703' && error?.code !== 'PGRST204' && !/column/i.test(msg)) return null
  const match = msg.match(/['"`]?([a-z_][a-z0-9_]*)['"`]?\s+(?:column|does not exist|of)/i)
    || msg.match(/column\s+(?:[a-z_]+\.)?['"`]?([a-z_][a-z0-9_]*)['"`]?/i)
  return match?.[1] || null
}

export async function listPurchases(options = {}) {
  const supabase = getActiveSupabase()
  const { limit = 50, offset = 0, status = null, withCount = false, signal = null } = typeof options === 'number'
    ? { limit: options }
    : options

  const missingCols = getMissingSet()
  const buildQuery = (selectCols) => {
    let query = supabase
      .from('purchase_orders')
      .select(selectCols, withCount ? { count: 'exact' } : undefined)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (status && status !== 'all') {
      query = query.eq('status', status)
    }
    if (signal && typeof query.abortSignal === 'function') {
      query = query.abortSignal(signal)
    }
    return query
  }

  const initialCols = missingCols.has('supplier_invoice_number') ? PURCHASE_SELECT_BASE : PURCHASE_SELECT_FULL
  let { data, error, count } = await buildQuery(initialCols)

  if (error && initialCols === PURCHASE_SELECT_FULL) {
    const missing = extractMissingColumn(error)
    if (missing === 'supplier_invoice_number' || /supplier_invoice_number/i.test(error?.message || '')) {
      missingCols.add('supplier_invoice_number')
      ;({ data, error, count } = await buildQuery(PURCHASE_SELECT_BASE))
    }
  }

  if (error) throw error
  if (withCount) return { data: data || [], total: count ?? (data?.length || 0) }
  return data || []
}

export async function getPurchaseItems(purchaseId) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase
    .from('purchase_order_items')
    .select('*')
    .eq('purchase_id', purchaseId)
  if (error) throw error

  return (data || []).map(i => {
    let extra = {}
    if (i.paquetes_data) {
      try {
        extra = typeof i.paquetes_data === 'string' ? JSON.parse(i.paquetes_data) : i.paquetes_data
      } catch (e) {
        extra = {}
      }
    }
    return {
      ...i,
      tipo_ingreso: i.tipo_ingreso || extra.tipo_ingreso || 'granel',
      peso_caja: i.peso_caja ?? extra.peso_caja ?? null,
      codigo_lote: i.codigo_lote || extra.codigo_lote || null,
      paquetes_list: i.paquetes_list || extra.paquetes_list || []
    }
  })
}

export async function createDraftPurchase() {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase
    .from('purchase_orders')
    .insert({ status: 'draft' })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function upsertPurchaseItems(items) {
  if (!items || items.length === 0) return []
  const supabase = getActiveSupabase()

  // 1. Payload completo
  const fullPayload = items.map(i => ({
    id: i.id || crypto.randomUUID(),
    purchase_id: i.purchase_id,
    product_id: i.product_id,
    product_name: i.product_name,
    qty: Number(i.qty) || 1,
    unit_cost: Number(i.unit_cost) || 0,
    line_total: Number(i.line_total) || 0,
    tipo_ingreso: i.tipo_ingreso || 'granel',
    peso_caja: i.peso_caja ? Number(i.peso_caja) : null,
    codigo_lote: i.codigo_lote || null,
    paquetes_data: JSON.stringify({
      tipo_ingreso: i.tipo_ingreso || 'granel',
      peso_caja: i.peso_caja || null,
      codigo_lote: i.codigo_lote || null,
      paquetes_list: i.paquetes_list || []
    })
  }))

  try {
    const { data, error } = await supabase
      .from('purchase_order_items')
      .upsert(fullPayload)
      .select()

    if (!error && data) return data
    if (error) {
      console.warn('Upsert con metadatos falló, intentando con campos básicos:', error.message)
    }
  } catch (err) {
    console.warn('Excepción en upsert completo:', err.message)
  }

  // 2. Fallback con campos básicos
  const cleanPayload = items.map(i => ({
    id: i.id || crypto.randomUUID(),
    purchase_id: i.purchase_id,
    product_id: i.product_id,
    product_name: i.product_name,
    qty: Number(i.qty) || 1,
    unit_cost: Number(i.unit_cost) || 0,
    line_total: Number(i.line_total) || 0
  }))

  const { data: fallbackData, error: fallbackError } = await supabase
    .from('purchase_order_items')
    .upsert(cleanPayload)
    .select()

  if (fallbackError) {
    console.error('Error final en upsertPurchaseItems:', fallbackError)
    throw fallbackError
  }
  return fallbackData || []
}

export async function patchPurchase(purchaseId, patch) {
  const supabase = getActiveSupabase()
  const missingCols = getMissingSet()
  const optionalCols = ['supplier_invoice_number', 'notes', 'supplier_phone', 'supplier_email']

  // Incluir campos permitidos excepto columnas opcionales que aún no existan en la BD
  const allowed = [
    'supplier_id',
    'supplier_name',
    'supplier_phone',
    'supplier_email',
    'supplier_invoice_number',
    'notes',
    'status',
    'total',
    'completed_at',
    'created_at',
    'created_by'
  ]
  const clean = {}
  for (const k of allowed) {
    if (patch[k] !== undefined && !missingCols.has(k)) {
      clean[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k]
    }
  }
  if (clean.supplier_invoice_number === '') clean.supplier_invoice_number = null

  // Sanitizar supplier_id: debe ser un UUID válido o null
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!clean.supplier_id || typeof clean.supplier_id !== 'string' || !uuidRegex.test(clean.supplier_id.trim())) {
    clean.supplier_id = null
  } else {
    clean.supplier_id = clean.supplier_id.trim()
  }

  // Reintentar descartando solo la columna opcional no migrada si Supabase reporta PGRST204/42703
  for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
    const { data, error } = await supabase
      .from('purchase_orders')
      .update(clean)
      .eq('id', purchaseId)
      .select()
      .single()

    if (!error) return data

    const missing = extractMissingColumn(error)
    if (missing && optionalCols.includes(missing) && missing in clean) {
      missingCols.add(missing)
      delete clean[missing]
      console.warn(`[compras] Columna opcional '${missing}' no existe aún en purchase_orders; se omitió al guardar.`)
      continue
    }

    console.error('Error en patchPurchase:', error)
    throw error
  }
}

export async function finalizePurchase(purchaseId, memoryItems = null, customDate = null) {
  try {
    const supabase = getActiveSupabase()

    // 1. Candado de seguridad: verificar que no esté ya completada para evitar duplicar stock
    const { data: currentOrder, error: checkError } = await supabase
      .from('purchase_orders')
      .select('id, status')
      .eq('id', purchaseId)
      .single()

    if (checkError) throw checkError
    if (currentOrder && currentOrder.status === 'completed') {
      console.warn(`[compras] La orden ${purchaseId} ya fue finalizada previamente. Se previene duplicidad de stock.`)
      return currentOrder
    }

    // Si pasamos los items en memoria con su desglose de paquetes, los usamos prioritariamente
    let items = memoryItems
    if (!items || items.length === 0) {
      items = await getPurchaseItems(purchaseId)
    }

    const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
    const validItems = items.filter(i => i.product_id && Number(i.qty) > 0)
    const productIds = [...new Set(validItems.map(i => i.product_id))]

    // Precargar todos los productos involucrados en 1 sola consulta (elimina N+1)
    const prodMap = new Map()
    if (productIds.length > 0) {
      const selectQuery = isMotoTech ? 'id, nombre, stock' : 'id, nombre, stock, stock_granel'
      const { data: prods } = await supabase
        .from('productos')
        .select(selectQuery)
        .in('id', productIds)
      for (const p of prods || []) prodMap.set(p.id, { ...p })
    }

    // Actualizar costos en paralelo para evitar espera secuencial
    const costUpdates = validItems
      .filter(i => i.unit_cost && Number(i.unit_cost) > 0)
      .map(async i => {
        try {
          await supabase
            .from('productos')
            .update({ costo: Number(i.unit_cost) })
            .eq('id', i.product_id)
        } catch (cErr) {
          console.warn('⚠️ No se pudo actualizar el costo del producto:', cErr)
        }
      })
    if (costUpdates.length > 0) await Promise.all(costUpdates)

    const bulkMovements = []
    const bulkStockUpdates = []

    for (const item of validItems) {
      const isPackage = item.tipo_ingreso === 'paquete' || (item.paquetes_list && item.paquetes_list.length > 0)

      if (isPackage) {
        const loteCode = item.codigo_lote || `LOTE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`
        const pesoRecibido = Number(item.peso_caja || item.qty || 0)

        let lote = null
        try {
          lote = await crearLote({
            codigo_lote: loteCode,
            codigo_caja: item.codigo_caja || null,
            producto_id: item.product_id,
            peso_recibido: pesoRecibido
          })
        } catch (loteErr) {
          console.warn('Advertencia al crear lote (posible duplicado de código):', loteErr.message)
        }

        const pkgs = item.paquetes_list || []
        if (pkgs.length > 0) {
          await Promise.all(
            pkgs.map(p =>
              crearPaquete({
                productoId: item.product_id,
                loteId: lote?.id || null,
                peso: Number(p.peso),
                precioPorUnidad: Number(item.unit_cost || 0),
                fechaEmpaque: p.fecha_empaque || new Date().toISOString(),
                fechaVencimiento: p.fecha_vencimiento || null,
                descontarGranel: false
              })
            )
          )
        } else {
          await crearPaquete({
            productoId: item.product_id,
            loteId: lote?.id || null,
            peso: Number(item.peso_caja || item.qty),
            precioPorUnidad: Number(item.unit_cost || 0),
            fechaEmpaque: new Date().toISOString(),
            fechaVencimiento: null,
            descontarGranel: false
          })
        }
      } else {
        const producto = prodMap.get(item.product_id)
        if (producto) {
          const qty = Number(item.qty)
          const stockAnteriorTotal = Number(producto.stock || 0)
          const stockBase = isMotoTech ? stockAnteriorTotal : Number(producto.stock_granel ?? stockAnteriorTotal)
          const stockNuevoBase = stockBase + qty
          const stockNuevoTotal = stockAnteriorTotal + qty

          if (isMotoTech) {
            producto.stock = stockNuevoBase
          } else {
            producto.stock_granel = stockNuevoBase
            producto.stock = stockNuevoTotal
          }

          const updatePayload = isMotoTech
            ? { stock: stockNuevoBase }
            : { stock_granel: stockNuevoBase, stock: stockNuevoBase }

          bulkStockUpdates.push(
            supabase.from('productos').update(updatePayload).eq('id', item.product_id)
          )
          bulkMovements.push({
            producto_id: item.product_id,
            producto_nombre: item.product_name || producto.nombre,
            tipo: 'entrada',
            cantidad: qty,
            stock_anterior: stockAnteriorTotal,
            stock_nuevo: stockNuevoTotal,
            motivo: `Compra - Orden #${purchaseId}`
          })
        }
      }
    }

    if (bulkStockUpdates.length > 0) {
      await Promise.all(bulkStockUpdates)
    }
    if (bulkMovements.length > 0) {
      try {
        await supabase.from('inventario_movimientos').insert(bulkMovements)
      } catch (movErr) {
        console.warn('⚠️ No se pudieron registrar los movimientos:', movErr)
      }
    }

    // Marcar compra como completada
    const completedTimestamp = customDate ? new Date(customDate).toISOString() : new Date().toISOString()
    const { data, error } = await supabase
      .from('purchase_orders')
      .update({ 
        status: 'completed', 
        completed_at: completedTimestamp,
        created_at: completedTimestamp 
      })
      .eq('id', purchaseId)
      .select()
      .single()

    if (error) throw error
    return data
  } catch (error) {
    console.error('Error finalizando compra:', error)
    throw error
  }
}

export async function deletePurchase(purchaseId) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase
    .from('purchase_orders')
    .delete()
    .eq('id', purchaseId)
    .select()

  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('No se pudo eliminar la compra (verifique sus permisos).')
  }
}

export async function revertPurchaseToDraft(purchaseId) {
  const supabase = getActiveSupabase()
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const selectQuery = isMotoTech ? 'id, nombre, stock' : 'id, nombre, stock, stock_granel'
  const items = (await getPurchaseItems(purchaseId)).filter(i => i.product_id && Number(i.qty) > 0)
  const productIds = [...new Set(items.map(i => i.product_id))]

  if (productIds.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select(selectQuery)
      .in('id', productIds)

    const prodMap = new Map((prods || []).map(p => [p.id, { ...p }]))
    const movements = []
    const updates = []

    for (const item of items) {
      const producto = prodMap.get(item.product_id)
      if (!producto) continue

      const stockAnteriorTotal = Number(producto.stock || 0)
      const stockBase = isMotoTech ? stockAnteriorTotal : Number(producto.stock_granel ?? stockAnteriorTotal)
      const qty = Number(item.qty)
      const stockNuevo = Math.max(0, stockBase - qty)

      if (isMotoTech) {
        producto.stock = stockNuevo
      } else {
        producto.stock_granel = stockNuevo
        producto.stock = Math.max(0, stockAnteriorTotal - qty)
      }

      const updatePayload = isMotoTech
        ? { stock: stockNuevo }
        : { stock_granel: stockNuevo, stock: stockNuevo }

      updates.push(
        supabase.from('productos').update(updatePayload).eq('id', item.product_id).select('stock').single()
      )
      movements.push({
        producto_id: item.product_id,
        producto_nombre: item.product_name || producto.nombre,
        tipo: 'salida',
        cantidad: qty,
        stock_anterior: stockAnteriorTotal,
        stock_nuevo: producto.stock,
        motivo: `Reversión Compra - Orden #${purchaseId}`
      })
    }

    if (updates.length > 0) {
      const results = await Promise.all(updates)
      const errRes = results.find(r => r.error)
      if (errRes?.error) throw errRes.error
      results.forEach((r, idx) => {
        if (r.data?.stock !== undefined && movements[idx]) {
          movements[idx].stock_nuevo = r.data.stock
        }
      })
    }

    if (movements.length > 0) {
      try {
        await supabase.from('inventario_movimientos').insert(movements)
      } catch (movError) {
        console.warn('Error registrando movimientos de reversión:', movError)
      }
    }
  }

  // Cambiar estado a borrador
  const { data, error } = await supabase
    .from('purchase_orders')
    .update({ status: 'draft', completed_at: null })
    .eq('id', purchaseId)
    .select()
    .single()

  if (error) throw error
  return data
}






