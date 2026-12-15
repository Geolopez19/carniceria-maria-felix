<template>
  <div
    ref="voucherRef"
    class="voucher-frame"
    style="width: 520px; padding: 24px; background-color: #F3F5FA; box-sizing: border-box; font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; font-variant-numeric: tabular-nums; color: #14153A;"
  >
    <div
      class="voucher-card"
      style="background-color: #FFFFFF; border: 1px solid #E1E4F0; border-radius: 28px; overflow: hidden; box-shadow: 0 10px 28px rgba(20, 21, 58, 0.08);"
    >
      <!-- Encabezado GL Solutions · Noche y Menta -->
      <div style="background-color: #23235B; color: #FFFFFF; padding: 28px 28px 22px; text-align: center;">
        <div
          :style="{
            width: '76px',
            height: '76px',
            margin: '0 auto 12px',
            borderRadius: '999px',
            overflow: 'hidden',
            backgroundColor: isMotoTech ? '#000000' : '#FFFFFF',
            border: '3px solid #7FD8BE',
            boxSizing: 'border-box',
            padding: isMotoTech ? '0' : '6px'
          }"
        >
          <img
            v-if="activeLogo && !logoFailed"
            :src="activeLogo"
            :alt="businessName"
            crossorigin="anonymous"
            @error="logoFailed = true"
            :style="{
              width: isMotoTech ? '70px' : '58px',
              height: isMotoTech ? '70px' : '58px',
              display: 'block',
              margin: '0 auto',
              borderRadius: isMotoTech ? '999px' : '0'
            }"
          />
          <div
            v-else
            style="width: 100%; height: 70px; line-height: 70px; text-align: center; font-size: 22px; font-weight: 800; color: #23235B; background-color: #FFFFFF;"
          >
            {{ businessInitials }}
          </div>
        </div>

        <div style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #FFFFFF; line-height: 1.2;">
          {{ businessName }}
        </div>
        <div style="font-size: 12px; font-weight: 500; color: #C9CCEB; margin-top: 4px; line-height: 1.4;">
          <span v-if="business?.ruc">RUC: {{ business.ruc }} · </span>
          <span>Tel: {{ business?.phone || '+505 8675-8928' }}</span>
        </div>
        <div
          v-if="business?.address"
          style="font-size: 11px; color: #C9CCEB; margin-top: 2px; line-height: 1.35; word-break: break-word;"
        >
          {{ business.address }}
        </div>

        <div style="margin-top: 18px; padding-top: 16px; border-top: 1px solid rgba(201, 204, 235, 0.24);">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="text-align: left; vertical-align: middle;">
                <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.12em; color: #7FD8BE;">
                  {{ documentTitle }}
                </div>
                <div style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #FFFFFF; margin-top: 2px; line-height: 1.1;">
                  #{{ apartado?.codigo_apartado || 'MT-APT' }}
                </div>
              </td>
              <td style="text-align: right; vertical-align: middle;">
                <span
                  :style="{
                    display: 'inline-block',
                    backgroundColor: statusBadge.bg,
                    color: statusBadge.color,
                    padding: '6px 14px',
                    borderRadius: '999px',
                    fontSize: '12px',
                    fontWeight: '800',
                    lineHeight: '1.2',
                    whiteSpace: 'nowrap'
                  }"
                >
                  {{ statusBadge.label }}
                </span>
              </td>
            </tr>
          </table>
        </div>
      </div>

      <!-- Resumen financiero y progreso -->
      <div style="padding: 22px 28px 18px; background-color: #FFFFFF;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="text-align: left; vertical-align: bottom;">
              <div style="font-size: 12px; font-weight: 600; color: #54587A;">Total del apartado</div>
              <div style="font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: #14153A; margin-top: 2px; line-height: 1.15;">
                {{ formatCurrency(apartado?.total || 0) }}
              </div>
            </td>
            <td style="text-align: right; vertical-align: bottom;">
              <div style="font-size: 12px; font-weight: 600; color: #54587A;">
                {{ isCancelado ? 'Estado final' : (currentSaldo <= 0 ? 'Saldo pendiente' : 'Por cancelar') }}
              </div>
              <div
                :style="{
                  fontSize: '26px',
                  fontWeight: '800',
                  letterSpacing: '-0.03em',
                  lineHeight: '1.1',
                  marginTop: '2px',
                  color: isCancelado ? '#9B2C1F' : (currentSaldo <= 0 ? '#17714A' : '#23235B')
                }"
              >
                {{ isCancelado ? 'Cancelado' : formatCurrency(currentSaldo) }}
              </div>
            </td>
          </tr>
        </table>

        <!-- Barra de progreso -->
        <div v-if="!isCancelado" style="margin-top: 14px;">
          <div style="width: 100%; height: 9px; border-radius: 999px; background-color: #E4E7F2; overflow: hidden;">
            <div
              :style="{
                width: `${progressPercent}%`,
                height: '9px',
                borderRadius: '999px',
                backgroundColor: currentSaldo <= 0 ? '#7FD8BE' : '#23235B'
              }"
            ></div>
          </div>
          <table style="width: 100%; border-collapse: collapse; margin-top: 7px;">
            <tr>
              <td style="text-align: left; font-size: 12px; font-weight: 700; color: #17714A;">
                Abonado: {{ formatCurrency(calculatedTotalAbonado) }} ({{ progressPercent }}%)
              </td>
              <td style="text-align: right; font-size: 12px; font-weight: 600; color: #54587A;">
                <span v-if="numPlazos > 1 && currentSaldo > 0">Plan de {{ numPlazos }} plazos</span>
                <span v-else-if="currentSaldo <= 0" style="font-weight: 700; color: #17714A;">100% cubierto</span>
              </td>
            </tr>
          </table>
        </div>

        <!-- Destacado de abono recibido en esta operación -->
        <div
          v-if="abono?.monto"
          style="margin-top: 14px; padding: 12px 16px; border-radius: 16px; background-color: #E3F6EC;"
        >
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="text-align: left; vertical-align: middle;">
                <div style="font-size: 11px; font-weight: 800; color: #17714A; text-transform: uppercase; letter-spacing: 0.05em;">
                  Abono recibido hoy
                </div>
                <div style="font-size: 12px; font-weight: 600; color: #17714A; margin-top: 2px;">
                  Método: {{ formatPaymentMethod(abono.payment_method) }}
                </div>
              </td>
              <td style="text-align: right; vertical-align: middle; font-size: 18px; font-weight: 800; color: #17714A; white-space: nowrap;">
                + {{ formatCurrency(abono.monto) }}
              </td>
            </tr>
          </table>
        </div>
      </div>

      <!-- Separador perforado tipo boleto -->
      <div style="position: relative; height: 22px; background-color: #FFFFFF;">
        <div
          style="position: absolute; left: -12px; top: 0; width: 22px; height: 22px; border-radius: 999px; background-color: #F3F5FA; border: 1px solid #E1E4F0; box-sizing: border-box;"
        ></div>
        <div
          style="position: absolute; right: -12px; top: 0; width: 22px; height: 22px; border-radius: 999px; background-color: #F3F5FA; border: 1px solid #E1E4F0; box-sizing: border-box;"
        ></div>
        <div style="margin: 0 20px; padding-top: 10px;">
          <div style="border-top: 2px dashed #E1E4F0; height: 1px;"></div>
        </div>
      </div>

      <!-- Datos del cliente y fechas -->
      <div style="padding: 12px 28px 18px;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="width: 55%; vertical-align: top; padding-bottom: 12px; padding-right: 10px;">
              <div style="font-size: 10px; font-weight: 800; color: #54587A; text-transform: uppercase; letter-spacing: 0.08em;">
                Cliente
              </div>
              <div style="font-size: 14px; font-weight: 800; color: #14153A; margin-top: 2px; word-break: break-word;">
                {{ apartado?.customer_name || 'Cliente general' }}
              </div>
              <div v-if="apartado?.customer_phone" style="font-size: 12px; font-weight: 600; color: #54587A; margin-top: 2px;">
                {{ apartado.customer_phone }}
              </div>
            </td>
            <td style="width: 45%; vertical-align: top; text-align: right; padding-bottom: 12px;">
              <div style="font-size: 10px; font-weight: 800; color: #54587A; text-transform: uppercase; letter-spacing: 0.08em;">
                Fecha de emisión
              </div>
              <div style="font-size: 12px; font-weight: 700; color: #14153A; margin-top: 3px;">
                {{ formatDateHeader(abono?.created_at || apartado?.created_at || new Date()) }}
              </div>
            </td>
          </tr>
          <tr v-if="apartado?.fecha_limite || (numPlazos > 1 && currentSaldo > 0 && !isCancelado)">
            <td style="vertical-align: top; padding-right: 10px;">
              <template v-if="apartado?.fecha_limite">
                <div style="font-size: 10px; font-weight: 800; color: #54587A; text-transform: uppercase; letter-spacing: 0.08em;">
                  Fecha límite
                </div>
                <div
                  :style="{
                    fontSize: '13px',
                    fontWeight: '800',
                    marginTop: '2px',
                    color: currentSaldo > 0 && !isCancelado ? '#8A4B00' : '#43476B'
                  }"
                >
                  {{ formatDateOnly(apartado.fecha_limite) }}
                </div>
              </template>
            </td>
            <td style="vertical-align: top; text-align: right;">
              <template v-if="numPlazos > 1 && currentSaldo > 0 && !isCancelado">
                <div style="font-size: 10px; font-weight: 800; color: #54587A; text-transform: uppercase; letter-spacing: 0.08em;">
                  Próxima cuota sugerida
                </div>
                <div style="font-size: 14px; font-weight: 800; color: #23235B; margin-top: 2px;">
                  {{ formatCurrency(proximaCuota) }}
                </div>
              </template>
            </td>
          </tr>
        </table>
      </div>

      <!-- Detalle de productos -->
      <div style="padding: 4px 28px 18px;">
        <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #54587A; margin-bottom: 8px;">
          Artículos apartados
        </div>

        <table style="width: 100%; border-collapse: collapse; text-align: left;">
          <thead>
            <tr style="background-color: #F3F5FA; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #54587A;">
              <th style="padding: 8px 6px; text-align: center; width: 44px; border-radius: 8px 0 0 8px;">Cant</th>
              <th style="padding: 8px 8px;">Descripción</th>
              <th style="padding: 8px 6px; text-align: right; white-space: nowrap;">P.U.</th>
              <th style="padding: 8px 8px; text-align: right; white-space: nowrap; border-radius: 0 8px 8px 0;">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(item, idx) in displayItems"
              :key="item.id || item.product_id || idx"
              :style="{
                borderBottom: idx < displayItems.length - 1 ? '1px solid #EAECF5' : 'none'
              }"
            >
              <td style="padding: 11px 6px; text-align: center; vertical-align: top;">
                <span
                  style="display: inline-block; min-width: 24px; padding: 2px 7px; border-radius: 8px; background-color: #E8EAF8; color: #23235B; font-size: 12px; font-weight: 800; line-height: 1.3;"
                >
                  {{ item.qty }}
                </span>
              </td>
              <td style="padding: 11px 8px; vertical-align: top; word-break: break-word;">
                <div style="font-size: 13px; font-weight: 700; color: #14153A; line-height: 1.35;">
                  {{ item.product_name }}
                </div>
              </td>
              <td style="padding: 11px 6px; text-align: right; vertical-align: top; white-space: nowrap; font-size: 12px; font-weight: 500; color: #54587A;">
                {{ formatCurrency(item.unit_price) }}
              </td>
              <td style="padding: 11px 8px; text-align: right; vertical-align: top; white-space: nowrap; font-size: 13px; font-weight: 800; color: #14153A;">
                {{ formatCurrency(item.line_total || (item.qty * item.unit_price)) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Historial de abonos y prima -->
      <div v-if="historyAbonos.length > 0" style="padding: 0 28px 18px;">
        <div style="background-color: #F3F5FA; border: 1px solid #EAECF5; border-radius: 18px; padding: 14px 16px;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
            <tr>
              <td style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #54587A;">
                Historial de pagos y prima
              </td>
              <td style="text-align: right;">
                <span style="display: inline-block; font-size: 11px; font-weight: 800; color: #23235B; background-color: #E8EAF8; padding: 2px 9px; border-radius: 999px; line-height: 1.3;">
                  {{ historyAbonos.length }} {{ historyAbonos.length === 1 ? 'pago' : 'pagos' }}
                </span>
              </td>
            </tr>
          </table>

          <table style="width: 100%; border-collapse: collapse;">
            <tr
              v-for="(ab, idx) in historyAbonos"
              :key="ab.id || ab.numero_abono || idx"
              :style="{
                borderBottom: idx < historyAbonos.length - 1 ? '1px solid #E1E4F0' : 'none'
              }"
            >
              <td style="padding: 8px 0; vertical-align: middle;">
                <div style="font-size: 13px; font-weight: 800; color: #14153A;">
                  {{ Number(ab.numero_abono) === 1 || ab.is_prima ? 'Prima inicial' : `Abono #${ab.numero_abono}` }}
                </div>
                <div style="font-size: 11px; font-weight: 500; color: #54587A; margin-top: 2px;">
                  {{ formatDateOnly(ab.created_at || apartado?.created_at) }} · {{ formatPaymentMethod(ab.payment_method) }}
                </div>
              </td>
              <td style="padding: 8px 0; text-align: right; vertical-align: middle; font-size: 13px; font-weight: 800; color: #17714A; white-space: nowrap;">
                + {{ formatCurrency(ab.monto) }}
              </td>
            </tr>
          </table>
        </div>
      </div>

      <!-- Totales y estado final -->
      <div style="padding: 0 28px 20px;">
        <div style="border-top: 1px solid #EAECF5; padding-top: 12px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 3px 0; color: #54587A; font-weight: 600;">Total facturado</td>
              <td style="padding: 3px 0; text-align: right; font-weight: 800; color: #14153A;">{{ formatCurrency(apartado?.total || 0) }}</td>
            </tr>
            <tr>
              <td style="padding: 3px 0; color: #17714A; font-weight: 700;">Total abonado acumulado</td>
              <td style="padding: 3px 0; text-align: right; font-weight: 800; color: #17714A;">- {{ formatCurrency(calculatedTotalAbonado) }}</td>
            </tr>
          </table>
        </div>

        <div
          :style="{
            marginTop: '12px',
            padding: '15px 18px',
            borderRadius: '18px',
            backgroundColor: finalBoxStyle.bg
          }"
        >
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="vertical-align: middle; text-align: left;">
                <div
                  :style="{
                    fontSize: '11px',
                    fontWeight: '800',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: finalBoxStyle.kickerColor
                  }"
                >
                  {{ finalBoxStyle.title }}
                </div>
                <div
                  :style="{
                    fontSize: '12px',
                    fontWeight: '600',
                    color: finalBoxStyle.subColor,
                    marginTop: '2px'
                  }"
                >
                  {{ finalBoxStyle.subtitle }}
                </div>
              </td>
              <td
                :style="{
                  verticalAlign: 'middle',
                  textAlign: 'right',
                  fontSize: '23px',
                  fontWeight: '800',
                  letterSpacing: '-0.03em',
                  color: finalBoxStyle.amountColor,
                  whiteSpace: 'nowrap'
                }"
              >
                {{ isCancelado ? 'C$ 0.00' : formatCurrency(currentSaldo) }}
              </td>
            </tr>
          </table>
        </div>
      </div>

      <!-- Pie del comprobante -->
      <div style="padding: 14px 28px 20px; border-top: 1px solid #EAECF5; text-align: center; background-color: #FFFFFF;">
        <div style="font-size: 13px; font-weight: 800; color: #14153A;">
          ¡Gracias por tu preferencia!
        </div>
        <div style="font-size: 11px; font-weight: 500; color: #54587A; margin-top: 3px; line-height: 1.4;">
          Conserva este comprobante digital para realizar tus próximos abonos o retirar tu producto.
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useCompanyStore } from '../../stores/companyStore'
import { formatDateTime, formatDateOnly } from '../../utils/dateUtils'
import { extractPlazos } from '../../services/apartados'

