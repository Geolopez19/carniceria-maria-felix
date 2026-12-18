-- ==============================================================================
-- SCRIPT OPCIONAL PARA REVISAR Y UNIFICAR CATEGORÍAS DUPLICADAS (Bug #12)
-- NO se ejecuta automáticamente desde la aplicación.
-- Revísalo en Supabase SQL Editor antes de correr las sentencias UPDATE.
-- ==============================================================================

-- 1. AUDITORÍA PREVIA (solo lectura): ver variantes duplicadas actuales
SELECT 'public' AS empresa, lower(trim(categoria)) AS grupo, categoria AS valor_actual, COUNT(*) AS productos
FROM public.productos
WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL
GROUP BY lower(trim(categoria)), categoria
ORDER BY grupo, productos DESC;

SELECT 'mototech' AS empresa, lower(trim(categoria)) AS grupo, categoria AS valor_actual, COUNT(*) AS productos
FROM mototech.productos
WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL
GROUP BY lower(trim(categoria)), categoria
ORDER BY grupo, productos DESC;

-- 2. UNIFICACIÓN PROPUESTA (descomenta BEGIN..COMMIT cuando estés listo para aplicarla)
/*
BEGIN;

-- 2A. Carnicería (public.productos): unificar variantes conocidas + Capitalizar limpio
UPDATE public.productos
SET categoria = CASE
    WHEN lower(trim(categoria)) IN ('res') THEN 'Res'
    WHEN lower(trim(categoria)) IN ('cerdo') THEN 'Cerdo'
    WHEN lower(trim(categoria)) IN ('pollo') THEN 'Pollo'
    WHEN lower(trim(categoria)) IN ('marisco', 'mariscos') THEN 'Mariscos'
    WHEN lower(trim(categoria)) IN ('embutido', 'embutidos') THEN 'Embutidos'
    WHEN lower(trim(categoria)) IN ('lacteo', 'lácteo', 'lacteos', 'lácteos') THEN 'Lácteos'
    WHEN lower(trim(categoria)) IN ('envio', 'envío', 'envios', 'envíos', 'servicio', 'servicios') THEN 'Servicios'
    ELSE initcap(regexp_replace(trim(categoria), '\s+', ' ', 'g'))
END
WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL;

-- 2B. MotoTech (mototech.productos): unificar variantes conocidas + Capitalizar limpio
UPDATE mototech.productos
SET categoria = CASE
    WHEN lower(trim(categoria)) IN ('casco', 'cascos') THEN 'Cascos'
    WHEN lower(trim(categoria)) IN ('guante', 'guantes') THEN 'Guantes'
    WHEN lower(trim(categoria)) IN ('chaqueta', 'chaquetas') THEN 'Chaquetas'
    WHEN lower(trim(categoria)) IN ('accesorio', 'accesorios') THEN 'Accesorios'
    WHEN lower(trim(categoria)) IN ('repuesto', 'repuestos') THEN 'Repuestos'
    WHEN lower(trim(categoria)) IN ('envio', 'envío', 'envios', 'envíos', 'servicio', 'servicios') THEN 'Servicios'
    ELSE initcap(regexp_replace(trim(categoria), '\s+', ' ', 'g'))
END
WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL;

COMMIT;
*/
