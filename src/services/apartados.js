import { getActiveSupabase } from '../lib/supabaseClient'

/**
 * Servicio para la gestión de Apartados y Abonos en JyG MotoTech (schema: mototech)
 */

export async function listApartados({ limit = 100, status = 'all', signal = null } = {}) {
  const supabase = getActiveSupabase()
  let query = supabase
    .from('apartados')
    .select(`
      *,
      items:apartados_items(*),
      abonos:apartados_abonos(*)
    `)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (status && status !== 'all') {
    query = query.eq('status', status)
  }
  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function getApartadoById(id) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase
    .from('apartados')
    .select(`
      *,
      items:apartados_items(*),
      abonos:apartados_abonos(*)
    `)
    .eq('id', id)
    .single()

  if (error) throw error
  return data
}

export function extractPlazos(apartado) {
  if (!apartado) return 3
  if (apartado.numero_plazos && Number(apartado.numero_plazos) > 0) {
    return Number(apartado.numero_plazos)
  }
  if (apartado.notas && typeof apartado.notas === 'string') {
    const match = apartado.notas.match(/\[PLAZOS:(\d+)\]/)
    if (match && match[1]) {
      return Number(match[1])
    }
  }
  if (typeof localStorage !== 'undefined' && apartado.id) {
    const stored = localStorage.getItem(`apt_plazos_${apartado.id}`)
    if (stored && Number(stored) > 0) {
      return Number(stored)
    }
  }
  return 3
}

export function cleanNotas(notas) {
  if (!notas || typeof notas !== 'string') return ''
  return notas.replace(/\[PLAZOS:\d+\]\s*/g, '').trim()
}

export async function crearApartado({
  customerId,
  customerName,
  customerPhone,
  fechaLimite,
  numeroPlazos = 3,
  notas,
  items,
  primaMonto = 0,
  paymentMethod = 'efectivo',
  amountReceived = 0,
  changeGiven = 0,
  fechaEmision = null
}) {
  const supabase = getActiveSupabase()
  const plazosTag = `[PLAZOS:${numeroPlazos || 3}]`
  const sanitizedNotas = cleanNotas(notas)
  const combinedNotas = sanitizedNotas ? `${plazosTag} ${sanitizedNotas}` : plazosTag

  const { data, error } = await supabase.rpc('fn_crear_apartado', {
    p_customer_id: customerId,
    p_customer_name: customerName,
    p_customer_phone: customerPhone,
    p_fecha_limite: fechaLimite,
    p_notas: combinedNotas,
    p_items: items,
    p_prima_monto: primaMonto,
    p_payment_method: paymentMethod,
    p_amount_received: amountReceived,
    p_change_given: changeGiven
  })

  if (error) throw error

  // Si se creó el apartado, actualizar numero_plazos y fecha de emisión si aplica
  if (data?.id) {
    data.numero_plazos = Number(numeroPlazos || 3)
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`apt_plazos_${data.id}`, String(numeroPlazos || 3))
    }

    const updateObj = { numero_plazos: Number(numeroPlazos || 3) }
    if (fechaEmision) {
      const fechaIso = new Date(fechaEmision.includes('T') ? fechaEmision : `${fechaEmision}T12:00:00`).toISOString()
      updateObj.created_at = fechaIso
      data.created_at = fechaIso

      // Si se creó abono de prima inicial, actualizar también su fecha
      try {
        await supabase
          .from('apartados_abonos')
          .update({ created_at: fechaIso })
          .eq('apartado_id', data.id)
          .eq('numero_abono', 1)
      } catch (e) {
        console.warn('Error actualizando fecha de emisión en abonos:', e)
      }
    }

    try {
      await supabase
        .from('apartados')
        .update(updateObj)
        .eq('id', data.id)
    } catch (e) {
      // Si falla por columna numero_plazos inexistente en base de datos, reintentar solo con created_at si aplica
      if (updateObj.created_at) {
        try {
          await supabase
            .from('apartados')
            .update({ created_at: updateObj.created_at })
            .eq('id', data.id)
        } catch (_) {}
      }
    }
  }

  return data
}

