<template>
  <div class="mn">
    <!-- Menú Más Opciones (Drawer) -->
    <div
      v-if="isMoreOpen"
      class="fixed inset-0 bg-[#181818]/45 z-[60] lg:hidden"
      @click="isMoreOpen = false"
    ></div>

    <div
      class="mn-sheet fixed inset-x-0 bottom-16 z-[60] transition-transform duration-300 ease-out lg:hidden"
      :class="isMoreOpen ? 'translate-y-0' : 'translate-y-[calc(100%+4rem)]'"
      :style="dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : null"
      role="dialog"
      aria-label="Menú principal"
    >
      <!-- Asa para deslizar hacia abajo y cerrar -->
      <div
        class="pt-2 pb-1 flex justify-center touch-none"
        @touchstart.passive="onDragStart"
        @touchmove.passive="onDragMove"
        @touchend="onDragEnd"
        @click="isMoreOpen = false"
      >
        <span class="mn-handle"></span>
      </div>

      <div class="mn-sheet-head">
        <div class="mn-logo"><Package class="w-5 h-5" /></div>
        <div class="flex flex-col min-w-0">
          <span class="text-base font-bold leading-tight truncate">{{ companyStore.currentCompany.shortName }}</span>
          <span class="text-xs text-[#5C5C5C] truncate">{{ companyStore.currentCompany.type }}</span>
        </div>
        <button @click="isMoreOpen = false" class="mn-close" title="Cerrar" aria-label="Cerrar menú">
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="mn-scroll">
        <section v-for="group in navigation" :key="group.title || 'principal'" class="mb-4">
          <span class="mn-group">{{ group.title || 'Principal' }}</span>
          <div class="grid grid-cols-3 gap-2">
            <router-link
              v-for="item in group.items"
              :key="item.path"
              :to="item.path"
              @click="isMoreOpen = false"
              class="mn-tile"
              :class="{ 'mn-tile-active': isActive(item.path) }"
            >
              <span class="mn-tile-ic"><component :is="item.icon" class="w-[22px] h-[22px]" /></span>
              <span class="mn-tile-lbl">{{ item.short || item.name }}</span>
            </router-link>
          </div>
        </section>

        <button @click="handleLogout" class="mn-logout">
          <LogOut class="w-5 h-5 flex-shrink-0" />
          <span>Cerrar Sesión</span>
        </button>
      </div>
    </div>

    <!-- Barra Inferior -->
    <nav class="mn-bottom fixed bottom-0 left-0 right-0 z-[70] flex items-stretch h-16 lg:hidden pb-safe">
      <router-link
        v-for="item in mainItems"
        :key="item.path"
        :to="item.path"
        @click="isMoreOpen = false"
        class="mn-tab"
        :class="{ 'mn-tab-active': isActive(item.path) && !isMoreOpen }"
      >
        <span class="mn-tab-bar"></span>
        <component :is="item.icon" class="w-[22px] h-[22px]" />
        <span class="text-[10px] truncate max-w-full px-1">{{ item.short }}</span>
      </router-link>

      <button
        @click="isMoreOpen = !isMoreOpen"
        class="mn-tab"
        :class="{ 'mn-tab-active': isMoreOpen || moreActive }"
        :aria-expanded="isMoreOpen"
        aria-label="Abrir menú"
      >
        <span class="mn-tab-bar"></span>
        <LayoutGrid class="w-[22px] h-[22px]" />
        <span class="text-[10px]">Menú</span>
      </button>
    </nav>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '../lib/supabaseClient'
import { useCompanyStore } from '../stores/companyStore'
import {
  Home,
  Package,
  ShoppingCart,
  Truck,
  X,
  Users,
  FileText,
  BarChart3,
  Settings,
  LayoutGrid,
  LogOut,
  BookmarkCheck,
  Calculator
} from 'lucide-vue-next'

const isMoreOpen = ref(false)
const route = useRoute()
const companyStore = useCompanyStore()

const isActive = (path) => route.path.startsWith(path)

// Mismas opciones que el menú lateral de escritorio (Sidebar.vue)
const navigation = computed(() => {
  const ventasItems = [
    { name: 'Ofertas / Cotizar', short: 'Ofertas', path: '/ventas/ofertas', icon: ShoppingCart },
    { name: 'Facturas', path: '/ventas/facturas', icon: FileText },
  ]
  if (companyStore.isMotoTech) {
    ventasItems.push({ name: 'Apartados de Cascos', short: 'Apartados', path: '/apartados', icon: BookmarkCheck })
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
    { title: 'Ventas', items: ventasItems },
    {
      title: 'Administración',
      items: [
        { name: 'Reportes', path: '/reportes', icon: BarChart3 },
        { name: 'Cierre de caja', short: 'Cierre', path: '/cierre-caja', icon: Calculator },
        { name: 'Usuarios', path: '/usuarios', icon: Users },
        { name: 'Configuración', path: '/configuracion', icon: Settings },
      ]
    }
  ]
})

