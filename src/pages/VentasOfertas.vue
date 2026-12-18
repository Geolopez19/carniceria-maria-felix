<template>
  <div class="max-w-7xl mx-auto tabular-nums">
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
        <Plus class="w-[18px] h-[18px]" stroke-width="2.8" aria-hidden="true" />
        Nueva oferta
      </button>
    </div>

    <!-- Resumen KPIs -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 tabular-nums">
      <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#C9CCEB]">Facturado</span>
        <template v-if="kpisInitialLoading">
          <span class="gl-sk-dark h-9 w-36 my-0.5"></span>
          <span class="gl-sk-dark h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in">
            {{ kpisError ? '—' : formatCurrency(kpiStats.facturadoTotal) }}
          </span>
          <span class="text-[13px] text-[#C9CCEB] gl-fade-in">
            {{ kpisError ? 'Sin datos' : `${kpiStats.facturadoCount} facturas emitidas` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Por cobrar</span>
        <template v-if="kpisInitialLoading">
          <span class="gl-sk h-9 w-32 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] text-[#8A4B00] break-words gl-fade-in">
            {{ kpisError ? '—' : formatCurrency(kpiStats.porCobrarTotal) }}
          </span>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            {{ kpisError ? 'Sin datos' : `${kpiStats.porCobrarCount} ventas a crédito` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Ofertas abiertas</span>
        <template v-if="kpisInitialLoading">
          <span class="gl-sk h-9 w-16 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
            {{ kpisError ? '—' : kpiStats.ofertasCount }}
          </span>
          <span class="text-[13px] text-[#54587A] gl-fade-in">
            {{ kpisError ? 'Sin datos' : `${formatCurrency(kpiStats.ofertasTotal)} en juego` }}
          </span>
        </template>
      </div>
      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Total registros</span>
        <template v-if="kpisInitialLoading">
          <span class="gl-sk h-9 w-16 my-0.5"></span>
          <span class="gl-sk h-4 w-28"></span>
        </template>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
            {{ kpisError ? '—' : kpiStats.totalCount }}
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
          <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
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
        lazy
        paginator
        :first="pageOffset"
        :rows="pageSize"
        :totalRecords="totalRecords"
        :rowsPerPageOptions="[15, 30, 50]"
        @page="onPageChange"
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
        stripedRows
        scrollable
        @row-click="onRowClick"
        :rowClass="() => 'cursor-pointer'"
        class="gl-table gl-fade-in"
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
            <span
              class="px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap inline-block"
              :class="
                data.status === 'paid'
                  ? 'bg-[#E3F6EC] text-[#17714A]'
                  : data.status === 'cancelled'
                    ? 'bg-[#FDE9E3] text-[#9B2C1F]'
                    : 'bg-[#E8EAF8] text-[#23235B]'
              "
            >
              {{ statusLabel(data.status) }}
            </span>
          </template>
        </Column>
        <Column field="payment_method" header="Pago" style="min-width: 140px">
          <template #body="{ data }">
            <span
              v-if="data.payment_method"
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap"
              :class="data.payment_method === 'credito' ? 'bg-[#FFF1E0] text-[#8A4B00]' : 'bg-[#F3F5FA] text-[#43476B]'"
            >
              <i :class="[getPaymentMethodIcon(data.payment_method), data.payment_method === 'credito' ? 'text-[#8A4B00]' : 'text-[#23235B]']" class="text-[11px]" aria-hidden="true"></i>
              {{ getPaymentMethodLabel(data.payment_method) }}
            </span>
            <span v-else class="text-[12px] text-[#54587A]">—</span>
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
              <button
                v-if="data.status === 'draft'"
                type="button"
                aria-label="Editar oferta"
                title="Editar"
                v-tooltip.top="'Editar'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openOffer(data);
                  }
                "
              >
                <Pencil class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                v-else
                type="button"
                aria-label="Ver detalles"
                title="Ver detalles"
                v-tooltip.top="'Ver detalles'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openOffer(data);
                  }
                "
              >
                <Eye class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Imprimir cotización o factura"
                title="Imprimir"
                v-tooltip.top="'Imprimir'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#43476B] hover:text-[#14153A] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handlePrint(data, e, false);
                  }
                "
              >
                <Printer class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                v-if="data.status === 'paid'"
                type="button"
                aria-label="Imprimir ticket"
                title="Imprimir Ticket"
                v-tooltip.top="'Imprimir Ticket'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handlePrintTicket(data, e, false);
                  }
                "
              >
                <Receipt class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Descargar imagen"
                title="Descargar Imagen"
                v-tooltip.top="'Descargar Imagen'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDownloadImage(data, e, false);
                  }
                "
              >
                <ImageIcon class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Descargar PDF"
                title="Descargar PDF"
                v-tooltip.top="'Descargar PDF'"
                class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border-0 bg-transparent hover:bg-[#E3F6EC] text-[#17714A] flex items-center justify-center cursor-pointer transition-colors"
                @click="
                  (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDownloadPDF(data, e, false);
                  }
                "
              >
                <Download class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Drawer Editor de Oferta -->
    <Drawer
      v-model:visible="drawerVisible"
      position="right"
      class="modern-drawer !w-full lg:!w-[82vw] xl:!w-[1120px]"
      :blockScroll="true"
      :modal="true"
    >
      <template #header>
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
            <Receipt v-if="currentOrder?.status === 'paid'" class="w-5 h-5" aria-hidden="true" />
            <FileText v-else class="w-5 h-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">
                {{ currentOrder?.status === "paid" ? "Factura" : "Oferta" }} #{{
                  currentOrder?.invoice_number ?? currentOrder?.number ?? "Nueva"
                }}
              </h2>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap"
                :class="
                  currentOrder?.status === 'paid'
                    ? 'bg-[#E3F6EC] text-[#17714A]'
                    : currentOrder?.status === 'cancelled'
                      ? 'bg-[#FDE9E3] text-[#9B2C1F]'
                      : 'bg-[#E8EAF8] text-[#23235B]'
                "
              >
                {{ statusLabel(currentOrder?.status) }}
              </span>
            </div>
            <span
              v-if="currentOrder?.created_at"
              class="text-[12px] text-[#54587A] block mt-0.5"
            >
              {{ new Date(currentOrder.created_at).toLocaleString('es-NI') }}
            </span>
          </div>
        </div>
      </template>

      <div class="flex flex-col h-full min-h-0 bg-[#F3F5FA] tabular-nums">
        <div class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          <!-- Banner tras facturar (sin impresión automática bloqueante) -->
          <div
            v-if="justFinalized && currentOrder?.status === 'paid'"
            role="status"
            class="bg-[#E3F6EC] border border-[#7FD8BE] rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-[12px] bg-[#17714A] text-white flex items-center justify-center shrink-0">
                <CheckCircle2 class="w-5 h-5" aria-hidden="true" />
              </div>
              <div class="min-w-0">
                <span class="block text-[14px] font-extrabold text-[#14153A]">
                  Factura #{{ currentOrder?.invoice_number ?? currentOrder?.number ?? '—' }} emitida
                </span>
                <span class="block text-[12px] text-[#17714A] font-semibold">
                  Elegí si querés imprimir el ticket o la factura formal.
                </span>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                @click="(e) => handlePrintTicket(currentOrder, e, true)"
                class="min-h-[44px] px-4 rounded-full border border-[#17714A]/30 bg-white text-[#14153A] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:bg-[#F3F5FA]"
              >
                <Receipt class="w-4 h-4" aria-hidden="true" />
                <span>Imprimir ticket</span>
              </button>
              <button
                type="button"
                @click="(e) => handlePrint(currentOrder, e, true)"
                class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Printer class="w-4 h-4" aria-hidden="true" />
                <span>Imprimir factura</span>
              </button>
            </div>
          </div>

          <!-- Cliente -->
          <SalesCustomerForm
            v-model="customer"
            :readOnly="readOnly"
            @select="customerId = $event.id"
          />

          <!-- Condiciones de venta (desplegable y compacto) -->
          <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden">
            <button
              type="button"
              :aria-expanded="conditionsExpanded"
              aria-controls="condiciones-venta-panel"
              @click="conditionsExpanded = !conditionsExpanded"
              class="w-full min-h-[44px] px-4 py-3 border-0 bg-transparent hover:bg-[#F3F5FA]/60 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <div class="w-8 h-8 rounded-[10px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                  <CreditCard class="w-4 h-4" aria-hidden="true" />
                </div>
                <span class="text-[14px] font-extrabold text-[#14153A] whitespace-nowrap">
                  Condiciones de venta
                </span>

                <span
                  class="px-2.5 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap"
                  :class="
                    paymentMethodError
                      ? 'bg-[#FDE9E3] text-[#9B2C1F]'
                      : paymentMethod
                        ? 'bg-[#E8EAF8] text-[#23235B]'
                        : 'bg-[#FFF1E0] text-[#8A4B00]'
                  "
                >
                  {{ paymentMethod ? getPaymentMethodLabel(paymentMethod) : 'Pago pendiente' }}
                </span>

                <span
                  class="px-2.5 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap"
                  :class="discountSummaryBadgeClass"
                >
                  {{ discountSummaryLabel }}
                </span>
              </div>

              <ChevronDown
                class="w-4 h-4 text-[#54587A] shrink-0 transition-transform duration-200"
                :class="conditionsExpanded ? 'rotate-180' : ''"
                aria-hidden="true"
              />
            </button>

            <div
              v-show="conditionsExpanded"
              id="condiciones-venta-panel"
              class="px-4 pb-4 pt-3 border-t border-[#EAECF5] grid grid-cols-1 sm:grid-cols-2 gap-3 items-start"
            >
              <!-- Método de pago -->
              <div class="flex flex-col gap-1.5 min-w-0">
                <label
                  for="offer_payment_method"
                  class="text-[13px] font-bold text-[#14153A] flex items-center gap-1.5"
                >
                  <span>Método de pago</span>
                  <span class="text-[11px] font-semibold text-[#54587A]">(obligatorio)</span>
                </label>
                <Select
                  inputId="offer_payment_method"
                  v-model="paymentMethod"
                  :options="paymentMethodOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Seleccionar método..."
                  :disabled="readOnly"
                  :invalid="paymentMethodError"
                  class="w-full gl-compact-select"
                  :class="{ 'gl-compact-select-invalid': paymentMethodError }"
                  @change="paymentMethodError = false"
                />
                <p
                  v-if="paymentMethodError"
                  class="m-0 text-[12px] font-bold text-[#9B2C1F] flex items-center gap-1.5"
                >
                  <AlertCircle class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Seleccione un método de pago.</span>
                </p>
              </div>

              <!-- Descuento -->
              <div class="flex flex-col gap-1.5 min-w-0">
                <label
                  for="offer_discount_select"
                  class="text-[13px] font-bold text-[#14153A]"
                >
                  Descuento
                </label>
                <Select
                  inputId="offer_discount_select"
                  v-model="selectedDiscountOption"
                  :options="discountOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sin descuento"
                  :disabled="readOnly"
                  class="w-full gl-compact-select"
                />
              </div>
            </div>
          </section>

          <!-- Productos -->
          <SalesItemsTable 
            v-model:items="items" 
            :readOnly="readOnly" 
            :applyTax="cobraIva && applyTax"
            :allowTax="cobraIva"
          />

          <!-- Resumen de Totales -->
          <SalesTotals 
            :totals="totals" 
            :applyTax="cobraIva && (applyTax || totals.tax_total > 0)" 
            :isGym="isGym"
          />
        </div>

        <!-- Acciones Fijas en la parte inferior -->
        <div class="px-6 py-4 border-t border-[#EAECF5] bg-white flex flex-wrap justify-between items-center gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="currentOrder?.status === 'paid'"
              type="button"
              @click.prevent="handleCancelar"
              class="min-h-[46px] h-[46px] px-5 rounded-full border-0 bg-[#FDE9E3] text-[#9B2C1F] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90"
            >
              <Ban class="w-4 h-4" aria-hidden="true" />
              <span>Cancelar Venta</span>
            </button>
            <button
              v-if="currentOrder?.id || items.length > 0"
              type="button"
              aria-label="Imprimir cotización o factura"
              @click="
                (e) => {
                  e.preventDefault();
                  handlePrint(currentOrder, e, true);
                }
              "
              class="min-h-[46px] h-[46px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Printer class="w-4 h-4" aria-hidden="true" />
              <span>Imprimir</span>
            </button>
            <button
              v-if="currentOrder?.id && currentOrder?.status === 'paid'"
              type="button"
              aria-label="Imprimir ticket térmico"
              @click="
                (e) => {
                  e.preventDefault();
                  handlePrintTicket(currentOrder, e, true);
                }
              "
              class="min-h-[46px] h-[46px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Receipt class="w-4 h-4" aria-hidden="true" />
              <span>Ticket</span>
            </button>
            <button
              v-if="currentOrder?.id || items.length > 0"
              type="button"
              aria-label="Descargar imagen de cotización o factura"
              @click="
                (e) => {
                  e.preventDefault();
                  handleDownloadImage(currentOrder, e, true);
                }
              "
              class="min-h-[46px] h-[46px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA]"
            >
              <ImageIcon class="w-4 h-4" aria-hidden="true" />
              <span>Imagen</span>
            </button>
            <button
              v-if="currentOrder?.id || items.length > 0"
              type="button"
              aria-label="Descargar PDF"
              @click="
                (e) => {
                  e.preventDefault();
                  handleDownloadPDF(currentOrder, e, true);
                }
              "
              class="min-h-[46px] h-[46px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Download class="w-4 h-4" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>

          <div v-if="currentOrder?.status === 'draft'" class="flex flex-wrap items-center gap-2.5 ml-auto">
            <button
              type="button"
              :disabled="isSaving"
              @click.prevent="saveOffer"
              class="min-h-[46px] h-[48px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
              <Save v-else class="w-4 h-4" aria-hidden="true" />
              <span>Generar Oferta</span>
            </button>
            <button
              type="button"
              :disabled="isSaving"
              @click.prevent="handleFacturar"
              class="min-h-[46px] h-[48px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
              <CheckCircle2 v-else class="w-4 h-4" aria-hidden="true" />
              <span>Facturar Ahora</span>
            </button>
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
  getSalesKPIs,
  getOrderItems,
  getProductsStockMap,
  createDraftOrder,
  upsertItems,
  deleteOrderItemsNotInList,
  patchOrder,
  finalizeOrder,
  cancelOrder,
} from "../services/ventas";
import { createCustomer, validateCustomerContact } from "../services/clientes";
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

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Drawer from "primevue/drawer";
import Select from "primevue/select";
import Tooltip from "primevue/tooltip";
import ConfirmDialog from "primevue/confirmdialog";
import {
  Plus,
  Search,
  Pencil,
  Eye,
  Printer,
  Receipt,
  Image as ImageIcon,
  Download,
  FileText,
  CreditCard,
  ChevronDown,
  AlertCircle,
  Save,
  CheckCircle2,
  Ban,
} from "lucide-vue-next";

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
  { label: "Crédito", value: "credito", icon: "pi pi-clock" },
  { label: "Tarjeta (+5.3% POS)", value: "tarjeta", icon: "pi pi-credit-card" },
  { label: "Transferencia", value: "transferencia", icon: "pi pi-send" },
  { label: "Otro", value: "otro", icon: "pi pi-ellipsis-h" },
];

