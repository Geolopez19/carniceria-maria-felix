<template>
  <div
    class="min-h-screen flex flex-col lg:flex-row bg-[#23235B] lg:bg-[#F3F5FA] text-[#14153A]"
    style="font-family: 'Plus Jakarta Sans', system-ui, sans-serif;"
  >
    <!-- Encabezado móvil (según referencia MLogin) -->
    <header class="lg:hidden px-6 pt-10 pb-8 text-white relative overflow-hidden shrink-0">
      <div
        class="absolute -right-24 -top-20 w-72 h-72 rounded-full bg-[#7FD8BE]/15 pointer-events-none"
        aria-hidden="true"
      ></div>
      <div class="relative flex flex-col gap-3.5">
        <div class="w-14 h-14 rounded-[16px] bg-white p-1.5 flex items-center justify-center">
          <img src="/logo.png" alt="Carnicería María Félix" class="w-full h-full object-contain block" />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-[24px] font-extrabold tracking-[-0.02em] leading-tight">Carnicería María Félix</span>
          <span class="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7FD8BE]">
            Sistema de gestión
          </span>
        </div>
      </div>
    </header>

    <!-- Panel izquierdo escritorio (según referencia Login.html) -->
    <section class="hidden lg:flex lg:flex-1 bg-[#23235B] text-white px-14 py-14 flex-col justify-between gap-10 relative overflow-hidden">
      <div
        class="absolute -right-40 -bottom-44 w-[540px] h-[540px] rounded-full bg-[#7FD8BE]/12 pointer-events-none"
        aria-hidden="true"
      ></div>

      <div class="relative flex flex-col gap-10 max-w-[520px]">
        <div class="flex items-center gap-3.5">
          <div class="w-14 h-14 rounded-[16px] bg-white p-1.5 flex items-center justify-center shrink-0">
            <img src="/logo.png" alt="Carnicería María Félix" class="w-full h-full object-contain block" />
          </div>
          <span class="text-[24px] font-extrabold tracking-[-0.02em] leading-tight">Carnicería María Félix</span>
        </div>

        <div class="flex flex-col gap-4">
          <span class="text-[13px] font-bold uppercase tracking-[0.16em] text-[#7FD8BE]">
            Sistema de gestión integral
          </span>
          <h2 class="m-0 text-[42px] leading-[1.1] font-extrabold tracking-[-0.03em] text-white">
            Ventas, inventario y compras de tu negocio en un solo lugar.
          </h2>
        </div>

        <!-- Tarjetas de arquitectura visual Noche y Menta -->
        <div class="flex flex-col gap-3.5 max-w-[460px]">
          <div class="bg-white text-[#14153A] rounded-[24px] px-6 py-5 flex items-center justify-between gap-4 shadow-2xl">
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-[13px] font-semibold text-[#54587A]">Gestión integral</span>
              <span class="text-[22px] font-extrabold tracking-[-0.02em] text-[#14153A]">Control en tiempo real</span>
            </div>
            <span class="px-3.5 py-1.5 rounded-full bg-[#7FD8BE] text-[#14153A] text-[12px] font-extrabold whitespace-nowrap">
              Multi-empresa
            </span>
          </div>

          <div class="bg-white/10 border border-white/15 rounded-[22px] px-5 py-4 flex items-center gap-3.5 ml-8">
            <div class="w-10 h-10 rounded-full bg-[#B8E0C8] text-[#0F4A30] flex items-center justify-center font-extrabold text-[13px] shrink-0">
              MF
            </div>
            <span class="text-[14.5px] leading-snug text-white">
              Facturación, apartados, etiquetas e inventario sincronizados desde cualquier dispositivo.
            </span>
          </div>
        </div>
      </div>

      <span class="relative text-[13px] text-[#C9CCEB]">
        © {{ new Date().getFullYear() }} Carnicería María Félix · GL Solutions
      </span>
    </section>

    <!-- Panel del formulario -->
    <main class="flex-1 bg-[#F3F5FA] rounded-t-[32px] lg:rounded-none px-6 py-8 sm:px-10 lg:px-12 flex items-center justify-center">
      <div class="w-full max-w-[440px] flex flex-col gap-6">
        <!-- Volver a login cuando está en recuperación por correo -->
        <button
          v-if="isForgotMode"
          type="button"
          @click="exitForgotMode"
          class="self-start min-h-[44px] inline-flex items-center gap-2 border-0 bg-transparent p-0 text-[15px] font-bold text-[#23235B] cursor-pointer hover:underline"
        >
          <ArrowLeft class="w-4 h-4" aria-hidden="true" />
          <span>Volver a iniciar sesión</span>
        </button>

        <!-- MODO 1: Recuperar contraseña (envío de enlace) -->
        <template v-if="isForgotMode">
          <template v-if="!resetEmailSent">
            <div class="w-16 h-16 rounded-[20px] bg-[#E8EAF8] flex items-center justify-center">
              <Lock class="w-7 h-7 text-[#23235B]" aria-hidden="true" />
            </div>

            <div class="flex flex-col gap-2">
              <h1 class="m-0 text-[30px] sm:text-[34px] font-extrabold tracking-[-0.03em] text-[#14153A]">
                Recupera tu contraseña
              </h1>
              <p class="m-0 text-[15px] sm:text-[16px] text-[#54587A] leading-relaxed">
                Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva.
              </p>
            </div>

            <form @submit.prevent="handleForgotPassword" class="flex flex-col gap-5">
              <div class="flex flex-col gap-2">
                <label for="rec-mail" class="text-[14px] font-bold text-[#14153A]">Correo electrónico</label>
                <div class="flex items-center gap-3 h-[54px] px-4 bg-white border border-[#E1E4F0] rounded-[16px] focus-within:border-2 focus-within:border-[#23235B]">
                  <Mail class="w-5 h-5 text-[#54587A] shrink-0" aria-hidden="true" />
                  <input
                    id="rec-mail"
                    v-model="email"
                    type="email"
                    autocomplete="email"
                    placeholder="usuario@tuempresa.com"
                    required
                    class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[16px] text-[#14153A]"
                  />
                </div>
              </div>

              <div v-if="errorMessage" role="alert" class="p-3.5 rounded-[16px] bg-[#FDE9E3] text-[#9B2C1F] flex items-start gap-2.5 text-[14px] font-semibold">
                <AlertCircle class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{{ errorMessage }}</span>
              </div>

              <button
                type="submit"
                :disabled="loading"
                class="h-[56px] w-full rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[17px] cursor-pointer inline-flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
              >
                <Loader v-if="loading" class="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>{{ loading ? 'Enviando enlace...' : 'Enviar enlace' }}</span>
              </button>
            </form>
          </template>

          <template v-else>
            <div class="w-16 h-16 rounded-[20px] bg-[#E3F6EC] flex items-center justify-center">
              <Check class="w-7 h-7 text-[#17714A]" stroke-width="2.6" aria-hidden="true" />
            </div>

            <div class="flex flex-col gap-2">
              <h1 class="m-0 text-[30px] sm:text-[34px] font-extrabold tracking-[-0.03em] text-[#14153A]">
                Revisa tu correo
              </h1>
              <p class="m-0 text-[15px] sm:text-[16px] text-[#54587A] leading-relaxed">
                Enviamos un enlace a <strong class="text-[#14153A]">{{ email }}</strong>. Ábrelo para crear tu nueva contraseña.
              </p>
            </div>

            <button
              type="button"
              @click="exitForgotMode"
              class="h-[56px] w-full rounded-full border-0 bg-[#23235B] text-white font-extrabold text-[16px] cursor-pointer inline-flex items-center justify-center"
            >
              Volver a iniciar sesión
            </button>

            <button
              type="button"
              @click="resetEmailSent = false"
              class="self-center min-h-[44px] border-0 bg-transparent text-[#23235B] font-bold text-[15px] cursor-pointer hover:underline"
            >
              ¿No llegó? Enviar de nuevo
            </button>
          </template>
        </template>

        <!-- MODO 2: Iniciar sesión o Establecer nueva contraseña -->
        <template v-else>
          <div class="flex flex-col gap-1.5">
            <h1 class="m-0 text-[30px] sm:text-[36px] font-extrabold tracking-[-0.03em] text-[#14153A]">
              {{ isRecoveryMode ? 'Nueva contraseña' : 'Inicia sesión' }}
            </h1>
            <p class="m-0 text-[15px] sm:text-[16px] text-[#54587A] leading-relaxed">
              {{ isRecoveryMode ? 'Establece una nueva contraseña segura para tu cuenta.' : 'Bienvenido de vuelta. Entra con el correo de tu cuenta.' }}
            </p>
          </div>

          <div v-if="successMessage" class="p-3.5 rounded-[16px] bg-[#E3F6EC] text-[#17714A] flex items-start gap-2.5 text-[14px] font-semibold">
            <Check class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{{ successMessage }}</span>
          </div>

          <form @submit.prevent="handleSubmit" class="flex flex-col gap-[18px]">
            <div v-if="!isRecoveryMode" class="flex flex-col gap-2">
              <label for="login-mail" class="text-[14px] font-bold text-[#14153A]">Correo electrónico</label>
              <div class="flex items-center gap-3 h-[54px] px-4 bg-white border border-[#E1E4F0] rounded-[16px] focus-within:border-2 focus-within:border-[#23235B]">
                <Mail class="w-5 h-5 text-[#54587A] shrink-0" aria-hidden="true" />
                <input
                  id="login-mail"
                  v-model="email"
                  type="email"
                  autocomplete="email"
                  placeholder="usuario@tuempresa.com"
                  required
                  class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[16px] text-[#14153A]"
                />
              </div>
            </div>

            <div class="flex flex-col gap-2 mt-1">
              <div class="flex justify-between items-baseline gap-2">
                <label for="login-pass" class="text-[14px] font-bold text-[#14153A]">
                  {{ isRecoveryMode ? 'Nueva contraseña' : 'Contraseña' }}
                </label>
                <button
                  v-if="!isRecoveryMode"
                  type="button"
                  @click="enterForgotMode"
                  class="min-h-[36px] border-0 bg-transparent p-0 text-[14px] font-bold text-[#23235B] cursor-pointer hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              <div class="flex items-center gap-2 h-[54px] pl-4 pr-1.5 bg-white border border-[#E1E4F0] rounded-[16px] focus-within:border-2 focus-within:border-[#23235B]">
                <Lock class="w-5 h-5 text-[#54587A] shrink-0" aria-hidden="true" />
                <input
                  id="login-pass"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  :autocomplete="isRecoveryMode ? 'new-password' : 'current-password'"
                  placeholder="••••••••"
                  required
                  :minlength="isRecoveryMode ? 8 : undefined"
                  class="flex-1 min-w-0 border-0 outline-none bg-transparent text-[16px] text-[#14153A]"
                />
                <button
                  type="button"
                  @click="showPassword = !showPassword"
                  :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                  class="w-11 h-11 rounded-[12px] border-0 bg-transparent text-[#43476B] hover:bg-[#F3F5FA] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <EyeOff v-if="showPassword" class="w-5 h-5" aria-hidden="true" />
                  <Eye v-else class="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div v-if="errorMessage" role="alert" class="mt-3 p-3.5 rounded-[16px] bg-[#FDE9E3] text-[#9B2C1F] flex items-start gap-2.5 text-[14px] font-semibold">
              <AlertCircle class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{{ errorMessage }}</span>
            </div>

            <button
              type="submit"
              :disabled="loading"
              class="mt-4 h-[56px] w-full rounded-full border-0 bg-[#7FD8BE] text-[#14153A] font-extrabold text-[17px] cursor-pointer inline-flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
            >
              <Loader v-if="loading" class="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>
                {{
                  loading
                    ? (isRecoveryMode ? 'Actualizando...' : 'Iniciando sesión...')
                    : (isRecoveryMode ? 'Actualizar contraseña' : 'Entrar')
                }}
              </span>
              <ArrowRight v-if="!loading && !isRecoveryMode" class="w-[18px] h-[18px]" stroke-width="2.6" aria-hidden="true" />
            </button>
          </form>

          <!-- Pie informativo según referencia (sin opción de crear cuenta) -->
          <template v-if="!isRecoveryMode">
            <div class="flex items-center gap-3.5 text-[#54587A] text-[13px]">
              <span class="flex-1 h-px bg-[#E1E4F0]"></span>
              <span>¿Aún no tienes cuenta?</span>
              <span class="flex-1 h-px bg-[#E1E4F0]"></span>
            </div>

            <div class="bg-white border border-[#E1E4F0] rounded-[20px] p-4 flex items-center gap-3.5">
              <div class="w-11 h-11 rounded-[14px] bg-[#E8EAF8] flex items-center justify-center shrink-0">
                <MessageSquare class="w-5 h-5 text-[#23235B]" aria-hidden="true" />
              </div>
              <span class="text-[14px] leading-snug text-[#43476B]">
                Habla con el administrador o tu asesor de <strong class="text-[#14153A]">Carnicería María Félix</strong> para activar tu acceso.
              </span>
            </div>
          </template>
        </template>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { supabase } from '../lib/supabaseClient'
import { useRouter, useRoute } from 'vue-router'
import {
  Mail,
  Lock,
  AlertCircle,
  Loader,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  MessageSquare,
  Check
} from 'lucide-vue-next'

const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const loading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const isRecoveryMode = ref(false)
const isForgotMode = ref(false)
const resetEmailSent = ref(false)

onMounted(() => {
  if (route.query.recovery === 'true') {
    isRecoveryMode.value = true
  }

  const hash = window.location.hash
  if (hash && hash.includes('error=')) {
    const params = new URLSearchParams(hash.substring(1))
    const errorDescription = params.get('error_description')
    if (errorDescription) {
      console.error('Login: Error en el hash:', errorDescription)
      errorMessage.value = 'El enlace es inválido o ha expirado. Por favor solicita uno nuevo.'
    }
  }

  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      isRecoveryMode.value = true
      isForgotMode.value = false
    }
  })
})

const enterForgotMode = () => {
  errorMessage.value = ''
  successMessage.value = ''
  resetEmailSent.value = false
  isForgotMode.value = true
}

const exitForgotMode = () => {
  errorMessage.value = ''
  resetEmailSent.value = false
  isForgotMode.value = false
}

const handleForgotPassword = async () => {
  try {
    loading.value = true
    errorMessage.value = ''
    const { error } = await supabase.auth.resetPasswordForEmail(email.value.trim(), {
      redirectTo: `${window.location.origin}/login?recovery=true`
    })
    if (error) throw error
    resetEmailSent.value = true
  } catch (error) {
    console.error('Password Reset Request Error:', error)
    errorMessage.value = error.message || 'No se pudo enviar el correo de recuperación.'
  } finally {
    loading.value = false
  }
}

const handleSubmit = async () => {
  if (isRecoveryMode.value) {
    await handlePasswordUpdate()
  } else {
    await handleLogin()
  }
}

const handlePasswordUpdate = async () => {
  try {
    if (password.value.length < 8) {
      errorMessage.value = 'La contraseña debe tener al menos 8 caracteres.'
      return
    }

    loading.value = true
    errorMessage.value = ''

    const { error } = await supabase.auth.updateUser({
      password: password.value
    })

    if (error) throw error

    await supabase.auth.signOut()
    isRecoveryMode.value = false
    password.value = ''
    successMessage.value = 'Contraseña actualizada correctamente. Inicia sesión con tu nueva contraseña.'
    router.replace('/login')
  } catch (error) {
    console.error('Password Update Error:', error)
    errorMessage.value = 'No se pudo actualizar la contraseña: ' + error.message
  } finally {
    loading.value = false
  }
}

const handleLogin = async () => {
  try {
    loading.value = true
    errorMessage.value = ''
    successMessage.value = ''

    const { error } = await supabase.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value
    })

    if (error) throw error

    router.push('/')
  } catch (error) {
    console.error('Login: Error:', error)
    const msg = String(error?.message || '').toLowerCase()
    if (msg.includes('email not confirmed')) {
      errorMessage.value = 'Correo no verificado. Revisa tu correo o pide al administrador confirmar tu cuenta.'
    } else if (msg.includes('invalid login credentials')) {
      errorMessage.value = 'Correo o contraseña incorrectos.'
    } else {
      errorMessage.value = error.message || 'Ocurrió un error al iniciar sesión.'
    }
  } finally {
    loading.value = false
  }
}
</script>
