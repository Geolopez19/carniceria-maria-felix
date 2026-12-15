import { getActiveSupabase } from '../lib/supabaseClient'
import { registrarMovimiento } from './inventarioMovimientos'

export async function getProductos({
  search = '',
  orderBy = 'created_at',
  ascending = false,
  limit = null,
  offset = 0,
  categoria = null,
  fields = '*',
  withCount = true,
  signal = null
} = {}) {
  const supabase = getActiveSupabase()
  let query = supabase
    .from('productos')
    .select(fields, withCount ? { count: 'exact' } : undefined)

  if (search && search.trim()) {
    const s = search.trim().replace(/"/g, '')
    query = query.or(`nombre.ilike."%${s}%",codigo.ilike."%${s}%"`)
  }

  if (categoria) {
    query = query.eq('categoria', categoria)
  }

  query = query.order(orderBy, { ascending })

  if (limit) {
    query = query.range(offset, offset + limit - 1)
  }

  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error, count } = await query

  if (error) {
    if (error.name !== 'AbortError' && !String(error.message).includes('AbortError')) {
      console.error('❌ Error al obtener productos:', error.message)
    }
    throw error
  }

  return {
    data: data || [],
    total: count ?? (data?.length || 0)
  }
}

export async function getInventarioResumen(lowStockThreshold = 10, signal = null) {
  const supabase = getActiveSupabase()
  let query = supabase
    .from('productos')
    .select('categoria, stock, precio, costo', { count: 'exact' })

  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error, count } = await query

  if (error) {
    console.error('❌ Error al obtener métricas de inventario:', error.message)
    throw error
  }

  const rows = data || []
  let rawStock = 0
  let valorTotal = 0
  let inversionTotal = 0
  let bajoStock = 0
  const categoriasSet = new Set()

  for (const p of rows) {
    const stock = Number(p.stock || 0)
    rawStock += stock
    valorTotal += Number(p.precio || 0) * stock
    inversionTotal += Number(p.costo || 0) * stock
    if (stock < lowStockThreshold) bajoStock += 1
    if (p.categoria) categoriasSet.add(p.categoria)
  }

  return {
    totalProductos: count ?? rows.length,
    stockTotal: Math.round(rawStock * 100) / 100,
    valorTotal,
    inversionTotal,
    gananciaProyectada: valorTotal - inversionTotal,
    bajoStock,
    categorias: Array.from(categoriasSet).sort()
  }
}

export async function addProducto(producto) {
  if (!producto.nombre) throw new Error('El producto debe tener nombre')

  const supabase = getActiveSupabase()
  const stockInicial = producto.stock ? Number(producto.stock) : 0
  
  const payload = {
    nombre: producto.nombre.trim(),
    codigo: producto.codigo?.trim() || null,
    categoria: producto.categoria?.trim() || null,
    unidad_medida: producto.unidad_medida || 'lbs',
    tipo_venta: producto.tipo_venta || 'UNIDAD',
    precio: producto.precio ? Number(producto.precio) : 0,
    costo: producto.costo !== undefined && producto.costo !== null ? Number(producto.costo) : 0,
    descripcion: producto.descripcion?.trim() || null
  }

  // Atributos exclusivos de mototech (no enviar en esquema carniceria/public para evitar error PGRST204)
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  if (isMotoTech) {
    if (producto.marca !== undefined) payload.marca = producto.marca?.trim() || null
    if (producto.modelo !== undefined) payload.modelo = producto.modelo?.trim() || null
    if (producto.talla !== undefined) payload.talla = producto.talla?.trim() || null
    if (producto.color !== undefined) payload.color = producto.color?.trim() || null
    if (producto.codigo_barra !== undefined) payload.codigo_barra = producto.codigo_barra?.trim() || null
    if (producto.costo !== undefined) payload.costo = Number(producto.costo || 0)
    if (producto.precio_taller !== undefined) payload.precio_taller = Number(producto.precio_taller || 0)
  }
  if (producto.stock !== undefined) payload.stock = stockInicial
  if (!isMotoTech) {
    if (producto.stock_granel !== undefined) payload.stock_granel = stockInicial
    if (producto.stock_empacado !== undefined) payload.stock_empacado = 0
  }

  const { data, error } = await supabase
    .from('productos')
    .insert([payload])
    .select()

  if (error) {
    console.error('❌ Error al agregar producto:', error.message)
    throw error
  }

  const productoCreado = data?.[0]

  if (productoCreado && stockInicial > 0) {
    try {
      await registrarMovimiento({
        producto_id: productoCreado.id,
        producto_nombre: productoCreado.nombre,
        tipo: 'entrada',
        cantidad: stockInicial,
        stock_anterior: 0,
        stock_nuevo: stockInicial,
        motivo: 'Ingreso inicial'
      })
    } catch (err) {
      console.warn('⚠️ No se pudo registrar el movimiento:', err)
    }
  }

  return productoCreado
}

