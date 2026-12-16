<template>
  <Dialog
    :visible="visible"
    @update:visible="$emit('update:visible', $event)"
    header="Configuración de caja y paquetes"
    modal
    class="w-full max-w-[95vw] md:max-w-2xl gl-dialog"
    :blockScroll="true"
  >
    <div class="flex flex-col gap-4 tabular-nums" v-if="item">
      <!-- Info del producto -->
      <div class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0] flex flex-wrap justify-between items-center gap-2">
        <div>
          <span class="text-[12px] text-[#54587A] font-bold block">Producto seleccionado</span>
          <h4 class="m-0 text-[16px] font-extrabold text-[#14153A]">{{ item.product_name }}</h4>
        </div>
        <div class="text-right">
          <span class="text-[12px] text-[#54587A] block">Costo unitario</span>
          <span class="font-extrabold text-[15px] text-[#23235B] font-mono">C$ {{ (item.unit_cost || 0).toFixed(2) }}</span>
        </div>
      </div>

      <!-- Datos de la caja / lote -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="flex flex-col gap-1.5">
          <label for="peso_caja" class="text-[13px] font-bold text-[#14153A]">Peso exacto de caja (lbs) *</label>
          <InputNumber
            id="peso_caja"
            v-model="pesoCaja"
            @update:modelValue="pesoCajaEditado = true"
            :min="0.01"
            :minFractionDigits="2"
            :maxFractionDigits="2"
            placeholder="Ej. 50.00"
            :disabled="readOnly"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="codigo_lote" class="text-[13px] font-bold text-[#14153A]">Código de lote / caja</label>
          <div class="flex gap-2">
            <input
              id="codigo_lote"
              v-model="codigoLote"
              type="text"
              placeholder="Ej. LOTE-20261119-001"
              :disabled="readOnly"
              class="flex-1 h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[13px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA]"
            />
            <button
              v-if="!readOnly"
              type="button"
              @click="generarLoteAuto"
              title="Autogenerar lote"
              aria-label="Autogenerar lote"
              class="h-[46px] w-[46px] rounded-full border border-[#E1E4F0] bg-white text-[#23235B] flex items-center justify-center cursor-pointer hover:bg-[#F3F5FA] shrink-0"
            >
              <RefreshCw class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <!-- Generar lote rápido (paquetes iguales) -->
      <div v-if="!readOnly" class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0] flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <h5 class="m-0 text-[14px] font-extrabold text-[#14153A]">Generar lote rápido (paquetes iguales)</h5>
          <span class="px-2.5 py-0.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[11px] font-extrabold">1 clic</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div class="flex flex-col gap-1">
            <label for="lote_cantidad_paquetes" class="text-[12px] font-bold text-[#54587A]">Cantidad de paquetes</label>
            <InputNumber
              id="lote_cantidad_paquetes"
              v-model="loteCantidad"
              :min="1"
              :max="500"
              :useGrouping="false"
              placeholder="Ej. 10"
              @keydown.enter.prevent="generarLoteRapido"
              fluid
            />
          </div>

          <div class="flex flex-col gap-1">
            <label for="lote_peso_unitario" class="text-[12px] font-bold text-[#54587A]">Peso c/u (lbs)</label>
            <InputNumber
              id="lote_peso_unitario"
              v-model="lotePesoUnitario"
              :min="0.01"
              :minFractionDigits="2"
              :maxFractionDigits="3"
              placeholder="Ej. 2.50"
              @keydown.enter.prevent="generarLoteRapido"
              fluid
            />
          </div>

          <button
            type="button"
            :disabled="!loteCantidad || loteCantidad < 1 || !lotePesoUnitario || lotePesoUnitario <= 0"
            @click.prevent="generarLoteRapido"
            class="h-[44px] min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Layers class="w-4 h-4" aria-hidden="true" />
            <span>Generar</span>
          </button>
        </div>
        <p class="m-0 text-[11px] text-[#54587A]">Crea múltiples paquetes uniformes en un solo paso usando la fecha de vencimiento seleccionada.</p>
      </div>

      <!-- Ingreso rápido de paquetes -->
      <div v-if="!readOnly" class="bg-[#F3F5FA] p-4 rounded-[18px] border border-[#E1E4F0] flex flex-col gap-3">
        <h5 class="m-0 text-[14px] font-extrabold text-[#14153A]">Ingresar paquete por paquete</h5>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div class="flex flex-col gap-1">
            <label for="nuevo_peso_paquete" class="text-[12px] font-bold text-[#54587A]">Peso paquete (lbs)</label>
            <InputNumber
              id="nuevo_peso_paquete"
              ref="nuevoPesoRef"
              v-model="nuevoPaquetePeso"
              :min="0.01"
              :minFractionDigits="2"
              :maxFractionDigits="3"
              placeholder="0.00"
              @keydown.enter.prevent="agregarPaquete"
              fluid
            />
          </div>

          <div class="flex flex-col gap-1">
            <label for="fecha_venc" class="text-[12px] font-bold text-[#54587A]">Vencimiento (opcional)</label>
            <input
              id="fecha_venc"
              type="date"
              v-model="nuevaFechaVencimiento"
              class="h-[44px] px-3 rounded-[12px] border border-[#E1E4F0] bg-white text-[13px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            />
          </div>

          <button
            type="button"
            :disabled="!nuevoPaquetePeso || nuevoPaquetePeso <= 0"
            @click.prevent="agregarPaquete"
            class="h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus class="w-4 h-4" aria-hidden="true" />
            <span>Agregar paquete</span>
          </button>
        </div>
        <p class="m-0 text-[11px] text-[#54587A]">Escribe el peso del paquete y presiona Enter para añadirlo rápido.</p>
      </div>

      <!-- Tabla de paquetes agregados -->
      <div class="flex flex-col gap-2">
        <div class="flex justify-between items-center">
          <h5 class="m-0 text-[14px] font-extrabold text-[#14153A]">Paquetes ingresados ({{ paquetes.length }})</h5>
          <button
            v-if="!readOnly && paquetes.length > 0"
            type="button"
            @click="limpiarPaquetes"
            class="border-0 bg-transparent px-3 min-h-[44px] rounded-full text-[12px] font-bold text-[#9B2C1F] hover:bg-[#FDE9E3] cursor-pointer inline-flex items-center gap-1"
          >
            <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>Limpiar todo</span>
          </button>
        </div>

        <div class="border border-[#E1E4F0] rounded-[16px] overflow-hidden max-h-52 overflow-y-auto">
          <table class="w-full text-[12px] text-left">
            <thead class="bg-[#F3F5FA] text-[#54587A] font-bold border-b border-[#EAECF5]">
              <tr>
                <th class="p-2.5 text-center w-10">#</th>
                <th class="p-2.5">Identificador</th>
                <th class="p-2.5 text-right">Peso (lbs)</th>
                <th class="p-2.5 text-right">Subtotal</th>
                <th v-if="!readOnly" class="p-2.5 text-center w-14"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#EAECF5]">
              <tr v-for="(p, index) in paquetes" :key="p.id" class="hover:bg-[#F3F5FA]/60">
                <td class="p-2.5 text-center font-bold text-[#54587A]">{{ index + 1 }}</td>
                <td class="p-2.5 font-mono font-bold text-[#23235B]">{{ p.sub_codigo }}</td>
                <td class="p-2.5 text-right font-bold text-[#14153A] font-mono">{{ p.peso.toFixed(2) }} lbs</td>
                <td class="p-2.5 text-right font-extrabold text-[#17714A] font-mono">C$ {{ (p.peso * (item.unit_cost || 0)).toFixed(2) }}</td>
                <td v-if="!readOnly" class="p-1.5 text-center">
                  <button
                    type="button"
                    @click="eliminarPaquete(index)"
                    aria-label="Eliminar paquete"
                    class="w-11 h-11 rounded-full border-0 bg-transparent text-[#9B2C1F] hover:bg-[#FDE9E3] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X class="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
              <tr v-if="paquetes.length === 0">
                <td colspan="5" class="p-6 text-center text-[#54587A]">No se han ingresado paquetes individualmente.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          v-if="!readOnly && paquetes.length === 0"
          class="bg-[#FFF1E0] text-[#8A4B00] border border-[#F5D0A9] rounded-[16px] px-4 py-3 text-[12.5px] font-bold flex items-start gap-2.5"
        >
          <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Debes generar o agregar al menos un paquete para guardar en formato Paquete / Caja. Si no necesitas paquetes individuales, cierra esta ventana y usa el formato Granel (lbs).
          </span>
        </div>
      </div>

      <!-- Resumen y comparativa de pesos (tarjeta marca GL) -->
      <div class="bg-[#23235B] text-white p-4 rounded-[20px] flex flex-col gap-2">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Paquetes</span>
            <span class="text-[18px] font-extrabold font-mono">{{ paquetes.length }}</span>
          </div>
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Peso paquetes</span>
            <span class="text-[18px] font-extrabold font-mono text-[#7FD8BE]">{{ totalPesoPaquetes.toFixed(2) }} lbs</span>
          </div>
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Peso caja</span>
            <span class="text-[18px] font-extrabold font-mono">{{ (pesoCaja || 0).toFixed(2) }} lbs</span>
          </div>
          <div class="bg-white/10 p-2.5 rounded-[14px]">
            <span class="text-[11px] text-[#C9CCEB] block font-semibold">Diferencia</span>
            <span :class="['text-[18px] font-extrabold font-mono', diferenciaPeso === 0 ? 'text-[#7FD8BE]' : 'text-[#FFF1E0]']">
              {{ diferenciaPeso.toFixed(2) }} lbs
            </span>
          </div>
        </div>

        <div v-if="diferenciaPeso !== 0 && pesoCaja > 0" class="text-[12px] text-[#FFF1E0] flex items-center justify-center gap-1.5 pt-1">
          <AlertTriangle class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Existe diferencia entre el peso exacto de la caja y la suma de paquetes ingresados.</span>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2.5 w-full">
        <button
          type="button"
          @click="$emit('update:visible', false)"
          class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
        >
          Cancelar
        </button>
        <button
          v-if="!readOnly"
          type="button"
          @click="confirmarYGuardar"
          :disabled="paquetes.length === 0 || !pesoCaja || pesoCaja <= 0"
          class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Check class="w-4 h-4" aria-hidden="true" />
          <span>Guardar configuración</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import { RefreshCw, Plus, Trash2, X, AlertTriangle, Check, Layers } from 'lucide-vue-next'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  item: {
    type: Object,
    default: () => null
  },
  readOnly: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:visible', 'save'])

