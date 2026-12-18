<template>
  <Dialog
    v-model:visible="visible"
    :showHeader="false"
    modal
    :dismissableMask="true"
    :blockScroll="true"
    class="w-full max-w-[94vw] md:max-w-3xl gl-dialog gl-dialog-flush"
  >
    <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums">
      <!-- Encabezado GL -->
      <div class="shrink-0 px-5 py-3.5 border-b border-[#EAECF5] flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
            <Package class="w-5 h-5" aria-hidden="true" />
          </div>
          <div class="flex flex-col min-w-0">
            <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A] truncate">
              Catálogo
            </h2>
            <p class="m-0 text-[12px] text-[#54587A] truncate">
              {{
                keepOpen
                  ? (activeProduct ? 'Configura cómo agregar este producto a la oferta' : 'Toca un producto para elegir paquete o cantidad')
                  : 'Toca para seleccionar un producto'
              }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            @click="openCreateModal"
            class="min-h-[44px] px-4 rounded-full border-0 bg-[#E8EAF8] text-[#23235B] hover:opacity-90 font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 transition-opacity"
          >
            <Plus class="w-4 h-4" aria-hidden="true" />
            <span>Nuevo</span>
          </button>
          <button
            type="button"
            @click="visible = false"
            aria-label="Cerrar catálogo"
            class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Banner de código escaneado pendiente -->
      <div
        v-if="pendingBarcode"
        role="status"
        class="shrink-0 px-5 py-2.5 bg-[#FFF1E0] border-b border-[#F5D0A9] text-[#8A4B00] flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <QrCode class="w-4 h-4 shrink-0" aria-hidden="true" />
          <p class="m-0 text-[13px] font-bold leading-snug break-words">
            Código "{{ pendingBarcode }}" no encontrado: selecciona a qué producto corresponde para registrar el paquete o agregarlo.
          </p>
        </div>
        <button
          type="button"
          @click="emit('clear-pending-barcode')"
          aria-label="Descartar código escaneado"
          class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#8A4B00]/10 text-[#8A4B00] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X class="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <!-- Barra de búsqueda -->
      <div
        v-if="!(keepOpen && activeProduct)"
        class="shrink-0 px-5 py-3.5 bg-[#F3F5FA] border-b border-[#EAECF5]"
      >
        <div class="relative w-full">
          <span class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#23235B]">
            <Search class="w-5 h-5" aria-hidden="true" />
          </span>
          <input
            ref="searchInputRef"
            v-model="searchText"
            type="text"
            aria-label="Buscar producto en el catálogo"
            :placeholder="companyStore.isMotoTech ? 'Buscar por nombre, código, marca o modelo...' : 'Buscar productos por nombre o código...'"
            @input="onSearch"
            class="w-full h-[50px] pl-11 pr-12 text-[15px] text-[#14153A] placeholder:text-[#54587A] bg-white border border-[#E1E4F0] rounded-[16px] focus:outline-none focus:border-[#23235B] focus:ring-2 focus:ring-[#23235B]/20 transition-colors"
          />
          <button
            v-if="searchText"
            type="button"
            @click="clearSearch"
            aria-label="Limpiar búsqueda"
            class="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full border-0 bg-transparent hover:bg-[#F3F5FA] text-[#54587A] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <!-- Cuerpo desplazable -->
      <div class="flex-1 min-h-0 overflow-y-auto bg-white">
        <!-- Panel inline de configuración (modo multi-selección) -->
        <div
          v-if="keepOpen && activeProduct"
          class="p-5 flex flex-col gap-4"
        >
          <!-- Barra de regreso y estado en lista -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              @click="closeInlineConfig({ focusSearch: true })"
              class="min-h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft class="w-4 h-4" aria-hidden="true" />
              <span>Volver a resultados</span>
            </button>

            <span
              v-if="getSelectedQty(activeProduct) > 0"
              class="inline-flex items-center px-3 py-1 rounded-full bg-[#E3F6EC] text-[#17714A] text-[12px] font-extrabold tabular-nums"
            >
              En lista: {{ formatQty(getSelectedQty(activeProduct)) }} {{ productUnit(activeProduct) }}
            </span>
          </div>

          <!-- Resumen del producto activo -->
          <div class="p-4 rounded-[18px] bg-[#F3F5FA] border border-[#E1E4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="m-0 text-[16px] font-extrabold text-[#14153A] leading-snug break-words">
                  {{ activeProduct.nombre }}
                </h3>
                <span
                  v-if="activeProduct.codigo"
                  class="text-[11px] bg-white text-[#54587A] px-2 py-0.5 rounded-[8px] font-mono border border-[#E1E4F0]"
                >
                  {{ activeProduct.codigo }}
                </span>
              </div>
              <p
                v-if="activeProduct.marca || activeProduct.modelo || activeProduct.talla || activeProduct.color"
                class="m-0 mt-1 text-[12px] text-[#43476B] font-semibold truncate"
              >
                {{ [activeProduct.marca, activeProduct.modelo, activeProduct.talla ? `Talla ${activeProduct.talla}` : '', activeProduct.color].filter(Boolean).join(' · ') }}
              </p>
            </div>

            <div class="flex flex-col items-start sm:items-end gap-1 shrink-0">
              <span
                v-if="isServicio(activeProduct) && Number(activeProduct.precio || 0) <= 0"
                class="px-3 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[12px] font-extrabold"
              >
                Precio variable
              </span>
              <span
                v-else
                class="text-[16px] font-extrabold text-[#14153A] font-mono tabular-nums"
              >
                {{ formatCurrency(activeProduct.precio) }}
                <span class="text-[12px] font-semibold text-[#54587A]">
                  / {{ productUnit(activeProduct) }}
                </span>
              </span>

              <span
                v-if="isServicio(activeProduct)"
                class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8EAF8] text-[#23235B]"
              >
                <Tag class="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Servicio / Envío</span>
              </span>
              <div v-else class="flex flex-wrap items-center gap-1.5">
                <span
                  :class="[
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums',
                    getStockBadgeMeta(getInlineStock(activeProduct)).badgeClass,
                  ]"
                >
                  <component :is="getStockBadgeMeta(getInlineStock(activeProduct)).icon" class="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>
                    {{ !companyStore.isMotoTech && isPackageOrWeightProduct(activeProduct) ? 'Granel' : 'Stock' }}:
                    {{ formatQty(getInlineStock(activeProduct)) }} {{ productUnit(activeProduct) }}
                  </span>
                </span>
                <span
                  v-if="!companyStore.isMotoTech && Number(activeProduct.stock_empacado || 0) > 0"
                  class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8EAF8] text-[#23235B] tabular-nums"
                >
                  Empacado: {{ formatQty(activeProduct.stock_empacado) }} {{ productUnit(activeProduct) }}
                </span>
              </div>
            </div>
          </div>

          <!-- Caso 1: Venta Carnicería con paquetes o peso -->
          <template v-if="isPackageOrWeightProduct(activeProduct)">
            <div
              v-if="addedPackagesCount > 0"
              role="status"
              class="px-3.5 py-2.5 rounded-[14px] bg-[#E3F6EC] text-[#17714A] text-[13px] font-bold flex items-center gap-2"
            >
              <CheckCircle2 class="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {{ addedPackagesCount }}
                {{ addedPackagesCount === 1 ? 'paquete agregado' : 'paquetes agregados' }}
                <template v-if="lastAddedPackageLabel"> · Último: {{ lastAddedPackageLabel }}</template>
              </span>
            </div>

            <!-- Paquetes disponibles -->
            <div class="flex flex-col gap-2.5">
              <div class="flex items-center gap-2">
                <Package class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
                <span class="text-[14px] font-extrabold text-[#14153A]">Paquetes disponibles</span>
                <span
                  v-if="!isLoadingPackages"
                  class="px-2.5 py-0.5 rounded-full text-[12px] font-extrabold"
                  :class="availablePackages.length > 0 ? 'bg-[#E8EAF8] text-[#23235B]' : 'bg-[#F3F5FA] text-[#54587A]'"
                >
                  {{ availablePackages.length }}
                </span>
              </div>

              <div
                v-if="isLoadingPackages"
                class="px-4 py-4 rounded-[16px] bg-[#F3F5FA] border border-[#E1E4F0] flex items-center gap-2.5 text-[13px] font-semibold text-[#54587A]"
              >
                <Loader2 class="w-4 h-4 animate-spin text-[#23235B] shrink-0" aria-hidden="true" />
                <span>Buscando paquetes disponibles...</span>
              </div>

              <div
                v-else-if="packagesError"
                class="px-4 py-3 rounded-[16px] bg-[#FFF1E0] border border-[#F5D0A9] text-[#8A4B00] text-[13px] font-semibold flex items-center gap-2"
              >
                <AlertTriangle class="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{{ packagesError }}</span>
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
                        {{ formatQty(pkg.peso) }} {{ productUnit(activeProduct) }}
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[12px] text-[#54587A]">
                      <span class="font-mono">
                        {{ formatCurrency(pkg.precio_por_unidad) }}/{{ productUnit(activeProduct) }}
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
                    @click="addInlinePackage(pkg)"
                    class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
                  >
                    <Plus class="w-4 h-4" aria-hidden="true" />
                    <span>Agregar paquete</span>
                  </button>
                </div>
              </div>

              <div
                v-else
                class="px-4 py-3 rounded-[16px] bg-[#F3F5FA] border border-[#E1E4F0] text-[13px] text-[#54587A] flex items-center gap-2"
              >
                <Info class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
                <span>
                  {{
                    addedPackagesCount > 0
                      ? 'Ya agregaste todos los paquetes disponibles de este producto.'
                      : 'No hay paquetes disponibles; puedes registrar uno nuevo aquí o agregarlo a granel.'
                  }}
                </span>
              </div>

              <!-- Registrar paquete nuevo -->
              <div class="pt-3 border-t border-[#EAECF5] flex flex-col gap-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <Package class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
                    <span class="text-[14px] font-extrabold text-[#14153A]">Registrar paquete nuevo</span>
                  </div>
                  <button
                    type="button"
                    @click="showCreatePkgForm = !showCreatePkgForm"
                    class="min-h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-[#E8EAF8] text-[#23235B] hover:opacity-90 font-bold text-[12px] cursor-pointer inline-flex items-center gap-1.5 transition-opacity shrink-0"
                  >
                    <Plus v-if="!showCreatePkgForm" class="w-4 h-4" aria-hidden="true" />
                    <ChevronUp v-else class="w-4 h-4" aria-hidden="true" />
                    <span>{{ showCreatePkgForm ? 'Ocultar formulario' : 'Registrar paquete nuevo' }}</span>
                  </button>
                </div>

                <div
                  v-if="showCreatePkgForm"
                  class="p-4 rounded-[18px] bg-[#F3F5FA] border border-[#E1E4F0] flex flex-col gap-3"
                >
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="flex flex-col gap-1.5">
                      <label for="inline_new_pkg_weight" class="text-[13px] font-bold text-[#14153A]">
                        Peso ({{ productUnit(activeProduct) }})
                      </label>
                      <InputNumber
                        id="inline_new_pkg_weight"
                        v-model="newPkgWeight"
                        :min="0.001"
                        :minFractionDigits="0"
                        :maxFractionDigits="3"
                        :step="0.25"
                        fluid
                        inputClass="font-mono font-extrabold text-[#14153A]"
                        @input="onNewPkgWeightInput"
                        @keydown.enter.prevent="createAndAddInlinePackage"
                      />
                    </div>

                    <div class="flex flex-col gap-1.5">
                      <label for="inline_new_pkg_barcode" class="text-[13px] font-bold text-[#14153A]">
                        Código de barras del paquete (opcional)
                      </label>
                      <input
                        id="inline_new_pkg_barcode"
                        v-model="newPkgBarcode"
                        type="text"
                        placeholder="Ej. 200000012345"
                        @keydown.enter.prevent="createAndAddInlinePackage"
                        class="w-full h-[46px] px-3.5 text-[14px] font-mono text-[#14153A] placeholder:text-[#54587A] bg-white border border-[#E1E4F0] rounded-[14px] focus:outline-none focus:border-[#23235B] focus:ring-2 focus:ring-[#23235B]/20 transition-colors"
                      />
                    </div>
                  </div>

                  <div class="flex flex-col gap-1">
                    <label
                      for="inline_new_pkg_deduct_bulk"
                      class="min-h-[44px] px-3 py-2 rounded-[14px] bg-white border border-[#E1E4F0] flex items-center gap-3 cursor-pointer select-none"
                    >
                      <input
                        id="inline_new_pkg_deduct_bulk"
                        v-model="newPkgDeductBulk"
                        type="checkbox"
                        class="w-5 h-5 accent-[#23235B] cursor-pointer shrink-0"
                      />
                      <span class="text-[13px] font-bold text-[#14153A]">
                        Descontar de stock granel
                      </span>
                    </label>
                    <p class="m-0 px-1 text-[12px] text-[#54587A]">
                      {{
                        newPkgDeductBulk
                          ? `Descontará ${formatQty(newPkgWeight || 0)} ${productUnit(activeProduct)} del granel disponible (${formatQty(getInlineStock(activeProduct))} ${productUnit(activeProduct)}).`
                          : 'Ingresará el paquete directamente sin restar stock granel (recomendado si granel está en 0).'
                      }}
                    </p>
                  </div>

                  <div class="flex justify-end">
                    <button
                      type="button"
                      :disabled="isCreatingPkg || !(Number(newPkgWeight) > 0)"
                      @click="createAndAddInlinePackage"
                      class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
                    >
                      <Loader2 v-if="isCreatingPkg" class="w-4 h-4 animate-spin" aria-hidden="true" />
                      <Plus v-else class="w-4 h-4" aria-hidden="true" />
                      <span>{{ isCreatingPkg ? 'Registrando...' : 'Crear y agregar paquete' }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- A granel / peso libre -->
            <div class="pt-4 border-t border-[#EAECF5] flex flex-col gap-3">
              <div class="flex items-center gap-2">
                <Scale class="w-4 h-4 text-[#23235B] shrink-0" aria-hidden="true" />
                <span class="text-[14px] font-extrabold text-[#14153A]">A granel / peso libre</span>
              </div>

              <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div class="flex flex-col gap-1.5 flex-1">
                  <label for="inline_granel_qty" class="text-[13px] font-bold text-[#14153A]">
                    Peso ({{ productUnit(activeProduct) }})
                  </label>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      @click="stepDownQty(0.5)"
                      aria-label="Restar 0.5"
                      class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <Minus class="w-4 h-4" aria-hidden="true" />
                    </button>
                    <InputNumber
                      id="inline_granel_qty"
                      ref="inlinePrimaryInputRef"
                      v-model="inlineQty"
                      :min="0.001"
                      :minFractionDigits="0"
                      :maxFractionDigits="3"
                      :step="0.5"
                      fluid
                      inputClass="text-center font-mono font-extrabold text-[#14153A]"
                      @input="onInlineQtyInput"
                      @keydown.enter.prevent="confirmInlineGranel"
                    />
                    <button
                      type="button"
                      @click="stepUpQty(0.5)"
                      aria-label="Sumar 0.5"
                      class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <Plus class="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  :disabled="!(Number(inlineQty) > 0)"
                  @click="confirmInlineGranel"
                  class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
                >
                  <Plus class="w-4 h-4" aria-hidden="true" />
                  <span>Agregar a granel</span>
                </button>
              </div>
            </div>
          </template>

          <!-- Caso 2: Servicio / Envío -->
          <template v-else-if="isServicio(activeProduct)">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1.5">
                <label for="inline_servicio_monto" class="text-[13px] font-bold text-[#14153A]">
                  Monto (C$)
                </label>
                <InputNumber
                  id="inline_servicio_monto"
                  ref="inlinePrimaryInputRef"
                  v-model="inlinePrice"
                  mode="currency"
                  currency="NIO"
                  locale="es-NI"
                  :min="0"
                  :minFractionDigits="2"
                  :maxFractionDigits="2"
                  fluid
                  inputClass="font-mono font-extrabold text-[#14153A]"
                  @input="onInlinePriceInput"
                  @keydown.enter.prevent="confirmInlineServicio"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="inline_servicio_qty" class="text-[13px] font-bold text-[#14153A]">
                  Cantidad
                </label>
                <InputNumber
                  id="inline_servicio_qty"
                  v-model="inlineQty"
                  :min="1"
                  :minFractionDigits="0"
                  :maxFractionDigits="0"
                  :step="1"
                  fluid
                  inputClass="font-mono font-extrabold text-[#14153A]"
                  @input="onInlineQtyInput"
                  @keydown.enter.prevent="confirmInlineServicio"
                />
              </div>
            </div>

            <div class="pt-3 border-t border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
              <span class="text-[14px] font-extrabold text-[#14153A] font-mono tabular-nums">
                Subtotal: {{ formatCurrency(Math.max(1, Math.round(Number(inlineQty) || 1)) * Math.max(0, Number(inlinePrice) || 0)) }}
              </span>
              <button
                type="button"
                @click="confirmInlineServicio"
                class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
                <span>Agregar servicio</span>
              </button>
            </div>
          </template>

          <!-- Caso 3: Unidad o producto MotoTech -->
          <template v-else>
            <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div class="flex flex-col gap-1.5 flex-1">
                <label for="inline_unidad_qty" class="text-[13px] font-bold text-[#14153A]">
                  Cantidad ({{ productUnit(activeProduct) }})
                </label>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="stepDownQty(1)"
                    aria-label="Restar 1"
                    class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  >
                    <Minus class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <InputNumber
                    id="inline_unidad_qty"
                    ref="inlinePrimaryInputRef"
                    v-model="inlineQty"
                    :min="0.001"
                    :minFractionDigits="0"
                    :maxFractionDigits="3"
                    :step="1"
                    fluid
                    inputClass="text-center font-mono font-extrabold text-[#14153A]"
                    @input="onInlineQtyInput"
                    @keydown.enter.prevent="confirmInlineUnidad"
                  />
                  <button
                    type="button"
                    @click="stepUpQty(1)"
                    aria-label="Sumar 1"
                    class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  >
                    <Plus class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                :disabled="!(Number(inlineQty) > 0)"
                @click="confirmInlineUnidad"
                class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
              >
                <Plus class="w-4 h-4" aria-hidden="true" />
                <span>Agregar a la oferta</span>
              </button>
            </div>

            <div class="pt-3 border-t border-[#EAECF5] flex items-center justify-between text-[13px] text-[#54587A]">
              <span>Subtotal estimado</span>
              <span class="text-[15px] font-extrabold text-[#14153A] font-mono tabular-nums">
                {{ formatCurrency((Number(inlineQty) || 0) * Number(activeProduct.precio || 0)) }}
              </span>
            </div>
          </template>
        </div>

        <div v-else-if="foundProducts.length > 0">
          <div class="sticky top-0 z-10 px-5 py-2 bg-[#F3F5FA] border-b border-[#EAECF5] flex items-center justify-between">
            <span class="text-[12px] font-extrabold text-[#54587A] uppercase tracking-[0.06em]">
              {{ foundProducts.length }} {{ foundProducts.length === 1 ? 'producto encontrado' : 'productos encontrados' }}
            </span>
          </div>

          <div class="divide-y divide-[#EAECF5]">
            <button
              v-for="option in foundProducts"
              :key="option.id"
              type="button"
              @click="selectProduct(option)"
              class="w-full min-h-[44px] px-5 py-3.5 text-left border-0 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
              :class="keepOpen && getSelectedQty(option) > 0 ? 'bg-[#E3F6EC]/35 hover:bg-[#E3F6EC]/55' : 'bg-white hover:bg-[#F3F5FA]'"
            >
              <!-- Info -->
              <div class="flex-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2 mb-1">
                  <span class="font-extrabold text-[#14153A] text-[15px] leading-snug break-words">
                    {{ option.nombre }}
                  </span>
                  <span
                    v-if="keepOpen && getSelectedQty(option) > 0"
                    class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E3F6EC] text-[#17714A] text-[11px] font-extrabold tabular-nums shrink-0"
                  >
                    En lista: {{ formatQty(getSelectedQty(option)) }}
                  </span>
                  <span
                    v-if="option.codigo"
                    class="text-[11px] bg-[#F3F5FA] text-[#54587A] px-2 py-0.5 rounded-[8px] font-mono border border-[#E1E4F0] shrink-0"
                  >
                    {{ option.codigo }}
                  </span>
                  <span
                    v-if="option.codigo_barra && option.codigo_barra !== option.codigo"
                    class="text-[11px] bg-[#F3F5FA] text-[#54587A] px-2 py-0.5 rounded-[8px] font-mono border border-[#E1E4F0] shrink-0"
                  >
                    {{ option.codigo_barra }}
                  </span>
                </div>

                <p
                  v-if="option.marca || option.modelo || option.talla || option.color"
                  class="m-0 text-[12px] text-[#43476B] font-semibold truncate mb-0.5"
                >
                  {{ [option.marca, option.modelo, option.talla ? `Talla ${option.talla}` : '', option.color].filter(Boolean).join(' · ') }}
                </p>
                <p
                  v-if="option.descripcion"
                  class="m-0 text-[12px] text-[#54587A] truncate"
                >
                  {{ option.descripcion }}
                </p>
              </div>

              <!-- Precio, stock y botón agregar -->
              <div class="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto shrink-0">
                <div class="flex flex-col items-start sm:items-end gap-1">
                  <span
                    v-if="isServicio(option) && Number(option.precio || 0) <= 0"
                    class="text-[13px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B]"
                  >
                    Precio variable
                  </span>
                  <span
                    v-else
                    class="text-[15px] font-extrabold text-[#14153A] font-mono tabular-nums"
                  >
                    {{ formatCurrency(option.precio) }}
                    <span class="text-[12px] font-semibold text-[#54587A]">
                      / {{ option.unidad_medida || (companyStore.isMotoTech ? 'und' : 'lb') }}
                    </span>
                  </span>

                  <span
                    v-if="isServicio(option)"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8EAF8] text-[#23235B] shrink-0"
                  >
                    <Tag class="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Servicio / Envío · Sin control de stock</span>
                  </span>
                  <span
                    v-else
                    :class="[
                      'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 tabular-nums',
                      getStockBadgeMeta(option.stock).badgeClass,
                    ]"
                  >
                    <component :is="getStockBadgeMeta(option.stock).icon" class="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Stock: {{ option.stock ?? 0 }} {{ option.unidad_medida || (companyStore.isMotoTech ? 'und' : 'lbs') }}</span>
                  </span>
                </div>

                <span
                  class="min-h-[44px] px-4 rounded-full bg-[#23235B] text-white font-bold text-[13px] inline-flex items-center gap-1.5 shrink-0 group-hover:opacity-90 transition-opacity"
                >
                  <Plus class="w-4 h-4" aria-hidden="true" />
                  <span>Agregar</span>
                </span>
              </div>
            </button>
          </div>
        </div>

        <!-- Estado buscando -->
        <div
          v-else-if="isSearching"
          class="flex flex-col items-center justify-center py-12 px-4 text-center gap-2"
        >
          <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
            <Loader2 class="w-6 h-6 animate-spin" aria-hidden="true" />
          </div>
          <p class="m-0 text-[15px] font-extrabold text-[#14153A]">Buscando en el catálogo...</p>
        </div>

        <!-- Sin resultados -->
        <div
          v-else-if="cleanedSearchLength >= 2"
          class="flex flex-col items-center justify-center py-12 px-4 text-center gap-2"
        >
          <div class="w-12 h-12 rounded-[16px] bg-[#F3F5FA] border border-[#E1E4F0] text-[#54587A] flex items-center justify-center mb-1">
            <Package class="w-6 h-6" aria-hidden="true" />
          </div>
          <p class="m-0 text-[16px] font-extrabold text-[#14153A]">
            No encontramos productos
          </p>
          <p class="m-0 text-[13px] text-[#54587A] mb-2">
            Intenta con otros términos de búsqueda o crea uno nuevo.
          </p>
          <button
            type="button"
            @click="openCreateModal"
            class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <Plus class="w-4 h-4" aria-hidden="true" />
            <span>Crear nuevo producto</span>
          </button>
        </div>

        <!-- Estado inicial -->
        <div
          v-else
          class="flex flex-col items-center justify-center py-12 px-4 text-center gap-2"
        >
          <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
            <Search class="w-6 h-6" aria-hidden="true" />
          </div>
          <p class="m-0 text-[16px] font-extrabold text-[#14153A]">
            Busca en el inventario
          </p>
          <p class="m-0 text-[13px] text-[#54587A]">
            Escribe nombre o código del producto para empezar.
          </p>
        </div>
      </div>

      <!-- Barra inferior fija en modo multi-selección -->
      <div
        v-if="keepOpen"
        class="shrink-0 px-5 py-3.5 border-t border-[#EAECF5] bg-white flex items-center justify-between gap-3"
      >
        <span class="text-[14px] font-bold text-[#43476B] tabular-nums">
          {{ selectedItems.length }} en la oferta
        </span>
        <button
          type="button"
          @click="visible = false"
          class="min-h-[44px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
        >
          <Check class="w-4 h-4" aria-hidden="true" />
          <span>Listo</span>
        </button>
      </div>
    </div>

    <!-- Crear producto -->
    <ProductFormDialog
      v-model:visible="showCreateModal"
      mode="crear"
      :context="context"
      :initial-data="initialCreateData"
      @saved="onProductCreated"
    />
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { getProductos, cleanProductText } from '../../services/productos'
import { getPaquetesByProducto, crearPaquete } from '../../services/paquetes'
import { formatCurrency } from '../../utils/calculations'
import { handleError, showSuccess } from '../../utils/errorHandler'
import { useCompanyStore } from '../../stores/companyStore'
import { useBusinessStore } from '../../stores/businessStore'

import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import {
  Package,
  Search,
  Plus,
  Minus,
  X,
  Check,
  Tag,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowLeft,
  Scale,
  Calendar,
  AlertTriangle,
  Info,
  QrCode,
  ChevronUp,
} from 'lucide-vue-next'
import ProductFormDialog from '../inventory/ProductFormDialog.vue'

const companyStore = useCompanyStore()
const businessStore = useBusinessStore()

const stockUmbral = computed(() => {
  const configured = Number(businessStore.settings?.stockBajoUmbral)
  if (Number.isFinite(configured) && configured > 0) return configured
  return companyStore.isMotoTech ? 6 : 10
})

const getStockBadgeMeta = (stockVal) => {
  const n = Number(stockVal || 0)
  const umbral = stockUmbral.value
  const criticoUmbral = Math.max(1, Math.floor(umbral / 2))
  if (n <= 0) return { badgeClass: 'bg-[#FDE9E3] text-[#9B2C1F]', icon: XCircle }
  if (n <= criticoUmbral) return { badgeClass: 'bg-[#FDE9E3] text-[#9B2C1F]', icon: AlertTriangle }
  if (n <= umbral) return { badgeClass: 'bg-[#FFF1E0] text-[#8A4B00]', icon: AlertTriangle }
  return { badgeClass: 'bg-[#E3F6EC] text-[#17714A]', icon: CheckCircle2 }
}

const props = defineProps({
  theme: {
    type: String,
    default: 'indigo', // mantenido por compatibilidad con llamadas existentes
    validator: (value) => ['indigo', 'purple'].includes(value)
  },
  context: {
    type: String,
    default: 'inventory', // 'inventory' | 'purchase' | 'sale'
    validator: (value) => ['inventory', 'purchase', 'sale'].includes(value)
  },
  keepOpen: {
    type: Boolean,
    default: false
  },
  selectedItems: {
    type: Array,
    default: () => []
  },
  pendingBarcode: {
    type: String,
    default: ''
  }
})

const visible = defineModel('visible')
const emit = defineEmits(['select', 'select-package', 'clear-pending-barcode'])

const searchText = ref('')
const searchInputRef = ref(null)
const foundProducts = ref([])
const isSearching = ref(false)
const showCreateModal = ref(false)
const initialCreateData = ref({})

const activeProduct = ref(null)
const inlineQty = ref(1)
const inlinePrice = ref(0)
const inlinePackages = ref([])
const isLoadingPackages = ref(false)
const packagesError = ref('')
const addedPackagesCount = ref(0)
const lastAddedPackageLabel = ref('')
const inlinePrimaryInputRef = ref(null)
const showCreatePkgForm = ref(false)
const newPkgWeight = ref(1)
const newPkgBarcode = ref('')
const newPkgDeductBulk = ref(false)
const isCreatingPkg = ref(false)

const cleanedSearchLength = computed(() => (cleanProductText(searchText.value) || '').length)

const selectedQtyByProductId = computed(() => {
  const map = new Map()
  for (const item of props.selectedItems || []) {
    if (!item || !item.product_id) continue
    const prev = map.get(item.product_id) || 0
    map.set(item.product_id, Math.round((prev + (Number(item.qty) || 0)) * 1000) / 1000)
  }
  return map
})

const getSelectedQty = (option) => selectedQtyByProductId.value.get(option?.id) || 0

const formatQty = (val) =>
  Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 0, maximumFractionDigits: 3 })

