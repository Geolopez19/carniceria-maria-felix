<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Breadcrumb y encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-2 text-[14px] font-semibold text-[#54587A]">
          <button
            type="button"
            @click="volverAInventario"
            class="border-0 bg-transparent p-0 text-[#23235B] font-bold hover:underline cursor-pointer"
          >
            Inventario
          </button>
          <ChevronRight class="w-4 h-4 text-[#54587A]" aria-hidden="true" />
          <span>Empaquetar producto</span>
        </div>
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Empaquetar producto
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Convierte producto a granel en paquetes con peso variable y etiqueta térmica.
        </p>
      </div>

      <button
        type="button"
        @click="volverAInventario"
        class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] hover:bg-[#F3F5FA] transition-colors cursor-pointer inline-flex items-center gap-2"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Volver a inventario</span>
      </button>
    </div>

    <!-- Banner de error o actualización en segundo plano -->
    <QueryBanner
      :is-error="productsError"
      :is-refreshing="loadingProducts && products.length > 0"
      error-message="No pudimos cargar los productos para empaque."
      refreshing-label="Actualizando catálogo..."
      @retry="fetchAllProducts"
    />

    <!-- Skeleton de carga inicial -->
    <div v-if="loadingProducts && products.length === 0" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="lg:col-span-8 flex flex-col gap-5">
        <div class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
          <div class="gl-sk h-6 w-48"></div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="gl-sk h-12 w-full rounded-[16px]"></div>
            <div class="gl-sk h-12 w-full rounded-[16px]"></div>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div class="gl-sk h-16 w-full rounded-[16px]"></div>
            <div class="gl-sk h-16 w-full rounded-[16px]"></div>
            <div class="gl-sk h-16 w-full rounded-[16px]"></div>
          </div>
        </div>
      </div>
      <div class="lg:col-span-4 bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
        <div class="gl-sk h-6 w-40"></div>
        <div class="gl-sk h-44 w-full rounded-[20px]"></div>
        <div class="gl-sk h-12 w-full rounded-full"></div>
      </div>
    </div>

    <!-- Contenido principal -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start gl-fade-in">
      <!-- Columna izquierda: Configuración de origen y paquete -->
      <div class="lg:col-span-8 flex flex-col gap-5">
        <!-- Tarjeta 1: Origen de mercancía -->
        <section class="bg-white border border-[#E1E4F0] rounded-[28px] p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex items-center gap-3 pb-3 border-b border-[#EAECF5]">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Package class="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Origen de mercancía</h2>
              <p class="m-0 text-[13px] text-[#54587A]">Elige el producto a granel y el lote de procedencia</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div class="flex flex-col gap-1.5">
              <label for="producto_empaque" class="text-[14px] font-bold text-[#14153A]">Producto</label>
              <Select
                id="producto_empaque"
                v-model="selectedProduct"
                :options="filteredProducts"
                optionLabel="nombre"
                filter
                placeholder="Seleccione un producto..."
                class="w-full gl-select"
                @change="onProductChange"
                :loading="loadingProducts"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="lote_empaque" class="text-[14px] font-bold text-[#14153A]">Lote / Caja</label>
                <button
                  v-if="selectedProduct"
                  type="button"
                  @click="abrirNuevoLote"
                  class="px-3 py-1 rounded-full bg-[#F3F5FA] border border-[#E1E4F0] text-[#23235B] text-[12px] font-bold hover:bg-[#E8EAF8] transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus class="w-3.5 h-3.5" aria-hidden="true" />
                  Nuevo lote
                </button>
              </div>
              <Select
                id="lote_empaque"
                v-model="selectedLote"
                :options="lotes"
                optionLabel="codigo_lote"
                placeholder="Seleccione lote..."
                class="w-full gl-select"
                :disabled="!selectedProduct"
                :loading="loadingLotes"
              >
                <template #option="slotProps">
                  <div class="flex justify-between items-center w-full gap-2">
                    <span class="font-semibold text-[#14153A]">{{ slotProps.option.codigo_lote }}</span>
                    <span v-if="slotProps.option.codigo_caja" class="text-[12px] text-[#54587A] font-mono">
                      ({{ slotProps.option.codigo_caja }})
                    </span>
                  </div>
                </template>
              </Select>
            </div>
          </div>

          <!-- Resumen de existencias del producto seleccionado -->
          <div v-if="selectedProduct" class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-3.5 flex flex-col gap-0.5">
              <span class="text-[12px] font-bold text-[#54587A]">Stock a granel</span>
              <span class="text-[18px] font-extrabold text-[#14153A]">
                {{ Number(selectedProduct.stock_granel || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }}
                <span class="text-[13px] font-semibold text-[#54587A]">{{ selectedProduct.unidad_medida || 'lbs' }}</span>
              </span>
            </div>

            <div class="bg-[#E8EAF8] border border-[#C9CCEB] rounded-[18px] p-3.5 flex flex-col gap-0.5">
              <span class="text-[12px] font-bold text-[#23235B]">Stock empacado</span>
              <span class="text-[18px] font-extrabold text-[#23235B]">
                {{ Number(selectedProduct.stock_empacado || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }}
                <span class="text-[13px] font-semibold">{{ selectedProduct.unidad_medida || 'lbs' }}</span>
              </span>
            </div>

            <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-3.5 flex flex-col gap-0.5">
              <span class="text-[12px] font-bold text-[#54587A]">Precio por {{ selectedProduct.unidad_medida || 'lb' }}</span>
              <span class="text-[18px] font-extrabold text-[#14153A]">
                {{ formatCurrency(selectedProduct.precio) }}
              </span>
            </div>
          </div>
        </section>

        <!-- Estado sin producto seleccionado -->
        <section
          v-if="!selectedProduct"
          class="bg-white border border-[#E1E4F0] rounded-[28px] p-8 flex flex-col items-center text-center gap-2"
        >
          <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
            <Tag class="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 class="m-0 text-[18px] font-extrabold text-[#14153A]">Selecciona un producto para comenzar</h3>
          <p class="m-0 text-[14px] text-[#54587A] max-w-md">
            Elige un producto de tipo paquete o peso arriba para ingresar su pesaje, calcular el total e imprimir su etiqueta térmica.
          </p>
        </section>

        <!-- Tarjeta 2: Datos del nuevo paquete -->
        <section v-else class="bg-white border border-[#E1E4F0] rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 gl-fade-in">
          <div class="flex items-center gap-3 pb-3 border-b border-[#EAECF5]">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Tag class="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Datos del nuevo paquete</h2>
              <p class="m-0 text-[13px] text-[#54587A]">Peso medido, tarifa unitaria y vigencia</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
            <div class="flex flex-col gap-1.5">
              <label for="peso_paquete" class="text-[14px] font-bold text-[#14153A]">
                Peso ({{ selectedProduct.unidad_medida || 'lbs' }})
              </label>
              <InputNumber
                id="peso_paquete"
                v-model="form.peso"
                :min="0.01"
                :minFractionDigits="2"
                :maxFractionDigits="3"
                placeholder="0.00"
                fluid
                ref="pesoInputRef"
                @update:modelValue="calcularTotal"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="precio_unidad" class="text-[14px] font-bold text-[#14153A]">
                Precio / {{ selectedProduct.unidad_medida || 'lb' }}
              </label>
              <InputNumber
                id="precio_unidad"
                v-model="form.precioPorUnidad"
                mode="currency"
                currency="NIO"
                locale="es-NI"
                fluid
                @update:modelValue="calcularTotal"
              />
            </div>

            <div class="bg-[#E3F6EC] border border-[#B8E0C8] rounded-[16px] px-4 py-2.5 flex flex-col justify-center min-h-[50px]">
              <span class="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#17714A]">Total calculado</span>
              <span class="text-[22px] font-extrabold tracking-[-0.02em] text-[#17714A]">
                {{ formatCurrency(form.precioTotal) }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div class="flex flex-col gap-1.5">
              <label for="fecha_vencimiento" class="text-[14px] font-bold text-[#14153A]">Fecha de vencimiento</label>
              <input
                id="fecha_vencimiento"
                type="date"
                v-model="form.fechaVencimiento"
                class="h-[48px] px-3.5 rounded-[16px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="codigo_barras_paquete" class="text-[14px] font-bold text-[#14153A] flex items-center gap-1.5">
                  <Barcode class="w-4 h-4 text-[#23235B]" aria-hidden="true" />
                  Código de barras del paquete
                </label>
                <span class="text-[12px] text-[#54587A]">Opcional</span>
              </div>
              <input
                id="codigo_barras_paquete"
                type="text"
                v-model="form.codigoBarras"
                placeholder="Escanear o dejar vacío para autogenerar"
                class="h-[48px] px-3.5 rounded-[16px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </div>
          </div>

          <label
            for="descontar_granel"
            class="flex items-center gap-3 bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] px-4 py-3 min-h-[48px] cursor-pointer"
          >
            <input
              type="checkbox"
              id="descontar_granel"
              v-model="form.descontarGranel"
              class="w-5 h-5 accent-[#23235B] rounded cursor-pointer shrink-0"
            />
            <span class="text-[13.5px] font-semibold text-[#14153A] select-none">
              Descontar del stock a granel (disponible: {{ Number(selectedProduct.stock_granel || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 }) }} {{ selectedProduct.unidad_medida || 'lbs' }})
            </span>
          </label>

          <div
            v-if="!form.descontarGranel"
            role="alert"
            class="bg-[#FFF1E0] border border-[#F3D3A8] text-[#8A4B00] rounded-[16px] px-4 py-3.5 flex items-start gap-3 text-[13px] font-semibold"
          >
            <AlertTriangle class="w-5 h-5 shrink-0 mt-0.5 text-[#8A4B00]" aria-hidden="true" />
            <div class="flex flex-col gap-0.5">
              <span class="font-extrabold text-[#8A4B00]">Creación de paquete sin descuento a granel</span>
              <span>
                Esta opción suma {{ Number(form.peso || 0).toLocaleString('es-NI', { maximumFractionDigits: 3 }) }} {{ selectedProduct.unidad_medida || 'lbs' }} al stock empacado y al stock total sin restarlo del stock a granel. Úsala solo si este paquete es un ingreso nuevo y no proviene del granel disponible.
              </span>
            </div>
          </div>

          <div
            v-if="form.descontarGranel && form.peso > (selectedProduct.stock_granel || 0)"
            role="alert"
            class="bg-[#FDE9E3] border border-[#F5C2B4] text-[#9B2C1F] rounded-[16px] px-4 py-3 flex items-center gap-2.5 text-[13px] font-bold"
          >
            <AlertTriangle class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>El peso ingresado supera el stock a granel disponible. Ajusta el peso o desmarca el descuento a granel.</span>
          </div>
        </section>
      </div>

      <!-- Columna derecha: Solo código de barras y opciones de impresión -->
      <aside class="lg:col-span-4 flex flex-col gap-5">
        <section class="bg-white border border-[#E1E4F0] rounded-[28px] p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2 pb-3 border-b border-[#EAECF5]">
            <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Código de barras</h2>
            <span class="px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">
              {{ sizeBadgeLabel }}
            </span>
          </div>

          <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col items-center gap-3">
            <div
              id="etiqueta-empaquetado"
              class="bg-white border border-dashed border-[#C9CCEB] rounded-[12px] flex items-center justify-center overflow-hidden shadow-xs"
              :style="previewBoxStyle"
            >
              <svg ref="barcodeSvgRef" class="w-full h-full block"></svg>
            </div>
            <span class="text-[11.5px] font-semibold text-[#54587A] text-center">
              {{ previewBarcodeCaption }}
            </span>
          </div>

          <!-- Opciones de tamaño y copias para imprimir el código de barra -->
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <label class="flex flex-col gap-1.5 sm:col-span-8">
              <span class="text-[13px] font-bold text-[#14153A]">Tamaño de etiqueta</span>
              <Select
                v-model="selectedPreset"
                :options="LABEL_PRESETS"
                optionLabel="label"
                optionValue="id"
                class="w-full"
              />
            </label>

            <div class="flex flex-col gap-1.5 sm:col-span-4">
              <span class="text-[13px] font-bold text-[#14153A]">Copias</span>
              <div class="h-[46px] px-1.5 rounded-[14px] border border-[#E1E4F0] bg-white flex items-center justify-between">
                <button
                  type="button"
                  @click="copies = Math.max(1, copies - 1)"
                  aria-label="Menos copias"
                  class="w-9 h-9 rounded-[10px] border-0 bg-[#F3F5FA] text-[#14153A] font-extrabold text-[16px] cursor-pointer hover:bg-[#E8EAF8]"
                >
                  −
                </button>
                <span class="font-extrabold text-[15px] text-[#14153A]">{{ copies }}</span>
                <button
                  type="button"
                  @click="copies = Math.min(100, copies + 1)"
                  aria-label="Más copias"
                  class="w-9 h-9 rounded-[10px] border-0 bg-[#F3F5FA] text-[#14153A] font-extrabold text-[16px] cursor-pointer hover:bg-[#E8EAF8]"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div v-if="selectedPreset === 'custom'" class="grid grid-cols-2 gap-3 bg-[#F3F5FA] p-3.5 rounded-[16px] border border-[#E1E4F0]">
            <label class="flex flex-col gap-1">
              <span class="text-[12px] font-bold text-[#54587A]">Ancho (mm)</span>
              <input
                v-model.number="customWidth"
                type="number"
                min="15"
                max="120"
                step="1"
                class="h-[42px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] font-bold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[12px] font-bold text-[#54587A]">Alto (mm)</span>
              <input
                v-model.number="customHeight"
                type="number"
                min="12"
                max="100"
                step="1"
                class="h-[42px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] font-bold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              />
            </label>
          </div>

          <div class="flex flex-col gap-2.5 pt-1">
            <!-- Único botón menta de la pantalla -->
            <button
              type="button"
              @click="guardarPaquete(true)"
              :disabled="!isValidForm || saving"
              class="h-[54px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] cursor-pointer inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed w-full"
            >
              <i v-if="saving" class="pi pi-spin pi-spinner text-sm" aria-hidden="true"></i>
              <Printer v-else class="w-4 h-4" aria-hidden="true" />
              <span>Guardar e imprimir</span>
            </button>

            <button
              type="button"
              @click="guardarPaquete(false)"
              :disabled="!isValidForm || saving"
              class="h-[48px] px-6 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[14px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA] transition-colors disabled:opacity-50 disabled:cursor-not-allowed w-full"
            >
              <Save class="w-4 h-4" aria-hidden="true" />
              <span>Guardar sin imprimir</span>
            </button>

            <button
              v-if="lastCreatedPaquete"
              type="button"
              @click="reimprimirUltimoCodigo"
              class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-[#E8EAF8] text-[#23235B] font-bold text-[13.5px] cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity w-full"
            >
              <Printer class="w-4 h-4" aria-hidden="true" />
              <span>Reimprimir último ({{ lastCreatedPaquete.codigo_barras }})</span>
            </button>
          </div>
        </section>
      </aside>
    </div>

    <!-- Modal Nuevo Lote -->
    <Dialog v-model:visible="loteModal.visible" header="Registrar nuevo lote / caja" modal class="w-full max-w-[92vw] md:max-w-md gl-dialog">
      <div class="flex flex-col gap-4 tabular-nums" v-if="selectedProduct">
        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] p-3.5 flex flex-col gap-0.5">
          <span class="text-[12px] font-bold text-[#54587A]">Producto asociado</span>
          <span class="text-[15px] font-extrabold text-[#14153A]">{{ selectedProduct.nombre }}</span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="new_codigo_lote" class="text-[14px] font-bold text-[#14153A]">Código del lote *</label>
          <div class="flex gap-2">
            <input
              id="new_codigo_lote"
              v-model="loteModal.form.codigo_lote"
              type="text"
              placeholder="Ej. LOTE-20261119-001"
              class="flex-1 h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            />
            <button
              type="button"
              @click="autoGenerarLote"
              class="h-[46px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#23235B] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:bg-[#F3F5FA] shrink-0"
            >
              <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />
              Auto
            </button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="new_codigo_caja" class="text-[14px] font-bold text-[#14153A]">Código de caja (opcional)</label>
          <input
            id="new_codigo_caja"
            v-model="loteModal.form.codigo_caja"
            type="text"
            placeholder="Ej. CAJA-0125"
            class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="new_peso_recibido" class="text-[14px] font-bold text-[#14153A]">Peso recibido ({{ selectedProduct.unidad_medida || 'lbs' }}) *</label>
          <InputNumber
            id="new_peso_recibido"
            v-model="loteModal.form.peso_recibido"
            :min="0"
            :minFractionDigits="2"
            :maxFractionDigits="2"
            placeholder="0.00"
            fluid
          />
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="loteModal.visible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="guardarLote"
            :disabled="loteModal.saving"
            class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
          >
            <i v-if="loteModal.saving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <span>Registrar lote</span>
          </button>
        </div>
      </template>
    </Dialog>

    <!-- Modal Confirmación: Empaquetar sin descontar granel -->
    <Dialog
      v-model:visible="confirmSinGranelModal.visible"
      header="Confirmar empaque sin descuento a granel"
      modal
      class="w-full max-w-[92vw] md:max-w-md gl-dialog"
    >
      <div class="flex flex-col gap-4 tabular-nums" v-if="selectedProduct">
        <div class="bg-[#FFF1E0] border border-[#F3D3A8] text-[#8A4B00] rounded-[16px] p-4 flex items-start gap-3 text-[13px] font-semibold">
          <AlertTriangle class="w-5 h-5 shrink-0 mt-0.5 text-[#8A4B00]" aria-hidden="true" />
          <div class="flex flex-col gap-1">
            <span class="font-extrabold">El stock a granel no se modificará</span>
            <span>
              Estás creando un paquete nuevo sin descontar del inventario a granel. Esto incrementará el stock empacado y el stock total de este producto.
            </span>
          </div>
        </div>

        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[16px] p-4 flex flex-col gap-2 text-[14px]">
          <div class="flex justify-between gap-3">
            <span class="text-[#54587A]">Producto</span>
            <span class="font-extrabold text-[#14153A] text-right">{{ selectedProduct.nombre }}</span>
          </div>
          <div class="flex justify-between gap-3">
            <span class="text-[#54587A]">Peso del paquete</span>
            <span class="font-mono font-extrabold text-[#23235B]">
              {{ Number(form.peso || 0).toFixed(2) }} {{ selectedProduct.unidad_medida || 'lbs' }}
            </span>
          </div>
          <div class="flex justify-between gap-3">
            <span class="text-[#54587A]">Total etiqueta</span>
            <span class="font-extrabold text-[#17714A]">{{ formatCurrency(form.precioTotal) }}</span>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="confirmSinGranelModal.visible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarGuardarSinGranel"
            :disabled="saving"
            class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
          >
            <span>{{ confirmSinGranelModal.printAfterSave ? 'Confirmar e imprimir' : 'Confirmar y guardar' }}</span>
          </button>
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useCompanyStore } from '../stores/companyStore'
import { getProductos } from '../services/productos'
import { getLotesByProducto, crearLote, crearPaquete } from '../services/paquetes'
import { showSuccess, showWarning, handleError } from '../utils/errorHandler'
import { loadWithChunkRetry } from '../utils/chunkReload'
import { LABEL_PRESETS, computeLabelLayout, renderBarcodeIntoSvg, printProductLabel } from '../utils/labelPrinter'
import QueryBanner from '../components/common/QueryBanner.vue'

import Select from 'primevue/select'
import InputNumber from 'primevue/inputnumber'
import Dialog from 'primevue/dialog'
import {
  ArrowLeft,
  ChevronRight,
  Package,
  Tag,
  Barcode,
  Printer,
  Save,
  Plus,
  RefreshCw,
  AlertTriangle
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const companyStore = useCompanyStore()

// Estados de productos y lotes
const products = ref([])
const lotes = ref([])
const selectedProduct = ref(null)
const selectedLote = ref(null)
const loadingProducts = ref(false)
const productsError = ref(false)
const loadingLotes = ref(false)
const saving = ref(false)
const pesoInputRef = ref(null)
const barcodeSvgRef = ref(null)
const lastCreatedPaquete = ref(null)

const selectedPreset = ref(localStorage.getItem('gl_label_preset') || '40x25')
const customWidth = ref(Number(localStorage.getItem('gl_label_w')) || 40)
const customHeight = ref(Number(localStorage.getItem('gl_label_h')) || 25)
const copies = ref(1)

const form = ref({
  peso: null,
  precioPorUnidad: 0,
  precioTotal: 0,
  fechaVencimiento: '',
  descontarGranel: true,
  codigoBarras: ''
})

const loteModal = ref({
  visible: false,
  saving: false,
  form: {
    codigo_lote: '',
    codigo_caja: '',
    peso_recibido: null
  }
})

const confirmSinGranelModal = ref({
  visible: false,
  printAfterSave: false,
  confirmed: false
})

// Computados
const filteredProducts = computed(() => {
  // Mostrar productos de tipo PAQUETE o PESO
  return products.value.filter(p => p.tipo_venta === 'PAQUETE' || p.tipo_venta === 'PESO')
})

const isValidForm = computed(() => {
  return selectedProduct.value !== null &&
         form.value.peso > 0 &&
         form.value.precioPorUnidad > 0 &&
         (!form.value.descontarGranel || (selectedProduct.value.stock_granel || 0) >= form.value.peso)
})

const activeDims = computed(() => {
  if (selectedPreset.value === 'auto') return { widthMm: null, heightMm: null }
  if (selectedPreset.value === 'custom') {
    return {
      widthMm: Math.max(15, Math.min(120, Number(customWidth.value) || 40)),
      heightMm: Math.max(12, Math.min(100, Number(customHeight.value) || 25))
    }
  }
  const found = LABEL_PRESETS.find((p) => p.id === selectedPreset.value)
  return { widthMm: found?.widthMm || 40, heightMm: found?.heightMm || 25 }
})

const labelLayout = computed(() => computeLabelLayout(activeDims.value.widthMm, activeDims.value.heightMm, { barcodeOnly: true }))

const sizeBadgeLabel = computed(() => {
  if (selectedPreset.value === 'auto') return 'Auto (según papel)'
  return `${labelLayout.value.widthMm} × ${labelLayout.value.heightMm} mm`
})

const previewBoxStyle = computed(() => {
  const maxW = 280
  const maxH = 160
  const ratio = labelLayout.value.widthMm / labelLayout.value.heightMm
  let w = maxW
  let h = w / ratio
  if (h > maxH) {
    h = maxH
    w = h * ratio
  }
  return {
    width: `${Math.round(w)}px`,
    height: `${Math.round(h)}px`,
    padding: `${Math.max(6, Math.round(h * 0.06))}px ${Math.max(8, Math.round(w * 0.05))}px`
  }
})

const previewBarcodeCode = computed(() => {
  const custom = form.value.codigoBarras?.trim()
  if (custom) return custom
  if (lastCreatedPaquete.value?.codigo_barras) return lastCreatedPaquete.value.codigo_barras
  return '200000000000'
})

const previewBarcodeCaption = computed(() => {
  if (form.value.codigoBarras?.trim()) return `Código personalizado: ${form.value.codigoBarras.trim()}`
  if (lastCreatedPaquete.value?.codigo_barras) return `Último generado: ${lastCreatedPaquete.value.codigo_barras}`
  return 'Vista previa (el código definitivo se asigna al guardar)'
})

const formatCurrency = (val) => {
  return `C$ ${Number(val || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Cargar productos al montar
const fetchAllProducts = async () => {
  if (!companyStore.isCarniceria) return
  try {
    loadingProducts.value = true
    productsError.value = false
    const res = await getProductos({
      limit: 1000,
      fields: 'id, nombre, codigo, precio, stock, stock_granel, stock_empacado, tipo_venta, unidad_medida',
      withCount: false
    })
    products.value = res.data
    
    if (selectedProduct.value) {
      const refreshed = products.value.find(p => p.id === selectedProduct.value.id)
      if (refreshed) selectedProduct.value = refreshed
    } else {
      // Si viene productoId en query params, seleccionarlo por defecto
      const queryProdId = route.query.productoId
      if (queryProdId) {
        const found = products.value.find(p => p.id === queryProdId)
        if (found) {
          selectedProduct.value = found
          onProductChange()
        }
      }
    }
  } catch (err) {
    productsError.value = true
    handleError(err, 'Error al cargar productos')
  } finally {
    loadingProducts.value = false
  }
}

// Cargar lotes del producto seleccionado
const fetchLotes = async () => {
  if (!selectedProduct.value) {
    lotes.value = []
    selectedLote.value = null
    return
  }
  try {
    loadingLotes.value = true
    const data = await getLotesByProducto(selectedProduct.value.id)
    lotes.value = data
    if (lotes.value.length > 0) {
      selectedLote.value = lotes.value[0] // Seleccionar el más reciente
    } else {
      selectedLote.value = null
    }
  } catch (err) {
    handleError(err, 'Error al cargar lotes')
  } finally {
    loadingLotes.value = false
  }
}

const onProductChange = () => {
  if (selectedProduct.value) {
    form.value.precioPorUnidad = Number(selectedProduct.value.precio) || 0
    form.value.peso = null
    form.value.precioTotal = 0
    form.value.descontarGranel = true
    form.value.codigoBarras = ''
    
    // Asignar fecha de vencimiento por defecto (ej. 7 días después)
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 7)
    form.value.fechaVencimiento = futureDate.toISOString().split('T')[0]
    
    fetchLotes()
    actualizarBarcodePreview()
    
    nextTick(() => {
      if (pesoInputRef.value && pesoInputRef.value.$el) {
        const input = pesoInputRef.value.$el.querySelector('input')
        if (input) input.focus()
      }
    })
  }
}

const calcularTotal = () => {
  const p = Number(form.value.peso || 0)
  const u = Number(form.value.precioPorUnidad || 0)
  form.value.precioTotal = Number((p * u).toFixed(2))
}

const volverAInventario = () => {
  router.push('/inventario')
}

// Modal Lotes
const abrirNuevoLote = () => {
  loteModal.value.form = {
    codigo_lote: '',
    codigo_caja: '',
    peso_recibido: null
  }
  autoGenerarLote()
  loteModal.value.visible = true
}

const autoGenerarLote = () => {
  const now = new Date()
  const yyyymmdd = now.toISOString().split('T')[0].replace(/-/g, '')
  const random = Math.floor(100 + Math.random() * 900) // 3 digitos
  loteModal.value.form.codigo_lote = `LOTE-${yyyymmdd}-${random}`
}

const guardarLote = async () => {
  const f = loteModal.value.form
  if (!f.codigo_lote || f.peso_recibido <= 0) {
    showWarning('El código de lote y el peso recibido son requeridos.')
    return
  }

  try {
    loteModal.value.saving = true
    const created = await crearLote({
      codigo_lote: f.codigo_lote,
      codigo_caja: f.codigo_caja,
      producto_id: selectedProduct.value.id,
      peso_recibido: f.peso_recibido
    })
    showSuccess(`Lote ${created.codigo_lote} registrado correctamente.`)
    loteModal.value.visible = false
    await fetchLotes()
    // Seleccionar el lote creado
    selectedLote.value = lotes.value.find(l => l.id === created.id) || selectedLote.value
  } catch (err) {
    handleError(err, 'Error al registrar lote')
  } finally {
    loteModal.value.saving = false
  }
}

// Guardado del paquete
const confirmarGuardarSinGranel = async () => {
  const printAfterSave = confirmSinGranelModal.value.printAfterSave
  confirmSinGranelModal.value.visible = false
  confirmSinGranelModal.value.confirmed = true
  await guardarPaquete(printAfterSave)
}

const guardarPaquete = async (printAfterSave = false) => {
  if (!isValidForm.value || saving.value) return

  if (!form.value.descontarGranel && !confirmSinGranelModal.value.confirmed) {
    confirmSinGranelModal.value = {
      visible: true,
      printAfterSave,
      confirmed: false
    }
    return
  }

  try {
    saving.value = true
    const customBarcode = form.value.codigoBarras?.trim() || null
    const result = await crearPaquete({
      productoId: selectedProduct.value.id,
      loteId: selectedLote.value?.id || null,
      peso: form.value.peso,
      precioPorUnidad: form.value.precioPorUnidad,
      fechaEmpaque: new Date().toISOString(),
      fechaVencimiento: form.value.fechaVencimiento ? new Date(form.value.fechaVencimiento).toISOString() : null,
      descontarGranel: form.value.descontarGranel,
      codigoBarras: customBarcode
    })

    lastCreatedPaquete.value = result
    showSuccess(`Paquete ${result.sub_codigo} registrado exitosamente (${result.codigo_barras}).`)

    if (printAfterSave) {
      await nextTick()
      await imprimirEtiquetaLayout(result)
    }

    // Actualizar datos de pantalla y caché de inventario
    await Promise.all([
      fetchAllProducts(),
      queryClient.invalidateQueries({ queryKey: ['productos'] }),
      queryClient.invalidateQueries({ queryKey: ['paquetes'] }),
      queryClient.invalidateQueries({ queryKey: ['inventario-resumen'] })
    ])
    form.value.peso = null
    form.value.precioTotal = 0
    form.value.codigoBarras = ''
    actualizarBarcodePreview()

  } catch (err) {
    if (err.message && err.message.includes('INSUFFICIENT_BULK_STOCK')) {
      showWarning('Stock a granel insuficiente para el peso solicitado.')
    } else {
      handleError(err, 'Error al crear paquete')
    }
  } finally {
    saving.value = false
    confirmSinGranelModal.value.confirmed = false
  }
}

const imprimirEtiquetaLayout = async (paquete) => {
  const code = paquete?.codigo_barras || paquete?.sub_codigo
  if (!code) return
  await printProductLabel({
    producto: selectedProduct.value,
    presetId: selectedPreset.value,
    widthMm: activeDims.value.widthMm,
    heightMm: activeDims.value.heightMm,
    copies: copies.value,
    barcodeOnly: true,
    customCode: code
  })
}

const reimprimirUltimoCodigo = async () => {
  if (!lastCreatedPaquete.value) return
  try {
    await imprimirEtiquetaLayout(lastCreatedPaquete.value)
  } catch (err) {
    handleError(err, 'No se pudo imprimir el código de barras')
  }
}

// Dibujar código de barras en previsualización con proporción real de la etiqueta
const actualizarBarcodePreview = () => {
  nextTick(async () => {
    try {
      if (!barcodeSvgRef.value) return
      const { default: JsBarcode } = await loadWithChunkRetry(() => import('jsbarcode'))
      renderBarcodeIntoSvg(JsBarcode, barcodeSvgRef.value, previewBarcodeCode.value, labelLayout.value)
    } catch (e) {
      // Ignorar errores iniciales
    }
  })
}

// Watchers
watch([selectedPreset, customWidth, customHeight], () => {
  localStorage.setItem('gl_label_preset', selectedPreset.value)
  localStorage.setItem('gl_label_w', String(customWidth.value || 40))
  localStorage.setItem('gl_label_h', String(customHeight.value || 25))
  actualizarBarcodePreview()
})

watch([selectedProduct, selectedLote, () => form.value.codigoBarras, () => lastCreatedPaquete.value?.codigo_barras], () => {
  actualizarBarcodePreview()
})

onMounted(() => {
  if (!companyStore.isCarniceria) {
    router.replace('/inventario')
    return
  }
  fetchAllProducts()
  actualizarBarcodePreview()
})
</script>
