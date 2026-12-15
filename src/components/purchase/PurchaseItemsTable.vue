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
        class="h-[42px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
      >
        <Plus class="w-4 h-4" aria-hidden="true" />
        <span>Agregar producto</span>
      </button>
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
        <Column field="product_name" header="Producto" style="min-width: 210px">
          <template #body="{ data }">
            <div class="flex flex-col gap-1">
              <span class="font-extrabold text-[14px] text-[#14153A]">{{ data.product_name }}</span>
              <div v-if="data.tipo_ingreso === 'paquete'" class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span class="bg-[#E8EAF8] text-[#23235B] font-bold px-2.5 py-0.5 rounded-full font-mono">
                  Caja: {{ (data.peso_caja || 0).toFixed(2) }} lbs
                </span>
                <span class="bg-[#E3F6EC] text-[#17714A] font-bold px-2.5 py-0.5 rounded-full font-mono">
                  {{ data.paquetes_list?.length || 0 }} paquetes
                </span>
                <button
                  type="button"
                  @click="abrirModalPaquetes(data)"
                  class="border-0 bg-transparent p-0 text-[12px] font-bold text-[#23235B] underline cursor-pointer ml-1"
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

        <Column field="qty" header="Cant. / Peso">
          <template #body="{ data }">
            <div class="flex items-center gap-1">
              <InputNumber
                v-model="data.qty"
                :disabled="readOnly || data.tipo_ingreso === 'paquete'"
                :min="0.01"
                :minFractionDigits="data.tipo_ingreso === 'pieza' ? 0 : 2"
                :maxFractionDigits="data.tipo_ingreso === 'pieza' ? 0 : 3"
                @update:modelValue="updateItemTotal(data)"
                size="small"
                class="w-full max-w-[115px]"
                inputClass="p-2 text-center w-full font-mono font-bold"
              />
              <button
                v-if="data.tipo_ingreso === 'paquete' && !readOnly"
                type="button"
                @click="abrirModalPaquetes(data)"
                title="Configurar paquetes por caja"
                aria-label="Configurar paquetes por caja"
                class="w-9 h-9 rounded-full border-0 bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Settings class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </template>
        </Column>

        <Column field="unit_cost" header="Costo unit.">
          <template #body="{ data }">
            <InputNumber
              v-model="data.unit_cost"
              :disabled="readOnly"
              mode="currency"
              currency="NIO"
              locale="es-NI"
              @update:modelValue="updateItemTotal(data)"
              size="small"
              class="w-full max-w-[130px]"
              inputClass="p-2 w-full font-mono"
            />
          </template>
        </Column>

        <Column field="tax_rate" header="Impuesto" style="width: 135px" headerClass="text-center">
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

        <Column field="line_total" header="Subtotal" headerClass="text-right" bodyClass="text-right">
          <template #body="{ data }">
            <span class="font-extrabold text-[#14153A] font-mono">{{ formatCurrency(data.line_total) }}</span>
          </template>
        </Column>

        <Column v-if="!readOnly" header="" style="width: 52px">
          <template #body="{ index }">
            <button
              type="button"
              @click.prevent="removeItem(index)"
              aria-label="Quitar producto"
              title="Quitar producto"
              class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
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

    <!-- Modal de configuración de paquetes -->
    <PurchasePackageModal
      v-model:visible="showPackageModal"
      :item="selectedPackageItem"
      :readOnly="readOnly"
      @save="onPackageSave"
    />
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { formatCurrency } from '../../utils/calculations'
import { IVA_PORCENTAJE } from '../../constants'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import { Package, Plus, Settings, Trash2, ShoppingCart } from 'lucide-vue-next'
import ProductSearchModal from '../common/ProductSearchModal.vue'
import PurchasePackageModal from './PurchasePackageModal.vue'

const props = defineProps({
  items: {
    type: Array,
    required: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['update:items'])

const showProductModal = ref(false)
const showPackageModal = ref(false)
const selectedPackageItem = ref(null)

const taxOptions = [
    { label: 'Exento (0%)', value: 0 },
    { label: `IVA (${IVA_PORCENTAJE}%)`, value: IVA_PORCENTAJE }
]

const tipoIngresoOptions = [
  { label: 'Granel (lbs)', value: 'granel' },
  { label: 'Pieza (Unid.)', value: 'pieza' },
  { label: 'Paquete / Caja', value: 'paquete' }
]

const addProduct = (p) => {
  if (!p) return

  const newItems = [...props.items]
  const existing = newItems.find((i) => i.product_id === p.id)
  
  if (existing) {
    existing.qty++
    updateItemTotal(existing)
  } else {
    const qty = 1
    const unit_cost = p.precio_compra || 0
    const tax_rate = IVA_PORCENTAJE
    const base = qty * unit_cost

    let defaultTipo = 'granel'
    if (p.tipo_venta === 'PAQUETE') defaultTipo = 'paquete'
    else if (p.tipo_venta === 'UNIDAD') defaultTipo = 'pieza'
    
    const newItem = {
      id: crypto.randomUUID(),
      product_id: p.id,
      product_name: p.nombre,
      qty,
      unit_cost,
      tax_rate,
      tipo_ingreso: defaultTipo,
      peso_caja: null,
      codigo_lote: null,
      paquetes_list: [],
      line_total: base + base * (tax_rate / 100),
    }

    newItems.push(newItem)
    
    // Si es tipo paquete por defecto, sugerir abrir el modal de paquetes inmediatamente
    if (defaultTipo === 'paquete') {
      abrirModalPaquetes(newItem)
    }
  }
  
  emit('update:items', newItems)
  showProductModal.value = false
}

const onTipoIngresoChange = (item) => {
  if (item.tipo_ingreso === 'paquete') {
    abrirModalPaquetes(item)
  } else {
    updateItemTotal(item)
  }
}

const abrirModalPaquetes = (item) => {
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
  const base = (item.qty || 0) * (item.unit_cost || 0)
  item.line_total = base + base * ((item.tax_rate || 0) / 100)
  emit('update:items', [...props.items])
}

const removeItem = (index) => {
  const newItems = [...props.items]
  newItems.splice(index, 1)
  emit('update:items', newItems)
}
</script>