const isServicio = (option) => String(option?.tipo_venta || '').toUpperCase() === 'SERVICIO'

const isPackageOrWeightProduct = (option) => {
  if (!option || props.context !== 'sale' || companyStore.isMotoTech || isServicio(option)) {
    return false
  }
  const tipo = String(option.tipo_venta || '').toUpperCase()
  return tipo === 'PAQUETE' || tipo === 'PESO' || Number(option.stock_empacado || 0) > 0
}

const productUnit = (option) =>
  option?.unidad_medida || (isServicio(option) ? 'servicio' : companyStore.isMotoTech ? 'und' : 'lbs')

const getInlineStock = (option) =>
  companyStore.isMotoTech ? Number(option?.stock ?? 0) : Number(option?.stock_granel ?? option?.stock ?? 0)

const availablePackages = computed(() => {
  const inCartPackageIds = new Set(
    (props.selectedItems || []).map((item) => item.package_id).filter(Boolean)
  )
  return (inlinePackages.value || []).filter(
    (pkg) => pkg.estado === 'DISPONIBLE' && !inCartPackageIds.has(pkg.id)
  )
})

const formatPackageDate = (value) => {
  if (!value) return ''
  const str = String(value)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(`${str}T12:00:00`) : new Date(str)
  if (Number.isNaN(d.getTime())) return str
  return d.toLocaleDateString('es-NI', { day: '2-digit', month: 'short', year: 'numeric' })
}