// Accesos directos de la barra inferior (en MotoTech se incluye Apartados)
const mainItems = computed(() => {
  const items = [
    { short: 'Inicio', path: '/inicio', icon: Home },
    { short: 'Ofertas', path: '/ventas/ofertas', icon: ShoppingCart },
    { short: 'Inventario', path: '/inventario', icon: Package },
  ]
  if (companyStore.isMotoTech) {
    items.push({ short: 'Apartados', path: '/apartados', icon: BookmarkCheck })
  } else {
    items.push({ short: 'Compras', path: '/compras', icon: Truck })
  }
  return items
})

// Resalta "Menú" cuando la página actual no tiene acceso directo en la barra
const moreActive = computed(() => !mainItems.value.some(i => isActive(i.path)))

// Deslizar el panel hacia abajo para cerrarlo
const dragStart = ref(null)
const dragY = ref(0)
const onDragStart = (e) => { dragStart.value = e.touches[0].clientY }
const onDragMove = (e) => {
  if (dragStart.value === null) return
  dragY.value = Math.max(0, e.touches[0].clientY - dragStart.value)
}
const onDragEnd = () => {
  if (dragY.value > 80) isMoreOpen.value = false
  dragStart.value = null
  dragY.value = 0
}

// Cerrar el panel al cambiar de página
watch(() => route.path, () => { isMoreOpen.value = false })

const handleLogout = async () => {
  await supabase.auth.signOut()
}
</script>

<style scoped>
.mn { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: #14153A; }

.mn-sheet { background: #FFFFFF; border-radius: 22px 22px 0 0; box-shadow: 0 -6px 24px rgba(20, 21, 58, .14); overflow: hidden; }
.mn-handle { width: 40px; height: 5px; border-radius: 3px; background: #E1E4F0; }
.mn-sheet-head { padding: 6px 12px 12px 16px; display: flex; align-items: center; gap: 12px; border-bottom: 1px solid #EAECF5; }
.mn-logo { width: 40px; height: 40px; flex: none; border-radius: 12px; background: #23235B; color: #7FD8BE; display: flex; align-items: center; justify-content: center; }
.mn-close { margin-left: auto; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 50%; background: #F3F5FA; color: #43476B; }
.mn-close:active { background: #E1E4F0; }
.mn-scroll { max-height: 62vh; overflow-y: auto; overscroll-behavior: contain; padding: 14px 14px calc(14px + env(safe-area-inset-bottom)); }

.mn-group { display: block; padding: 0 2px 8px; font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #54587A; }
.mn-tile {
  min-height: 84px; padding: 12px 6px 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 1px solid #E1E4F0; border-radius: 18px; background: #FFFFFF; color: #43476B; text-decoration: none; text-align: center;
  -webkit-tap-highlight-color: transparent; transition: transform .1s, background .1s;
}
.mn-tile:active { transform: scale(.96); background: #F3F5FA; }
.mn-tile-ic { width: 42px; height: 42px; border-radius: 12px; background: #F3F5FA; color: #54587A; display: flex; align-items: center; justify-content: center; }
.mn-tile-lbl { font-size: 12.5px; font-weight: 700; line-height: 1.2; }
.mn-tile-active { border-color: #23235B; background: #E8EAF8; color: #23235B; }
.mn-tile-active .mn-tile-ic { background: #23235B; color: #7FD8BE; }

.mn-logout {
  width: 100%; height: 48px; margin-top: 2px; display: flex; align-items: center; justify-content: center; gap: 10px;
  border: 1px solid #FDE9E3; border-radius: 999px; background: #FDE9E3; color: #9B2C1F; font-size: 14px; font-weight: 700; cursor: pointer;
}
.mn-logout:active { opacity: 0.9; }

.mn-bottom { background: #FFFFFF; border-top: 1px solid #E1E4F0; }
.mn-tab {
  position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  border: 0; background: transparent; color: #54587A; font-weight: 600; text-decoration: none; cursor: pointer;
}
.mn-tab-bar { display: none; }
.mn-tab-active { color: #23235B; font-weight: 800; }
.mn-tile:focus-visible, .mn-tab:focus-visible, .mn-close:focus-visible, .mn-logout:focus-visible { outline: 2px solid #23235B; outline-offset: -2px; }
</style>
