import { getActiveSupabase } from '../lib/supabaseClient'
import { registrarMovimiento } from './inventarioMovimientos'

export async function listOffers(options = {}) {
  const supabase = getActiveSupabase()
  const {
    limit = 50,
    offset = 0,
    statuses = null,
    search = '',
    withCount = false,
    signal = null
  } = typeof options === 'number' ? { limit: options } : options

  let query = supabase
    .from('sales_orders')
    .select('*', withCount ? { count: 'exact' } : undefined)

  if (Array.isArray(statuses) && statuses.length > 0) {
    query = query.in('status', statuses)
  }

  if (search && search.trim()) {
    const s = search.trim().replace(/"/g, '')
    const num = Number(s)
    if (!Number.isNaN(num) && Number.isInteger(num) && s === String(num)) {
      query = query.or(`customer_name.ilike."%${s}%",invoice_number.eq.${num}`)
    } else {
      query = query.ilike('customer_name', `%${s}%`)
    }
  }

  query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1)
  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error, count } = await query
  if (error) throw error
  if (withCount) {
    return { data: data || [], total: count ?? (data?.length || 0) }
  }
  return data || []
}

export async function getOrderItems(orderId) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.from('sales_order_items').select('*').eq('order_id', orderId)
  if (error) throw error
  return data || []
}

export async function createDraftOrder() {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.from('sales_orders').insert({ status: 'draft' }).select().single()
  if (error) throw error
  return data
}

export async function upsertItems(items) {
  const supabase = getActiveSupabase()
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')

  const clean = items.map(i => {
    const itemData = {
      order_id: i.order_id,
      product_id: i.product_id,
      product_name: i.product_name,
      qty: i.qty,
      unit_price: i.unit_price,
      discount: i.discount || 0,
      tax_rate: i.tax_rate || 0,
      line_total: i.line_total
    }
    if (i.id) itemData.id = i.id;
    // Solo enviar package_id en el esquema carnicería / public
    if (!isMotoTech) {
      itemData.package_id = i.package_id || null
    }
    return itemData
  })

  const { data, error } = await supabase.from('sales_order_items').upsert(clean).select()
  if (error) throw error
  return data
}

export async function patchOrder(orderId, patch) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.from('sales_orders').update(patch).eq('id', orderId).select().single()
  if (error) throw error
  return data
}

export async function searchProducts(q, limit = 8) {
  const supabase = getActiveSupabase()
  const s = (q || '').trim().replace(/"/g, '')
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const selectCols = isMotoTech
    ? 'id,nombre,codigo,codigo_barra,precio,stock,unidad_medida,tipo_venta'
    : 'id,nombre,codigo,precio,stock,stock_granel,stock_empacado,unidad_medida,tipo_venta'

  let query = supabase.from('productos').select(selectCols)
  if (s) {
    const orFilters = isMotoTech
      ? `nombre.ilike."%${s}%",codigo.ilike."%${s}%",codigo_barra.ilike."%${s}%"`
      : `nombre.ilike."%${s}%",codigo.ilike."%${s}%"`
    query = query.or(orFilters)
  }

  const { data, error } = await query.limit(limit)
  if (error) throw error
  return data || []
}

export async function getProductsStockMap(productIds = []) {
  const ids = [...new Set((productIds || []).filter(Boolean))]
  if (ids.length === 0) return new Map()
  const supabase = getActiveSupabase()
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const selectCols = isMotoTech ? 'id,stock,unidad_medida,tipo_venta' : 'id,stock,stock_granel,unidad_medida,tipo_venta'
  const { data, error } = await supabase.from('productos').select(selectCols).in('id', ids)
  if (error) throw error
  return new Map((data || []).map(p => [p.id, p]))
}

export async function deleteItem(itemId) {
  const supabase = getActiveSupabase()
  const { error } = await supabase.from('sales_order_items').delete().eq('id', itemId)
  if (error) throw error
}

export async function deleteOrderItemsNotInList(orderId, activeItemIds = []) {
  const supabase = getActiveSupabase()
  if (!activeItemIds || activeItemIds.length === 0) {
    const { error } = await supabase.from('sales_order_items').delete().eq('order_id', orderId)
    if (error) throw error
    return
  }
  const { error } = await supabase
    .from('sales_order_items')
    .delete()
    .eq('order_id', orderId)
    .not('id', 'in', `(${activeItemIds.map(id => `"${id}"`).join(',')})`)
  if (error) throw error
}

export async function deleteOrder(orderId) {
  const supabase = getActiveSupabase()
  // Primero eliminar los ítems asociados a la oferta
  const { error: itemsErr } = await supabase.from('sales_order_items').delete().eq('order_id', orderId)
  if (itemsErr) throw itemsErr

  const { data, error } = await supabase.from('sales_orders').delete().eq('id', orderId).select()
  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('No se pudo eliminar la oferta (verifique sus permisos).')
  }
}

export async function finalizeOrder(orderId) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_finalize_order', { p_order_id: orderId })
  if (error) throw error
  return data
}

export async function cancelOrder(orderId) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_cancel_order', { p_order_id: orderId })
  if (error) throw error
  return data
}


