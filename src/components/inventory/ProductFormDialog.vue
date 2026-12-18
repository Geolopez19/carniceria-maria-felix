<template>
  <Dialog 
    v-model:visible="visible" 
    :showHeader="false"
    modal 
    class="w-full max-w-[94vw] md:max-w-3xl gl-dialog gl-dialog-flush"
  >
    <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums">
      <!-- Encabezado GL -->
      <div class="shrink-0 px-5 py-3.5 border-b border-[#EAECF5] flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
            <Package class="w-5 h-5" />
          </div>
          <div class="flex flex-col min-w-0">
            <h2 class="m-0 text-[18px] font-extrabold tracking-[-0.02em] text-[#14153A] truncate">
              {{ mode === 'crear' ? 'Agregar producto' : 'Editar producto' }}
            </h2>
            <span class="text-[12px] text-[#54587A] truncate">
              {{ companyStore.isMotoTech ? 'Catálogo de cascos y accesorios' : 'Catálogo de cortes, carnes y empaques' }}
            </span>
          </div>
        </div>
        <button
          type="button"
          @click="visible = false"
          aria-label="Cerrar"
          class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Cuerpo (único contenedor desplazable cuando el viewport es pequeño) -->
      <div class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3.5">
        <!-- Nombre + Código de barras / SKU + QR -->
        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div class="md:col-span-6 flex flex-col gap-1.5">
            <label for="nombre" class="text-[13px] font-bold text-[#14153A]">
              Nombre del producto
            </label>
            <input
              id="nombre"
              v-model="form.nombre"
              type="text"
              @blur="runDuplicateCheck"
              :placeholder="companyStore.isMotoTech ? 'Ej. Casco Integral LS2 Storm FF800' : 'Ej. Lomo de Cerdo, Carne Molida...'"
              class="h-[46px] px-3.5 rounded-[14px] border bg-white text-[14px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
              :class="duplicateMatch?.matchType === 'nombre' ? 'border-[#8A4B00] bg-[#FFF1E0]/30' : 'border-[#E1E4F0]'"
            />
          </div>

          <div class="md:col-span-6 flex items-end gap-2.5">
            <div class="flex-1 min-w-0 flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="codigo" class="text-[13px] font-bold text-[#14153A] flex items-center gap-1.5 truncate">
                  <QrCode class="w-3.5 h-3.5 text-[#23235B] shrink-0" />
                  <span>Código / SKU</span>
                </label>
                <button
                  type="button"
                  @click="generateBarcode"
                  class="px-2.5 py-0.5 rounded-full bg-white border border-[#E1E4F0] text-[#23235B] text-[11px] font-bold hover:bg-[#E8EAF8] transition-colors cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <RefreshCw class="w-3 h-3" />
                  Generar
                </button>
              </div>
              <input
                id="codigo"
                v-model="form.codigo"
                type="text"
                placeholder="Escanear o ingresar..."
                class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] w-full"
              />
            </div>

            <div v-if="qrDataUrl" class="flex items-center justify-center p-1 bg-white rounded-[12px] border border-[#E1E4F0] shrink-0 h-[46px] w-[46px]" title="Vista previa QR">
              <img :src="qrDataUrl" alt="Código QR" class="w-9 h-9 object-contain" />
            </div>
          </div>
        </div>

        <!-- Alerta de posible producto duplicado -->
        <div
          v-if="duplicateMatch"
          role="alert"
          class="bg-[#FFF1E0] border border-[#F2CFA0] text-[#8A4B00] rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div class="flex flex-col gap-0.5 min-w-0 text-[12.5px]">
              <span class="font-extrabold">
                Posible duplicado por {{ duplicateMatch.fieldLabel.toLowerCase() }}
              </span>
              <span class="font-medium">
                Ya existe <strong>{{ duplicateMatch.product.nombre }}</strong>
                <template v-if="duplicateMatch.product.codigo"> · Código {{ duplicateMatch.product.codigo }}</template>
                · Stock actual: {{ duplicateMatch.product.stock ?? 0 }} {{ duplicateMatch.product.unidad_medida || (companyStore.isMotoTech ? 'und' : 'lbs') }}
              </span>
            </div>
          </div>
          <button
            v-if="mode === 'crear' && context !== 'inventory'"
            type="button"
            @click="useExistingProduct"
            class="h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white text-[12px] font-bold cursor-pointer hover:opacity-90 transition-opacity shrink-0"
          >
            Usar producto existente
          </button>
        </div>

        <!-- Especificaciones MotoTech -->
        <div v-if="companyStore.isMotoTech" class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#F3F5FA] p-3 rounded-[18px] border border-[#E1E4F0]">
          <div class="flex flex-col gap-1">
            <label for="marca" class="text-[12px] font-bold text-[#54587A]">Marca</label>
            <input id="marca" v-model="form.marca" type="text" placeholder="LS2, Shaft..." class="h-[42px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
          </div>
          <div class="flex flex-col gap-1">
            <label for="modelo" class="text-[12px] font-bold text-[#54587A]">Modelo</label>
            <input id="modelo" v-model="form.modelo" type="text" placeholder="Rookie, Storm..." class="h-[42px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
          </div>
          <div class="flex flex-col gap-1">
            <label for="talla" class="text-[12px] font-bold text-[#54587A]">Talla</label>
            <Select 
              id="talla" 
              v-model="form.talla" 
              :options="['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Universal', 'N/A']" 
              editable 
              placeholder="Talla" 
              class="w-full gl-select-sm"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="color" class="text-[12px] font-bold text-[#54587A]">Color</label>
            <input id="color" v-model="form.color" type="text" placeholder="Negro Mate" class="h-[42px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
          </div>
        </div>

        <!-- Categoría, Tipo de venta y Unidad -->
        <div class="flex flex-col gap-2">
          <div v-if="categoriesList.length > 0" class="flex flex-wrap items-center gap-1.5">
            <span class="text-[12px] font-bold text-[#54587A] mr-1">Rápidas:</span>
            <button
              v-for="cat in categoriesList.slice(0, 8)"
              :key="cat"
              type="button"
              @click="form.categoria = cat"
              class="h-[34px] px-3.5 rounded-full border text-[12px] font-bold cursor-pointer transition-colors"
              :class="form.categoria === cat ? 'bg-[#23235B] border-[#23235B] text-white' : 'bg-white border-[#E1E4F0] text-[#43476B] hover:bg-[#F3F5FA]'"
            >
              {{ cat }}
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="flex flex-col gap-1.5">
              <label for="categoria" class="text-[13px] font-bold text-[#14153A]">Categoría</label>
              <Select 
                id="categoria" 
                v-model="form.categoria" 
                :options="categoriesList" 
                editable 
                :placeholder="companyStore.isMotoTech ? 'Ej. Cascos, Guantes...' : 'Ej. Res, Cerdo...'" 
                class="w-full gl-select"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="tipo_venta" class="text-[13px] font-bold text-[#14153A]">Tipo de venta</label>
              <Select 
                id="tipo_venta" 
                v-model="form.tipo_venta" 
                :options="tipoVentaOptions" 
                optionLabel="label" 
                optionValue="value" 
                placeholder="Seleccionar tipo" 
                class="w-full gl-select"
                @update:modelValue="onTipoVentaChange"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="unidad_medida" class="text-[13px] font-bold text-[#14153A]">Unidad de medida</label>
              <Select 
                id="unidad_medida" 
                v-model="form.unidad_medida" 
                :options="unidadOptionsList" 
                optionLabel="label" 
                optionValue="value" 
                placeholder="Seleccionar unidad" 
                class="w-full gl-select"
              />
            </div>
          </div>
        </div>

        <!-- Bloque Precios + Stock + Margen -->
        <div class="bg-[#F3F5FA] border border-[#E1E4F0] rounded-[18px] p-3.5 flex flex-col gap-3">
          <div
            class="grid gap-3 items-end"
            :class="isServicio || (!companyStore.isMotoTech && mode === 'editar') ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'"
          >
            <div class="flex flex-col gap-1">
              <label for="costo" class="text-[12.5px] font-bold text-[#14153A]">Costo</label>
              <InputNumber 
                id="costo" 
                v-model="form.costo" 
                mode="currency" 
                currency="NIO" 
                locale="es-NI" 
                :minFractionDigits="2" 
                :maxFractionDigits="2" 
                placeholder="C$ 0.00"
                fluid 
              />
            </div>
            <div class="flex flex-col gap-1">
              <label for="precio" class="text-[12.5px] font-bold text-[#14153A]">
                {{ isServicio ? 'Precio base (opcional / editable al vender)' : (companyStore.isMotoTech ? 'Precio venta' : `Precio / ${getUnidadLabel(form.unidad_medida)}`) }}
              </label>
              <InputNumber 
                id="precio" 
                v-model="form.precio" 
                mode="currency" 
                currency="NIO" 
                locale="es-NI" 
                :min="0"
                :minFractionDigits="2" 
                :maxFractionDigits="2" 
                placeholder="C$ 0.00"
                fluid 
              />
            </div>

            <!-- Existencia inline cuando es un solo campo -->
            <div v-if="companyStore.isMotoTech && !isServicio" class="flex flex-col gap-1">
              <label for="stock" class="text-[12.5px] font-bold text-[#14153A]">Stock ({{ form.unidad_medida || 'und' }})</label>
              <InputNumber id="stock" v-model="form.stock" :min="mode === 'crear' ? 0 : undefined" :minFractionDigits="0" :maxFractionDigits="stockMaxFractionDigits" placeholder="0" fluid />
            </div>
            <div v-else-if="!companyStore.isMotoTech && mode !== 'editar' && !isServicio" class="flex flex-col gap-1">
              <label for="stock" class="text-[12.5px] font-bold text-[#14153A]">Stock inicial ({{ form.unidad_medida || 'lbs' }})</label>
              <InputNumber id="stock" v-model="form.stock" :min="0" :minFractionDigits="0" :maxFractionDigits="stockMaxFractionDigits" placeholder="0.00" fluid />
            </div>

            <div
              class="h-[46px] px-3.5 rounded-[14px] flex items-center justify-between gap-2"
              :class="marginPillClass"
            >
              <span class="text-[12.5px] font-bold">Margen</span>
              <span class="text-[15px] font-extrabold">{{ marginLabel }}</span>
            </div>
          </div>

          <div
            v-if="isServicio"
            role="status"
            class="bg-[#E8EAF8] border border-[#C9CCEB] text-[#23235B] rounded-[12px] px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] font-semibold"
          >
            <Info class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Este tipo de producto no controla stock y permite cambiar el precio libremente en cada venta o cotización.</span>
          </div>
          <p v-else-if="mode === 'crear' && context === 'purchase'" class="m-0 text-[12px] font-semibold text-[#23235B] bg-[#E8EAF8] px-3 py-2 rounded-[12px]">
            Puedes crearlo con stock en 0 (y precio pendiente si aún no lo defines): la cantidad comprada se sumará al completar la compra.
          </p>
          <p v-else-if="mode === 'crear' && context === 'sale'" class="m-0 text-[12px] font-semibold text-[#54587A]">
            Si lo dejas en stock 0 y lo vendes ahora, quedará en negativo temporalmente hasta que registres la compra.
          </p>

          <!-- Stock dual para Carnicería en modo edición -->
          <div v-if="!companyStore.isMotoTech && mode === 'editar' && !isServicio" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="flex flex-col gap-1">
              <label for="stock_granel" class="text-[12.5px] font-bold text-[#14153A]">Stock a granel ({{ form.unidad_medida || 'lbs' }})</label>
              <InputNumber id="stock_granel" v-model="form.stock_granel" :minFractionDigits="0" :maxFractionDigits="stockMaxFractionDigits" placeholder="0.00" fluid />
            </div>
            <div class="flex flex-col gap-1">
              <label for="stock_empacado" class="text-[12.5px] font-bold text-[#54587A]">Stock empacado ({{ form.unidad_medida || 'lbs' }})</label>
              <InputNumber id="stock_empacado" v-model="form.stock_empacado" disabled placeholder="0.00" fluid />
            </div>
          </div>
        </div>

        <!-- Sincronización de paquetes en Carnicería -->
        <label
          v-if="!companyStore.isMotoTech && mode === 'editar' && form.tipo_venta === 'PAQUETE' && (initialData.precio !== form.precio)" 
          for="sync_paquetes"
          class="flex items-center gap-3 bg-[#E8EAF8] p-3 rounded-[14px] border border-[#C9CCEB] cursor-pointer"
        >
          <input 
            id="sync_paquetes" 
            type="checkbox" 
            v-model="syncPackagesPrice" 
            class="w-4 h-4 accent-[#23235B] rounded cursor-pointer shrink-0"
          />
          <span class="text-[12.5px] text-[#23235B] font-semibold">
            Actualizar automáticamente el precio de todos los <strong>paquetes disponibles</strong> con este nuevo precio unitario
          </span>
        </label>

        <!-- Descripción + Vista previa en la misma fila en desktop -->
        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
          <div class="md:col-span-7 flex flex-col gap-1">
            <label for="descripcion" class="text-[13px] font-bold text-[#14153A]">Descripción u observaciones</label>
            <textarea
              id="descripcion"
              v-model="form.descripcion"
              rows="2"
              placeholder="Detalles sobre presentación, corte o notas internas..."
              class="p-3 rounded-[14px] border border-[#E1E4F0] bg-white text-[13.5px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] resize-none flex-1"
            ></textarea>
          </div>

          <div class="md:col-span-5 flex flex-col gap-1">
            <span class="text-[13px] font-bold text-[#54587A]">Vista previa</span>
            <div class="border border-[#EAECF5] rounded-[16px] p-3 flex items-center gap-3 bg-[#F3F5FA]/60 flex-1">
              <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
                <Package class="w-5 h-5" />
              </div>
              <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                <span class="text-[14px] font-extrabold text-[#14153A] truncate">{{ form.nombre || 'Nombre del producto' }}</span>
                <div class="flex items-center justify-between gap-2 text-[12px]">
                  <span class="text-[#54587A] truncate">
                    {{ form.categoria || 'Sin categoría' }} · {{ isServicio ? 'Servicio (sin stock)' : `${previewStock} ${form.unidad_medida || 'und'}` }}
                  </span>
                  <span class="font-extrabold text-[#14153A] shrink-0">C$ {{ Number(form.precio || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Pie del modal -->
      <div class="shrink-0 px-5 py-3 border-t border-[#EAECF5] flex flex-wrap items-center justify-end gap-2.5 bg-white">
        <button
          type="button"
          @click="visible = false"
          class="h-[44px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] hover:bg-[#F3F5FA] transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          @click="save"
          :disabled="loading"
          class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] hover:opacity-90 transition-opacity cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
        >
          <i v-if="loading" class="pi pi-spin pi-spinner text-sm"></i>
          <span>{{ mode === 'crear' ? 'Guardar producto' : 'Guardar cambios' }}</span>
        </button>
      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, watch, computed } from 'vue'
import { AlertTriangle, Info, Package, QrCode, RefreshCw, X } from 'lucide-vue-next'
import { addProducto, updateProducto, findDuplicateProducto, normalizeComparableText } from '../../services/productos'
import { actualizarPreciosPaquetesProducto } from '../../services/paquetes'
import { handleError, showSuccess } from '../../utils/errorHandler'
import { loadWithChunkRetry } from '../../utils/chunkReload'

import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import { useCompanyStore } from '../../stores/companyStore'

const companyStore = useCompanyStore()

const props = defineProps({
  mode: {
    type: String,
    default: 'crear', // 'crear' | 'editar'
  },
  context: {
    type: String,
    default: 'inventory', // 'inventory' | 'purchase' | 'sale'
  },
  initialData: {
    type: Object,
    default: () => ({}),
  },
  categories: {
    type: Array,
    default: () => [],
  }
})

const emit = defineEmits(['update:visible', 'saved'])

const visible = defineModel('visible')
const loading = ref(false)
const qrDataUrl = ref('')
const syncPackagesPrice = ref(true)
const duplicateMatch = ref(null)
let dupCheckTimer = null
let dupCheckSeq = 0

const tipoVentaOptions = computed(() => {
  if (companyStore.isMotoTech) {
    return [
      { label: 'Por Unidad', value: 'UNIDAD' },
      { label: 'Servicio / Envío (sin stock, precio variable)', value: 'SERVICIO' },
    ]
  }
  return [
    { label: 'Por Unidad', value: 'UNIDAD' },
    { label: 'Por Peso (Granel)', value: 'PESO' },
    { label: 'Por Paquete (Peso Variable)', value: 'PAQUETE' },
    { label: 'Servicio / Envío (sin stock, precio variable)', value: 'SERVICIO' },
  ]
})

const carniceriaUnidades = [
  { label: 'Libras (lbs)', value: 'lbs' },
  { label: 'Cajas (cajas)', value: 'cajas' },
  { label: 'Kilos (kg)', value: 'kg' },
  { label: 'Unidades (pzas)', value: 'unidades' },
  { label: 'Servicio (servicio)', value: 'servicio' },
]

const motoUnidades = [
  { label: 'Unidades (und)', value: 'und' },
  { label: 'Pares (par)', value: 'par' },
  { label: 'Kits / Juegos (kit)', value: 'kit' },
  { label: 'Servicio (servicio)', value: 'servicio' },
]

const unidadOptionsList = computed(() => {
  return companyStore.isMotoTech ? motoUnidades : carniceriaUnidades
})

const isServicio = computed(() => form.value.tipo_venta === 'SERVICIO')

function onTipoVentaChange(val) {
  if (val === 'SERVICIO') {
    form.value.unidad_medida = 'servicio'
    form.value.stock = 0
    form.value.stock_granel = 0
    form.value.stock_empacado = 0
  } else if (form.value.unidad_medida === 'servicio') {
    form.value.unidad_medida = companyStore.isMotoTech ? 'und' : 'lbs'
  }
}

const defaultMotoCategories = [
  'Cascos Integrales',
  'Cascos Abiertos',
  'Cascos Abatibles',
  'Guantes',
  'Chaquetas / Protectores',
  'Impermeables',
  'Accesorios & Intercoms',
  'Mantenimiento & Limpieza',
  'Repuestos'
]

const categoriesList = computed(() => {
  const base = companyStore.isMotoTech
    ? [...defaultMotoCategories, ...(props.categories || [])]
    : (props.categories.length > 0 ? props.categories : ['Res', 'Cerdo', 'Pollo', 'Embutidos', 'Mariscos', 'Otros'])
  const dedup = new Map()
  for (const cat of base) {
    const trimmed = String(cat || '').trim()
    if (!trimmed) continue
    const norm = normalizeComparableText(trimmed)
    if (!dedup.has(norm)) dedup.set(norm, trimmed)
  }
  return Array.from(dedup.values())
})

const getUnidadLabel = (val) => {
  const found = unidadOptionsList.value.find(u => u.value === val)
  return found ? found.label.split(' ')[0] : 'Unidad'
}

const previewStock = computed(() => {
  if (!companyStore.isMotoTech && props.mode === 'editar') {
    return Number(form.value.stock_granel || 0) + Number(form.value.stock_empacado || 0)
  }
  return Number(form.value.stock || 0)
})

const stockMaxFractionDigits = computed(() => {
  if (companyStore.isMotoTech) return 3
  if (form.value.tipo_venta === 'PESO' || form.value.tipo_venta === 'PAQUETE') return 3
  if (['lbs', 'kg'].includes(form.value.unidad_medida)) return 3
  return 2
})

const marginInfo = computed(() => {
  const p = Number(form.value.precio || 0)
  const c = Number(form.value.costo || 0)
  if (p <= 0) return { pct: null, tone: 'neutral' }
  const pct = ((p - c) / p) * 100
  if (pct < 0) return { pct, tone: 'danger' }
  if (pct < 15) return { pct, tone: 'warn' }
  return { pct, tone: 'ok' }
})

const marginLabel = computed(() => {
  if (marginInfo.value.pct === null) return '—'
  return `${marginInfo.value.pct.toFixed(1)}%`
})

const marginPillClass = computed(() => {
  const t = marginInfo.value.tone
  if (t === 'ok') return 'bg-[#E3F6EC] text-[#17714A]'
  if (t === 'warn') return 'bg-[#FFF1E0] text-[#8A4B00]'
  if (t === 'danger') return 'bg-[#FDE9E3] text-[#9B2C1F]'
  return 'bg-white border border-[#E1E4F0] text-[#54587A]'
})

const form = ref({
  codigo: '',
  codigo_barra: '',
  nombre: '',
  marca: '',
  modelo: '',
  talla: '',
  color: '',
  categoria: '',
  tipo_venta: 'UNIDAD',
  unidad_medida: 'lbs',
  stock: 0,
  stock_granel: 0,
  stock_empacado: 0,
  costo: 0,
  precio: 0,
  precio_taller: 0,
  descripcion: ''
})

watch(() => props.initialData, (val) => {
  syncPackagesPrice.value = true
  duplicateMatch.value = null
  if (val && props.mode === 'editar') {
    form.value = { 
      unidad_medida: companyStore.isMotoTech ? 'und' : 'lbs',
      tipo_venta: 'UNIDAD',
      stock_granel: 0,
      stock_empacado: 0,
      costo: 0,
      precio_taller: 0,
      codigo_barra: '',
      ...val 
    }
  } else {
    resetForm(val)
  }
}, { immediate: true })

watch(() => form.value.codigo, async (newCode) => {
  if (newCode && newCode.trim().length > 0) {
    try {
      const { default: QRCode } = await loadWithChunkRetry(() => import('qrcode'))
      qrDataUrl.value = await QRCode.toDataURL(newCode.trim(), { width: 120, margin: 1 })
    } catch (e) {
      qrDataUrl.value = ''
    }
  } else {
    qrDataUrl.value = ''
  }
}, { immediate: true })

async function runDuplicateCheck() {
  const seq = ++dupCheckSeq
  const hasName = form.value.nombre && form.value.nombre.trim().length >= 2
  const hasCode = form.value.codigo && form.value.codigo.trim().length >= 2
  const hasBarra = form.value.codigo_barra && form.value.codigo_barra.trim().length >= 2
  if (!visible.value || (!hasName && !hasCode && !hasBarra)) {
    duplicateMatch.value = null
    return null
  }
  try {
    const match = await findDuplicateProducto({
      nombre: form.value.nombre,
      codigo: form.value.codigo,
      codigo_barra: form.value.codigo_barra,
      marca: form.value.marca,
      modelo: form.value.modelo,
      talla: form.value.talla,
      color: form.value.color,
      excludeId: props.mode === 'editar' ? form.value.id : null
    })
    if (seq === dupCheckSeq) {
      duplicateMatch.value = match
    }
    return match
  } catch (err) {
    console.warn('Error verificando producto duplicado:', err)
    return null
  }
}

watch(
  () => [
    visible.value,
    form.value.nombre,
    form.value.codigo,
    form.value.codigo_barra,
    form.value.marca,
    form.value.modelo,
    form.value.talla,
    form.value.color
  ],
  ([isShown]) => {
    if (!isShown) {
      if (dupCheckTimer) clearTimeout(dupCheckTimer)
      duplicateMatch.value = null
      return
    }
    if (dupCheckTimer) clearTimeout(dupCheckTimer)
    dupCheckTimer = setTimeout(() => {
      runDuplicateCheck()
    }, 350)
  }
)

watch(visible, (isShown) => {
  if (isShown && props.mode === 'crear') {
    resetForm(props.initialData)
  }
})

function resetForm(overrides = {}) {
  const cleanOverrides = overrides && typeof overrides === 'object'
    ? Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined))
    : {}
  form.value = { 
    codigo: '',
    codigo_barra: '',
    nombre: '', 
    marca: '',
    modelo: '',
    talla: '',
    color: '',
    categoria: '', 
    tipo_venta: 'UNIDAD',
    unidad_medida: companyStore.isMotoTech ? 'und' : 'lbs',
    stock: 0, 
    stock_granel: 0,
    stock_empacado: 0,
    costo: 0,
    precio: 0,
    precio_taller: 0,
    descripcion: '',
    ...cleanOverrides
  }
  if (form.value.tipo_venta === 'SERVICIO' && !cleanOverrides.unidad_medida) {
    form.value.unidad_medida = 'servicio'
  }
  duplicateMatch.value = null
  qrDataUrl.value = ''
}

