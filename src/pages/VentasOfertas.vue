<template>
  <div class="max-w-7xl mx-auto">
    <!-- Ticket térmico (teletransportado a body para impresión limpia) -->
    <ReceiptTicket :order="printingOrder" :items="printingItems" :business="activeBusiness" />

    <!-- Header GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Ventas
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Gestiona tus ofertas, facturas y cobros.
        </p>
      </div>
      <button
        type="button"
        @click.prevent="createOffer"
        class="h-[50px] px-6 rounded-full bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 border-0 cursor-pointer transition-opacity hover:opacity-90 w-full md:w-auto"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14153A" stroke-width="2.8" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Nueva oferta
      </button>
    </div>

    <!-- Resumen KPIs -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 tabular-nums">
      <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#C9CCEB]">Facturado</span>
        <template v-if="isInitialLoading">
          <span class="gl-sk-dark h-9 w-36 my-0.5"></span>
          <span class="gl-sk-dark h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[30px] font-extrabold tracking-[-0.03em] gl-fade-in">
            {{ isError ? '—' : formatCurrency(kpiStats.facturadoTotal) }}
          </span>
          <span class="text-[13px] text-[#C9CCEB] gl-fade-in">
            {{ isError ? 'Sin datos' : `${kpiStats.facturadoCount} facturas emitidas` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Por cobrar</span>
        <template v-if="isInitialLoading">
          <span class="gl-sk h-9 w-32 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[30px] font-extrabold tracking-[-0.03em] text-[#8A4B00] gl-fade-in">
            {{ isError ? '—' : formatCurrency(kpiStats.porCobrarTotal) }}
          </span>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            {{ isError ? 'Sin datos' : `${kpiStats.porCobrarCount} ventas a crédito` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Ofertas abiertas</span>
        <template v-if="isInitialLoading">
          <span class="gl-sk h-9 w-16 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[30px] font-extrabold tracking-[-0.03em] text-[#14153A] gl-fade-in">
            {{ isError ? '—' : kpiStats.ofertasCount }}
          </span>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            {{ isError ? 'Sin datos' : `${formatCurrency(kpiStats.ofertasTotal)} en juego` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1">
        <span class="text-[13px] font-semibold text-[#54587A]">Total registros</span>
        <template v-if="isInitialLoading">
          <span class="gl-sk h-9 w-16 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[30px] font-extrabold tracking-[-0.03em] text-[#14153A] gl-fade-in">
            {{ isError ? '—' : kpiStats.totalCount }}
          </span>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            Ofertas y facturas
          </span>
        </template>
      </div>
    </div>

    <QueryBanner
      v-if="isError"
      class="mb-4"
      :is-error="isError"
      error-message="No pudimos cargar las ofertas y ventas."
      @retry="offersQuery.refetch()"
    />

    <!-- Historial de Ofertas y Ventas -->
    <div class="bg-white rounded-[28px] border border-[#E1E4F0] overflow-hidden">
      <!-- Search Bar -->
      <div class="px-6 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
        <label class="flex items-center gap-3 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[46px] w-full md:w-96 focus-within:border-2 focus-within:border-[#23235B]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#54587A" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
          </svg>
          <input
            v-model="searchText"
            type="text"
            placeholder="Buscar por cliente o número..."
            class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A] placeholder-[#54587A]"
          />
        </label>
        <QueryBanner v-if="isRefreshing" :is-refreshing="isRefreshing" />
      </div>

      <TableSkeleton v-if="isInitialLoading" :rows="8" :columns="6" />
      <DataTable
        v-else
        :value="offers"
        :loading="false"
        v-model:filters="filters"
        :globalFilterFields="['customer_name', 'invoice_number']"
        paginator
        :rows="15"
        :rowsPerPageOptions="[15, 30, 50]"
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
        stripedRows
        scrollable
        @row-click="onRowClick"
        :rowClass="() => 'cursor-pointer'"
        class="modern-table"
      >
        <Column field="invoice_number" header="#" style="width: 100px">
          <template #body="{ data }">
            <span class="font-extrabold text-[#14153A] tabular-nums">{{
              data.invoice_number ?? data.number ?? "—"
            }}</span>
          </template>
        </Column>
        <Column field="customer_name" header="Cliente">
          <template #body="{ data }">
            <div class="flex items-center gap-3">
              <div
                class="w-10 h-10 rounded-[14px] bg-[#E8EAF8] flex items-center justify-center text-[13px] font-extrabold text-[#23235B] shrink-0"
              >
                {{ data.customer_name?.charAt(0)?.toUpperCase() || "C" }}
              </div>
              <span class="font-bold text-[15px] text-[#14153A]">{{
                data.customer_name
              }}</span>
            </div>
          </template>
        </Column>
        <Column field="status" header="Estado">
          <template #body="{ data }">
            <Tag
              :value="statusLabel(data.status)"
              :severity="statusSeverity(data.status)"
              class="px-3 py-1 rounded-full uppercase text-[11px] font-extrabold"
            />
          </template>
        </Column>
        <Column field="payment_method" header="Pago" style="min-width: 140px">
          <template #body="{ data }">
            <span 
              v-if="data.payment_method" 
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
              :class="data.payment_method === 'credito' ? 'bg-[#FFF1E0] text-[#8A4B00]' : 'bg-[#F3F5FA] text-[#43476B]'"
            >
              <i :class="[getPaymentMethodIcon(data.payment_method), data.payment_method === 'credito' ? 'text-[#8A4B00]' : 'text-[#23235B]']" class="text-[11px]"></i>
              {{ getPaymentMethodLabel(data.payment_method) }}
            </span>
            <span v-else class="text-xs text-[#54587A] italic">—</span>
          </template>
        </Column>
        <Column field="total" header="Total" headerClass="text-right" bodyClass="text-right">
          <template #body="{ data }">
            <span class="font-extrabold text-[#14153A] tabular-nums">{{
              formatCurrency(data.total)
            }}</span>
          </template>
        </Column>
        <Column field="created_at" header="Fecha">
          <template #body="{ data }">
            <span class="text-[13px] text-[#43476B] font-medium">{{
              formatDateTime(data.created_at)
            }}</span>
          </template>
        </Column>
        <Column
          header="Acciones"
          headerClass="text-center"
          bodyClass="text-center"
        >
          <template #body="{ data }">
            <div class="flex justify-center gap-1">
              <Button
                type="button"
                icon="pi pi-pencil"
                severity="info"
                text
                rounded
                aria-label="Editar oferta"
                class="w-11 h-11 min-w-[44px] min-h-[44px]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openOffer(data);
                  }
                "
                v-if="data.status === 'draft'"
                v-tooltip.top="'Editar'"
              />
              <Button
                type="button"
                icon="pi pi-eye"
                severity="secondary"
                text
                rounded
                aria-label="Ver detalles"
                class="w-11 h-11 min-w-[44px] min-h-[44px]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openOffer(data);
                  }
                "
                v-else
                v-tooltip.top="'Ver detalles'"
              />
              <Button
                type="button"
                icon="pi pi-print"
                severity="help"
                text
                rounded
                aria-label="Imprimir cotización o factura"
                class="w-11 h-11 min-w-[44px] min-h-[44px]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handlePrint(data, e, false);
                  }
                "
                v-tooltip.top="'Imprimir'"
              />
              <Button
                type="button"
                icon="pi pi-receipt"
                severity="info"
                text
                rounded
                aria-label="Imprimir ticket"
                class="w-11 h-11 min-w-[44px] min-h-[44px]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handlePrintTicket(data, e, false);
                  }
                "
                v-if="data.status === 'paid'"
                v-tooltip.top="'Imprimir Ticket'"
              />
              <Button
                type="button"
                icon="pi pi-image"
                severity="secondary"
                text
                rounded
                aria-label="Descargar imagen"
                class="w-11 h-11 min-w-[44px] min-h-[44px] text-[#23235B]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDownloadImage(data, e, false);
                  }
                "
                v-tooltip.top="'Descargar Imagen'"
              />
              <Button
                type="button"
                icon="pi pi-download"
                severity="success"
                text
                rounded
                aria-label="Descargar PDF"
                class="w-11 h-11 min-w-[44px] min-h-[44px]"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDownloadPDF(data, e, false);
                  }
                "
                v-tooltip.top="'Descargar PDF'"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Drawer Editor de Oferta -->
    <Drawer
      v-model:visible="drawerVisible"
      position="right"
      class="modern-drawer !w-full lg:!w-[80vw] xl:!w-[1100px]"
      :blockScroll="true"
      :modal="true"
    >
      <template #header>
        <div class="flex items-center gap-4">
          <div
            class="bg-indigo-600 p-3 rounded-xl shadow-lg shadow-indigo-200"
          >
            <i
              :class="
                currentOrder?.status === 'paid'
                  ? 'pi pi-receipt'
                  : 'pi pi-file-edit'
              "
              class="text-white text-2xl"
            ></i>
          </div>
          <div>
            <h2 class="text-2xl font-black text-slate-800">
              {{ currentOrder?.status === "paid" ? "Factura" : "Oferta" }} #{{
                currentOrder?.invoice_number ?? currentOrder?.number ?? "Nueva"
              }}
            </h2>
            <div class="flex items-center gap-2 mt-1">
              <Tag
                :value="statusLabel(currentOrder?.status)"
                :severity="statusSeverity(currentOrder?.status)"
                class="px-2 py-0.5 rounded-md uppercase text-[10px]"
              />
              <span
                v-if="currentOrder?.created_at"
                class="text-xs text-slate-400"
              >
                {{ new Date(currentOrder.created_at).toLocaleString() }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <div class="flex flex-col h-full bg-gradient-to-b from-slate-50 to-white">
        <div class="flex-1 overflow-y-auto p-3 md:p-8 space-y-4 md:space-y-8">
          <!-- Cliente -->
          <SalesCustomerForm
            v-model="customer"
            :readOnly="readOnly"
            @select="customerId = $event.id"
          />

          <!-- Configuración de Oferta: Método de Pago e IVA -->
          <div class="bg-white rounded-xl shadow-md border border-indigo-100 overflow-hidden">
            <div class="bg-gradient-to-r from-slate-50 to-indigo-50/40 px-4 sm:px-6 py-3 border-b border-indigo-100 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div class="bg-indigo-100 p-1.5 rounded-md text-indigo-600">
                  <i class="pi pi-credit-card text-lg"></i>
                </div>
                <h3 class="text-base font-bold text-slate-800">Condiciones de Venta</h3>
              </div>
              <span class="text-xs text-slate-500 font-medium">Requerido para facturar</span>
            </div>

            <div class="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <!-- Método de Pago -->
              <div class="flex flex-col gap-2">
                <label class="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <i class="pi pi-wallet text-indigo-500"></i>
                  Método de Pago <span class="text-xs font-normal text-slate-400 lowercase">(obligatorio para facturar)</span>
                </label>
                <Select
                  v-model="paymentMethod"
                  :options="paymentMethodOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Seleccione un método de pago..."
                  :disabled="readOnly"
                  class="w-full"
                  :class="{ 'p-invalid border-rose-400': paymentMethodError }"
                  @change="paymentMethodError = false"
                >
                  <template #value="slotProps">
                    <div v-if="slotProps.value" class="flex items-center gap-2">
                      <i :class="getPaymentMethodIcon(slotProps.value)" class="text-indigo-600"></i>
                      <span class="font-medium text-slate-800">{{ getPaymentMethodLabel(slotProps.value) }}</span>
                    </div>
                    <span v-else class="text-slate-400">{{ slotProps.placeholder }}</span>
                  </template>
                  <template #option="slotProps">
                    <div class="flex items-center gap-2 py-1">
                      <i :class="slotProps.option.icon" class="text-indigo-600 text-base w-5"></i>
                      <span class="font-medium text-slate-700">{{ slotProps.option.label }}</span>
                    </div>
                  </template>
                </Select>
                <small v-if="paymentMethodError" class="text-rose-500 font-medium flex items-center gap-1">
                  <i class="pi pi-exclamation-circle text-xs"></i> Seleccione un método de pago.
                </small>
                <small v-else class="text-slate-400 text-[11px]">
                  Especifique cómo cancelará o cotiza el cliente.
                </small>
              </div>

              <!-- Cliente Gym Switch -->
              <div class="flex flex-col gap-2">
                <label class="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <i class="pi pi-star text-amber-500"></i>
                  Beneficio Gym
                </label>
                <div 
                  class="flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer select-none"
                  :class="isGym ? 'bg-amber-50/60 border-amber-300 shadow-xs' : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/70'"
                  @click="toggleGym"
                >
                  <div class="flex items-center gap-3">
                    <div 
                      class="w-6 h-6 rounded-md flex items-center justify-center transition-colors border"
                      :class="isGym ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-slate-300 text-transparent'"
                    >
                      <i class="pi pi-check text-xs font-bold"></i>
                    </div>
                    <div>
                      <span class="text-sm font-bold block" :class="isGym ? 'text-amber-800' : 'text-slate-700'">
                        Cliente Gym
                      </span>
                      <span class="text-[11px] block" :class="isGym ? 'text-amber-600 font-medium' : 'text-slate-400'">
                        {{ isGym ? 'Se quita IVA y se muestra descuento' : 'Desactivado' }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Productos -->
          <SalesItemsTable 
            v-model:items="items" 
            :readOnly="readOnly" 
            :applyTax="applyTax" 
          />

          <!-- Resumen de Totales -->
          <SalesTotals 
            :totals="totals" 
            :applyTax="applyTax || totals.tax_total > 0" 
            :isGym="isGym"
          />
        </div>

        <!-- Acciones Fijas en la parte inferior -->
        <div class="p-4 border-t border-indigo-100 bg-white">
          <div class="flex gap-2 flex-wrap justify-center">
            <template v-if="currentOrder?.status === 'draft'">
              <Button
                type="button"
                label="Generar Oferta"
                icon="pi pi-save"
                size="small"
                :loading="isSaving"
                @click.prevent="saveOffer"
                class="bg-indigo-600 !text-white hover:bg-indigo-700 border-0 shadow-md"
                style="color: white !important"
              />
              <Button
                type="button"
                label="Facturar Ahora"
                icon="pi pi-check-circle"
                severity="success"
                size="small"
                :loading="isSaving"
                @click.prevent="handleFacturar"
                class="shadow-md bg-green-600 !text-white hover:bg-green-700 border-0"
                style="color: white !important"
              />
            </template>
            <template v-else-if="currentOrder?.status === 'paid'">
              <Button
                type="button"
                label="Cancelar Venta"
                icon="pi pi-ban"
                severity="danger"
                size="small"
                @click.prevent="handleCancelar"
                class="shadow-md !text-white"
                style="color: white !important"
              />
            </template>
            <Button
              type="button"
              label="Imprimir"
              icon="pi pi-print"
              size="small"
              aria-label="Imprimir cotización o factura"
              @click="
                (e) => {
                  e.preventDefault();
                  handlePrint(currentOrder, e, true);
                }
              "
              v-if="currentOrder?.id || items.length > 0"
              class="min-h-[44px] bg-blue-500 hover:bg-blue-600 border-0 !text-white"
              style="color: white !important"
            />
            <Button
              type="button"
              label="Ticket"
              icon="pi pi-receipt"
              size="small"
              aria-label="Imprimir ticket térmico"
              @click="
                (e) => {
                  e.preventDefault();
                  handlePrintTicket(currentOrder, e, true);
                }
              "
              v-if="currentOrder?.id && currentOrder?.status === 'paid'"
              class="min-h-[44px] bg-cyan-600 hover:bg-cyan-700 border-0 !text-white shadow-md mx-2"
              style="color: white !important"
            />
            <Button
              type="button"
              label="Imagen"
              icon="pi pi-image"
              size="small"
              aria-label="Descargar imagen de cotización o factura"
              @click="
                (e) => {
                  e.preventDefault();
                  handleDownloadImage(currentOrder, e, true);
                }
              "
              v-if="currentOrder?.id || items.length > 0"
              class="min-h-[44px] bg-[#23235B] hover:opacity-90 border-0 !text-white shadow-md"
              style="color: white !important"
            />
            <Button
              type="button"
              label="PDF"
              icon="pi pi-download"
              size="small"
              aria-label="Descargar PDF"
              @click="
                (e) => {
                  e.preventDefault();
                  handleDownloadPDF(currentOrder, e, true);
                }
              "
              v-if="currentOrder?.id || items.length > 0"
              class="min-h-[44px] bg-blue-600 !text-white hover:bg-blue-700 border-0 shadow-md"
              style="color: white !important"
            />
          </div>
        </div>
      </div>
    </Drawer>

    <!-- Modal de Cobro en Efectivo -->
    <PaymentCashDialog
      v-model:visible="cashDialogVisible"
      :total="totals.total"
      :isProcessing="isSaving"
      @confirm="onCashPaymentConfirmed"
    />

    <!-- Confirmation Dialog -->
    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/vue-query";
import { useConfirm } from "primevue/useconfirm";
import { resolveQueryState } from "../composables/useQueryState";
import QueryBanner from "../components/common/QueryBanner.vue";
import TableSkeleton from "../components/common/TableSkeleton.vue";
import {
  listOffers,
  getOrderItems,
  getProductsStockMap,
  createDraftOrder,
  upsertItems,
  deleteOrderItemsNotInList,
  patchOrder,
  finalizeOrder,
  cancelOrder,
} from "../services/ventas";
import { createCustomer } from "../services/clientes";
import { formatCurrency, calculateOrderTotals } from "../utils/calculations";
import { handleError, showSuccess, showWarning } from "../utils/errorHandler";
import { useBusinessStore } from "../stores/businessStore";
import { useCompanyStore } from "../stores/companyStore";
import { printInvoice } from "../utils/printInvoice";
import { downloadInvoicePDF } from "../utils/downloadPDF";
import { downloadQuoteVoucherPNG } from "../utils/downloadImage";
import { formatDateTime } from "../utils/dateUtils";

import SalesCustomerForm from "../components/sales/SalesCustomerForm.vue";
import SalesItemsTable from "../components/sales/SalesItemsTable.vue";
import SalesTotals from "../components/sales/SalesTotals.vue";
import ReceiptTicket from "../components/sales/ReceiptTicket.vue";
import PaymentCashDialog from "../components/sales/PaymentCashDialog.vue";
import { nextTick } from "vue";

import Button from "primevue/button";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Drawer from "primevue/drawer";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import Tooltip from "primevue/tooltip";
import ConfirmDialog from "primevue/confirmdialog";
import InputText from "primevue/inputtext";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import { FilterMatchMode } from "@primevue/core/api";

import Select from "primevue/select";
import { IVA_PORCENTAJE } from "../constants";

const businessStore = useBusinessStore();
const companyStore = useCompanyStore();
const queryClient = useQueryClient();
const confirm = useConfirm();
const vTooltip = Tooltip;

const isMotoTechCompany = computed(
  () => companyStore.isMotoTech || localStorage.getItem("active_company_id") === "mototech"
);

const activeBusiness = computed(() => {
  const isMT = isMotoTechCompany.value;
  const company = companyStore.currentCompany || {};
  const raw = businessStore.settings || {};
  const isStaleCarniceriaDefault =
    isMT &&
    (raw.name === "Carnicería María Félix" ||
      raw.email === "info@carniceriamariafelix.com" ||
      raw.logo === "/logo.png");

  const fallbackLogo = company.logo || (isMT ? "/mototech_logo.png" : "/logo.png");
  const fallbackName = company.name || (isMT ? "JyG MotoTech" : "Carnicería María Félix");
  const fallbackAddress = isMT ? "Managua, Nicaragua" : raw.address || "";

  return {
    ...raw,
    name: (!isStaleCarniceriaDefault && raw.name) || fallbackName,
    logo: (!isStaleCarniceriaDefault && raw.logo) || fallbackLogo,
    address: (!isStaleCarniceriaDefault && raw.address) || fallbackAddress,
    phone: raw.phone || "+505 0000-0000",
    email: isStaleCarniceriaDefault ? "contacto@jygmototech.com" : raw.email || "",
    ruc: isStaleCarniceriaDefault ? "" : raw.ruc || "",
    website: isStaleCarniceriaDefault ? "" : raw.website || "",
    currency: raw.currency || "C$",
  };
});

const ensureBusinessSettings = async () => {
  try {
    await businessStore.fetchSettings();
  } catch (_) {
    // Usar respaldo seguro de activeBusiness
  }
  return activeBusiness.value;
};

// Opciones de métodos de pago
const paymentMethodOptions = [
  { label: "Efectivo", value: "efectivo", icon: "pi pi-money-bill" },
  { label: "Crédito (Pendiente de Pago)", value: "credito", icon: "pi pi-clock" },
  { label: "Tarjeta", value: "tarjeta", icon: "pi pi-credit-card" },
  { label: "Transferencia bancaria", value: "transferencia", icon: "pi pi-send" },
  { label: "Otro", value: "otro", icon: "pi pi-ellipsis-h" },
];

const getPaymentMethodLabel = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.label : val;
};

const getPaymentMethodIcon = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.icon : "pi pi-wallet";
};