const pesoCaja = ref(null)
const pesoCajaEditado = ref(false)
const codigoLote = ref('')
const paquetes = ref([])

const loteCantidad = ref(null)
const lotePesoUnitario = ref(null)

const nuevoPaquetePeso = ref(null)
const nuevaFechaVencimiento = ref('')
const nuevoPesoRef = ref(null)

const totalPesoPaquetes = computed(() => {
  return paquetes.value.reduce((acc, p) => acc + (Number(p.peso) || 0), 0)
})

const diferenciaPeso = computed(() => {
  return Number(((pesoCaja.value || 0) - totalPesoPaquetes.value).toFixed(2))
})

const generarLoteAuto = () => {
  const yyyymmdd = new Date().toISOString().split('T')[0].replace(/-/g, '')
  const rand = Math.floor(100 + Math.random() * 900)
  codigoLote.value = `LOTE-${yyyymmdd}-${rand}`
}

const cargarDatos = () => {
  if (!props.item) return

  pesoCaja.value = props.item.peso_caja ? Number(props.item.peso_caja) : (props.item.qty || null)
  pesoCajaEditado.value = Boolean(props.item.peso_caja)
  codigoLote.value = props.item.codigo_lote || ''
  paquetes.value = props.item.paquetes_list ? [...props.item.paquetes_list] : []
  loteCantidad.value = null
  lotePesoUnitario.value = null
  nuevoPaquetePeso.value = null

  if (!codigoLote.value) {
    generarLoteAuto()
  }

  // Fecha de vencimiento por defecto (+7 días)
  const fut = new Date()
  fut.setDate(fut.getDate() + 7)
  nuevaFechaVencimiento.value = fut.toISOString().split('T')[0]
}