const companyStore = useCompanyStore()
const voucherRef = ref(null)
const logoFailed = ref(false)

const props = defineProps({
  apartado: {
    type: Object,
    required: true,
  },
  abono: {
    type: Object,
    default: null,
  },
  items: {
    type: Array,
    default: () => [],
  },
  business: {
    type: Object,
    default: () => ({}),
  },
})

defineExpose({
  voucherRef,
})

const isMotoTech = computed(() => {
  return companyStore.isMotoTech || localStorage.getItem('active_company_id') === 'mototech'
})

const activeLogo = computed(() => {
  if (props.business?.logo) return props.business.logo
  return isMotoTech.value ? '/mototech_logo.png' : '/logo.png'
})

watch(activeLogo, () => {
  logoFailed.value = false
})

const businessName = computed(() => {
  if (props.business?.name) return props.business.name
  return isMotoTech.value ? 'JyG MotoTech' : 'Carnicería María Félix'
})

const businessInitials = computed(() => {
  return isMotoTech.value ? 'MT' : 'MF'
})

const displayItems = computed(() => {
  if (props.items && props.items.length > 0) return props.items
  if (props.apartado?.items && props.apartado.items.length > 0) return props.apartado.items
  return []
})

const historyAbonos = computed(() => {
  let list = []
  if (Array.isArray(props.apartado?.abonos) && props.apartado.abonos.length > 0) {
    list = [...props.apartado.abonos]
  }
  if (props.abono && props.abono.monto) {
    const exists = list.some(
      (a) =>
        (a.id && props.abono.id && a.id === props.abono.id) ||
        Number(a.numero_abono) === Number(props.abono.numero_abono)
    )
    if (!exists) {
      list.push(props.abono)
    }
  }
  return list.sort((a, b) => (Number(a.numero_abono) || 0) - (Number(b.numero_abono) || 0))
})