// Search and filters
const searchText = ref("");
const filters = ref({
  global: { value: null, matchMode: FilterMatchMode.CONTAINS },
});

// Watch searchText and update filter
watch(searchText, (newVal) => {
  filters.value.global.value = newVal;
});

// Fetch principal
const offersQuery = useQuery({
  queryKey: ["sales-offers"],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => listOffers({ limit: 500, signal }),
});
const { data: offers } = offersQuery;
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(offersQuery);

const kpiStats = computed(() => {
  const list = offers.value || [];
  let facturadoTotal = 0;
  let facturadoCount = 0;
  let porCobrarTotal = 0;
  let porCobrarCount = 0;
  let ofertasTotal = 0;
  let ofertasCount = 0;
  for (const o of list) {
    const t = Number(o.total || 0);
    if (o.status === "paid") {
      facturadoTotal += t;
      facturadoCount += 1;
    } else if (o.status === "draft") {
      ofertasTotal += t;
      ofertasCount += 1;
    }
    if (o.payment_method === "credito" && o.status !== "cancelled") {
      porCobrarTotal += t;
      porCobrarCount += 1;
    }
  }
  return {
    facturadoTotal,
    facturadoCount,
    porCobrarTotal,
    porCobrarCount,
    ofertasTotal,
    ofertasCount,
    totalCount: list.length,
  };
});

