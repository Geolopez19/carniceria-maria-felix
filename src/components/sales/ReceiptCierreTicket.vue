<template>
  <Teleport to="body">
    <div
      id="cierre-ticket-print"
      class="receipt-container hidden print:block bg-white text-black font-mono text-xs leading-snug tabular-nums"
    >
      <!-- Header Negocio -->
      <div class="text-center mb-3">
        <div class="flex justify-center mb-2" v-if="activeLogo">
          <img
            :src="activeLogo"
            alt="Logo"
            class="receipt-logo w-[48mm] max-w-[85%] h-auto object-contain mx-auto"
          />
        </div>
        <h2 class="text-sm font-extrabold uppercase tracking-wide mb-1">{{ businessName }}</h2>
        <p v-if="businessInfo?.ruc" class="text-[11px] font-semibold">R.U.C: {{ businessInfo.ruc }}</p>
        <p v-if="businessInfo?.address" class="text-[11px]">{{ businessInfo.address }}</p>
        <p v-if="businessInfo?.phone" class="text-[11px]">Tel: {{ businessInfo.phone }}</p>
        <p v-if="businessInfo?.email" class="text-[11px]">{{ businessInfo.email }}</p>
        <p v-if="businessInfo?.website" class="text-[11px]">{{ businessInfo.website }}</p>

        <div class="mt-2 py-1 px-2 border-y-2 border-black font-black text-center text-xs tracking-wider uppercase">
          CIERRE DE CAJA DIARIO
        </div>
      </div>

      <!-- Datos del Turno -->
      <div class="mb-2.5 border-b-2 border-dashed border-black pb-2 text-[11px] space-y-1">
        <div class="flex justify-between gap-2">
          <span class="font-bold">Fecha:</span>
          <span class="font-extrabold">{{ formattedFecha }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span class="font-bold">Estado:</span>
          <span class="font-extrabold uppercase">{{ estadoLabel }}</span>
        </div>
        <div class="flex justify-between gap-2" v-if="cierre?.opened_at">
          <span class="font-bold">Apertura:</span>
          <span class="text-right">{{ formatManaguaDateTime(cierre.opened_at) }}</span>
        </div>
        <div class="flex justify-between gap-2" v-if="cierre?.closed_at">
          <span class="font-bold">Cierre:</span>
          <span class="text-right">{{ formatManaguaDateTime(cierre.closed_at) }}</span>
        </div>
        <div class="flex justify-between gap-2" v-if="responsableName">
          <span class="font-bold">Responsable:</span>
          <span class="text-right break-words max-w-[60%] font-semibold">{{ responsableName }}</span>
        </div>
      </div>

      <!-- Ventas por Método de Pago -->
      <div class="mb-2.5 border-b-2 border-dashed border-black pb-2 text-[11px] space-y-1">
        <div class="font-black uppercase text-center border-b border-black pb-0.5 mb-1 tracking-wider">
          VENTAS POR METODO
        </div>
        <div class="flex justify-between gap-2">
          <span>Efectivo:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_efectivo) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>Tarjeta:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_tarjeta) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>Transferencia:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_transferencia) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>Crédito:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_credito) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>Otro:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_otro) }}</span>
        </div>
        <div class="flex justify-between gap-2 font-extrabold border-t border-dotted border-black pt-1 mt-1">
          <span>Total Ventas ({{ metrics.cantidad_ventas }}):</span>
          <span>{{ formatCurrency(metrics.ventas_total) }}</span>
        </div>

        <!-- MotoTech Apartados -->
        <template v-if="abonosTotal > 0">
          <div class="flex justify-between gap-2 pt-1 border-t border-dotted border-black font-bold">
            <span>Abonos de apartados:</span>
            <span>{{ formatCurrency(abonosTotal) }}</span>
          </div>
          <div v-if="metrics.abonos_efectivo > 0" class="flex justify-between gap-2 pl-2 text-[10px]">
            <span>- En efectivo:</span>
            <span>{{ formatCurrency(metrics.abonos_efectivo) }}</span>
          </div>
          <div v-if="metrics.abonos_otros > 0" class="flex justify-between gap-2 pl-2 text-[10px]">
            <span>- Otros métodos:</span>
            <span>{{ formatCurrency(metrics.abonos_otros) }}</span>
          </div>
        </template>
        <div v-if="metrics.apartados_entregados_total > 0" class="flex justify-between gap-2 text-[10px]">
          <span>Apartados entregados (ref):</span>
          <span>{{ formatCurrency(metrics.apartados_entregados_total) }}</span>
        </div>
      </div>

      <!-- Arqueo y Cuadre de Efectivo -->
      <div class="mb-2.5 border-b-2 border-dashed border-black pb-2 text-[11px] space-y-1">
        <div class="font-black uppercase text-center border-b border-black pb-0.5 mb-1 tracking-wider">
          RESUMEN DE EFECTIVO
        </div>
        <div class="flex justify-between gap-2">
          <span>Fondo inicial:</span>
          <span class="font-bold">{{ formatCurrency(metrics.fondo_inicial) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>(+) Ventas efectivo:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ventas_efectivo) }}</span>
        </div>
        <div v-if="metrics.abonos_efectivo > 0" class="flex justify-between gap-2">
          <span>(+) Abonos efectivo:</span>
          <span class="font-bold">{{ formatCurrency(metrics.abonos_efectivo) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>(+) Ingresos manuales:</span>
          <span class="font-bold">{{ formatCurrency(metrics.ingresos_caja) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>(-) Retiros/Gastos:</span>
          <span class="font-bold">-{{ formatCurrency(metrics.egresos_caja) }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>(-) Compras en efectivo:</span>
          <span class="font-bold">-{{ formatCurrency(metrics.compras_efectivo) }}</span>
        </div>

        <div class="flex justify-between gap-2 font-extrabold text-xs border-t border-black pt-1 mt-1">
          <span>EFECTIVO ESPERADO:</span>
          <span>{{ formatCurrency(metrics.efectivo_esperado) }}</span>
        </div>
        <div class="flex justify-between gap-2 font-extrabold text-xs">
          <span>EFECTIVO CONTADO:</span>
          <span>{{ hasContado ? formatCurrency(efectivoContado) : 'Pendiente' }}</span>
        </div>
        <div class="flex justify-between gap-2 font-black text-xs border-y border-black py-1 my-1">
          <span>DIFERENCIA ({{ diferenciaStatus }}):</span>
          <span>{{ diferenciaDisplay }}</span>
        </div>

        <div class="flex justify-between gap-2 pt-0.5">
          <span>Anulaciones ({{ metrics.cantidad_canceladas }}):</span>
          <span class="font-bold">{{ formatCurrency(metrics.total_cancelado) }}</span>
        </div>
      </div>

      <!-- Movimientos de Caja -->
      <div class="mb-3 border-b-2 border-dashed border-black pb-2 text-[11px]">
        <div class="font-black uppercase text-center border-b border-black pb-0.5 mb-1 tracking-wider">
          MOVIMIENTOS DE CAJA ({{ safeMovimientos.length }})
        </div>
        <p v-if="safeMovimientos.length === 0" class="text-center text-[10px] py-1">
          Sin movimientos manuales registrados.
        </p>
        <div v-else class="space-y-1">
          <div
            v-for="(mov, idx) in safeMovimientos"
            :key="mov.id || idx"
            class="border-b border-dotted border-gray-400 pb-1 last:border-0"
          >
            <div class="flex justify-between gap-2 font-bold">
              <span>{{ formatTipoMovimiento(mov.tipo) }} · {{ formatManaguaTime(mov.created_at) }}</span>
              <span>{{ mov.tipo === 'ingreso' ? '+' : '-' }}{{ formatCurrency(mov.monto) }}</span>
            </div>
            <div class="text-[10px] break-words leading-tight">
              {{ mov.motivo || 'Sin motivo' }}
            </div>
          </div>
        </div>
      </div>

      <!-- Notas -->
      <div v-if="cierre?.notas" class="mb-3 border-b-2 border-dashed border-black pb-2 text-[11px]">
        <div class="font-bold uppercase mb-0.5">Notas:</div>
        <p class="text-[10px] break-words">{{ cierre.notas }}</p>
      </div>

      <!-- Firmas -->
      <div class="mt-5 mb-3 grid grid-cols-2 gap-3 text-center text-[10px]">
        <div class="pt-6 border-t border-black font-bold uppercase">Cajero</div>
        <div class="pt-6 border-t border-black font-bold uppercase">Supervisor</div>
      </div>

      <!-- Footer -->
      <div class="text-center text-[10px] space-y-0.5 pt-1">
        <p>Impreso: {{ printedAt }}</p>
        <p class="font-medium">Desarrollado por: GL Solutions</p>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick } from 'vue'
import { useCompanyStore } from '../../stores/companyStore'
import { getLocalDateString, parseDate } from '../../utils/dateUtils'

const MANAGUA_TZ = 'America/Managua'
const companyStore = useCompanyStore()

const props = defineProps({
  cierre: {
    type: Object,
    default: () => null
  },
  resumen: {
    type: Object,
    required: true
  },
  movimientos: {
    type: Array,
    default: () => []
  },
  businessInfo: {
    type: Object,
    default: () => ({})
  },
  fecha: {
    type: String,
    default: ''
  }
})

const isMotoTech = computed(() => {
  return companyStore.isMotoTech || localStorage.getItem('active_company_id') === 'mototech'
})

const activeLogo = computed(() => {
  if (props.businessInfo?.logo) return props.businessInfo.logo
  return isMotoTech.value ? '/mototech_logo.png' : '/logo.png'
})

const businessName = computed(() => {
  if (props.businessInfo?.name) return props.businessInfo.name
  return isMotoTech.value ? 'JyG MotoTech' : 'Carnicería María Félix'
})

const isCerrado = computed(() => {
  const status = String(props.cierre?.status || props.resumen?.status || '').toLowerCase()
  return status === 'cerrado'
})

const estadoLabel = computed(() => (isCerrado.value ? 'Cerrado' : 'Abierto'))

const responsableName = computed(() => {
  return props.cierre?.closed_by_name || props.cierre?.opened_by_name || ''
})

const effectiveFecha = computed(() => {
  return props.fecha || props.cierre?.fecha_cierre || props.resumen?.fecha || getLocalDateString()
})

const pickNumber = (key) => {
  const primary = isCerrado.value ? props.cierre : props.resumen
  const secondary = isCerrado.value ? props.resumen : props.cierre
  const val = primary?.[key] ?? secondary?.[key] ?? 0
  const parsed = Number(val)
  return Number.isFinite(parsed) ? parsed : 0
}

const metrics = computed(() => {
  const ventas_efectivo = pickNumber('ventas_efectivo')
  const ventas_tarjeta = pickNumber('ventas_tarjeta')
  const ventas_transferencia = pickNumber('ventas_transferencia')
  const ventas_credito = pickNumber('ventas_credito')
  const ventas_otro = pickNumber('ventas_otro')
  const sumVentas = ventas_efectivo + ventas_tarjeta + ventas_transferencia + ventas_credito + ventas_otro

  const explicitTotal = isCerrado.value
    ? props.cierre?.ventas_total ?? props.resumen?.ventas_total
    : props.resumen?.ventas_total ?? props.cierre?.ventas_total

  const ventas_total = explicitTotal !== undefined && explicitTotal !== null
    ? Number(explicitTotal) || 0
    : sumVentas

  return {
    fondo_inicial: pickNumber('fondo_inicial'),
    ventas_efectivo,
    ventas_tarjeta,
    ventas_transferencia,
    ventas_credito,
    ventas_otro,
    ventas_total,
    cantidad_ventas: pickNumber('cantidad_ventas'),
    total_cancelado: pickNumber('total_cancelado'),
    cantidad_canceladas: pickNumber('cantidad_canceladas'),
    abonos_efectivo: pickNumber('abonos_efectivo'),
    abonos_otros: pickNumber('abonos_otros'),
    apartados_entregados_total: pickNumber('apartados_entregados_total'),
    ingresos_caja: pickNumber('ingresos_caja'),
    egresos_caja: pickNumber('egresos_caja'),
    compras_efectivo: pickNumber('compras_efectivo'),
    efectivo_esperado: pickNumber('efectivo_esperado')
  }
})

const abonosTotal = computed(() => metrics.value.abonos_efectivo + metrics.value.abonos_otros)

const efectivoContado = computed(() => {
  const raw = props.cierre?.efectivo_contado ?? props.resumen?.efectivo_contado
  if (raw === null || raw === undefined || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
})

const hasContado = computed(() => efectivoContado.value !== null)

const diferencia = computed(() => {
  const raw = props.cierre?.diferencia ?? props.resumen?.diferencia
  if (raw !== null && raw !== undefined && raw !== '') {
    const num = Number(raw)
    if (Number.isFinite(num)) return num
  }
  if (!hasContado.value) return null
  return Math.round((efectivoContado.value - metrics.value.efectivo_esperado) * 100) / 100
})

const diferenciaStatus = computed(() => {
  if (diferencia.value === null) return 'Pendiente'
  if (Math.abs(diferencia.value) < 0.005) return 'Cuadrado'
  return diferencia.value > 0 ? 'Sobrante' : 'Faltante'
})

const diferenciaDisplay = computed(() => {
  if (diferencia.value === null) return 'Pendiente'
  if (Math.abs(diferencia.value) < 0.005) return formatCurrency(0)
  const sign = diferencia.value > 0 ? '+' : '-'
  return `${sign}${formatCurrency(Math.abs(diferencia.value))}`
})

const safeMovimientos = computed(() => (Array.isArray(props.movimientos) ? props.movimientos : []))

const formatCurrency = (value) => {
  const formatted = (Number(value) || 0).toLocaleString('es-NI', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
  return `${props.businessInfo?.currency || 'C$'} ${formatted}`
}

const formatTipoMovimiento = (tipo) => {
  const t = String(tipo || '').toLowerCase()
  if (t === 'ingreso') return 'Ingreso'
  if (t === 'retiro') return 'Retiro'
  if (t === 'gasto') return 'Gasto'
  return tipo || 'Mov.'
}

const formatManaguaDateOnly = (dateStr) => {
  if (!dateStr) return '---'
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    const [, y, m, d] = match
    const noonUtc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0))
    return noonUtc.toLocaleDateString('es-NI', {
      timeZone: MANAGUA_TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }
  const parsed = parseDate(dateStr)
  if (!parsed) return String(dateStr)
  return parsed.toLocaleDateString('es-NI', {
    timeZone: MANAGUA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const formatManaguaDateTime = (dateInput) => {
  const parsed = parseDate(dateInput)
  if (!parsed) return '---'
  return parsed.toLocaleString('es-NI', {
    timeZone: MANAGUA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}

const formatManaguaTime = (dateInput) => {
  const parsed = parseDate(dateInput)
  if (!parsed) return '--:--'
  return parsed.toLocaleTimeString('es-NI', {
    timeZone: MANAGUA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}

const formattedFecha = computed(() => formatManaguaDateOnly(effectiveFecha.value))
const printedAt = computed(() => formatManaguaDateTime(new Date()))

const printTicket = async () => {
  await nextTick()
  window.print()
}

defineExpose({ printTicket })
</script>

<style scoped>
@page {
  size: 79mm auto;
  margin: 0;
}

@media print {
  .receipt-container {
    width: 79mm !important;
    max-width: 100% !important;
    margin: 0 auto;
    padding: 3mm 2mm;
    box-sizing: border-box;
  }

  .receipt-logo {
    filter: contrast(250%) brightness(95%);
    image-rendering: -webkit-optimize-contrast;
    image-rendering: crisp-edges;
    width: 48mm !important;
    max-width: 85% !important;
    max-height: none !important;
    height: auto !important;
    display: block !important;
  }

  * {
    color: #000000 !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
