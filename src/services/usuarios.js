import { supabase, createEphemeralSupabaseClient } from '../lib/supabaseClient'
import { useCompanyStore } from '../stores/companyStore'

export async function sync_user_after_signup(authId, email, nombre, rol = 'colaborador') {
  const { data, error } = await supabase.rpc('sync_user_after_signup', {
    p_auth_id: authId,
    p_email: email,
    p_nombre: nombre,
    p_rol: rol
  })
  if (error) throw error
  return data
}

export async function listUsers() {
  const { data, error } = await supabase
    .from('usuarios')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function getUser(id) {
  const { data, error } = await supabase.from('usuarios').select('*').eq('id', id).single()
  if (error) throw error
  return data
}

export async function getUserByAuthId(authId) {
  if (!authId) return null
  const { data, error } = await supabase.schema('public').from('usuarios').select('*').eq('auth_id', authId).single()
  if (error) {
    if (error.code === 'PGRST116') {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const user = session?.user
        if (user?.email) {
          const { data: userByEmail, error: emailError } = await supabase.schema('public').from('usuarios').select('*').eq('email', user.email).single()
          if (!emailError && userByEmail) {
            if (!userByEmail.auth_id) {
              await supabase.schema('public').from('usuarios').update({ auth_id: authId }).eq('id', userByEmail.id)
            }
            return userByEmail
          }
        }
      } catch (e) { console.error(e) }
    }
    return null
  }
  return data
}

export async function createUser({ email, password, nombre, rol, activo = true, empresas_autorizadas = ['carniceria'] }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const cleanName = String(nombre || '').trim()
  if (!cleanName) throw new Error('Ingresa el nombre completo del usuario')
  if (!cleanEmail) throw new Error('Ingresa el correo electrónico del usuario')
  if (!password || String(password).length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres')
  }

  const { data: existingProfile } = await supabase
    .schema('public')
    .from('usuarios')
    .select('id')
    .ilike('email', cleanEmail)
    .maybeSingle()

  if (existingProfile) {
    throw new Error('Ya existe un usuario registrado con ese correo electrónico')
  }

  // Registrar en Supabase Auth usando un cliente efímero para no cerrar la sesión del admin
  const ephemeralClient = createEphemeralSupabaseClient()
  const { data: authData, error: authError } = await ephemeralClient.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        nombre: cleanName,
        rol
      }
    }
  })

  if (authError) {
    const msg = String(authError.message || '').toLowerCase()
    if (msg.includes('already registered') || msg.includes('already been registered')) {
      throw new Error('Este correo ya tiene una cuenta en autenticación. Elimínala en Supabase Auth o usa otro correo.')
    }
    if (authError.status === 429 || msg.includes('rate limit')) {
      throw new Error('Demasiados intentos de registro. Espera unos segundos e intenta de nuevo.')
    }
    throw authError
  }

  const authId = authData?.user?.id
  if (!authId || (Array.isArray(authData?.user?.identities) && authData.user.identities.length === 0)) {
    throw new Error('Este correo ya está registrado en autenticación.')
  }

  await ephemeralClient.auth.signOut().catch(() => {})

  // El trigger on_auth_user_created inserta el perfil al crear auth.users; usamos upsert por auth_id para evitar 409
  const companies = Array.isArray(empresas_autorizadas) && empresas_autorizadas.length > 0
    ? empresas_autorizadas
    : ['carniceria']

  const { data, error } = await supabase
    .schema('public')
    .from('usuarios')
    .upsert(
      {
        auth_id: authId,
        email: cleanEmail,
        nombre: cleanName,
        rol,
        activo,
        empresas_autorizadas: companies
      },
      { onConflict: 'auth_id' }
    )
    .select()
    .single()

  if (error) throw error

  // Auto-confirmar correo si el RPC está instalado en Supabase (evita bloqueo "Email not confirmed")
  try {
    await supabase.rpc('fn_confirm_user_email', { p_auth_id: authId })
  } catch (_) {}

  return data
}

export async function updateUser(id, { nombre, rol, activo, email, empresas_autorizadas }) {
  if (rol !== undefined) {
    try {
      await supabase.rpc('update_user_role', { p_user_id: id, p_new_rol: rol, p_nombre: nombre || null, p_activo: activo !== undefined ? activo : null, p_email: email || null })
    } catch (rpcError) { console.warn(rpcError) }
  }
  const updates = { nombre, activo }
  if (email) updates.email = email
  if (rol !== undefined) updates.rol = rol
  if (empresas_autorizadas !== undefined) updates.empresas_autorizadas = empresas_autorizadas
  
  const { data, error } = await supabase.from('usuarios').update(updates).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function updateUserPassword(id, newPassword) {
  const user = await getUser(id)
  const { data: { user: currentUser } } = await supabase.auth.getUser()
  if (user.auth_id !== currentUser?.id) throw new Error('Solo puedes cambiar tu propia contraseña')
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw error
}

export async function toggleUserStatus(id, activo) {
  const { data, error } = await supabase.from('usuarios').update({ activo }).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function deleteUser(id) {
  const { error } = await supabase.from('usuarios').delete().eq('id', id)
  if (error) throw error
}

export async function getCurrentUserRole() {
  try {
    const companyStore = useCompanyStore()
    if (companyStore.userProfile) {
      return companyStore.userProfile.rol || null
    }
    const profile = await companyStore.loadAuthorizedCompanies()
    if (profile) return profile.rol || null
  } catch (_) {}
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const usuario = await getUserByAuthId(user.id)
  return usuario?.rol || null
}

export async function isCurrentUserAdmin() {
  const rol = await getCurrentUserRole()
  return rol === 'admin'
}

