<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Encabezado GL Solutions · Noche y Menta -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
          Clientes
        </h1>
        <p class="text-[15px] text-[#54587A] m-0 flex items-center gap-2">
          <span v-if="totalCustomersLoading" class="gl-sk h-4 w-40 inline-block"></span>
          <span v-else>{{ totalCustomers }} {{ totalCustomers === 1 ? 'cliente registrado' : 'clientes registrados' }} · Directorio y contacto.</span>
        </p>
      </div>

      <!-- Único botón menta de la pantalla -->
      <button
        type="button"
        @click="openModal('crear')"
        class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 w-full sm:w-auto"
      >
        <UserPlus class="w-[18px] h-[18px]" stroke-width="2.5" aria-hidden="true" />
        <span>Nuevo cliente</span>
      </button>
    </div>

    <QueryBanner
      v-if="isError || isRefreshing"
      :is-error="isError"
      :is-refreshing="isRefreshing"
      error-message="No pudimos cargar los clientes."
      @retry="customersQuery.refetch()"
    />

    <!-- Contenedor principal -->
    <section class="bg-white border border-[#E1E4F0] rounded-[28px] overflow-hidden">
      <!-- Barra de búsqueda y conteo -->
      <div class="px-5 py-4 border-b border-[#EAECF5] flex flex-wrap items-center justify-between gap-3">
        <label class="flex items-center gap-2.5 bg-[#F3F5FA] border border-[#E1E4F0] rounded-full px-4 h-[46px] w-full sm:w-96">
          <Search class="w-4 h-4 text-[#54587A] shrink-0" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Buscar por nombre, teléfono, correo o cédula..."
            aria-label="Buscar clientes"
            class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[14px] text-[#14153A]"
          />
          <button
            v-if="searchInput"
            type="button"
            @click="searchInput = ''"
            aria-label="Limpiar búsqueda"
            class="border-0 bg-transparent p-0 text-[#54587A] hover:text-[#14153A] cursor-pointer flex items-center"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </label>

        <span
          v-if="!isInitialLoading"
          class="px-3.5 py-1.5 rounded-full bg-[#E8EAF8] text-[#23235B] text-[13px] font-bold"
        >
          {{ totalRecords }} {{ totalRecords === 1 ? 'resultado' : 'resultados' }}
        </span>
      </div>

      <!-- Skeleton -->
      <div v-if="isInitialLoading" class="p-4">
        <TableSkeleton :rows="8" :columns="5" />
      </div>

      <template v-else>
        <!-- Vista móvil -->
        <div class="md:hidden p-4 flex flex-col gap-3 gl-fade-in">
          <div v-if="customers.length === 0" class="py-10 text-center text-[14px] text-[#54587A]">
            No hay clientes registrados o no coinciden con la búsqueda.
          </div>

          <article
            v-for="(c, idx) in customers"
            :key="c.id"
            class="bg-white border border-[#E1E4F0] rounded-[20px] p-4 flex items-center gap-3.5"
          >
            <div
              class="w-11 h-11 rounded-full font-extrabold text-[14px] flex items-center justify-center shrink-0"
              :style="avatarStyle(idx)"
            >
              {{ getInitials(c.name) }}
            </div>

            <div class="flex-1 min-w-0 flex flex-col gap-0.5">
              <span class="text-[15px] font-extrabold text-[#14153A] truncate">{{ c.name }}</span>
              <span class="text-[12px] text-[#54587A] truncate">
                <template v-if="c.phone">{{ c.phone }}</template>
                <template v-if="c.phone && c.email"> · </template>
                <template v-if="c.email">{{ c.email }}</template>
                <template v-if="!c.phone && !c.email">{{ c.national_id || 'Sin datos de contacto' }}</template>
              </span>
              <span v-if="c.address" class="text-[11px] text-[#54587A] truncate">{{ c.address }}</span>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                @click="openModal('editar', c)"
                aria-label="Editar cliente"
                class="w-10 h-10 rounded-full border-0 bg-[#F3F5FA] hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
              >
                <Pencil class="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                @click="confirmDelete(c)"
                aria-label="Eliminar cliente"
                class="w-10 h-10 rounded-full border-0 bg-[#FDE9E3]/70 hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer"
              >
                <Trash2 class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </article>

          <!-- Paginación móvil -->
          <div v-if="totalRecords > rowsPerPage" class="flex items-center justify-between pt-2 text-[13px] text-[#54587A]">
            <span>Página {{ currentPage + 1 }} de {{ totalPages }}</span>
            <div class="flex gap-2">
              <button
                type="button"
                :disabled="currentPage === 0"
                @click="currentPage--"
                class="h-[40px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[13px] cursor-pointer disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                type="button"
                :disabled="currentPage + 1 >= totalPages"
                @click="currentPage++"
                class="h-[40px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[13px] cursor-pointer disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>

        <!-- Vista escritorio -->
        <div class="hidden md:block">
          <DataTable
            :value="customers"
            :loading="false"
            lazy
            paginator
            :rows="rowsPerPage"
            :first="currentPage * rowsPerPage"
            :totalRecords="totalRecords"
            :rowsPerPageOptions="[10, 20, 50]"
            @page="onPage"
            stripedRows
            class="gl-table gl-fade-in"
          >
            <template #empty>
              <div class="py-10 text-center text-[14px] text-[#54587A]">
                No hay clientes registrados o no coinciden con la búsqueda.
              </div>
            </template>

            <Column field="name" header="Cliente" style="min-width: 220px">
              <template #body="{ data, index }">
                <div class="flex items-center gap-3 min-w-0">
                  <div
                    class="w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-[13px] shrink-0"
                    :style="avatarStyle(index)"
                  >
                    {{ getInitials(data.name) }}
                  </div>
                  <div class="min-w-0 flex flex-col">
                    <span class="font-extrabold text-[14px] text-[#14153A] truncate">{{ data.name }}</span>
                    <span v-if="data.national_id" class="text-[12px] font-mono text-[#54587A] truncate">{{ data.national_id }}</span>
                  </div>
                </div>
              </template>
            </Column>

            <Column field="phone" header="Contacto" style="min-width: 200px">
              <template #body="{ data }">
                <div class="flex flex-col gap-1">
                  <span v-if="data.phone" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14153A]">
                    <Phone class="w-3.5 h-3.5 text-[#23235B] shrink-0" aria-hidden="true" />
                    <span>{{ data.phone }}</span>
                  </span>
                  <span v-if="data.email" class="inline-flex items-center gap-1.5 text-[12.5px] text-[#54587A] truncate">
                    <Mail class="w-3.5 h-3.5 text-[#54587A] shrink-0" aria-hidden="true" />
                    <span class="truncate">{{ data.email }}</span>
                  </span>
                  <span v-if="!data.phone && !data.email" class="text-[12px] text-[#54587A]">Sin contacto</span>
                </div>
              </template>
            </Column>

            <Column field="address" header="Dirección" style="min-width: 180px">
              <template #body="{ data }">
                <span class="text-[13.5px] text-[#43476B] truncate max-w-[230px] block" :title="data.address">
                  {{ data.address || '—' }}
                </span>
              </template>
            </Column>

            <Column field="created_at" header="Registrado" style="width: 140px">
              <template #body="{ data }">
                <span class="text-[13px] font-semibold text-[#54587A]">
                  {{ formatShortDate(data.created_at) }}
                </span>
              </template>
            </Column>

            <Column header="Acciones" headerClass="text-center" bodyClass="text-center" style="width: 112px">
              <template #body="{ data }">
                <div class="flex gap-1 justify-center">
                  <button
                    type="button"
                    @click="openModal('editar', data)"
                    aria-label="Editar cliente"
                    title="Editar"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#E8EAF8] text-[#23235B] flex items-center justify-center cursor-pointer"
                  >
                    <Pencil class="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    @click="confirmDelete(data)"
                    aria-label="Eliminar cliente"
                    title="Eliminar"
                    class="w-9 h-9 rounded-full border-0 bg-transparent hover:bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </section>

    <!-- Modal Cliente -->
    <ClientModal
      v-model:visible="modal.visible"
      :customer="modal.customer"
      @saved="loadCustomers"
    />

    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import { listCustomers, deleteCustomer, getTotalCustomersCount } from '../services/clientes'
