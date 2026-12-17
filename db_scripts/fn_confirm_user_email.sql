-- ==============================================================================
-- CONFIRMAR CORREO DE USUARIOS CREADOS POR ADMINISTRADOR
-- Ejecutar en Supabase SQL Editor.
-- Permite que los usuarios creados desde Usuarios.vue inicien sesión de inmediato
-- aunque "Confirm email" esté activo en Supabase Auth.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.fn_confirm_user_email(p_auth_id UUID)
RETURNS VOID AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'PERMISSION_DENIED';
    END IF;

    UPDATE auth.users
    SET email_confirmed_at = COALESCE(email_confirmed_at, NOW())
    WHERE id = p_auth_id
      AND email_confirmed_at IS NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.fn_confirm_user_email(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_confirm_user_email(UUID) TO authenticated;

-- Confirmar cuentas pendientes ya registradas en public.usuarios
UPDATE auth.users u
SET email_confirmed_at = COALESCE(u.email_confirmed_at, NOW())
FROM public.usuarios p
WHERE p.auth_id = u.id
  AND u.email_confirmed_at IS NULL;
