-- ==============================================================================
-- FASE 1 (2/3) · LIMPIEZA TRANSACCIONAL, RPCs DE FUSIÓN Y AJUSTE DE STOCK
-- Esquemas cubiertos: public (Carnicería) y mototech (JyG MotoTech)
--
-- CÓMO USAR:
--   1. Ejecuta primero db_scripts/audit_duplicates_and_stock.sql para revisar
--      los duplicados y anomalías detectados.
--   2. Ejecuta este script para instalar:
--        - public.fn_norm_text(TEXT)
--        - public.fn_merge_duplicate_productos(p_keep_id UUID, p_dup_ids UUID[])
--        - mototech.fn_merge_duplicate_productos(p_keep_id UUID, p_dup_ids UUID[])
--      y ejecutar los respaldos + resincronización segura de stock_empacado,
--      normalización de códigos vacíos y limpieza de decimales residuales.
--   3. Fusiona manualmente los grupos duplicados reportados por la auditoría
--      invocando los RPCs fn_merge_duplicate_productos(...) (ver ejemplos al final).
--   4. Una vez sin duplicados, ejecuta db_scripts/prevent_product_duplicates_and_fix_stock.sql.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. FUNCIÓN INMUTABLE DE NORMALIZACIÓN DE TEXTO (SIN unaccent())
--    Reemplaza acentos españoles/latinos, colapsa espacios y pasa a minúsculas.
--    Devuelve '' cuando el texto es NULL o solo espacios (clave para índices).
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_norm_text(p_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT lower(trim(regexp_replace(
        translate(
            COALESCE(p_text, ''),
            'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ',
            'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'
        ),
        '\s+', ' ', 'g'
    )));
$$;

GRANT EXECUTE ON FUNCTION public.fn_norm_text(TEXT) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. RPC DE FUSIÓN DE DUPLICADOS EN public (Carnicería)
--    Re-apunta todas las FK hijas, consolida stock_granel / stock_empacado
--    (trg_sync_total_stock recalcula stock), conserva metadatos no nulos,
--    elimina los duplicados y registra el movimiento en inventario_movimientos.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_merge_duplicate_productos(
    p_keep_id UUID,
    p_dup_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_keep public.productos;
    v_dup_ids UUID[];
    v_found_dups INT := 0;
    v_dup_granel NUMERIC := 0;
    v_dup_empacado NUMERIC := 0;
    v_meta_codigo TEXT;
    v_meta_categoria TEXT;
    v_meta_unidad TEXT;
    v_meta_descripcion TEXT;
    v_meta_costo NUMERIC;
    v_meta_precio NUMERIC;
    v_keep_granel NUMERIC;
    v_keep_empacado NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
    v_sales_moved INT := 0;
    v_purchases_moved INT := 0;
    v_movs_moved INT := 0;
    v_lotes_moved INT := 0;
    v_paquetes_moved INT := 0;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_admin() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: solo administradores autorizados de Carnicería pueden fusionar productos';
    END IF;

    IF p_keep_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_KEEP_ID: p_keep_id es obligatorio';
    END IF;

    SELECT * INTO v_keep
    FROM public.productos
    WHERE id = p_keep_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'KEEP_PRODUCT_NOT_FOUND: %', p_keep_id;
    END IF;

    SELECT COALESCE(ARRAY_AGG(DISTINCT x), '{}'::UUID[])
    INTO v_dup_ids
    FROM unnest(COALESCE(p_dup_ids, '{}'::UUID[])) AS x
    WHERE x IS NOT NULL AND x <> p_keep_id;

    IF COALESCE(cardinality(v_dup_ids), 0) = 0 THEN
        RETURN jsonb_build_object(
            'schema', 'public',
            'keep_id', p_keep_id,
            'merged_count', 0,
            'message', 'No se recibieron IDs duplicados válidos'
        );
    END IF;

    -- Bloquear filas duplicadas en orden determinístico para evitar deadlocks
    SELECT COUNT(*)
    INTO v_found_dups
    FROM (
        SELECT id
        FROM public.productos
        WHERE id = ANY(v_dup_ids)
        ORDER BY id
        FOR UPDATE
    ) locked;

    IF v_found_dups <> cardinality(v_dup_ids) THEN
        RAISE EXCEPTION 'DUP_PRODUCT_NOT_FOUND: uno o más dup_ids no existen en public.productos';
    END IF;

    -- Capturar consolidado de stock y metadatos no nulos antes de eliminar duplicados
    SELECT
        COALESCE(SUM(COALESCE(d.stock_granel, COALESCE(d.stock, 0) - COALESCE(d.stock_empacado, 0))), 0),
        COALESCE(SUM(COALESCE(d.stock_empacado, 0)), 0),
        (ARRAY_AGG(NULLIF(trim(d.codigo), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.codigo), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.categoria), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.categoria), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.unidad_medida), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.unidad_medida), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.descripcion), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.descripcion), '') IS NOT NULL))[1],
        (ARRAY_AGG(d.costo ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE COALESCE(d.costo, 0) > 0))[1],
        (ARRAY_AGG(d.precio ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE COALESCE(d.precio, 0) > 0))[1]
    INTO
        v_dup_granel,
        v_dup_empacado,
        v_meta_codigo,
        v_meta_categoria,
        v_meta_unidad,
        v_meta_descripcion,
        v_meta_costo,
        v_meta_precio
    FROM public.productos d
    WHERE d.id = ANY(v_dup_ids);

    -- Re-apuntar todas las tablas hijas antes de borrar duplicados
    UPDATE public.sales_order_items SET product_id = p_keep_id WHERE product_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_sales_moved = ROW_COUNT;

    UPDATE public.purchase_order_items SET product_id = p_keep_id WHERE product_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_purchases_moved = ROW_COUNT;

    UPDATE public.inventario_movimientos SET producto_id = p_keep_id WHERE producto_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_movs_moved = ROW_COUNT;

    UPDATE public.lotes SET producto_id = p_keep_id WHERE producto_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_lotes_moved = ROW_COUNT;

    UPDATE public.paquetes SET producto_id = p_keep_id WHERE producto_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_paquetes_moved = ROW_COUNT;

    -- Eliminar duplicados primero para liberar restricción UNIQUE(codigo) si v_keep no tenía código
    DELETE FROM public.productos WHERE id = ANY(v_dup_ids);

    v_stock_anterior := COALESCE(v_keep.stock, 0);
    v_keep_granel := COALESCE(v_keep.stock_granel, COALESCE(v_keep.stock, 0) - COALESCE(v_keep.stock_empacado, 0)) + v_dup_granel;
    v_keep_empacado := COALESCE(v_keep.stock_empacado, 0) + v_dup_empacado;

    -- Actualizar producto principal (trg_sync_total_stock recalcula stock = stock_granel + stock_empacado)
    UPDATE public.productos
    SET
        codigo = COALESCE(NULLIF(trim(codigo), ''), v_meta_codigo),
        categoria = COALESCE(NULLIF(trim(categoria), ''), v_meta_categoria),
        unidad_medida = COALESCE(NULLIF(trim(unidad_medida), ''), v_meta_unidad, 'lbs'),
        descripcion = COALESCE(NULLIF(trim(descripcion), ''), v_meta_descripcion),
        costo = CASE WHEN COALESCE(costo, 0) = 0 AND v_meta_costo IS NOT NULL THEN v_meta_costo ELSE costo END,
        precio = CASE WHEN COALESCE(precio, 0) = 0 AND v_meta_precio IS NOT NULL THEN v_meta_precio ELSE precio END,
        stock_granel = v_keep_granel,
        stock_empacado = v_keep_empacado,
        updated_at = NOW()
    WHERE id = p_keep_id
    RETURNING stock INTO v_stock_nuevo;

    v_delta := COALESCE(v_stock_nuevo, 0) - v_stock_anterior;

    -- inventario_movimientos exige CHECK (cantidad > 0)
    IF v_delta <> 0 THEN
        INSERT INTO public.inventario_movimientos (
            producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
        ) VALUES (
            p_keep_id,
            v_keep.nombre,
            'ajuste',
            ABS(v_delta),
            v_stock_anterior,
            v_stock_nuevo,
            'Consolidación de duplicados (' || cardinality(v_dup_ids) || '): ' || array_to_string(v_dup_ids, ', ')
        );
    END IF;

    RETURN jsonb_build_object(
        'schema', 'public',
        'keep_id', p_keep_id,
        'merged_dup_ids', v_dup_ids,
        'merged_count', cardinality(v_dup_ids),
        'stock_anterior', v_stock_anterior,
        'stock_nuevo', v_stock_nuevo,
        'relinked', jsonb_build_object(
            'sales_order_items', v_sales_moved,
            'purchase_order_items', v_purchases_moved,
            'inventario_movimientos', v_movs_moved,
            'lotes', v_lotes_moved,
            'paquetes', v_paquetes_moved
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_merge_duplicate_productos(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_merge_duplicate_productos(UUID, UUID[]) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. RPC DE FUSIÓN DE DUPLICADOS EN mototech (JyG MotoTech)
--    Re-apunta sales_order_items, purchase_order_items, inventario_movimientos
--    (ON DELETE CASCADE!) y apartados_items antes de eliminar dup_ids.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mototech.fn_merge_duplicate_productos(
    p_keep_id UUID,
    p_dup_ids UUID[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_keep mototech.productos;
    v_dup_ids UUID[];
    v_found_dups INT := 0;
    v_dup_stock NUMERIC := 0;
    v_meta_codigo TEXT;
    v_meta_codigo_barra TEXT;
    v_meta_categoria TEXT;
    v_meta_marca TEXT;
    v_meta_modelo TEXT;
    v_meta_talla TEXT;
    v_meta_color TEXT;
    v_meta_descripcion TEXT;
    v_meta_unidad TEXT;
    v_meta_tipo_venta TEXT;
    v_meta_costo NUMERIC;
    v_meta_precio NUMERIC;
    v_meta_precio_taller NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
    v_sales_moved INT := 0;
    v_purchases_moved INT := 0;
    v_movs_moved INT := 0;
    v_apartados_moved INT := 0;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_admin() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: solo administradores autorizados de MotoTech pueden fusionar productos';
    END IF;

    IF p_keep_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_KEEP_ID: p_keep_id es obligatorio';
    END IF;

    SELECT * INTO v_keep
    FROM mototech.productos
    WHERE id = p_keep_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'KEEP_PRODUCT_NOT_FOUND: %', p_keep_id;
    END IF;

    SELECT COALESCE(ARRAY_AGG(DISTINCT x), '{}'::UUID[])
    INTO v_dup_ids
    FROM unnest(COALESCE(p_dup_ids, '{}'::UUID[])) AS x
    WHERE x IS NOT NULL AND x <> p_keep_id;

    IF COALESCE(cardinality(v_dup_ids), 0) = 0 THEN
        RETURN jsonb_build_object(
            'schema', 'mototech',
            'keep_id', p_keep_id,
            'merged_count', 0,
            'message', 'No se recibieron IDs duplicados válidos'
        );
    END IF;

    SELECT COUNT(*)
    INTO v_found_dups
    FROM (
        SELECT id
        FROM mototech.productos
        WHERE id = ANY(v_dup_ids)
        ORDER BY id
        FOR UPDATE
    ) locked;

    IF v_found_dups <> cardinality(v_dup_ids) THEN
        RAISE EXCEPTION 'DUP_PRODUCT_NOT_FOUND: uno o más dup_ids no existen en mototech.productos';
    END IF;

    -- Capturar stock y metadatos no nulos antes de borrar duplicados
    SELECT
        COALESCE(SUM(COALESCE(d.stock, 0)), 0),
        (ARRAY_AGG(NULLIF(trim(d.codigo), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.codigo), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.codigo_barra), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.codigo_barra), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.categoria), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.categoria), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.marca), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.marca), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.modelo), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.modelo), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.talla), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.talla), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.color), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.color), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.descripcion), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.descripcion), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.unidad_medida), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.unidad_medida), '') IS NOT NULL))[1],
        (ARRAY_AGG(NULLIF(trim(d.tipo_venta), '') ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE NULLIF(trim(d.tipo_venta), '') IS NOT NULL))[1],
        (ARRAY_AGG(d.costo ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE COALESCE(d.costo, 0) > 0))[1],
        (ARRAY_AGG(d.precio ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE COALESCE(d.precio, 0) > 0))[1],
        (ARRAY_AGG(d.precio_taller ORDER BY d.created_at ASC, d.id ASC) FILTER (WHERE COALESCE(d.precio_taller, 0) > 0))[1]
    INTO
        v_dup_stock,
        v_meta_codigo,
        v_meta_codigo_barra,
        v_meta_categoria,
        v_meta_marca,
        v_meta_modelo,
        v_meta_talla,
        v_meta_color,
        v_meta_descripcion,
        v_meta_unidad,
        v_meta_tipo_venta,
        v_meta_costo,
        v_meta_precio,
        v_meta_precio_taller
    FROM mototech.productos d
    WHERE d.id = ANY(v_dup_ids);

    -- Re-apuntar todas las FK hijas ANTES del DELETE (mototech.inventario_movimientos tiene ON DELETE CASCADE)
    UPDATE mototech.sales_order_items SET product_id = p_keep_id WHERE product_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_sales_moved = ROW_COUNT;

    UPDATE mototech.purchase_order_items SET product_id = p_keep_id WHERE product_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_purchases_moved = ROW_COUNT;

    UPDATE mototech.inventario_movimientos SET producto_id = p_keep_id WHERE producto_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_movs_moved = ROW_COUNT;

    UPDATE mototech.apartados_items SET product_id = p_keep_id WHERE product_id = ANY(v_dup_ids);
    GET DIAGNOSTICS v_apartados_moved = ROW_COUNT;

    -- Eliminar duplicados antes de actualizar v_keep para liberar UNIQUE(codigo)
    DELETE FROM mototech.productos WHERE id = ANY(v_dup_ids);

    v_stock_anterior := COALESCE(v_keep.stock, 0);
    v_stock_nuevo := v_stock_anterior + v_dup_stock;

    UPDATE mototech.productos
    SET
        codigo = COALESCE(NULLIF(trim(codigo), ''), v_meta_codigo),
        codigo_barra = COALESCE(NULLIF(trim(codigo_barra), ''), v_meta_codigo_barra),
        categoria = COALESCE(NULLIF(trim(categoria), ''), v_meta_categoria),
        marca = COALESCE(NULLIF(trim(marca), ''), v_meta_marca),
        modelo = COALESCE(NULLIF(trim(modelo), ''), v_meta_modelo),
        talla = COALESCE(NULLIF(trim(talla), ''), v_meta_talla),
        color = COALESCE(NULLIF(trim(color), ''), v_meta_color),
        descripcion = COALESCE(NULLIF(trim(descripcion), ''), v_meta_descripcion),
        unidad_medida = COALESCE(NULLIF(trim(unidad_medida), ''), v_meta_unidad, 'und'),
        tipo_venta = COALESCE(NULLIF(trim(tipo_venta), ''), v_meta_tipo_venta, 'UNIDAD'),
        costo = CASE WHEN COALESCE(costo, 0) = 0 AND v_meta_costo IS NOT NULL THEN v_meta_costo ELSE costo END,
        precio = CASE WHEN COALESCE(precio, 0) = 0 AND v_meta_precio IS NOT NULL THEN v_meta_precio ELSE precio END,
        precio_taller = CASE WHEN COALESCE(precio_taller, 0) = 0 AND v_meta_precio_taller IS NOT NULL THEN v_meta_precio_taller ELSE precio_taller END,
        stock = v_stock_nuevo,
        activo = true,
        updated_at = NOW()
    WHERE id = p_keep_id;

    v_delta := v_stock_nuevo - v_stock_anterior;

    IF v_delta <> 0 THEN
        INSERT INTO mototech.inventario_movimientos (
            producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
        ) VALUES (
            p_keep_id,
            v_keep.nombre,
            'ajuste',
            ABS(v_delta),
            v_stock_anterior,
            v_stock_nuevo,
            'Consolidación de duplicados (' || cardinality(v_dup_ids) || '): ' || array_to_string(v_dup_ids, ', ')
        );
    END IF;

    RETURN jsonb_build_object(
        'schema', 'mototech',
        'keep_id', p_keep_id,
        'merged_dup_ids', v_dup_ids,
        'merged_count', cardinality(v_dup_ids),
        'stock_anterior', v_stock_anterior,
        'stock_nuevo', v_stock_nuevo,
        'relinked', jsonb_build_object(
            'sales_order_items', v_sales_moved,
            'purchase_order_items', v_purchases_moved,
            'inventario_movimientos', v_movs_moved,
            'apartados_items', v_apartados_moved
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION mototech.fn_merge_duplicate_productos(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.fn_merge_duplicate_productos(UUID, UUID[]) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. RESPALDO PREVENTIVO Y LIMPIEZA TRANSACCIONAL SEGURA DE STOCK Y CÓDIGOS
--    Se respalda antes de modificar datos; idempotente en re-ejecuciones.
-- ------------------------------------------------------------------------------
BEGIN;

-- 4A. Tablas de respaldo (solo se crean si aún no existen, preservando la foto original)
DO $$
BEGIN
    IF to_regclass('public.productos_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.productos_backup_pre_cleanup AS TABLE public.productos';
    END IF;
    IF to_regclass('mototech.productos_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE mototech.productos_backup_pre_cleanup AS TABLE mototech.productos';
    END IF;
END $$;

-- 4B. Normalizar espacios en nombres y convertir codigo/codigo_barra vacíos ('') a NULL
--     (No recorta códigos no vacíos si colisionarían antes de fusionar duplicados)
UPDATE public.productos
SET nombre = regexp_replace(trim(nombre), '\s+', ' ', 'g')
WHERE nombre <> regexp_replace(trim(nombre), '\s+', ' ', 'g');

UPDATE public.productos
SET codigo = NULL
WHERE codigo IS NOT NULL AND trim(codigo) = '';

UPDATE mototech.productos
SET nombre = regexp_replace(trim(nombre), '\s+', ' ', 'g')
WHERE nombre <> regexp_replace(trim(nombre), '\s+', ' ', 'g');

UPDATE mototech.productos
SET codigo = NULL
WHERE codigo IS NOT NULL AND trim(codigo) = '';

UPDATE mototech.productos
SET codigo_barra = NULL
WHERE codigo_barra IS NOT NULL AND trim(codigo_barra) = '';

-- 4C. Resincronizar public.productos.stock_empacado desde paquetes DISPONIBLE
--     (trg_sync_total_stock recalcula public.productos.stock automáticamente)
DO $$
DECLARE
    r RECORD;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
BEGIN
    FOR r IN
        SELECT
            p.id,
            p.nombre,
            COALESCE(p.stock, 0) AS stock_actual,
            COALESCE(p.stock_empacado, 0) AS stock_empacado_actual,
            COALESCE((
                SELECT SUM(pq.peso)
                FROM public.paquetes pq
                WHERE pq.producto_id = p.id AND pq.estado = 'DISPONIBLE'
            ), 0) AS empacado_real
        FROM public.productos p
        WHERE COALESCE(p.stock_empacado, 0) <> COALESCE((
            SELECT SUM(pq.peso)
            FROM public.paquetes pq
            WHERE pq.producto_id = p.id AND pq.estado = 'DISPONIBLE'
        ), 0)
        FOR UPDATE OF p
    LOOP
        v_stock_anterior := r.stock_actual;

        UPDATE public.productos
        SET stock_empacado = r.empacado_real,
            updated_at = NOW()
        WHERE id = r.id
        RETURNING stock INTO v_stock_nuevo;

        v_delta := COALESCE(v_stock_nuevo, 0) - v_stock_anterior;
        IF v_delta <> 0 THEN
            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                r.id,
                r.nombre,
                CASE WHEN v_delta > 0 THEN 'entrada' ELSE 'salida' END,
                ABS(v_delta),
                v_stock_anterior,
                v_stock_nuevo,
                'Ajuste - Resincronización de stock_empacado desde paquetes DISPONIBLE'
            );
        END IF;
    END LOOP;
END $$;

-- 4D. Limpiar residuales fraccionales verificados:
--     1) Polvo decimal (< 0.01) en cualquier producto.
--     2) Residual menor a 1 unidad (ej. 0.5 / -0.5) en productos estrictamente discretos (UNIDAD).
--     Nota: En productos de PESO (lbs/kg), 0.5 lb puede ser stock legítimo; usar la plantilla
--           comentada en 4E para los IDs verificados manualmente en auditoría.
DO $$
DECLARE
    r RECORD;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
BEGIN
    -- public.productos (ajuste sobre stock_granel)
    FOR r IN
        SELECT id, nombre, COALESCE(stock, 0) AS stock_actual, COALESCE(stock_granel, 0) AS granel_actual
        FROM public.productos
        WHERE (ABS(COALESCE(stock_granel, 0)) > 0 AND ABS(COALESCE(stock_granel, 0)) < 0.01)
           OR (
               upper(COALESCE(tipo_venta, '')) = 'UNIDAD'
               AND lower(COALESCE(unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete')
               AND ABS(COALESCE(stock_granel, 0)) > 0
               AND ABS(COALESCE(stock_granel, 0)) < 1
           )
        FOR UPDATE
    LOOP
        v_stock_anterior := r.stock_actual;

        UPDATE public.productos
        SET stock_granel = 0,
            updated_at = NOW()
        WHERE id = r.id
        RETURNING stock INTO v_stock_nuevo;

        v_delta := COALESCE(v_stock_nuevo, 0) - v_stock_anterior;
        IF v_delta <> 0 THEN
            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                r.id,
                r.nombre,
                CASE WHEN v_delta > 0 THEN 'entrada' ELSE 'salida' END,
                ABS(v_delta),
                v_stock_anterior,
                v_stock_nuevo,
                'Ajuste - Limpieza de stock residual fraccional en producto UNIDAD/decimal'
            );
        END IF;
    END LOOP;

    -- mototech.productos
    FOR r IN
        SELECT id, nombre, COALESCE(stock, 0) AS stock_actual
        FROM mototech.productos
        WHERE (ABS(COALESCE(stock, 0)) > 0 AND ABS(COALESCE(stock, 0)) < 0.01)
           OR (
               upper(COALESCE(tipo_venta, '')) = 'UNIDAD'
               AND lower(COALESCE(unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete', 'par', 'kit')
               AND ABS(COALESCE(stock, 0)) > 0
               AND ABS(COALESCE(stock, 0)) < 1
           )
        FOR UPDATE
    LOOP
        v_stock_anterior := r.stock_actual;
        v_stock_nuevo := 0;

        UPDATE mototech.productos
        SET stock = 0,
            updated_at = NOW()
        WHERE id = r.id;

        v_delta := v_stock_nuevo - v_stock_anterior;
        IF v_delta <> 0 THEN
            INSERT INTO mototech.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                r.id,
                r.nombre,
                CASE WHEN v_delta > 0 THEN 'entrada' ELSE 'salida' END,
                ABS(v_delta),
                v_stock_anterior,
                v_stock_nuevo,
                'Ajuste - Limpieza de stock residual fraccional en producto UNIDAD/decimal'
            );
        END IF;
    END LOOP;
END $$;

COMMIT;

-- ------------------------------------------------------------------------------
-- 4E. PLANTILLA OPCIONAL PARA LIMPIEZA MANUAL DE STOCK VERIFICADO (ej. 0.5 en PESO)
--     Descomenta y coloca los UUID verificados desde audit_duplicates_and_stock.sql.
-- ------------------------------------------------------------------------------
/*
BEGIN;
DO $$
DECLARE
    v_target_ids UUID[] := ARRAY[
        -- '00000000-0000-0000-0000-000000000000'::UUID
    ];
    r RECORD;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
BEGIN
    FOR r IN
        SELECT id, nombre, COALESCE(stock, 0) AS stock_actual
        FROM public.productos
        WHERE id = ANY(v_target_ids)
        FOR UPDATE
    LOOP
        UPDATE public.productos
        SET stock_granel = 0, updated_at = NOW()
        WHERE id = r.id
        RETURNING stock INTO v_stock_nuevo;

        v_delta := COALESCE(v_stock_nuevo, 0) - r.stock_actual;
        IF v_delta <> 0 THEN
            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                r.id,
                r.nombre,
                CASE WHEN v_delta > 0 THEN 'entrada' ELSE 'salida' END,
                ABS(v_delta),
                r.stock_actual,
                v_stock_nuevo,
                'Ajuste manual - Limpieza de stock residual verificado (0.5 / descuadre)'
            );
        END IF;
    END LOOP;
END $$;
COMMIT;
*/

-- ------------------------------------------------------------------------------
-- 5. EJEMPLOS DE USO PARA FUSIONAR DUPLICADOS REPORTADOS POR LA AUDITORÍA
--    Ejecutar dentro de una transacción por lote después de revisar audit_*.sql:
-- ------------------------------------------------------------------------------
/*
BEGIN;
SELECT public.fn_merge_duplicate_productos(
    '<keep_id>'::UUID,
    ARRAY['<dup_id_1>'::UUID, '<dup_id_2>'::UUID]
);
SELECT mototech.fn_merge_duplicate_productos(
    '<keep_id>'::UUID,
    ARRAY['<dup_id_1>'::UUID]
);
COMMIT;
*/
