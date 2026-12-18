import { getActiveSupabase } from '../lib/supabaseClient'
import { round2 } from '../utils/calculations'
import { registrarMovimiento } from './inventarioMovimientos'
import { crearLote, crearPaquete } from './paquetes'

const PURCHASE_BASE_COLS = [
  'id',
  'number',
  'supplier_id',
  'supplier_name',
  'supplier_phone',
  'supplier_email',
  'status',
  'total',
  'notes',
  'completed_at',
  'created_at'
]
const PURCHASE_OPTIONAL_SELECT_COLS = ['supplier_invoice_number', 'payment_method', 'paid_from_cash']
const PURCHASE_OPTIONAL_WRITE_COLS = [
  'supplier_invoice_number',
  'notes',
  'supplier_phone',
  'supplier_email',
  'payment_method',
  'paid_from_cash'
]

// ponytail: cachea por esquema columnas opcionales aun no migradas; reintenta sin romper si falta la migracion
const missingOptionalColsByCompany = new Map()
const missingItemColsByCompany = new Map()

function getMissingSet(store = missingOptionalColsByCompany) {
  const company = localStorage.getItem('active_company_id') || 'carniceria'
  if (!store.has(company)) {
    store.set(company, new Set())
  }
  return store.get(company)
}

function isMissingColumnError(error, colName = null) {
  if (!error) return false
  const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`
  const isColErr = error.code === '42703' || error.code === 'PGRST204' || /column/i.test(msg)
  if (!isColErr) return false
  if (!colName) return true
  return extractMissingColumn(error) === colName || new RegExp(`\\b${colName}\\b`, 'i').test(msg)
}

function isMissingRpcError(error, rpcName) {
  if (!error) return false
  const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    (Boolean(rpcName) && new RegExp(rpcName, 'i').test(msg) && /not found|does not exist|schema cache|could not find/i.test(msg))
  )
}

function extractMissingColumn(error) {
  const msg = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`
  if (error?.code !== '42703' && error?.code !== 'PGRST204' && !/column/i.test(msg)) return null
  const match = msg.match(/['"`]?([a-z_][a-z0-9_]*)['"`]?\s+(?:column|does not exist|of)/i)
    || msg.match(/column\s+(?:[a-z_]+\.)?['"`]?([a-z_][a-z0-9_]*)['"`]?/i)
  return match?.[1] || null
}

async function mutatePurchaseOrderResilient(buildMutation, payload, optionalCols = PURCHASE_OPTIONAL_WRITE_COLS) {
  const missingCols = getMissingSet()
  const clean = { ...payload }
  for (const col of optionalCols) {
    if (missingCols.has(col)) delete clean[col]
  }

  for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
    const { data, error } = await buildMutation(clean)
    if (!error) return data

    const missing = extractMissingColumn(error)
    if (missing && optionalCols.includes(missing) && missing in clean) {
      missingCols.add(missing)
      delete clean[missing]
      console.warn(`[compras] Columna opcional '${missing}' no existe aún en purchase_orders; se omitió al guardar.`)
      continue
    }

    throw error
  }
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

  for (let attempt = 0; attempt <= PURCHASE_OPTIONAL_SELECT_COLS.length; attempt++) {
    const selectCols = [
      ...PURCHASE_BASE_COLS,
      ...PURCHASE_OPTIONAL_SELECT_COLS.filter(c => !missingCols.has(c))
    ].join(', ')

    const { data, error, count } = await buildQuery(selectCols)
    if (!error) {
      if (withCount) return { data: data || [], total: count ?? (data?.length || 0) }
      return data || []
    }

    const missing = extractMissingColumn(error)
    const fallbackMatch = PURCHASE_OPTIONAL_SELECT_COLS.find(c => !missingCols.has(c) && new RegExp(c, 'i').test(error?.message || ''))
    const colToDrop = (missing && PURCHASE_OPTIONAL_SELECT_COLS.includes(missing)) ? missing : fallbackMatch
    if (colToDrop) {
      missingCols.add(colToDrop)
      continue
    }

    throw error
  }
}

export async function getPurchaseItems(purchaseId) {
  const supabase = getActiveSupabase()
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const defaultTipoIngreso = isMotoTech ? 'pieza' : 'granel'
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
    const rawTipo = i.tipo_ingreso || extra.tipo_ingreso
    const tipoIngreso = rawTipo === 'unidad' ? 'pieza' : (rawTipo || defaultTipoIngreso)
    return {
      ...i,
      tax_rate: Number(i.tax_rate ?? extra.tax_rate ?? 0) || 0,
      tipo_ingreso: tipoIngreso,
      peso_caja: i.peso_caja ?? extra.peso_caja ?? null,
      codigo_lote: i.codigo_lote || extra.codigo_lote || null,
      paquetes_list: i.paquetes_list || extra.paquetes_list || [],
      lote_id: extra.lote_id || null,
      paquete_ids: Array.isArray(extra.paquete_ids) ? extra.paquete_ids : []
    }
  })
}

export async function createDraftPurchase(initialPatch = {}) {
  const supabase = getActiveSupabase()
  const payload = { status: 'draft' }
  if (initialPatch?.payment_method !== undefined) {
    payload.payment_method = initialPatch.payment_method ? String(initialPatch.payment_method).trim() : 'transferencia'
  }
  if (initialPatch?.paid_from_cash !== undefined) {
    payload.paid_from_cash = Boolean(initialPatch.paid_from_cash)
  }

  return mutatePurchaseOrderResilient(
    (clean) => supabase.from('purchase_orders').insert(clean).select().single(),
    payload
  )
}

export async function upsertPurchaseItems(items, purchaseId = null) {
  const supabase = getActiveSupabase()
  const list = Array.isArray(items) ? items : []
  const targetPurchaseId = purchaseId || list[0]?.purchase_id || null

  if (list.length === 0) {
    if (targetPurchaseId) {
      const { error: delAllError } = await supabase
        .from('purchase_order_items')
        .delete()
        .eq('purchase_id', targetPurchaseId)
      if (delAllError) throw delAllError
    }
    return []
  }

  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const defaultTipoIngreso = isMotoTech ? 'pieza' : 'granel'

  const normalized = list.map(i => {
    const parsedTax = Number(i.tax_rate ?? 0)
    const taxRate = Number.isFinite(parsedTax) ? parsedTax : 0
    const tipoIngreso = i.tipo_ingreso === 'unidad' ? 'pieza' : (i.tipo_ingreso || defaultTipoIngreso)
    const meta = {
      tipo_ingreso: tipoIngreso,
      peso_caja: i.peso_caja || null,
      codigo_lote: i.codigo_lote || null,
      paquetes_list: i.paquetes_list || [],
      tax_rate: taxRate
    }
    if (i.lote_id) meta.lote_id = i.lote_id
    if (Array.isArray(i.paquete_ids) && i.paquete_ids.length > 0) meta.paquete_ids = i.paquete_ids

    return {
      id: i.id || crypto.randomUUID(),
      purchase_id: i.purchase_id || targetPurchaseId,
      product_id: i.product_id,
      product_name: i.product_name,
      qty: Number(i.qty) || 1,
      unit_cost: Number(i.unit_cost) || 0,
      tax_rate: taxRate,
      line_total: Number(i.line_total) || 0,
      tipo_ingreso: tipoIngreso,
      peso_caja: i.peso_caja ? Number(i.peso_caja) : null,
      codigo_lote: i.codigo_lote || null,
      paquetes_data: JSON.stringify(meta)
    }
  })

  const keptIds = normalized.map(i => i.id)
  const missingItemCols = getMissingSet(missingItemColsByCompany)

  const deleteRemovedItems = async () => {
    if (!targetPurchaseId) return
    const { error: delError } = await supabase
      .from('purchase_order_items')
      .delete()
      .eq('purchase_id', targetPurchaseId)
      .not('id', 'in', `(${keptIds.map(id => `"${id}"`).join(',')})`)
    if (delError) throw delError
  }

  // 1. Payload completo (incluye columna tax_rate si existe y paquetes_data con tax_rate dentro)
  const fullPayload = missingItemCols.has('tax_rate')
    ? normalized.map(({ tax_rate: _omit, ...rest }) => rest)
    : normalized

  try {
    const { data, error } = await supabase
      .from('purchase_order_items')
      .upsert(fullPayload)
      .select()

    if (!error && data) {
      await deleteRemovedItems()
      return data
    }

    if (error && !missingItemCols.has('tax_rate') && isMissingColumnError(error, 'tax_rate')) {
      missingItemCols.add('tax_rate')
      console.warn('[compras] Columna tax_rate no existe aún en purchase_order_items; se persiste dentro de paquetes_data.')
      const payloadWithoutTaxCol = normalized.map(({ tax_rate: _omit, ...rest }) => rest)
      const { data: retryData, error: retryError } = await supabase
        .from('purchase_order_items')
        .upsert(payloadWithoutTaxCol)
        .select()
      if (!retryError && retryData) {
        await deleteRemovedItems()
        return retryData
      }
      if (retryError) {
        console.warn('Upsert con metadatos falló, intentando con campos básicos:', retryError.message)
      }
    } else if (error) {
      console.warn('Upsert con metadatos falló, intentando con campos básicos:', error.message)
    }
  } catch (err) {
    console.warn('Excepción en upsert completo:', err.message)
  }

  // 2. Fallback con campos básicos
  const cleanPayload = normalized.map(i => ({
    id: i.id,
    purchase_id: i.purchase_id,
    product_id: i.product_id,
    product_name: i.product_name,
    qty: i.qty,
    unit_cost: i.unit_cost,
    line_total: i.line_total
  }))

  const { data: fallbackData, error: fallbackError } = await supabase
    .from('purchase_order_items')
    .upsert(cleanPayload)
    .select()

  if (fallbackError) {
    console.error('Error final en upsertPurchaseItems:', fallbackError)
    throw fallbackError
  }

  await deleteRemovedItems()
  return fallbackData || []
}

export async function patchPurchase(purchaseId, patch) {
  const supabase = getActiveSupabase()

  // Incluir campos permitidos excepto columnas opcionales que aún no existan en la BD
  const allowed = [
    'supplier_id',
    'supplier_name',
    'supplier_phone',
    'supplier_email',
    'supplier_invoice_number',
    'payment_method',
    'paid_from_cash',
    'notes',
    'status',
    'total',
    'completed_at',
    'created_at',
    'created_by'
  ]
  const clean = {}
  for (const k of allowed) {
    if (patch[k] !== undefined) {
      clean[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k]
    }
  }
  if (clean.supplier_invoice_number === '') clean.supplier_invoice_number = null
  if (clean.payment_method === '') clean.payment_method = 'transferencia'
  if (clean.paid_from_cash !== undefined) clean.paid_from_cash = Boolean(clean.paid_from_cash)

  // Sanitizar supplier_id: debe ser un UUID válido o null
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!clean.supplier_id || typeof clean.supplier_id !== 'string' || !uuidRegex.test(clean.supplier_id.trim())) {
    clean.supplier_id = null
  } else {
    clean.supplier_id = clean.supplier_id.trim()
  }

  try {
    return await mutatePurchaseOrderResilient(
      (payload) => supabase.from('purchase_orders').update(payload).eq('id', purchaseId).select().single(),
      clean
    )
  } catch (error) {
    console.error('Error en patchPurchase:', error)
    throw error
  }
}

