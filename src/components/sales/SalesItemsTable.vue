<template>
  <section
    class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden tabular-nums"
  >
    <div
      class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap justify-between items-center gap-3"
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

    <!-- Barra de Escáner de Código de Barras -->
    <div v-if="!readOnly" class="px-5 py-3.5 bg-[#F3F5FA] border-b border-[#EAECF5] flex flex-col sm:flex-row items-center gap-3">
      <div class="relative flex-1 w-full">
        <span class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#23235B]">
          <QrCode class="w-5 h-5" aria-hidden="true" />
        </span>
        <input
          ref="barcodeInputRef"
          v-model="barcodeQuery"
          type="text"
          aria-label="Escanear código de barras"
          placeholder="Escanear código de barras o presionar Enter..."
          @keydown.enter.prevent="handleBarcodeScan"
          class="w-full h-[46px] pl-11 pr-28 text-[14px] text-[#14153A] placeholder:text-[#54587A] bg-white border border-[#E1E4F0] rounded-full focus:outline-none focus:border-[#23235B] focus:ring-2 focus:ring-[#23235B]/20 font-mono transition-colors"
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
      </div>
      <span class="hidden md:inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-full bg-[#E3F6EC] text-[#17714A] text-[12px] font-bold">
        <CheckCircle2 class="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Escáner listo</span>
      </span>
    </div>

    <div class="bg-white">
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
              <span
                v-if="isServicioItem(data)"
                class="inline-flex items-center self-start mt-0.5 px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-bold"
              >
                Servicio / Envío · Precio variable
              </span>
              <span v-else class="text-[11px] text-[#54587A] font-mono font-medium">Unidad: {{ data.unidad_medida || 'lbs' }}</span>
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
              :disabled="readOnly"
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
              :disabled="readOnly"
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

    <!-- Modal de Productos -->
    <ProductSearchModal
      v-model:visible="showProductModal"
      theme="purple"
      context="sale"
      @select="processProductSelection"
    />

    <!-- Diálogo para Ingreso de Peso/Cantidad -->
    <Dialog v-model:visible="pesoDialog.visible" header="Ingresar peso" modal class="w-full max-w-[92vw] sm:max-w-sm gl-dialog" :blockScroll="true">
      <div class="flex flex-col gap-4 tabular-nums" v-if="pesoDialog.producto">
        <div class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0]">
          <span class="text-[12px] font-bold text-[#54587A] block mb-0.5">Producto</span>
          <span class="font-extrabold text-[#14153A] text-[16px] block">{{ pesoDialog.producto.nombre }}</span>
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
      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="pesoDialog.visible = false"
            class="min-h-[44px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarPeso"
            class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <Check class="w-4 h-4" aria-hidden="true" />
            <span>Agregar</span>
          </button>
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { ref, computed, nextTick } from "vue";
import { formatCurrency } from "../../utils/calculations";
import { IVA_PORCENTAJE } from "../../constants";
import { getProductoByCodigo } from "../../services/productos";
import { getPaqueteByCodigo, getDetalleVentaPaquete } from "../../services/paquetes";
import { playBeep } from "../../utils/audio";
import { showSuccess, showWarning } from "../../utils/errorHandler";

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
});

const emit = defineEmits(["update:items"]);

const showProductModal = ref(false);
const barcodeQuery = ref("");
const isScanning = ref(false);
const barcodeInputRef = ref(null);

const pesoDialog = ref({
  visible: false,
  producto: null,
  peso: 1.00
});

const taxOptions = [
    { label: 'Exento (0%)', value: 0 },
    { label: `IVA (${IVA_PORCENTAJE}%)`, value: IVA_PORCENTAJE }
];

const getAvailableStock = (p) => {
  const isMotoTech = (localStorage.getItem('active_company_id') === 'mototech');
  return isMotoTech ? Number(p?.stock ?? 0) : Number(p?.stock_granel ?? p?.stock ?? 0);
};

const isServicioItem = (item) => item?.tipo_venta === 'SERVICIO';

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

