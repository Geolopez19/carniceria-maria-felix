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
  }
})
</script>