let searchTimeout = null
let searchSeq = 0
let packageFetchSeq = 0

const focusInlinePrimaryInput = () => {
  const comp = inlinePrimaryInputRef.value
  const input = comp?.$el?.querySelector('input') || comp
  if (input && typeof input.focus === 'function') {
    input.focus()
    input.select?.()
  }
}

const closeInlineConfig = async ({ focusSearch = true } = {}) => {
  packageFetchSeq++
  activeProduct.value = null
  inlinePackages.value = []
  isLoadingPackages.value = false
  packagesError.value = ''
  addedPackagesCount.value = 0
  lastAddedPackageLabel.value = ''
  showCreatePkgForm.value = false
  newPkgWeight.value = 1
  newPkgBarcode.value = ''
  newPkgDeductBulk.value = false
  isCreatingPkg.value = false
  if (focusSearch && visible.value) {
    await nextTick()
    searchInputRef.value?.focus()
    searchInputRef.value?.select?.()
  }
}

const openInlineConfig = async (p) => {
  packageFetchSeq++
  activeProduct.value = p
  inlineQty.value = 1
  inlinePrice.value = Number(p.precio || 0)
  inlinePackages.value = []
  packagesError.value = ''
  addedPackagesCount.value = 0
  lastAddedPackageLabel.value = ''
  newPkgWeight.value = 1
  newPkgBarcode.value = props.pendingBarcode || ''
  newPkgDeductBulk.value = Number(p.stock_granel || 0) >= 1
  isCreatingPkg.value = false

  const needsPackages = isPackageOrWeightProduct(p)
  showCreatePkgForm.value = needsPackages && Boolean(props.pendingBarcode)
  isLoadingPackages.value = needsPackages

  await nextTick()
  if (!needsPackages) {
    focusInlinePrimaryInput()
    return
  }

  if (!p.id) {
    isLoadingPackages.value = false
    showCreatePkgForm.value = true
    focusInlinePrimaryInput()
    return
  }

  const seq = packageFetchSeq
  try {
    const data = await getPaquetesByProducto(p.id)
    if (seq !== packageFetchSeq || activeProduct.value?.id !== p.id) return
    inlinePackages.value = (data || []).filter((pkg) => pkg.estado === 'DISPONIBLE')
  } catch (err) {
    if (seq !== packageFetchSeq || activeProduct.value?.id !== p.id) return
    console.error('Error fetching available packages:', err)
    packagesError.value = 'No se pudieron cargar los paquetes disponibles.'
  } finally {
    if (seq === packageFetchSeq) {
      isLoadingPackages.value = false
      if (availablePackages.value.length === 0) {
        showCreatePkgForm.value = true
        if (!props.pendingBarcode) {
          await nextTick()
          focusInlinePrimaryInput()
        }
      }
    }
  }
}

