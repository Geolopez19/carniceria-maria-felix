<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Compras
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Órdenes a proveedores, facturas y recepción de mercancía.
        </p>
      </div>

      <!-- Único botón menta de la pantalla principal -->
      <button
        type="button"
        @click.prevent="createPurchase"
        class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 w-full sm:w-auto"
      >
        <Plus class="w-[18px] h-[18px]" stroke-width="2.8" aria-hidden="true" />
        <span>Nueva compra</span>
      </button>
    </div>

    <!-- Tarjetas KPI reales (estilo GL Compras.html) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1">
        <span class="text-[13px] font-semibold text-[#C9CCEB]">Compras del mes</span>
        <span v-if="isInitialLoading" class="gl-sk-dark h-9 w-36 my-0.5"></span>
        <template v-else>
          <span class="text-[28px] sm:text-[30px] font-extrabold tracking-[-0.03em] gl-fade-in">
            {{ formatCurrency(kpiStats.monthTotal) }}
          </span>
          <span class="text-[12px] text-[#C9CCEB]">{{ kpiStats.monthCount }} {{ kpiStats.monthCount === 1 ? 'orden completada' : 'órdenes completadas' }}</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Completadas</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-24 my-0.5"></span>
        <template v-else>
          <span class="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#17714A] gl-fade-in">
            {{ kpiStats.completedCount }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ formatCurrency(kpiStats.completedTotal) }} acumulado</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Borradores</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-20 my-0.5"></span>
        <template v-else>
          <span
            class="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] gl-fade-in"
            :class="kpiStats.draftCount > 0 ? 'text-[#8A4B00]' : 'text-[#14153A]'"
          >
            {{ kpiStats.draftCount }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ formatCurrency(kpiStats.draftTotal) }} sin finalizar</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Con factura prov.</span>
        <span v-if="isInitialLoading" class="gl-sk h-9 w-24 my-0.5"></span>
        <template v-else>
          <span class="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#14153A] gl-fade-in">
            {{ kpiStats.withInvoiceCount }}
          </span>
          <span class="text-[12px] text-[#54587A]">de {{ (purchases || []).length }} órdenes</span>
        </template>
      </div>
    </div>

    <!-- Banner de error o actualización en segundo plano -->
    <QueryBanner
      v-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar el historial de compras."
      @retry="purchasesQuery.refetch()"
    />

    <!-- Tarjeta principal del listado -->
    <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
      <!-- Filtros píldora y búsqueda -->
      <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filtrar compras por estado" class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="opt in statusFilterPills"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="statusFilter === opt.value"
            @click="statusFilter = opt.value"
            class="h-[44px] min-h-[44px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
            :class="statusFilter === opt.value ? 'bg-[#23235B] text-white' : 'bg-[#F3F5FA] text-[#43476B] hover:text-[#14153A]'"
          >
            {{ opt.label }}
          </button>
        </div>

        <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[44px] w-full sm:w-80">
          <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por #, factura o proveedor..."
            aria-label="Buscar compras por número, factura de proveedor o proveedor"
            class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Limpiar búsqueda"
            class="border-0 bg-transparent w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-[#54587A] hover:text-[#14153A] cursor-pointer flex items-center justify-center shrink-0"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </label>
      </div>

      <!-- Skeleton -->
      <div v-if="isInitialLoading" class="p-4">
        <TableSkeleton :rows="7" :columns="6" />
      </div>

      <template v-else>
        <!-- Vista móvil (MCompras.html) -->
        <div class="md:hidden p-4 flex flex-col gap-3 gl-fade-in">
          <div v-if="filteredPurchases.length === 0" class="py-10 text-center text-[14px] text-[#54587A]">
            No hay compras registradas con este filtro.
          </div>

          <button
            v-for="p in filteredPurchases"
            :key="p.id"
            type="button"
            @click="openPurchase(p)"
            class="w-full text-left bg-white border border-[#E1E4F0] rounded-[20px] p-4 flex items-center gap-3 cursor-pointer hover:bg-[#F3F5FA]/60 transition-colors"
          >
            <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[13px] flex items-center justify-center shrink-0">
              {{ getInitials(p.supplier_name) }}
            </div>
            <div class="flex-1 min-w-0 flex flex-col gap-0.5">
              <span class="text-[15px] font-extrabold text-[#14153A] truncate">
                {{ p.supplier_name || 'Sin proveedor' }}
              </span>
              <span class="text-[12px] text-[#54587A] truncate">
                #{{ p.number ?? '—' }}
                <template v-if="p.supplier_invoice_number"> · Fact. {{ p.supplier_invoice_number }}</template>
                · {{ formatShortDate(p.completed_at || p.created_at) }}
              </span>
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <span class="text-[15px] font-extrabold text-[#14153A]">{{ formatCurrency(p.total) }}</span>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap"
                :class="statusPillClass(p.status)"
              >
                {{ statusLabel(p.status) }}
              </span>
            </div>
          </button>
        </div>

        <!-- Vista escritorio -->
        <div class="hidden md:block">
          <DataTable
            :value="filteredPurchases"
            :loading="false"
            paginator
            :rows="15"
            stripedRows
            class="gl-table gl-fade-in"
            @row-click="(e) => openPurchase(e.data)"
            :rowClass="() => 'cursor-pointer'"
          >
            <template #empty>
              <div class="py-10 text-center text-[14px] text-[#54587A]">No hay compras registradas con este filtro.</div>
            </template>

            <Column field="number" header="N.º" style="width: 90px">
              <template #body="{ data }">
                <span class="font-extrabold text-[#14153A]">#{{ data.number ?? '—' }}</span>
              </template>
            </Column>

            <Column field="supplier_invoice_number" header="Factura prov." style="min-width: 140px">
              <template #body="{ data }">
                <span
                  v-if="data.supplier_invoice_number"
                  class="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F3F5FA] border border-[#E1E4F0] text-[#23235B] font-mono text-[12px] font-bold"
                >
                  {{ data.supplier_invoice_number }}
                </span>
                <span v-else class="text-[12px] text-[#54587A]">Sin factura</span>
              </template>
            </Column>

            <Column field="supplier_name" header="Proveedor" style="min-width: 210px">
              <template #body="{ data }">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center text-[12px] font-extrabold shrink-0">
                    {{ getInitials(data.supplier_name) }}
                  </div>
                  <span class="font-bold text-[14px] text-[#14153A] truncate">{{ data.supplier_name || 'Sin proveedor' }}</span>
                </div>
              </template>
            </Column>

            <Column field="created_at" header="Fecha" style="min-width: 135px">
              <template #body="{ data }">
                <div class="flex flex-col">
                  <span class="text-[13.5px] font-semibold text-[#14153A]">{{ formatShortDate(data.completed_at || data.created_at) }}</span>
                  <span class="text-[11px] text-[#54587A]">{{ formatShortTime(data.completed_at || data.created_at) }}</span>
                </div>
              </template>
            </Column>

            <Column field="total" header="Total" headerClass="text-right" bodyClass="text-right" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-extrabold text-[15px] text-[#14153A]">{{ formatCurrency(data.total) }}</span>
              </template>
            </Column>

            <Column field="status" header="Estado" style="min-width: 120px">
              <template #body="{ data }">
                <span
                  class="px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap inline-block"
                  :class="statusPillClass(data.status)"
                >
                  {{ statusLabel(data.status) }}
                </span>
              </template>
            </Column>

            <Column header="Acciones" headerClass="text-center" bodyClass="text-center" style="width: 120px">
              <template #body="{ data }">
                <div class="flex justify-center gap-1">
                  <button
                    type="button"
                    @click.stop="openPurchase(data)"
                    :aria-label="data.status === 'draft' ? 'Editar compra' : 'Ver compra'"
                    :title="data.status === 'draft' ? 'Editar borrador' : 'Ver detalle'"
                    class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                  >
                    <Pencil v-if="data.status === 'draft'" class="w-4 h-4" aria-hidden="true" />
                    <Eye v-else class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    @click.stop="handlePrint(data)"
                    aria-label="Imprimir compra"
                    title="Imprimir comprobante"
                    class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#43476B] flex items-center justify-center cursor-pointer"
                  >
                    <Printer class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </section>

    <!-- Drawer de Detalle / Creación / Edición de Compra -->
    <Drawer
      v-model:visible="drawerVisible"
      position="right"
      class="modern-drawer !w-full lg:!w-[82vw] xl:!w-[1120px]"
      :modal="true"
      :blockScroll="true"
    >
      <template #header>
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
            <ShoppingBag class="w-5 h-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">
                {{ currentPurchase?.id ? 'Compra #' + (currentPurchase?.number || '...') : 'Nueva compra' }}
              </h2>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                :class="statusPillClass(currentPurchase?.status)"
              >
                {{ statusLabel(currentPurchase?.status) }}
              </span>
              <span
                v-if="supplierInvoiceNumber"
                class="px-2.5 py-0.5 rounded-full bg-[#F3F5FA] border border-[#E1E4F0] text-[#23235B] font-mono text-[11px] font-bold"
              >
                Fact. {{ supplierInvoiceNumber }}
              </span>
            </div>
            <span v-if="currentPurchase?.created_at" class="text-[12px] text-[#54587A] block mt-0.5">
              {{ new Date(currentPurchase.created_at).toLocaleString('es-NI') }}
            </span>
          </div>
        </div>
      </template>

      <div class="flex flex-col h-full min-h-0 bg-[#F3F5FA] tabular-nums">
        <div class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          <!-- Factura del proveedor, Fecha y Proveedor -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <section class="lg:col-span-4 bg-white rounded-[24px] border border-[#E1E4F0] p-5 flex flex-col justify-between gap-3.5">
              <div class="flex items-center gap-3 pb-3 border-b border-[#EAECF5]">
                <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                  <FileText class="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Documento y fecha</h3>
                  <p class="m-0 text-[12px] text-[#54587A]">Factura recibida del proveedor</p>
                </div>
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="supplier_invoice_number" class="text-[13px] font-bold text-[#14153A]">
                  N.º factura del proveedor
                </label>
                <input
                  id="supplier_invoice_number"
                  v-model="supplierInvoiceNumber"
                  type="text"
                  :disabled="readOnly"
                  placeholder="Ej. FAC-001234"
                  class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-mono font-bold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label class="text-[13px] font-bold text-[#14153A]">Fecha de compra</label>
                <DatePicker
                  v-model="purchaseDate"
                  dateFormat="dd/mm/yy"
                  showIcon
                  :disabled="readOnly"
                  class="w-full text-sm"
                  placeholder="Seleccionar fecha"
                />
              </div>
            </section>

            <div class="lg:col-span-8">
              <PurchaseSupplierForm
                v-model="supplier"
                :readOnly="readOnly"
                @select="(s) => supplierId = s.id"
              />
            </div>
          </div>

          <!-- Tabla de ítems -->
          <PurchaseItemsTable
            v-model:items="items"
            :readOnly="readOnly"
            :editingCosts="editingCosts"
          />

          <!-- Observaciones + Resumen -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section class="lg:col-span-7 bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden">
              <div class="px-5 py-4 border-b border-[#EAECF5] flex items-center gap-3">
                <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                  <AlignLeft class="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Observaciones</h3>
              </div>
              <div class="p-5">
                <textarea
                  v-model="notes"
                  :disabled="readOnly"
                  rows="4"
                  class="w-full p-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A] resize-none"
                  placeholder="Escribe aquí cualquier nota relevante sobre esta compra..."
                ></textarea>
              </div>
            </section>

            <div class="lg:col-span-5">
              <PurchaseTotals
                :totals="totals"
                v-model:paidFromCash="paidFromCash"
                :readOnly="readOnly"
              />
            </div>
          </div>
        </div>

        <!-- Pie del Drawer -->
        <div class="px-6 py-4 border-t border-[#EAECF5] bg-white flex flex-wrap justify-between items-center gap-3">
          <template v-if="currentPurchase?.status === 'draft'">
            <div>
              <button
                v-if="currentPurchase.id"
                type="button"
                :disabled="isSaving"
                @click.prevent="confirmDeletePurchase"
                title="Eliminar borrador"
                aria-label="Eliminar borrador"
                class="h-[46px] px-4 rounded-full border-0 bg-[#FDE9E3] text-[#9B2C1F] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 class="w-4 h-4" aria-hidden="true" />
                <span>Eliminar</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                type="button"
                :disabled="isSaving"
                @click.prevent="() => savePurchase()"
                class="h-[48px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:bg-[#F3F5FA] disabled:opacity-50"
              >
                <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
                <Save v-else class="w-4 h-4" aria-hidden="true" />
                <span>Guardar borrador</span>
              </button>

              <button
                type="button"
                :disabled="isSaving"
                @click.prevent="confirmFinalize"
                class="h-[48px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
              >
                <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
                <CheckCircle2 v-else class="w-4 h-4" aria-hidden="true" />
                <span>Finalizar compra</span>
              </button>
            </div>
          </template>

          <template v-else-if="editingCosts">
            <span class="text-[13px] font-bold text-[#23235B]">
              Editando solo costos de los productos de esta compra
            </span>

            <div class="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                type="button"
                :disabled="isSaving"
                @click.prevent="cancelEditCosts"
                class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                :disabled="isSaving"
                @click.prevent="saveCompletedCosts"
                class="h-[48px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
              >
                <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
                <Save v-else class="w-4 h-4" aria-hidden="true" />
                <span>Guardar costos</span>
              </button>
            </div>
          </template>

          <template v-else>
            <button
              type="button"
              @click.prevent="handlePrint(currentPurchase)"
              class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Printer class="w-4 h-4" aria-hidden="true" />
              <span>Imprimir</span>
            </button>

            <div class="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                v-if="currentPurchase?.status === 'completed'"
                type="button"
                @click.prevent="startEditCosts"
                class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-[#E8EAF8] text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Pencil class="w-4 h-4" aria-hidden="true" />
                <span>Editar costos</span>
              </button>
              <button
                type="button"
                @click.prevent="revertToDraft"
                class="h-[46px] px-5 rounded-full border border-[#F5D0A9] bg-[#FFF1E0] text-[#8A4B00] font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Pencil class="w-4 h-4" aria-hidden="true" />
                <span>Convertir a borrador</span>
              </button>
              <button
                type="button"
                @click.prevent="drawerVisible = false"
                class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
              >
                Cerrar
              </button>
            </div>
          </template>
        </div>
      </div>
    </Drawer>

    <!-- Diálogo de confirmación global -->
    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import { resolveQueryState } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'
import TableSkeleton from '../components/common/TableSkeleton.vue'
import { 
  listPurchases, 
  getPurchaseItems, 
  createDraftPurchase, 
  upsertPurchaseItems, 
  patchPurchase, 
  finalizePurchase,
  deletePurchase,
  revertPurchaseToDraft,
  updateCompletedPurchaseCosts
} from '../services/compras'
import { formatCurrency, calculatePurchaseTotals } from '../utils/calculations'
import { handleError, showSuccess, showWarning } from '../utils/errorHandler'
import { useConfirm } from 'primevue/useconfirm'
import { useBusinessStore } from '../stores/businessStore'
import { useCompanyStore } from '../stores/companyStore'
import { printPurchase } from '../utils/printPurchase'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Drawer from 'primevue/drawer'
import DatePicker from 'primevue/datepicker'
import ConfirmDialog from 'primevue/confirmdialog'
import {
  Plus,
  Search,
  X,
  Pencil,
  Eye,
  Printer,
  ShoppingBag,
  FileText,
  AlignLeft,
  Trash2,
  Save,
  CheckCircle2
} from 'lucide-vue-next'

// Componentes de compra
import PurchaseSupplierForm from '../components/purchase/PurchaseSupplierForm.vue'
import PurchaseItemsTable from '../components/purchase/PurchaseItemsTable.vue'
import PurchaseTotals from '../components/purchase/PurchaseTotals.vue'

const queryClient = useQueryClient()
const confirm = useConfirm()

// Estados de la lista
const statusFilter = ref('all')
const searchQuery = ref('')

// Fetch de compras
const purchasesQuery = useQuery({
  queryKey: ['purchases'],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => listPurchases({ limit: 100, signal })
})
const { data: purchases } = purchasesQuery
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(purchasesQuery)

const kpiStats = computed(() => {
  const list = purchases.value || []
  const now = new Date()
  const curMonth = now.getMonth()
  const curYear = now.getFullYear()

  let monthTotal = 0
  let monthCount = 0
  let completedCount = 0
  let completedTotal = 0
  let draftCount = 0
  let draftTotal = 0
  let withInvoiceCount = 0

  for (const p of list) {
    const tot = Number(p.total || 0)
    if (p.supplier_invoice_number && String(p.supplier_invoice_number).trim()) {
      withInvoiceCount++
    }
    if (p.status === 'completed') {
      completedCount++
      completedTotal += tot
      const d = new Date(p.completed_at || p.created_at)
      if (!Number.isNaN(d.getTime()) && d.getMonth() === curMonth && d.getFullYear() === curYear) {
        monthCount++
        monthTotal += tot
      }
    } else if (p.status === 'draft') {
      draftCount++
      draftTotal += tot
    }
  }

  return { monthTotal, monthCount, completedCount, completedTotal, draftCount, draftTotal, withInvoiceCount }
})

const statusFilterPills = computed(() => [
  { label: `Todas (${(purchases.value || []).length})`, value: 'all' },
  { label: `Borradores (${kpiStats.value.draftCount})`, value: 'draft' },
  { label: `Completadas (${kpiStats.value.completedCount})`, value: 'completed' }
])

const filteredPurchases = computed(() => {
  let list = purchases.value || []
  if (statusFilter.value !== 'all') {
    list = list.filter(p => p.status === statusFilter.value)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(p =>
      String(p.number ?? '').toLowerCase().includes(q) ||
      (p.supplier_name || '').toLowerCase().includes(q) ||
      (p.supplier_invoice_number || '').toLowerCase().includes(q)
    )
  }
  return list
})

const businessStore = useBusinessStore()
const companyStore = useCompanyStore()
// Estados del detalle
const drawerVisible = ref(false)
const currentPurchase = ref(null)
const items = ref([])
const supplier = ref({ name: '', phone: '', email: '' })
const supplierId = ref(null)
const supplierInvoiceNumber = ref('')
const purchaseDate = ref(new Date())
const notes = ref('')
const paidFromCash = ref(false)
const isSaving = ref(false)
const editingCosts = ref(false)
const originalItemsSnapshot = ref([])

const readOnly = computed(() => currentPurchase.value?.status !== 'draft')
const totals = computed(() => calculatePurchaseTotals(items.value))

// Helpers visuales
const getInitials = (name) => {
  const parts = String(name || '?').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const formatShortDate = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })
}