import { useCompanyStore } from '../stores/companyStore'
import { resolveQueryState } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'
import TableSkeleton from '../components/common/TableSkeleton.vue'
import { handleError, showSuccess } from '../utils/errorHandler'
import { useConfirm } from 'primevue/useconfirm'
import { UserPlus, Search, X, Pencil, Trash2, Phone, Mail } from 'lucide-vue-next'

import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import ConfirmDialog from 'primevue/confirmdialog'
import ClientModal from '../components/clients/ClientModal.vue'

const companyStore = useCompanyStore()
const queryClient = useQueryClient()
const confirm = useConfirm()

const modal = ref({ visible: false, customer: null })
const searchInput = ref('')
const debouncedSearch = ref('')
const currentPage = ref(0)
const rowsPerPage = ref(10)

let searchTimer = null
watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
    currentPage.value = 0
  }, 300)
})

const totalCustomersQuery = useQuery({
  queryKey: ['customers-total', computed(() => companyStore.activeCompanyId)],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => getTotalCustomersCount(signal)
})
const { isInitialLoading: totalCustomersLoading } = resolveQueryState(totalCustomersQuery, { isEmpty: () => false })
const totalCustomers = computed(() => totalCustomersQuery.data.value ?? totalRecords.value)

const customersQuery = useQuery({
  queryKey: ['customers', computed(() => companyStore.activeCompanyId), debouncedSearch, currentPage, rowsPerPage],
  placeholderData: keepPreviousData,
  queryFn: ({ signal }) => listCustomers({
    search: debouncedSearch.value,
    limit: rowsPerPage.value,
    offset: currentPage.value * rowsPerPage.value,
    withCount: true,
    signal
  })
})
const { data: customersRes } = customersQuery
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(customersQuery, { isEmpty: (d) => !d?.data?.length })

