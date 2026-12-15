<template>
  <div class="w-full p-4 space-y-3" aria-busy="true" aria-label="Cargando registros">
    <div
      v-for="row in rows"
      :key="row"
      class="grid gap-4 items-center py-2.5 border-b border-[#EAECF5] last:border-b-0"
      :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
    >
      <span
        v-for="col in columns"
        :key="col"
        class="gl-sk h-4"
        :class="col === 1 ? 'w-3/4' : col === columns ? 'w-1/2 ml-auto' : 'w-5/6'"
      ></span>
    </div>
  </div>
</template>

<script setup>
defineProps({
  rows: { type: Number, default: 6 },
  columns: { type: Number, default: 5 }
})
</script>

