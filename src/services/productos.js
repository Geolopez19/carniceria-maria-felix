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
    const cleanedCat = cleanProductText(categoria)
    if (cleanedCat) {
      query = query.ilike('categoria', escapeIlikePattern(cleanedCat))
    }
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

export async function resolveCanonicalCategory(rawCategoria) {
  const cleaned = cleanProductText(rawCategoria)
  if (!cleaned) return null
  const targetNorm = normalizeComparableText(cleaned)
  const supabase = getActiveSupabase()

  const { data, error } = await supabase
    .from('productos')
    .select('categoria')
    .not('categoria', 'is', null)
    .limit(1000)

  if (!error && Array.isArray(data)) {
    const counts = new Map()
    for (const row of data) {
      const cat = cleanProductText(row?.categoria)
      if (!cat) continue
      const norm = normalizeComparableText(cat)
      if (norm !== targetNorm) continue
      counts.set(cat, (counts.get(cat) || 0) + 1)
    }
    if (counts.size > 0) {
      // Reusar la variante más usada (o primera) que coincida sin distinguir mayúsculas ni tildes
      return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0]
    }
  }
  return cleaned
}

export async function getInventarioResumen(optionsOrThreshold = 10, legacySignal = null) {
  const opts = typeof optionsOrThreshold === 'object' && optionsOrThreshold !== null
    ? optionsOrThreshold
    : { lowStockThreshold: optionsOrThreshold, signal: legacySignal }

  const lowStockThreshold = Number(opts.lowStockThreshold) > 0 ? Number(opts.lowStockThreshold) : 10
  const search = cleanProductText(opts.search) || null
  const categoria = cleanProductText(opts.categoria) || null
  const signal = opts.signal || null
  const supabase = getActiveSupabase()

  try {
    let rpcCall = supabase.rpc('get_inventario_resumen', {
      p_search: search,
      p_categoria: categoria,
      p_umbral: lowStockThreshold
    })
    if (signal && typeof rpcCall.abortSignal === 'function') {
      rpcCall = rpcCall.abortSignal(signal)
    }
    const { data, error } = await rpcCall
    if (!error && data) {
      return {
        totalProductos: Number(data.totalProductos || 0),
        stockTotal: Number(data.stockTotal || 0),
        valorTotal: Number(data.valorTotal || 0),
        inversionTotal: Number(data.inversionTotal || 0),
        gananciaProyectada: Number(data.gananciaProyectada || 0),
        bajoStock: Number(data.bajoStock || 0),
        agotados: Number(data.agotados || 0),
        categorias: Array.isArray(data.categorias) ? data.categorias : []
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || String(err?.message).includes('AbortError')) throw err
  }

  // Fallback paginado sin tope de 1000 filas si el RPC aún no fue ejecutado
  const pageSize = 1000
  let offset = 0
  const allRows = []
  const selectCols = isMotoTechCompany()
    ? 'nombre, codigo, codigo_barra, marca, modelo, categoria, stock, precio, costo, tipo_venta'
    : 'nombre, codigo, categoria, stock, precio, costo, tipo_venta'

  while (true) {
    let q = supabase
      .from('productos')
      .select(selectCols)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1)
    if (signal && typeof q.abortSignal === 'function') q = q.abortSignal(signal)
    const { data, error } = await q
    if (error) {
      console.error('❌ Error al obtener métricas de inventario:', error.message)
      throw error
    }
    const batch = data || []
    allRows.push(...batch)
    if (batch.length < pageSize) break
    offset += pageSize
  }

  const normSearch = normalizeComparableText(search)
  const normCatFilter = normalizeComparableText(categoria)

  let totalProductos = 0
  let rawStock = 0
  let valorTotal = 0
  let inversionTotal = 0
  let bajoStock = 0
  let agotados = 0
  const categoriasMap = new Map()

  for (const p of allRows) {
    if (p.categoria) {
      const cleanedCat = cleanProductText(p.categoria)
      const normCat = normalizeComparableText(cleanedCat)
      if (cleanedCat && !categoriasMap.has(normCat)) {
        categoriasMap.set(normCat, cleanedCat)
      }
    }

    if (normCatFilter && normalizeComparableText(p.categoria) !== normCatFilter) {
      continue
    }
    if (normSearch) {
      const haystack = [p.nombre, p.codigo, p.codigo_barra, p.marca, p.modelo]
        .map(normalizeComparableText)
        .join(' ')
      if (!haystack.includes(normSearch)) continue
    }

    totalProductos += 1
    const isServicio = isServicioTipoVenta(p.tipo_venta)
    const stock = isServicio ? 0 : Number(p.stock || 0)
    rawStock += stock
    valorTotal += Number(p.precio || 0) * stock
    inversionTotal += Number(p.costo || 0) * stock
    if (!isServicio) {
      // Opción B: solo contar existencias positivas <= umbral (excluye 0 y negativos)
      if (stock > 0 && stock <= lowStockThreshold) bajoStock += 1
      else if (stock <= 0) agotados += 1
    }
  }

  return {
    totalProductos,
    stockTotal: Math.round(rawStock * 100) / 100,
    valorTotal: Math.round(valorTotal * 100) / 100,
    inversionTotal: Math.round(inversionTotal * 100) / 100,
    gananciaProyectada: Math.round((valorTotal - inversionTotal) * 100) / 100,
    bajoStock,
    agotados,
    categorias: Array.from(categoriasMap.values()).sort((a, b) => a.localeCompare(b, 'es'))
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
  if (payload.categoria) {
    payload.categoria = await resolveCanonicalCategory(payload.categoria)
  }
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
  if (payload.categoria) {
    payload.categoria = await resolveCanonicalCategory(payload.categoria)
  }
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

  // 2) Búsqueda tolerante a tildes y espacios múltiples (con paginación si supera 1000)
  if (!match) {
    const pattern = buildAccentTolerantTokenPattern(cleanedNombre)
    const pageSize = 1000
    let offset = 0
    while (!match) {
      let nameQuery = supabase.from('productos').select(selectFields)
      if (excludeId) nameQuery = nameQuery.neq('id', excludeId)
      if (pattern) {
        nameQuery = nameQuery.ilike('nombre', pattern).range(offset, offset + pageSize - 1)
      } else {
        nameQuery = nameQuery.order('created_at', { ascending: true }).range(offset, offset + pageSize - 1)
      }

      const { data: candidates, error: nameError } = await nameQuery
      if (nameError) throw nameError
      const batch = candidates || []
      match = findNormalizedMatch(batch)
      if (batch.length < pageSize) break
      offset += pageSize
    }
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