watch(() => props.pendingBarcode, (val) => {
  if (activeProduct.value && isPackageOrWeightProduct(activeProduct.value)) {
    newPkgBarcode.value = val || ''
    if (val) {
      showCreatePkgForm.value = true
    }
  }
})

watch(visible, async (isOpen) => {
  if (isOpen) {
    await closeInlineConfig({ focusSearch: false })
    await nextTick()
    searchInputRef.value?.focus()
    searchInputRef.value?.select?.()
  } else {
    if (props.pendingBarcode) {
      emit('clear-pending-barcode')
    }
    await closeInlineConfig({ focusSearch: false })
  }
})

const onSearch = () => {
  const q = cleanProductText(searchText.value) || ''
  clearTimeout(searchTimeout)
  if (q.length < 2) {
    searchSeq++
    foundProducts.value = []
    isSearching.value = false
    return
  }
  const currentSeq = ++searchSeq
  isSearching.value = true
  searchTimeout = setTimeout(async () => {
    try {
      const res = await getProductos({ search: q, limit: 30 })
      if (currentSeq === searchSeq) {
        foundProducts.value = res.data || []
      }
    } catch (e) {
      console.error(e)
      if (currentSeq === searchSeq) {
        foundProducts.value = []
      }
    } finally {
      if (currentSeq === searchSeq) {
        isSearching.value = false
      }
    }
  }, 300)
}

