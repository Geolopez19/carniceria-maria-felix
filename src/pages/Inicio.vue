<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <QueryBanner
      v-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar el resumen del inicio."
      @retry="summaryQuery.refetch()"
    />

    <!-- Héroe -->
    <section class="bg-[#23235B] text-white rounded-[32px] p-6 sm:p-8 flex flex-wrap gap-7 items-center justify-between">
      <div class="flex-1 min-w-0 sm:min-w-[260px] flex flex-col gap-1.5">
        <span class="text-[15px] font-semibold opacity-90">{{ greeting }}, {{ userName }}</span>
        <span class="text-[15px] font-semibold opacity-90 mt-2.5">Ventas del día</span>

        <template v-if="isInitialLoading">
          <span class="gl-sk-dark h-[52px] sm:h-[60px] w-56 my-1"></span>
          <div class="flex flex-wrap items-center gap-2.5 mt-1.5">
            <span class="gl-sk-dark h-[28px] w-36 rounded-full"></span>
            <span class="gl-sk-dark h-[18px] w-28"></span>
          </div>
        </template>
        <template v-else>
          <span class="text-[32px] sm:text-[42px] xl:text-[52px] font-extrabold tracking-[-0.04em] leading-[1.08] break-words gl-fade-in">
            {{ isError ? '—' : formatCurrency(todayTotal) }}
          </span>
          <div class="flex flex-wrap items-center gap-2.5 mt-1.5 gl-fade-in">
            <span class="px-3 py-1 rounded-full bg-white text-[#23235B] text-[13px] font-extrabold">
              {{ isError ? 'Sin datos' : variationLabel }}
            </span>
            <span v-if="!isError" class="text-[13px] opacity-90">
              {{ todayCount }} {{ todayCount === 1 ? 'venta registrada' : 'ventas registradas' }}
            </span>
          </div>
        </template>
      </div>

      <!-- Mini barras 7 días -->
      <div class="w-full sm:w-[300px] flex flex-col gap-2">
        <template v-if="isInitialLoading">
          <div class="h-[118px] flex items-end justify-between gap-2 px-1.5 pb-1">
            <span v-for="(h, i) in [42, 68, 52, 84, 60, 76, 92]" :key="i" class="gl-sk-dark w-7 rounded-lg" :style="{ height: h + 'px' }"></span>
          </div>
          <div class="flex justify-between px-3">
            <span v-for="i in 7" :key="i" class="gl-sk-dark h-3 w-3 rounded"></span>
          </div>
        </template>
        <template v-else>
          <svg
            width="100%"
            viewBox="0 0 280 110"
            role="img"
            aria-label="Ventas de los últimos 7 días"
            class="block gl-fade-in"
          >
            <rect
              v-for="(bar, idx) in weekBars"
              :key="bar.fecha"
              :x="6 + idx * 40"
              :y="bar.y"
              width="28"
              :height="bar.height"
              rx="8"
              :fill="bar.isToday ? '#7FD8BE' : 'rgba(255,255,255,0.35)'"
            />
          </svg>
          <div class="flex justify-between text-[12px] font-semibold opacity-90 px-3">
            <span v-for="bar in weekBars" :key="bar.fecha">{{ bar.dayLabel }}</span>
          </div>
        </template>
      </div>
    </section>

    <!-- Accesos rápidos -->
    <div class="flex flex-wrap gap-2.5">
      <router-link
        to="/ventas/ofertas"
        class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[14px] inline-flex items-center gap-2 no-underline hover:bg-[#F3F5FA] transition-colors"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#23235B" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Registrar venta
      </router-link>
      <router-link
        to="/inventario"
        class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[14px] inline-flex items-center gap-2 no-underline hover:bg-[#F3F5FA] transition-colors"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#23235B" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Agregar producto
      </router-link>
      <router-link
        to="/compras"
        class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[14px] inline-flex items-center gap-2 no-underline hover:bg-[#F3F5FA] transition-colors"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#23235B" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Nueva compra
      </router-link>
      <router-link
        to="/reportes"
        class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[14px] inline-flex items-center gap-2 no-underline hover:bg-[#F3F5FA] transition-colors"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#23235B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 12h16"/><path d="M14 6l6 6-6 6"/>
        </svg>
        Ver reportes
      </router-link>
    </div>

    <!-- Alertas -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
      <!-- Stock bajo -->
      <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-3.5 min-w-0">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-[44px] h-[44px] rounded-[16px] bg-[#FFF1E0] flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>
            </svg>
          </div>
          <div class="flex flex-col leading-tight min-w-0">
            <span class="text-[14px] font-semibold text-[#54587A]">Stock bajo (≤ {{ stockBajoUmbral }})</span>
            <span v-if="isInitialLoading" class="gl-sk h-7 w-32 mt-1"></span>
            <span v-else class="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#14153A] break-words gl-fade-in">
              {{ isError ? '—' : `${lowStockProducts.length} ${lowStockProducts.length === 1 ? 'producto' : 'productos'}` }}
            </span>
          </div>
        </div>
        <div v-if="isInitialLoading" class="flex gap-2">
          <span class="gl-sk h-7 w-32 rounded-full"></span>
          <span class="gl-sk h-7 w-24 rounded-full"></span>
        </div>
        <div v-else-if="!isError && lowStockProducts.length > 0" class="flex flex-wrap gap-2 gl-fade-in">
          <span
            v-for="prod in lowStockProducts.slice(0, 2)"
            :key="prod.id"
            class="px-3 py-1.5 rounded-full bg-[#FFF1E0] text-[#8A4B00] text-[13px] font-bold"
          >
            {{ prod.nombre }} · {{ prod.stock }}
          </span>
          <span
            v-if="lowStockProducts.length > 2"
            class="px-3 py-1.5 rounded-full bg-[#F3F5FA] text-[#43476B] text-[13px] font-bold"
          >
            +{{ lowStockProducts.length - 2 }} más
          </span>
        </div>
        <p v-else-if="!isError" class="text-[13px] text-[#54587A] m-0 gl-fade-in">
          Todo el inventario está con buen nivel de stock.
        </p>
        <router-link to="/inventario" class="text-[14px] font-extrabold text-[#23235B] no-underline hover:underline mt-auto">
          Reponer ahora →
        </router-link>
      </div>

      <!-- Compras pendientes -->
      <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-3.5 min-w-0">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-[44px] h-[44px] rounded-[16px] bg-[#E3F6EC] flex items-center justify-center shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#17714A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5"/>
            </svg>
          </div>
          <div class="flex flex-col leading-tight min-w-0">
            <span class="text-[14px] font-semibold text-[#54587A]">Compras pendientes</span>
            <span v-if="isInitialLoading" class="gl-sk h-7 w-32 mt-1"></span>
            <span v-else class="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[#14153A] break-words gl-fade-in">
              {{ isError ? '—' : `${pendingPurchasesCount} por recibir` }}
            </span>
          </div>
        </div>
        <template v-if="isInitialLoading">
          <span class="gl-sk h-2.5 w-full rounded-[5px]"></span>
          <span class="gl-sk h-3.5 w-52"></span>
        </template>
        <template v-else>
          <div class="h-2.5 rounded-[5px] bg-[#E4E7F2] overflow-hidden gl-fade-in">
            <div
              class="h-2.5 rounded-[5px] bg-[#23235B] transition-all"
              :style="{ width: `${purchasesProgress}%` }"
            ></div>
          </div>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            {{ isError ? 'Sin datos disponibles' : `${completedPurchasesCount} de ${recentPurchases.length} compras completadas recientemente` }}
          </span>
        </template>
        <router-link to="/compras" class="text-[14px] font-extrabold text-[#23235B] no-underline hover:underline mt-auto">
          Ver órdenes →
        </router-link>
      </div>
    </div>

    <!-- Resumen operativo -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Más vendidos hoy -->
      <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
        <div class="flex items-center justify-between">
          <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Más vendidos hoy</h2>
          <router-link to="/reportes" class="text-[13px] font-bold text-[#23235B] no-underline hover:underline">
            Ver reporte
          </router-link>
        </div>

        <div v-if="isInitialLoading" class="flex flex-col gap-4">
          <div v-for="i in 4" :key="i" class="flex flex-col gap-2">
            <div class="flex justify-between gap-4">
              <span class="gl-sk h-4 w-44"></span>
              <span class="gl-sk h-4 w-20"></span>
            </div>
            <span class="gl-sk h-2.5 w-full rounded-[5px]"></span>
          </div>
        </div>
        <div v-else-if="!isError && topProducts.length > 0" class="flex flex-col gap-3.5 gl-fade-in">
          <div v-for="item in topProducts" :key="item.product_id || item.product_name" class="flex flex-col gap-1.5">
            <div class="flex justify-between gap-2 text-[14px] font-bold text-[#14153A]">
              <span class="truncate pr-2">{{ item.product_name }}</span>
              <span class="text-[#54587A] shrink-0">{{ item.cantidad }} · {{ formatCurrency(item.ingresos) }}</span>
            </div>
            <div class="h-2.5 rounded-[5px] bg-[#E4E7F2] overflow-hidden">
              <div
                class="h-2.5 rounded-[5px] bg-[#23235B]"
                :style="{ width: `${Math.max(8, Math.round(((Number(item.ingresos || 0)) / maxTopRevenue) * 100))}%` }"
              ></div>
            </div>
          </div>
        </div>
        <p v-else class="text-[14px] text-[#54587A] m-0 py-4 gl-fade-in">
          {{ isError ? 'No se pudieron cargar los productos vendidos.' : 'Aún no hay ventas registradas el día de hoy.' }}
        </p>
      </div>

      <!-- Últimas compras -->
      <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-0.5">
        <div class="flex items-center justify-between pb-3">
          <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Últimas compras</h2>
          <router-link to="/compras" class="text-[13px] font-bold text-[#23235B] no-underline hover:underline">
            Ver todas
          </router-link>
        </div>

        <div v-if="isInitialLoading" class="flex flex-col">
          <div v-for="i in 4" :key="i" class="flex items-center justify-between gap-3 py-3.5 border-t border-[#EAECF5]">
            <div class="flex flex-col gap-1.5 flex-1">
              <span class="gl-sk h-4 w-48"></span>
              <span class="gl-sk h-3.5 w-24"></span>
            </div>
            <span class="gl-sk h-7 w-24 rounded-full"></span>
          </div>
        </div>
        <div v-else-if="!isError && recentPurchases.length > 0" class="gl-fade-in">
          <div
            v-for="compra in recentPurchases.slice(0, 4)"
            :key="compra.id"
            class="flex items-center justify-between gap-2.5 py-3.5 border-t border-[#EAECF5]"
          >
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-[15px] font-extrabold text-[#14153A] truncate">
                #{{ compra.number || compra.purchase_number || compra.id?.slice(0, 6) }} · {{ compra.supplier_name || 'Proveedor' }}
              </span>
              <span class="text-[13px] text-[#54587A]">
                {{ formatCurrency(compra.total) }}
              </span>
            </div>
            <span
              class="px-3 py-1.5 rounded-full text-[12px] font-extrabold shrink-0"
              :class="compra.status === 'completed' ? 'bg-[#E3F6EC] text-[#17714A]' : 'bg-[#FFF1E0] text-[#8A4B00]'"
            >
              {{ compra.status === 'completed' ? 'Recibida' : 'Por recibir' }}
            </span>
          </div>
        </div>
        <p v-else class="text-[14px] text-[#54587A] m-0 py-4 border-t border-[#EAECF5] gl-fade-in">
          {{ isError ? 'No se pudieron cargar las compras.' : 'No hay compras recientes registradas.' }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useQuery, keepPreviousData } from '@tanstack/vue-query'
import { useCompanyStore } from '../stores/companyStore'
import { useBusinessStore } from '../stores/businessStore'
import { getDashboardSummary } from '../services/reportes'
import { getLocalDateString } from '../utils/dateUtils'
import { resolveQueryState } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()
const userName = computed(() => companyStore.userProfile?.nombre || companyStore.session?.user?.email?.split('@')[0] || 'Usuario')

const stockBajoUmbral = computed(() => {
  const configured = Number(businessStore.settings?.stockBajoUmbral)
  if (Number.isFinite(configured) && configured > 0) return configured
  return companyStore.isMotoTech ? 6 : 10
})

onMounted(() => {
  businessStore.fetchSettings().catch(() => {})
})

const summaryQuery = useQuery({
  queryKey: ['dashboard-summary', computed(() => companyStore.activeCompanyId), stockBajoUmbral],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => {
    const end = new Date()
    const start7 = new Date()
    start7.setDate(end.getDate() - 6)
    start7.setHours(0, 0, 0, 0)

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    return getDashboardSummary(start7.toISOString(), todayStart.toISOString(), end.toISOString(), stockBajoUmbral.value, signal)
  }
})

const { data: summary } = summaryQuery
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(summaryQuery, { isEmpty: () => false })

const salesByDay = computed(() => summary.value?.salesByDay || [])
const topProducts = computed(() => summary.value?.topProducts || [])
const lowStockProducts = computed(() => summary.value?.lowStockProducts || [])
const recentPurchases = computed(() => summary.value?.recentPurchases || [])

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
})

const todayStr = computed(() => getLocalDateString(new Date()))
const yesterdayStr = computed(() => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return getLocalDateString(d)
})

const todayData = computed(() => {
  return salesByDay.value.find(d => d.fecha === todayStr.value) || { total: 0, cantidad: 0 }
})

const yesterdayData = computed(() => {
  return salesByDay.value.find(d => d.fecha === yesterdayStr.value) || { total: 0, cantidad: 0 }
})

const todayTotal = computed(() => Number(todayData.value.total || 0))
const todayCount = computed(() => Number(todayData.value.cantidad || 0))

const variationLabel = computed(() => {
  const yTotal = Number(yesterdayData.value.total || 0)
  if (yTotal === 0) {
    return todayTotal.value > 0 ? '+100% frente a ayer' : '0% frente a ayer'
  }
  const pct = Math.round(((todayTotal.value - yTotal) / yTotal) * 100)
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct}% frente a ayer`
})

const weekBars = computed(() => {
  const days = []
  const dayLetters = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const fecha = getLocalDateString(d)
    const found = salesByDay.value.find(s => s.fecha === fecha)
    days.push({
      fecha,
      dayLabel: dayLetters[d.getDay()],
      total: Number(found?.total || 0),
      isToday: i === 0
    })
  }
  const maxTotal = Math.max(...days.map(d => d.total), 1)
  return days.map(d => {
    const h = Math.max(12, Math.round((d.total / maxTotal) * 88))
    return {
      ...d,
      height: h,
      y: 100 - h
    }
  })
})

const maxTopRevenue = computed(() => {
  return Math.max(...topProducts.value.map(p => Number(p.ingresos || 0)), 1)
})

const pendingPurchasesCount = computed(() => {
  return recentPurchases.value.filter(p => p.status !== 'completed').length
})

const completedPurchasesCount = computed(() => {
  return recentPurchases.value.filter(p => p.status === 'completed').length
})

const purchasesProgress = computed(() => {
  if (recentPurchases.value.length === 0) return 0
  return Math.round((completedPurchasesCount.value / recentPurchases.value.length) * 100)
})

const formatCurrency = (val) => {
  const num = Math.round(Number(val || 0))
  const sign = num < 0 ? '-' : ''
  return `${sign}C$ ` + Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  })
}
</script>