const formatShortTime = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('es-NI', { hour: '2-digit', minute: '2-digit' })
}

// Funciones
const statusLabel = (s) => ({
  draft: 'Borrador',
  completed: 'Completada',
  cancelled: 'Cancelada'
}[s] || s)

const statusPillClass = (s) => ({
  draft: 'bg-[#FFF1E0] text-[#8A4B00]',
  completed: 'bg-[#E3F6EC] text-[#17714A]',
  cancelled: 'bg-[#FDE9E3] text-[#9B2C1F]'
}[s] || 'bg-[#E8EAF8] text-[#23235B]')

const createPurchase = () => {
  editingCosts.value = false
  originalItemsSnapshot.value = []
  currentPurchase.value = { status: 'draft', number: null }
  items.value = []
  supplier.value = { name: '', phone: '', email: '' }
  supplierId.value = null
  supplierInvoiceNumber.value = ''
  purchaseDate.value = new Date()
  notes.value = ''
  paidFromCash.value = false
  drawerVisible.value = true
}

const openPurchase = async (p) => {
  try {
    editingCosts.value = false
    originalItemsSnapshot.value = []
    currentPurchase.value = p
    supplierId.value = p.supplier_id
    supplier.value = { 
      name: p.supplier_name || '', 
      phone: p.supplier_phone || '', 
      email: p.supplier_email || '' 
    }
    supplierInvoiceNumber.value = p.supplier_invoice_number || ''
    purchaseDate.value = p.completed_at ? new Date(p.completed_at) : (p.created_at ? new Date(p.created_at) : new Date())
    notes.value = p.notes || ''
    paidFromCash.value = Boolean(p.paid_from_cash)
    drawerVisible.value = true
    
    // Cargar items y costos actuales del catálogo como referencia visual
    const its = await getPurchaseItems(p.id)
    const prodIds = [...new Set(its.map(i => i.product_id).filter(Boolean))]
    const prodMap = new Map()
    if (prodIds.length > 0) {
      const { data: prods } = await companyStore.getClient()
        .from('productos')
        .select('id, costo, precio')
        .in('id', prodIds)
      for (const prod of prods || []) prodMap.set(prod.id, prod)
    }
    items.value = its.map(it => {
      const prod = prodMap.get(it.product_id)
      return {
        ...it,
        catalog_cost: Number(prod?.costo ?? it.unit_cost ?? 0) || 0,
        sale_price: Number(prod?.precio ?? 0) || 0
      }
    })
  } catch (err) {
    handleError(err, 'No se pudo abrir la compra')
  }
}

