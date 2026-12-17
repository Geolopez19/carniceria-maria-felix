import { getActiveSupabase } from '../lib/supabaseClient'
import { registrarMovimiento } from './inventarioMovimientos'

export function cleanProductText(value) {
  if (value === undefined || value === null) return null
  const normalized = String(value).trim().replace(/\s+/g, ' ')
  return normalized.length > 0 ? normalized : null
}

export function normalizeComparableText(value) {
  const cleaned = cleanProductText(value)
  if (!cleaned) return ''
  return cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function escapeIlikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&')
}

function buildAccentTolerantTokenPattern(text) {
  const cleaned = cleanProductText(text)?.normalize('NFC')
  if (!cleaned) return null
  const tokens = cleaned.split(' ').filter(Boolean)
  if (tokens.length === 0) return null

  const longest = tokens.reduce((best, cur) => (cur.length > best.length ? cur : best), '')
  if (longest.length < 3) return null

  // En Postgres ILIKE, '_' sustituye vocales acentuadas/ñ para capturar variantes con o sin tilde
  const pattern = longest
    .split('')
    .map((ch) => (/[aeiouáéíóúüñ]/i.test(ch) ? '_' : escapeIlikePattern(ch)))
    .join('')

  const literalChars = pattern.replace(/_/g, '')
  return literalChars.length >= 2 ? `%${pattern}%` : null
}