export async function registrarAbono({
  apartadoId,
  monto,
  paymentMethod = 'efectivo',
  amountReceived = 0,
  changeGiven = 0,
  notas = null,
  fechaAbono = null
}) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_registrar_abono', {
    p_apartado_id: apartadoId,
    p_monto: monto,
    p_payment_method: paymentMethod,
    p_amount_received: amountReceived,
    p_change_given: changeGiven,
    p_notas: notas
  })

  if (error) throw error

  // Si se especificó una fecha personalizada para el abono, actualizar el registro insertado
  if (fechaAbono && data?.abono?.id) {
    try {
      const fechaIso = new Date(fechaAbono.includes('T') ? fechaAbono : `${fechaAbono}T12:00:00`).toISOString()
      await supabase
        .from('apartados_abonos')
        .update({ created_at: fechaIso })
        .eq('id', data.abono.id)
      data.abono.created_at = fechaIso
    } catch (e) {
      console.warn('Error actualizando fecha del abono:', e)
    }
  }

  return data
}

// Helper compartido para aplicar ajustes de stock en lote (1 SELECT + updates paralelos + 1 INSERT masivo)
async function applyApartadoStockAdjustments(supabase, adjustments) {
  if (!adjustments.length) return
  const productIds = [...new Set(adjustments.map(a => a.productId).filter(Boolean))]
  if (!productIds.length) return

  const { data: prods } = await supabase
    .from('productos')
    .select('id, nombre, stock')
    .in('id', productIds)

  const prodMap = new Map((prods || []).map(p => [p.id, { ...p }]))
  const updates = []
  const movements = []

  for (const adj of adjustments) {
    const prod = prodMap.get(adj.productId)
    if (!prod) continue
    const stockAnterior = Number(prod.stock || 0)
    const stockNuevo = stockAnterior + adj.delta
    prod.stock = stockNuevo

    updates.push(supabase.from('productos').update({ stock: stockNuevo }).eq('id', prod.id))
    movements.push({
      producto_id: prod.id,
      producto_nombre: prod.nombre,
      tipo: adj.delta >= 0 ? 'entrada' : 'salida',
      cantidad: Math.abs(adj.delta),
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
      motivo: adj.motivo
    })
  }

  if (updates.length) await Promise.all(updates)
  if (movements.length) await supabase.from('inventario_movimientos').insert(movements)
}

export async function cancelarApartado(apartadoId, motivo = 'Cancelación / Devolución voluntaria') {
  const supabase = getActiveSupabase()

  // 1. Obtener datos completos del apartado con sus items
  const { data: apt, error: fetchErr } = await supabase
    .from('apartados')
    .select('*, items:apartados_items(*)')
    .eq('id', apartadoId)
    .single()

  if (fetchErr) throw fetchErr

  // 2. Si el apartado estaba en 'entregado', cancelar la venta asociada en sales_orders si existe
  if (apt.status === 'entregado') {
    try {
      let cancelledByApartadoId = false
      const { data: cancelledRows, error: byIdErr } = await supabase
        .from('sales_orders')
        .update({ status: 'cancelled' })
        .eq('apartado_id', apartadoId)
        .eq('status', 'paid')
        .select('id')

      if (!byIdErr && cancelledRows?.length > 0) {
        cancelledByApartadoId = true
      }

      if (!cancelledByApartadoId && apt.codigo_apartado) {
        await supabase
          .from('sales_orders')
          .update({ status: 'cancelled' })
          .ilike('customer_name', `%${apt.codigo_apartado}%`)
          .eq('status', 'paid')
      }
    } catch (soErr) {
      console.warn('Advertencia al cancelar venta asociada en sales_orders:', soErr)
    }
  }

  // 3. Reincorporar stock en lote
  if (apt.items?.length > 0) {
    try {
      const adjustments = apt.items
        .filter(item => item.product_id)
        .map(item => ({
          productId: item.product_id,
          delta: Number(item.qty || 1),
          motivo: `Devolución / Reintegro de Apartado ${apt.status === 'entregado' ? '(Entregado) ' : ''}#${apt.codigo_apartado || ''} - ${motivo}`
        }))
      await applyApartadoStockAdjustments(supabase, adjustments)
    } catch (stockErr) {
      console.warn('Error al reincorporar stock del apartado:', stockErr)
    }
  }

  // 4. Actualizar estado del apartado a cancelado dejando total_abonado y saldo_pendiente en 0 (el monto reembolsado queda auditado en notas)
  const { data: updatedApt, error: updateErr } = await supabase
    .from('apartados')
    .update({
      status: 'cancelado',
      total_abonado: 0,
      saldo_pendiente: 0,
      notas: `${apt.notas ? apt.notas + ' | ' : ''}Devolución completa (${apt.status === 'entregado' ? 'Previamente Entregado' : 'Sin Entrega'}): ${motivo} (Reembolso: C$ ${apt.total_abonado || 0})`,
      updated_at: new Date().toISOString()
    })
    .eq('id', apartadoId)
    .select()
    .single()

  if (updateErr) throw updateErr
  return updatedApt
}

