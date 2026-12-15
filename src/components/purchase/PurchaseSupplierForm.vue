<template>
  <section class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden tabular-nums">
    <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap justify-between items-center gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
          <Building2 class="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">Información del proveedor</h3>
          <p class="m-0 text-[12px] text-[#54587A]">Selecciona un proveedor o escribe sus datos</p>
        </div>
      </div>

      <button
        v-if="!readOnly"
        type="button"
        @click.prevent="showSupplierModal = true"
        class="h-[40px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
      >
        <Search class="w-3.5 h-3.5" aria-hidden="true" />
        <span>Buscar proveedor</span>
      </button>
    </div>

    <div class="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="flex flex-col gap-1.5">
        <label for="prov_name" class="text-[13px] font-bold text-[#14153A]">Nombre / Empresa *</label>
        <input
          id="prov_name"
          v-model="internalSupplier.name"
          :disabled="readOnly"
          type="text"
          placeholder="Nombre del proveedor"
          class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          @input="emit('update:modelValue', internalSupplier)"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="prov_phone" class="text-[13px] font-bold text-[#14153A]">Teléfono</label>
        <input
          id="prov_phone"
          v-model="internalSupplier.phone"
          :disabled="readOnly"
          type="text"
          placeholder="8888-8888"
          class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          @input="emit('update:modelValue', internalSupplier)"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="prov_email" class="text-[13px] font-bold text-[#14153A]">Correo electrónico</label>
        <input
          id="prov_email"
          v-model="internalSupplier.email"
          :disabled="readOnly"
          type="email"
          placeholder="contacto@proveedor.com"
          class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          @input="emit('update:modelValue', internalSupplier)"
        />
      </div>
    </div>

    <!-- Modal de búsqueda de proveedores GL -->
    <Dialog
      v-model:visible="showSupplierModal"
      :showHeader="false"
      modal
      class="w-full max-w-[94vw] md:max-w-2xl gl-dialog gl-dialog-flush"
      :dismissableMask="true"
    >
      <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums">
        <div class="shrink-0 px-5 py-4 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Building2 class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="min-w-0">
              <h3 class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">Proveedores</h3>
              <p class="m-0 text-[12px] text-[#54587A] truncate">Busca por nombre o número RUC</p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              @click="openCreateModal"
              class="h-[40px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
              <span>Nuevo</span>
            </button>
            <button
              type="button"
              @click="showSupplierModal = false"
              aria-label="Cerrar"
              class="w-10 h-10 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer"
            >
              <X class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[48px]">
            <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
            <input
              v-model="supplierSearchText"
              type="text"
              placeholder="Buscar proveedor... (ej: Distribuidora, 8888-8888)"
              class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
              @input="onSupplierSearch"
              autofocus
            />
          </label>

          <div v-if="foundSuppliers.length > 0" class="border border-[#EAECF5] rounded-[20px] overflow-hidden divide-y divide-[#EAECF5]">
            <button
              v-for="option in foundSuppliers"
              :key="option.id"
              type="button"
              @click="selectSupplier(option)"
              class="w-full p-4 bg-white hover:bg-[#F3F5FA] border-0 text-left cursor-pointer flex items-center gap-3.5 transition-colors"
            >
              <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[14px] flex items-center justify-center shrink-0">
                {{ option.name.charAt(0).toUpperCase() }}
              </div>
              <div class="flex-1 min-w-0">
                <div class="font-extrabold text-[15px] text-[#14153A] truncate">{{ option.name }}</div>
                <div class="text-[12px] text-[#54587A] flex flex-wrap gap-x-4 gap-y-0.5 mt-0.5">
                  <span v-if="option.phone">{{ option.phone }}</span>
                  <span v-if="option.email">{{ option.email }}</span>
                  <span v-if="option.ruc">RUC: {{ option.ruc }}</span>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div v-else-if="supplierSearchText.length >= 2" class="py-10 flex flex-col items-center text-center gap-2">
            <p class="m-0 text-[16px] font-extrabold text-[#14153A]">No encontramos coincidencias</p>
            <p class="m-0 text-[13px] text-[#54587A] mb-2">Intenta con otro nombre o registra uno nuevo</p>
            <button
              type="button"
              @click="openCreateModal"
              class="h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
              <span>Crear proveedor</span>
            </button>
          </div>

          <div v-else class="py-10 flex flex-col items-center text-center gap-1.5">
            <p class="m-0 text-[15px] font-bold text-[#14153A]">Empieza a escribir para buscar</p>
            <p class="m-0 text-[13px] text-[#54587A]">Ingresa al menos 2 letras del nombre o RUC</p>
          </div>
        </div>
      </div>
    </Dialog>

    <!-- Modal de creación de proveedor GL -->
    <Dialog
      v-model:visible="showCreateModal"
      modal
      header="Nuevo proveedor"
      class="w-full max-w-[92vw] md:max-w-lg gl-dialog"
    >
      <div class="flex flex-col gap-3.5 tabular-nums">
        <div class="flex flex-col gap-1.5">
          <label for="new_sup_name" class="text-[13px] font-bold text-[#14153A]">Nombre / Razón social *</label>
          <input id="new_sup_name" v-model="newSupplier.name" type="text" placeholder="Ej. Distribuidora ABC" autofocus class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="new_sup_phone" class="text-[13px] font-bold text-[#14153A]">Teléfono</label>
            <input id="new_sup_phone" v-model="newSupplier.phone" type="text" placeholder="Ej. 8888-8888" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="new_sup_ruc" class="text-[13px] font-bold text-[#14153A]">RUC / Identificación</label>
            <input id="new_sup_ruc" v-model="newSupplier.ruc" type="text" placeholder="Ej. J0310000123456" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="new_sup_email" class="text-[13px] font-bold text-[#14153A]">Correo electrónico</label>
          <input id="new_sup_email" v-model="newSupplier.email" type="email" placeholder="contacto@empresa.com" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="new_sup_addr" class="text-[13px] font-bold text-[#14153A]">Dirección</label>
          <input id="new_sup_addr" v-model="newSupplier.address" type="text" placeholder="Ej. Managua, Nicaragua" class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]" />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="showCreateModal = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="handleCreateSupplier"
            :disabled="isCreating || !newSupplier.name"
            class="h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
          >
            <i v-if="isCreating" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <span>Guardar proveedor</span>
          </button>
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { ref, watch } from 'vue'
import { searchSuppliers, createSupplier } from '../../services/proveedores'
import { showSuccess, handleError } from '../../utils/errorHandler'
import Dialog from 'primevue/dialog'
import { Building2, Search, Plus, X, ChevronRight } from 'lucide-vue-next'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['update:modelValue', 'select'])