onMounted(() => {
  businessStore.fetchSettings();
});

// Estados Editor
const drawerVisible = ref(false);
const currentOrder = ref(null);
const items = ref([]);
const customer = ref({ name: "", phone: "", email: "" });
const customerId = ref(null);
const isSaving = ref(false);

// Nuevos estados para Método de Pago e IVA (por defecto desactivados/vacíos)
const paymentMethod = ref(null);
const paymentMethodError = ref(false);
const applyTax = ref(false);
const isGym = ref(false);
const cashDialogVisible = ref(false);
const amountReceived = ref(0);
const changeGiven = ref(0);

const toggleGym = () => {
  if (readOnly.value) return;
  isGym.value = !isGym.value;
  if (isGym.value && applyTax.value) {
    toggleApplyTax(); // Si se marca Gym y el IVA estaba activo, lo desactivamos
  }
};

const toggleApplyTax = () => {
  if (readOnly.value) return;
  applyTax.value = !applyTax.value;
  // Sincronizar los ítems actuales al nuevo estado de impuesto
  items.value = items.value.map((item) => {
    const taxRate = applyTax.value ? IVA_PORCENTAJE : 0;
    const base = (Number(item.qty) || 0) * (Number(item.unit_price) || 0) - (Number(item.discount) || 0);
    return {
      ...item,
      tax_rate: taxRate,
      line_total: base + base * (taxRate / 100),
    };
  });
};

