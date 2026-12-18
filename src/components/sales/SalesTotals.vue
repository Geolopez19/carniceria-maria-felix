<template>
  <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden tabular-nums">
    <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
          <Calculator class="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Resumen de totales</h3>
      </div>

      <span
        v-if="totals?.pos_fee_total > 0"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-bold"
      >
        <CreditCard class="w-3.5 h-3.5" aria-hidden="true" />
        <span>Recargo tarjeta 5.3%</span>
      </span>
      <span
        v-else-if="applyTax && Number(totals?.tax_total || 0) > 0"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-bold"
      >
        <Check class="w-3.5 h-3.5" aria-hidden="true" />
        <span>IVA {{ IVA_PORCENTAJE }}% aplicado</span>
      </span>
      <span
        v-else
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F3F5FA] text-[#54587A] text-[12px] font-bold"
      >
        <Minus class="w-3.5 h-3.5" aria-hidden="true" />
        <span>Sin IVA (Exento)</span>
      </span>
    </div>

    <div class="p-5 flex flex-col gap-3">
      <!-- Base/Subtotal display -->
      <div
        v-if="isGym"
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px]"
      >
        <span class="font-semibold text-[#43476B]">Precio regular</span>
        <span class="font-bold text-[#14153A]">{{ formatCurrency(round2(totals.subtotal + round2(totals.subtotal * (IVA_PORCENTAJE / 100)))) }}</span>
      </div>
      <div
        v-else
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px]"
      >
        <span class="font-semibold text-[#43476B]">Subtotal</span>
        <span class="font-bold text-[#14153A]">{{ formatCurrency(totals.subtotal) }}</span>
      </div>

      <!-- General discounts -->
      <div
        v-if="totals.discount_total > 0"
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px] text-[#8A4B00]"
      >
        <span class="font-semibold">Descuento</span>
        <span class="font-bold">-{{ formatCurrency(totals.discount_total) }}</span>
      </div>

      <!-- Descuento especial / IVA display -->
      <div
        v-if="isGym"
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px] text-[#23235B]"
      >
        <span class="font-semibold">Descuento especial</span>
        <span class="font-bold">-{{ formatCurrency(round2(totals.subtotal * (IVA_PORCENTAJE / 100))) }}</span>
      </div>
      <div
        v-if="applyTax && Number(totals?.tax_total || 0) > 0"
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px]"
      >
        <span class="font-semibold text-[#43476B]">IVA ({{ IVA_PORCENTAJE }}%)</span>
        <span class="font-bold text-[#14153A]">{{ formatCurrency(totals.tax_total) }}</span>
      </div>

      <!-- Comisión POS (5.3%) visible solo para el vendedor -->
      <div
        v-if="totals?.pos_fee_total > 0"
        class="flex justify-between items-center pb-3 border-b border-[#EAECF5] text-[14px] text-[#23235B]"
      >
        <span class="inline-flex items-center gap-1.5 font-semibold">
          <CreditCard class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Comisión tarjeta POS (5.3%)</span>
        </span>
        <span class="font-bold">+{{ formatCurrency(totals.pos_fee_total) }}</span>
      </div>

      <div class="bg-[#23235B] rounded-[18px] p-4 text-white flex justify-between items-center gap-3 mt-1">
        <div>
          <span class="text-[15px] font-bold text-white block">Total a pagar</span>
          <p v-if="totals?.pos_fee_total > 0" class="m-0 text-[12px] text-[#C9CCEB] mt-0.5">
            Incluye 5.3% comisión de tarjeta POS
          </p>
        </div>
        <span class="text-[28px] font-extrabold tracking-[-0.03em] text-[#7FD8BE] text-right">
          {{ formatCurrency(totals.total) }}
        </span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { formatCurrency, round2 } from '../../utils/calculations'
import { IVA_PORCENTAJE } from '../../constants'
import { Calculator, CreditCard, Check, Minus } from 'lucide-vue-next'

defineProps({
  totals: {
    type: Object,
    required: true,
    default: () => ({ subtotal: 0, tax_total: 0, discount_total: 0, total: 0 })
  },
  applyTax: {
    type: Boolean,
    default: false
  },
  isGym: {
    type: Boolean,
    default: false
  }
})
</script>
