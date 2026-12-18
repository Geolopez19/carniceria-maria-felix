<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Configuración
        </h1>
        <p class="text-[15px] text-[#54587A] m-0">
          Datos de tu negocio, comprobantes y preferencias generales.
        </p>
      </div>
    </div>

    <!-- Layout 2 columnas (Configuracion.html) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Navegación lateral de secciones -->
      <nav
        aria-label="Secciones de configuración"
        class="lg:col-span-3 bg-white border border-[#E1E4F0] rounded-[24px] p-2.5 flex flex-row lg:flex-col gap-1 overflow-x-auto"
      >
        <button
          type="button"
          :aria-current="activeTab === 'empresa' ? 'page' : 'false'"
          @click="activeTab = 'empresa'"
          class="min-h-[48px] px-4 rounded-[16px] border-0 font-bold text-[15px] text-left cursor-pointer inline-flex items-center gap-3 whitespace-nowrap transition-colors"
          :class="activeTab === 'empresa' ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:bg-[#F3F5FA]'"
        >
          <Building2 class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Empresa</span>
        </button>

        <button
          type="button"
          :aria-current="activeTab === 'preferencias' ? 'page' : 'false'"
          @click="activeTab = 'preferencias'"
          class="min-h-[48px] px-4 rounded-[16px] border-0 font-bold text-[15px] text-left cursor-pointer inline-flex items-center gap-3 whitespace-nowrap transition-colors"
          :class="activeTab === 'preferencias' ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:bg-[#F3F5FA]'"
        >
          <SlidersHorizontal class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Preferencias</span>
        </button>

        <template v-if="companyStore.isAdmin">
          <div class="hidden lg:block h-px bg-[#EAECF5] my-1.5 mx-2"></div>
          <router-link
            to="/usuarios"
            class="min-h-[48px] px-3.5 py-2.5 rounded-[16px] font-bold text-[14px] text-[#43476B] hover:bg-[#F3F5FA] no-underline inline-flex items-center justify-between gap-2 whitespace-nowrap lg:whitespace-normal transition-colors"
          >
            <span class="inline-flex items-center gap-2.5 min-w-0">
              <Users class="w-4 h-4 shrink-0" aria-hidden="true" />
              <span class="leading-snug">Usuarios y permisos</span>
            </span>
            <ChevronRight class="w-4 h-4 text-[#54587A] hidden lg:block shrink-0" aria-hidden="true" />
          </router-link>
        </template>
      </nav>

      <!-- Panel derecho -->
      <div class="lg:col-span-9 flex flex-col gap-5">
        <!-- Pestaña: Empresa -->
        <section
          v-show="activeTab === 'empresa'"
          class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 sm:p-7 flex flex-col gap-5"
        >
          <div v-if="initialLoading" class="flex flex-col gap-5">
            <div class="flex items-center gap-4">
              <span class="gl-sk w-20 h-20 rounded-[24px] shrink-0"></span>
              <div class="flex flex-col gap-2">
                <span class="gl-sk h-5 w-44"></span>
                <span class="gl-sk h-4 w-60"></span>
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2"><span class="gl-sk h-4 w-32"></span><span class="gl-sk h-12 w-full rounded-[16px]"></span></div>
              <div class="flex flex-col gap-2"><span class="gl-sk h-4 w-28"></span><span class="gl-sk h-12 w-full rounded-[16px]"></span></div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="flex flex-col gap-2"><span class="gl-sk h-4 w-24"></span><span class="gl-sk h-12 w-full rounded-[16px]"></span></div>
              <div class="flex flex-col gap-2"><span class="gl-sk h-4 w-32"></span><span class="gl-sk h-12 w-full rounded-[16px]"></span></div>
              <div class="flex flex-col gap-2"><span class="gl-sk h-4 w-24"></span><span class="gl-sk h-12 w-full rounded-[16px]"></span></div>
            </div>
          </div>

          <template v-else>
            <!-- Cabecera visual del negocio -->
            <div class="flex flex-wrap items-center gap-4 pb-5 border-b border-[#EAECF5]">
              <div class="w-20 h-20 rounded-[22px] bg-[#E8EAF8] text-[#23235B] flex items-center justify-center overflow-hidden border border-[#E1E4F0] shrink-0 p-2">
                <img
                  v-if="store.settings.logo"
                  :src="store.settings.logo"
                  :alt="form.name || 'Logo del negocio'"
                  class="w-full h-full object-contain"
                />
                <span v-else class="text-[24px] font-extrabold">{{ businessInitials }}</span>
              </div>
              <div class="flex flex-col gap-1 min-w-0">
                <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A] truncate">
                  {{ form.name || 'Tu negocio' }}
                </h2>
                <span class="text-[14px] text-[#54587A]">
                  Esta información aparece en tus facturas, tickets y reportes.
                </span>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 gl-fade-in">
              <div class="flex flex-col gap-1.5">
                <label for="cf_name" class="text-[14px] font-bold text-[#14153A]">Nombre comercial</label>
                <input
                  id="cf_name"
                  v-model="form.name"
                  type="text"
                  placeholder="Ej. Carnicería María Félix"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cf_ruc" class="text-[14px] font-bold text-[#14153A]">Número RUC / ID fiscal</label>
                <input
                  id="cf_ruc"
                  v-model="form.ruc"
                  type="text"
                  placeholder="Ej. J0310000000000"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] font-mono text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 gl-fade-in">
              <div class="flex flex-col gap-1.5">
                <label for="cf_phone" class="text-[14px] font-bold text-[#14153A]">Teléfono</label>
                <input
                  id="cf_phone"
                  v-model="form.phone"
                  type="text"
                  placeholder="+505 0000-0000"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cf_email" class="text-[14px] font-bold text-[#14153A]">Correo electrónico</label>
                <input
                  id="cf_email"
                  v-model="form.email"
                  type="email"
                  placeholder="contacto@tuempresa.com"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cf_web" class="text-[14px] font-bold text-[#14153A]">Sitio web</label>
                <div class="flex items-center h-[52px] rounded-[16px] border border-[#E1E4F0] bg-white overflow-hidden focus-within:border-2 focus-within:border-[#23235B]">
                  <span class="px-3.5 h-full bg-[#F3F5FA] border-r border-[#E1E4F0] text-[13px] font-bold text-[#54587A] flex items-center shrink-0">
                    https://
                  </span>
                  <input
                    id="cf_web"
                    v-model="form.website"
                    type="text"
                    placeholder="tuempresa.com"
                    class="flex-1 min-w-0 px-3.5 h-full border-0 outline-none bg-transparent text-[15px] text-[#14153A]"
                  />
                </div>
              </div>
            </div>

            <div class="flex flex-col gap-1.5 gl-fade-in">
              <label for="cf_addr" class="text-[14px] font-bold text-[#14153A]">Dirección</label>
              <textarea
                id="cf_addr"
                v-model="form.address"
                rows="2"
                placeholder="Dirección completa del local que aparece en tus facturas..."
                class="p-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] resize-none"
              ></textarea>
            </div>
          </template>
        </section>

        <!-- Pestaña: Preferencias -->
        <section
          v-show="activeTab === 'preferencias'"
          class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 sm:p-7 flex flex-col gap-5"
        >
          <h2 class="m-0 text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">Formato y moneda</h2>

          <div v-if="initialLoading" class="flex flex-col gap-4">
            <span class="gl-sk h-4 w-32"></span>
            <span class="gl-sk h-12 w-full rounded-[16px]"></span>
          </div>

          <template v-else>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 gl-fade-in">
              <div class="flex flex-col gap-1.5">
                <label for="cf_currency" class="text-[14px] font-bold text-[#14153A]">Símbolo de moneda principal</label>
                <input
                  id="cf_currency"
                  v-model="form.currency"
                  type="text"
                  placeholder="Ej. C$"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] font-extrabold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
                <span class="text-[12px] text-[#54587A]">Se utiliza en facturas impresas, tickets y reportes financieros.</span>
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cf_stock_umbral" class="text-[14px] font-bold text-[#14153A]">Umbral de stock bajo</label>
                <input
                  id="cf_stock_umbral"
                  v-model.number="form.stockBajoUmbral"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="10"
                  class="h-[52px] px-4 rounded-[16px] border border-[#E1E4F0] bg-white text-[15px] font-extrabold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
                />
                <span class="text-[12px] text-[#54587A]">Cantidad máxima (mayor a 0) para alertar stock bajo en Inicio, Inventario y Reportes.</span>
              </div>
            </div>

            <div class="flex flex-col gap-3 pt-2 border-t border-[#EAECF5]">
              <div class="flex items-center justify-between gap-4">
                <div>
                  <span class="text-[14px] font-bold text-[#14153A] block">Cobrar IVA (15%) en ventas</span>
                  <span class="text-[12px] text-[#54587A]">Si está apagado, todas las ventas quedan exentas (0%). Compras conserva IVA de proveedores.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="form.cobraIva"
                  aria-label="Cobrar IVA en ventas"
                  @click="form.cobraIva = !form.cobraIva"
                  class="w-[56px] h-[32px] rounded-full border-0 relative cursor-pointer transition-colors shrink-0"
                  :style="{ backgroundColor: form.cobraIva ? '#23235B' : '#C9CCEB' }"
                >
                  <span
                    class="absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all"
                    :style="{ left: form.cobraIva ? '28px' : '4px' }"
                  ></span>
                </button>
              </div>

              <div class="flex items-center justify-between gap-4 pt-3 border-t border-[#EAECF5]">
                <div>
                  <span class="text-[14px] font-bold text-[#14153A] block">Imprimir ticket automáticamente al facturar</span>
                  <span class="text-[12px] text-[#54587A]">Si está apagado, tras facturar podrás elegir imprimir ticket o factura manualmente.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="form.autoPrintInvoice"
                  aria-label="Imprimir ticket automáticamente al facturar"
                  @click="form.autoPrintInvoice = !form.autoPrintInvoice"
                  class="w-[56px] h-[32px] rounded-full border-0 relative cursor-pointer transition-colors shrink-0"
                  :style="{ backgroundColor: form.autoPrintInvoice ? '#23235B' : '#C9CCEB' }"
                >
                  <span
                    class="absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all"
                    :style="{ left: form.autoPrintInvoice ? '28px' : '4px' }"
                  ></span>
                </button>
              </div>
            </div>

            <div class="bg-[#E8EAF8] border border-[#C9CCEB] rounded-[20px] p-5 flex items-start gap-3.5">
              <div class="w-10 h-10 rounded-[12px] bg-white text-[#23235B] flex items-center justify-center shrink-0">
                <Info class="w-5 h-5" aria-hidden="true" />
              </div>
              <div class="flex flex-col gap-1">
                <h3 class="m-0 text-[15px] font-extrabold text-[#23235B]">Uso en documentos</h3>
                <p class="m-0 text-[13.5px] text-[#43476B] leading-relaxed">
                  Los cambios guardados aquí se aplican automáticamente en el encabezado de facturas impresas, comprobantes en PDF y reportes generados por el sistema.
                </p>
              </div>
            </div>
          </template>
        </section>

        <!-- Barra de guardado GL (Descartar + Único botón menta) -->
        <div class="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            @click="discardChanges"
            :disabled="initialLoading || store.isLoading"
            class="h-[50px] px-6 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[15px] cursor-pointer hover:bg-[#F3F5FA] disabled:opacity-50"
          >
            Descartar
          </button>

          <button
            type="button"
            @click="saveChanges"
            :disabled="initialLoading || store.isLoading"
            class="h-[50px] px-7 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
          >
            <i v-if="store.isLoading" class="pi pi-spin pi-spinner text-sm" aria-hidden="true"></i>
            <Save v-else class="w-4 h-4" aria-hidden="true" />
            <span>Guardar cambios</span>
          </button>
        </div>
      </div>
    </div>

    <Toast />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useBusinessStore } from '../stores/businessStore'
import { useCompanyStore } from '../stores/companyStore'
import { useToast } from 'primevue/usetoast'
import Toast from 'primevue/toast'
import { Building2, SlidersHorizontal, Users, ChevronRight, Info, Save } from 'lucide-vue-next'

const store = useBusinessStore()
const companyStore = useCompanyStore()
const toast = useToast()
const initialLoading = ref(true)
const activeTab = ref('empresa')

const form = ref({
  name: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  ruc: '',
  currency: '',
  cobraIva: false,
  stockBajoUmbral: 10,
  autoPrintInvoice: false
})

const businessInitials = computed(() => {
  const parts = String(form.value.name || 'GL').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
})

onMounted(async () => {
  try {
    await store.fetchSettings()
    Object.assign(form.value, store.settings)
  } finally {
    initialLoading.value = false
  }
})

const discardChanges = () => {
  Object.assign(form.value, store.settings)
}

const saveChanges = async () => {
  try {
    await store.saveSettings(form.value)
    toast.add({ severity: 'success', summary: 'Guardado', detail: 'Información de la empresa actualizada correctamente', life: 3000 })
  } catch (error) {
    console.error(error)
    toast.add({ severity: 'error', summary: 'Error', detail: 'No se pudieron guardar los cambios. Verifica tu conexión.', life: 3000 })
  }
}
</script>
