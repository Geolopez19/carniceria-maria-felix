<template>
  <component :is="activeComponent" />
</template>

<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useCompanyStore } from '../stores/companyStore'

const InventarioCarniceria = defineAsyncComponent(() => import('../apps/carniceria/pages/InventarioCarniceria.vue'))
const InventarioMototech = defineAsyncComponent(() => import('../apps/mototech/pages/InventarioMototech.vue'))

const companyStore = useCompanyStore()

const activeComponent = computed(() => {
  return companyStore.isMotoTech ? InventarioMototech : InventarioCarniceria
})
</script>