// Estado para impresión de ticket
const printingOrder = ref(null);
const printingItems = ref([]);

const readOnly = computed(() => currentOrder.value?.status !== "draft");

// Totales calculados incluyendo IVA por ítem (si aplica) y comisión POS (5.3%) si el método de pago es tarjeta
const posFeePercent = computed(() => (paymentMethod.value === "tarjeta" ? 5.3 : 0));
const totals = computed(() => {
  const baseTotals = calculateOrderTotals(items.value, 0, posFeePercent.value);
  const itemTaxTotal = (items.value || []).reduce((acc, item) => {
    const qty = Number(item.qty) || 0;
    const price = Number(item.unit_price) || 0;
    const itemDiscount = Number(item.discount) || 0;
    const base = Math.max(0, qty * price - itemDiscount);
    const rate = Number(item.tax_rate) || 0;
    return acc + (rate > 0 ? base * (rate / 100) : 0);
  }, 0);
  if (itemTaxTotal <= 0) {
    return baseTotals;
  }
  const taxableBase = Math.max(0, baseTotals.subtotal - baseTotals.discount_total) + itemTaxTotal;
  const posFeeTotal = taxableBase * ((posFeePercent.value || 0) / 100);
  return {
    ...baseTotals,
    tax_total: Math.round(itemTaxTotal * 100) / 100,
    pos_fee_total: Math.round(posFeeTotal * 100) / 100,
    total: Math.round((taxableBase + posFeeTotal) * 100) / 100,
  };
});

