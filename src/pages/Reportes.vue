<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Carga de autorización -->
    <div v-if="checkingAuth" class="flex flex-col gap-6">
      <div class="flex justify-between items-center">
        <div class="flex flex-col gap-2">
          <span class="gl-sk h-8 w-44"></span>
          <span class="gl-sk h-4 w-72"></span>
        </div>
        <span class="gl-sk h-12 w-40 rounded-full"></span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-[#23235B] rounded-[24px] p-6 h-32 flex flex-col gap-2"><span class="gl-sk-dark h-4 w-28"></span><span class="gl-sk-dark h-9 w-36"></span></div>
        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-6 h-32 flex flex-col gap-2"><span class="gl-sk h-4 w-28"></span><span class="gl-sk h-9 w-36"></span></div>
        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-6 h-32 flex flex-col gap-2"><span class="gl-sk h-4 w-28"></span><span class="gl-sk h-9 w-36"></span></div>
      </div>
    </div>

    <!-- Acceso restringido -->
    <div v-else-if="!isAdmin" class="flex items-center justify-center py-16">
      <div class="text-center p-8 bg-white rounded-[28px] border border-[#E1E4F0] max-w-md flex flex-col items-center gap-3">
        <div class="w-16 h-16 rounded-[20px] bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center">
          <Lock class="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 class="m-0 text-[22px] font-extrabold text-[#14153A]">Acceso restringido</h2>
        <p class="m-0 text-[14px] text-[#54587A]">Solo los administradores pueden consultar los reportes financieros.</p>
        <button
          type="button"
          @click="$router.push('/inventario')"
          class="mt-2 h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer"
        >
          Ir al inventario
        </button>
      </div>
    </div>

    <template v-else>
      <!-- Encabezado GL Solutions · Noche y Menta -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-col gap-0.5">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
              Reportes
            </h1>
            <span class="px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-bold">
              {{ rangoLabel }}
            </span>
          </div>
          <p class="text-[15px] text-[#54587A] m-0">
            Balance financiero, facturación por día, más vendidos y alertas de inventario.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <!-- Pestañas de período -->
          <div role="tablist" aria-label="Período del reporte" class="inline-flex items-center p-1 bg-white border border-[#E1E4F0] rounded-full gap-1">
            <button
              v-for="opt in periodoOptions"
              :key="opt.value"
              type="button"
              role="tab"
              :aria-selected="periodo === opt.value"
              @click="periodo = opt.value"
              class="h-[40px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
              :class="periodo === opt.value ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
            >
              {{ opt.label }}
            </button>
          </div>

          <template v-if="periodo === 'personalizado'">
            <DatePicker v-model="fechaInicio" placeholder="Inicio" dateFormat="yy-mm-dd" class="w-36" />
            <DatePicker v-model="fechaFin" placeholder="Fin" dateFormat="yy-mm-dd" class="w-36" />
          </template>

          <button
            type="button"
            @click="exportCSV"
            :disabled="reportState.isInitialLoading.value"
            title="Descargar datos en CSV"
            class="h-[48px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors hover:bg-[#F3F5FA] disabled:opacity-50"
          >
            <FileSpreadsheet class="w-4 h-4" aria-hidden="true" />
            <span>CSV</span>
          </button>

          <!-- Único botón menta de la pantalla -->
          <button
            type="button"
            @click="exportDashboardImage"
            :disabled="reportState.isInitialLoading.value || exportingImage"
            class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <ImageDown class="w-4 h-4" aria-hidden="true" />
            <span>{{ exportingImage ? 'Generando...' : 'Descargar imagen' }}</span>
          </button>
        </div>
      </div>

      <!-- Banners -->
      <QueryBanner
        v-if="reportState.isError.value || reportState.isRefreshing.value || stockState.isRefreshing.value"
        :is-error="reportState.isError.value"
        :is-refreshing="reportState.isRefreshing.value || stockState.isRefreshing.value"
        error-message="No pudimos cargar el reporte financiero."
        @retry="reportQuery.refetch()"
      />

      <!-- 3 KPIs principales (Reportes.html) -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-[#23235B] text-white rounded-[24px] p-6 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#C9CCEB]">Ingresos (Ventas)</span>
          <span v-if="reportState.isInitialLoading.value" class="gl-sk-dark h-10 w-40 my-0.5"></span>
          <template v-else>
            <span class="text-[22px] sm:text-[26px] xl:text-[32px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in">
              {{ reportState.isError.value ? '—' : formatCurrency(resumen.ingresos) }}
            </span>
            <span class="text-[13px] text-[#C9CCEB]">{{ resumen.totalVentas }} {{ resumen.totalVentas === 1 ? 'venta registrada' : 'ventas registradas' }}</span>
          </template>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-6 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Compras del período</span>
          <span v-if="reportState.isInitialLoading.value" class="gl-sk h-10 w-40 my-0.5"></span>
          <template v-else>
            <span class="text-[22px] sm:text-[26px] xl:text-[32px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
              {{ reportState.isError.value ? '—' : formatCurrency(resumen.gastos) }}
            </span>
            <span class="text-[13px] text-[#54587A]">{{ resumen.totalCompras }} {{ resumen.totalCompras === 1 ? 'orden de compra' : 'órdenes de compra' }}</span>
          </template>
        </div>

        <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-6 flex flex-col gap-1 min-w-0">
          <span class="text-[13px] font-semibold text-[#54587A]">Ganancia neta</span>
          <span v-if="reportState.isInitialLoading.value" class="gl-sk h-10 w-40 my-0.5"></span>
          <template v-else>
            <span
              class="text-[22px] sm:text-[26px] xl:text-[32px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in"
              :class="resumen.ganancia >= 0 ? 'text-[#17714A]' : 'text-[#9B2C1F]'"
            >
              {{ reportState.isError.value ? '—' : formatCurrency(resumen.ganancia) }}
            </span>
            <span class="text-[13px] text-[#54587A]">
              Costo ítems vendidos: {{ formatCurrency(resumen.costoVendido || 0) }} · Margen {{ profitMarginPct }}%
            </span>
          </template>
        </div>
      </div>

      <!-- Gráfico + Más vendidos (Reportes.html) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <!-- Gráfico Ingresos vs Gastos -->
        <section class="lg:col-span-7 bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">
              Tendencia de ingresos vs gastos
            </h2>
            <span class="text-[13px] text-[#54587A]">Por día</span>
          </div>

          <div v-if="reportState.isInitialLoading.value" class="h-[22rem] flex items-end gap-3 p-4">
            <span v-for="(h, i) in [35, 65, 48, 80, 55, 72, 90, 62, 78, 45, 85, 68]" :key="i" class="gl-sk flex-1" :style="{ height: h + '%' }"></span>
          </div>
          <div v-else class="h-[22rem] gl-fade-in">
            <Chart type="bar" :data="chartData" :options="chartOptions" class="h-full w-full" />
          </div>
        </section>

        <!-- Más vendidos con barras GL -->
        <section class="lg:col-span-5 bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Más vendidos</h2>
            <span class="px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-bold">Top</span>
          </div>

          <div v-if="reportState.isInitialLoading.value" class="flex flex-col gap-4">
            <div v-for="i in 5" :key="i" class="flex flex-col gap-2">
              <span class="gl-sk h-4 w-full"></span>
              <span class="gl-sk h-2.5 w-full rounded-full"></span>
            </div>
          </div>

          <div v-else-if="productosMasVendidos.length === 0" class="flex-1 flex items-center justify-center py-10 text-center text-[14px] text-[#54587A]">
            Sin ventas registradas en este período.
          </div>

          <div v-else class="flex flex-col gap-4 gl-fade-in">
            <div v-for="item in productosMasVendidos" :key="item.product_name" class="flex flex-col gap-1.5">
              <div class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="font-bold text-[#14153A] truncate">{{ item.product_name }}</span>
                <span class="text-[#54587A] font-semibold shrink-0">
                  {{ Number(item.cantidad || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }} · <strong class="text-[#14153A]">{{ formatCurrency(item.ingresos) }}</strong>
                </span>
              </div>
              <div class="h-2.5 rounded-full bg-[#E4E7F2] overflow-hidden">
                <div
                  class="h-full rounded-full bg-[#23235B] transition-all duration-300"
                  :style="{ width: topProductPct(item.ingresos) + '%' }"
                ></div>
              </div>
              <div v-if="item.costo !== undefined && item.ganancia !== undefined" class="flex items-center justify-between text-[12px] text-[#54587A]">
                <span>Costo: {{ formatCurrency(item.costo) }}</span>
                <span class="font-bold" :class="Number(item.ganancia) >= 0 ? 'text-[#17714A]' : 'text-[#9B2C1F]'">
                  Ganancia: {{ formatCurrency(item.ganancia) }}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Facturación y ventas por día -->
      <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
        <div class="px-6 py-5 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <CalendarDays class="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Facturación y ventas por día</h2>
              <p class="m-0 text-[13px] text-[#54587A]">Detalle diario de ventas facturadas, ticket promedio y compras del período</p>
            </div>
          </div>
          <span
            v-if="!reportState.isInitialLoading.value"
            class="px-3.5 py-1.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-extrabold"
          >
            {{ dailyRowsDesc.length }} {{ dailyRowsDesc.length === 1 ? 'día' : 'días' }} · {{ formatCurrency(resumen.ingresos) }}
          </span>
        </div>

        <div v-if="reportState.isInitialLoading.value" class="p-4">
          <TableSkeleton :rows="5" :columns="5" />
        </div>

        <template v-else>
          <!-- Móvil -->
          <div class="md:hidden p-4 flex flex-col gap-2.5 gl-fade-in">
            <div v-if="dailyRowsDesc.length === 0" class="py-8 text-center text-[14px] text-[#54587A]">
              Sin facturación registrada en este período.
            </div>
            <div
              v-for="row in dailyRowsDesc"
              :key="row.fecha"
              class="border border-[#E1E4F0] rounded-[18px] p-3.5 flex flex-col gap-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-[14px] text-[#14153A] capitalize">{{ formatDailyLabel(row.fecha) }}</span>
                <span class="px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">
                  {{ row.ventasCount }} {{ row.ventasCount === 1 ? 'venta' : 'ventas' }}
                </span>
              </div>
              <div class="flex items-baseline justify-between gap-2 text-[13px]">
                <span class="text-[#54587A]">Facturado: <strong class="text-[#14153A] text-[15px]">{{ formatCurrency(row.facturado) }}</strong></span>
                <span class="text-[#54587A]">Prom: {{ formatCurrency(row.ticketPromedio) }}</span>
              </div>
              <div v-if="row.comprasTotal > 0" class="text-[12px] text-[#54587A] pt-1 border-t border-[#EAECF5] flex items-center justify-between">
                <span>Compras ({{ row.comprasCount }})</span>
                <span class="font-bold text-[#43476B]">{{ formatCurrency(row.comprasTotal) }}</span>
              </div>
            </div>
          </div>

          <!-- Escritorio -->
          <div class="hidden md:block">
            <DataTable
              :value="dailyRowsDesc"
              stripedRows
              class="gl-table gl-fade-in"
              :rows="10"
              :paginator="dailyRowsDesc.length > 10"
            >
              <template #empty>
                <div class="py-8 text-center text-[14px] text-[#54587A]">Sin facturación registrada en este período.</div>
              </template>
              <Column field="fecha" header="Fecha">
                <template #body="{ data }">
                  <span class="font-bold text-[#14153A] capitalize">{{ formatDailyLabel(data.fecha) }}</span>
                </template>
              </Column>
              <Column field="ventasCount" header="Ventas / Facturas" headerClass="text-right" bodyClass="text-right" style="width: 160px">
                <template #body="{ data }">
                  <span class="px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-extrabold inline-block">
                    {{ data.ventasCount }} {{ data.ventasCount === 1 ? 'venta' : 'ventas' }}
                  </span>
                </template>
              </Column>
              <Column field="facturado" header="Facturado (Vendido)" headerClass="text-right" bodyClass="text-right" style="width: 190px">
                <template #body="{ data }">
                  <span class="font-extrabold text-[15px] text-[#14153A]">
                    {{ formatCurrency(data.facturado) }}
                  </span>
                </template>
              </Column>
              <Column field="ticketPromedio" header="Ticket promedio" headerClass="text-right" bodyClass="text-right" style="width: 170px">
                <template #body="{ data }">
                  <span class="font-semibold text-[#54587A]">
                    {{ formatCurrency(data.ticketPromedio) }}
                  </span>
                </template>
              </Column>
              <Column field="comprasTotal" header="Compras del día" headerClass="text-right" bodyClass="text-right" style="width: 190px">
                <template #body="{ data }">
                  <span class="font-semibold" :class="data.comprasTotal > 0 ? 'text-[#43476B]' : 'text-[#54587A]'">
                    {{ formatCurrency(data.comprasTotal) }}
                  </span>
                  <span v-if="data.comprasCount > 0" class="text-[12px] text-[#54587A] ml-1">({{ data.comprasCount }})</span>
                </template>
              </Column>
            </DataTable>
          </div>

          <div
            v-if="dailyRowsDesc.length > 0"
            class="px-6 py-3.5 bg-[#F3F5FA] border-t border-[#EAECF5] flex flex-wrap items-center justify-between gap-3 text-[13px] font-bold text-[#23235B]"
          >
            <span>Total del período</span>
            <div class="flex flex-wrap items-center gap-5">
              <span>{{ resumen.totalVentas }} {{ resumen.totalVentas === 1 ? 'venta' : 'ventas' }}</span>
              <span>Facturado: <strong class="text-[#14153A]">{{ formatCurrency(resumen.ingresos) }}</strong></span>
              <span>Ticket prom: <strong class="text-[#14153A]">{{ formatCurrency(ticketPromedioGeneral) }}</strong></span>
              <span>Compras: <strong class="text-[#14153A]">{{ formatCurrency(resumen.gastos) }}</strong></span>
            </div>
          </div>
        </template>
      </section>

      <!-- Alerta de Stock Bajo (carga independiente) -->
      <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
        <div class="px-6 py-5 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-[12px] bg-[#FFF1E0] text-[#8A4B00] flex items-center justify-center shrink-0">
              <AlertTriangle class="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Alerta de stock bajo</h2>
              <p class="m-0 text-[13px] text-[#54587A]">Productos con existencia mayor a 0 y hasta {{ stockBajoUmbral }} unidades</p>
            </div>
          </div>
          <span
            v-if="!stockState.isInitialLoading.value"
            class="px-3 py-1 rounded-full text-[12px] font-extrabold"
            :class="productosStockBajo.length > 0 ? 'bg-[#FFF1E0] text-[#8A4B00]' : 'bg-[#E3F6EC] text-[#17714A]'"
          >
            {{ productosStockBajo.length }} {{ productosStockBajo.length === 1 ? 'producto' : 'productos' }}
          </span>
        </div>

        <QueryBanner
          v-if="stockState.isError.value"
          class="m-4"
          :is-error="true"
          error-message="No pudimos cargar las alertas de stock."
          @retry="stockBajoQuery.refetch()"
        />

        <div v-else-if="stockState.isInitialLoading.value" class="p-4">
          <TableSkeleton :rows="5" :columns="3" />
        </div>

        <template v-else>
          <!-- Móvil -->
          <div class="md:hidden p-4 flex flex-col gap-2.5 gl-fade-in">
            <div v-if="productosStockBajo.length === 0" class="py-8 text-center text-[14px] text-[#54587A]">
              Todo el inventario tiene stock suficiente.
            </div>
            <div
              v-for="p in productosStockBajo"
              :key="p.id || p.nombre"
              class="border border-[#E1E4F0] rounded-[18px] p-3.5 flex items-center justify-between gap-3"
            >
              <span class="font-extrabold text-[14px] text-[#14153A] truncate">{{ p.nombre }}</span>
              <div class="flex items-center gap-2 shrink-0">
                <span class="font-extrabold text-[14px]" :class="p.stock <= 5 ? 'text-[#9B2C1F]' : 'text-[#8A4B00]'">
                  {{ Number(p.stock || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }}
                </span>
                <span
                  class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                  :class="p.stock <= 5 ? 'bg-[#FDE9E3] text-[#9B2C1F]' : 'bg-[#FFF1E0] text-[#8A4B00]'"
                >
                  {{ p.stock <= 5 ? 'Crítico' : 'Bajo' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Escritorio -->
          <div class="hidden md:block">
            <DataTable :value="productosStockBajo" stripedRows class="gl-table gl-fade-in" :rows="5" paginator>
              <template #empty>
                <div class="py-8 text-center text-[14px] text-[#54587A]">Todo el inventario tiene stock suficiente.</div>
              </template>
              <Column field="nombre" header="Producto">
                <template #body="{ data }">
                  <span class="font-bold text-[#14153A]">{{ data.nombre }}</span>
                </template>
              </Column>
              <Column field="stock" header="Existencia" headerClass="text-right" bodyClass="text-right" style="width: 140px">
                <template #body="{ data }">
                  <span class="font-extrabold" :class="data.stock <= 5 ? 'text-[#9B2C1F]' : 'text-[#8A4B00]'">
                    {{ Number(data.stock || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }}
                  </span>
                </template>
              </Column>
              <Column header="Estado" headerClass="text-center" bodyClass="text-center" style="width: 130px">
                <template #body="{ data }">
                  <span
                    class="px-3 py-1 rounded-full text-[11px] font-extrabold inline-block"
                    :class="data.stock <= 5 ? 'bg-[#FDE9E3] text-[#9B2C1F]' : 'bg-[#FFF1E0] text-[#8A4B00]'"
                  >
                    {{ data.stock <= 5 ? 'Crítico' : 'Bajo' }}
                  </span>
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuery, keepPreviousData } from '@tanstack/vue-query'
import { 
  getReportesCompletos, 
  getProductosStockBajo,
  getFechaInicioMes,
  getFechaFinMes,
  getFechaInicioMesAnterior,
  getFechaFinMesAnterior
} from '../services/reportes'
import { useCompanyStore } from '../stores/companyStore'
import { useBusinessStore } from '../stores/businessStore'
import { formatCurrency, buildDailyReportRows, round2 } from '../utils/calculations'
import { formatDateOnly } from '../utils/dateUtils'
import { downloadReportDashboardPNG } from '../utils/downloadImage'
import { handleError } from '../utils/errorHandler'
import { resolveQueryState, isAbortError } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'
import TableSkeleton from '../components/common/TableSkeleton.vue'
import { Lock, ImageDown, FileSpreadsheet, CalendarDays, AlertTriangle } from 'lucide-vue-next'

import DatePicker from 'primevue/datepicker'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Chart from 'primevue/chart'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()

// Estados
const isAdmin = computed(() => companyStore.isAdmin)
const checkingAuth = ref(!companyStore.userProfile)
const periodo = ref('mes-actual')
const fechaInicio = ref(null)
const fechaFin = ref(null)
const exportingImage = ref(false)
const stockBajoUmbral = computed(() => {
  const configured = Number(businessStore.settings?.stockBajoUmbral)
  if (Number.isFinite(configured) && configured > 0) return configured
  return companyStore.isMotoTech ? 6 : 10
})

const dateRange = computed(() => {
  let inicio, fin
  if (periodo.value === 'mes-actual') {
    inicio = getFechaInicioMes()
    fin = getFechaFinMes()
  } else if (periodo.value === 'mes-anterior') {
    inicio = getFechaInicioMesAnterior()
    fin = getFechaFinMesAnterior()
  } else {
    if (fechaInicio.value) {
      const d = new Date(fechaInicio.value)
      inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).toISOString()
    } else {
      inicio = getFechaInicioMes()
    }
    if (fechaFin.value) {
      const d = new Date(fechaFin.value)
      fin = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString()
    } else {
      fin = getFechaFinMes()
    }
  }
  return { inicio, fin }
})

const reportQuery = useQuery({
  queryKey: ['reportes-completos', computed(() => companyStore.activeCompanyId), periodo, computed(() => dateRange.value.inicio), computed(() => dateRange.value.fin)],
  placeholderData: keepPreviousData,
  queryFn: async ({ signal }) => {
    try {
      return await getReportesCompletos(dateRange.value.inicio, dateRange.value.fin, signal)
    } catch (err) {
      if (!isAbortError(err)) handleError(err)
      throw err
    }
  },
  enabled: computed(() => !checkingAuth.value && isAdmin.value)
})

const stockBajoQuery = useQuery({
  queryKey: ['reportes-stock-bajo', computed(() => companyStore.activeCompanyId), stockBajoUmbral],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => getProductosStockBajo(stockBajoUmbral.value, signal),
  enabled: computed(() => !checkingAuth.value && isAdmin.value)
})

const reportData = reportQuery.data
const productosStockBajo = computed(() => stockBajoQuery.data.value || [])
const reportState = resolveQueryState(reportQuery, { isEmpty: () => false })
const stockState = resolveQueryState(stockBajoQuery)

const resumen = computed(() => reportData.value?.resumen || { ingresos: 0, gastos: 0, costoVendido: 0, ganancia: 0, totalVentas: 0, totalCompras: 0 })
const productosMasVendidos = computed(() => reportData.value?.productosMasVendidos || [])

const dailyRowsAsc = computed(() =>
  buildDailyReportRows(reportData.value?.ventasPorDia || [], reportData.value?.comprasPorDia || [])
)
const dailyRowsDesc = computed(() => [...dailyRowsAsc.value].reverse())

const ticketPromedioGeneral = computed(() => {
  const ventas = Number(resumen.value.totalVentas || 0)
  return ventas > 0 ? round2(Number(resumen.value.ingresos || 0) / ventas) : 0
})

const periodoLabel = computed(() => {
  if (periodo.value === 'mes-actual') return 'Mes actual'
  if (periodo.value === 'mes-anterior') return 'Mes anterior'
  return 'Personalizado'
})

const rangoLabel = computed(() => {
  const ini = formatDateOnly(dateRange.value.inicio, { day: '2-digit', month: 'short', year: 'numeric' })
  const fin = formatDateOnly(dateRange.value.fin, { day: '2-digit', month: 'short', year: 'numeric' })
  return `${ini} – ${fin}`
})

const formatDailyLabel = (fechaStr) =>
  formatDateOnly(fechaStr, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })

const profitMarginPct = computed(() => {
  const ing = Number(resumen.value.ingresos || 0)
  if (ing <= 0) return 0
  return Math.round((Number(resumen.value.ganancia || 0) / ing) * 100)
})

const maxTopIngreso = computed(() => {
  if (productosMasVendidos.value.length === 0) return 1
  return Math.max(...productosMasVendidos.value.map(p => Number(p.ingresos || 0)), 1)
})

const topProductPct = (ing) => {
  return Math.max(8, Math.round((Number(ing || 0) / maxTopIngreso.value) * 100))
}

const chartData = computed(() => {
  const rows = dailyRowsAsc.value

  return {
    labels: rows.map(r => {
      const parts = r.fecha.split('-')
      return parts.length === 3 ? `${parts[2]}/${parts[1]}` : r.fecha
    }),
    datasets: [
      {
        label: 'Ingresos (Facturado)',
        backgroundColor: '#23235B',
        borderRadius: 6,
        data: rows.map(r => r.facturado)
      },
      {
        label: 'Gastos (Compras)',
        backgroundColor: '#C9CCEB',
        borderRadius: 6,
        data: rows.map(r => r.comprasTotal)
      }
    ]
  }
})

const chartOptions = ref({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom',
      labels: {
        color: '#43476B',
        font: { family: 'Plus Jakarta Sans, system-ui, sans-serif', weight: '600' }
      }
    },
    tooltip: {
      callbacks: {
        label: (ctx) => {
          const row = dailyRowsAsc.value[ctx.dataIndex]
          const amount = formatCurrency(ctx.parsed.y || 0)
          if (!row) return `${ctx.dataset.label}: ${amount}`
          if (ctx.datasetIndex === 0) {
            return `${ctx.dataset.label}: ${amount} (${row.ventasCount} ${row.ventasCount === 1 ? 'venta' : 'ventas'})`
          }
          return `${ctx.dataset.label}: ${amount} (${row.comprasCount} ${row.comprasCount === 1 ? 'orden' : 'órdenes'})`
        }
      }
    }
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        color: '#54587A',
        callback: (value) => formatCurrency(value)
      },
      grid: { color: '#EAECF5' }
    },
    x: {
      ticks: { color: '#54587A' },
      grid: { display: false }
    }
  }
})

const periodoOptions = [
  { label: 'Mes actual', value: 'mes-actual' },
  { label: 'Mes anterior', value: 'mes-anterior' },
  { label: 'Personalizado', value: 'personalizado' }
]

const exportDashboardImage = async () => {
  if (exportingImage.value) return
  exportingImage.value = true
  try {
    const biz = businessStore.settings || {}
    await downloadReportDashboardPNG({
      business: {
        name: biz.name || (companyStore.isMotoTech ? 'JyG MotoTech' : 'Carnicería María Félix'),
        ruc: biz.ruc || '',
        phone: biz.phone || '',
        logo: biz.logo || (companyStore.isMotoTech ? '/mototech_logo.png' : '/logo.png')
      },
      isMotoTech: companyStore.isMotoTech,
      periodoLabel: periodoLabel.value,
      rangoLabel: rangoLabel.value,
      resumen: resumen.value,
      ventasPorDia: reportData.value?.ventasPorDia || [],
      comprasPorDia: reportData.value?.comprasPorDia || [],
      productosMasVendidos: productosMasVendidos.value,
      productosStockBajo: productosStockBajo.value,
      stockBajoUmbral: stockBajoUmbral.value,
      fileName: `reporte-dashboard-${periodo.value}-${new Date().toISOString().slice(0, 10)}.png`
    })
  } finally {
    exportingImage.value = false
  }
}

const exportCSV = () => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [
    ['Resumen financiero', 'Valor'].map(esc).join(','),
    ['Ingresos', resumen.value.ingresos].map(esc).join(','),
    ['Costo de lo vendido', resumen.value.costoVendido || 0].map(esc).join(','),
    ['Compras del período', resumen.value.gastos].map(esc).join(','),
    ['Ganancia neta', resumen.value.ganancia].map(esc).join(','),
    ['Total ventas', resumen.value.totalVentas].map(esc).join(','),
    ['Total compras', resumen.value.totalCompras].map(esc).join(','),
    '',
    ['Facturación por día', 'Ventas', 'Facturado', 'Ticket promedio', 'Compras'].map(esc).join(','),
    ...dailyRowsDesc.value.map(r => [r.fecha, r.ventasCount, r.facturado, r.ticketPromedio, r.comprasTotal].map(esc).join(',')),
    '',
    ['Más vendidos', 'Cantidad', 'Ingresos'].map(esc).join(','),
    ...productosMasVendidos.value.map(p => [p.product_name, p.cantidad, p.ingresos].map(esc).join(',')),
    '',
    ['Stock bajo', 'Existencia'].map(esc).join(','),
    ...productosStockBajo.value.map(p => [p.nombre, p.stock].map(esc).join(','))
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `reporte-${periodo.value}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(async () => {
  businessStore.fetchSettings().catch(() => {})
  if (!companyStore.userProfile) {
    try {
      await companyStore.loadAuthorizedCompanies()
    } finally {
      checkingAuth.value = false
    }
  } else {
    checkingAuth.value = false
  }
})
</script>
