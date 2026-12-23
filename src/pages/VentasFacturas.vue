<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Ticket térmico (teletransportado a body para impresión limpia) -->
    <ReceiptTicket :order="printingOrder" :items="printingItems" :business="businessStore.settings" />

    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Facturas de venta
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Historial de facturas emitidas, métodos de cobro y comprobantes.
        </p>
      </div>

      <!-- Único botón menta de la pantalla principal -->
      <button
        type="button"
        @click="goToNewSale"
        class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 w-full sm:w-auto"
      >
        <Plus class="w-[18px] h-[18px]" stroke-width="2.8" aria-hidden="true" />
        <span>Nueva venta</span>
      </button>
    </div>

    <!-- Tarjetas KPI reales (estilo GL Ventas.html) -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-[#23235B] text-white rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#C9CCEB]">Ventas del mes</span>
        <span v-if="kpisInitialLoading" class="gl-sk-dark h-9 w-36 my-0.5"></span>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in">
            {{ formatCurrency(kpiStats.monthTotal) }}
          </span>
          <span class="text-[12px] text-[#C9CCEB]">{{ kpiStats.monthCount }} {{ kpiStats.monthCount === 1 ? 'factura emitida' : 'facturas emitidas' }}</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Por cobrar (Crédito)</span>
        <span v-if="kpisInitialLoading" class="gl-sk h-9 w-28 my-0.5"></span>
        <template v-else>
          <span
            class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in"
            :class="kpiStats.creditTotal > 0 ? 'text-[#8A4B00]' : 'text-[#14153A]'"
          >
            {{ formatCurrency(kpiStats.creditTotal) }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ kpiStats.creditCount }} {{ kpiStats.creditCount === 1 ? 'factura a crédito' : 'facturas a crédito' }}</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Venta promedio</span>
        <span v-if="kpisInitialLoading" class="gl-sk h-9 w-28 my-0.5"></span>
        <template v-else>
          <span class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] text-[#14153A] break-words gl-fade-in">
            {{ formatCurrency(kpiStats.avgTotal) }}
          </span>
          <span class="text-[12px] text-[#54587A]">en {{ kpiStats.paidCount }} {{ kpiStats.paidCount === 1 ? 'factura pagada' : 'facturas pagadas' }}</span>
        </template>
      </div>

      <div class="bg-white border border-[#E1E4F0] rounded-[24px] p-5 flex flex-col gap-1 col-span-2 lg:col-span-1 min-w-0">
        <span class="text-[13px] font-semibold text-[#54587A]">Canceladas</span>
        <span v-if="kpisInitialLoading" class="gl-sk h-9 w-20 my-0.5"></span>
        <template v-else>
          <span
            class="text-[22px] sm:text-[26px] xl:text-[30px] leading-tight font-extrabold tracking-[-0.03em] break-words gl-fade-in"
            :class="kpiStats.cancelledCount > 0 ? 'text-[#9B2C1F]' : 'text-[#14153A]'"
          >
            {{ kpiStats.cancelledCount }}
          </span>
          <span class="text-[12px] text-[#54587A]">{{ formatCurrency(kpiStats.cancelledTotal) }} anulados</span>
        </template>
      </div>
    </div>

    <!-- Banner de error o actualización -->
    <QueryBanner
      v-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar las facturas de venta."
      @retry="ordersQuery.refetch()"
    />

    <!-- Listado de facturas -->
    <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
      <!-- Barra de filtros píldora + búsqueda -->
      <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filtrar facturas por estado" class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="opt in statusFilterPills"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="statusFilter === opt.value"
            @click="statusFilter = opt.value"
            class="h-[40px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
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
            placeholder="Buscar por factura o cliente..."
            aria-label="Buscar facturas por número o cliente"
            class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Limpiar búsqueda"
            class="border-0 bg-transparent p-0 text-[#54587A] hover:text-[#14153A] cursor-pointer flex items-center"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </label>
      </div>

      <!-- Skeleton -->
      <div v-if="isInitialLoading" class="p-4">
        <TableSkeleton :rows="8" :columns="7" />
      </div>

      <template v-else>
        <!-- Vista móvil (MVentas.html) -->
        <div class="md:hidden p-4 flex flex-col gap-3 gl-fade-in">
          <div v-if="filteredOrders.length === 0" class="py-10 text-center text-[14px] text-[#54587A]">
            No hay facturas registradas en este estado.
          </div>

          <button
            v-for="o in filteredOrders"
            :key="o.id"
            type="button"
            @click="openOrder(o)"
            class="w-full text-left bg-white border border-[#E1E4F0] rounded-[20px] p-4 flex items-center gap-3 cursor-pointer hover:bg-[#F3F5FA]/60 transition-colors"
          >
            <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[13px] flex items-center justify-center shrink-0">
              {{ getInitials(o.customer_name) }}
            </div>
            <div class="flex-1 min-w-0 flex flex-col gap-0.5">
              <span class="text-[15px] font-extrabold text-[#14153A] truncate">
                {{ o.customer_name || 'Cliente general' }}
              </span>
              <span class="text-[12px] text-[#54587A] truncate">
                F-{{ o.invoice_number ?? o.number ?? '—' }} · {{ formatShortDate(o.created_at) }} · {{ getPaymentMethodLabel(o.payment_method) }}
              </span>
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <span class="text-[15px] font-extrabold text-[#14153A]">{{ formatCurrency(o.total) }}</span>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap"
                :class="orderPillClass(o)"
              >
                {{ orderPillLabel(o) }}
              </span>
            </div>
          </button>

          <div v-if="totalRecords > pageSize" class="flex items-center justify-between pt-2 border-t border-[#EAECF5] text-[13px] text-[#54587A]">
            <button
              type="button"
              :disabled="pageOffset === 0"
              @click="pageOffset = Math.max(0, pageOffset - pageSize)"
              class="h-[40px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <span class="font-semibold">{{ pageOffset + 1 }}–{{ Math.min(pageOffset + pageSize, totalRecords) }} de {{ totalRecords }}</span>
            <button
              type="button"
              :disabled="pageOffset + pageSize >= totalRecords"
              @click="pageOffset = pageOffset + pageSize"
              class="h-[40px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold disabled:opacity-40 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>

        <!-- Vista escritorio -->
        <div class="hidden md:block">
          <DataTable
            :value="filteredOrders"
            :loading="false"
            lazy
            paginator
            :first="pageOffset"
            :rows="pageSize"
            :totalRecords="totalRecords"
            :rowsPerPageOptions="[15, 30, 50]"
            @page="onPageChange"
            stripedRows
            @row-click="onRowClick"
            :rowClass="() => 'cursor-pointer'"
            class="gl-table gl-fade-in"
          >
            <template #empty>
              <div class="py-10 text-center text-[14px] text-[#54587A]">No hay facturas registradas en este estado.</div>
            </template>

            <Column field="invoice_number" header="N.º" style="width: 110px">
              <template #body="{ data }">
                <span class="font-extrabold text-[#14153A]">
                  F-{{ data.invoice_number ?? data.number ?? '—' }}
                </span>
              </template>
            </Column>

            <Column field="customer_name" header="Cliente" style="min-width: 210px">
              <template #body="{ data }">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-9 h-9 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center text-[12px] font-extrabold shrink-0">
                    {{ getInitials(data.customer_name) }}
                  </div>
                  <span class="font-bold text-[14px] text-[#14153A] truncate">
                    {{ data.customer_name || 'Cliente general' }}
                  </span>
                </div>
              </template>
            </Column>

            <Column field="created_at" header="Fecha" style="min-width: 135px">
              <template #body="{ data }">
                <div class="flex flex-col">
                  <span class="text-[13.5px] font-semibold text-[#14153A]">{{ formatShortDate(data.created_at) }}</span>
                  <span class="text-[11px] text-[#54587A]">{{ formatShortTime(data.created_at) }}</span>
                </div>
              </template>
            </Column>

            <Column field="payment_method" header="Pago" style="min-width: 150px">
              <template #body="{ data }">
                <span
                  v-if="data.payment_method"
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap"
                  :class="data.payment_method === 'credito' ? 'bg-[#FFF1E0] text-[#8A4B00]' : 'bg-[#F3F5FA] text-[#43476B]'"
                >
                  <component :is="getPaymentMethodIcon(data.payment_method)" class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ getPaymentMethodLabel(data.payment_method) }}</span>
                </span>
                <span v-else class="text-[12px] text-[#54587A]">—</span>
              </template>
            </Column>

            <Column field="total" header="Total" headerClass="text-right" bodyClass="text-right" style="min-width: 130px">
              <template #body="{ data }">
                <span class="font-extrabold text-[15px] text-[#14153A]">
                  {{ formatCurrency(data.total) }}
                </span>
              </template>
            </Column>

            <Column field="status" header="Estado" style="min-width: 115px">
              <template #body="{ data }">
                <span
                  class="px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap inline-block"
                  :class="statusPillClass(data.status)"
                >
                  {{ statusLabel(data.status) }}
                </span>
              </template>
            </Column>

            <Column header="Acciones" headerClass="text-center" bodyClass="text-center" style="width: 168px">
              <template #body="{ data }">
                <div class="flex justify-center gap-1">
                  <button
                    type="button"
                    @click="stopAndOpen(data, $event)"
                    aria-label="Ver detalles de factura"
                    title="Ver detalles"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                  >
                    <Eye class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    @click="handlePrint(data, $event)"
                    aria-label="Imprimir factura"
                    title="Imprimir"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#43476B] flex items-center justify-center cursor-pointer"
                  >
                    <Printer class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    @click="handleDownloadPDF(data, $event)"
                    aria-label="Descargar factura en PDF"
                    title="Descargar PDF"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#E3F6EC] text-[#17714A] flex items-center justify-center cursor-pointer"
                  >
                    <Download class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    @click="handlePrintTicket(data, $event)"
                    aria-label="Imprimir ticket"
                    title="Imprimir ticket"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                  >
                    <Receipt class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </section>

    <!-- Drawer de detalle de factura -->
    <Drawer
      v-model:visible="drawerVisible"
      position="right"
      :blockScroll="true"
      :modal="true"
      class="modern-drawer !w-full lg:!w-[80vw] xl:!w-[1100px]"
    >
      <template #header>
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
            <Receipt class="w-5 h-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">
                Factura F-{{ currentOrder?.invoice_number ?? currentOrder?.number ?? '—' }}
              </h2>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                :class="statusPillClass(currentOrder?.status)"
              >
                {{ statusLabel(currentOrder?.status) }}
              </span>
            </div>
            <span v-if="currentOrder?.created_at" class="text-[12px] text-[#54587A] block mt-0.5">
              {{ new Date(currentOrder.created_at).toLocaleString('es-NI') }}
            </span>
          </div>
        </div>
      </template>

      <div class="flex flex-col h-full min-h-0 bg-[#F3F5FA] tabular-nums">
        <div class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          <!-- Tarjeta cliente -->
          <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden">
            <div class="px-5 py-4 border-b border-[#EAECF5] flex items-center gap-3">
              <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                <User class="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Datos del cliente y pago</h3>
            </div>
            <div class="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5">
              <div>
                <span class="block text-[12px] font-bold text-[#54587A] mb-1">Nombre</span>
                <p class="m-0 text-[#14153A] font-extrabold text-[15px]">{{ currentOrder?.customer_name || '—' }}</p>
              </div>
              <div>
                <span class="block text-[12px] font-bold text-[#54587A] mb-1">Teléfono</span>
                <p class="m-0 text-[#14153A] font-semibold text-[14px]">{{ currentOrder?.customer_phone || '—' }}</p>
              </div>
              <div>
                <span class="block text-[12px] font-bold text-[#54587A] mb-1">Correo electrónico</span>
                <p class="m-0 text-[#14153A] font-semibold text-[14px] truncate">{{ currentOrder?.customer_email || '—' }}</p>
              </div>
              <div>
                <span class="block text-[12px] font-bold text-[#54587A] mb-1">Método de pago</span>
                <p class="m-0 text-[#23235B] font-extrabold text-[14px] inline-flex items-center gap-1.5">
                  <component :is="getPaymentMethodIcon(currentOrder?.payment_method)" class="w-4 h-4" aria-hidden="true" />
                  <span>{{ getPaymentMethodLabel(currentOrder?.payment_method) }}</span>
                </p>
              </div>
            </div>
          </section>

          <!-- Productos facturados -->
          <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden">
            <div class="px-5 py-4 border-b border-[#EAECF5] flex items-center gap-3">
              <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                <Package class="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Productos facturados</h3>
            </div>

            <div v-if="loadingItems" class="p-5">
              <TableSkeleton :rows="4" :columns="5" />
            </div>
            <DataTable v-else :value="items" class="gl-table" stripedRows scrollable>
              <template #empty>
                <div class="py-8 text-center text-[14px] text-[#54587A]">No hay productos registrados en esta factura.</div>
              </template>
              <Column field="product_name" header="Producto">
                <template #body="{ data }">
                  <span class="font-bold text-[#14153A]">{{ data.product_name }}</span>
                </template>
              </Column>
              <Column field="qty" header="Cant." headerClass="text-center" bodyClass="text-center w-24">
                <template #body="{ data }">
                  <span class="bg-[#F3F5FA] border border-[#E1E4F0] text-[#14153A] px-2.5 py-1 rounded-full font-mono font-bold text-[12px]">
                    {{ data.qty }}
                  </span>
                </template>
              </Column>
              <Column field="unit_price" header="Precio" headerClass="text-right" bodyClass="text-right">
                <template #body="{ data }">
                  <span class="text-[#43476B] font-semibold">{{ formatCurrency(data.unit_price) }}</span>
                </template>
              </Column>
              <Column field="tax_rate" header="Imp." headerClass="text-center" bodyClass="text-center w-20">
                <template #body="{ data }">
                  <span class="text-[12px] text-[#54587A] font-semibold">{{ data.tax_rate }}%</span>
                </template>
              </Column>
              <Column field="line_total" header="Total" headerClass="text-right" bodyClass="text-right">
                <template #body="{ data }">
                  <span class="font-extrabold text-[#14153A]">{{ formatCurrency(data.line_total) }}</span>
                </template>
              </Column>
            </DataTable>
          </section>

          <!-- Notas y Totales -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section class="lg:col-span-6 bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden">
              <div class="px-5 py-4 border-b border-[#EAECF5] flex items-center gap-3">
                <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                  <AlignLeft class="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Notas</h3>
              </div>
              <div class="p-5">
                <p v-if="currentOrder?.notes" class="m-0 text-[#43476B] text-[14px] leading-relaxed whitespace-pre-line">
                  {{ currentOrder.notes }}
                </p>
                <p v-else class="m-0 text-[#54587A] text-[14px]">Sin notas adicionales.</p>
              </div>
            </section>

            <section class="lg:col-span-6 bg-white rounded-[24px] border border-[#E1E4F0] p-5 flex flex-col gap-3">
              <h3 class="m-0 text-[16px] font-extrabold text-[#14153A] pb-3 border-b border-[#EAECF5]">Resumen de factura</h3>

              <div class="flex justify-between text-[14px] text-[#43476B]">
                <span>Subtotal</span>
                <span class="font-bold text-[#14153A]">{{ formatCurrency(orderPricing.subtotal) }}</span>
              </div>
              <div v-if="orderPricing.discount > 0" class="flex justify-between text-[14px] text-[#8A4B00]">
                <span>Descuento{{ orderPricing.discountPercent > 0 ? ` (${orderPricing.discountPercent}%)` : '' }}</span>
                <span class="font-bold">-{{ formatCurrency(orderPricing.discount) }}</span>
              </div>
              <div v-if="orderPricing.tax > 0" class="flex justify-between text-[14px] text-[#43476B]">
                <span>IVA</span>
                <span class="font-bold text-[#14153A]">{{ formatCurrency(orderPricing.tax) }}</span>
              </div>
              <div v-if="orderPricing.posFee > 0" class="flex justify-between text-[14px] text-[#23235B]">
                <span>Comisión tarjeta POS (5.3%)</span>
                <span class="font-bold">+{{ formatCurrency(orderPricing.posFee) }}</span>
              </div>

              <div class="h-px bg-[#EAECF5]"></div>

              <div class="flex justify-between items-baseline bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] px-4 py-3">
                <span class="text-[15px] font-bold text-[#14153A]">Total</span>
                <span class="text-[28px] font-extrabold tracking-[-0.03em] text-[#14153A]">
                  {{ formatCurrency(orderPricing.total) }}
                </span>
              </div>

              <div v-if="currentOrder?.amount_received > 0" class="pt-2 border-t border-[#EAECF5] flex flex-col gap-1.5 text-[13px]">
                <div class="flex justify-between text-[#43476B]">
                  <span>Efectivo recibido</span>
                  <span class="font-bold text-[#14153A]">{{ formatCurrency(currentOrder.amount_received) }}</span>
                </div>
                <div class="flex justify-between text-[#17714A]">
                  <span class="font-semibold">Vuelto entregado</span>
                  <span class="font-extrabold">{{ formatCurrency(currentOrder.change_given || 0) }}</span>
                </div>
              </div>
            </section>
          </div>
        </div>

        <!-- Pie del Drawer -->
        <div class="px-6 py-4 border-t border-[#EAECF5] bg-white flex flex-wrap justify-between items-center gap-3">
          <div>
            <button
              v-if="currentOrder?.status === 'paid'"
              type="button"
              @click.prevent="confirmCancelOrder"
              class="h-[46px] px-5 rounded-full border-0 bg-[#FDE9E3] text-[#9B2C1F] font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90"
            >
              <Ban class="w-4 h-4" aria-hidden="true" />
              <span>Cancelar venta</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 ml-auto">
            <button
              type="button"
              @click="handlePrint(currentOrder, $event)"
              class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Printer class="w-4 h-4" aria-hidden="true" />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              @click="handlePrintTicket(currentOrder, $event)"
              class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:bg-[#F3F5FA]"
            >
              <Receipt class="w-4 h-4" aria-hidden="true" />
              <span>Ticket</span>
            </button>

            <button
              type="button"
              @click="handleDownloadPDF(currentOrder, $event)"
              class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90"
            >
              <Download class="w-4 h-4" aria-hidden="true" />
              <span>Descargar PDF</span>
            </button>

            <button
              type="button"
              @click.prevent="drawerVisible = false"
              aria-label="Cerrar detalle"
              class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer"
            >
              <X class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </Drawer>

    <!-- Confirmación global -->
    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from "vue";
import { useRouter } from "vue-router";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/vue-query";
import { resolveQueryState } from "../composables/useQueryState";
import QueryBanner from "../components/common/QueryBanner.vue";
import TableSkeleton from "../components/common/TableSkeleton.vue";
import { listOffers, getOrderItems, cancelOrder, getSalesKPIs } from "../services/ventas";
import { formatCurrency, buildCustomerOrderPricing } from "../utils/calculations";
import { handleError, showSuccess } from "../utils/errorHandler";
import { useBusinessStore } from "../stores/businessStore";
import { useCompanyStore } from "../stores/companyStore";
import { printInvoice } from "../utils/printInvoice";
import { downloadInvoicePDF } from "../utils/downloadPDF";
import { useConfirm } from "primevue/useconfirm";
import ReceiptTicket from "../components/sales/ReceiptTicket.vue";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Drawer from "primevue/drawer";
import ConfirmDialog from "primevue/confirmdialog";
import {
  Plus,
  Search,
  X,
  Eye,
  Printer,
  Download,
  Receipt,
  User,
  Package,
  AlignLeft,
  Ban,
  Banknote,
  Clock,
  CreditCard,
  Send,
  Wallet
} from "lucide-vue-next";

const router = useRouter();
const queryClient = useQueryClient();
const confirm = useConfirm();
const businessStore = useBusinessStore();
const companyStore = useCompanyStore();

// Opciones de métodos de pago
const paymentMethodOptions = [
  { label: "Efectivo", value: "efectivo", icon: Banknote },
  { label: "Crédito", value: "credito", icon: Clock },
  { label: "Tarjeta", value: "tarjeta", icon: CreditCard },
  { label: "Transferencia", value: "transferencia", icon: Send },
  { label: "Otro", value: "otro", icon: Wallet },
];

const getPaymentMethodLabel = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.label : (val || "—");
};