const calculatedTotalAbonado = computed(() => {
  if (historyAbonos.value.length > 0) {
    return historyAbonos.value.reduce((sum, a) => sum + Number(a.monto || 0), 0)
  }
  return Number(props.apartado?.total_abonado || 0)
})

const currentSaldo = computed(() => {
  if (props.abono && props.abono.saldo_nuevo !== undefined && props.abono.saldo_nuevo !== null) {
    return Math.max(0, Number(props.abono.saldo_nuevo || 0))
  }
  return Math.max(0, Number(props.apartado?.saldo_pendiente ?? (props.apartado?.total || 0)))
})

const isCancelado = computed(() => props.apartado?.status === 'cancelado')
const isEntregado = computed(() => props.apartado?.status === 'entregado')
const isLiquidado = computed(() => !isCancelado.value && (currentSaldo.value <= 0 || props.apartado?.status === 'liquidado' || isEntregado.value))

const progressPercent = computed(() => {
  const total = Number(props.apartado?.total || 0)
  if (total <= 0) return 0
  if (currentSaldo.value <= 0) return 100
  const pct = Math.round((calculatedTotalAbonado.value / total) * 100)
  return Math.max(0, Math.min(100, pct))
})

const documentTitle = computed(() => {
  if (isCancelado.value) return 'Comprobante de devolución'
  if (isEntregado.value) return 'Comprobante de entrega'
  if (isLiquidado.value) return 'Comprobante liquidado'
  return 'Comprobante de apartado'
})