// Funciones
const statusLabel = (s) =>
  ({
    draft: "Oferta",
    paid: "Pagada",
    cancelled: "Cancelada",
  }[s] || s);

const statusSeverity = (s) =>
  ({
    draft: "warn",
    paid: "success",
    cancelled: "danger",
  }[s] || "info");

const createOffer = () => {
  currentOrder.value = { status: "draft", invoice_number: null };
  items.value = [];
  customer.value = { name: "", phone: "", email: "" };
  customerId.value = null;
  // REGLA PRINCIPAL: Ningún método de pago ni IVA seleccionados por defecto
  paymentMethod.value = null;
  paymentMethodError.value = false;
  applyTax.value = false;
  isGym.value = false;
  amountReceived.value = 0;
  changeGiven.value = 0;
  drawerVisible.value = true;
};

const onRowClick = (e) => {
  if (e.originalEvent) {
    e.originalEvent.preventDefault();
  }
  openOffer(e.data);
};

const openOffer = async (order) => {
  try {
    currentOrder.value = order;
    customer.value = {
      name: order.customer_name || "",
      phone: order.customer_phone || "",
      email: order.customer_email || "",
    };
    customerId.value = order.customer_id;
    // Cargar método de pago guardado o null
    paymentMethod.value = order.payment_method || null;
    paymentMethodError.value = false;
    amountReceived.value = Number(order.amount_received || 0);
    changeGiven.value = Number(order.change_given || 0);
    
    // Cargar estado de IVA respetando lo guardado originalmente
    if (order.apply_tax !== undefined && order.apply_tax !== null) {
      applyTax.value = Boolean(order.apply_tax);
    } else {
      applyTax.value = Number(order.tax_total || order.tax || 0) > 0;
    }
    
    isGym.value = Boolean(order.is_gym);

    drawerVisible.value = true;
    const loadedItems = await getOrderItems(order.id);
    if (
      (order.apply_tax === undefined || order.apply_tax === null) &&
      !applyTax.value &&
      loadedItems.some((it) => Number(it.tax_rate || 0) > 0)
    ) {
      applyTax.value = true;
    }
    if (order.status === "draft" && loadedItems.length > 0) {
      try {
        const isMotoTech = localStorage.getItem("active_company_id") === "mototech";
        const stockMap = await getProductsStockMap(loadedItems.map((i) => i.product_id));
        items.value = loadedItems.map((it) => {
          const p = stockMap.get(it.product_id);
          if (!p || it.package_id) return it;
          return {
            ...it,
            unidad_medida: p.unidad_medida || it.unidad_medida,
            tipo_venta: p.tipo_venta || it.tipo_venta,
            stock_actual: isMotoTech ? Number(p.stock ?? 0) : Number(p.stock_granel ?? p.stock ?? 0),
          };
        });
      } catch (_) {
        items.value = loadedItems;
      }
    } else {
      items.value = loadedItems;
    }
  } catch (err) {
    handleError(err);
  }
};

const getCustomerNameString = () => {
  const rawName = customer.value?.name;
  if (rawName && typeof rawName === "object") {
    return String(rawName.name || "").trim();
  }
  return String(rawName || "").trim();
};