function isMotoTechCompany() {
  return localStorage.getItem('active_company_id') === 'mototech'
}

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

  const cleanedSearch = cleanProductText(search)
  if (cleanedSearch) {
    const s = cleanedSearch.replace(/"/g, '')
    if (isMotoTechCompany()) {
      query = query.or(
        `nombre.ilike."%${s}%",codigo.ilike."%${s}%",codigo_barra.ilike."%${s}%",marca.ilike."%${s}%",modelo.ilike."%${s}%"`
      )
    } else {
      query = query.or(`nombre.ilike."%${s}%",codigo.ilike."%${s}%"`)
    }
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

function normalizeTipoVenta(value) {
  const cleaned = cleanProductText(value)
  return cleaned ? cleaned.toUpperCase() : 'UNIDAD'
}

function isServicioTipoVenta(value) {
  return normalizeTipoVenta(value) === 'SERVICIO'
}

export async function getInventarioResumen(lowStockThreshold = 10, signal = null) {
  const supabase = getActiveSupabase()
  let query = supabase
    .from('productos')
    .select('categoria, stock, precio, costo, tipo_venta', { count: 'exact' })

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
    const isServicio = isServicioTipoVenta(p.tipo_venta)
    const stock = isServicio ? 0 : Number(p.stock || 0)
    rawStock += stock
    valorTotal += Number(p.precio || 0) * stock
    inversionTotal += Number(p.costo || 0) * stock
    if (!isServicio && stock < lowStockThreshold) bajoStock += 1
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

function buildNormalizedProductFields(producto, isMotoTech, { isUpdate = false } = {}) {
  const fields = {
    codigo: cleanProductText(producto.codigo),
    categoria: cleanProductText(producto.categoria),
    unidad_medida: producto.unidad_medida || 'lbs',
    precio: producto.precio ? Number(producto.precio) : 0,
    costo: producto.costo !== undefined && producto.costo !== null ? Number(producto.costo) : 0,
    descripcion: cleanProductText(producto.descripcion)
  }

  if (!isUpdate || producto.tipo_venta !== undefined) {
    fields.tipo_venta = normalizeTipoVenta(producto.tipo_venta)
  }

  if (!isUpdate || producto.nombre !== undefined) {
    const cleanNombre = cleanProductText(producto.nombre)
    if (!cleanNombre) throw new Error('El producto debe tener nombre')
    fields.nombre = cleanNombre
  }

  if (isMotoTech) {
    if (producto.marca !== undefined) fields.marca = cleanProductText(producto.marca)
    if (producto.modelo !== undefined) fields.modelo = cleanProductText(producto.modelo)
    if (producto.talla !== undefined) fields.talla = cleanProductText(producto.talla)
    if (producto.color !== undefined) fields.color = cleanProductText(producto.color)
    if (producto.codigo_barra !== undefined) fields.codigo_barra = cleanProductText(producto.codigo_barra)
    if (producto.costo !== undefined) fields.costo = Number(producto.costo || 0)
    if (producto.precio_taller !== undefined) fields.precio_taller = Number(producto.precio_taller || 0)
  }

  return fields
}

export async function addProducto(producto) {
  const supabase = getActiveSupabase()
  const isMotoTech = isMotoTechCompany()

  const payload = buildNormalizedProductFields(producto, isMotoTech)
  const isServicio = isServicioTipoVenta(payload.tipo_venta)
  const stockInicial = isServicio ? 0 : Number(producto.stock || 0)

  payload.stock = stockInicial
  if (!isMotoTech) {
    payload.stock_granel = stockInicial
    payload.stock_empacado = 0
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
  const isMotoTech = isMotoTechCompany()
  const selectFields = isMotoTech
    ? 'stock, nombre, tipo_venta'
    : 'stock, stock_granel, stock_empacado, nombre, tipo_venta'

  const { data: productoAnterior } = await supabase
    .from('productos')
    .select(selectFields)
    .eq('id', id)
    .single()

  const payload = buildNormalizedProductFields(producto, isMotoTech, { isUpdate: true })
  const effectiveTipoVenta = payload.tipo_venta ?? normalizeTipoVenta(productoAnterior?.tipo_venta)
  const isServicio = isServicioTipoVenta(effectiveTipoVenta)

  const stockAnterior = Number(productoAnterior?.stock || 0)
  const stockGranelAnterior = Number(productoAnterior?.stock_granel || 0)
  const stockEmpacadoAnterior = Number(productoAnterior?.stock_empacado || 0)

  let stockNuevoTotal = 0
  if (isServicio) {
    payload.stock = 0
    if (!isMotoTech) {
      payload.stock_granel = 0
      payload.stock_empacado = 0
    }
  } else {
    const stockGranelNuevo = producto.stock_granel !== undefined ? Number(producto.stock_granel) : (producto.stock !== undefined ? Number(producto.stock) : stockGranelAnterior)
    const stockEmpacadoNuevo = producto.stock_empacado !== undefined ? Number(producto.stock_empacado) : stockEmpacadoAnterior

    stockNuevoTotal = isMotoTech
      ? (producto.stock !== undefined ? Number(producto.stock) : stockAnterior)
      : (stockGranelNuevo + stockEmpacadoNuevo)

    if (producto.stock !== undefined) payload.stock = Number(producto.stock)

    if (!isMotoTech) {
      payload.stock_granel = stockGranelNuevo
      payload.stock_empacado = stockEmpacadoNuevo
    }
  }

  // Redondear a 4 decimales para prevenir imprecisiones de coma flotante de JS (e.g. 4.44089e-16)
  const stockNuevoTotalRedondeado = Math.round(stockNuevoTotal * 10000) / 10000
  const stockAnteriorRedondeado = Math.round(stockAnterior * 10000) / 10000
  const diferencia = Math.round((stockNuevoTotalRedondeado - stockAnteriorRedondeado) * 10000) / 10000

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
        stock_nuevo: productoActualizado.stock ?? stockNuevoTotal,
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

  const { data: deletedData, error } = await supabase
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
  const cleanCode = cleanProductText(codigo)
  if (!cleanCode) return null

  const supabase = getActiveSupabase()
  const esc = escapeIlikePattern(cleanCode).replace(/"/g, '')
  let query = supabase.from('productos').select('*')

  if (isMotoTechCompany()) {
    query = query.or(`codigo.ilike."${esc}",codigo_barra.ilike."${esc}"`)
  } else {
    query = query.ilike('codigo', esc)
  }

  const { data, error } = await query.limit(1)

  if (error) {
    console.error('Error buscando producto por código:', error.message)
    throw error
  }
  return data?.[0] || null
}

export async function findDuplicateProducto({
  nombre,
  codigo,
  codigo_barra,
  marca,
  modelo,
  talla,
  color,
  excludeId = null
} = {}) {
  const supabase = getActiveSupabase()
  const isMotoTech = isMotoTechCompany()
  const selectFields = isMotoTech
    ? 'id, nombre, codigo, codigo_barra, marca, modelo, talla, color, stock, unidad_medida, precio'
    : 'id, nombre, codigo, stock, unidad_medida, precio'

  const checkCodeCollision = async (rawCode, matchType, fieldLabel) => {
    const cleaned = cleanProductText(rawCode)
    if (!cleaned) return null
    const esc = escapeIlikePattern(cleaned).replace(/"/g, '')
    let query = supabase.from('productos').select(selectFields)
    if (excludeId) query = query.neq('id', excludeId)
    query = isMotoTech
      ? query.or(`codigo.ilike."${esc}",codigo_barra.ilike."${esc}"`)
      : query.ilike('codigo', esc)
    const { data, error } = await query.limit(1)
    if (error) throw error
    if (data?.[0]) return { matchType, fieldLabel, product: data[0] }
    return null
  }

  const codigoDup = await checkCodeCollision(codigo, 'codigo', 'Código / SKU')
  if (codigoDup) return codigoDup

  if (isMotoTech) {
    const barraDup = await checkCodeCollision(codigo_barra, 'codigo_barra', 'Código de barras')
    if (barraDup) return barraDup
  }

  const normNombre = normalizeComparableText(nombre)
  if (!normNombre) return null

  const normMarca = normalizeComparableText(marca)
  const normModelo = normalizeComparableText(modelo)
  const normTalla = normalizeComparableText(talla)
  const normColor = normalizeComparableText(color)

  const findNormalizedMatch = (rows) =>
    (rows || []).find((row) => {
      if (normalizeComparableText(row.nombre) !== normNombre) return false
      if (!isMotoTech) return true
      return (
        normalizeComparableText(row.marca) === normMarca &&
        normalizeComparableText(row.modelo) === normModelo &&
        normalizeComparableText(row.talla) === normTalla &&
        normalizeComparableText(row.color) === normColor
      )
    })

  // 1) Coincidencia exacta insensible a mayúsculas (cubre nombres cortos sin límite de tabla)
  const cleanedNombre = cleanProductText(nombre)?.normalize('NFC') || ''
  const escExact = escapeIlikePattern(cleanedNombre)
  let exactNameQuery = supabase.from('productos').select(selectFields).ilike('nombre', escExact).limit(100)
  if (excludeId) exactNameQuery = exactNameQuery.neq('id', excludeId)
  const { data: exactCandidates, error: exactError } = await exactNameQuery
  if (exactError) throw exactError

  let match = findNormalizedMatch(exactCandidates)

  // 2) Búsqueda tolerante a tildes y espacios múltiples
  if (!match) {
    const pattern = buildAccentTolerantTokenPattern(cleanedNombre)
    let nameQuery = supabase.from('productos').select(selectFields)
    if (excludeId) nameQuery = nameQuery.neq('id', excludeId)
    nameQuery = pattern
      ? nameQuery.ilike('nombre', pattern).limit(1000)
      : nameQuery.order('created_at', { ascending: true }).limit(1000)

    const { data: candidates, error: nameError } = await nameQuery
    if (nameError) throw nameError
    match = findNormalizedMatch(candidates)
  }

  if (match) {
    return {
      matchType: 'nombre',
      fieldLabel: isMotoTech ? 'Nombre y variantes' : 'Nombre',
      product: match
    }
  }

  return null
}