const savePurchase = async (options = {}) => {
  const silent = typeof options === 'boolean' ? options : (options && typeof options === 'object' && options.silent === true)

  if (!supplier.value?.name || !supplier.value.name.trim()) {
    showWarning('Selecciona o ingresa un proveedor')
    return false
  }
  
  try {
    isSaving.value = true
    let purchaseId = currentPurchase.value?.id
    const customDateIso = purchaseDate.value ? new Date(purchaseDate.value).toISOString() : new Date().toISOString()
    
    if (!purchaseId) {
      const created = await createDraftPurchase()
      purchaseId = created.id
      currentPurchase.value = created
    }
    
    await upsertPurchaseItems(items.value.map(i => ({ ...i, purchase_id: purchaseId })), purchaseId)
    
    const updated = await patchPurchase(purchaseId, {
      total: totals.value.total,
      supplier_id: supplierId.value,
      supplier_name: supplier.value.name,
      supplier_phone: supplier.value.phone,
      supplier_email: supplier.value.email,
      supplier_invoice_number: supplierInvoiceNumber.value?.trim() || null,
      created_at: customDateIso,
      notes: notes.value,
      paid_from_cash: Boolean(paidFromCash.value),
      payment_method: paidFromCash.value ? 'efectivo' : (currentPurchase.value?.payment_method === 'efectivo' ? 'transferencia' : (currentPurchase.value?.payment_method || 'transferencia'))
    })
    
    currentPurchase.value = updated
    if (!silent) {
      showSuccess('Compra guardada correctamente')
    }
    queryClient.invalidateQueries({ queryKey: ['purchases'] })
    return true
  } catch (err) {
    handleError(err, 'Error al guardar la compra')
    return false
  } finally {
    if (!silent) {
      isSaving.value = false
    }
  }
}

