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
                <label for="codigo_qr" class="text-[14px] font-bold text-[#14153A] flex items-center gap-1.5">
                  <QrCode class="w-4 h-4 text-[#23235B]" aria-hidden="true" />
                  Código QR del paquete
                </label>
                <span class="text-[12px] text-[#54587A]">Opcional</span>
              </div>
              <input
                id="codigo_qr"
                type="text"
                v-model="form.codigoQr"
                placeholder="Escanear o dejar vacío para autogenerar"
                class="h-[48px] px-3.5 rounded-[16px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                @input="actualizarQrPreview"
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

      <!-- Columna derecha: Previsualización de etiqueta y acciones -->
      <aside class="lg:col-span-4 flex flex-col gap-5">
        <section class="bg-white border border-[#E1E4F0] rounded-[28px] p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2 pb-3 border-b border-[#EAECF5]">
            <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A]">Etiqueta térmica</h2>
            <span class="px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">
              56 × 38 mm
            </span>
          </div>

          <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col items-center gap-3">
            <div
              id="etiqueta-empaquetado"
              class="bg-white p-2.5 border border-[#E1E4F0] rounded-[14px] w-[224px] h-[152px] flex flex-col justify-center items-center text-center tracking-tight gap-1"
            >
              <div class="w-full">
                <p class="text-[7.5px] font-extrabold text-[#23235B] uppercase border-b border-[#E1E4F0] pb-0.5 mb-1 w-full truncate mt-0">
                  CARNICERÍA MARÍA FÉLIX
                </p>
                <h3 class="font-extrabold text-[13px] text-[#14153A] uppercase tracking-wide leading-tight truncate max-w-full m-0 mb-0.5">
                  {{ selectedProduct ? selectedProduct.nombre : 'PRODUCTO' }}
                </h3>
                <div class="text-[22px] font-extrabold text-[#14153A] font-mono leading-none my-0.5">
                  {{ form.peso ? form.peso.toFixed(2) : '0.00' }} {{ selectedProduct ? selectedProduct.unidad_medida : 'LB' }}
                </div>
                <div class="text-[13px] font-extrabold text-[#23235B] leading-none">
                  TOTAL: C${{ form.precioTotal ? form.precioTotal.toFixed(2) : '0.00' }}
                </div>
              </div>

              <div class="w-full flex flex-col items-center bg-[#F3F5FA] p-1 rounded border border-[#EAECF5] mt-1">
                <svg id="barcode-canvas-empaque" class="max-w-full h-8"></svg>
              </div>
            </div>

            <div
              v-if="qrPreviewUrl"
              class="w-full bg-white border border-[#E1E4F0] rounded-[14px] px-3 py-2 flex items-center gap-3"
            >
              <img :src="qrPreviewUrl" alt="Vista previa QR" class="w-11 h-11 object-contain shrink-0" />
              <div class="min-w-0 flex flex-col">
                <span class="text-[11px] font-bold text-[#54587A]">Código QR asociado</span>
                <span class="text-[12px] font-mono font-bold text-[#14153A] truncate">{{ effectiveQrText }}</span>
              </div>
            </div>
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
import { getLotesByProducto, crearLote, crearPaquete, updatePaqueteCodigo } from '../services/paquetes'
import { showSuccess, showWarning, handleError } from '../utils/errorHandler'
import { loadWithChunkRetry } from '../utils/chunkReload'
import QueryBanner from '../components/common/QueryBanner.vue'