const customers = computed(() => customersRes.value?.data || [])
const totalRecords = computed(() => customersRes.value?.total || 0)
const totalPages = computed(() => Math.max(1, Math.ceil(totalRecords.value / rowsPerPage.value)))

// Pares de colores de avatar según sistema GL Solutions · Noche y Menta
const AVATAR_PALETTES = [
  { backgroundColor: '#F4B740', color: '#3A2A00' },
  { backgroundColor: '#B8E0C8', color: '#0F4A30' },
  { backgroundColor: '#C9C6F7', color: '#2A2370' },
  { backgroundColor: '#F7C6D6', color: '#6B1235' },
  { backgroundColor: '#BFE0F7', color: '#0E3F66' }
]
const avatarStyle = (idx) => AVATAR_PALETTES[idx % AVATAR_PALETTES.length]

const getInitials = (name) => {
  const parts = String(name || 'C').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const formatShortDate = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })
}

const onPage = (event) => {
  currentPage.value = event.page
  rowsPerPage.value = event.rows
}

const loadCustomers = () => {
  queryClient.invalidateQueries({ queryKey: ['customers'] })
  queryClient.invalidateQueries({ queryKey: ['customers-total'] })
}

const openModal = (mode, customer = null) => {
  modal.value = {
    visible: true,
    customer: mode === 'editar' ? { ...customer } : null
  }
}

const confirmDelete = (customer) => {
  confirm.require({
    message: `¿Estás seguro de eliminar a ${customer.name}? Esta acción no se puede deshacer.`,
    header: 'Eliminar cliente',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Sí, eliminar',
    rejectLabel: 'Cancelar',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await deleteCustomer(customer.id)
        showSuccess('Cliente eliminado correctamente')
        loadCustomers()
      } catch (err) {
        handleError(err)
      }
    }
  })
}
</script>