const internalSupplier = ref({ ...props.modelValue })
const showSupplierModal = ref(false)
const supplierSearchText = ref('')
const foundSuppliers = ref([])

// Nuevo estado para creación
const showCreateModal = ref(false)
const newSupplier = ref({ name: '', phone: '', email: '', ruc: '', address: '' })
const isCreating = ref(false)

watch(
  () => props.modelValue,
  (newVal) => {
    internalSupplier.value = { ...newVal }
  },
  { deep: true }
)

let searchTimeout = null
const onSupplierSearch = () => {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(async () => {
    if (supplierSearchText.value.trim().length < 2) {
      foundSuppliers.value = []
      return
    }
    try {
      foundSuppliers.value = await searchSuppliers(supplierSearchText.value)
    } catch (err) {
      console.warn('Error en búsqueda de proveedores:', err)
      foundSuppliers.value = []
    }
  }, 250)
}

const selectSupplier = (e) => {
  const s = e.value || e 
  if (!s) return
  internalSupplier.value = {
    name: s.name,
    phone: s.phone || '',
    email: s.email || '',
  }
  emit('update:modelValue', internalSupplier.value)
  emit('select', s)
  showSupplierModal.value = false
  supplierSearchText.value = ''
  foundSuppliers.value = []
}

const openCreateModal = () => {
  newSupplier.value = { name: '', phone: '', email: '', ruc: '', address: '' }
  // Pre-fill name if user typed something in search
  if (supplierSearchText.value) {
    newSupplier.value.name = supplierSearchText.value
  }
  showCreateModal.value = true
}

const handleCreateSupplier = async () => {
  if (!newSupplier.value.name) return
  
  try {
    isCreating.value = true
    const created = await createSupplier(newSupplier.value)
    showSuccess('Proveedor creado exitosamente')
    
    // Auto-select
    selectSupplier(created)
    
    // Close modals
    showCreateModal.value = false
    showSupplierModal.value = false
  } catch (err) {
    handleError(err)
  } finally {
    isCreating.value = false
  }
}
</script>