const saveOffer = async (options = { closeDrawerOnSuccess: true }) => {
  const resolvedCustomerName = getCustomerNameString();
  if (!resolvedCustomerName) {
    showWarning("Selecciona un cliente");
    return false;
  }
  if (items.value.length === 0) {
    showWarning("Agrega productos a la oferta");
    return false;
  }

  // Validación: Ningún producto puede tener precio 0 o inválido
  const invalidPriceItem = items.value.find((i) => !i.unit_price || Number(i.unit_price) <= 0);
  if (invalidPriceItem) {
    showWarning(`El producto "${invalidPriceItem.product_name}" tiene precio en C$0.00. Ingrese un precio válido antes de generar la oferta.`);
    return false;
  }

  // Validación: Cantidad debe ser mayor a 0
  const invalidQtyItem = items.value.find((i) => !i.qty || Number(i.qty) <= 0);
  if (invalidQtyItem) {
    showWarning(`El producto "${invalidQtyItem.product_name}" tiene una cantidad inválida.`);
    return false;
  }

  // Validación: Total debe ser mayor a 0
  if (Number(totals.value.total || 0) <= 0) {
    showWarning("El monto total de la oferta debe ser mayor a C$0.00.");
    return false;
  }

  try {
    isSaving.value = true;
    
    if (!customerId.value && resolvedCustomerName) {
      try {
        const newCust = await createCustomer({ 
          name: resolvedCustomerName, 
          phone: customer.value.phone, 
          email: customer.value.email 
        });
        if (newCust && newCust.id) {
          customerId.value = newCust.id;
        }
      } catch (err) {
        console.warn("No se pudo auto-crear el cliente", err);
      }
    }

    let orderId = currentOrder.value.id;
    if (!orderId) {
      const created = await createDraftOrder();
      orderId = created.id;
      currentOrder.value = { ...created, ...currentOrder.value, id: orderId };
    }

    // Sincronizar ítems: eliminar de la BD los ítems que fueron removidos de la oferta
    const activeItemIds = items.value.map((i) => i.id).filter(Boolean);
    await deleteOrderItemsNotInList(orderId, activeItemIds);

    await upsertItems(items.value.map((i) => ({ ...i, order_id: orderId })));

    const isMotoTech = isMotoTechCompany.value;

    const patchPayload = {
      subtotal: Number(totals.value.subtotal) || 0,
      discount_total: Number(totals.value.discount_total) || 0,
      tax_total: Number(totals.value.tax_total) || 0,
      total: Number(totals.value.total) || 0,
      customer_id: customerId.value && typeof customerId.value === 'string' && customerId.value.length > 10 ? customerId.value : null,
      customer_name: resolvedCustomerName || 'Cliente General',
      customer_phone: customer.value.phone?.trim() || null,
      customer_email: customer.value.email?.trim() || null,
      payment_method: paymentMethod.value || null,
      apply_tax: Boolean(applyTax.value || totals.value.tax_total > 0),
      amount_received: Number(amountReceived.value) || 0,
      change_given: Number(changeGiven.value) || 0,
    };

    if (!isMotoTech) {
      patchPayload.discount_percent = Number(totals.value.discount_percent) || 0;
      patchPayload.is_gym = Boolean(isGym.value);
    }

    let updated;
    try {
      updated = await patchOrder(orderId, patchPayload);
    } catch (patchErr) {
      console.warn("Reintentando guardar orden con payload reducido:", patchErr);
      // Reintentar descartando columnas opcionales que podrían no existir en el esquema
      const fallbackPayload = { ...patchPayload };
      delete fallbackPayload.discount_percent;
      delete fallbackPayload.is_gym;
      delete fallbackPayload.amount_received;
      delete fallbackPayload.change_given;
      try {
        updated = await patchOrder(orderId, fallbackPayload);
      } catch (secondErr) {
        delete fallbackPayload.apply_tax;
        delete fallbackPayload.payment_method;
        delete fallbackPayload.customer_id;
        updated = await patchOrder(orderId, fallbackPayload);
      }
    }

    currentOrder.value = {
      ...currentOrder.value,
      ...patchPayload,
      ...updated,
      pos_fee: Number(totals.value.pos_fee_total) || 0,
      pos_fee_total: Number(totals.value.pos_fee_total) || 0,
      amount_received: Number(amountReceived.value) || 0,
      change_given: Number(changeGiven.value) || 0,
    };
    showSuccess("Oferta guardada correctamente");
    await queryClient.invalidateQueries({ queryKey: ["sales-offers"] });
    queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    if (options.closeDrawerOnSuccess) {
      drawerVisible.value = false;
    }
    return true;
  } catch (err) {
    handleError(err);
    return false;
  } finally {
    isSaving.value = false;
  }
};

const executeFinalizeOrder = async () => {
  try {
    isSaving.value = true;

    // Validación previa de ítems con precio 0 o total 0
    const invalidPriceItem = items.value.find((i) => !i.unit_price || Number(i.unit_price) <= 0);
    if (invalidPriceItem) {
      showWarning(`No se puede facturar: El producto "${invalidPriceItem.product_name}" tiene precio en C$0.00.`);
      return;
    }
    if (Number(totals.value.total || 0) <= 0) {
      showWarning("No se puede facturar una venta con total C$0.00.");
      return;
    }

    const saved = await saveOffer({ closeDrawerOnSuccess: false });
    if (!saved) return;

    const finalized = await finalizeOrder(currentOrder.value.id);
    const finalizedOrder = {
      ...currentOrder.value,
      ...(finalized && typeof finalized === "object" ? finalized : {}),
      status: "paid",
      amount_received: Number(amountReceived.value) || 0,
      change_given: Number(changeGiven.value) || 0,
    };
    currentOrder.value = finalizedOrder;

    showSuccess("Venta facturada exitosamente");
    cashDialogVisible.value = false;
    drawerVisible.value = false;
    queryClient.invalidateQueries({ queryKey: ["sales-offers"] });
    queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    queryClient.invalidateQueries({ queryKey: ["productos"] });
    queryClient.invalidateQueries({ queryKey: ["inventario-resumen"] });

    // Ofrecer impresión automática del ticket con vuelto e invoice_number recién asignado
    await handlePrintTicket(finalizedOrder, null, false, items.value);
  } catch (err) {
    if (err?.message && err.message.includes('INSUFFICIENT_STOCK')) {
      const matches = err.message.match(/for product ([a-f0-9-]+) \(need (\d+(\.\d+)?), have (-?\d+(\.\d+)?)\)/);
      if (matches) {
        const productId = matches[1];
        const needed = parseFloat(matches[2]);
        const have = parseFloat(matches[4]);
        const productItem = items.value.find((i) => i.product_id === productId);
        const productName = productItem ? productItem.product_name : 'Producto desconocido';
        showWarning(`Stock insuficiente para "${productName}" (necesitas ${needed}, tienes ${have}). Ejecuta prevent_product_duplicates_and_fix_stock.sql en Supabase para permitir ventas con stock en 0.`);
      } else {
        showWarning('La base de datos todavía bloquea ventas sin stock. Ejecuta prevent_product_duplicates_and_fix_stock.sql en Supabase.');
      }
    } else if (err?.code === '23514' || /productos_stock/i.test(err?.message || '')) {
      showWarning('La base de datos todavía bloquea el stock negativo. Ejecuta el script prevent_product_duplicates_and_fix_stock.sql en Supabase.');
    } else {
      handleError(err, 'No se pudo finalizar la factura');
    }
  } finally {
    isSaving.value = false;
  }
};

const onCashPaymentConfirmed = ({ amountReceived: received, changeGiven: change }) => {
  amountReceived.value = received;
  changeGiven.value = change;
  executeFinalizeOrder();
};

