<template>
  <!-- Menú lateral claro (diseño Plan Separe 5a) -->
  <aside
    class="sb bg-white border-r border-[#E1E4F0] flex flex-col h-screen fixed left-0 top-0 z-50 transition-all duration-200 ease-in-out"
    :class="[
      isCollapsed ? 'lg:w-16' : 'lg:w-[256px]',
      isMobileOpen ? 'translate-x-0 w-[256px]' : '-translate-x-full lg:translate-x-0'
    ]"
  >
    <!-- Marca -->
    <div class="sb-brand" :class="{ 'justify-center': isCollapsed }">
      <div class="sb-logo"><Package class="w-[18px] h-[18px]" /></div>
      <div v-if="!isCollapsed" class="flex flex-col min-w-0">
        <span class="truncate text-[15px] font-bold leading-tight">{{ sidebarBusinessName }}</span>
        <span class="truncate text-[11px] sb-muted">{{ companyStore.currentCompany.type }}</span>
      </div>
    </div>

    <!-- Botón del borde para colapsar -->
    <button
      @click="toggleSidebar"
      class="sb-toggle hidden lg:flex"
      :title="isCollapsed ? 'Expandir menú' : 'Colapsar menú'"
      :aria-label="isCollapsed ? 'Expandir menú' : 'Colapsar menú'"
    >
      <ChevronLeft class="w-3.5 h-3.5 transition-transform duration-200" :class="{ 'rotate-180': isCollapsed }" />
    </button>

    <nav class="flex-1 px-2 py-2.5 flex flex-col gap-0.5 overflow-y-auto overflow-x-hidden">
      <template v-for="(group, index) in navigation" :key="index">
        <span v-if="group.title && !isCollapsed" class="sb-group">{{ group.title }}</span>
        <span v-else-if="index > 0" class="sb-rule"></span>

        <router-link
          v-for="item in group.items"
          :key="item.path"
          :to="item.path"
          @click="$emit('closeMobile')"
          class="sb-item"
          :class="{ 'sb-item-active': isActive(item.path), 'justify-center': isCollapsed }"
          :title="item.name"
          :aria-label="item.name"
        >
          <span class="sb-bar"></span>
          <component :is="item.icon" class="w-[18px] h-[18px] flex-shrink-0 sb-ic" />
          <span v-if="!isCollapsed" class="truncate">{{ item.name }}</span>
        </router-link>
      </template>
    </nav>

    <div class="p-2 border-t border-[#E5E5E5]">
      <button
        @click="handleLogout"
        class="sb-logout"
        :class="{ 'justify-center': isCollapsed }"
        title="Cerrar Sesión"
        aria-label="Cerrar Sesión"
      >
        <LogOut class="w-[18px] h-[18px] flex-shrink-0" />
        <span v-if="!isCollapsed">Cerrar Sesión</span>
      </button>
    </div>
  </aside>
</template>

<script setup>
import {
  Home,
  Package,
  ShoppingCart,
  Truck,
  BarChart3,
  Users,
  LogOut,
  FileText,
  ChevronLeft,
  Settings,
  BookmarkCheck,
  Calculator
} from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import { supabase } from '../lib/supabaseClient'
import { useCompanyStore } from '../stores/companyStore'
import { useBusinessStore } from '../stores/businessStore'
import { computed } from 'vue'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()
const route = useRoute()

const sidebarBusinessName = computed(() => {
  const configured = String(businessStore.settings?.name || '').trim()
  return configured || companyStore.currentCompany.shortName
})

const props = defineProps({
  isCollapsed: {
    type: Boolean,
    default: false
  },
  isMobileOpen: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['toggle', 'closeMobile'])

const toggleSidebar = () => {
  emit('toggle')
}

const isActive = (path) => route.path.startsWith(path)

const navigation = computed(() => {
  const ventasItems = [
    { name: 'Ofertas / Cotizar', path: '/ventas/ofertas', icon: ShoppingCart },
    { name: 'Facturas', path: '/ventas/facturas', icon: FileText },
  ]

  // En MotoTech agregar Apartados de Cascos
  if (companyStore.isMotoTech) {
    ventasItems.push({ name: 'Apartados de Cascos', path: '/apartados', icon: BookmarkCheck })
  }

  ventasItems.push({ name: 'Clientes', path: '/ventas/clientes', icon: Users })

  return [
    {
      title: null,
      items: [
        { name: 'Inicio', path: '/inicio', icon: Home },
        { name: 'Inventario', path: '/inventario', icon: Package },
        { name: 'Compras', path: '/compras', icon: Truck },
      ]
    },
    {
      title: 'Ventas',
      items: ventasItems
    },
    {
      title: 'Administración',
      items: [
        { name: 'Reportes', path: '/reportes', icon: BarChart3 },
        { name: 'Cierre de caja', path: '/cierre-caja', icon: Calculator },
        { name: 'Usuarios', path: '/usuarios', icon: Users },
        { name: 'Configuración', path: '/configuracion', icon: Settings },
      ]
    }
  ]
})

const handleLogout = async () => {
  await supabase.auth.signOut()
}
</script>

<style scoped>
.sb {
  background: #FFFFFF;
  border-right: 1px solid #E1E4F0;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  color: #14153A;
}
.sb-muted { color: #54587A; }
.sb-brand { height: 64px; padding: 0 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #EAECF5; flex: none; }
.sb-logo { width: 38px; height: 38px; flex: none; border-radius: 12px; background: #23235B; color: #7FD8BE; display: flex; align-items: center; justify-content: center; }
.sb-toggle {
  position: absolute; top: 50px; right: -12px; width: 24px; height: 24px; border-radius: 50%;
  border: 1px solid #E1E4F0; background: #FFFFFF; color: #54587A; align-items: center; justify-content: center;
  cursor: pointer; z-index: 2;
}
.sb-toggle:hover { color: #23235B; border-color: #23235B; }
.sb-group { padding: 14px 14px 6px; font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #54587A; white-space: nowrap; }
.sb-rule { height: 1px; margin: 10px 12px; background: #EAECF5; flex: none; }
.sb-item {
  position: relative; height: 44px; padding: 0 14px; display: flex; align-items: center; gap: 12px; flex: none;
  border-radius: 16px; color: #43476B; font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap;
}
.sb-item:hover { background: #F3F5FA; color: #14153A; }
.sb-ic { color: #54587A; }
.sb-bar { display: none; }
.sb-item-active, .sb-item-active:hover { background: #23235B; color: #FFFFFF; font-weight: 700; }
.sb-item-active .sb-ic { color: #7FD8BE; }
.sb-item:focus-visible, .sb-logout:focus-visible, .sb-toggle:focus-visible { outline: 2px solid #23235B; outline-offset: -2px; }
.sb-logout {
  width: 100%; height: 44px; padding: 0 14px; display: flex; align-items: center; gap: 12px;
  border: 0; border-radius: 16px; background: transparent; color: #43476B; font-size: 15px; font-weight: 600; cursor: pointer;
}
.sb-logout:hover { background: #FDE9E3; color: #9B2C1F; }
</style>