const getPaymentMethodIcon = (val) => {
  const opt = paymentMethodOptions.find((o) => o.value === val);
  return opt ? opt.icon : Wallet;
};

// Estados de la lista
const statusFilter = ref("paid");
const searchQuery = ref("");
const debouncedSearch = ref("");
const pageOffset = ref(0);
const pageSize = ref(15);

let searchTimer = null;
watch(searchQuery, (val) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim();
    pageOffset.value = 0;
  }, 250);
});

watch(statusFilter, () => {
  pageOffset.value = 0;
});

const onPageChange = (event) => {
  pageOffset.value = event.first;
  pageSize.value = event.rows;
};

const queryStatuses = computed(() => {
  if (statusFilter.value === "cancelled") return ["cancelled"];
  if (statusFilter.value === "all") return ["paid", "cancelled"];
  return ["paid"];
});

const queryPaymentMethod = computed(() => (statusFilter.value === "credit" ? "credito" : null));

const kpisQuery = useQuery({
  queryKey: ["sales-kpis", computed(() => companyStore.activeCompanyId)],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => getSalesKPIs(signal),
});
const { isInitialLoading: kpisInitialLoading } = resolveQueryState(kpisQuery);

// Fetch paginado en servidor de facturas
const ordersQuery = useQuery({
  queryKey: [
    "sales-orders",
    computed(() => companyStore.activeCompanyId),
    statusFilter,
    debouncedSearch,
    pageOffset,
    pageSize,
  ],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) =>
    listOffers({
      limit: pageSize.value,
      offset: pageOffset.value,
      statuses: queryStatuses.value,
      paymentMethod: queryPaymentMethod.value,
      search: debouncedSearch.value,
      withCount: true,
      signal,
    }),
});
const { data: ordersRes } = ordersQuery;
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(ordersQuery);