const handleFacturar = async () => {
  if (!customer.value.name) {
    showWarning("Selecciona un cliente");
    return;
  }
  if (items.value.length === 0) {
    showWarning("Agrega productos para facturar");
    return;
  }

  // Validación: Ningún producto puede tener precio 0 o inválido
  const invalidPriceItem = items.value.find((i) => !i.unit_price || Number(i.unit_price) <= 0);
  if (invalidPriceItem) {
    showWarning(`No se puede facturar: El producto "${invalidPriceItem.product_name}" tiene precio en cero (0). Ingrese un precio válido.`);
    return;
  }

  // Validación: Cantidad debe ser mayor a 0
  const invalidQtyItem = items.value.find((i) => !i.qty || Number(i.qty) <= 0);
  if (invalidQtyItem) {
    showWarning(`No se puede facturar: El producto "${invalidQtyItem.product_name}" tiene una cantidad inválida.`);
    return;
  }

  // Validación: Total debe ser mayor a 0
  if (Number(totals.value.total || 0) <= 0) {
    showWarning("No se puede facturar: El monto total de la venta debe ser mayor a C$0.00.");
    return;
  }

  if (!paymentMethod.value) {
    paymentMethodError.value = true;
    showWarning("Seleccione un método de pago.");
    return;
  }

  // Si el método es EFECTIVO, abrir el modal interactivo de billete y vuelto
  if (paymentMethod.value === "efectivo") {
    cashDialogVisible.value = true;
    return;
  }

  const hasNegativeProjection = items.value.some(
    (i) =>
      !i.package_id &&
      String(i.tipo_venta || '').toUpperCase() !== 'SERVICIO' &&
      i.stock_actual !== undefined &&
      i.stock_actual !== null &&
      (Number(i.stock_actual) - Number(i.qty || 0)) < 0
  );
  const negativeNote = hasNegativeProjection
    ? " Algunos productos quedarán en stock negativo temporal hasta que registres la compra."
    : "";

  // Si el método es CRÉDITO (Pendiente de pago)
  if (paymentMethod.value === "credito") {
    confirm.require({
      message: `¿Facturar esta venta al CRÉDITO (Pendiente de Pago)? Se descontará del inventario.${negativeNote}`,
      header: "Confirmar Venta al Crédito",
      icon: "pi pi-clock",
      acceptLabel: "Sí, facturar crédito",
      rejectLabel: "Cancelar",
      acceptClass: "p-button-warning",
      accept: async () => {
        await executeFinalizeOrder();
      },
    });
    return;
  }

  // Si no es efectivo ni crédito (tarjeta, transferencia, etc.), confirmar directamente
  confirm.require({
    message: `¿Convertir esta oferta en factura? Se descontará del stock.${negativeNote}`,
    header: "Confirmar Facturación",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Sí, facturar",
    rejectLabel: "Cancelar",
    accept: async () => {
      await executeFinalizeOrder();
    },
  });
};

const handleCancelar = async () => {
  confirm.require({
    message: "¿Cancelar esta venta? Esta acción no se puede deshacer.",
    header: "Confirmar Cancelación",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Sí, cancelar",
    rejectLabel: "No",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        isSaving.value = true;
        await cancelOrder(currentOrder.value.id);
        showSuccess("Venta cancelada");
        drawerVisible.value = false;
        queryClient.invalidateQueries({ queryKey: ["sales-offers"] });
    queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      } catch (err) {
        handleError(err);
      } finally {
        isSaving.value = false;
      }
    },
  });
};

const normalizeItemsSnapshot = (rawItems = []) =>
  (rawItems || []).map((it) => {
    const qty = Number(it.qty) || 0;
    const unitPrice = Number(it.unit_price) || 0;
    const discount = Number(it.discount) || 0;
    const taxRate = Number(it.tax_rate) || 0;
    const base = Math.max(0, qty * unitPrice - discount);
    const computedLine = Math.round((base + base * (taxRate / 100)) * 100) / 100;
    const rawLine = Number(it.line_total);
    return {
      ...it,
      product_name: it.product_name || "Producto",
      qty,
      unit_price: unitPrice,
      discount,
      tax_rate: taxRate,
      line_total: Number.isFinite(rawLine) && rawLine > 0 ? rawLine : computedLine,
    };
  });

const hydrateOrderSnapshot = (baseOrder = {}, normalizedItems = []) => {
  const itemsSubtotal = normalizedItems.reduce((acc, it) => {
    const base = Math.max(0, (Number(it.qty) || 0) * (Number(it.unit_price) || 0) - (Number(it.discount) || 0));
    return acc + base;
  }, 0);
  const itemsTax = normalizedItems.reduce((acc, it) => {
    const base = Math.max(0, (Number(it.qty) || 0) * (Number(it.unit_price) || 0) - (Number(it.discount) || 0));
    return acc + (Number(it.tax_rate) > 0 ? base * (Number(it.tax_rate) / 100) : 0);
  }, 0);

  const rawSubtotal = Number(baseOrder.subtotal);
  const subtotal = Number.isFinite(rawSubtotal) && rawSubtotal > 0
    ? rawSubtotal
    : Math.round(itemsSubtotal * 100) / 100;

  const discountPercent = Number(baseOrder.discount_percent || 0) || 0;
  let discountTotal = Number(baseOrder.discount_total ?? baseOrder.discount ?? 0) || 0;
  if (discountTotal <= 0 && discountPercent > 0 && subtotal > 0) {
    discountTotal = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  }

  const rawTax = baseOrder.tax_total ?? baseOrder.tax;
  const taxTotal = rawTax !== undefined && rawTax !== null && Number.isFinite(Number(rawTax)) && Number(rawTax) > 0
    ? Number(rawTax)
    : Math.round(itemsTax * 100) / 100;

  const baseAfterDiscountAndTax = Math.max(0, subtotal - discountTotal) + taxTotal;
  const rawOrderTotal = Number(baseOrder.total || 0);
  const isTarjeta = String(baseOrder.payment_method || "").toLowerCase() === "tarjeta";

  let posFee = Number(baseOrder.pos_fee ?? baseOrder.pos_fee_total ?? 0) || 0;
  if (posFee <= 0 && isTarjeta) {
    if (rawOrderTotal > baseAfterDiscountAndTax + 0.01) {
      posFee = Math.round((rawOrderTotal - baseAfterDiscountAndTax) * 100) / 100;
    } else if (rawOrderTotal <= 0 && baseAfterDiscountAndTax > 0) {
      posFee = Math.round(baseAfterDiscountAndTax * 0.053 * 100) / 100;
    }
  }

  const total = rawOrderTotal > 0
    ? rawOrderTotal
    : Math.round((baseAfterDiscountAndTax + posFee) * 100) / 100;

  return {
    ...baseOrder,
    status: baseOrder.status || "draft",
    invoice_number: baseOrder.invoice_number ?? null,
    number: baseOrder.number ?? null,
    customer_name: String(baseOrder.customer_name || "").trim() || "Cliente General",
    customer_phone: baseOrder.customer_phone || "",
    customer_email: baseOrder.customer_email || "",
    payment_method: baseOrder.payment_method || null,
    apply_tax: baseOrder.apply_tax !== undefined && baseOrder.apply_tax !== null
      ? Boolean(baseOrder.apply_tax)
      : taxTotal > 0,
    is_gym: Boolean(baseOrder.is_gym),
    subtotal,
    discount_total: discountTotal,
    discount: discountTotal,
    discount_percent: discountPercent,
    tax_total: taxTotal,
    pos_fee: posFee,
    pos_fee_total: posFee,
    total,
    amount_received: Number(baseOrder.amount_received || 0) || 0,
    change_given: Number(baseOrder.change_given || 0) || 0,
    notes: baseOrder.notes || "",
  };
};

