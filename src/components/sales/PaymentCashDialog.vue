<template>
  <Dialog
    :visible="visible"
    @update:visible="$emit('update:visible', $event)"
    modal
    :closable="!isProcessing"
    :dismissableMask="!isProcessing"
    class="cash-payment-modal w-full max-w-[94vw] md:max-w-md gl-dialog"
  >
    <template #header>
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
          <Banknote class="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h3 class="m-0 text-[18px] font-extrabold text-[#14153A] leading-tight">Cobro en efectivo</h3>
          <p class="m-0 text-[12px] text-[#54587A]">Ingresa el monto recibido para calcular el vuelto</p>
        </div>
      </div>
    </template>

    <div class="space-y-4 tabular-nums">
      <!-- Total a cobrar -->
      <div class="bg-[#F3F5FA] rounded-[18px] p-4 border border-[#E1E4F0] text-center">
        <span class="text-[12px] uppercase font-bold tracking-[0.08em] text-[#54587A]">Total a pagar</span>
        <div class="text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] mt-1">
          {{ formatCurrency(total) }}
        </div>
      </div>

      <!-- Billete recibido -->
      <div class="space-y-2.5">
        <label class="text-[13px] font-bold text-[#14153A] flex items-center justify-between gap-2">
          <span>¿Con cuánto paga?</span>
          <span class="text-[#54587A] font-semibold text-[12px]">Córdobas (C$)</span>
        </label>
        <div class="relative">
          <InputNumber
            ref="inputReceivedRef"
            v-model="receivedAmount"
            mode="currency"
            currency="NIO"
            locale="es-NI"
            :min="0"
            :max="1000000"
            :step="10"
            fluid
            class="w-full"
            :inputClass="[
              'gl-cash-input',
              isSufficient ? 'gl-cash-input-ok' : 'gl-cash-input-bad'
            ]"
            placeholder="C$ 0.00"
            :disabled="isProcessing"
            @keyup.enter="handleConfirm"
          />
        </div>

        <!-- Botones de billetes comunes -->
        <div class="grid grid-cols-4 gap-2 pt-1">
          <button
            type="button"
            v-for="bill in quickBills"
            :key="bill.label"
            @click="setQuickAmount(bill.value)"
            class="min-h-[44px] py-1.5 px-2 rounded-full text-[12px] font-bold border transition-colors text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            :class="receivedAmount === bill.value
              ? 'bg-[#23235B] text-white border-[#23235B]'
              : 'bg-white text-[#14153A] border-[#E1E4F0] hover:bg-[#F3F5FA]'"
            :disabled="isProcessing"
          >
            <span
              class="text-[10px] font-medium leading-none"
              :class="receivedAmount === bill.value ? 'text-[#C9CCEB]' : 'text-[#54587A]'"
            >
              {{ bill.sub }}
            </span>
            <span class="leading-tight">{{ bill.label }}</span>
          </button>
        </div>
      </div>

      <!-- Tarjeta de Vuelto o Alerta de Falta -->
      <div
        v-if="receivedAmount > 0"
        class="rounded-[18px] p-4 border transition-colors"
        :class="isSufficient
          ? 'bg-[#E3F6EC] border-[#B8E0C8] text-[#17714A]'
          : 'bg-[#FDE9E3] border-[#F7C6D6] text-[#9B2C1F]'"
      >
        <div v-if="isSufficient" class="flex items-center justify-between gap-3">
          <div>
            <span class="text-[12px] uppercase font-extrabold tracking-[0.06em] text-[#17714A] block">
              Vuelto a entregar
            </span>
            <span class="text-[12px] text-[#17714A] font-medium">
              {{ changeAmount === 0 ? 'Pago exacto (Sin cambio)' : 'Entregar en efectivo' }}
            </span>
          </div>
          <div class="text-right">
            <span class="text-[26px] font-extrabold tracking-[-0.03em] text-[#17714A] block">
              {{ formatCurrency(changeAmount) }}
            </span>
          </div>
        </div>

        <div v-else class="flex items-center gap-3 text-[#9B2C1F]">
          <AlertTriangle class="w-5 h-5 shrink-0" aria-hidden="true" />
          <div>
            <div class="text-[12px] font-extrabold uppercase tracking-[0.06em]">Monto insuficiente</div>
            <div class="text-[13px] font-semibold">
              Faltan <span class="font-extrabold">{{ formatCurrency(total - receivedAmount) }}</span> para completar el pago.
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2.5 w-full">
        <button
          type="button"
          @click="$emit('update:visible', false)"
          :disabled="isProcessing"
          class="min-h-[48px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          :disabled="!isSufficient || isProcessing"
          @click="handleConfirm"
          class="min-h-[48px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Loader2 v-if="isProcessing" class="w-4 h-4 animate-spin" aria-hidden="true" />
          <Check v-else class="w-4 h-4" aria-hidden="true" />
          <span>Completar facturación</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import { formatCurrency } from '../../utils/calculations'