const clearSearch = async () => {
  clearTimeout(searchTimeout)
  searchSeq++
  searchText.value = ''
  foundProducts.value = []
  isSearching.value = false
  await nextTick()
  searchInputRef.value?.focus()
}

const selectProduct = (product) => {
  const p = product?.value || product
  if (!p) return

  if (props.keepOpen) {
    openInlineConfig(p)
    return
  }

  emit('select', p)
  clearTimeout(searchTimeout)
  searchSeq++
  searchText.value = ''
  foundProducts.value = []
  isSearching.value = false
  visible.value = false
}

const onInlineQtyInput = (event) => {
  if (typeof event?.value === 'number' && Number.isFinite(event.value)) {
    inlineQty.value = event.value
  }
}

const onInlinePriceInput = (event) => {
  if (typeof event?.value === 'number' && Number.isFinite(event.value)) {
    inlinePrice.value = event.value
  }
}

const stepDownQty = (step = 1) => {
  const current = Number(inlineQty.value) || 0
  const next = Math.round((current - step) * 1000) / 1000
  inlineQty.value = next >= step ? next : step
}

const stepUpQty = (step = 1) => {
  const current = Number(inlineQty.value) || 0
  inlineQty.value = Math.round((current + step) * 1000) / 1000
}

const onNewPkgWeightInput = (event) => {
  if (typeof event?.value === 'number' && Number.isFinite(event.value)) {
    newPkgWeight.value = event.value
  }
}