const confirmFinalize = () => {
  if (isSaving.value) return

  if (!supplier.value?.name || !supplier.value.name.trim()) {
    showWarning('Selecciona o ingresa un proveedor antes de finalizar')
    return
  }

  if (!Array.isArray(items.value) || items.value.length === 0) {
    showWarning('Agrega al menos un producto a la compra')
    return
  }

  const invalidQtyItem = items.value.find((i) => !i.qty || Number(i.qty) <= 0)
  if (invalidQtyItem) {
    showWarning(`Ingresa una cantidad válida mayor a 0 en "${invalidQtyItem.product_name}".`)
    return
  }

  if (companyStore.isCarniceria) {
    const invalidPkgItems = items.value.filter(
      (i) => i.tipo_ingreso === 'paquete' && (!Array.isArray(i.paquetes_list) || i.paquetes_list.length === 0)
    )
    if (invalidPkgItems.length > 0) {
      const names = invalidPkgItems.slice(0, 3).map((i) => i.product_name).join(', ')
      const extra = invalidPkgItems.length > 3 ? ` y ${invalidPkgItems.length - 3} más` : ''
      showWarning(
        `Define los paquetes o cambia el formato a Granel (lbs) antes de finalizar en: ${names}${extra}.`
      )
      return
    }
  }

  confirm.require({
    message: '¿Deseas completar la compra? Esto actualizará el stock de los productos.',
    header: 'Confirmar Abastecimiento',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Sí, finalizar ingreso',
    rejectLabel: 'Cancelar',
    accept: async () => {
      if (isSaving.value) return
      try {
        isSaving.value = true
        const saved = await savePurchase(true)
        if (!saved) {
          isSaving.value = false
          return
        }

        const customDateIso = purchaseDate.value ? new Date(purchaseDate.value).toISOString() : new Date().toISOString()
        await finalizePurchase(currentPurchase.value.id, items.value, customDateIso)
        currentPurchase.value.status = 'completed'
        showSuccess('Abastecimiento completado exitosamente')
        queryClient.invalidateQueries({ queryKey: ['purchases'] })
        queryClient.invalidateQueries({ queryKey: ['productos'] })
        queryClient.invalidateQueries({ queryKey: ['inventario'] })
        queryClient.invalidateQueries({ queryKey: ['cierre-caja'] })
      } catch (err) {
        handleError(err)
      } finally {
        isSaving.value = false
      }
    }
  })
}

