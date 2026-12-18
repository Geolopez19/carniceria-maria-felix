<template>
  <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden tabular-nums">
    <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap justify-between items-center gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
          <Package class="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Productos en esta compra</h3>
          <p class="m-0 text-[12px] text-[#54587A]">{{ items.length }} {{ items.length === 1 ? 'línea registrada' : 'líneas registradas' }}</p>
        </div>
      </div>

      <button
        v-if="!readOnly"
        type="button"
        @click.prevent="showProductModal = true"
        class="h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
      >
        <Plus class="w-4 h-4" aria-hidden="true" />
        <span>Agregar producto</span>
      </button>
    </div>

    <div
      v-if="editingCosts"
      class="px-5 py-3 bg-[#E8EAF8] border-b border-[#D5D8F2] text-[#23235B] text-[12.5px] font-bold flex items-center gap-2"
    >
      <Pencil class="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>
        Ajustando precios de compra: solo se actualizarán los costos de los productos ingresados en esta orden, sin modificar stock ni paquetes.
      </span>
    </div>

    <div class="bg-white">
      <DataTable
        v-if="items.length > 0"
        :value="items"
        class="gl-table p-datatable-sm"
        stripedRows
        size="small"
        scrollable
      >
        <Column field="product_name" header="Producto" style="min-width: 190px">
          <template #body="{ data }">
            <div class="flex flex-col gap-1">
              <span class="font-extrabold text-[14px] text-[#14153A]">{{ data.product_name }}</span>
              <div v-if="!companyStore.isMotoTech && data.tipo_ingreso === 'paquete'" class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  v-if="!data.paquetes_list || data.paquetes_list.length === 0"
                  class="bg-[#FFF1E0] text-[#8A4B00] font-extrabold px-2.5 py-1 rounded-full inline-flex items-center gap-1"
                >
                  <AlertTriangle class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Falta definir paquetes</span>
                </span>
                <template v-else>
                  <span class="bg-[#E8EAF8] text-[#23235B] font-bold px-2.5 py-0.5 rounded-full font-mono">
                    Caja: {{ (data.peso_caja || 0).toFixed(2) }} lbs
                  </span>
                  <span class="bg-[#E3F6EC] text-[#17714A] font-bold px-2.5 py-0.5 rounded-full font-mono">
                    {{ data.paquetes_list.length }} paquetes
                  </span>
                  <span
                    v-if="data.paquetes_list.some(p => p.codigo_barras)"
                    class="bg-[#E8EAF8] text-[#23235B] font-bold px-2.5 py-0.5 rounded-full font-mono"
                  >
                    {{ data.paquetes_list.filter(p => p.codigo_barras).length }} con código
                  </span>
                </template>
                <button
                  type="button"
                  @click="abrirModalPaquetes(data)"
                  class="border-0 bg-transparent px-2 min-h-[44px] inline-flex items-center text-[12px] font-bold text-[#23235B] underline cursor-pointer"
                >
                  {{ readOnly ? 'Ver paquetes' : 'Configurar paquetes' }}
                </button>
              </div>
            </div>
          </template>
        </Column>

        <Column field="tipo_ingreso" header="Formato" style="width: 155px">
          <template #body="{ data }">
            <Select
              v-model="data.tipo_ingreso"
              :options="tipoIngresoOptions"
              optionLabel="label"
              optionValue="value"
              :disabled="readOnly"
              @change="onTipoIngresoChange(data)"
              size="small"
              class="w-full gl-select-sm text-xs"
            />
          </template>
        </Column>

        <Column field="qty" header="Cant. / Peso" style="min-width: 140px">
          <template #body="{ data }">
            <div class="flex items-center gap-1">
              <InputNumber
                v-model="data.qty"
                :disabled="readOnly || (!companyStore.isMotoTech && data.tipo_ingreso === 'paquete')"
                :min="0.001"
                :minFractionDigits="0"
                :maxFractionDigits="3"
                :step="!companyStore.isMotoTech && data.tipo_ingreso === 'granel' ? 0.5 : 1"
                @update:modelValue="updateItemTotal(data)"
                size="small"
                fluid
                class="w-full min-w-[95px]"
                inputClass="p-2 text-center w-full font-mono font-bold"
              />
              <button
                v-if="!companyStore.isMotoTech && data.tipo_ingreso === 'paquete' && !readOnly"
                type="button"
                @click="abrirModalPaquetes(data)"
                title="Configurar paquetes por caja"
                aria-label="Configurar paquetes por caja"
                class="w-11 h-11 rounded-full border-0 bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Settings class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </template>
        </Column>

        <Column field="unit_cost" header="Costo unit." style="min-width: 165px">
          <template #body="{ data }">
            <div class="flex flex-col gap-1">
              <InputNumber
                v-model="data.unit_cost"
                :disabled="!canEditCosts"
                mode="currency"
                currency="NIO"
                locale="es-NI"
                :min="0"
                :minFractionDigits="2"
                :maxFractionDigits="4"
                @update:modelValue="updateItemTotal(data)"
                size="small"
                fluid
                class="w-full min-w-[145px]"
                inputClass="p-2 w-full font-mono"
              />
              <div v-if="data.catalog_cost > 0 && Number(data.unit_cost) !== Number(data.catalog_cost)" class="flex flex-wrap gap-1 text-[10.5px] font-bold">
                <span
                  class="px-2 py-0.5 rounded-full"
                  :class="Number(data.unit_cost) > Number(data.catalog_cost) ? 'bg-[#FFF1E0] text-[#8A4B00]' : 'bg-[#E3F6EC] text-[#17714A]'"
                >
                  {{ Number(data.unit_cost) > Number(data.catalog_cost) ? 'Subió' : 'Bajó' }} · Antes {{ formatCurrency(data.catalog_cost) }}
                </span>
              </div>
              <span
                v-if="data.sale_price > 0 && Number(data.unit_cost) >= Number(data.sale_price)"
                class="px-2 py-0.5 rounded-full bg-[#FDE9E3] text-[#9B2C1F] text-[10.5px] font-bold self-start"
              >
                ≥ Venta ({{ formatCurrency(data.sale_price) }})
              </span>
            </div>
          </template>
        </Column>

        <Column field="tax_rate" header="Impuesto" style="width: 130px" headerClass="text-center">
          <template #body="{ data }">
            <Select
              v-model="data.tax_rate"
              :options="taxOptions"
              optionLabel="label"
              optionValue="value"
              :disabled="readOnly"
              @change="updateItemTotal(data)"
              class="w-full gl-select-sm"
              size="small"
            />
          </template>
        </Column>

        <Column field="line_total" header="Subtotal" headerClass="text-right" bodyClass="text-right" style="min-width: 145px">
          <template #body="{ data }">
            <span v-if="!canEditCosts" class="font-extrabold text-[#14153A] font-mono">{{ formatCurrency(data.line_total) }}</span>
            <InputNumber
              v-else
              v-model="data.line_total"
              mode="currency"
              currency="NIO"
              locale="es-NI"
              :min="0"
              :minFractionDigits="2"
              :maxFractionDigits="2"
              @update:modelValue="updateFromLineTotal(data)"
              size="small"
              class="w-full max-w-[140px] ml-auto"
              inputClass="p-2 w-full text-right font-mono font-extrabold text-[#14153A]"
            />
          </template>
        </Column>

        <Column v-if="canEditCosts" header="" :style="readOnly ? 'width: 58px' : 'width: 104px'">
          <template #body="{ data, index }">
            <div class="flex items-center justify-end gap-1">
              <button
                type="button"
                @click.prevent="abrirCalculadoraLinea(data)"
                aria-label="Calcular por cajas o monto"
                title="Calcular por cajas / monto"
                class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Calculator class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                v-if="!readOnly"
                type="button"
                @click.prevent="removeItem(index)"
                aria-label="Quitar producto"
                title="Quitar producto"
                class="w-11 h-11 rounded-full border-0 bg-transparent hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Trash2 class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </template>
        </Column>
      </DataTable>

      <div v-else class="flex flex-col items-center justify-center py-12 px-4 text-center gap-2">
        <div class="w-12 h-12 rounded-[16px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center mb-1">
          <ShoppingCart class="w-6 h-6" aria-hidden="true" />
        </div>
        <p class="m-0 text-[16px] font-extrabold text-[#14153A]">Aún no agregas productos</p>
        <p class="m-0 text-[13px] text-[#54587A]">Presiona «Agregar producto» para armar esta compra.</p>
      </div>
    </div>

    <!-- Modal de búsqueda de productos -->
    <ProductSearchModal
      v-model:visible="showProductModal"
      theme="indigo"
      context="purchase"
      @select="addProduct"
    />

    <!-- Modal de configuración de paquetes (solo Carnicería) -->
    <PurchasePackageModal
      v-if="!companyStore.isMotoTech"
      v-model:visible="showPackageModal"
      :item="selectedPackageItem"
      :readOnly="readOnly"
      @save="onPackageSave"
    />

    <!-- Calculadora rápida de línea (cajas / monto total) -->
    <Dialog
      v-model:visible="showCalcDialog"
      header="Calcular por cajas / monto"
      modal
      class="w-full max-w-[95vw] sm:max-w-lg gl-dialog"
      :blockScroll="true"
    >
      <div v-if="calcItem" class="flex flex-col gap-4 tabular-nums">
        <div class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0] flex flex-wrap justify-between items-center gap-2">
          <div class="min-w-0">
            <span class="text-[12px] font-bold text-[#54587A] block">Producto</span>
            <h4 class="m-0 text-[15px] font-extrabold text-[#14153A] truncate">{{ calcItem.product_name }}</h4>
          </div>
          <div class="text-right shrink-0">
            <span class="text-[12px] text-[#54587A] block">Actual</span>
            <span class="text-[13px] font-bold text-[#23235B] font-mono">
              {{ calcItem.qty || 0 }} × {{ formatCurrency(calcItem.unit_cost) }}
            </span>
          </div>
        </div>

        <!-- 1. Cajas/Bultos × Peso/Unidades por caja -->
        <div v-if="!editingCosts" class="bg-white p-4 rounded-[18px] border border-[#E1E4F0] flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <h5 class="m-0 text-[14px] font-extrabold text-[#14153A]">1. Calcular cantidad por cajas / bultos</h5>
            <span v-if="!companyStore.isMotoTech && calcItem.tipo_ingreso === 'paquete'" class="px-2.5 py-0.5 rounded-full bg-[#FFF1E0] text-[#8A4B00] text-[11px] font-extrabold">
              Según paquetes
            </span>
          </div>

          <p v-if="!companyStore.isMotoTech && calcItem.tipo_ingreso === 'paquete'" class="m-0 text-[12px] text-[#54587A]">
            En formato Paquete / Caja, la cantidad total se obtiene de los paquetes configurados ({{ calcItem.qty || 0 }} lbs).
          </p>

          <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="flex flex-col gap-1.5">
              <label for="calc_cajas" class="text-[13px] font-bold text-[#14153A]">Cajas / Bultos</label>
              <InputNumber
                id="calc_cajas"
                v-model="calcCajas"
                :min="0.01"
                :minFractionDigits="0"
                :maxFractionDigits="3"
                placeholder="Ej. 3"
                fluid
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="calc_peso_caja" class="text-[13px] font-bold text-[#14153A]">
                {{ companyStore.isMotoTech || calcItem.tipo_ingreso === 'pieza' ? 'Unidades por caja' : 'Peso por caja (lbs)' }}
              </label>
              <InputNumber
                id="calc_peso_caja"
                v-model="calcPesoPorCaja"
                :min="0.001"
                :minFractionDigits="0"
                :maxFractionDigits="3"
                :placeholder="companyStore.isMotoTech || calcItem.tipo_ingreso === 'pieza' ? 'Ej. 12' : 'Ej. 45.50'"
                fluid
              />
            </div>
          </div>
        </div>

        <!-- 2. Monto total de la línea -->
        <div class="bg-white p-4 rounded-[18px] border border-[#E1E4F0] flex flex-col gap-2">
          <label for="calc_monto_total" class="text-[14px] font-extrabold text-[#14153A]">
            2. Monto total de la línea (C$)
          </label>
          <InputNumber
            id="calc_monto_total"
            v-model="calcMontoTotal"
            mode="currency"
            currency="NIO"
            locale="es-NI"
            :min="0"
            :minFractionDigits="2"
            :maxFractionDigits="2"
            placeholder="Opcional: ej. C$ 4,500.00"
            fluid
          />
          <p class="m-0 text-[12px] text-[#54587A]">
            Si ingresas el total de la factura para esta línea ({{ calcItem.tax_rate ? `incluye IVA ${calcItem.tax_rate}%` : 'Exento 0%' }}), calcularemos el costo unitario automáticamente.
          </p>
        </div>

        <!-- Vista previa resultado -->
        <div class="bg-[#23235B] text-white p-4 rounded-[20px] grid grid-cols-3 gap-2.5 text-center">
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Cantidad</span>
            <span class="text-[16px] font-extrabold font-mono text-[#7FD8BE]">{{ calcPreview.qty }}</span>
          </div>
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Costo unit.</span>
            <span class="text-[16px] font-extrabold font-mono">C$ {{ calcPreview.unitCost.toFixed(4) }}</span>
          </div>
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Subtotal</span>
            <span class="text-[16px] font-extrabold font-mono">{{ formatCurrency(calcPreview.lineTotal) }}</span>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="showCalcDialog = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="aplicarCalculadoraLinea"
            :disabled="!canApplyCalc"
            class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check class="w-4 h-4" aria-hidden="true" />
            <span>Aplicar a la línea</span>
          </button>
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import { formatCurrency } from '../../utils/calculations'
import { IVA_PORCENTAJE } from '../../constants'
import { useCompanyStore } from '../../stores/companyStore'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import { Package, Plus, Settings, Trash2, ShoppingCart, Calculator, AlertTriangle, Check, Pencil } from 'lucide-vue-next'
import ProductSearchModal from '../common/ProductSearchModal.vue'
import PurchasePackageModal from './PurchasePackageModal.vue'

const companyStore = useCompanyStore()

const props = defineProps({
  items: {
    type: Array,
    required: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
  editingCosts: {
    type: Boolean,
    default: false,
  },
})

const canEditCosts = computed(() => !props.readOnly || props.editingCosts)

const emit = defineEmits(['update:items'])

const showProductModal = ref(false)
const showPackageModal = ref(false)
const selectedPackageItem = ref(null)

const showCalcDialog = ref(false)
const calcItem = ref(null)
const calcCajas = ref(null)
const calcPesoPorCaja = ref(null)
const calcMontoTotal = ref(null)

const taxOptions = [
  { label: 'Exento (0%)', value: 0 },
  { label: `IVA (${IVA_PORCENTAJE}%)`, value: IVA_PORCENTAJE }
]

const tipoIngresoOptions = computed(() => {
  if (companyStore.isMotoTech) {
    return [
      { label: 'Pieza (Unid.)', value: 'pieza' },
      { label: 'Granel', value: 'granel' }
    ]
  }
  return [
    { label: 'Granel (lbs)', value: 'granel' },
    { label: 'Pieza (Unid.)', value: 'pieza' },
    { label: 'Paquete / Caja', value: 'paquete' }
  ]
})

const addProduct = (p) => {
  if (!p) return

  const newItems = [...props.items]
  const existing = newItems.find((i) => i.product_id === p.id)

  if (existing) {
    existing.qty = Math.round(((Number(existing.qty) || 0) + 1) * 1000) / 1000
    updateItemTotal(existing)
  } else {
    const qty = 1
    const rawCost = Number(p.costo ?? p.precio_compra ?? 0)
    const unit_cost = Number.isFinite(rawCost) ? rawCost : 0
    const tax_rate = 0
    const base = qty * unit_cost
    const defaultTipo = (companyStore.isMotoTech || p.tipo_venta === 'UNIDAD') ? 'pieza' : 'granel'

    const newItem = {
      id: crypto.randomUUID(),
      product_id: p.id,
      product_name: p.nombre,
      qty,
      unit_cost,
      catalog_cost: unit_cost,
      sale_price: Number(p.precio ?? 0) || 0,
      tax_rate,
      tipo_ingreso: defaultTipo,
      peso_caja: null,
      codigo_lote: null,
      paquetes_list: [],
      line_total: Math.round((base + base * (tax_rate / 100)) * 100) / 100,
    }

    newItems.push(newItem)
  }

  emit('update:items', newItems)
  showProductModal.value = false
}

const onTipoIngresoChange = (item) => {
  if (!companyStore.isMotoTech && item.tipo_ingreso === 'paquete') {
    abrirModalPaquetes(item)
  } else {
    item.paquetes_list = []
    item.peso_caja = null
    item.codigo_lote = null
    updateItemTotal(item)
  }
}

const abrirModalPaquetes = (item) => {
  if (companyStore.isMotoTech) return
  selectedPackageItem.value = item
  showPackageModal.value = true
}

const onPackageSave = (data) => {
  if (!selectedPackageItem.value) return

  selectedPackageItem.value.peso_caja = data.peso_caja
  selectedPackageItem.value.codigo_lote = data.codigo_lote
  selectedPackageItem.value.paquetes_list = data.paquetes_list
  selectedPackageItem.value.qty = data.qty

  updateItemTotal(selectedPackageItem.value)
}

const updateItemTotal = (item) => {
  const base = (Number(item.qty) || 0) * (Number(item.unit_cost) || 0)
  item.line_total = Math.round((base + base * ((Number(item.tax_rate) || 0) / 100)) * 100) / 100
  emit('update:items', [...props.items])
}

const updateFromLineTotal = (item) => {
  const total = Math.max(0, Number(item.line_total) || 0)
  const qty = Number(item.qty) || 0
  if (qty > 0) {
    const factor = 1 + ((Number(item.tax_rate) || 0) / 100)
    const totalSinIva = total / factor
    item.unit_cost = Math.round((totalSinIva / qty) * 1000000) / 1000000
  }
  emit('update:items', [...props.items])
}

const abrirCalculadoraLinea = (item) => {
  calcItem.value = item
  calcCajas.value = null
  calcPesoPorCaja.value = null
  calcMontoTotal.value = null
  showCalcDialog.value = true
}

const hasBoxesInput = computed(() => {
  return !props.editingCosts
    && (companyStore.isMotoTech || calcItem.value?.tipo_ingreso !== 'paquete')
    && Number(calcCajas.value) > 0
    && Number(calcPesoPorCaja.value) > 0
})

const hasMontoInput = computed(() => {
  return calcMontoTotal.value !== null && calcMontoTotal.value !== undefined && calcMontoTotal.value !== '' && Number(calcMontoTotal.value) >= 0
})

const calcPreview = computed(() => {
  const item = calcItem.value
  if (!item) return { qty: 0, unitCost: 0, lineTotal: 0 }

  const qty = hasBoxesInput.value
    ? Math.round(Number(calcCajas.value) * Number(calcPesoPorCaja.value) * 1000) / 1000
    : (Number(item.qty) || 0)

  const factor = 1 + ((Number(item.tax_rate) || 0) / 100)
  let unitCost = Number(item.unit_cost) || 0
  let lineTotal = Math.round(qty * unitCost * factor * 100) / 100

  if (hasMontoInput.value && qty > 0) {
    lineTotal = Math.round(Number(calcMontoTotal.value) * 100) / 100
    const totalSinIva = lineTotal / factor
    unitCost = Math.round((totalSinIva / qty) * 1000000) / 1000000
  }

  return { qty, unitCost, lineTotal }
})

const canApplyCalc = computed(() => {
  if (!calcItem.value) return false
  if (!hasBoxesInput.value && !hasMontoInput.value) return false
  return calcPreview.value.qty > 0
})

const aplicarCalculadoraLinea = () => {
  if (!calcItem.value || !canApplyCalc.value) return

  const { qty, unitCost, lineTotal } = calcPreview.value
  calcItem.value.qty = qty
  calcItem.value.unit_cost = unitCost
  calcItem.value.line_total = lineTotal

  emit('update:items', [...props.items])
  showCalcDialog.value = false
}

const removeItem = (index) => {
  const newItems = [...props.items]
  newItems.splice(index, 1)
  emit('update:items', newItems)
}
</script>