export async function marcarEntregado(apartadoId) {
  const supabase = getActiveSupabase()

  // 1. Obtener datos completos del apartado con sus items
  const { data: apt, error: aptErr } = await supabase
    .from('apartados')
    .select('*, items:apartados_items(*)')
    .eq('id', apartadoId)
    .single()

  if (aptErr) throw aptErr

  // 2. Actualizar estado del apartado a 'entregado'
  const { data: updatedApt, error } = await supabase
    .from('apartados')
    .update({ 
      status: 'entregado', 
      saldo_pendiente: 0,
      total_abonado: apt.total,
      entregado_at: new Date().toISOString() 
    })
    .eq('id', apartadoId)
    .select()
    .single()

  if (error) throw error

  // 3. Registrar como Venta Facturada en sales_orders si aún no está registrada
  try {
    const { data: lastInvRow } = await supabase
      .from('sales_orders')
      .select('invoice_number')
      .not('invoice_number', 'is', null)
      .order('invoice_number', { ascending: false })
      .limit(1)
      .maybeSingle()

    const nextInvoiceNumber = Number(lastInvRow?.invoice_number || 0) + 1

    const salePayload = {
      invoice_number: nextInvoiceNumber,
      customer_id: apt.customer_id || null,
      customer_name: `${apt.customer_name} (Apartado ${apt.codigo_apartado || 'AP'})`,
      status: 'paid',
      subtotal: Number(apt.total || 0),
      discount: 0,
      tax: 0,
      total: Number(apt.total || 0),
      paid_at: new Date().toISOString(),
      apartado_id: apt.id,
      notes: `Venta generada por entrega de apartado ${apt.codigo_apartado || apt.id}`
    }

    let { data: saleOrder, error: saleErr } = await supabase
      .from('sales_orders')
      .insert(salePayload)
      .select()
      .single()

    // Fallback resiliente si apartado_id (o notes) aún no existen en mototech.sales_orders
    if (saleErr && (saleErr.code === 'PGRST204' || saleErr.code === '42703')) {
      const msg = `${saleErr.message || ''} ${saleErr.details || ''} ${saleErr.hint || ''}`
      const fallbackPayload = { ...salePayload }
      if (/apartado_id/i.test(msg)) delete fallbackPayload.apartado_id
      if (/notes/i.test(msg)) delete fallbackPayload.notes
      if (Object.keys(fallbackPayload).length === Object.keys(salePayload).length) {
        delete fallbackPayload.apartado_id
      }
      ;({ data: saleOrder, error: saleErr } = await supabase
        .from('sales_orders')
        .insert(fallbackPayload)
        .select()
        .single())
    }

    if (!saleErr && saleOrder && apt.items?.length > 0) {
      const orderItems = apt.items.map(item => ({
        order_id: saleOrder.id,
        product_id: item.product_id || null,
        product_name: item.product_name,
        qty: Number(item.qty || 1),
        unit_price: Number(item.unit_price || 0),
        discount: 0,
        tax_rate: 0,
        line_total: Number(item.line_total || 0)
      }))

      await supabase.from('sales_order_items').insert(orderItems)
    }
  } catch (saleError) {
    console.warn('Advertencia al registrar venta de apartado en sales_orders:', saleError)
  }

  return updatedApt
}