const startEditCosts = () => {
  if (currentPurchase.value?.status !== 'completed') return
  originalItemsSnapshot.value = items.value.map(i => ({ ...i }))
  editingCosts.value = true
}

const cancelEditCosts = () => {
  if (originalItemsSnapshot.value.length > 0) {
    items.value = originalItemsSnapshot.value.map(i => ({ ...i }))
  }
  editingCosts.value = false
}

const saveCompletedCosts = async () => {
  if (isSaving.value || !currentPurchase.value?.id) return
  try {
    isSaving.value = true
    const result = await updateCompletedPurchaseCosts(currentPurchase.value.id, items.value)
    if (result?.order) {
      currentPurchase.value = result.order
    }
    items.value = items.value.map(i => ({
      ...i,
      catalog_cost: Number(i.unit_cost) > 0 ? Number(i.unit_cost) : i.catalog_cost
    }))
    editingCosts.value = false
    originalItemsSnapshot.value = []
    showSuccess('Costos actualizados solo para los productos de esta compra')
    queryClient.invalidateQueries({ queryKey: ['purchases'] })
    queryClient.invalidateQueries({ queryKey: ['productos'] })
    queryClient.invalidateQueries({ queryKey: ['inventario'] })
    queryClient.invalidateQueries({ queryKey: ['reportes-completos'] })
    queryClient.invalidateQueries({ queryKey: ['cierre-caja'] })
  } catch (err) {
    handleError(err, 'No se pudieron actualizar los costos')
  } finally {
    isSaving.value = false
  }
}