const BASE_DISCOUNT_PRESETS = [5, 10, 15, 20];

const getPaymentMethodLabel = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.label : val;
};

const getPaymentMethodIcon = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.icon : "pi pi-wallet";
};

const cobraIva = computed(() => Boolean(businessStore.settings?.cobraIva));
const justFinalized = ref(false);

// Search and server-side pagination
const searchText = ref("");
const debouncedSearch = ref("");
const pageOffset = ref(0);
const pageSize = ref(15);

let searchTimer = null;
watch(searchText, (newVal) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    debouncedSearch.value = String(newVal || "").trim();
    pageOffset.value = 0;
  }, 250);
});

const onPageChange = (event) => {
  pageOffset.value = event.first;
  pageSize.value = event.rows;
};

const kpisQuery = useQuery({
  queryKey: ["sales-kpis", computed(() => companyStore.activeCompanyId)],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => getSalesKPIs(signal),
});
const { isInitialLoading: kpisInitialLoading, isError: kpisError } = resolveQueryState(kpisQuery);

// Fetch principal paginado en servidor
const offersQuery = useQuery({
  queryKey: ["sales-offers", computed(() => companyStore.activeCompanyId), debouncedSearch, pageOffset, pageSize],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) =>
    listOffers({
      limit: pageSize.value,
      offset: pageOffset.value,
      search: debouncedSearch.value,
      withCount: true,
      signal,
    }),
});
const { data: offersRes } = offersQuery;
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(offersQuery);

