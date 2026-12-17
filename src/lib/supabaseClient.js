import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY


if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase Client: ¡ERROR! VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY no están definidos. Revisa el archivo .env')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
})

/**
 * Cliente aislado sin persistencia para registrar nuevos usuarios desde admin
 * sin cerrar ni sobrescribir la sesión activa del administrador.
 */
export const createEphemeralSupabaseClient = () => {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'gl-ephemeral-signup'
    }
  })
}

/**
 * Retorna el cliente de Supabase apuntando al schema correspondiente:
 * - 'public' si es Carnicería
 * - 'mototech' si es JyG MotoTech
 */
export const getActiveSupabase = () => {
  const activeCompany = localStorage.getItem('active_company_id') || 'carniceria'
  if (activeCompany === 'mototech') {
    return supabase.schema('mototech')
  }
  return supabase
}