export async function updateProducto(id, producto) {
  if (!id) throw new Error('ID no válido para actualización')

  const supabase = getActiveSupabase()
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech')
  const selectFields = isMotoTech ? 'stock, nombre' : 'stock, stock_granel, stock_empacado, nombre'

  const { data: productoAnterior } = await supabase
    .from('productos')
    .select(selectFields)
    .eq('id', id)
    .single()

  const stockAnterior = productoAnterior?.stock || 0
  const stockGranelAnterior = productoAnterior?.stock_granel || 0
  const stockEmpacadoAnterior = productoAnterior?.stock_empacado || 0

  const stockGranelNuevo = producto.stock_granel !== undefined ? Number(producto.stock_granel) : (producto.stock !== undefined ? Number(producto.stock) : stockGranelAnterior)
  const stockEmpacadoNuevo = producto.stock_empacado !== undefined ? Number(producto.stock_empacado) : stockEmpacadoAnterior

  const stockNuevoTotal = isMotoTech 
    ? (producto.stock !== undefined ? Number(producto.stock) : stockAnterior)
    : (stockGranelNuevo + stockEmpacadoNuevo)
  
  // Redondear a 4 decimales para prevenir imprecisiones de coma flotante de JS (e.g. 4.44089e-16)
  const stockNuevoTotalRedondeado = Math.round(stockNuevoTotal * 10000) / 10000
  const stockAnteriorRedondeado = Math.round(stockAnterior * 10000) / 10000
  const diferencia = Math.round((stockNuevoTotalRedondeado - stockAnteriorRedondeado) * 10000) / 10000

  const payload = {
    nombre: producto.nombre?.trim(),
    codigo: producto.codigo?.trim() || null,
    categoria: producto.categoria?.trim(),
    unidad_medida: producto.unidad_medida || 'lbs',
    tipo_venta: producto.tipo_venta || 'UNIDAD',
    precio: producto.precio ? Number(producto.precio) : 0,
    costo: producto.costo !== undefined && producto.costo !== null ? Number(producto.costo) : 0,
    descripcion: producto.descripcion?.trim() || null
  }

  if (producto.stock !== undefined) payload.stock = Number(producto.stock)

  if (!isMotoTech) {
    payload.stock_granel = stockGranelNuevo
    payload.stock_empacado = stockEmpacadoNuevo
  } else {
    if (producto.marca !== undefined) payload.marca = producto.marca?.trim() || null
    if (producto.modelo !== undefined) payload.modelo = producto.modelo?.trim() || null
    if (producto.talla !== undefined) payload.talla = producto.talla?.trim() || null
    if (producto.color !== undefined) payload.color = producto.color?.trim() || null
    if (producto.codigo_barra !== undefined) payload.codigo_barra = producto.codigo_barra?.trim() || null
    if (producto.costo !== undefined) payload.costo = Number(producto.costo || 0)
    if (producto.precio_taller !== undefined) payload.precio_taller = Number(producto.precio_taller || 0)
  }

  const { data, error } = await supabase
    .from('productos')
    .update(payload)
    .eq('id', id)
    .select()

  if (error) {
    console.error('❌ Error al actualizar producto:', error.message)
    throw error
  }

  const productoActualizado = data?.[0]

  if (Math.abs(diferencia) > 0.0001 && productoActualizado) {
    try {
      await registrarMovimiento({
        producto_id: id,
        producto_nombre: productoActualizado.nombre,
        tipo: diferencia > 0 ? 'entrada' : 'salida',
        cantidad: Math.round(Math.abs(diferencia) * 10000) / 10000,
        stock_anterior: stockAnterior,
        stock_nuevo: productoActualizado.stock || stockNuevoTotal,
        motivo: diferencia > 0 ? 'Ajuste de inventario (entrada)' : 'Ajuste de inventario (salida)'
      })
    } catch (err) {
      console.warn('⚠️ No se pudo registrar el movimiento:', err)
    }
  }

  return productoActualizado
}

export async function deleteProducto(id) {
  if (!id) throw new Error('ID no válido para eliminación')

  const supabase = getActiveSupabase()
  const { data: producto } = await supabase
    .from('productos')
    .select('id, nombre, stock')
    .eq('id', id)
    .single()

  const { data: deletedData, error, count } = await supabase
    .from('productos')
    .delete({ count: 'exact' })
    .eq('id', id)
    .select()

  if (error) {
    console.error('❌ Error al eliminar producto:', error.message)
    throw error
  }

  if (!deletedData || deletedData.length === 0) {
    throw new Error('No tienes permisos para eliminar este producto o el producto no existe.')
  }

  if (producto && producto.stock > 0) {
    try {
      await registrarMovimiento({
        producto_id: id,
        producto_nombre: producto.nombre,
        tipo: 'salida',
        cantidad: producto.stock,
        stock_anterior: producto.stock,
        stock_nuevo: 0,
        motivo: 'Producto eliminado'
      })
    } catch (err) {
      console.warn('⚠️ No se pudo registrar el movimiento:', err)
    }
  }

  return true
}

export async function getProductoByCodigo(codigo) {
  if (!codigo) return null
  const supabase = getActiveSupabase()
  const cleanCode = codigo.trim()
  const { data, error } = await supabase
    .from('productos')
    .select('*')
    .eq('codigo', cleanCode)
    .maybeSingle()

  if (error) {
    console.error('Error buscando producto por código:', error.message)
    throw error
  }
  return data
}

