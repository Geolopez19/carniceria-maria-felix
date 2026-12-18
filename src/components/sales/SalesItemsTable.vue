<template>
  <section
    class="bg-white rounded-[24px] border border-[#E1E4F0] tabular-nums"
  >
    <div
      class="px-5 py-4 rounded-t-[23px] border-b border-[#EAECF5] flex flex-wrap justify-between items-center gap-3"
    >
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
          <ShoppingCart class="w-5 h-5" aria-hidden="true" />
        </div>
        <div class="flex items-center gap-2.5">
          <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Productos</h3>
          <span
            v-if="items.length > 0"
            class="bg-[#E8EAF8] text-[#23235B] px-2.5 py-0.5 rounded-full text-[12px] font-extrabold"
          >
            {{ items.length }}
          </span>
        </div>
      </div>
      <div v-if="!readOnly" class="flex items-center gap-2">
        <button
          type="button"
          @click.prevent="showProductModal = true"
          class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
        >
          <Search class="w-4 h-4" aria-hidden="true" />
          <span>Buscar en catálogo</span>
        </button>
      </div>
    </div>

    <!-- Barra dual: Escáner de código de barras + Búsqueda rápida en vivo -->
    <div
      v-if="!readOnly"
      class="relative z-20 px-5 py-3.5 bg-[#F3F5FA] border-b border-[#EAECF5] flex flex-col sm:flex-row items-center gap-3"
    >
      <div ref="quickSearchContainerRef" class="relative flex-1 w-full">
        <span class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#23235B]">
          <QrCode class="w-5 h-5" aria-hidden="true" />
        </span>
        <input
          ref="barcodeInputRef"
          v-model="barcodeQuery"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="showQuickDropdown"
          aria-label="Escanear código de barras o buscar producto por nombre"
          placeholder="Escanea código o escribe nombre del producto..."
          @input="onBarcodeInput"
          @focus="onBarcodeFocus"
          @keydown.down.prevent="moveQuickSelection(1)"
          @keydown.up.prevent="moveQuickSelection(-1)"
          @keydown.escape="closeQuickDropdown"
          @keydown.enter.prevent="handleInputEnter"
          class="w-full h-[46px] pl-11 pr-28 text-[14px] text-[#14153A] placeholder:text-[#54587A] bg-white border border-[#E1E4F0] rounded-full focus:outline-none focus:border-[#23235B] focus:ring-2 focus:ring-[#23235B]/20 transition-colors"
        />
        <button
          type="button"
          @click="handleBarcodeScan"
          :disabled="isScanning"
          class="absolute right-1 top-1 bottom-1 min-h-[38px] px-4 bg-[#23235B] hover:opacity-90 text-white font-bold text-[12px] rounded-full border-0 inline-flex items-center gap-1.5 cursor-pointer transition-opacity disabled:opacity-50"
        >
          <Loader2 v-if="isScanning" class="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <Plus v-else class="w-3.5 h-3.5" aria-hidden="true" />
          <span>Agregar</span>
        </button>

        <!-- Dropdown flotante de búsqueda rápida -->
        <div
          v-if="showQuickDropdown"
          role="listbox"
          class="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-[20px] border border-[#E1E4F0] shadow-[0_16px_40px_rgba(20,21,58,0.14)] overflow-hidden"
        >
          <div
            v-if="isQuickSearching && quickResults.length === 0"
            class="px-4 py-4 flex items-center gap-2.5 text-[13px] font-semibold text-[#54587A]"
          >
            <Loader2 class="w-4 h-4 animate-spin text-[#23235B] shrink-0" aria-hidden="true" />
            <span>Buscando productos...</span>
          </div>

          <div
            v-else-if="quickResults.length > 0"
            class="max-h-[320px] overflow-y-auto divide-y divide-[#EAECF5]"
          >
            <button
              v-for="(product, idx) in quickResults"
              :key="product.id"
              type="button"
              role="option"
              :aria-selected="idx === activeSuggestionIndex"
              @mousedown.prevent="selectQuickResult(product)"
              class="w-full min-h-[44px] px-4 py-3 text-left border-0 cursor-pointer flex items-center justify-between gap-3 transition-colors"
              :class="idx === activeSuggestionIndex ? 'bg-[#E8EAF8]' : 'bg-white hover:bg-[#F3F5FA]'"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-extrabold text-[14px] text-[#14153A] truncate">
                    {{ product.nombre }}
                  </span>
                  <span
                    v-if="getSelectedQty(product) > 0"
                    class="inline-flex items-center px-2 py-0.5 rounded-full bg-[#E3F6EC] text-[#17714A] text-[11px] font-extrabold tabular-nums shrink-0"
                  >
                    En lista: {{ formatQty(getSelectedQty(product)) }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-2 mt-0.5 text-[12px] text-[#54587A]">
                  <span v-if="product.codigo" class="font-mono">{{ product.codigo }}</span>
                  <span v-if="product.marca || product.modelo">
                    {{ [product.marca, product.modelo].filter(Boolean).join(' · ') }}
                  </span>
                  <span v-if="isServicioItem(product)" class="text-[#23235B] font-semibold">
                    Servicio / Envío
                  </span>
                  <span v-else class="tabular-nums">
                    Stock: {{ formatQty(getAvailableStock(product)) }} {{ product.unidad_medida || 'lbs' }}
                  </span>
                </div>
              </div>

              <div class="flex items-center gap-2.5 shrink-0">
                <span class="font-extrabold text-[14px] text-[#23235B] font-mono tabular-nums">
                  {{
                    isServicioItem(product) && Number(product.precio || 0) <= 0
                      ? 'Variable'
                      : formatCurrency(product.precio)
                  }}
                </span>
                <span class="w-8 h-8 rounded-full bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                  <Plus class="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
            </button>
          </div>

          <div
            v-else
            class="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#54587A]"
          >
            <span>Sin coincidencias rápidas para «{{ barcodeQuery.trim() }}»</span>
            <button
              type="button"
              @mousedown.prevent="openCatalogFromQuickSearch"
              class="min-h-[44px] px-4 rounded-full border-0 bg-[#E8EAF8] text-[#23235B] font-bold text-[12px] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Search class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abrir catálogo</span>
            </button>
          </div>
        </div>
      </div>

      <span class="hidden md:inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-full bg-[#E3F6EC] text-[#17714A] text-[12px] font-bold">
        <CheckCircle2 class="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Escáner listo</span>
      </span>
    </div>

    <div class="bg-white rounded-b-[23px] overflow-hidden">
      <div
        v-if="!readOnly && hasNegativeStockItems"
        role="status"
        class="mx-4 mt-4 mb-2 px-4 py-3 rounded-[16px] bg-[#FFF1E0] border border-[#F5D0A9] text-[#8A4B00] text-[13px] font-semibold flex items-center gap-2.5"
      >
        <Info class="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Algunos productos quedarán en stock negativo temporalmente hasta que registres la compra. Puedes facturar sin problema.</span>
      </div>
      <DataTable
        :value="items"
        class="gl-table p-datatable-sm"
        v-if="items.length > 0"
        stripedRows
        size="small"
        scrollable
      >
        <Column field="product_name" header="Producto" style="min-width: 210px">
          <template #body="{ data }">
            <div class="flex flex-col gap-1">
              <span class="font-extrabold text-[#14153A] text-[14px]">{{ data.product_name }}</span>
              <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                <span
                  v-if="data.package_id"
                  class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E3F6EC] text-[#17714A] text-[11px] font-bold"
                >
                  <Package class="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Paquete físico</span>
                </span>
                <span
                  v-if="isServicioItem(data)"
                  class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-bold"
                >
                  Servicio / Envío · Precio variable
                </span>
                <span v-else class="text-[11px] text-[#54587A] font-mono font-medium">Unidad: {{ data.unidad_medida || 'lbs' }}</span>
              </div>
              <button
                v-if="!readOnly && !isMotoTech && !data.package_id && !isServicioItem(data) && (data.tipo_venta === 'PAQUETE' || Number(data.stock_empacado || 0) > 0)"
                type="button"
                @click.prevent="openPackagePickerForRow(data)"
                class="self-start mt-1 min-h-[44px] px-3.5 rounded-full border-0 bg-[#E8EAF8] hover:bg-[#DDE0F5] text-[#23235B] text-[12px] font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Package class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Elegir paquete</span>
              </button>
              <span
                v-if="willGoNegative(data)"
                class="inline-flex items-center gap-1 self-start mt-0.5 px-2.5 py-0.5 rounded-full bg-[#FFF1E0] text-[#8A4B00] text-[11px] font-bold tabular-nums"
              >
                <AlertTriangle class="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Stock: {{ formatQty(data.stock_actual) }} · Quedará en {{ formatQty(getProjectedStock(data)) }} (pendiente compra)</span>
              </span>
            </div>
          </template>
        </Column>
        <Column field="qty" header="Cant." style="width: 120px">
          <template #body="{ data }">
            <InputNumber
              v-model="data.qty"
              :disabled="readOnly || Boolean(data.package_id)"
              :min="isServicioItem(data) ? 1 : 0.001"
              :minFractionDigits="0"
              :maxFractionDigits="isServicioItem(data) ? 0 : 3"
              :step="getQtyStep(data)"
              @update:modelValue="updateItemTotal(data)"
              size="small"
              class="w-full max-w-[115px]"
              inputClass="p-2 text-center w-full font-mono font-bold text-[#14153A]"
            />
          </template>
        </Column>
        <Column field="unit_price" header="Precio" style="width: 165px">
          <template #body="{ data }">
            <div class="flex flex-col gap-1">
              <InputNumber
                :ref="(el) => setPriceInputRef(data.id, el)"
                v-model="data.unit_price"
                :disabled="readOnly"
                mode="currency"
                currency="NIO"
                locale="es-NI"
                :min="0"
                :minFractionDigits="2"
                :maxFractionDigits="2"
                :inputClass="{
                  'p-2 w-full font-mono': true,
                  '!border-[#23235B] !bg-[#E8EAF8]/60': !readOnly && isServicioItem(data) && (!data.unit_price || Number(data.unit_price) <= 0),
                  '!border-[#9B2C1F] !bg-[#FDE9E3]/40': !readOnly && !isServicioItem(data) && (!data.unit_price || Number(data.unit_price) <= 0)
                }"
                @update:modelValue="updateItemTotal(data)"
                size="small"
                class="w-full max-w-[155px]"
              />
              <span v-if="!readOnly && isServicioItem(data) && (!data.unit_price || Number(data.unit_price) <= 0)" class="text-[11px] text-[#23235B] font-bold flex items-center gap-1">
                <Pencil class="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Ingresa monto del envío</span>
              </span>
              <span v-else-if="!readOnly && (!data.unit_price || Number(data.unit_price) <= 0)" class="text-[11px] text-[#9B2C1F] font-bold flex items-center gap-1">
                <AlertCircle class="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Precio requerido</span>
              </span>
              <span v-else-if="!readOnly && isBelowCost(data)" class="text-[11px] text-[#8A4B00] font-bold flex items-center gap-1 tabular-nums">
                <AlertTriangle class="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Bajo costo ({{ formatCurrency(data.costo) }})</span>
              </span>
            </div>
          </template>
        </Column>
        <Column field="tax_rate" header="Impuesto" style="width: 140px" headerClass="text-center">
          <template #body="{ data }">
            <Select
              v-model="data.tax_rate"
              :options="taxOptions"
              optionLabel="label"
              optionValue="value"
              :disabled="readOnly || !allowTax"
              @change="updateItemTotal(data)"
              class="w-full gl-select-sm"
              size="small"
            />
          </template>
        </Column>
        <Column field="line_total" header="Total" headerClass="text-right" bodyClass="text-right" style="width: 130px">
          <template #body="{ data }">
            <span class="font-extrabold text-[#14153A] text-[14px] font-mono">{{
              formatCurrency(data.line_total)
            }}</span>
          </template>
        </Column>
        <Column v-if="!readOnly" header="" style="width: 64px">
          <template #body="{ index }">
            <button
              type="button"
              @click.prevent="removeItem(index)"
              aria-label="Quitar producto"
              title="Quitar producto"
              class="w-11 h-11 rounded-full border-0 bg-[#FDE9E3] text-[#9B2C1F] hover:opacity-85 flex items-center justify-center cursor-pointer shrink-0 transition-opacity"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </template>
        </Column>
      </DataTable>
      <div
        v-else
        class="flex flex-col items-center justify-center py-12 px-4 text-center gap-2"
      >
        <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
          <ShoppingCart class="w-6 h-6" aria-hidden="true" />
        </div>
        <p class="m-0 text-[16px] font-extrabold text-[#14153A]">Aún no agregas productos</p>
        <p class="m-0 text-[13px] text-[#54587A]">Escanea un código de barras o agrega un producto del catálogo.</p>
        <button
          v-if="!readOnly"
          type="button"
          @click.prevent="showProductModal = true"
          class="mt-2 min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
        >
          <Plus class="w-4 h-4" aria-hidden="true" />
          <span>Agregar producto</span>
        </button>
      </div>
    </div>

    <!-- Modal de Productos (multi-selección sin cerrar) -->
    <ProductSearchModal
      v-model:visible="showProductModal"
      theme="purple"
      context="sale"
      :keepOpen="true"
      :selectedItems="items"
      :pendingBarcode="pendingUnknownBarcode"
      @clear-pending-barcode="pendingUnknownBarcode = ''"
      @select="handleCatalogSelect"
      @select-package="handleCatalogPackageSelect"
    />

    <!-- Diálogo dual: Paquetes disponibles o peso libre (a granel) -->
    <Dialog
      v-model:visible="pesoDialog.visible"
      :header="pesoDialogHeader"
      modal
      class="w-full max-w-[94vw] sm:max-w-lg gl-dialog"
      :blockScroll="true"
      @hide="onPesoDialogHide"
    >
      <div class="flex flex-col gap-4 tabular-nums" v-if="pesoDialog.producto">
        <div class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0] flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[12px] font-bold text-[#54587A] block mb-0.5">Producto</span>
            <span class="font-extrabold text-[#14153A] text-[16px] block truncate">{{ pesoDialog.producto.nombre }}</span>
          </div>
          <span class="px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-extrabold font-mono shrink-0">
            {{ formatCurrency(pesoDialog.producto.precio) }} / {{ pesoDialog.producto.unidad_medida || 'lbs' }}
          </span>
        </div>

        <div
          v-if="pesoDialog.addedPackagesCount > 0"
          role="status"
          class="px-3.5 py-2.5 rounded-[14px] bg-[#E3F6EC] text-[#17714A] text-[13px] font-bold flex items-center gap-2"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {{ pesoDialog.addedPackagesCount }}
            {{ pesoDialog.addedPackagesCount === 1 ? 'paquete agregado' : 'paquetes agregados' }}
            <template v-if="pesoDialog.lastAddedLabel"> · Último: {{ pesoDialog.lastAddedLabel }}</template>
          </span>
        </div>

        <!-- Paquetes físicos disponibles (Carnicería) -->
        <div v-if="!isMotoTech" class="flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Package class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
              <span class="text-[14px] font-extrabold text-[#14153A]">
                Paquetes disponibles
              </span>
              <span
                v-if="!pesoDialog.isLoadingPackages"
                class="px-2.5 py-0.5 rounded-full text-[12px] font-extrabold"
                :class="availablePackages.length > 0 ? 'bg-[#E8EAF8] text-[#23235B]' : 'bg-[#F3F5FA] text-[#54587A]'"
              >
                {{ availablePackages.length }}
              </span>
            </div>
            <button
              type="button"
              @click="pesoDialog.showCreatePackage = !pesoDialog.showCreatePackage"
              class="min-h-[44px] px-3.5 rounded-full border border-[#E1E4F0] bg-[#E8EAF8] text-[#23235B] hover:opacity-90 font-bold text-[12px] cursor-pointer inline-flex items-center gap-1.5 transition-opacity shrink-0"
            >
              <Plus v-if="!pesoDialog.showCreatePackage" class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <ChevronUp v-else class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{{ pesoDialog.showCreatePackage ? 'Ocultar registro' : 'Registrar paquete aquí' }}</span>
            </button>
          </div>

          <div
            v-if="pesoDialog.isLoadingPackages"
            class="px-4 py-4 rounded-[16px] bg-[#F3F5FA] border border-[#E1E4F0] flex items-center gap-2.5 text-[13px] font-semibold text-[#54587A]"
          >
            <Loader2 class="w-4 h-4 animate-spin text-[#23235B] shrink-0" aria-hidden="true" />
            <span>Buscando paquetes disponibles...</span>
          </div>

          <div
            v-else-if="pesoDialog.packagesError"
            class="px-4 py-3 rounded-[16px] bg-[#FFF1E0] border border-[#F5D0A9] text-[#8A4B00] text-[13px] font-semibold flex items-center gap-2"
          >
            <AlertTriangle class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{{ pesoDialog.packagesError }}</span>
          </div>

          <div
            v-else-if="availablePackages.length > 0"
            class="max-h-[240px] overflow-y-auto flex flex-col gap-2 pr-0.5"
          >
            <div
              v-for="pkg in availablePackages"
              :key="pkg.id"
              class="p-3 rounded-[16px] border border-[#E1E4F0] bg-white flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono text-[12px] font-extrabold bg-[#E8EAF8] text-[#23235B] px-2.5 py-0.5 rounded-full">
                    {{ pkg.sub_codigo }}
                  </span>
                  <span class="font-extrabold text-[15px] text-[#14153A] font-mono">
                    {{ formatQty(pkg.peso) }} {{ pesoDialog.producto.unidad_medida || 'lbs' }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[12px] text-[#54587A]">
                  <span class="font-mono">
                    {{ formatCurrency(pkg.precio_por_unidad) }}/{{ pesoDialog.producto.unidad_medida || 'lb' }}
                  </span>
                  <span class="font-extrabold text-[#17714A] font-mono">
                    Total: {{ formatCurrency(pkg.precio_total ?? (Number(pkg.peso) * Number(pkg.precio_por_unidad))) }}
                  </span>
                  <span v-if="pkg.fecha_vencimiento" class="inline-flex items-center gap-1">
                    <Calendar class="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Vence: {{ formatPackageDate(pkg.fecha_vencimiento) }}</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                @click="pickPackageFromDialog(pkg)"
                class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          <div
            v-else
            class="px-4 py-3 rounded-[16px] bg-[#F3F5FA] border border-[#E1E4F0] text-[13px] text-[#54587A] flex items-center gap-2"
          >
            <Info class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
            <span>
              <template v-if="pesoDialog.addedPackagesCount > 0">
                Ya agregaste todos los paquetes disponibles de este producto.
              </template>
              <template v-else-if="pesoDialog.onlyPackages">
                No hay paquetes disponibles para este producto. Puedes registrar uno aquí o ajustar el peso a granel en la tabla.
              </template>
              <template v-else>
                No hay paquetes disponibles; puedes registrar uno aquí o agregarlo por peso a granel.
              </template>
            </span>
          </div>

          <!-- Formulario colapsable para registrar paquete nuevo -->
          <div
            v-if="pesoDialog.showCreatePackage"
            class="p-4 rounded-[18px] bg-[#F3F5FA] border border-[#E1E4F0] flex flex-col gap-3"
          >
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1.5">
                <label for="peso_dialog_new_pkg_weight" class="text-[13px] font-bold text-[#14153A]">
                  Peso ({{ pesoDialog.producto.unidad_medida || 'lbs' }})
                </label>
                <InputNumber
                  id="peso_dialog_new_pkg_weight"
                  v-model="pesoDialog.newPkgWeight"
                  :min="0.001"
                  :minFractionDigits="0"
                  :maxFractionDigits="3"
                  :step="0.25"
                  fluid
                  inputClass="font-mono font-extrabold text-[#14153A]"
                  @input="onPesoDialogNewPkgWeightInput"
                  @keydown.enter.prevent="createAndPickPackageFromDialog"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="peso_dialog_new_pkg_barcode" class="text-[13px] font-bold text-[#14153A]">
                  Código de barras (opcional)
                </label>
                <input
                  id="peso_dialog_new_pkg_barcode"
                  v-model="pesoDialog.newPkgBarcode"
                  type="text"
                  placeholder="Ej. 200000012345"
                  @keydown.enter.prevent="createAndPickPackageFromDialog"
                  class="w-full h-[46px] px-3.5 text-[14px] font-mono text-[#14153A] placeholder:text-[#54587A] bg-white border border-[#E1E4F0] rounded-[14px] focus:outline-none focus:border-[#23235B] focus:ring-2 focus:ring-[#23235B]/20 transition-colors"
                />
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label
                for="peso_dialog_new_pkg_deduct_bulk"
                class="min-h-[44px] px-3 py-2 rounded-[14px] bg-white border border-[#E1E4F0] flex items-center gap-3 cursor-pointer select-none"
              >
                <input
                  id="peso_dialog_new_pkg_deduct_bulk"
                  v-model="pesoDialog.newPkgDeductBulk"
                  type="checkbox"
                  class="w-5 h-5 accent-[#23235B] cursor-pointer shrink-0"
                />
                <span class="text-[13px] font-bold text-[#14153A]">
                  Descontar de stock granel
                </span>
              </label>
              <p class="m-0 px-1 text-[12px] text-[#54587A]">
                {{
                  pesoDialog.newPkgDeductBulk
                    ? `Descontará ${formatQty(pesoDialog.newPkgWeight || 0)} ${pesoDialog.producto.unidad_medida || 'lbs'} del granel disponible (${formatQty(getAvailableStock(pesoDialog.producto))} ${pesoDialog.producto.unidad_medida || 'lbs'}).`
                    : 'Ingresará el paquete directamente sin restar stock granel (recomendado si granel está en 0).'
                }}
              </p>
            </div>

            <div class="flex justify-end">
              <button
                type="button"
                :disabled="pesoDialog.isCreatingPackage || !(Number(pesoDialog.newPkgWeight) > 0)"
                @click="createAndPickPackageFromDialog"
                class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <Loader2 v-if="pesoDialog.isCreatingPackage" class="w-4 h-4 animate-spin" aria-hidden="true" />
                <Plus v-else class="w-4 h-4" aria-hidden="true" />
                <span>{{ pesoDialog.isCreatingPackage ? 'Registrando...' : 'Crear y agregar' }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Peso libre (a granel) -->
        <div
          v-if="!pesoDialog.onlyPackages"
          class="flex flex-col gap-2"
          :class="{ 'pt-3 border-t border-[#EAECF5]': !isMotoTech }"
        >
          <div v-if="!isMotoTech" class="flex items-center gap-2">
            <Scale class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
            <span class="text-[14px] font-extrabold text-[#14153A]">A granel (peso libre)</span>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="peso_input" class="font-bold text-[13px] text-[#14153A]">Peso ({{ pesoDialog.producto.unidad_medida || 'lbs' }})</label>
            <InputNumber
              id="peso_input"
              v-model="pesoDialog.peso"
              :min="0.001"
              :minFractionDigits="0"
              :maxFractionDigits="3"
              :step="0.5"
              fluid
              autoFocus
              @keydown.enter.prevent="confirmarPeso"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            v-if="pesoDialog.onlyPackages"
            type="button"
            @click="closePesoDialog"
            class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <Check class="w-4 h-4" aria-hidden="true" />
            <span>{{ pesoDialog.addedPackagesCount > 0 ? 'Listo' : 'Cerrar' }}</span>
          </button>
          <template v-else>
            <button
              type="button"
              @click="closePesoDialog"
              class="min-h-[44px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
            >
              {{ pesoDialog.addedPackagesCount > 0 ? 'Listo' : 'Cancelar' }}
            </button>
            <button
              type="button"
              @click="confirmarPeso"
              class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <Check class="w-4 h-4" aria-hidden="true" />
              <span>{{ isMotoTech ? 'Agregar' : 'Agregar a granel' }}</span>
            </button>
          </template>
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from "vue";
import { formatCurrency, round2 } from "../../utils/calculations";
import { IVA_PORCENTAJE } from "../../constants";
import { getProductoByCodigo, getProductos } from "../../services/productos";
import { getPaqueteByCodigo, getDetalleVentaPaquete, getPaquetesByProducto, crearPaquete } from "../../services/paquetes";
import { useCompanyStore } from "../../stores/companyStore";
import { playBeep } from "../../utils/audio";
import { showSuccess, showWarning, handleError } from "../../utils/errorHandler";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import Dialog from "primevue/dialog";
import {
  ShoppingCart,
  Search,
  QrCode,
  Plus,
  Loader2,
  CheckCircle2,
  Info,
  AlertTriangle,
  Pencil,
  AlertCircle,
  Trash2,
  Check,
  Package,
  Scale,
  Calendar,
  ChevronUp,
} from "lucide-vue-next";
import ProductSearchModal from "../common/ProductSearchModal.vue";

const props = defineProps({
  items: {
    type: Array,
    required: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
  applyTax: {
    type: Boolean,
    default: false,
  },
  allowTax: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits(["update:items"]);

const showProductModal = ref(false);
const pendingUnknownBarcode = ref("");
const barcodeQuery = ref("");
const isScanning = ref(false);
const barcodeInputRef = ref(null);
const quickSearchContainerRef = ref(null);

const quickResults = ref([]);
const isQuickSearching = ref(false);
const showQuickDropdown = ref(false);
const activeSuggestionIndex = ref(-1);

let quickSearchTimer = null;
let quickSearchSeq = 0;
let packageFetchSeq = 0;

const companyStore = useCompanyStore();
const isMotoTech = computed(() => companyStore.isMotoTech);

const pesoDialog = ref({
  visible: false,
  producto: null,
  peso: 1.00,
  packages: [],
  isLoadingPackages: false,
  packagesError: "",
  onlyPackages: false,
  openedFromRow: false,
  replaceRowId: null,
  addedPackagesCount: 0,
  lastAddedLabel: "",
  showCreatePackage: false,
  newPkgWeight: 1,
  newPkgBarcode: "",
  newPkgDeductBulk: false,
  isCreatingPackage: false,
});

const availablePackages = computed(() => {
  const inCartPackageIds = new Set(
    (props.items || []).map((item) => item.package_id).filter(Boolean)
  );
  return (pesoDialog.value.packages || []).filter(
    (pkg) => pkg.estado === "DISPONIBLE" && !inCartPackageIds.has(pkg.id)
  );
});

const pesoDialogHeader = computed(() => {
  if (pesoDialog.value.onlyPackages) return "Elegir paquete disponible";
  if (!isMotoTech.value) return "Elegir paquete o peso a granel";
  return "Ingresar peso";
});

const taxOptions = computed(() => {
  if (!props.allowTax) {
    return [{ label: 'Exento (0%)', value: 0 }];
  }
  return [
    { label: 'Exento (0%)', value: 0 },
    { label: `IVA (${IVA_PORCENTAJE}%)`, value: IVA_PORCENTAJE }
  ];
});

const isBelowCost = (item) => {
  const cost = Number(item?.costo || 0);
  const price = Number(item?.unit_price || 0);
  return cost > 0 && price > 0 && price < cost;
};

const getAvailableStock = (p) =>
  isMotoTech.value ? Number(p?.stock ?? 0) : Number(p?.stock_granel ?? p?.stock ?? 0);

const formatPackageDate = (value) => {
  if (!value) return "";
  const str = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(`${str}T12:00:00`) : new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString("es-NI", { day: "2-digit", month: "short", year: "numeric" });
};

const isServicioItem = (item) => item?.tipo_venta === 'SERVICIO';

const selectedQtyByProductId = computed(() => {
  const map = new Map();
  for (const item of props.items || []) {
    if (!item || item.package_id || !item.product_id) continue;
    const prev = map.get(item.product_id) || 0;
    map.set(item.product_id, Math.round((prev + (Number(item.qty) || 0)) * 1000) / 1000);
  }
  return map;
});

const getSelectedQty = (product) => selectedQtyByProductId.value.get(product?.id) || 0;

const priceInputRefs = new Map();
const setPriceInputRef = (id, el) => {
  if (!id) return;
  if (el) {
    priceInputRefs.set(id, el);
  } else {
    priceInputRefs.delete(id);
  }
};

let pendingFocusPriceTimer = null;
let shouldSkipBarcodeRefocus = false;

const focusPriceInput = async (id) => {
  shouldSkipBarcodeRefocus = true;
  if (pendingFocusPriceTimer) clearTimeout(pendingFocusPriceTimer);
  await nextTick();
  const attemptFocus = () => {
    const comp = priceInputRefs.get(id);
    const input = comp?.$el?.querySelector('input');
    if (input) {
      input.focus();
      input.select?.();
    }
  };
  attemptFocus();
  // PrimeVue Dialog restores focus on close transition; re-apply after transition settles
  pendingFocusPriceTimer = setTimeout(() => {
    attemptFocus();
    shouldSkipBarcodeRefocus = false;
  }, 180);
};

const getQtyStep = (item) => {
  if (isServicioItem(item)) return 1;
  const unit = (item?.unidad_medida || '').toLowerCase();
  return item?.tipo_venta === 'PESO' || ['lbs', 'kg', 'g', 'gr', 'oz', 'l', 'lt', 'ml', 'm', 'mt'].includes(unit) ? 0.5 : 1;
};

const formatQty = (val) =>
  Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const getProjectedStock = (item) =>
  Math.round((Number(item?.stock_actual || 0) - Number(item?.qty || 0)) * 1000) / 1000;

const willGoNegative = (item) =>
  !props.readOnly && !item?.package_id && !isServicioItem(item) && item?.stock_actual !== undefined && item?.stock_actual !== null && getProjectedStock(item) < 0;

const hasNegativeStockItems = computed(() => (props.items || []).some(willGoNegative));

const closeQuickDropdown = () => {
  showQuickDropdown.value = false;
  activeSuggestionIndex.value = -1;
};

const onBarcodeInput = () => {
  const q = barcodeQuery.value ? barcodeQuery.value.trim() : "";
  clearTimeout(quickSearchTimer);
  activeSuggestionIndex.value = -1;

  if (q.length < 2) {
    quickSearchSeq++;
    quickResults.value = [];
    isQuickSearching.value = false;
    showQuickDropdown.value = false;
    return;
  }

  const seq = ++quickSearchSeq;
  isQuickSearching.value = true;
  quickSearchTimer = setTimeout(async () => {
    try {
      const res = await getProductos({ search: q, limit: 10 });
      if (seq !== quickSearchSeq) return;
      quickResults.value = res.data || [];
      showQuickDropdown.value = true;
    } catch (err) {
      if (seq !== quickSearchSeq) return;
      console.error(err);
      quickResults.value = [];
      showQuickDropdown.value = false;
    } finally {
      if (seq === quickSearchSeq) {
        isQuickSearching.value = false;
      }
    }
  }, 250);
};

const onBarcodeFocus = () => {
  const q = barcodeQuery.value ? barcodeQuery.value.trim() : "";
  if (q.length >= 2 && (quickResults.value.length > 0 || isQuickSearching.value)) {
    showQuickDropdown.value = true;
  }
};

const moveQuickSelection = (delta) => {
  if (!showQuickDropdown.value || quickResults.value.length === 0) return;
  const len = quickResults.value.length;
  if (activeSuggestionIndex.value < 0) {
    activeSuggestionIndex.value = delta > 0 ? 0 : len - 1;
  } else {
    activeSuggestionIndex.value = (activeSuggestionIndex.value + delta + len) % len;
  }
};

const selectQuickResult = async (product) => {
  if (!product) return;
  clearTimeout(quickSearchTimer);
  quickSearchSeq++;
  barcodeQuery.value = "";
  quickResults.value = [];
  isQuickSearching.value = false;
  closeQuickDropdown();

  processProductSelection(product);

  await nextTick();
  if (!shouldSkipBarcodeRefocus && !pesoDialog.value.visible && barcodeInputRef.value) {
    barcodeInputRef.value.focus();
  }
};

const openCatalogFromQuickSearch = () => {
  closeQuickDropdown();
  showProductModal.value = true;
};

const handleInputEnter = () => {
  if (
    showQuickDropdown.value &&
    activeSuggestionIndex.value >= 0 &&
    quickResults.value[activeSuggestionIndex.value]
  ) {
    selectQuickResult(quickResults.value[activeSuggestionIndex.value]);
    return;
  }
  handleBarcodeScan();
};

const handleBarcodeScan = async () => {
  const code = barcodeQuery.value ? barcodeQuery.value.trim() : "";
  if (!code) return;

  clearTimeout(quickSearchTimer);
  quickSearchSeq++;
  isQuickSearching.value = false;
  quickResults.value = [];
  closeQuickDropdown();

  try {
    isScanning.value = true;

    // 1. Buscar si el código es un paquete físico
    const paquete = await getPaqueteByCodigo(code);
    if (paquete) {
      if (paquete.estado === 'DISPONIBLE') {
        playBeep("success");
        const added = addPackageItem(paquete);
        if (added) {
          showSuccess(`Paquete añadido: ${paquete.producto.nombre} (${paquete.peso} ${paquete.producto.unidad_medida || 'lbs'})`);
        }
        barcodeQuery.value = "";
      } else {
        playBeep("error");
        // Obtener historial del paquete vendido
        const detalleVenta = await getDetalleVentaPaquete(paquete.id);
        let infoVenta = '';
        if (detalleVenta && detalleVenta.order) {
          const order = detalleVenta.order;
          const fechaStr = new Date(order.paid_at || order.created_at).toLocaleDateString('es-NI');
          infoVenta = `\nVenta: #${order.invoice_number || '—'}\nFecha: ${fechaStr}`;
        }
        showWarning(`Paquete no disponible (${paquete.estado}).\nProducto: ${paquete.producto.nombre}\nPeso: ${paquete.peso} ${paquete.producto.unidad_medida || 'lbs'}${infoVenta}`);
        barcodeQuery.value = "";
      }
      return;
    }

    // 2. Si no es paquete, buscar en el catálogo de productos
    const producto = await getProductoByCodigo(code);
    if (producto) {
      playBeep("success");
      barcodeQuery.value = "";
      processProductSelection(producto);
    } else {
      playBeep("error");
      pendingUnknownBarcode.value = code;
      barcodeQuery.value = "";
      showWarning(`Código "${code}" no encontrado. Selecciona a qué producto corresponde para registrar el paquete o agregarlo.`);
      showProductModal.value = true;
    }
  } catch (err) {
    playBeep("error");
    showWarning(`Error buscando código de barras: ${err.message || err}`);
  } finally {
    isScanning.value = false;
    await nextTick();
    if (!shouldSkipBarcodeRefocus && !pesoDialog.value.visible && !showProductModal.value && barcodeInputRef.value) {
      barcodeInputRef.value.focus();
    }
  }
};

const handleCatalogSelect = (payload) => {
  if (!payload) return;
  addProduct(payload, { fromCatalog: true });
};

const handleCatalogPackageSelect = ({ pkg, producto } = {}) => {
  if (!pkg || !producto) return;
  addPackageItem({
    ...pkg,
    producto_id: pkg.producto_id || producto.id,
    producto,
  });
};

const openPesoAndPackageDialog = async (p, { onlyPackages = false, replaceRowId = null } = {}) => {
  if (!p) return;
  const seq = ++packageFetchSeq;
  const openedFromRow = Boolean(replaceRowId);

  pesoDialog.value = {
    visible: true,
    producto: p,
    peso: 1.00,
    packages: [],
    isLoadingPackages: !isMotoTech.value,
    packagesError: "",
    onlyPackages,
    openedFromRow,
    replaceRowId,
    addedPackagesCount: 0,
    lastAddedLabel: "",
    showCreatePackage: false,
    newPkgWeight: 1,
    newPkgBarcode: "",
    newPkgDeductBulk: Number(p.stock_granel ?? p.stock ?? 0) >= 1,
    isCreatingPackage: false,
  };

  if (isMotoTech.value || !p.id) {
    pesoDialog.value.isLoadingPackages = false;
    if (!isMotoTech.value && openedFromRow) {
      pesoDialog.value.showCreatePackage = true;
    }
    return;
  }

  try {
    const data = await getPaquetesByProducto(p.id);
    if (seq !== packageFetchSeq || !pesoDialog.value.visible) return;
    pesoDialog.value.packages = (data || []).filter((pkg) => pkg.estado === "DISPONIBLE");
  } catch (err) {
    if (seq !== packageFetchSeq || !pesoDialog.value.visible) return;
    console.error("Error fetching available packages:", err);
    pesoDialog.value.packagesError = "No se pudieron cargar los paquetes disponibles.";
  } finally {
    if (seq === packageFetchSeq) {
      pesoDialog.value.isLoadingPackages = false;
      if (pesoDialog.value.openedFromRow && availablePackages.value.length === 0) {
        pesoDialog.value.showCreatePackage = true;
      }
    }
  }
};

const closePesoDialog = () => {
  pesoDialog.value.visible = false;
};

const onPesoDialogHide = async () => {
  packageFetchSeq++;
  pesoDialog.value.isLoadingPackages = false;
  pesoDialog.value.openedFromRow = false;
  pesoDialog.value.replaceRowId = null;
  pesoDialog.value.showCreatePackage = false;
  pesoDialog.value.isCreatingPackage = false;
  await nextTick();
  if (!shouldSkipBarcodeRefocus && !showProductModal.value) {
    barcodeInputRef.value?.focus();
  }
};

const openPackagePickerForRow = (row) => {
  if (!row || row.package_id || isMotoTech.value) return;
  const productForPicker = {
    id: row.product_id,
    nombre: row.product_name,
    unidad_medida: row.unidad_medida || "lbs",
    tipo_venta: row.tipo_venta || "PAQUETE",
    precio: Number(row.unit_price || 0),
    stock_granel: row.stock_actual,
    stock: row.stock_actual,
    stock_empacado: Number(row.stock_empacado || 0),
  };
  openPesoAndPackageDialog(productForPicker, {
    onlyPackages: true,
    replaceRowId: row.id,
  });
};

const onPesoDialogNewPkgWeightInput = (event) => {
  if (typeof event?.value === "number" && Number.isFinite(event.value)) {
    pesoDialog.value.newPkgWeight = event.value;
  }
};

const createAndPickPackageFromDialog = async () => {
  const p = pesoDialog.value.producto;
  const peso = Math.round((Number(pesoDialog.value.newPkgWeight) || 0) * 1000) / 1000;
  if (!p || !p.id || peso <= 0 || pesoDialog.value.isCreatingPackage) return;

  const cleanBarcode = pesoDialog.value.newPkgBarcode ? pesoDialog.value.newPkgBarcode.trim() : "";
  const deductBulk = Boolean(pesoDialog.value.newPkgDeductBulk);

  try {
    pesoDialog.value.isCreatingPackage = true;
    const createdPkg = await crearPaquete({
      productoId: p.id,
      peso,
      precioPorUnidad: Number(p.precio || 0),
      descontarGranel: deductBulk,
      codigoBarras: cleanBarcode || null,
    });

    if (!createdPkg) return;

    const nextEmpacado = Math.round((Number(p.stock_empacado || 0) + peso) * 1000) / 1000;
    const currentGranel = Number(p.stock_granel ?? p.stock ?? 0);
    const nextGranel = deductBulk
      ? Math.round((currentGranel - peso) * 1000) / 1000
      : currentGranel;
    const nextStock = deductBulk
      ? Math.round((nextGranel + nextEmpacado) * 1000) / 1000
      : Math.round((Number(p.stock || 0) + peso) * 1000) / 1000;

    pesoDialog.value.producto = {
      ...p,
      stock_granel: nextGranel,
      stock_empacado: nextEmpacado,
      stock: nextStock,
    };
    pesoDialog.value.packages = [createdPkg, ...(pesoDialog.value.packages || [])];

    pickPackageFromDialog(createdPkg);

    pesoDialog.value.newPkgWeight = 1;
    pesoDialog.value.newPkgBarcode = "";
    pesoDialog.value.newPkgDeductBulk = Number(pesoDialog.value.producto.stock_granel || 0) >= 1;
    pesoDialog.value.showCreatePackage = false;
  } catch (err) {
    handleError(err, "No se pudo registrar el paquete");
  } finally {
    pesoDialog.value.isCreatingPackage = false;
  }
};

const pickPackageFromDialog = (pkg) => {
  const p = pesoDialog.value.producto;
  if (!pkg || !p) return;

  const pkgWithProduct = {
    ...pkg,
    producto_id: pkg.producto_id || p.id,
    producto: {
      nombre: p.nombre,
      unidad_medida: p.unidad_medida || "lbs",
      tipo_venta: p.tipo_venta || "PAQUETE",
    },
  };

  const replaceRowId = pesoDialog.value.replaceRowId;
  const added = addPackageItem(pkgWithProduct, { replaceRowId });
  if (added) {
    pesoDialog.value.replaceRowId = null;
    pesoDialog.value.addedPackagesCount += 1;
    pesoDialog.value.lastAddedLabel = `${pkg.sub_codigo} (${formatQty(pkg.peso)} ${p.unidad_medida || "lbs"})`;
    showSuccess(`Paquete añadido: ${p.nombre} (${pkg.sub_codigo})`);
  }
};

const processProductSelection = (p) => {
  if (p.tipo_venta === 'PESO' || p.tipo_venta === 'PAQUETE') {
    openPesoAndPackageDialog(p);
  } else {
    addProduct(p);
  }
};

const addProduct = (p, { fromCatalog = false } = {}) => {
  if (!p) return;

  const newItems = [...props.items];
  const existing = newItems.find((i) => i.product_id === p.id && !i.package_id);
  const isServicio = p.tipo_venta === 'SERVICIO';
  const stockActual = isServicio ? 0 : getAvailableStock(p);
  const stockEmpacado = isServicio ? 0 : Number(p.stock_empacado || 0);
  const customQty = Number(p._customQty);
  const qtyToAdd = Number.isFinite(customQty) && customQty > 0
    ? Math.round(customQty * 1000) / 1000
    : 1;
  const hasCustomPrice = p._customPrice !== undefined && p._customPrice !== null;
  const customPrice = hasCustomPrice ? Number(p._customPrice) : NaN;
  const resolvedCustomPrice = Number.isFinite(customPrice) && customPrice >= 0 ? customPrice : null;
  let focusItemId = null;

  if (existing) {
    existing.qty = Math.round((Number(existing.qty || 0) + qtyToAdd) * 1000) / 1000;
    existing.stock_actual = stockActual;
    existing.stock_empacado = Number(p.stock_empacado ?? existing.stock_empacado ?? 0);
    existing.costo = Number(p.costo ?? existing.costo ?? 0);
    existing.tipo_venta = p.tipo_venta || existing.tipo_venta || 'UNIDAD';
    if (!props.allowTax) existing.tax_rate = 0;
    if (resolvedCustomPrice !== null && resolvedCustomPrice > 0) {
      existing.unit_price = resolvedCustomPrice;
    }
    updateItemTotal(existing);
    if (isServicio && Number(existing.unit_price || 0) <= 0) {
      focusItemId = existing.id;
    }
  } else {
    const qty = qtyToAdd;
    const unit_price = resolvedCustomPrice !== null ? resolvedCustomPrice : (Number(p.precio) || 0);
    const costo = Number(p.costo || 0);
    const tax_rate = (props.allowTax && props.applyTax) ? IVA_PORCENTAJE : 0;
    const base = qty * unit_price;
    const newId = crypto.randomUUID();
    newItems.push({
      id: newId,
      product_id: p.id,
      product_name: p.nombre,
      unidad_medida: p.unidad_medida || (isServicio ? 'servicio' : 'lbs'),
      tipo_venta: p.tipo_venta || 'UNIDAD',
      stock_actual: stockActual,
      stock_empacado: stockEmpacado,
      costo,
      qty,
      unit_price,
      tax_rate,
      line_total: round2(base + base * (tax_rate / 100)),
    });

    if (unit_price <= 0) {
      if (isServicio) {
        focusItemId = newId;
      } else {
        showWarning(`El producto "${p.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
      }
    } else if (costo > 0 && unit_price < costo) {
      showWarning(`"${p.nombre}" tiene precio (${formatCurrency(unit_price)}) menor al costo (${formatCurrency(costo)}).`);
    }
  }

  emit("update:items", newItems);
  if (!fromCatalog) {
    showProductModal.value = false;
  }
  if (focusItemId && !fromCatalog && !showProductModal.value) {
    focusPriceInput(focusItemId);
  }
};

const addPackageItem = (pkg, { replaceRowId = null } = {}) => {
  const newItems = [...props.items];
  
  // No permitir duplicar el mismo paquete físico en el carrito
  const existing = newItems.find((i) => i.package_id === pkg.id);
  if (existing) {
    showWarning(`El paquete ${pkg.sub_codigo} ya está en el carrito.`);
    return false;
  }

  const qty = Number(pkg.peso);
  const unit_price = Number(pkg.precio_por_unidad);
  const costo = Number(pkg.producto?.costo || 0);
  const tax_rate = (props.allowTax && props.applyTax) ? IVA_PORCENTAJE : 0;
  const base = qty * unit_price;

  const packageRow = {
    id: crypto.randomUUID(),
    product_id: pkg.producto_id || pkg.producto?.id,
    product_name: `${pkg.producto.nombre} (${pkg.sub_codigo})`,
    unidad_medida: pkg.producto.unidad_medida || 'lbs',
    tipo_venta: pkg.producto?.tipo_venta || 'PAQUETE',
    costo,
    qty,
    unit_price,
    tax_rate,
    line_total: round2(base + base * (tax_rate / 100)),
    package_id: pkg.id
  };

  if (replaceRowId) {
    const replaceIdx = newItems.findIndex((i) => i.id === replaceRowId && !i.package_id);
    if (replaceIdx !== -1) {
      newItems.splice(replaceIdx, 1, packageRow);
    } else {
      newItems.push(packageRow);
    }
  } else {
    newItems.push(packageRow);
  }

  if (unit_price <= 0) {
    showWarning(`El paquete "${pkg.producto.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
  }

  emit("update:items", newItems);
  return true;
};

const confirmarPeso = async () => {
  const p = pesoDialog.value.producto;
  const peso = Number(pesoDialog.value.peso);
  if (!p || peso <= 0) return;

  const newItems = [...props.items];
  const existing = newItems.find((i) => i.product_id === p.id && !i.package_id);
  const stockActual = getAvailableStock(p);
  const stockEmpacado = Number(p.stock_empacado || 0);

  if (existing) {
    existing.qty = Math.round((Number(existing.qty || 0) + peso) * 1000) / 1000;
    existing.stock_actual = stockActual;
    existing.stock_empacado = Number(p.stock_empacado ?? existing.stock_empacado ?? 0);
    existing.costo = Number(p.costo ?? existing.costo ?? 0);
    existing.tipo_venta = p.tipo_venta || existing.tipo_venta || 'PESO';
    if (!props.allowTax) existing.tax_rate = 0;
    updateItemTotal(existing);
  } else {
    const qty = peso;
    const unit_price = Number(p.precio) || 0;
    const costo = Number(p.costo || 0);
    const tax_rate = (props.allowTax && props.applyTax) ? IVA_PORCENTAJE : 0;
    const base = qty * unit_price;
    newItems.push({
      id: crypto.randomUUID(),
      product_id: p.id,
      product_name: p.nombre,
      unidad_medida: p.unidad_medida || 'lbs',
      tipo_venta: p.tipo_venta || 'PESO',
      stock_actual: stockActual,
      stock_empacado: stockEmpacado,
      costo,
      qty,
      unit_price,
      tax_rate,
      line_total: round2(base + base * (tax_rate / 100)),
    });

    if (unit_price <= 0) {
      showWarning(`El producto "${p.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
    } else if (costo > 0 && unit_price < costo) {
      showWarning(`"${p.nombre}" tiene precio (${formatCurrency(unit_price)}) menor al costo (${formatCurrency(costo)}).`);
    }
  }

  emit("update:items", newItems);
  pesoDialog.value.visible = false;
  showSuccess(`Añadido: ${p.nombre} (${peso} ${p.unidad_medida || 'lbs'})`);
  await nextTick();
  barcodeInputRef.value?.focus();
};

const updateItemTotal = (item) => {
  if (!props.allowTax) item.tax_rate = 0;
  const base = Math.max(0, (Number(item.qty) || 0) * (Number(item.unit_price) || 0) - (Number(item.discount) || 0));
  const rate = Number(item.tax_rate) || 0;
  item.line_total = round2(base + base * (rate / 100));
  emit("update:items", [...props.items]);
};

const removeItem = (index) => {
  const newItems = [...props.items];
  newItems.splice(index, 1);
  emit("update:items", newItems);
};

const handleDocumentPointerDown = (event) => {
  if (!showQuickDropdown.value) return;
  if (quickSearchContainerRef.value && !quickSearchContainerRef.value.contains(event.target)) {
    closeQuickDropdown();
  }
};

onMounted(() => {
  document.addEventListener("pointerdown", handleDocumentPointerDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
  clearTimeout(quickSearchTimer);
  clearTimeout(pendingFocusPriceTimer);
});
</script>
