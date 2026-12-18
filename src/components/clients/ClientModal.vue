<template>
  <Dialog
    :visible="visible"
    :header="isEditing ? 'Editar cliente' : 'Nuevo cliente'"
    modal
    class="w-full max-w-[92vw] md:max-w-lg gl-dialog"
    @update:visible="val => $emit('update:visible', val)"
  >
    <div class="flex flex-col gap-4 tabular-nums">
      <div class="flex flex-col gap-1.5">
        <label for="cli_name" class="text-[14px] font-bold text-[#14153A]">Nombre completo *</label>
        <input
          id="cli_name"
          v-model="formData.name"
          type="text"
          placeholder="Ej. Juan Pérez"
          autofocus
          class="h-[48px] px-3.5 rounded-[14px] border bg-white text-[15px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          :class="errors.name ? 'border-[#9B2C1F]' : 'border-[#E1E4F0]'"
        />
        <small v-if="errors.name" class="text-[12px] font-bold text-[#9B2C1F]">{{ errors.name }}</small>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="cli_nid" class="text-[14px] font-bold text-[#14153A]">Cédula / RUC</label>
        <input
          id="cli_nid"
          v-model="formData.national_id"
          type="text"
          placeholder="Ej. 001-000000-0000A"
          class="h-[48px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="flex flex-col gap-1.5">
          <label for="cli_phone" class="text-[14px] font-bold text-[#14153A]">Teléfono</label>
          <input
            id="cli_phone"
            v-model="formData.phone"
            type="text"
            placeholder="Ej. 8888-8888"
            class="h-[48px] px-3.5 rounded-[14px] border bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            :class="errors.phone ? 'border-[#9B2C1F]' : 'border-[#E1E4F0]'"
          />
          <small v-if="errors.phone" class="text-[12px] font-bold text-[#9B2C1F]">{{ errors.phone }}</small>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="cli_email" class="text-[14px] font-bold text-[#14153A]">Correo electrónico</label>
          <input
            id="cli_email"
            v-model="formData.email"
            type="email"
            placeholder="cliente@email.com"
            class="h-[48px] px-3.5 rounded-[14px] border bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            :class="errors.email ? 'border-[#9B2C1F]' : 'border-[#E1E4F0]'"
          />
          <small v-if="errors.email" class="text-[12px] font-bold text-[#9B2C1F]">{{ errors.email }}</small>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="cli_address" class="text-[14px] font-bold text-[#14153A]">Dirección</label>
        <textarea
          id="cli_address"
          v-model="formData.address"
          rows="3"
          placeholder="Dirección completa..."
          class="p-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] resize-none"
        ></textarea>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2.5 w-full">
        <button
          type="button"
          @click="close"
          class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
        >
          Cancelar
        </button>
        <button
          type="button"
          @click="handleSubmit"
          :disabled="loading"
          class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60"
        >
          <i v-if="loading" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
          <span>{{ isEditing ? 'Guardar cambios' : 'Guardar cliente' }}</span>
        </button>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { createCustomer, updateCustomer, validateCustomerContact } from '../../services/clientes'
import { showSuccess, handleError } from '../../utils/errorHandler'
import Dialog from 'primevue/dialog'

const props = defineProps({
  visible: Boolean,
  customer: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['update:visible', 'saved'])

const formData = ref({
  name: '',
  national_id: '',
  phone: '',
  email: '',
  address: ''
})

const loading = ref(false)
const isEditing = ref(false)
const errors = ref({})

watch(() => props.visible, (newVal) => {
  if (newVal) {
    if (props.customer) {
      isEditing.value = true
      formData.value = { ...props.customer }
    } else {
      isEditing.value = false
      resetForm()
    }
    errors.value = {}
  }
})

const resetForm = () => {
  formData.value = {
    name: '',
    national_id: '',
    phone: '',
    email: '',
    address: ''
  }
}

const validate = () => {
  errors.value = {}
  if (!formData.value.name?.trim()) {
    errors.value.name = 'El nombre es obligatorio'
  }
  const contactErrors = validateCustomerContact({
    phone: formData.value.phone,
    email: formData.value.email
  })
  errors.value = { ...errors.value, ...contactErrors }
  return Object.keys(errors.value).length === 0
}

const close = () => {
  emit('update:visible', false)
}

const handleSubmit = async () => {
  if (!validate()) return

  loading.value = true
  try {
    if (isEditing.value) {
      await updateCustomer(props.customer.id, formData.value)
      showSuccess('Cliente actualizado correctamente')
    } else {
      await createCustomer(formData.value)
      showSuccess('Cliente creado correctamente')
    }
    emit('saved')
    close()
  } catch (err) {
    handleError(err)
  } finally {
    loading.value = false
  }
}
</script>