const createAndAddInlinePackage = async () => {
  const p = activeProduct.value
  const peso = Math.round((Number(newPkgWeight.value) || 0) * 1000) / 1000
  if (!p || !p.id || peso <= 0 || isCreatingPkg.value) return

  const cleanBarcode = newPkgBarcode.value ? newPkgBarcode.value.trim() : ''
  const deductBulk = Boolean(newPkgDeductBulk.value)

  try {
    isCreatingPkg.value = true
    const createdPkg = await crearPaquete({
      productoId: p.id,
      peso,
      precioPorUnidad: Number(p.precio || 0),
      descontarGranel: deductBulk,
      codigoBarras: cleanBarcode || null,
    })

    if (!createdPkg) return

    const nextEmpacado = Math.round((Number(p.stock_empacado || 0) + peso) * 1000) / 1000
    const currentGranel = Number(p.stock_granel ?? p.stock ?? 0)
    const nextGranel = deductBulk
      ? Math.round((currentGranel - peso) * 1000) / 1000
      : currentGranel
    const nextStock = deductBulk
      ? Math.round((nextGranel + nextEmpacado) * 1000) / 1000
      : Math.round((Number(p.stock || 0) + peso) * 1000) / 1000

    const updatedProduct = {
      ...p,
      stock_granel: nextGranel,
      stock_empacado: nextEmpacado,
      stock: nextStock,
    }
    activeProduct.value = updatedProduct
    foundProducts.value = (foundProducts.value || []).map((item) =>
      item.id === p.id ? { ...item, ...updatedProduct } : item
    )

    inlinePackages.value = [createdPkg, ...(inlinePackages.value || [])]
    emit('select-package', { pkg: createdPkg, producto: updatedProduct })
    if (props.pendingBarcode) {
      emit('clear-pending-barcode')
    }

    addedPackagesCount.value += 1
    lastAddedPackageLabel.value = `${createdPkg.sub_codigo} (${formatQty(createdPkg.peso)} ${productUnit(updatedProduct)})`
    showSuccess(`Paquete creado y agregado: ${createdPkg.sub_codigo} (${formatQty(createdPkg.peso)} ${productUnit(updatedProduct)})`)

    newPkgWeight.value = 1
    newPkgBarcode.value = ''
    newPkgDeductBulk.value = Number(updatedProduct.stock_granel || 0) >= 1
  } catch (err) {
    handleError(err, 'No se pudo registrar el paquete')
  } finally {
    isCreatingPkg.value = false
  }
}