const filteredOrders = computed(() => ordersRes.value?.data || []);
const totalRecords = computed(() => ordersRes.value?.total ?? 0);

const kpiStats = computed(() => {
  const k = kpisQuery.data.value || {};
  const paidCount = Number(k.facturadoCount || 0);
  const paidTotal = Number(k.facturadoTotal || 0);
  return {
    monthTotal: Number(k.monthTotal || 0),
    monthCount: Number(k.monthCount || 0),
    paidCount,
    paidTotal,
    creditCount: Number(k.porCobrarCount || 0),
    creditTotal: Number(k.porCobrarTotal || 0),
    cancelledCount: Number(k.canceladasCount || 0),
    cancelledTotal: Number(k.canceladasTotal || 0),
    avgTotal: paidCount > 0 ? paidTotal / paidCount : 0,
  };
});

const statusFilterPills = computed(() => [
  { label: `Pagadas (${kpiStats.value.paidCount})`, value: "paid" },
  { label: `A crédito (${kpiStats.value.creditCount})`, value: "credit" },
  { label: `Canceladas (${kpiStats.value.cancelledCount})`, value: "cancelled" },
  { label: `Todas (${kpiStats.value.paidCount + kpiStats.value.cancelledCount})`, value: "all" },
]);

const orderPricing = computed(() => buildCustomerOrderPricing(currentOrder.value, items.value, { hidePosFee: false }));