watch(() => props.visible, (newVal) => {
  if (newVal) {
    cargarDatos()
    nextTick(() => {
      focusInput()
    })
  }
})

const focusInput = () => {
  if (nuevoPesoRef.value && nuevoPesoRef.value.$el) {
    const input = nuevoPesoRef.value.$el.querySelector('input')
    if (input) input.focus()
  }
}

const buildFechaVencimientoIso = () => {
  return nuevaFechaVencimiento.value ? new Date(nuevaFechaVencimiento.value).toISOString() : null
}

const syncPesoCajaIfUnedited = () => {
  if (!pesoCajaEditado.value) {
    pesoCaja.value = Number(totalPesoPaquetes.value.toFixed(2))
  }
}

const generarLoteRapido = () => {
  const count = Math.floor(Number(loteCantidad.value) || 0)
  const peso = Number(Number(lotePesoUnitario.value || 0).toFixed(3))
  if (count < 1 || !peso || peso <= 0) return

  const fechaVenc = buildFechaVencimientoIso()
  const baseIdx = paquetes.value.length

  for (let i = 0; i < count; i++) {
    const num = baseIdx + i + 1
    paquetes.value.push({
      id: crypto.randomUUID(),
      sub_codigo: `PAQ-${String(num).padStart(3, '0')}`,
      peso,
      fecha_vencimiento: fechaVenc
    })
  }

  syncPesoCajaIfUnedited()
  loteCantidad.value = null
  lotePesoUnitario.value = null
}

const agregarPaquete = () => {
  const w = Number(nuevoPaquetePeso.value)
  if (!w || w <= 0) return

  const num = paquetes.value.length + 1
  const subCode = `PAQ-${String(num).padStart(3, '0')}`

  paquetes.value.push({
    id: crypto.randomUUID(),
    sub_codigo: subCode,
    peso: w,
    fecha_vencimiento: buildFechaVencimientoIso()
  })

  syncPesoCajaIfUnedited()
  nuevoPaquetePeso.value = null
  nextTick(() => {
    focusInput()
  })
}

const eliminarPaquete = (index) => {
  paquetes.value.splice(index, 1)
  // Reindexar sub codigos
  paquetes.value.forEach((p, idx) => {
    p.sub_codigo = `PAQ-${String(idx + 1).padStart(3, '0')}`
  })
  syncPesoCajaIfUnedited()
}

const limpiarPaquetes = () => {
  paquetes.value = []
}

const confirmarYGuardar = () => {
  if (paquetes.value.length === 0 || !pesoCaja.value || pesoCaja.value <= 0) return

  const qtyFinal = Number(totalPesoPaquetes.value.toFixed(3))

  emit('save', {
    peso_caja: Number(pesoCaja.value || 0),
    codigo_lote: codigoLote.value,
    paquetes_list: [...paquetes.value],
    qty: qtyFinal
  })

  emit('update:visible', false)
}
</script>
