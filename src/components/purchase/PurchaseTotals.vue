<template>
  <section class="bg-white rounded-[24px] border border-[#E1E4F0] p-5 flex flex-col gap-3 tabular-nums">
    <div class="flex items-center gap-3 pb-3 border-b border-[#EAECF5]">
      <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
        <Calculator class="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Resumen de compra</h3>
    </div>

    <div class="flex justify-between items-center text-[14px] text-[#43476B]">
      <span>Subtotal</span>
      <span class="font-bold text-[#14153A]">{{ formatCurrency(totals.subtotal) }}</span>
    </div>

    <div class="flex justify-between items-center text-[14px] text-[#43476B]">
      <span>IVA</span>
      <span class="font-bold text-[#14153A]">{{ formatCurrency(totals.tax_total) }}</span>
    </div>

    <div class="h-px bg-[#EAECF5]"></div>

    <div class="flex justify-between items-baseline bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] px-4 py-3">
      <span class="text-[15px] font-bold text-[#14153A]">Total</span>
      <span class="text-[28px] font-extrabold tracking-[-0.03em] text-[#14153A]">{{ formatCurrency(totals.total) }}</span>
    </div>

    <div class="pt-2 border-t border-[#EAECF5] flex items-center justify-between gap-3">
      <div class="flex flex-col gap-0.5 min-w-0">
        <label for="purchase_paid_from_cash" class="text-[13px] font-bold text-[#14153A] cursor-pointer">
          Pagada con efectivo de caja
        </label>
        <span class="text-[12px] text-[#54587A]">
          {{ paidFromCash ? 'Se descontará del efectivo esperado en el cierre diario.' : 'Compra pagada por transferencia, tarjeta o cuenta externa.' }}
        </span>
      </div>
      <button
        id="purchase_paid_from_cash"
        type="button"
        role="switch"
        :aria-checked="paidFromCash"
        :disabled="readOnly"
        @click="!readOnly && $emit('update:paidFromCash', !paidFromCash)"
        class="w-[56px] h-[32px] rounded-full p-1 border-0 transition-colors shrink-0 relative cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        :class="paidFromCash ? 'bg-[#23235B]' : 'bg-[#C9CCEB]'"
      >
        <span
          class="block w-[24px] h-[24px] rounded-full bg-white transition-transform duration-200"
          :class="paidFromCash ? 'translate-x-[24px]' : 'translate-x-0'"
        ></span>
      </button>
    </div>

    <p class="m-0 text-[12px] text-[#54587A]">
      Suma de los subtotales e impuestos de los productos agregados.
    </p>
  </section>
</template>

<script setup>
import { formatCurrency } from '../../utils/calculations'
import { Calculator } from 'lucide-vue-next'

defineProps({
  totals: {
    type: Object,
    required: true,
    default: () => ({ subtotal: 0, tax_total: 0, total: 0 })
  },
  paidFromCash: {
    type: Boolean,
    default: false
  },
  readOnly: {
    type: Boolean,
    default: false
  }
})

defineEmits(['update:paidFromCash'])
</script>
