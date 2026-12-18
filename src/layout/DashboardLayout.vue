<template>
  <div class="min-h-screen bg-[#F3F5FA] text-[#14153A] flex relative pb-16 lg:pb-0">
    <Sidebar :isCollapsed="isCollapsed" class="hidden lg:flex" @toggle="toggleSidebar" />
    <div 
      class="flex-1 flex flex-col min-h-screen transition-all duration-200 ease-in-out w-full max-w-full overflow-x-hidden"
      :class="isCollapsed ? 'lg:ml-16' : 'lg:ml-[256px]'"
    >
      <!-- Encabezado GL Solutions · Noche y Menta -->
      <header class="bg-[#FFFFFF] border-b border-[#E1E4F0] h-[64px] px-4 lg:px-8 flex items-center gap-3 lg:gap-4 sticky top-0 z-30">
        <Package class="w-5 h-5 lg:hidden text-[#23235B] flex-shrink-0" />
        <span class="text-[15px] font-extrabold text-[#14153A] truncate">
          <span class="lg:hidden">{{ headerBusinessShortName }}</span>
          <span class="hidden lg:inline">{{ headerBusinessName }}</span>
        </span>

        <template v-if="companyStore.authorizedCompaniesList.length > 1">
          <span class="hidden sm:block w-px h-5 bg-[#E1E4F0] flex-shrink-0"></span>
          <div role="tablist" aria-label="Negocio" class="inline-flex items-center p-1 rounded-full bg-[#F3F5FA] border border-[#E1E4F0]">
            <button
              type="button"
              role="tab"
              v-for="c in companyStore.authorizedCompaniesList"
              :key="c.id"
              :aria-selected="companyStore.activeCompanyId === c.id"
              @click="companyStore.setCompany(c.id)"
              class="px-3.5 py-1.5 rounded-full text-[13px] font-bold transition-colors cursor-pointer border-0"
              :class="companyStore.activeCompanyId === c.id ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
              :title="`Cambiar a ${c.name}`"
            >
              {{ c.id === 'mototech' ? 'MotoTech' : 'Carnicería' }}
            </button>
          </div>
        </template>

        <div class="ml-auto flex items-center gap-3 pl-2.5">
          <div class="text-right hidden sm:flex flex-col items-end">
            <span class="text-[14px] font-bold text-[#14153A] leading-tight">{{ displayName }}</span>
            <span class="text-[12px] text-[#54587A] capitalize">{{ userRole }}</span>
          </div>
          <div class="w-10 h-10 rounded-full bg-[#F4B740] text-[#3A2A00] flex items-center justify-center font-extrabold text-[14px] flex-shrink-0">
            {{ userInitial }}
          </div>
        </div>
      </header>

      <!-- Main Content -->
      <main class="flex-1 p-4 sm:p-6 lg:p-8 w-full overflow-x-hidden">
        <router-view />
      </main>
    </div>

    <!-- Navegación Inferior (Sólo en teléfonos) -->
    <MobileNav />
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import Sidebar from '../components/Sidebar.vue'
import MobileNav from '../components/MobileNav.vue'
import { Package } from 'lucide-vue-next'
import { useCompanyStore } from '../stores/companyStore'
import { useBusinessStore } from '../stores/businessStore'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()
const isCollapsed = ref(false)

const toggleSidebar = () => {
  isCollapsed.value = !isCollapsed.value
}

const headerBusinessName = computed(() => {
  const configured = String(businessStore.settings?.name || '').trim()
  return configured || companyStore.currentCompany.name
})

const headerBusinessShortName = computed(() => {
  const configured = String(businessStore.settings?.name || '').trim()
  return configured || companyStore.currentCompany.shortName
})

watch(
  () => companyStore.activeCompanyId,
  () => {
    businessStore.fetchSettings(true).catch(() => {})
  }
)

onMounted(() => {
  if (!companyStore.userProfile && companyStore.session?.user) {
    companyStore.loadAuthorizedCompanies({ knownSession: companyStore.session })
  }
  businessStore.fetchSettings().catch(() => {})
})

const displayName = computed(() => companyStore.displayName)
const userInitial = computed(() => companyStore.userInitial)
const userRole = computed(() => companyStore.userRole)
</script>

<style scoped>
.topbar {
  background: #fff;
  border-bottom: 1px solid #E5E5E5;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .04);
  font: 13px/1.4 "Barlow", system-ui, sans-serif;
  color: #181818;
}
.biz-tabs { display: flex; gap: 2px; padding: 2px; background: #F3F3F3; border: 1px solid #E5E5E5; border-radius: 4px; flex-shrink: 0; }
.biz-tab { height: 28px; padding: 0 12px; border: 0; border-radius: 3px; background: transparent; color: #5C5C5C; font: 500 13px "Barlow", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
.biz-tab:hover { color: #0B6BCB; }
.biz-tab-active { background: #fff; color: #0B6BCB; font-weight: 700; box-shadow: 0 1px 2px rgba(0, 0, 0, .12); }
@media (min-width: 1024px) { .biz-tab { padding: 0 14px; } }
</style>