function aggregateBulkPurchaseItems(items) {
  const byProduct = new Map()
  for (const item of items) {
    if (!item?.product_id) continue
    const qty = Number(item.qty)
    if (!(qty > 0)) continue

    const unitCost = Number(item.unit_cost)
    const existing = byProduct.get(item.product_id)
    if (existing) {
      existing.qty = Math.round((existing.qty + qty) * 1000) / 1000
      if (unitCost > 0) existing.unit_cost = unitCost
      if (!existing.product_name && item.product_name) existing.product_name = item.product_name
    } else {
      byProduct.set(item.product_id, {
        product_id: item.product_id,
        product_name: item.product_name || '',
        qty: Math.round(qty * 1000) / 1000,
        unit_cost: unitCost > 0 ? unitCost : 0
      })
    }
  }
  return [...byProduct.values()]
}

async function applyBulkStockDelta({ supabase, purchaseId, aggregatedItems, direction, motivoPrefix, isMotoTech }) {
  if (!aggregatedItems || aggregatedItems.length === 0) return

  const { error: rpcError } = await supabase.rpc('fn_apply_purchase_stock_delta', {
    p_purchase_id: purchaseId,
    p_items: aggregatedItems.map(i => ({
      product_id: i.product_id,
      product_name: i.product_name,
      qty: i.qty,
      unit_cost: i.unit_cost
    })),
    p_direction: direction,
    p_motivo_prefix: motivoPrefix
  })

  if (!rpcError) return
  if (!isMissingRpcError(rpcError, 'fn_apply_purchase_stock_delta')) {
    throw rpcError
  }

  console.warn('[compras] RPC fn_apply_purchase_stock_delta no disponible aún; usando fallback agrupado:', rpcError.message)

  // ponytail: fallback secuencial agrupado por product_id cuando la migración RPC aún no se ejecuta
  const selectCols = isMotoTech ? 'id, nombre, stock' : 'id, nombre, stock, stock_granel, stock_empacado'
  const productIds = aggregatedItems.map(i => i.product_id)
  const { data: freshProds, error: prodsErr } = await supabase
    .from('productos')
    .select(selectCols)
    .in('id', productIds)
  if (prodsErr) throw prodsErr

  const prodMap = new Map((freshProds || []).map(p => [p.id, p]))
  const sign = direction === 'in' ? 1 : -1
  const movements = []

  for (const item of aggregatedItems) {
    const producto = prodMap.get(item.product_id)
    if (!producto) continue

    const qty = Math.round(Number(item.qty) * 1000) / 1000
    if (!(qty > 0)) continue

    const stockAnteriorTotal = Number(producto.stock || 0)
    const stockBase = isMotoTech ? stockAnteriorTotal : Number(producto.stock_granel ?? stockAnteriorTotal)
    const delta = sign * qty
    const stockNuevoBase = Math.round((stockBase + delta) * 1000) / 1000
    const stockNuevoTotalFallback = Math.round((stockAnteriorTotal + delta) * 1000) / 1000

    // En Carnicería solo actualizamos stock_granel; trg_sync_total_stock recalcula stock total
    const updatePayload = isMotoTech
      ? { stock: stockNuevoBase }
      : { stock_granel: stockNuevoBase }

    if (direction === 'in' && Number(item.unit_cost) > 0) {
      updatePayload.costo = Number(item.unit_cost)
    }

    const { data: updatedRow, error: updErr } = await supabase
      .from('productos')
      .update(updatePayload)
      .eq('id', item.product_id)
      .select('stock')
      .single()
    if (updErr) throw updErr

    const stockNuevoReal = updatedRow?.stock !== undefined && updatedRow?.stock !== null
      ? Number(updatedRow.stock)
      : stockNuevoTotalFallback

    movements.push({
      producto_id: item.product_id,
      producto_nombre: item.product_name || producto.nombre,
      tipo: direction === 'in' ? 'entrada' : 'salida',
      cantidad: qty,
      stock_anterior: stockAnteriorTotal,
      stock_nuevo: stockNuevoReal,
      motivo: `${motivoPrefix} - Orden #${purchaseId}`
    })
  }

  if (movements.length > 0) {
    try {
      const { error: movErr } = await supabase.from('inventario_movimientos').insert(movements)
      if (movErr) console.warn('⚠️ No se pudieron registrar los movimientos:', movErr.message)
    } catch (movErr) {
      console.warn('⚠️ No se pudieron registrar los movimientos:', movErr)
    }
  }
}

