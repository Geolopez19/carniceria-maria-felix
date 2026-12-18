<template>
  <Dialog
    :visible="visible"
    @update:visible="emit('update:visible', $event)"
    header="Etiqueta del producto"
    modal
    class="w-full max-w-[94vw] md:max-w-lg gl-dialog"
  >
    <div v-if="producto" class="flex flex-col gap-4 tabular-nums">
      <!-- Vista previa en proporción real de la etiqueta -->
      <div class="w-full bg-[#F3F5FA] border border-[#E1E4F0] rounded-[20px] p-4 flex flex-col items-center gap-3">
        <div class="w-full flex items-center justify-between text-[12px] font-bold text-[#54587A]">
          <span>Vista previa de impresión</span>
          <span class="px-2.5 py-0.5 rounded-full bg-white border border-[#E1E4F0] text-[#23235B]">
            {{ sizeBadgeLabel }}
          </span>
        </div>

        <div
          class="bg-white border border-dashed border-[#C9CCEB] rounded-[12px] flex flex-col items-center justify-between text-center overflow-hidden shadow-xs"
          :style="previewBoxStyle"
        >
          <div class="w-full shrink-0">
            <div
              class="font-extrabold text-[#14153A] uppercase leading-[1.08] line-clamp-2 break-words"
              :style="{ fontSize: `${previewTitlePx}px` }"
            >
              {{ producto.nombre }}
            </div>
            <div
              class="font-bold text-[#43476B] leading-tight mt-0.5"
              :style="{ fontSize: `${previewPricePx}px` }"
            >
              {{ formatCurrency(producto.precio) }}
            </div>
          </div>

          <div class="w-full flex-1 min-h-0 flex items-center justify-center pt-1">
            <svg ref="barcodeSvgRef" class="w-full h-full block"></svg>
          </div>
        </div>
      </div>

      <!-- Configuración de tamaño y copias -->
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

      <!-- Medidas personalizadas (solo cuando se elige Personalizada) -->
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

      <!-- QR opcional colapsable/discreto para referencia -->
      <div v-if="qrUrl" class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[16px] bg-white border border-[#E1E4F0]">
        <div class="flex items-center gap-3 min-w-0">
          <img :src="qrUrl" alt="Código QR" class="w-11 h-11 object-contain rounded-[8px] border border-[#EAECF5] shrink-0" />
          <div class="min-w-0">
            <div class="text-[12px] font-bold text-[#14153A]">Código de referencia</div>
            <div class="text-[12px] font-mono text-[#54587A] truncate">{{ producto.codigo || producto.nombre }}</div>
          </div>
        </div>
        <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#E8EAF8] text-[#23235B] shrink-0">QR + CODE128</span>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-between items-center w-full gap-2">
        <button
          type="button"
          @click="emit('update:visible', false)"
          class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
        >
          Cerrar
        </button>
        <button
          type="button"
          @click="handlePrint"
          :disabled="printing"
          class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Printer class="w-4 h-4" aria-hidden="true" />
          <span>Imprimir etiqueta</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import { Printer } from 'lucide-vue-next'
import { formatCurrency } from '../../utils/calculations'
import { handleError } from '../../utils/errorHandler'
import { LABEL_PRESETS, computeLabelLayout, renderBarcodeIntoSvg, printProductLabel } from '../../utils/labelPrinter'
import { loadWithChunkRetry } from '../../utils/chunkReload'

const props = defineProps({
  visible: { type: Boolean, default: false },
  producto: { type: Object, default: null }
})

const emit = defineEmits(['update:visible'])

const selectedPreset = ref(localStorage.getItem('gl_label_preset') || '40x25')
const customWidth = ref(Number(localStorage.getItem('gl_label_w')) || 40)
const customHeight = ref(Number(localStorage.getItem('gl_label_h')) || 25)
const copies = ref(1)
const printing = ref(false)
const qrUrl = ref('')
const barcodeSvgRef = ref(null)

const activeDims = computed(() => {
  if (selectedPreset.value === 'auto') {
    return { widthMm: null, heightMm: null }
  }
  if (selectedPreset.value === 'custom') {
    return {
      widthMm: Math.max(15, Math.min(120, Number(customWidth.value) || 40)),
      heightMm: Math.max(12, Math.min(100, Number(customHeight.value) || 25))
    }
  }
  const found = LABEL_PRESETS.find((p) => p.id === selectedPreset.value)
  return {
    widthMm: found?.widthMm || 40,
    heightMm: found?.heightMm || 25
  }
})

const layout = computed(() => computeLabelLayout(activeDims.value.widthMm, activeDims.value.heightMm))

const sizeBadgeLabel = computed(() => {
  if (selectedPreset.value === 'auto') return 'Auto (según papel)'
  return `${layout.value.widthMm} × ${layout.value.heightMm} mm`
})

const previewBoxStyle = computed(() => {
  const maxW = 300
  const maxH = 190
  const ratio = layout.value.widthMm / layout.value.heightMm
  let w = maxW
  let h = w / ratio
  if (h > maxH) {
    h = maxH
    w = h * ratio
  }
  return {
    width: `${Math.round(w)}px`,
    height: `${Math.round(h)}px`,
    padding: `${Math.max(6, Math.round(h * 0.055))}px ${Math.max(8, Math.round(w * 0.045))}px`
  }
})

const previewScale = computed(() => {
  const wPx = parseInt(previewBoxStyle.value.width, 10) || 260
  return wPx / layout.value.widthMm
})

const previewTitlePx = computed(() => {
  return Math.max(10, Math.round(layout.value.titleMm * previewScale.value * 0.62))
})

const previewPricePx = computed(() => {
  return Math.max(9, Math.round(layout.value.priceMm * previewScale.value * 0.6))
})

const renderPreviewCodes = async () => {
  if (!props.visible || !props.producto) return
  await nextTick()
  const code = props.producto.codigo || props.producto.nombre || '00000'

  try {
    if (barcodeSvgRef.value) {
      const { default: JsBarcode } = await loadWithChunkRetry(() => import('jsbarcode'))
      renderBarcodeIntoSvg(JsBarcode, barcodeSvgRef.value, code, layout.value)
    }
  } catch (e) {
    console.warn('Error rendering barcode preview:', e)
  }

  try {
    const { default: QRCode } = await loadWithChunkRetry(() => import('qrcode'))
    qrUrl.value = await QRCode.toDataURL(String(code), { width: 160, margin: 1 })
  } catch (e) {
    qrUrl.value = ''
  }
}

watch([selectedPreset, customWidth, customHeight], () => {
  localStorage.setItem('gl_label_preset', selectedPreset.value)
  localStorage.setItem('gl_label_w', String(customWidth.value || 40))
  localStorage.setItem('gl_label_h', String(customHeight.value || 25))
  renderPreviewCodes()
})

watch(
  () => [props.visible, props.producto],
  ([vis]) => {
    if (vis) {
      copies.value = 1
      renderPreviewCodes()
    }
  },
  { immediate: true }
)

const handlePrint = async () => {
  if (!props.producto) return
  try {
    printing.value = true
    await printProductLabel({
      producto: props.producto,
      presetId: selectedPreset.value,
      widthMm: activeDims.value.widthMm,
      heightMm: activeDims.value.heightMm,
      copies: copies.value
    })
  } catch (err) {
    handleError(err, 'No se pudo imprimir la etiqueta')
  } finally {
    printing.value = false
  }
}
</script>