// Estados del detalle
const drawerVisible = ref(false);
const currentOrder = ref(null);
const items = ref([]);
const loadingItems = ref(false);

// Estado para impresión de ticket
const printingOrder = ref(null);
const printingItems = ref([]);

// Helpers visuales
const getInitials = (name) => {
  const parts = String(name || "C").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const formatShortDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-NI", { day: "numeric", month: "short", year: "numeric" });
};

const formatShortTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit" });
};

const statusLabel = (s) =>
  ({
    paid: "Pagada",
    cancelled: "Cancelada",
    draft: "Oferta",
  }[s] || s);

const statusPillClass = (s) =>
  ({
    paid: "bg-[#E3F6EC] text-[#17714A]",
    cancelled: "bg-[#FDE9E3] text-[#9B2C1F]",
    draft: "bg-[#E8EAF8] text-[#23235B]",
  }[s] || "bg-[#E8EAF8] text-[#23235B]");

const orderPillLabel = (o) => {
  if (o.status === "paid" && o.payment_method === "credito") return "Por cobrar";
  return statusLabel(o.status);
};

const orderPillClass = (o) => {
  if (o.status === "paid" && o.payment_method === "credito") return "bg-[#FFF1E0] text-[#8A4B00]";
  return statusPillClass(o.status);
};