const handleBarcodeScan = async () => {
  const code = barcodeQuery.value ? barcodeQuery.value.trim() : "";
  if (!code) return;

  try {
    isScanning.value = true;

    // 1. Buscar si el código es un paquete físico
    const paquete = await getPaqueteByCodigo(code);
    if (paquete) {
      if (paquete.estado === 'DISPONIBLE') {
        playBeep("success");
        addPackageItem(paquete);
        showSuccess(`Paquete añadido: ${paquete.producto.nombre} (${paquete.peso} ${paquete.producto.unidad_medida || 'lbs'})`);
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
      showWarning(`No se encontró producto ni paquete con el código "${code}". Se abrirá el catálogo.`);
      showProductModal.value = true;
    }
  } catch (err) {
    playBeep("error");
    showWarning(`Error buscando código de barras: ${err.message || err}`);
  } finally {
    isScanning.value = false;
    await nextTick();
    if (!shouldSkipBarcodeRefocus && barcodeInputRef.value) {
      barcodeInputRef.value.focus();
    }
  }
};

const processProductSelection = (p) => {
  if (p.tipo_venta === 'PESO' || p.tipo_venta === 'PAQUETE') {
    pesoDialog.value.producto = p;
    pesoDialog.value.peso = 1.00;
    pesoDialog.value.visible = true;
  } else {
    addProduct(p);
  }
};

const addProduct = (p) => {
  if (!p) return

  const newItems = [...props.items];
  const existing = newItems.find((i) => i.product_id === p.id && !i.package_id);
  const isServicio = p.tipo_venta === 'SERVICIO';
  const stockActual = isServicio ? 0 : getAvailableStock(p);
  let focusItemId = null;

  if (existing) {
    existing.qty = Math.round((Number(existing.qty || 0) + 1) * 1000) / 1000;
    existing.stock_actual = stockActual;
    existing.tipo_venta = p.tipo_venta || existing.tipo_venta || 'UNIDAD';
    updateItemTotal(existing);
    if (isServicio && Number(existing.unit_price || 0) <= 0) {
      focusItemId = existing.id;
    }
  } else {
    const qty = 1;
    const unit_price = Number(p.precio) || 0;
    const tax_rate = props.applyTax ? IVA_PORCENTAJE : 0;
    const base = qty * unit_price;
    const newId = crypto.randomUUID();
    newItems.push({
      id: newId,
      product_id: p.id,
      product_name: p.nombre,
      unidad_medida: p.unidad_medida || (isServicio ? 'servicio' : 'lbs'),
      tipo_venta: p.tipo_venta || 'UNIDAD',
      stock_actual: stockActual,
      qty,
      unit_price,
      tax_rate,
      line_total: base + base * (tax_rate / 100),
    });

    if (unit_price <= 0) {
      if (isServicio) {
        focusItemId = newId;
      } else {
        showWarning(`El producto "${p.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
      }
    }
  }

  emit("update:items", newItems);
  showProductModal.value = false;
  if (focusItemId) {
    focusPriceInput(focusItemId);
  }
};

const addPackageItem = (pkg) => {
  const newItems = [...props.items];
  
  // No permitir duplicar el mismo paquete físico en el carrito
  const existing = newItems.find((i) => i.package_id === pkg.id);
  if (existing) {
    showWarning(`El paquete ${pkg.sub_codigo} ya está en el carrito.`);
    return;
  }

  const qty = Number(pkg.peso);
  const unit_price = Number(pkg.precio_por_unidad);
  const tax_rate = props.applyTax ? IVA_PORCENTAJE : 0;
  const base = qty * unit_price;

  newItems.push({
    id: crypto.randomUUID(),
    product_id: pkg.producto_id,
    product_name: `${pkg.producto.nombre} (${pkg.sub_codigo})`,
    unidad_medida: pkg.producto.unidad_medida || 'lbs',
    qty,
    unit_price,
    tax_rate,
    line_total: base + base * (tax_rate / 100),
    package_id: pkg.id
  });

  if (unit_price <= 0) {
    showWarning(`El paquete "${pkg.producto.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
  }

  emit("update:items", newItems);
};

const confirmarPeso = () => {
  const p = pesoDialog.value.producto;
  const peso = Number(pesoDialog.value.peso);
  if (!p || peso <= 0) return;

  const newItems = [...props.items];
  const existing = newItems.find((i) => i.product_id === p.id && !i.package_id);
  const stockActual = getAvailableStock(p);

  if (existing) {
    existing.qty = Math.round((Number(existing.qty || 0) + peso) * 1000) / 1000;
    existing.stock_actual = stockActual;
    existing.tipo_venta = p.tipo_venta || existing.tipo_venta || 'PESO';
    updateItemTotal(existing);
  } else {
    const qty = peso;
    const unit_price = Number(p.precio) || 0;
    const tax_rate = props.applyTax ? IVA_PORCENTAJE : 0;
    const base = qty * unit_price;
    newItems.push({
      id: crypto.randomUUID(),
      product_id: p.id,
      product_name: p.nombre,
      unidad_medida: p.unidad_medida || 'lbs',
      tipo_venta: p.tipo_venta || 'PESO',
      stock_actual: stockActual,
      qty,
      unit_price,
      tax_rate,
      line_total: base + base * (tax_rate / 100),
    });

    if (unit_price <= 0) {
      showWarning(`El producto "${p.nombre}" tiene precio en C$0.00. Ingrese el precio antes de facturar.`);
    }
  }

  emit("update:items", newItems);
  pesoDialog.value.visible = false;
  showSuccess(`Añadido: ${p.nombre} (${peso} ${p.unidad_medida || 'lbs'})`);
};

const updateItemTotal = (item) => {
  const base = (item.qty || 0) * (item.unit_price || 0);
  item.line_total = base + base * ((item.tax_rate || 0) / 100);
  emit("update:items", [...props.items]);
};

const removeItem = (index) => {
  const newItems = [...props.items];
  newItems.splice(index, 1);
  emit("update:items", newItems);
};
</script>