const statusBadge = computed(() => {
  if (isCancelado.value) {
    return { label: 'Cancelado', bg: '#FDE9E3', color: '#9B2C1F' }
  }
  if (isEntregado.value) {
    return { label: 'Entregado', bg: '#7FD8BE', color: '#14153A' }
  }
  if (isLiquidado.value) {
    return { label: 'Liquidado', bg: '#7FD8BE', color: '#14153A' }
  }
  return { label: 'Activo', bg: '#FFF1E0', color: '#8A4B00' }
})

const finalBoxStyle = computed(() => {
  if (isCancelado.value) {
    return {
      bg: '#FDE9E3',
      kickerColor: '#9B2C1F',
      subColor: '#9B2C1F',
      amountColor: '#9B2C1F',
      title: 'Apartado cancelado',
      subtitle: 'Devolución registrada y stock reincorporado'
    }
  }
  if (isEntregado.value) {
    return {
      bg: '#E3F6EC',
      kickerColor: '#17714A',
      subColor: '#17714A',
      amountColor: '#17714A',
      title: 'Producto entregado',
      subtitle: 'Apartado cancelado al 100% y retirado'
    }
  }
  if (currentSaldo.value <= 0) {
    return {
      bg: '#E3F6EC',
      kickerColor: '#17714A',
      subColor: '#17714A',
      amountColor: '#17714A',
      title: 'Estado: liquidado',
      subtitle: 'Listo para entrega en tienda'
    }
  }
  return {
    bg: '#23235B',
    kickerColor: '#7FD8BE',
    subColor: '#C9CCEB',
    amountColor: '#FFFFFF',
    title: 'Saldo pendiente',
    subtitle: 'Restante por cancelar'
  }
})