const goToNewSale = () => {
  router.push({ name: "VentasOfertas" });
};

const onRowClick = (e) => {
  if (e.originalEvent) {
    e.originalEvent.preventDefault();
  }
  openOrder(e.data);
};

const stopAndOpen = (data, event) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  openOrder(data);
};

const openOrder = async (order) => {
  try {
    currentOrder.value = order;
    items.value = [];
    drawerVisible.value = true;
    loadingItems.value = true;

    const its = await getOrderItems(order.id);
    items.value = its;
  } catch (err) {
    handleError(err, "No se pudieron cargar los detalles de la factura");
  } finally {
    loadingItems.value = false;
  }
};

const confirmCancelOrder = () => {
  confirm.require({
    message: "¿Estás seguro de cancelar esta venta? El stock se repondrá automáticamente.",
    header: "Confirmar cancelación",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Sí, cancelar venta",
    rejectLabel: "No, regresar",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        await cancelOrder(currentOrder.value.id);
        showSuccess("Venta cancelada correctamente");
        drawerVisible.value = false;
        queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
        queryClient.invalidateQueries({ queryKey: ["sales-offers"] });
        queryClient.invalidateQueries({ queryKey: ["sales-kpis"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
        queryClient.invalidateQueries({ queryKey: ["reportes-completos"] });
        queryClient.invalidateQueries({ queryKey: ["productos"] });
      } catch (err) {
        handleError(err);
      }
    },
  });
};

const handlePrintTicket = async (order, event) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  try {
    printingOrder.value = order;
    const its = await getOrderItems(order.id);
    printingItems.value = its;
    await nextTick();
    window.print();
  } catch (error) {
    console.error("Error printing receipt:", error);
    handleError(error, "No se pudo preparar la impresión del ticket.");
  }
};

const handlePrint = async (order, event) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!order) return;
  try {
    const its = await getOrderItems(order.id);
    await printInvoice({ order, items: its, business: businessStore.settings });
  } catch (err) {
    handleError(err);
  }
};

const handleDownloadPDF = async (order, event) => {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!order) return;
  try {
    const its = await getOrderItems(order.id);
    await downloadInvoicePDF({ order, items: its, business: businessStore.settings });
    showSuccess("PDF descargado correctamente");
  } catch (err) {
    handleError(err);
  }
};

onMounted(() => {
  businessStore.fetchSettings();
});
</script>

<style scoped>
:deep(.p-drawer-content) {
  padding: 0 !important;
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
}
</style>