const offers = computed(() => offersRes.value?.data || []);
const totalRecords = computed(() => offersRes.value?.total ?? 0);

const kpiStats = computed(() => {
  const k = kpisQuery.data.value || {};
  return {
    facturadoTotal: Number(k.facturadoTotal || 0),
    facturadoCount: Number(k.facturadoCount || 0),
    porCobrarTotal: Number(k.porCobrarTotal || 0),
    porCobrarCount: Number(k.porCobrarCount || 0),
    ofertasTotal: Number(k.ofertasTotal || 0),
    ofertasCount: Number(k.ofertasCount || 0),
    totalCount: Number(k.totalCount || 0),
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

// Estados para Condiciones de Venta (Método de Pago, Descuentos e IVA)
const conditionsExpanded = ref(true);
const paymentMethod = ref(null);
const paymentMethodError = ref(false);
const applyTax = ref(false);
const isGym = ref(false);
const discountPercent = ref(0);
const cashDialogVisible = ref(false);
const amountReceived = ref(0);
const changeGiven = ref(0);

const discountOptions = computed(() => {
  const opts = [
    { label: "Sin descuento", value: "none" },
    { label: "Cliente especial", value: "special" },
  ];
  const pct = Number(discountPercent.value) || 0;
  if (readOnly.value && pct > 0) {
    opts.push({ label: `${pct}% descuento`, value: `pct_${pct}` });
  }
  return opts;
});

const selectedDiscountOption = computed({
  get() {
    const pct = Number(discountPercent.value) || 0;
    if (pct > 0) return `pct_${pct}`;
    if (isGym.value) return "special";
    return "none";
  },
  set(val) {
    if (readOnly.value) return;
    if (val === "special") {
      isGym.value = true;
      discountPercent.value = 0;
      if (applyTax.value) {
        toggleApplyTax();
      }
    } else if (typeof val === "string" && val.startsWith("pct_")) {
      isGym.value = false;
      discountPercent.value = Number(val.slice(4)) || 0;
    } else {
      isGym.value = false;
      discountPercent.value = 0;
    }
  },
});

const discountSummaryLabel = computed(() => {
  const pct = Number(discountPercent.value) || 0;
  if (pct > 0) return `${pct}% descuento`;
  if (isGym.value) return "Cliente especial";
  return "Sin descuento";
});

const discountSummaryBadgeClass = computed(() => {
  const pct = Number(discountPercent.value) || 0;
  if (pct > 0) return "bg-[#FFF1E0] text-[#8A4B00]";
  if (isGym.value) return "bg-[#E8EAF8] text-[#23235B]";
  return "bg-[#F3F5FA] text-[#54587A]";
});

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

// Totales calculados con redondeo uniforme a 2 decimales (Subtotal - Descuento + IVA + Comisión POS)
const posFeePercent = computed(() => (paymentMethod.value === "tarjeta" ? 5.3 : 0));
const totals = computed(() =>
  calculateOrderTotals(items.value, discountPercent.value, posFeePercent.value)
);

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
  justFinalized.value = false;
  currentOrder.value = { status: "draft", invoice_number: null };
  items.value = [];
  customer.value = { name: "", phone: "", email: "" };
  customerId.value = null;
  // REGLA PRINCIPAL: Ningún método de pago ni IVA seleccionados por defecto
  paymentMethod.value = null;
  paymentMethodError.value = false;
  applyTax.value = false;
  isGym.value = false;
  discountPercent.value = 0;
  conditionsExpanded.value = true;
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
    justFinalized.value = false;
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
    
    discountPercent.value = Number(order.discount_percent || 0) || 0;
    isGym.value = Boolean(order.is_gym);
    conditionsExpanded.value = order.status === "draft";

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
          const nextTaxRate = cobraIva.value ? (Number(it.tax_rate) || 0) : 0;
          const base = Math.max(0, (Number(it.qty) || 0) * (Number(it.unit_price) || 0) - (Number(it.discount) || 0));
          const nextLineTotal = nextTaxRate !== (Number(it.tax_rate) || 0)
            ? Math.round((base + base * (nextTaxRate / 100)) * 100) / 100
            : it.line_total;
          if (!p || it.package_id) {
            return {
              ...it,
              costo: Number(p?.costo ?? it.costo ?? 0),
              tax_rate: nextTaxRate,
              line_total: nextLineTotal,
            };
          }
          return {
            ...it,
            unidad_medida: p.unidad_medida || it.unidad_medida,
            tipo_venta: p.tipo_venta || it.tipo_venta,
            costo: Number(p.costo ?? it.costo ?? 0),
            stock_actual: isMotoTech ? Number(p.stock ?? 0) : Number(p.stock_granel ?? p.stock ?? 0),
            tax_rate: nextTaxRate,
            line_total: nextLineTotal,
          };
        });
      } catch (_) {
        items.value = loadedItems;
      }
      if (!cobraIva.value) {
        applyTax.value = false;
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
  const contactErrors = validateCustomerContact({
    phone: customer.value?.phone,
    email: customer.value?.email,
  });
  if (contactErrors.phone || contactErrors.email) {
    showWarning(contactErrors.phone || contactErrors.email);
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

    const patchPayload = {
      subtotal: Number(totals.value.subtotal) || 0,
      discount_total: Number(totals.value.discount_total) || 0,
      discount_percent: Number(totals.value.discount_percent) || 0,
      tax_total: cobraIva.value ? (Number(totals.value.tax_total) || 0) : 0,
      pos_fee_total: Number(totals.value.pos_fee_total) || 0,
      total: Number(totals.value.total) || 0,
      customer_id: customerId.value && typeof customerId.value === 'string' && customerId.value.length > 10 ? customerId.value : null,
      customer_name: resolvedCustomerName || 'Cliente General',
      customer_phone: customer.value.phone?.trim() || null,
      customer_email: customer.value.email?.trim() || null,
      payment_method: paymentMethod.value || null,
      apply_tax: Boolean(cobraIva.value && (applyTax.value || totals.value.tax_total > 0)),
      is_gym: Boolean(isGym.value),
      amount_received: Number(amountReceived.value) || 0,
      change_given: Number(changeGiven.value) || 0,
    };

    let updated;
    try {
      updated = await patchOrder(orderId, patchPayload);
    } catch (patchErr) {
      console.warn("Reintentando guardar orden con payload reducido:", patchErr);
      // Reintentar descartando columnas opcionales que podrían no existir en el esquema
      const fallbackPayload = { ...patchPayload };
      delete fallbackPayload.pos_fee_total;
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
    queryClient.invalidateQueries({ queryKey: ["sales-kpis"] });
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
    queryClient.invalidateQueries({ queryKey: ["sales-offers"] });
    queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    queryClient.invalidateQueries({ queryKey: ["sales-kpis"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    queryClient.invalidateQueries({ queryKey: ["reportes-completos"] });
    queryClient.invalidateQueries({ queryKey: ["productos"] });
    queryClient.invalidateQueries({ queryKey: ["inventario-resumen"] });

    if (businessStore.settings?.autoPrintInvoice) {
      drawerVisible.value = false;
      await handlePrintTicket(finalizedOrder, null, false, items.value);
    } else {
      justFinalized.value = true;
      drawerVisible.value = true;
    }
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
  if (!getCustomerNameString()) {
    showWarning("Selecciona un cliente");
    return;
  }
  const contactErrors = validateCustomerContact({
    phone: customer.value?.phone,
    email: customer.value?.email,
  });
  if (contactErrors.phone || contactErrors.email) {
    showWarning(contactErrors.phone || contactErrors.email);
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
    conditionsExpanded.value = true;
    showWarning("Seleccione un método de pago.");
    return;
  }

  const belowCostCount = items.value.filter(
    (i) => Number(i.costo || 0) > 0 && Number(i.unit_price || 0) > 0 && Number(i.unit_price) < Number(i.costo)
  ).length;
  const belowCostNote = belowCostCount > 0
    ? ` Aviso: hay ${belowCostCount} ${belowCostCount === 1 ? 'producto' : 'productos'} con precio debajo del costo.`
    : "";

  // Si el método es EFECTIVO, abrir el modal interactivo de billete y vuelto
  if (paymentMethod.value === "efectivo") {
    if (belowCostCount > 0) {
      showWarning(`Hay ${belowCostCount} ${belowCostCount === 1 ? 'producto' : 'productos'} con precio debajo del costo.`);
    }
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
      message: `¿Facturar esta venta al CRÉDITO (Pendiente de Pago)? Se descontará del inventario.${negativeNote}${belowCostNote}`,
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
    message: `¿Convertir esta oferta en factura? Se descontará del stock.${negativeNote}${belowCostNote}`,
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
        queryClient.invalidateQueries({ queryKey: ["sales-kpis"] });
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
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
}

:deep(.gl-compact-select) {
  min-height: 44px;
  border-radius: 14px;
  border: 1px solid #E1E4F0;
  background: #FFFFFF;
  box-shadow: none;
  align-items: center;
  transition: border-color 0.15s ease;
}

:deep(.gl-compact-select:not(.p-disabled):hover) {
  border-color: #23235B;
}

:deep(.gl-compact-select.p-focus) {
  border-color: #23235B;
  outline: 1px solid #23235B;
}

:deep(.gl-compact-select .p-select-label) {
  padding: 0.625rem 0.875rem;
  font-size: 14px;
  font-weight: 600;
  color: #14153A;
}

:deep(.gl-compact-select.gl-compact-select-invalid) {
  border-color: #9B2C1F;
  background: rgba(253, 233, 227, 0.35);
}
</style>