const revertToDraft = () => {
  confirm.require({
    message: '¿Convertir esta compra a borrador? Se revertirá automáticamente el stock ingresado al inventario y se eliminarán los paquetes no vendidos generados por esta compra (si algún paquete ya fue vendido, la reversión se bloqueará).',
    header: 'Confirmar Edición',
    icon: 'pi pi-info-circle',
    severity: 'warn',
    acceptLabel: 'Activar Edición',
    rejectLabel: 'Cancelar',
    accept: async () => {
      try {
        const updated = await revertPurchaseToDraft(currentPurchase.value.id)
        currentPurchase.value = updated
        showSuccess('La compra ahora es un borrador y puede ser editada')
        queryClient.invalidateQueries({ queryKey: ['purchases'] })
        queryClient.invalidateQueries({ queryKey: ['productos'] })
        queryClient.invalidateQueries({ queryKey: ['inventario'] })
        queryClient.invalidateQueries({ queryKey: ['cierre-caja'] })
      } catch (err) {
        handleError(err)
      }
    }
  })
}

const confirmDeletePurchase = async () => {
  confirm.require({
    message: '¿Eliminar este borrador de compra permanentemente?',
    header: 'Borrar Borrador',
    icon: 'pi pi-trash',
    acceptLabel: 'Sí, eliminar',
    rejectLabel: 'No',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await deletePurchase(currentPurchase.value.id)
        showSuccess('Borrador eliminado')
        drawerVisible.value = false
        queryClient.invalidateQueries({ queryKey: ['purchases'] })
      } catch (err) {
        handleError(err)
      }
    }
  })
}

const handlePrint = async (p) => {
  try {
    const its = await getPurchaseItems(p.id)
    printPurchase({ purchase: p, items: its, business: businessStore.settings })
  } catch (err) {
    handleError(err)
  }
}

onMounted(() => {
  businessStore.fetchSettings()
})
</script>

<style scoped>
:deep(.p-drawer-content) {
  padding: 0 !important;
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
}
</style>