import Select from 'primevue/select'
import InputNumber from 'primevue/inputnumber'
import Dialog from 'primevue/dialog'
import {
  ArrowLeft,
  ChevronRight,
  Package,
  Tag,
  QrCode,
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
const qrPreviewUrl = ref('')

const form = ref({
  peso: null,
  precioPorUnidad: 0,
  precioTotal: 0,
  fechaVencimiento: '',
  descontarGranel: true,
  codigoQr: ''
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

const effectiveQrText = computed(() => {
  if (form.value.codigoQr && form.value.codigoQr.trim()) {
    return form.value.codigoQr.trim()
  }
  if (selectedProduct.value) {
    return `PAQ-${selectedProduct.value.codigo || '000'}-${(form.value.peso || 0).toFixed(2)}`
  }
  return 'PAQUETE-DEMO'
})

const actualizarQrPreview = async () => {
  try {
    const text = effectiveQrText.value
    if (text) {
      const { default: QRCode } = await loadWithChunkRetry(() => import('qrcode'))
      qrPreviewUrl.value = await QRCode.toDataURL(text, { width: 120, margin: 1 })
    } else {
      qrPreviewUrl.value = ''
    }
  } catch (e) {
    qrPreviewUrl.value = ''
  }
}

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
    form.value.codigoQr = ''
    
    // Asignar fecha de vencimiento por defecto (ej. 7 días después)
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 7)
    form.value.fechaVencimiento = futureDate.toISOString().split('T')[0]
    
    fetchLotes()
    actualizarQrPreview()
    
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
    const result = await crearPaquete({
      productoId: selectedProduct.value.id,
      loteId: selectedLote.value?.id || null,
      peso: form.value.peso,
      precioPorUnidad: form.value.precioPorUnidad,
      fechaEmpaque: new Date().toISOString(),
      fechaVencimiento: form.value.fechaVencimiento ? new Date(form.value.fechaVencimiento).toISOString() : null,
      descontarGranel: form.value.descontarGranel
    })

    const customQr = form.value.codigoQr?.trim()
    if (customQr) {
      result.codigo_qr = customQr
      const updated = await updatePaqueteCodigo(result.id, customQr)
      if (updated) {
        result.codigo_barras = updated.codigo_barras
      }
    } else {
      result.codigo_qr = result.codigo_barras || result.sub_codigo
    }

    showSuccess(`Paquete ${result.sub_codigo} registrado exitosamente.`)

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
    form.value.codigoQr = ''
    actualizarQrPreview()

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
  const printWindow = window.open('', '_blank')
  const qrContent = paquete.codigo_qr || paquete.codigo_barras || paquete.sub_codigo
  let qrDataUrl = ''
  try {
    const { default: QRCode } = await loadWithChunkRetry(() => import('qrcode'))
    qrDataUrl = await QRCode.toDataURL(qrContent, { width: 140, margin: 1 })
  } catch (e) {
    console.error('Error generando QR para impresion:', e)
  }

  const html = `
    <html>
      <head>
        <title>Etiqueta Paquete ${paquete.sub_codigo}</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"><\/script>
        <style>
          @page {
            size: 56.0mm 38.0mm;
            margin: 0;
          }
          * {
            -webkit-font-smoothing: none;
            -moz-osx-font-smoothing: grayscale;
            box-sizing: border-box;
          }
          body {
            margin: 0;
            padding: 0;
            background: #fff;
            color: #000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            image-rendering: pixelated;
            image-rendering: crisp-edges;
          }
          .label-container {
            width: 56.0mm;
            height: 38.0mm;
            box-sizing: border-box;
            padding: 1.2mm 2mm;
            text-align: center;
            font-family: Arial, Helvetica, sans-serif;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            gap: 1mm;
          }
          .business-name {
            font-size: 7.5px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: normal;
            white-space: nowrap;
            border-bottom: 1px solid #000;
            padding-bottom: 1px;
            margin-bottom: 1px;
            width: 100%;
          }
          .title {
            font-size: 13px;
            font-weight: 900;
            margin: 1px 0 2px 0;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            width: 100%;
            color: #000;
            line-height: 1.1;
          }
          .peso {
            font-size: 23px;
            font-weight: 900;
            margin: 1px 0 0 0;
            font-family: Arial, Helvetica, sans-serif;
            color: #000;
            line-height: 1;
          }
          .precio {
            font-size: 14px;
            font-weight: 900;
            margin: 1px 0 0 0;
            color: #000;
          }
          .barcode-wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            overflow: hidden;
          }
          .barcode-svg {
            height: 24px;
            max-width: 95%;
          }
        </style>
      </head>
      <body>
        <div class="label-container">
          <div style="width:100%">
            <div class="business-name">CARNICERÍA MARÍA FÉLIX</div>
            <h2 class="title">${selectedProduct.value.nombre}</h2>
            <div class="peso">${Number(paquete.peso).toFixed(2)} ${selectedProduct.value.unidad_medida || 'lbs'}</div>
            <div class="precio">TOTAL: C$${Number(paquete.precio_total).toFixed(2)}</div>
          </div>
          <div class="barcode-wrapper">
            <svg id="barcode-svg"></svg>
          </div>
        </div>
        <script>
          window.onload = function() {
            JsBarcode("#barcode-svg", "${paquete.codigo_barras}", {
              format: "CODE128",
              lineColor: "#000",
              width: 1.3,
              height: 22,
              displayValue: true,
              fontSize: 8.5,
              fontOptions: "bold",
              font: "Arial",
              margin: 0
            });
            setTimeout(function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }, 300);
          }
        <\/script>
      </body>
    </html>
  `
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}

// Helpers
const formatFechaString = (fecha) => {
  if (!fecha) return ''
  return new Date(fecha).toLocaleDateString('es-NI')
}

// Dibujar código de barras ficticio en previsualización
const actualizarBarcodePreview = () => {
  nextTick(async () => {
    try {
      const { default: JsBarcode } = await loadWithChunkRetry(() => import('jsbarcode'))
      JsBarcode("#barcode-canvas-empaque", "200000000000", {
        format: "CODE128",
        lineColor: "#000",
        width: 1.5,
        height: 35,
        displayValue: true
      })
    } catch (e) {
      // Ignorar errores iniciales
    }
  })
}

// Watchers
watch([selectedProduct, selectedLote, () => form.value.peso], () => {
  actualizarBarcodePreview()
  actualizarQrPreview()
})

onMounted(() => {
  if (!companyStore.isCarniceria) {
    router.replace('/inventario')
    return
  }
  fetchAllProducts()
  actualizarBarcodePreview()
  actualizarQrPreview()
})
</script>
