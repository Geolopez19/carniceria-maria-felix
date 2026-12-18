<template>
  <section
    class="bg-white rounded-[24px] border border-[#E1E4F0] overflow-hidden tabular-nums"
  >
    <div
      class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap justify-between items-center gap-3"
    >
      <div class="flex items-center gap-3">
        <div
          class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0"
        >
          <User class="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h3 class="m-0 text-[16px] font-extrabold text-[#14153A]">
            Información del cliente
          </h3>
          <p class="m-0 text-[12px] text-[#54587A]">
            Selecciona un cliente o escribe sus datos
          </p>
        </div>
      </div>

      <button
        v-if="!readOnly"
        type="button"
        @click.prevent="showCustomerModal = true"
        class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
      >
        <Search class="w-4 h-4" aria-hidden="true" />
        <span>Buscar</span>
      </button>
    </div>

    <div class="p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="flex flex-col gap-1.5">
        <label
          for="cust_name"
          class="text-[13px] font-bold text-[#14153A]"
        >
          Nombre completo
        </label>
        <AutoComplete
          v-model="internalCustomer.name"
          :suggestions="foundCustomers"
          @complete="onCustomerSearchAutoComplete"
          @item-select="onCustomerSelectAutoComplete"
          optionLabel="name"
          :disabled="readOnly"
          placeholder="Nombre del cliente"
          class="w-full"
          :inputProps="{ id: 'cust_name', class: 'gl-autocomplete-input' }"
          @change="emit('update:modelValue', internalCustomer)"
          @input="onNameInput"
        >
          <template #option="slotProps">
            <div class="flex flex-col">
              <span class="font-bold text-[#14153A]">{{ slotProps.option.name }}</span>
              <span
                class="text-xs text-[#54587A]"
                v-if="slotProps.option.phone"
              >{{ slotProps.option.phone }}</span>
            </div>
          </template>
        </AutoComplete>
      </div>

      <div class="flex flex-col gap-1.5">
        <label
          for="cust_phone"
          class="text-[13px] font-bold text-[#14153A]"
        >
          Teléfono
        </label>
        <input
          id="cust_phone"
          v-model="internalCustomer.phone"
          :disabled="readOnly"
          type="text"
          placeholder="8888-8888"
          class="h-[46px] px-3.5 rounded-[14px] border bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          :class="inlineErrors.phone ? 'border-[#9B2C1F]' : 'border-[#E1E4F0]'"
          @input="onContactInput"
        />
        <small v-if="inlineErrors.phone" class="text-[11px] font-bold text-[#9B2C1F]">{{ inlineErrors.phone }}</small>
      </div>

      <div class="flex flex-col gap-1.5">
        <label
          for="cust_email"
          class="text-[13px] font-bold text-[#14153A]"
        >
          Correo electrónico
        </label>
        <input
          id="cust_email"
          v-model="internalCustomer.email"
          :disabled="readOnly"
          type="email"
          placeholder="cliente@correo.com"
          class="h-[46px] px-3.5 rounded-[14px] border bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          :class="inlineErrors.email ? 'border-[#9B2C1F]' : 'border-[#E1E4F0]'"
          @input="onContactInput"
        />
        <small v-if="inlineErrors.email" class="text-[11px] font-bold text-[#9B2C1F]">{{ inlineErrors.email }}</small>
      </div>
    </div>

    <!-- Modal de Búsqueda -->
    <Dialog
      v-model:visible="showCustomerModal"
      :showHeader="false"
      modal
      class="w-full max-w-[94vw] md:max-w-2xl gl-dialog gl-dialog-flush"
      :dismissableMask="true"
    >
      <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-white text-[#14153A] tabular-nums">
        <div class="shrink-0 px-5 py-4 border-b border-[#EAECF5] flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center shrink-0">
              <Users class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="min-w-0">
              <h3 class="m-0 text-[18px] font-extrabold text-[#14153A] truncate">
                Clientes
              </h3>
              <p class="m-0 text-[12px] text-[#54587A] truncate">
                Toca para seleccionar
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              @click="openCreateModal"
              class="min-h-[44px] px-4 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
              <span>Nuevo</span>
            </button>
            <button
              type="button"
              @click="showCustomerModal = false"
              aria-label="Cerrar"
              class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border border-[#E1E4F0] bg-white text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer"
            >
              <X class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[48px] focus-within:border-2 focus-within:border-[#23235B]">
            <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
            <input
              v-model="customerSearchText"
              type="text"
              placeholder="Buscar cliente... (ej: Juan, 8888-8888)"
              class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
              @input="onCustomerSearch"
              autofocus
            />
          </label>

          <div
            v-if="foundCustomers.length > 0"
            class="border border-[#EAECF5] rounded-[20px] overflow-hidden divide-y divide-[#EAECF5] max-h-[50vh] overflow-y-auto"
          >
            <button
              v-for="option in foundCustomers"
              :key="option.id || option.name"
              type="button"
              @click="selectCustomer(option)"
              class="w-full min-h-[44px] p-4 bg-white hover:bg-[#F3F5FA] border-0 text-left cursor-pointer flex items-center gap-3.5 transition-colors"
            >
              <div class="w-10 h-10 rounded-[12px] bg-[#E8EAF8] text-[#23235B] font-extrabold text-[14px] flex items-center justify-center shrink-0">
                {{ option.name.charAt(0).toUpperCase() }}
              </div>
              <div class="flex-1 min-w-0">
                <div class="font-extrabold text-[15px] text-[#14153A] truncate">
                  {{ option.name }}
                </div>
                <div class="text-[12px] text-[#54587A] flex flex-wrap gap-x-4 gap-y-0.5 mt-0.5">
                  <span v-if="option.phone" class="inline-flex items-center gap-1">
                    <Phone class="w-3 h-3 text-[#54587A]" aria-hidden="true" />
                    <span class="truncate">{{ option.phone }}</span>
                  </span>
                  <span v-if="option.email" class="inline-flex items-center gap-1">
                    <Mail class="w-3 h-3 text-[#54587A]" aria-hidden="true" />
                    <span class="truncate">{{ option.email }}</span>
                  </span>
                  <span v-if="option.ruc" class="inline-flex items-center gap-1">
                    <IdCard class="w-3 h-3 text-[#54587A]" aria-hidden="true" />
                    <span class="truncate">{{ option.ruc }}</span>
                  </span>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
            </button>
          </div>

          <!-- Empty States -->
          <div
            v-else-if="customerSearchText.length >= 2"
            class="py-10 flex flex-col items-center text-center gap-2"
          >
            <p class="m-0 text-[16px] font-extrabold text-[#14153A]">
              No encontramos coincidencias
            </p>
            <p class="m-0 text-[13px] text-[#54587A] mb-2">
              Intenta con otro nombre o crea uno nuevo
            </p>
            <button
              type="button"
              @click="openCreateModal"
              class="min-h-[44px] px-5 rounded-full border-0 bg-[#23235B] text-white font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
              <span>Crear nuevo cliente</span>
            </button>
          </div>

          <div
            v-else
            class="py-10 flex flex-col items-center text-center gap-1.5"
          >
            <p class="m-0 text-[15px] font-bold text-[#14153A]">
              Empieza a escribir
            </p>
            <p class="m-0 text-[13px] text-[#54587A]">
              Busca tus clientes rápidamente
            </p>
          </div>
        </div>
      </div>
    </Dialog>

    <!-- Modal de Creación -->
    <Dialog
      v-model:visible="showCreateModal"
      modal
      header="Nuevo cliente"
      class="w-full max-w-[92vw] md:max-w-lg gl-dialog"
    >
      <div class="flex flex-col gap-3.5 tabular-nums">
        <div class="flex flex-col gap-1.5">
          <label for="new_cust_name" class="text-[13px] font-bold text-[#14153A]">
            Nombre completo <span class="text-[#9B2C1F]">*</span>
          </label>
          <input
            id="new_cust_name"
            v-model="newCustomer.name"
            type="text"
            placeholder="Ej. Juan Pérez"
            autofocus
            class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="new_cust_id" class="text-[13px] font-bold text-[#14153A]">
              Cédula / RUC
            </label>
            <input
              id="new_cust_id"
              v-model="newCustomer.national_id"
              type="text"
              placeholder="Ej. 001-000000-0000A"
              class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="new_cust_phone" class="text-[13px] font-bold text-[#14153A]">
              Teléfono
            </label>
            <input
              id="new_cust_phone"
              v-model="newCustomer.phone"
              type="text"
              placeholder="Ej. 8888-8888"
              class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
            />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="new_cust_email" class="text-[13px] font-bold text-[#14153A]">
            Correo electrónico
          </label>
          <input
            id="new_cust_email"
            v-model="newCustomer.email"
            type="email"
            placeholder="cliente@email.com"
            class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="new_cust_address" class="text-[13px] font-bold text-[#14153A]">
            Dirección
          </label>
          <input
            id="new_cust_address"
            v-model="newCustomer.address"
            type="text"
            placeholder="Ej. Managua, Nicaragua"
            class="h-[46px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="showCreateModal = false"
            class="min-h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="handleCreateCustomer"
            :disabled="isCreating || !newCustomer.name"
            class="min-h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Loader2 v-if="isCreating" class="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Guardar cliente</span>
          </button>
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { ref, computed, watch } from "vue";
import { searchCustomers, createCustomer, validateCustomerContact } from "../../services/clientes";
import { showSuccess, showWarning, handleError } from "../../utils/errorHandler";
import Dialog from "primevue/dialog";
import AutoComplete from "primevue/autocomplete";
import {
  User,
  Users,
  Search,
  Plus,
  X,
  ChevronRight,
  Phone,
  Mail,
  IdCard,
  Loader2,
} from "lucide-vue-next";

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
  readOnly: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:modelValue", "select"]);

const internalCustomer = ref({ ...props.modelValue });
const showCustomerModal = ref(false);
const customerSearchText = ref("");
const foundCustomers = ref([]);

// New state for creation
const showCreateModal = ref(false);
const newCustomer = ref({ name: '', phone: '', email: '', national_id: '', address: '' });
const isCreating = ref(false);

watch(
  () => props.modelValue,
  (newVal) => {
    internalCustomer.value = { ...newVal };
  },
  { deep: true }
);

let customerSearchTimeout = null
const onCustomerSearch = () => {
  if (customerSearchTimeout) clearTimeout(customerSearchTimeout)
  customerSearchTimeout = setTimeout(async () => {
    if (customerSearchText.value.trim().length < 2) {
      foundCustomers.value = []
      return
    }
    try {
      foundCustomers.value = await searchCustomers(customerSearchText.value)
    } catch (e) {
      foundCustomers.value = []
    }
  }, 250)
};

const selectCustomer = (e) => {
  const c = e.value || e;
  if (!c) return;
  internalCustomer.value = {
    name: c.name,
    phone: c.phone || "",
    email: c.email || "",
  };
  emit("update:modelValue", internalCustomer.value);
  emit("select", c);
  showCustomerModal.value = false;
  customerSearchText.value = "";
  foundCustomers.value = [];
};

let autocompleteTimeout = null
const onCustomerSearchAutoComplete = (event) => {
  if (autocompleteTimeout) clearTimeout(autocompleteTimeout)
  autocompleteTimeout = setTimeout(async () => {
    if (!event.query || event.query.trim().length < 2) {
      foundCustomers.value = []
      return
    }
    try {
      foundCustomers.value = await searchCustomers(event.query)
    } catch (e) {
      foundCustomers.value = []
    }
  }, 250)
};

const onCustomerSelectAutoComplete = (event) => {
  const c = event.value;
  if (!c) return;
  internalCustomer.value = {
    name: c.name,
    phone: c.phone || "",
    email: c.email || "",
  };
  emit("update:modelValue", internalCustomer.value);
  emit("select", c);
};

const onNameInput = () => {
  if (typeof internalCustomer.value.name === 'object' && internalCustomer.value.name !== null) {
     internalCustomer.value.name = internalCustomer.value.name.name || "";
  }
  emit("update:modelValue", internalCustomer.value);
};

const inlineErrors = computed(() => validateCustomerContact(internalCustomer.value));

const onContactInput = () => {
  emit("update:modelValue", internalCustomer.value);
};

const openCreateModal = () => {
    newCustomer.value = { name: '', phone: '', email: '', national_id: '', address: '' };
    // Pre-fill name if searched
    if (customerSearchText.value) {
        newCustomer.value.name = customerSearchText.value;
    }
    showCreateModal.value = true;
};

const handleCreateCustomer = async () => {
    if (!newCustomer.value.name?.trim()) {
        showWarning('Ingresa el nombre del cliente');
        return;
    }
    const contactErrors = validateCustomerContact({
        phone: newCustomer.value.phone,
        email: newCustomer.value.email,
    });
    if (contactErrors.phone || contactErrors.email) {
        showWarning(contactErrors.phone || contactErrors.email);
        return;
    }

    try {
        isCreating.value = true;
        const created = await createCustomer(newCustomer.value);
        showSuccess('Cliente creado exitosamente');

        // Auto select
        selectCustomer(created);

        showCreateModal.value = false;
        showCustomerModal.value = false;
    } catch (err) {
        handleError(err);
    } finally {
        isCreating.value = false;
    }
};
</script>

<style scoped>
:deep(.gl-autocomplete-input) {
  height: 46px !important;
  padding: 0 14px !important;
  border-radius: 14px !important;
  border: 1px solid #E1E4F0 !important;
  background: #FFFFFF !important;
  font-size: 14px !important;
  font-weight: 600 !important;
  color: #14153A !important;
  box-shadow: none !important;
  width: 100%;
}

:deep(.gl-autocomplete-input:enabled:hover) {
  border-color: #C9CCEB !important;
}

:deep(.gl-autocomplete-input:enabled:focus) {
  border: 2px solid #23235B !important;
  box-shadow: none !important;
}

:deep(.gl-autocomplete-input:disabled) {
  background: #F3F5FA !important;
  color: #54587A !important;
  border-color: #E1E4F0 !important;
}
</style>