export async function finalizePurchase(purchaseId, memoryItems = null, customDate = null, paymentOptions = null) {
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

    const isPackageItem = (item) =>
      !isMotoTech && (item.tipo_ingreso === 'paquete' || (Array.isArray(item.paquetes_list) && item.paquetes_list.length > 0))

    // Validar que ningún ítem en formato Paquete/Caja carezca de paquetes definidos
    for (const item of validItems) {
      if (!isMotoTech && item.tipo_ingreso === 'paquete' && (!Array.isArray(item.paquetes_list) || item.paquetes_list.length === 0)) {
        throw new Error(
          `El producto «${item.product_name || 'Sin nombre'}» está en formato Paquete/Caja sin paquetes definidos. Genera los paquetes o cámbialo a Granel (lbs).`
        )
      }
    }

    const packageItems = validItems.filter(isPackageItem)
    const bulkItems = validItems.filter(item => !isPackageItem(item))
    const productIds = [...new Set(validItems.map(i => i.product_id))]

    // Validar códigos de barras del matadero antes de crear lotes o modificar stock
    if (packageItems.length > 0) {
      const seenBarcodes = new Set()
      for (const item of packageItems) {
        for (const p of item.paquetes_list || []) {
          const code = p?.codigo_barras ? String(p.codigo_barras).trim() : ''
          if (!code) continue
          if (seenBarcodes.has(code)) {
            throw new Error(`El código de paquete «${code}» está repetido dentro de esta compra.`)
          }
          seenBarcodes.add(code)
        }
      }
      if (seenBarcodes.size > 0) {
        const { data: existingPkgs, error: pkgCheckErr } = await supabase
          .from('paquetes')
          .select('codigo_barras')
          .in('codigo_barras', [...seenBarcodes])
        if (pkgCheckErr) throw pkgCheckErr
        if (existingPkgs && existingPkgs.length > 0) {
          const dupList = existingPkgs.map(p => p.codigo_barras).slice(0, 3).join(', ')
          throw new Error(`Ya existe un paquete registrado con el código: ${dupList}.`)
        }
      }
    }

    // Precargar productos involucrados en 1 sola consulta
    const prodMap = new Map()
    if (productIds.length > 0) {
      const selectQuery = isMotoTech ? 'id, nombre, stock, precio' : 'id, nombre, stock, stock_granel, stock_empacado, precio'
      const { data: prods } = await supabase
        .from('productos')
        .select(selectQuery)
        .in('id', productIds)
      for (const p of prods || []) prodMap.set(p.id, { ...p })
    }

    // Actualizar costos de ítems en paquete (los ítems a granel/pieza actualizan costo en fn_apply_purchase_stock_delta o su fallback)
    const costByProduct = new Map()
    for (const i of packageItems) {
      if (Number(i.unit_cost) > 0) {
        costByProduct.set(i.product_id, Number(i.unit_cost))
      }
    }
    if (costByProduct.size > 0) {
      await Promise.all(
        [...costByProduct.entries()].map(async ([productId, costo]) => {
          try {
            await supabase
              .from('productos')
              .update({ costo })
              .eq('id', productId)
          } catch (cErr) {
            console.warn('⚠️ No se pudo actualizar el costo del producto:', cErr)
          }
        })
      )
    }

    // Crear lotes y paquetes individuales (exclusivo Carnicería)
    for (const item of packageItems) {
      const producto = prodMap.get(item.product_id)
      const precioVenta = Number(producto?.precio) > 0
        ? Number(producto.precio)
        : (Number(item.sale_price) > 0 ? Number(item.sale_price) : Number(item.unit_cost || 0))
      const loteCode = item.codigo_lote || `LOTE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`
      const cajaTag = item.codigo_caja || `COMPRA-${String(purchaseId).slice(0, 8)}`
      const pesoRecibido = Number(item.peso_caja || item.qty || 0)

      let lote = null
      try {
        lote = await crearLote({
          codigo_lote: loteCode,
          codigo_caja: cajaTag,
          producto_id: item.product_id,
          peso_recibido: pesoRecibido
        })
      } catch (loteErr) {
        console.warn('Advertencia al crear lote (posible duplicado de código):', loteErr.message)
      }

      const pkgs = item.paquetes_list || []
      if (pkgs.length === 0) {
        throw new Error(
          `El producto «${item.product_name || 'Sin nombre'}» está en formato Paquete/Caja sin paquetes definidos. Genera los paquetes o cámbialo a Granel (lbs).`
        )
      }

      const createdPackages = await Promise.all(
        pkgs.map(p =>
          crearPaquete({
            productoId: item.product_id,
            loteId: lote?.id || null,
            peso: Number(p.peso),
            precioPorUnidad: precioVenta,
            fechaEmpaque: p.fecha_empaque || new Date().toISOString(),
            fechaVencimiento: p.fecha_vencimiento || null,
            descontarGranel: false,
            codigoBarras: p.codigo_barras ? String(p.codigo_barras).trim() : null
          })
        )
      )

      // Guardar trazabilidad de lote y paquetes creados para permitir reversión segura a borrador
      const paqueteIds = createdPackages.map(p => p?.id).filter(Boolean)
      if (item.id) {
        try {
          await supabase
            .from('purchase_order_items')
            .update({
              codigo_lote: loteCode,
              paquetes_data: JSON.stringify({
                tipo_ingreso: item.tipo_ingreso || 'paquete',
                peso_caja: item.peso_caja || pesoRecibido || null,
                codigo_lote: loteCode,
                paquetes_list: item.paquetes_list || [],
                tax_rate: Number(item.tax_rate ?? 0) || 0,
                lote_id: lote?.id || null,
                paquete_ids: paqueteIds
              })
            })
            .eq('id', item.id)
        } catch (metaErr) {
          console.warn('No se pudo guardar trazabilidad de paquetes en purchase_order_items:', metaErr?.message || metaErr)
        }
      }
    }

    // Aplicar ingreso atómico de stock para ítems no paquete (agrupados por product_id)
    const aggregatedBulk = aggregateBulkPurchaseItems(bulkItems)
    await applyBulkStockDelta({
      supabase,
      purchaseId,
      aggregatedItems: aggregatedBulk,
      direction: 'in',
      motivoPrefix: 'Compra',
      isMotoTech
    })

    // Marcar compra como completada
    const completedTimestamp = customDate ? new Date(customDate).toISOString() : new Date().toISOString()
    const finalizePayload = {
      status: 'completed',
      completed_at: completedTimestamp,
      created_at: completedTimestamp
    }
    if (paymentOptions && typeof paymentOptions === 'object') {
      if (paymentOptions.payment_method !== undefined) {
        finalizePayload.payment_method = paymentOptions.payment_method
          ? String(paymentOptions.payment_method).trim()
          : 'transferencia'
      }
      if (paymentOptions.paid_from_cash !== undefined) {
        finalizePayload.paid_from_cash = Boolean(paymentOptions.paid_from_cash)
      }
    }

    return await mutatePurchaseOrderResilient(
      (payload) => supabase.from('purchase_orders').update(payload).eq('id', purchaseId).select().single(),
      finalizePayload
    )
  } catch (error) {
    console.error('Error finalizando compra:', error)
    throw error
  }
}

