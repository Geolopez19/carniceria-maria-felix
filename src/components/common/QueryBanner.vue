<template>
  <div v-if="isError" role="alert" class="bg-[#FDE9E3] border border-[#F5C2B4] text-[#9B2C1F] rounded-[20px] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 gl-fade-in">
    <div class="flex items-center gap-2.5 min-w-0">
      <i class="pi pi-exclamation-triangle text-base shrink-0" aria-hidden="true"></i>
      <span class="text-[14px] font-semibold">{{ errorMessage }}</span>
    </div>
    <button
      type="button"
      @click="$emit('retry')"
      class="px-4 py-2 rounded-full bg-white border border-[#F5C2B4] text-[#9B2C1F] text-[13px] font-bold hover:bg-[#FFF5F2] transition-colors cursor-pointer shrink-0"
    >
      Reintentar
    </button>
  </div>

  <div
    v-else-if="isRefreshing"
    aria-live="polite"
    class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-bold gl-fade-in"
  >
    <i class="pi pi-spin pi-spinner text-[11px]" aria-hidden="true"></i>
    <span>{{ refreshingLabel }}</span>
  </div>
</template>

<script setup>
defineProps({
  isError: { type: Boolean, default: false },
  isRefreshing: { type: Boolean, default: false },
  errorMessage: { type: String, default: 'No pudimos cargar los datos. Verifica tu conexión e intenta de nuevo.' },
  refreshingLabel: { type: String, default: 'Actualizando...' }
})

defineEmits(['retry'])
</script>