function generateBarcode() {
  const prefix = '7441'
  const random = Math.floor(10000000 + Math.random() * 90000000)
  form.value.codigo = `${prefix}${random}`
}

function useExistingProduct() {
  if (!duplicateMatch.value?.product) return
  emit('saved', duplicateMatch.value.product)
  visible.value = false
}

async function save() {
  if (!form.value.nombre || !form.value.nombre.trim()) {
    handleError(new Error('El nombre del producto es obligatorio'))
    return
  }

  const precioNum = Number(form.value.precio ?? 0)
  if (isServicio.value) {
    if (Number.isNaN(precioNum) || precioNum < 0) {
      handleError(new Error('El precio base no puede ser negativo'))
      return
    }
  } else if (props.context !== 'purchase' && (!form.value.precio || precioNum <= 0)) {
    handleError(new Error('El precio de venta del producto debe ser mayor a 0'))
    return
  }

  try {
    loading.value = true
    const dup = await findDuplicateProducto({
      nombre: form.value.nombre,
      codigo: form.value.codigo,
      codigo_barra: form.value.codigo_barra,
      marca: form.value.marca,
      modelo: form.value.modelo,
      talla: form.value.talla,
      color: form.value.color,
      excludeId: props.mode === 'editar' ? form.value.id : null
    })
    if (dup) {
      duplicateMatch.value = dup
      const unit = dup.product.unidad_medida || (companyStore.isMotoTech ? 'und' : 'lbs')
      const codeHint = dup.product.codigo ? ` (código ${dup.product.codigo})` : ''
      handleError(
        new Error(
          `Ya existe "${dup.product.nombre}"${codeHint} con stock de ${dup.product.stock ?? 0} ${unit}. Usa o edita el producto existente.`
        )
      )
      return
    }

    let result
    const payload = isServicio.value
      ? {
          ...form.value,
          precio: Number(form.value.precio ?? 0),
          stock: 0,
          stock_granel: 0,
          stock_empacado: 0
        }
      : { ...form.value }
    
    if (props.mode === 'crear') {
      result = await addProducto(payload)
      showSuccess('Producto creado correctamente')
    } else {
      const precioCambio = Number(props.initialData?.precio) !== Number(payload.precio)
      result = await updateProducto(payload.id, payload)

      if (props.initialData?.tipo_venta === 'PAQUETE' && precioCambio && syncPackagesPrice.value) {
        try {
          const syncRes = await actualizarPreciosPaquetesProducto(form.value.id, form.value.precio)
          if (syncRes.count > 0) {
            showSuccess(`Producto actualizado y se sincronizaron ${syncRes.count} paquetes disponibles`)
          } else {
            showSuccess('Producto actualizado correctamente')
          }
        } catch (syncErr) {
          console.error('Error sincronizando paquetes al guardar producto:', syncErr)
          showSuccess('Producto actualizado, pero ocurrió un problema al sincronizar los paquetes')
        }
      } else {
        showSuccess('Producto actualizado correctamente')
      }
    }
    
    emit('saved', result)
    visible.value = false
  } catch (err) {
    handleError(err)
  } finally {
    loading.value = false
  }
}
</script>
