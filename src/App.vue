<template>
  <Toast />
  <div
    v-if="loading"
    class="min-h-screen w-full flex items-center justify-center bg-[#F3F5FA] px-4 text-[#14153A]"
    style="font-family: 'Plus Jakarta Sans', system-ui, sans-serif;"
  >
    <div class="flex flex-col items-center gap-5 text-center">
      <div class="relative w-[84px] h-[84px] flex items-center justify-center">
        <div
          class="absolute inset-0 rounded-full border-[3.5px] border-[#E1E4F0] border-t-[#23235B] border-r-[#7FD8BE] animate-spin"
          aria-hidden="true"
        ></div>
        <div class="w-[60px] h-[60px] rounded-full bg-[#23235B] flex items-center justify-center p-2.5">
          <img :src="glIcon" alt="GL Solutions" class="w-8 h-8 object-contain block" />
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-[20px] font-extrabold tracking-[-0.02em] text-[#14153A]">
          GL Solutions
        </span>
        <span class="text-[13.5px] font-semibold text-[#54587A]">
          Preparando tu espacio de trabajo...
        </span>
      </div>
    </div>
  </div>
  <router-view v-else />
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { supabase } from './lib/supabaseClient'
import { useRouter } from 'vue-router'
import { useToastStore } from './stores/toastStore'
import { useCompanyStore } from './stores/companyStore'
import { useToast } from 'primevue/usetoast'
import Toast from 'primevue/toast'
import glIcon from '../design/logo/gl-icon.png'

const router = useRouter()
const loading = ref(true)
const toastStore = useToastStore()
const toast = useToast()

// Watch for toast triggers in the store
watch(() => toastStore.toastTrigger, (newToast) => {
  if (newToast) {
    toast.add(newToast)
    toastStore.toastTrigger = null // reset after showing
  }
})

onMounted(async () => {
  const companyStore = useCompanyStore()

  // Verificamos sesión y perfil inicial una sola vez
  try {
    await companyStore.loadAuthorizedCompanies()
  } catch (err) {
    console.error('App: Error al obtener sesión:', err)
  }

  // Escuchar cambios de autenticación
  supabase.auth.onAuthStateChange(async (event, nextSession) => {
    if (event === 'SIGNED_OUT') {
      companyStore.clearAuth()
      router.push('/login')
    } else if (event === 'SIGNED_IN') {
      await companyStore.loadAuthorizedCompanies({ knownSession: nextSession })
      if (router.currentRoute.value.path === '/login') {
        router.push('/')
      }
    } else if (event === 'TOKEN_REFRESHED' && nextSession) {
      companyStore.session = nextSession
    } else if (event === 'PASSWORD_RECOVERY') {
      router.push('/login?recovery=true')
    }
  })

  loading.value = false
})
</script>

<style>
/* Estilos globales se cargan en main.js */
</style>