import { Banknote, AlertTriangle, Check, Loader2 } from 'lucide-vue-next'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  total: {
    type: Number,
    required: true,
    default: 0
  },
  isProcessing: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:visible', 'confirm'])

const receivedAmount = ref(0)
const inputReceivedRef = ref(null)

// Si abre el modal, sugerir el monto o resetear y enfocar
watch(
  () => props.visible,
  (newVal) => {
    if (newVal) {
      // Sugerir redondeo natural hacia arriba o el total
      receivedAmount.value = props.total > 0 ? props.total : 0
      nextTick(() => {
        const inputEl = inputReceivedRef.value?.$el?.querySelector('input')
        if (inputEl) {
          inputEl.focus()
          inputEl.select()
        }
      })
    }
  }
)

// Botones rápidos inteligentes según el total
const quickBills = computed(() => {
  const currentTotal = props.total || 0
  const standardDenominations = [50, 100, 200, 500, 1000]

  // Encontrar la denominación inmediata superior o igual
  const higherDenoms = standardDenominations.filter((d) => d >= currentTotal)
  const chosen = higherDenoms.slice(0, 3)

  // Si el total es muy alto (ej. > 1000), dar opciones como 1500, 2000 o múltiplos
  if (chosen.length < 3) {
    const nextRound500 = Math.ceil(currentTotal / 500) * 500
    const nextRound1000 = Math.ceil(currentTotal / 1000) * 1000
    if (nextRound500 > currentTotal && !chosen.includes(nextRound500)) {
      chosen.push(nextRound500)
    }
    if (nextRound1000 > currentTotal && !chosen.includes(nextRound1000)) {
      chosen.push(nextRound1000)
    }
  }

  const buttons = [
    { label: 'Exacto', sub: 'Sin vuelto', value: currentTotal }
  ]

  chosen.forEach((val) => {
    buttons.push({
      label: `C$ ${val}`,
      sub: 'Billete',
      value: val
    })
  })

  // Limitar a máximo 4 botones para el grid
  return buttons.slice(0, 4)
})

const changeAmount = computed(() => {
  const diff = (Number(receivedAmount.value) || 0) - (Number(props.total) || 0)
  return diff > 0 ? Math.round(diff * 100) / 100 : 0
})

const isSufficient = computed(() => {
  const diff = (Number(receivedAmount.value) || 0) - (Number(props.total) || 0)
  return diff >= -0.01
})

const setQuickAmount = (val) => {
  receivedAmount.value = val
}

const handleConfirm = () => {
  if (!isSufficient.value || props.isProcessing) return
  emit('confirm', {
    amountReceived: Number(receivedAmount.value) || props.total,
    changeGiven: changeAmount.value
  })
}
</script>

<style scoped>
:deep(.p-inputnumber-input),
:deep(.gl-cash-input) {
  text-align: center;
  height: 54px !important;
  padding: 0 16px !important;
  border-radius: 16px !important;
  background: #FFFFFF !important;
  font-size: 24px !important;
  font-weight: 800 !important;
  font-variant-numeric: tabular-nums;
  box-shadow: none !important;
  border: 1.5px solid #E1E4F0 !important;
}

:deep(.gl-cash-input-ok) {
  color: #17714A !important;
  border-color: #17714A !important;
}

:deep(.gl-cash-input-bad) {
  color: #9B2C1F !important;
  border-color: #9B2C1F !important;
}

:deep(.gl-cash-input:enabled:focus) {
  border: 2px solid #23235B !important;
  box-shadow: none !important;
}
</style>
