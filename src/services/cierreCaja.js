import { getActiveSupabase } from '../lib/supabaseClient'
import { getLocalDateString } from '../utils/dateUtils'

const MIGRATION_MESSAGE =
  'El módulo de Cierre de Caja aún no está instalado en Supabase. Ejecuta db_scripts/create_cierre_caja.sql en el SQL Editor.'

export function getCurrentCompany() {
  return localStorage.getItem('active_company_id') || 'carniceria'
}

const RPC_ERROR_MESSAGES = [
  ['OPEN_SHIFT_EXISTS', 'Ya existe un turno de caja abierto. Ciérralo antes de abrir uno nuevo.'],
  ['SHIFT_ALREADY_CLOSED', 'Este cierre de caja ya fue cerrado anteriormente.'],
  ['SHIFT_NOT_FOUND', 'No se encontró el turno de caja seleccionado.'],
  ['SHIFT_NOT_OPEN', 'El turno de caja seleccionado no está abierto.'],
  ['INVALID_OPENING_FLOAT', 'El fondo inicial no puede ser negativo.'],
  ['INVALID_CASH_MOVEMENT_TYPE', 'Tipo de movimiento inválido. Usa ingreso, retiro o gasto.'],
  ['INVALID_CASH_MOVEMENT_AMOUNT', 'El monto del movimiento debe ser mayor que cero.'],
  ['CASH_MOVEMENT_REASON_REQUIRED', 'Ingresa un motivo para el movimiento de caja.'],
  ['INVALID_COUNTED_CASH', 'El efectivo contado no puede ser negativo.'],
  ['PERMISSION_DENIED', 'No tienes permisos para operar el cierre de caja en esta empresa.']
]

function mapCierreError(error, targetName = '') {
  if (!error) return error
  const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`

  const isMissingRpc =
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    (targetName && new RegExp(targetName, 'i').test(msg) && /not found|does not exist|schema cache|could not find/i.test(msg))

  const isMissingTable =
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    (/cierres_caja|movimientos_caja/i.test(msg) && /not found|does not exist|schema cache/i.test(msg))

  if (isMissingRpc || isMissingTable) {
    const mapped = new Error(MIGRATION_MESSAGE)
    mapped.code = 'CIERRE_MIGRATION_MISSING'
    return mapped
  }

  const matched = RPC_ERROR_MESSAGES.find(([token]) => msg.includes(token))
  if (matched) {
    const mapped = new Error(matched[1])
    mapped.code = matched[0]
    return mapped
  }

  return error
}

export async function getCierrePreview(fecha = getLocalDateString(), options = {}) {
  const supabase = getActiveSupabase()
  const targetFecha = fecha || getLocalDateString()

  let query = supabase.rpc('get_cierre_diario_preview', { p_fecha: targetFecha })
  if (options?.signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(options.signal)
  }

  const { data, error } = await query
  if (error) throw mapCierreError(error, 'get_cierre_diario_preview')
  return data
}

export async function listCierres(options = 30) {
  const supabase = getActiveSupabase()
  const { limit = 30, signal = null } =
    typeof options === 'number' ? { limit: options } : (options || {})

  let query = supabase
    .from('cierres_caja')
    .select('*')
    .order('fecha_cierre', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)

  if (signal && typeof query.abortSignal === 'function') {
    query = query.abortSignal(signal)
  }

  const { data, error } = await query
  if (error) throw mapCierreError(error, 'cierres_caja')
  return data || []
}

export async function abrirCaja({ fecha = getLocalDateString(), fondoInicial = 0, notas = null } = {}) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_abrir_caja', {
    p_fecha: fecha || getLocalDateString(),
    p_fondo_inicial: Number(fondoInicial || 0),
    p_notas: notas?.trim() || null
  })
  if (error) throw mapCierreError(error, 'fn_abrir_caja')
  return data
}

export async function registrarMovimientoCaja({
  cierreId = null,
  fecha = getLocalDateString(),
  tipo,
  monto,
  motivo
} = {}) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_registrar_movimiento_caja', {
    p_cierre_id: cierreId || null,
    p_fecha: fecha || getLocalDateString(),
    p_tipo: tipo,
    p_monto: Number(monto),
    p_motivo: motivo?.trim() || ''
  })
  if (error) throw mapCierreError(error, 'fn_registrar_movimiento_caja')
  return data
}

export async function cerrarCaja({
  fecha = getLocalDateString(),
  efectivoContado,
  fondoInicial = 0,
  denominaciones = {},
  notas = null,
  cierreId = null
} = {}) {
  const supabase = getActiveSupabase()
  const { data, error } = await supabase.rpc('fn_cerrar_caja', {
    p_fecha: fecha || getLocalDateString(),
    p_efectivo_contado: Number(efectivoContado || 0),
    p_fondo_inicial: Number(fondoInicial || 0),
    p_denominaciones: denominaciones || {},
    p_notas: notas?.trim() || null,
    p_cierre_id: cierreId || null
  })
  if (error) throw mapCierreError(error, 'fn_cerrar_caja')
  return data
}
