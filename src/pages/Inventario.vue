<template>
  <component :is="activeComponent" />
</template>

<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useCompanyStore } from '../stores/companyStore'
import { loadWithChunkRetry } from '../utils/chunkReload'

const InventarioCarniceria = defineAsyncComponent(() => loadWithChunkRetry(() => import('../apps/carniceria/pages/InventarioCarniceria.vue')))
const InventarioMototech = defineAsyncComponent(() => loadWithChunkRetry(() => import('../apps/mototech/pages/InventarioMototech.vue')))

const companyStore = useCompanyStore()

const activeComponent = computed(() => {
  return companyStore.isMotoTech ? InventarioMototech : InventarioCarniceria
})
</script>