export async function actualizarApartado({
  apartadoId,
  customerName,
  customerPhone,
  fechaLimite,
  numeroPlazos = 3,
  notas,
  items,
  fechaEmision = null
}) {
  const supabase = getActiveSupabase()

  // 1. Obtener apartado actual con sus items
  const { data: aptActual, error: fetchErr } = await supabase
    .from('apartados')
    .select('*, items:apartados_items(*)')
    .eq('id', apartadoId)
    .single()

  if (fetchErr) throw fetchErr

  const oldItems = aptActual.items || []

  // 2. Gestionar ajuste de inventario para cascos/accesorios en lote
  const adjustments = []
  for (const oldIt of oldItems) {
    if (!oldIt.product_id) continue
    const matchingNew = items.find(n => n.product_id === oldIt.product_id)
    if (!matchingNew) {
      adjustments.push({
        productId: oldIt.product_id,
        delta: Number(oldIt.qty || 0),
        motivo: `Devolución a stock por modificación de Apartado #${aptActual.codigo_apartado}`
      })
    } else if (Number(matchingNew.qty) < Number(oldIt.qty)) {
      const diff = Number(oldIt.qty) - Number(matchingNew.qty)
      adjustments.push({
        productId: oldIt.product_id,
        delta: diff,
        motivo: `Devolución de ${diff} unid. por modificación de Apartado #${aptActual.codigo_apartado}`
      })
    }
  }

  for (const newIt of items) {
    if (!newIt.product_id) continue
    const matchingOld = oldItems.find(o => o.product_id === newIt.product_id)
    if (!matchingOld) {
      adjustments.push({
        productId: newIt.product_id,
        delta: -Number(newIt.qty || 0),
        motivo: `Reserva por adición a Apartado #${aptActual.codigo_apartado}`
      })
    } else if (Number(newIt.qty) > Number(matchingOld.qty)) {
      const diff = Number(newIt.qty) - Number(matchingOld.qty)
      adjustments.push({
        productId: newIt.product_id,
        delta: -diff,
        motivo: `Reserva adicional de ${diff} unid. en Apartado #${aptActual.codigo_apartado}`
      })
    }
  }

  await applyApartadoStockAdjustments(supabase, adjustments)

  // 3. Reemplazar items en apartados_items
  await supabase.from('apartados_items').delete().eq('apartado_id', apartadoId)

  const itemsToInsert = items.map(i => ({
    apartado_id: apartadoId,
    product_id: i.product_id || null,
    product_name: i.product_name,
    qty: Number(i.qty || 1),
    unit_price: Number(i.unit_price || 0),
    line_total: Number(i.qty || 1) * Number(i.unit_price || 0)
  }))

  const { error: insErr } = await supabase.from('apartados_items').insert(itemsToInsert)
  if (insErr) throw insErr

  // 4. Recalcular total y saldos
  const newTotal = itemsToInsert.reduce((sum, it) => sum + it.line_total, 0)
  const totalAbonado = Number(aptActual.total_abonado || 0)
  const newSaldoPendiente = Math.max(0, newTotal - totalAbonado)

  let newStatus = aptActual.status
  if (newStatus === 'activo' && newSaldoPendiente <= 0 && newTotal > 0) {
    newStatus = 'liquidado'
  } else if (newStatus === 'liquidado' && newSaldoPendiente > 0) {
    newStatus = 'activo'
  }

  // 5. Actualizar encabezado del apartado
  const plazosTag = `[PLAZOS:${numeroPlazos || 3}]`
  const sanitizedNotas = cleanNotas(notas)
  const combinedNotas = sanitizedNotas ? `${plazosTag} ${sanitizedNotas}` : plazosTag

  const updatePayload = {
    customer_name: customerName,
    customer_phone: customerPhone,
    fecha_limite: fechaLimite,
    notas: combinedNotas,
    total: newTotal,
    saldo_pendiente: newSaldoPendiente,
    status: newStatus,
    numero_plazos: Number(numeroPlazos || 3),
    updated_at: new Date().toISOString()
  }

  if (fechaEmision) {
    updatePayload.created_at = new Date(fechaEmision.includes('T') ? fechaEmision : `${fechaEmision}T12:00:00`).toISOString()
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`apt_plazos_${apartadoId}`, String(numeroPlazos || 3))
  }

  let updatedApt = null
  try {
    const { data: resData, error: updErr } = await supabase
      .from('apartados')
      .update(updatePayload)
      .eq('id', apartadoId)
      .select('*, items:apartados_items(*), abonos:apartados_abonos(*)')
      .single()

    if (updErr) throw updErr
    updatedApt = resData
  } catch (updErr) {
    // Si la columna numero_plazos aún no existe en base de datos, reintentar sin ese campo
    delete updatePayload.numero_plazos
    const { data: resFallback, error: fallbackErr } = await supabase
      .from('apartados')
      .update(updatePayload)
      .eq('id', apartadoId)
      .select('*, items:apartados_items(*), abonos:apartados_abonos(*)')
      .single()

    if (fallbackErr) throw fallbackErr
    updatedApt = resFallback
  }

  if (updatedApt) {
    updatedApt.numero_plazos = Number(numeroPlazos || 3)
  }

  return updatedApt
}