const addInlinePackage = (pkg) => {
  const p = activeProduct.value
  if (!pkg || !p) return
  emit('select-package', { pkg, producto: p })
  addedPackagesCount.value += 1
  lastAddedPackageLabel.value = `${pkg.sub_codigo} (${formatQty(pkg.peso)} ${productUnit(p)})`
}

const confirmInlineGranel = () => {
  const p = activeProduct.value
  const qty = Math.round((Number(inlineQty.value) || 0) * 1000) / 1000
  if (!p || qty <= 0) return
  emit('select', { ...p, _customQty: qty })
  closeInlineConfig({ focusSearch: true })
}

const confirmInlineServicio = () => {
  const p = activeProduct.value
  if (!p) return
  const qty = Math.max(1, Math.round(Number(inlineQty.value) || 1))
  const price = Math.max(0, Math.round((Number(inlinePrice.value) || 0) * 100) / 100)
  emit('select', { ...p, _customQty: qty, _customPrice: price })
  closeInlineConfig({ focusSearch: true })
}

const confirmInlineUnidad = () => {
  const p = activeProduct.value
  const qty = Math.round((Number(inlineQty.value) || 0) * 1000) / 1000
  if (!p || qty <= 0) return
  emit('select', { ...p, _customQty: qty })
  closeInlineConfig({ focusSearch: true })
}

const openCreateModal = () => {
  const text = cleanProductText(searchText.value) || ''
  const pending = (props.pendingBarcode || '').trim()
  const isDigits = /^\d+$/.test(text) && text.length >= 4

  initialCreateData.value = {
    codigo: isDigits ? text : '',
    codigo_barra: pending || (isDigits ? text : ''),
    nombre: isDigits ? '' : text,
    categoria: '',
    stock: 0,
    precio: 0,
    descripcion: ''
  }
  showCreateModal.value = true
}

const onProductCreated = (newProduct) => {
  showCreateModal.value = false
  if (props.pendingBarcode && !isPackageOrWeightProduct(newProduct)) {
    emit('clear-pending-barcode')
  }
  selectProduct(newProduct)
}

onBeforeUnmount(() => {
  packageFetchSeq++
  clearTimeout(searchTimeout)
})
</script>