const resolveOrderDocumentData = async (order, fromDrawer = false, preloadedItems = null) => {
  const business = await ensureBusinessSettings();
  const base = order || currentOrder.value || {};

  const isEditableDrawer = Boolean(fromDrawer && drawerVisible.value && !readOnly.value);

  let rawItems = Array.isArray(preloadedItems) ? preloadedItems : null;
  if (!rawItems) {
    if (isEditableDrawer) {
      rawItems = items.value;
    } else if (fromDrawer && drawerVisible.value) {
      rawItems = items.value.length > 0 ? items.value : (base.id ? await getOrderItems(base.id) : []);
    } else {
      rawItems = base.id ? await getOrderItems(base.id) : [];
    }
  }

  const itemsSnapshot = normalizeItemsSnapshot(rawItems);

  if (isEditableDrawer) {
    const liveCustomerName = getCustomerNameString() || base.customer_name || "Cliente General";
    const orderSnapshot = {
      ...(currentOrder.value || {}),
      ...base,
      status: currentOrder.value?.status || base.status || "draft",
      invoice_number: currentOrder.value?.invoice_number ?? base.invoice_number ?? null,
      number: currentOrder.value?.number ?? base.number ?? null,
      created_at: currentOrder.value?.created_at || base.created_at || new Date().toISOString(),
      customer_id: customerId.value ?? currentOrder.value?.customer_id ?? base.customer_id ?? null,
      customer_name: liveCustomerName,
      customer_phone: String(customer.value?.phone || "").trim(),
      customer_email: String(customer.value?.email || "").trim(),
      payment_method: paymentMethod.value || null,
      apply_tax: Boolean(applyTax.value || totals.value.tax_total > 0),
      is_gym: Boolean(isGym.value),
      subtotal: Number(totals.value.subtotal) || 0,
      discount_total: Number(totals.value.discount_total) || 0,
      discount: Number(totals.value.discount_total) || 0,
      discount_percent: Number(totals.value.discount_percent) || 0,
      tax_total: Number(totals.value.tax_total) || 0,
      pos_fee: Number(totals.value.pos_fee_total) || 0,
      pos_fee_total: Number(totals.value.pos_fee_total) || 0,
      total: Number(totals.value.total) || 0,
      amount_received: Number(amountReceived.value) || 0,
      change_given: Number(changeGiven.value) || 0,
      notes: currentOrder.value?.notes || base.notes || "",
    };
    return { orderSnapshot, itemsSnapshot, business };
  }

  const orderSnapshot = hydrateOrderSnapshot(base, itemsSnapshot);
  return { orderSnapshot, itemsSnapshot, business };
};

const handlePrintTicket = async (order, event, fromDrawer = false, preloadedItems = null) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  try {
    const { orderSnapshot, itemsSnapshot } = await resolveOrderDocumentData(order, fromDrawer, preloadedItems);
    printingOrder.value = orderSnapshot;
    printingItems.value = itemsSnapshot;

    await nextTick();
    window.print();
  } catch (error) {
    console.error("Error printing receipt:", error);
    handleError(error, "No se pudo preparar la impresión del ticket.");
  }
};

const handlePrint = async (order, event, fromDrawer = false) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  try {
    const { orderSnapshot, itemsSnapshot, business } = await resolveOrderDocumentData(order, fromDrawer);
    if (itemsSnapshot.length === 0) {
      showWarning("Agrega productos antes de imprimir.");
      return;
    }
    await printInvoice({ order: orderSnapshot, items: itemsSnapshot, business });
  } catch (err) {
    handleError(err);
  }
};

const handleDownloadPDF = async (order, event, fromDrawer = false) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  try {
    const { orderSnapshot, itemsSnapshot, business } = await resolveOrderDocumentData(order, fromDrawer);
    if (itemsSnapshot.length === 0) {
      showWarning("Agrega productos antes de descargar el PDF.");
      return;
    }
    await downloadInvoicePDF({ order: orderSnapshot, items: itemsSnapshot, business });
    showSuccess("PDF descargado correctamente");
  } catch (err) {
    handleError(err);
  }
};

const handleDownloadImage = async (order, event, fromDrawer = false) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  let startedDownload = false;
  try {
    const { orderSnapshot, itemsSnapshot, business } = await resolveOrderDocumentData(order, fromDrawer);
    if (itemsSnapshot.length === 0) {
      showWarning("Agrega productos antes de descargar la imagen.");
      return;
    }
    startedDownload = true;
    await downloadQuoteVoucherPNG({
      order: orderSnapshot,
      items: itemsSnapshot,
      business,
      isMotoTech: isMotoTechCompany.value,
    });
  } catch (err) {
    if (!startedDownload) {
      handleError(err);
    }
  }
};
</script>

<style scoped>
:deep(.p-drawer-content) {
  padding: 0 !important;
}

.modern-table :deep(.p-datatable-thead > tr > th) {
  @apply bg-slate-50 text-slate-600 font-bold uppercase text-[11px] tracking-wider;
}

.modern-table :deep(.p-datatable-tbody > tr > td) {
  @apply py-4 border-b border-slate-50;
}
</style>