/**
 * Actualiza únicamente el costo unitario y total de los ítems ya registrados
 * en una compra completada, y actualiza `productos.costo` solo para esos
 * productos, sin tocar inventario, cantidades ni paquetes.
 */
export async function updateCompletedPurchaseCosts(purchaseId, editedItems = []) {
  const supabase = getActiveSupabase()

  const { data: order, error: orderErr } = await supabase
    .from('purchase_orders')
    .select('id, status')
    .eq('id', purchaseId)
    .single()
  if (orderErr) throw orderErr
  if (!order || order.status !== 'completed') {
    throw new Error('Solo se pueden ajustar costos desde esta opción en compras completadas.')
  }

  const { data: existingRows, error: itemsErr } = await supabase
    .from('purchase_order_items')
    .select('id, product_id, qty, unit_cost, line_total, paquetes_data')
    .eq('purchase_id', purchaseId)
  if (itemsErr) throw itemsErr

  const existingById = new Map((existingRows || []).map(r => [r.id, r]))
  const editedById = new Map(
    (editedItems || [])
      .filter(i => i?.id && existingById.has(i.id))
      .map(i => [i.id, i])
  )

  const latestCostByProduct = new Map()
  let newPurchaseTotal = 0
  let updatedItemsCount = 0

  for (const existing of existingRows || []) {
    const edited = editedById.get(existing.id)
    if (!edited) {
      newPurchaseTotal += Number(existing.line_total || 0)
      continue
    }

    let extra = {}
    if (existing.paquetes_data) {
      try {
        extra = typeof existing.paquetes_data === 'string' ? JSON.parse(existing.paquetes_data) : existing.paquetes_data
      } catch {
        extra = {}
      }
    }

    const qty = Number(existing.qty) || 0
    const unitCost = Math.max(0, Number(edited.unit_cost) || 0)
    const taxRate = Number(edited.tax_rate ?? extra.tax_rate ?? 0) || 0
    const lineTotal = round2(qty * unitCost * (1 + taxRate / 100))

    const { error: updItemErr } = await supabase
      .from('purchase_order_items')
      .update({
        unit_cost: unitCost,
        line_total: lineTotal
      })
      .eq('id', existing.id)
      .eq('purchase_id', purchaseId)
    if (updItemErr) throw updItemErr

    newPurchaseTotal += lineTotal
    updatedItemsCount += 1

    if (existing.product_id && unitCost > 0) {
      latestCostByProduct.set(existing.product_id, unitCost)
    }
  }

  const updatedOrder = await patchPurchase(purchaseId, {
    total: round2(newPurchaseTotal)
  })

  // Actualizar productos.costo exclusivamente para los productos de esta compra
  if (latestCostByProduct.size > 0) {
    await Promise.all(
      [...latestCostByProduct.entries()].map(async ([productId, costo]) => {
        const { error: prodErr } = await supabase
          .from('productos')
          .update({ costo })
          .eq('id', productId)
        if (prodErr) throw prodErr
      })
    )
  }

  return {
    order: updatedOrder,
    updatedItemsCount,
    updatedProductsCount: latestCostByProduct.size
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
  const { data: currentOrder, error: checkError } = await supabase
    .from('purchase_orders')
    .select('id, status')
    .eq('id', purchaseId)
    .single()
  if (checkError) throw checkError
  if (currentOrder?.status !== 'completed') {
    throw new Error('Solo se pueden revertir a borrador compras que estén completadas.')
  }

  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const selectQuery = isMotoTech ? 'id, nombre, stock' : 'id, nombre, stock, stock_granel, stock_empacado'
  const items = (await getPurchaseItems(purchaseId)).filter(i => i.product_id && Number(i.qty) > 0)
  const productIds = [...new Set(items.map(i => i.product_id))]

  const isPackageItem = (item) =>
    !isMotoTech && (item.tipo_ingreso === 'paquete' || (Array.isArray(item.paquetes_list) && item.paquetes_list.length > 0))

  const packageItems = items.filter(isPackageItem)
  const bulkItems = items.filter(item => !isPackageItem(item))

  // 1. Validar paquetes y lotes creados por esta compra antes de modificar inventario o estado
  let candidateLoteIds = []
  let matchedPackages = []

  if (packageItems.length > 0) {
    const loteIdSet = new Set(packageItems.map(i => i.lote_id).filter(Boolean))
    const pkgIdSet = new Set(packageItems.flatMap(i => (Array.isArray(i.paquete_ids) ? i.paquete_ids : [])).filter(Boolean))
    const pkgProductIds = new Set(packageItems.map(i => i.product_id))
    const codigoLotes = [...new Set(packageItems.map(i => i.codigo_lote).filter(Boolean))]
    const compraCajaTag = `COMPRA-${String(purchaseId).slice(0, 8)}`

    if (codigoLotes.length > 0) {
      const { data: lotsByCode, error: lotCodeErr } = await supabase
        .from('lotes')
        .select('id, producto_id')
        .in('codigo_lote', codigoLotes)
      if (lotCodeErr) throw lotCodeErr
      for (const l of lotsByCode || []) {
        if (pkgProductIds.has(l.producto_id)) loteIdSet.add(l.id)
      }
    }

    const { data: lotsByCaja, error: lotCajaErr } = await supabase
      .from('lotes')
      .select('id, producto_id')
      .eq('codigo_caja', compraCajaTag)
    if (lotCajaErr) throw lotCajaErr
    for (const l of lotsByCaja || []) {
      if (pkgProductIds.has(l.producto_id)) loteIdSet.add(l.id)
    }

    candidateLoteIds = [...loteIdSet]
    const candidatePkgIds = [...pkgIdSet]
    const pkgMap = new Map()

    if (candidatePkgIds.length > 0) {
      const { data: pkgsById, error: pkgsIdErr } = await supabase
        .from('paquetes')
        .select('id, producto_id, lote_id, sub_codigo, peso, estado')
        .in('id', candidatePkgIds)
      if (pkgsIdErr) throw pkgsIdErr
      for (const p of pkgsById || []) pkgMap.set(p.id, p)
    }

    if (candidateLoteIds.length > 0) {
      const { data: pkgsByLot, error: pkgsLotErr } = await supabase
        .from('paquetes')
        .select('id, producto_id, lote_id, sub_codigo, peso, estado')
        .in('lote_id', candidateLoteIds)
      if (pkgsLotErr) throw pkgsLotErr
      for (const p of pkgsByLot || []) pkgMap.set(p.id, p)
    }

    matchedPackages = [...pkgMap.values()]

    const blockedPackages = matchedPackages.filter(p => p.estado !== 'DISPONIBLE')
    if (blockedPackages.length > 0) {
      const detalle = blockedPackages.slice(0, 3).map(p => `${p.sub_codigo} (${p.estado})`).join(', ')
      throw new Error(
        `No se puede revertir la compra a borrador porque ${blockedPackages.length === 1 ? 'un paquete ya no está disponible' : `${blockedPackages.length} paquetes ya no están disponibles`}: ${detalle}.`
      )
    }

    if (matchedPackages.length > 0) {
      const matchedIds = matchedPackages.map(p => p.id)
      const { data: saleRefs, error: saleRefErr } = await supabase
        .from('sales_order_items')
        .select('package_id')
        .in('package_id', matchedIds)
      if (saleRefErr) throw saleRefErr
      if (saleRefs && saleRefs.length > 0) {
        throw new Error('No se puede revertir la compra a borrador porque uno o más paquetes están asociados a una venta.')
      }
    }
  }

  if (productIds.length > 0) {
    const { data: prods, error: prodsErr } = await supabase
      .from('productos')
      .select(selectQuery)
      .in('id', productIds)
    if (prodsErr) throw prodsErr

    const prodMap = new Map((prods || []).map(p => [p.id, { ...p }]))
    const movements = []

    // 2. Revertir paquetes y lotes DISPONIBLES creados por la compra y resincronizar stock_empacado
    if (matchedPackages.length > 0) {
      const pkgIds = matchedPackages.map(p => p.id)
      const { data: deletedPkgs, error: delPkgErr } = await supabase
        .from('paquetes')
        .delete()
        .in('id', pkgIds)
        .eq('estado', 'DISPONIBLE')
        .select('id')

      if (delPkgErr) throw delPkgErr
      if (!deletedPkgs || deletedPkgs.length < pkgIds.length) {
        throw new Error('No se pudieron eliminar todos los paquetes de la compra (verifica permisos o que sigan disponibles).')
      }

      if (candidateLoteIds.length > 0) {
        const { data: remainingLotPkgs } = await supabase
          .from('paquetes')
          .select('lote_id')
          .in('lote_id', candidateLoteIds)
        const stillUsedLotes = new Set((remainingLotPkgs || []).map(r => r.lote_id).filter(Boolean))
        const emptyLoteIds = candidateLoteIds.filter(id => !stillUsedLotes.has(id))
        if (emptyLoteIds.length > 0) {
          const { error: delLoteErr } = await supabase
            .from('lotes')
            .delete()
            .in('id', emptyLoteIds)
          if (delLoteErr) {
            console.warn('Advertencia al eliminar lotes vacíos en reversión:', delLoteErr.message)
          }
        }
      }

      const affectedPkgProdIds = [...new Set(matchedPackages.map(p => p.producto_id))]
      const { data: remainingAvailPkgs, error: remErr } = await supabase
        .from('paquetes')
        .select('producto_id, peso')
        .in('producto_id', affectedPkgProdIds)
        .eq('estado', 'DISPONIBLE')
      if (remErr) throw remErr

      const empacadoByProd = new Map()
      for (const p of remainingAvailPkgs || []) {
        empacadoByProd.set(
          p.producto_id,
          Math.round(((empacadoByProd.get(p.producto_id) || 0) + Number(p.peso || 0)) * 1000) / 1000
        )
      }

      for (const prodId of affectedPkgProdIds) {
        const producto = prodMap.get(prodId)
        if (!producto) continue
        const stockAnteriorTotal = Number(producto.stock || 0)
        const newEmpacado = empacadoByProd.get(prodId) || 0

        const { data: updatedProd, error: updErr } = await supabase
          .from('productos')
          .update({ stock_empacado: newEmpacado })
          .eq('id', prodId)
          .select('stock, stock_granel, stock_empacado')
          .single()
        if (updErr) throw updErr

        const stockNuevoTotal = Number(updatedProd?.stock ?? (Number(producto.stock_granel || 0) + newEmpacado))
        producto.stock_empacado = updatedProd?.stock_empacado ?? newEmpacado
        producto.stock_granel = updatedProd?.stock_granel ?? producto.stock_granel
        producto.stock = stockNuevoTotal

        const delta = Math.round((stockNuevoTotal - stockAnteriorTotal) * 1000) / 1000
        if (delta !== 0) {
          movements.push({
            producto_id: prodId,
            producto_nombre: producto.nombre,
            tipo: delta < 0 ? 'salida' : 'ajuste',
            cantidad: Math.abs(delta),
            stock_anterior: stockAnteriorTotal,
            stock_nuevo: stockNuevoTotal,
            motivo: `Reversión Compra (Paquetes) - Orden #${purchaseId}`
          })
        }
      }
    }

    // Limpiar IDs de lote/paquetes guardados en purchase_order_items para evitar referencias obsoletas
    for (const item of packageItems) {
      if (!item.id) continue
      try {
        await supabase
          .from('purchase_order_items')
          .update({
            paquetes_data: JSON.stringify({
              tipo_ingreso: item.tipo_ingreso || 'paquete',
              peso_caja: item.peso_caja || null,
              codigo_lote: item.codigo_lote || null,
              paquetes_list: item.paquetes_list || [],
              tax_rate: Number(item.tax_rate ?? 0) || 0
            })
          })
          .eq('id', item.id)
      } catch (_) {}
    }

    if (movements.length > 0) {
      try {
        await supabase.from('inventario_movimientos').insert(movements)
      } catch (movError) {
        console.warn('Error registrando movimientos de reversión de paquetes:', movError)
      }
    }

    // 3. Revertir ítems a granel / pieza (agrupados por product_id, vía RPC atómico o fallback)
    const aggregatedBulk = aggregateBulkPurchaseItems(bulkItems)
    await applyBulkStockDelta({
      supabase,
      purchaseId,
      aggregatedItems: aggregatedBulk,
      direction: 'out',
      motivoPrefix: 'Reversión Compra',
      isMotoTech
    })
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






