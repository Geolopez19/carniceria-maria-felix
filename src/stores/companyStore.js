import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase } from '../lib/supabaseClient'

export const COMPANIES = [
  {
    id: 'carniceria',
    name: 'Carnicería María Félix',
    shortName: 'María Félix',
    type: 'Carnicería',
    schema: 'public',
    badge: '🥩 Carnicería',
    themeColor: 'indigo',
    accentClass: 'from-indigo-600 to-indigo-800',
    icon: 'pi pi-shopping-bag',
    logo: '/logo.png'
  },
  {
    id: 'mototech',
    name: 'JyG MotoTech',
    shortName: 'JyG MotoTech',
    type: 'Cascos & Accesorios',
    schema: 'mototech',
    badge: '🏍️ MotoTech',
    themeColor: 'amber',
    accentClass: 'from-slate-800 to-amber-600',
    icon: 'pi pi-compass',
    logo: '/mototech_logo.png'
  }
]

export const COMPANY_EXCLUSIVE_ROUTES = [
  { prefix: '/apartados', companyId: 'mototech', fallback: '/inicio' },
  { prefix: '/inventario/empaquetar', companyId: 'carniceria', fallback: '/inventario' }
]

export function getCompanyRouteFallback(pathname, companyId) {
  if (!pathname) return null
  const rule = COMPANY_EXCLUSIVE_ROUTES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  )
  if (!rule || rule.companyId === companyId) return null
  return rule.fallback
}

export const useCompanyStore = defineStore('company', () => {
  const savedCompany = localStorage.getItem('active_company_id') || 'carniceria'
  const activeCompanyId = ref(savedCompany)
  const authorizedCompanyIds = ref(['carniceria']) // Default fallback
  const session = ref(null)
  const sessionLoaded = ref(false)
  const userProfile = ref(null)
  let inFlightLoad = null

  const clearAuth = () => {
    session.value = null
    userProfile.value = null
    authorizedCompanyIds.value = ['carniceria']
    sessionLoaded.value = true
  }

  // Carga única y deduplicada de sesión + perfil de usuario + empresas autorizadas
  const loadAuthorizedCompanies = async ({ force = false, knownSession = undefined } = {}) => {
    if (inFlightLoad && !force) return inFlightLoad

    inFlightLoad = (async () => {
      try {
        const activeSession = knownSession !== undefined
          ? knownSession
          : (await supabase.auth.getSession()).data?.session || null

        session.value = activeSession
        sessionLoaded.value = true

        const user = activeSession?.user
        if (!user) {
          userProfile.value = null
          authorizedCompanyIds.value = ['carniceria']
          return null
        }

        if (!force && userProfile.value?.auth_id === user.id) {
          return userProfile.value
        }

        const { data, error } = await supabase
          .schema('public')
          .from('usuarios')
          .select('id, auth_id, email, nombre, rol, activo, empresas_autorizadas')
          .eq('auth_id', user.id)
          .maybeSingle()

        let profile = data
        if (!profile && !error && user.email) {
          const { data: byEmail } = await supabase
            .schema('public')
            .from('usuarios')
            .select('id, auth_id, email, nombre, rol, activo, empresas_autorizadas')
            .eq('email', user.email)
            .maybeSingle()
          if (byEmail) {
            profile = byEmail
            if (!byEmail.auth_id) {
              await supabase.schema('public').from('usuarios').update({ auth_id: user.id }).eq('id', byEmail.id)
            }
          }
        }

        if (profile) {
          userProfile.value = profile
          if (Array.isArray(profile.empresas_autorizadas) && profile.empresas_autorizadas.length > 0) {
            authorizedCompanyIds.value = profile.empresas_autorizadas
            if (!authorizedCompanyIds.value.includes(activeCompanyId.value)) {
              setCompany(authorizedCompanyIds.value[0])
            }
          }
        }
        return profile
      } catch (e) {
        console.error('Error loading authorized companies', e)
        sessionLoaded.value = true
        return null
      } finally {
        inFlightLoad = null
      }
    })()

    return inFlightLoad
  }

  const isAdmin = computed(() => userProfile.value?.rol === 'admin')
  const displayName = computed(() => {
    if (!sessionLoaded.value) return '...'
    return userProfile.value?.nombre || session.value?.user?.email || '...'
  })
  const userInitial = computed(() => {
    const src = userProfile.value?.nombre || session.value?.user?.email
    return src ? src[0].toUpperCase() : '?'
  })
  const userRole = computed(() => userProfile.value?.rol || session.value?.user?.user_metadata?.rol || 'Usuario')

  const authorizedCompaniesList = computed(() => {
    return COMPANIES.filter(c => authorizedCompanyIds.value.includes(c.id))
  })

  const currentCompany = computed(() => {
    return COMPANIES.find((c) => c.id === activeCompanyId.value) || COMPANIES[0]
  })

  const currentSchema = computed(() => currentCompany.value.schema)

  const isCarniceria = computed(() => activeCompanyId.value === 'carniceria')
  const isMotoTech = computed(() => activeCompanyId.value === 'mototech')

  // Obtener cliente Supabase apuntando al esquema activo
  const getClient = () => {
    const schema = currentSchema.value
    if (!schema || schema === 'public') {
      return supabase
    }
    return supabase.schema(schema)
  }

  const setCompany = (companyId) => {
    if (activeCompanyId.value === companyId) return
    if (!authorizedCompanyIds.value.includes(companyId)) {
      console.warn('Usuario no autorizado para la empresa:', companyId)
      return
    }
    activeCompanyId.value = companyId
    localStorage.setItem('active_company_id', companyId)
    // Si la ruta actual pertenece solo a la empresa anterior, redirigir a un módulo válido
    // para evitar cargar un esquema incompatible (ej. /apartados al pasar a Carnicería).
    const currentPath = typeof window !== 'undefined' ? (window.location?.pathname || '') : ''
    const fallback = getCompanyRouteFallback(currentPath, companyId)
    if (fallback && typeof window !== 'undefined' && window.location) {
      if (typeof window.location.replace === 'function') {
        window.location.replace(fallback)
      } else {
        window.location.href = fallback
      }
      return
    }
    window.location?.reload?.()
  }

  return {
    COMPANIES,
    activeCompanyId,
    authorizedCompanyIds,
    authorizedCompaniesList,
    currentCompany,
    currentSchema,
    isCarniceria,
    isMotoTech,
    session,
    sessionLoaded,
    userProfile,
    isAdmin,
    displayName,
    userInitial,
    userRole,
    getClient,
    setCompany,
    loadAuthorizedCompanies,
    clearAuth
  }
})