const numPlazos = computed(() => {
  return extractPlazos(props.apartado)
})

const proximaCuota = computed(() => {
  const saldo = currentSaldo.value
  if (saldo <= 0) return 0
  const plazos = numPlazos.value > 0 ? numPlazos.value : 3

  // ponytail: calculate remaining plazos based on abonos made so next quota matches remaining balance
  let abonosHechos = 0
  if (Array.isArray(props.apartado?.abonos) && props.apartado.abonos.length > 0) {
    abonosHechos = props.apartado.abonos.length
  } else if (Number(props.apartado?.total_abonado || 0) > 0 || (props.abono && props.abono.monto)) {
    abonosHechos = 1
  }

  const plazosRestantes = Math.max(1, plazos - abonosHechos)
  const cuotaBase = Math.round((saldo / plazosRestantes) * 100) / 100
  return Math.min(saldo, cuotaBase)
})

const formatCurrency = (val) => {
  return `C$ ${Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const formatPaymentMethod = (method) => {
  const m = String(method || 'efectivo').toLowerCase()
  if (m === 'tarjeta') return 'Tarjeta'
  if (m === 'transferencia') return 'Transferencia'
  return 'Efectivo'
}

const formatDateHeader = (d) => {
  return formatDateTime(d)
}
</script>

<style scoped>
.voucher-card {
  box-sizing: border-box;
}
</style>
