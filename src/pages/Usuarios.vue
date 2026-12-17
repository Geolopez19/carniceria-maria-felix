<template>
  <div class="max-w-7xl mx-auto flex flex-col gap-6 tabular-nums">
    <!-- Carga de autorización -->
    <div v-if="checkingAuth" class="flex flex-col gap-6">
      <div class="flex justify-between items-center">
        <div class="flex flex-col gap-2">
          <span class="gl-sk h-8 w-44"></span>
          <span class="gl-sk h-4 w-64"></span>
        </div>
        <span class="gl-sk h-12 w-40 rounded-full"></span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-for="i in 3" :key="i" class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 h-48 flex flex-col gap-4">
          <span class="gl-sk h-14 w-14 rounded-full"></span>
          <span class="gl-sk h-5 w-40"></span>
          <span class="gl-sk h-10 w-full rounded-full"></span>
        </div>
      </div>
    </div>

    <!-- Acceso restringido -->
    <div v-else-if="!isAdmin" class="flex items-center justify-center py-16">
      <div class="text-center p-8 bg-white rounded-[28px] border border-[#E1E4F0] max-w-md flex flex-col items-center gap-3">
        <div class="w-16 h-16 rounded-[20px] bg-[#FDE9E3] text-[#9B2C1F] flex items-center justify-center">
          <Lock class="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 class="m-0 text-[22px] font-extrabold text-[#14153A]">Acceso restringido</h2>
        <p class="m-0 text-[14px] text-[#54587A]">Solo los administradores pueden gestionar los usuarios del sistema.</p>
        <button
          type="button"
          @click="$router.push('/inventario')"
          class="mt-2 h-[46px] px-6 rounded-full border-0 bg-[#23235B] text-white font-bold text-[14px] cursor-pointer"
        >
          Ir al inventario
        </button>
      </div>
    </div>

    <div v-else class="flex flex-col gap-6">
      <!-- Encabezado GL Solutions · Noche y Menta -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-col gap-0.5">
          <h1 class="text-[28px] md:text-[32px] font-extrabold tracking-[-0.03em] text-[#14153A] m-0">
            Usuarios
          </h1>
          <p class="text-[15px] text-[#54587A] m-0 flex items-center gap-2">
            <span v-if="isInitialLoading" class="gl-sk h-4 w-48 inline-block"></span>
            <span v-else>{{ (users || []).length }} {{ (users || []).length === 1 ? 'persona registrada' : 'personas registradas' }} · Accesos y roles.</span>
          </p>
        </div>

        <!-- Único botón menta de la pantalla -->
        <button
          type="button"
          @click="openModal('crear')"
          class="h-[50px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90 w-full sm:w-auto"
        >
          <UserPlus class="w-[18px] h-[18px]" stroke-width="2.5" aria-hidden="true" />
          <span>Nuevo usuario</span>
        </button>
      </div>

      <!-- Filtros píldora por rol -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filtrar usuarios por rol" class="inline-flex flex-wrap items-center p-1 bg-white border border-[#E1E4F0] rounded-full gap-1">
          <button
            v-for="opt in rolFilterPills"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="rolFilter === opt.value"
            @click="rolFilter = opt.value"
            class="h-[40px] px-4 rounded-full border-0 text-[13px] font-bold cursor-pointer transition-colors"
            :class="rolFilter === opt.value ? 'bg-[#23235B] text-white' : 'bg-transparent text-[#43476B] hover:text-[#14153A]'"
          >
            {{ opt.label }}
          </button>
        </div>

        <QueryBanner v-if="isRefreshing" :is-refreshing="true" />
      </div>

      <QueryBanner
        v-if="isError"
        :is-error="true"
        error-message="No pudimos cargar la lista de usuarios."
        @retry="usersQuery.refetch()"
      />

      <!-- Skeleton de tarjetas (Usuarios.html) -->
      <div v-if="isInitialLoading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-for="i in 6" :key="i" class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4">
          <div class="flex items-center gap-3.5">
            <span class="gl-sk w-14 h-14 rounded-full shrink-0"></span>
            <div class="flex-1 flex flex-col gap-2">
              <span class="gl-sk h-5 w-36"></span>
              <span class="gl-sk h-3.5 w-48"></span>
            </div>
          </div>
          <div class="flex justify-between">
            <span class="gl-sk h-7 w-28 rounded-full"></span>
            <span class="gl-sk h-7 w-20 rounded-full"></span>
          </div>
          <span class="gl-sk h-11 w-full rounded-full"></span>
        </div>
      </div>

      <!-- Estado vacío -->
      <div
        v-else-if="filteredUsers.length === 0"
        class="bg-white border border-[#E1E4F0] rounded-[28px] p-12 text-center text-[15px] text-[#54587A]"
      >
        No hay usuarios que coincidan con este filtro.
      </div>

      <!-- Cuadrícula de tarjetas GL (estilo Usuarios.html) -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 gl-fade-in">
        <article
          v-for="(u, idx) in filteredUsers"
          :key="u.id"
          class="bg-white border border-[#E1E4F0] rounded-[28px] p-6 flex flex-col gap-4 justify-between"
        >
          <div class="flex items-center gap-3.5">
            <div class="relative shrink-0 w-14 h-14">
              <div
                class="w-14 h-14 rounded-full flex items-center justify-center font-extrabold text-[18px]"
                :style="avatarStyle(idx)"
              >
                {{ getInitials(u.nombre) }}
              </div>
              <span
                class="absolute right-0 bottom-0 w-3.5 h-3.5 rounded-full border-[3px] border-white"
                :class="u.activo ? 'bg-[#17714A]' : 'bg-[#B4B8CC]'"
                :title="u.activo ? 'Usuario activo' : 'Usuario inactivo'"
              ></span>
            </div>
            <div class="flex-1 min-w-0 flex flex-col gap-0.5">
              <span class="text-[17px] font-extrabold text-[#14153A] truncate">{{ u.nombre }}</span>
              <span class="text-[13px] text-[#54587A] truncate">{{ u.email }}</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <span
              class="px-3.5 py-1.5 rounded-full text-[12px] font-extrabold"
              :class="u.rol === 'admin' ? 'bg-[#E8EAF8] text-[#23235B]' : 'bg-[#F3F5FA] text-[#43476B]'"
            >
              {{ u.rol === 'admin' ? 'Administrador' : 'Colaborador' }}
            </span>

            <div class="flex items-center gap-2">
              <span
                class="px-3 py-1 rounded-full text-[11px] font-extrabold"
                :class="u.activo ? 'bg-[#E3F6EC] text-[#17714A]' : 'bg-[#FDE9E3] text-[#9B2C1F]'"
              >
                {{ u.activo ? 'Activo' : 'Inactivo' }}
              </span>
              <span class="text-[12px] text-[#54587A]">{{ formatShortDate(u.created_at) }}</span>
            </div>
          </div>

          <!-- Empresas autorizadas -->
          <div class="flex flex-wrap items-center gap-1.5">
            <span
              v-for="comp in getUserCompanies(u)"
              :key="comp.id"
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#F3F5FA] border border-[#E1E4F0] text-[#43476B]"
            >
              <Building2 class="w-3 h-3 text-[#23235B]" aria-hidden="true" />
              <span>{{ comp.id === 'mototech' ? 'MotoTech' : 'Carnicería' }}</span>
            </span>
          </div>

          <div class="flex items-center gap-2 pt-1 border-t border-[#EAECF5]">
            <button
              type="button"
              @click="openModal('editar', u)"
              class="flex-1 h-[44px] px-4 rounded-full border border-[#E1E4F0] bg-white text-[#14153A] font-bold text-[13px] cursor-pointer inline-flex items-center justify-center gap-1.5 hover:bg-[#F3F5FA]"
            >
              <Pencil class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Editar</span>
            </button>

            <button
              type="button"
              @click="toggleStatus(u)"
              :title="u.activo ? 'Desactivar usuario' : 'Activar usuario'"
              :aria-label="u.activo ? 'Desactivar usuario' : 'Activar usuario'"
              class="w-11 h-11 rounded-full border border-[#E1E4F0] bg-white cursor-pointer flex items-center justify-center shrink-0"
              :class="u.activo ? 'text-[#8A4B00] hover:bg-[#FFF1E0]' : 'text-[#17714A] hover:bg-[#E3F6EC]'"
            >
              <UserMinus v-if="u.activo" class="w-4 h-4" aria-hidden="true" />
              <UserCheck v-else class="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              @click="confirmDelete(u)"
              title="Eliminar usuario"
              aria-label="Eliminar usuario"
              class="w-11 h-11 rounded-full border-0 bg-[#FDE9E3]/70 hover:bg-[#FDE9E3] text-[#9B2C1F] cursor-pointer flex items-center justify-center shrink-0"
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>
    </div>

    <!-- Modal Formulario Usuario GL -->
    <Dialog
      v-model:visible="modal.visible"
      :header="modal.modo === 'crear' ? 'Nuevo usuario' : 'Editar usuario'"
      modal
      class="w-full max-w-[92vw] md:max-w-md gl-dialog"
    >
      <div class="flex flex-col gap-4 tabular-nums">
        <div class="flex flex-col gap-1.5">
          <label for="usr_nombre" class="text-[14px] font-bold text-[#14153A]">Nombre completo *</label>
          <input
            id="usr_nombre"
            v-model="formData.nombre"
            type="text"
            placeholder="Nombre completo"
            class="h-[48px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] font-semibold text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="usr_email" class="text-[14px] font-bold text-[#14153A]">Correo electrónico *</label>
          <input
            id="usr_email"
            v-model="formData.email"
            type="email"
            placeholder="usuario@ejemplo.com"
            :disabled="modal.modo === 'editar'"
            class="h-[48px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B] disabled:bg-[#F3F5FA] disabled:text-[#54587A]"
          />
        </div>

        <div v-if="modal.modo === 'crear'" class="flex flex-col gap-1.5">
          <label for="usr_pass" class="text-[14px] font-bold text-[#14153A]">Contraseña *</label>
          <input
            id="usr_pass"
            v-model="formData.password"
            type="password"
            placeholder="••••••••"
            class="h-[48px] px-3.5 rounded-[14px] border border-[#E1E4F0] bg-white text-[14px] text-[#14153A] outline-none focus:border-2 focus:border-[#23235B]"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="usr_rol" class="text-[14px] font-bold text-[#14153A]">Rol</label>
          <Select
            id="usr_rol"
            v-model="formData.rol"
            :options="rolOptions.filter(o => o.value !== 'all')"
            optionLabel="label"
            optionValue="value"
            class="w-full gl-select"
          />
        </div>

        <div class="flex flex-col gap-2">
          <div>
            <span class="text-[14px] font-bold text-[#14153A] block">Empresas autorizadas *</span>
            <span class="text-[12px] text-[#54587A]">Define a qué negocios puede ingresar este usuario.</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              v-for="comp in COMPANIES"
              :key="comp.id"
              type="button"
              :aria-pressed="isCompanySelected(comp.id)"
              @click="toggleCompany(comp.id)"
              class="min-h-[46px] px-3.5 py-2.5 rounded-[14px] border text-[13px] font-bold cursor-pointer transition-colors inline-flex items-center justify-between gap-2 text-left"
              :class="isCompanySelected(comp.id)
                ? 'bg-[#23235B] border-[#23235B] text-white'
                : 'bg-white border-[#E1E4F0] text-[#43476B] hover:bg-[#F3F5FA]'"
            >
              <span class="truncate">{{ comp.name }}</span>
              <Check v-if="isCompanySelected(comp.id)" class="w-4 h-4 shrink-0 text-[#7FD8BE]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div v-if="modal.modo === 'editar'" class="flex flex-col gap-2.5 p-4 bg-[#E8EAF8] rounded-[18px] border border-[#C9CCEB]">
          <span class="text-[12px] font-extrabold uppercase tracking-[0.06em] text-[#23235B]">Seguridad</span>
          <button
            type="button"
            @click="sendRecoveryEmail"
            :disabled="isSendingRecovery"
            class="h-[44px] px-4 rounded-full border border-[#C9CCEB] bg-white text-[#23235B] font-bold text-[13px] cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[#F3F5FA] disabled:opacity-60"
          >
            <i v-if="isSendingRecovery" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <Mail v-else class="w-4 h-4" aria-hidden="true" />
            <span>Enviar correo de recuperación</span>
          </button>
          <span class="text-[12px] text-[#43476B] leading-snug">
            Envía un enlace al usuario para que restablezca su contraseña.
          </span>
        </div>

        <!-- Interruptor GL 56x32 -->
        <div class="flex items-center justify-between gap-3 pt-2 border-t border-[#EAECF5]">
          <div>
            <span class="text-[14px] font-bold text-[#14153A] block">Usuario activo</span>
            <span class="text-[12px] text-[#54587A]">Permite iniciar sesión en el sistema</span>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="formData.activo"
            aria-label="Usuario activo"
            @click="formData.activo = !formData.activo"
            class="w-[56px] h-[32px] rounded-full border-0 relative cursor-pointer transition-colors shrink-0"
            :style="{ backgroundColor: formData.activo ? '#23235B' : '#C9CCEB' }"
          >
            <span
              class="absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all"
              :style="{ left: formData.activo ? '28px' : '4px' }"
            ></span>
          </button>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2.5 w-full">
          <button
            type="button"
            @click="modal.visible = false"
            class="h-[46px] px-5 rounded-full border border-[#E1E4F0] bg-white text-[#43476B] font-bold text-[14px] cursor-pointer hover:bg-[#F3F5FA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="isSaving"
            @click="saveUser"
            class="h-[46px] px-6 rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[14px] cursor-pointer inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60"
          >
            <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs" aria-hidden="true"></i>
            <span>Guardar</span>
          </button>
        </div>
      </template>
    </Dialog>

    <ConfirmDialog></ConfirmDialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/vue-query'
import { listUsers, deleteUser, toggleUserStatus, createUser, updateUser } from '../services/usuarios'
import { useCompanyStore, COMPANIES } from '../stores/companyStore'
import { resolveQueryState } from '../composables/useQueryState'
import QueryBanner from '../components/common/QueryBanner.vue'
import { handleError, showSuccess, showWarning } from '../utils/errorHandler'
import { useConfirm } from 'primevue/useconfirm'
import { Lock, UserPlus, Pencil, UserMinus, UserCheck, Trash2, Mail, Building2, Check } from 'lucide-vue-next'
import { supabase } from '../lib/supabaseClient'

import Select from 'primevue/select'
import Dialog from 'primevue/dialog'
import ConfirmDialog from 'primevue/confirmdialog'

const companyStore = useCompanyStore()
const queryClient = useQueryClient()
const confirm = useConfirm()

// Estados
const isAdmin = computed(() => companyStore.isAdmin)
const checkingAuth = ref(!companyStore.userProfile)
const isSaving = ref(false)
const isSendingRecovery = ref(false)
const rolFilter = ref('all')

const usersQuery = useQuery({
  queryKey: ['users'],
  placeholderData: keepPreviousData,
  queryFn: listUsers,
  enabled: computed(() => !checkingAuth.value && isAdmin.value)
})
const { data: users = [] } = usersQuery
const { isInitialLoading, isRefreshing, isError } = resolveQueryState(usersQuery)

const rolOptions = [
  { label: 'Todos los roles', value: 'all' },
  { label: 'Administrador', value: 'admin' },
  { label: 'Colaborador', value: 'colaborador' }
]

const rolFilterPills = computed(() => {
  const list = users.value || []
  const admins = list.filter(u => u.rol === 'admin').length
  const colabs = list.filter(u => u.rol === 'colaborador').length
  return [
    { label: `Todos (${list.length})`, value: 'all' },
    { label: `Administradores (${admins})`, value: 'admin' },
    { label: `Colaboradores (${colabs})`, value: 'colaborador' }
  ]
})

const modal = ref({ visible: false, modo: 'crear', user: null })
const formData = ref({
  nombre: '',
  email: '',
  password: '',
  rol: 'colaborador',
  activo: true,
  empresas_autorizadas: ['carniceria']
})

const getUserCompanies = (user) => {
  const ids = Array.isArray(user?.empresas_autorizadas) && user.empresas_autorizadas.length > 0
    ? user.empresas_autorizadas
    : ['carniceria']
  return COMPANIES.filter(c => ids.includes(c.id))
}

const isCompanySelected = (companyId) => {
  return (formData.value.empresas_autorizadas || []).includes(companyId)
}

const toggleCompany = (companyId) => {
  const current = formData.value.empresas_autorizadas || []
  if (current.includes(companyId)) {
    if (current.length <= 1) {
      showWarning('El usuario debe tener al menos una empresa autorizada')
      return
    }
    formData.value.empresas_autorizadas = current.filter(id => id !== companyId)
    return
  }
  formData.value.empresas_autorizadas = [...current, companyId]
}

// Computed
const filteredUsers = computed(() => {
  const list = users.value || []
  if (rolFilter.value === 'all') return list
  return list.filter(u => u.rol === rolFilter.value)
})

const AVATAR_PALETTES = [
  { backgroundColor: '#F4B740', color: '#3A2A00' },
  { backgroundColor: '#B8E0C8', color: '#0F4A30' },
  { backgroundColor: '#C9C6F7', color: '#2A2370' },
  { backgroundColor: '#F7C6D6', color: '#6B1235' },
  { backgroundColor: '#BFE0F7', color: '#0E3F66' }
]
const avatarStyle = (idx) => AVATAR_PALETTES[idx % AVATAR_PALETTES.length]

const getInitials = (name) => {
  const parts = String(name || 'U').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const formatShortDate = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Funciones
const loadUsers = () => {
  queryClient.invalidateQueries({ queryKey: ['users'] })
}

const openModal = (modo, user = null) => {
  modal.value = { visible: true, modo, user }
  if (user) {
    const authCompanies = Array.isArray(user.empresas_autorizadas) && user.empresas_autorizadas.length > 0
      ? [...user.empresas_autorizadas]
      : ['carniceria']
    formData.value = {
      nombre: user.nombre,
      email: user.email,
      rol: user.rol,
      activo: user.activo,
      password: '',
      empresas_autorizadas: authCompanies
    }
  } else {
    formData.value = {
      nombre: '',
      email: '',
      password: '',
      rol: 'colaborador',
      activo: true,
      empresas_autorizadas: [companyStore.activeCompanyId || 'carniceria']
    }
  }
}

const saveUser = async () => {
  if (!String(formData.value.nombre || '').trim()) {
    showWarning('Ingresa el nombre completo del usuario')
    return
  }
  if (modal.value.modo === 'crear') {
    if (!String(formData.value.email || '').trim()) {
      showWarning('Ingresa el correo electrónico del usuario')
      return
    }
    if (!formData.value.password || String(formData.value.password).length < 6) {
      showWarning('La contraseña debe tener al menos 6 caracteres')
      return
    }
  }
  if (!formData.value.empresas_autorizadas?.length) {
    showWarning('Selecciona al menos una empresa autorizada')
    return
  }
  try {
    isSaving.value = true
    if (modal.value.modo === 'crear') {
      await createUser(formData.value)
      showSuccess('Usuario creado correctamente')
    } else {
      await updateUser(modal.value.user.id, formData.value)
      if (modal.value.user.id === companyStore.userProfile?.id) {
        await companyStore.loadAuthorizedCompanies({ force: true })
      }
      showSuccess('Usuario actualizado correctamente')
    }
    modal.value.visible = false
    loadUsers()
  } catch (err) {
    handleError(err)
  } finally {
    isSaving.value = false
  }
}

const toggleStatus = async (user) => {
  try {
    await toggleUserStatus(user.id, !user.activo)
    showSuccess(user.activo ? 'Usuario desactivado' : 'Usuario activado')
    loadUsers()
  } catch (err) {
    handleError(err)
  }
}

const confirmDelete = (user) => {
  confirm.require({
    message: `¿Estás seguro de eliminar a ${user.nombre}? Esta acción no se puede deshacer.`,
    header: 'Eliminar usuario',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Sí, eliminar',
    rejectLabel: 'Cancelar',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await deleteUser(user.id)
        showSuccess('Usuario eliminado')
        loadUsers()
      } catch (err) {
        handleError(err)
      }
    }
  })
}

const sendRecoveryEmail = async () => {
  if (!formData.value.email) return

  try {
    isSendingRecovery.value = true
    const { error } = await supabase.auth.resetPasswordForEmail(formData.value.email, {
      redirectTo: (import.meta.env.VITE_APP_URL || window.location.origin) + '/login?recovery=true'
    })

    if (error) throw error

    showSuccess(`Correo de recuperación enviado a ${formData.value.email}`)
  } catch (err) {
    handleError(err)
  } finally {
    isSendingRecovery.value = false
  }
}

onMounted(async () => {
  if (!companyStore.userProfile) {
    try {
      await companyStore.loadAuthorizedCompanies()
    } finally {
      checkingAuth.value = false
    }
  } else {
    checkingAuth.value = false
  }
})
</script>
