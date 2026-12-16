-- ==============================================================================
-- LIMPIEZA DE PAQUETES POR MAL INGRESO (Esquema public · Carnicería)
-- Tablas: public.paquetes, public.lotes, public.productos,
--         public.sales_order_items, public.inventario_movimientos
--
-- INSTRUCCIONES DE USO EN SUPABASE SQL EDITOR:
--   1. Ejecuta la SECCIÓN 1 (Auditoría de solo lectura) para identificar los
--      paquetes/lotes con mal ingreso (`producto_id`, `lote_id`, códigos o fechas).
--   2. Elige y descomenta SOLO UNO de los bloques comentados de la SECCIÓN 2
--      (Opción A = mal ingreso / stock fantasma; Opción B = devolver peso a granel)
--      o la SECCIÓN 3 (reset total de bandeja DISPONIBLE sin tocar VENDIDO).
--   3. Ejecuta la SECCIÓN 4 (Verificación post-limpieza) para confirmar que
--      stock = stock_granel + stock_empacado y stock_empacado = SUM(DISPONIBLE).
-- ==============================================================================

-- ==============================================================================
-- SECCIÓN 1 — AUDITORÍA DE PAQUETES Y LOTES (SOLO LECTURA)
-- ==============================================================================

-- 1A. Resumen de paquetes por producto y estado vs stock en public.productos
SELECT
    p.id AS producto_id,
    p.codigo,
    p.nombre AS producto,
    p.tipo_venta,
    p.unidad_medida,
    COALESCE(p.stock, 0) AS stock_total,
    COALESCE(p.stock_granel, 0) AS stock_granel,
    COALESCE(p.stock_empacado, 0) AS stock_empacado_producto,
    COALESCE(SUM(pq.peso) FILTER (WHERE pq.estado = 'DISPONIBLE'), 0) AS suma_disponible_paquetes,
    (COALESCE(p.stock_empacado, 0) - COALESCE(SUM(pq.peso) FILTER (WHERE pq.estado = 'DISPONIBLE'), 0)) AS desfase_empacado,
    COUNT(pq.id) FILTER (WHERE pq.estado = 'DISPONIBLE') AS cnt_disponible,
    COUNT(pq.id) FILTER (WHERE pq.estado = 'VENDIDO') AS cnt_vendido,
    COUNT(pq.id) FILTER (WHERE pq.estado = 'MERMA') AS cnt_merma,
    COUNT(pq.id) FILTER (WHERE pq.estado IN ('ANULADO', 'DEVUELTO')) AS cnt_otros,
    MIN(pq.created_at) FILTER (WHERE pq.estado = 'DISPONIBLE') AS primer_disponible_at,
    MAX(pq.created_at) FILTER (WHERE pq.estado = 'DISPONIBLE') AS ultimo_disponible_at
FROM public.productos p
LEFT JOIN public.paquetes pq ON pq.producto_id = p.id
WHERE pq.id IS NOT NULL
   OR COALESCE(p.stock_empacado, 0) <> 0
   OR p.tipo_venta = 'PAQUETE'
GROUP BY p.id, p.codigo, p.nombre, p.tipo_venta, p.unidad_medida, p.stock, p.stock_granel, p.stock_empacado
ORDER BY cnt_disponible DESC, p.nombre;

-- 1B. Detalle de paquetes DISPONIBLE (para ubicar lotes, códigos o rango de fechas)
SELECT
    pq.id AS paquete_id,
    pq.sub_codigo,
    pq.codigo_barras,
    pq.producto_id,
    p.nombre AS producto_nombre,
    pq.lote_id,
    l.codigo_lote,
    l.codigo_caja,
    pq.peso,
    pq.precio_por_unidad,
    pq.precio_total,
    pq.fecha_empaque,
    pq.fecha_vencimiento,
    pq.created_at,
    EXISTS (
        SELECT 1
        FROM public.sales_order_items soi
        WHERE soi.package_id = pq.id
    ) AS referenciado_en_ventas
FROM public.paquetes pq
JOIN public.productos p ON p.id = pq.producto_id
LEFT JOIN public.lotes l ON l.id = pq.lote_id
WHERE pq.estado = 'DISPONIBLE'
ORDER BY pq.created_at DESC, pq.sub_codigo DESC;

-- 1B-bis. Resumen de lotes existentes en public.lotes
SELECT
    l.id AS lote_id,
    l.codigo_lote,
    l.codigo_caja,
    l.producto_id,
    p.nombre AS producto_nombre,
    l.peso_recibido,
    l.created_at,
    COUNT(pq.id) AS total_paquetes,
    COUNT(pq.id) FILTER (WHERE pq.estado = 'DISPONIBLE') AS paquetes_disponibles,
    COUNT(pq.id) FILTER (WHERE pq.estado = 'VENDIDO') AS paquetes_vendidos,
    COALESCE(SUM(pq.peso) FILTER (WHERE pq.estado = 'DISPONIBLE'), 0) AS peso_disponible
FROM public.lotes l
LEFT JOIN public.productos p ON p.id = l.producto_id
LEFT JOIN public.paquetes pq ON pq.lote_id = l.id
GROUP BY l.id, l.codigo_lote, l.codigo_caja, l.producto_id, p.nombre, l.peso_recibido, l.created_at
ORDER BY l.created_at DESC;

-- 1C. Verificar paquetes DISPONIBLE referenciados en sales_order_items (ej. borradores/ofertas)
SELECT
    pq.id AS paquete_id,
    pq.sub_codigo,
    pq.codigo_barras,
    pq.estado,
    pq.peso,
    soi.id AS sales_order_item_id,
    so.id AS order_id,
    so.invoice_number,
    so.status AS order_status,
    so.created_at AS order_created_at
FROM public.paquetes pq
JOIN public.sales_order_items soi ON soi.package_id = pq.id
JOIN public.sales_orders so ON so.id = soi.order_id
WHERE pq.estado = 'DISPONIBLE'
ORDER BY so.created_at DESC;

-- 1C-bis. Últimos movimientos de empaquetado / paquetes en inventario_movimientos
SELECT
    im.id,
    im.producto_id,
    im.producto_nombre,
    im.tipo,
    im.cantidad,
    im.stock_anterior,
    im.stock_nuevo,
    im.motivo,
    im.created_at
FROM public.inventario_movimientos im
WHERE im.motivo ILIKE '%Paquete%'
   OR im.motivo ILIKE '%Empaquetado%'
ORDER BY im.created_at DESC
LIMIT 100;

-- 1D. Auditoría de paquetes marcados como MERMA (para identificar mermas por mal ingreso)
SELECT
    pq.id AS paquete_id,
    pq.sub_codigo,
    pq.codigo_barras,
    pq.producto_id,
    p.nombre AS producto_nombre,
    pq.lote_id,
    l.codigo_lote,
    pq.peso,
    pq.precio_por_unidad,
    pq.precio_total,
    pq.created_at AS paquete_creado_at,
    pq.updated_at AS paquete_actualizado_at,
    EXISTS (
        SELECT 1
        FROM public.sales_order_items soi
        WHERE soi.package_id = pq.id
    ) AS referenciado_en_ventas,
    merma_mov.id AS movimiento_merma_id,
    merma_mov.cantidad AS movimiento_merma_cantidad,
    merma_mov.motivo AS motivo_merma,
    merma_mov.created_at AS merma_registrada_at
FROM public.paquetes pq
JOIN public.productos p ON p.id = pq.producto_id
LEFT JOIN public.lotes l ON l.id = pq.lote_id
LEFT JOIN LATERAL (
    SELECT im.id, im.cantidad, im.motivo, im.created_at
    FROM public.inventario_movimientos im
    WHERE im.producto_id = pq.producto_id
      AND im.motivo LIKE 'Merma - Paquete ' || pq.sub_codigo || '%'
    ORDER BY im.created_at DESC, im.id DESC
    LIMIT 1
) merma_mov ON TRUE
WHERE pq.estado = 'MERMA'
ORDER BY pq.updated_at DESC, pq.created_at DESC;


-- ==============================================================================
-- SECCIÓN 2 — LIMPIEZA SELECTIVA (DESCOMENTAR SOLO LA OPCIÓN QUE CORRESPONDA)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- OPCIÓN A: MAL INGRESO / STOCK FANTASMA (NO devuelve peso a stock_granel)
-- Úsala cuando los paquetes se ingresaron por error/duplicado y ese peso NO
-- existía realmente en inventario a granel.
-- ------------------------------------------------------------------------------
/*
BEGIN;

DO $$
BEGIN
    IF to_regclass('public.paquetes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.paquetes_backup_pre_cleanup AS TABLE public.paquetes';
    END IF;
    IF to_regclass('public.lotes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.lotes_backup_pre_cleanup AS TABLE public.lotes';
    END IF;
END $$;

DO $$
DECLARE
    -- Define al menos UNO de estos filtros según la Sección 1:
    v_producto_id UUID := NULL;          -- Ej. '00000000-0000-0000-0000-000000000000'::UUID
    v_lote_id     UUID := NULL;          -- Ej. '00000000-0000-0000-0000-000000000000'::UUID
    v_desde       TIMESTAMPTZ := NULL;   -- Ej. '2026-12-16 00:00:00-06'::TIMESTAMPTZ
    v_hasta       TIMESTAMPTZ := NULL;   -- Ej. '2026-12-16 23:59:59-06'::TIMESTAMPTZ
    v_sub_codigos TEXT[] := ARRAY[]::TEXT[];      -- Ej. ARRAY['PAQ-000101', 'PAQ-000102']
    v_codigos_barras TEXT[] := ARRAY[]::TEXT[];   -- Ej. ARRAY['200000000101']
    v_delete_orphan_lotes BOOLEAN := TRUE;

    v_affected_productos UUID[];
    v_affected_lotes UUID[];
    v_deleted_count INT := 0;
    r RECORD;
    v_empacado_real NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
BEGIN
    IF v_producto_id IS NULL
       AND v_lote_id IS NULL
       AND v_desde IS NULL
       AND v_hasta IS NULL
       AND COALESCE(cardinality(v_sub_codigos), 0) = 0
       AND COALESCE(cardinality(v_codigos_barras), 0) = 0 THEN
        RAISE EXCEPTION 'SELECTIVE_FILTER_REQUIRED: define al menos un filtro en Opción A antes de ejecutar';
    END IF;

    CREATE TEMP TABLE tmp_paquetes_to_delete (
        id UUID,
        producto_id UUID,
        lote_id UUID,
        peso NUMERIC
    ) ON COMMIT DROP;

    WITH deleted AS (
        DELETE FROM public.paquetes pq
        WHERE pq.estado = 'DISPONIBLE'
          AND (v_producto_id IS NULL OR pq.producto_id = v_producto_id)
          AND (v_lote_id IS NULL OR pq.lote_id = v_lote_id)
          AND (v_desde IS NULL OR pq.created_at >= v_desde)
          AND (v_hasta IS NULL OR pq.created_at <= v_hasta)
          AND (COALESCE(cardinality(v_sub_codigos), 0) = 0 OR pq.sub_codigo = ANY(v_sub_codigos))
          AND (COALESCE(cardinality(v_codigos_barras), 0) = 0 OR pq.codigo_barras = ANY(v_codigos_barras))
          AND NOT EXISTS (
              SELECT 1
              FROM public.sales_order_items soi
              WHERE soi.package_id = pq.id
          )
        RETURNING pq.id, pq.producto_id, pq.lote_id, pq.peso
    )
    INSERT INTO tmp_paquetes_to_delete (id, producto_id, lote_id, peso)
    SELECT id, producto_id, lote_id, peso FROM deleted;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    SELECT
        COALESCE(ARRAY_AGG(DISTINCT producto_id), '{}'::UUID[]),
        COALESCE(ARRAY_AGG(DISTINCT lote_id) FILTER (WHERE lote_id IS NOT NULL), '{}'::UUID[])
    INTO v_affected_productos, v_affected_lotes
    FROM tmp_paquetes_to_delete;

    IF v_delete_orphan_lotes AND COALESCE(cardinality(v_affected_lotes), 0) > 0 THEN
        DELETE FROM public.lotes l
        WHERE l.id = ANY(v_affected_lotes)
          AND NOT EXISTS (
              SELECT 1 FROM public.paquetes pq WHERE pq.lote_id = l.id
          );
    END IF;

    -- Resincronizar stock_empacado desde paquetes DISPONIBLE restantes
    -- (trg_sync_total_stock recalcula public.productos.stock = stock_granel + stock_empacado)
    FOR r IN
        SELECT p.id, p.nombre, COALESCE(p.stock, 0) AS stock_actual
        FROM public.productos p
        WHERE p.id = ANY(v_affected_productos)
        ORDER BY p.id
        FOR UPDATE
    LOOP
        v_stock_anterior := r.stock_actual;

        SELECT COALESCE(SUM(pq.peso), 0)
        INTO v_empacado_real
        FROM public.paquetes pq
        WHERE pq.producto_id = r.id
          AND pq.estado = 'DISPONIBLE';

        UPDATE public.productos
        SET stock_empacado = v_empacado_real,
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
                'Limpieza de paquetes por mal ingreso'
            );
        END IF;
    END LOOP;

    RAISE NOTICE 'Opción A completada: % paquete(s) DISPONIBLE eliminados sin devolver peso a granel.', v_deleted_count;
END $$;

COMMIT;
*/

-- ------------------------------------------------------------------------------
-- OPCIÓN B: EMPACADO POR ERROR DESDE CARNE REAL (SÍ devuelve peso a stock_granel)
-- Úsala cuando la carne física SÍ existe a granel y solo se empaquetó por error.
-- ------------------------------------------------------------------------------
/*
BEGIN;

DO $$
BEGIN
    IF to_regclass('public.paquetes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.paquetes_backup_pre_cleanup AS TABLE public.paquetes';
    END IF;
    IF to_regclass('public.lotes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.lotes_backup_pre_cleanup AS TABLE public.lotes';
    END IF;
END $$;

DO $$
DECLARE
    -- Define al menos UNO de estos filtros según la Sección 1:
    v_producto_id UUID := NULL;          -- Ej. '00000000-0000-0000-0000-000000000000'::UUID
    v_lote_id     UUID := NULL;          -- Ej. '00000000-0000-0000-0000-000000000000'::UUID
    v_desde       TIMESTAMPTZ := NULL;   -- Ej. '2026-12-16 00:00:00-06'::TIMESTAMPTZ
    v_hasta       TIMESTAMPTZ := NULL;   -- Ej. '2026-12-16 23:59:59-06'::TIMESTAMPTZ
    v_sub_codigos TEXT[] := ARRAY[]::TEXT[];      -- Ej. ARRAY['PAQ-000101', 'PAQ-000102']
    v_codigos_barras TEXT[] := ARRAY[]::TEXT[];   -- Ej. ARRAY['200000000101']
    v_delete_orphan_lotes BOOLEAN := TRUE;

    v_affected_lotes UUID[];
    v_deleted_count INT := 0;
    r RECORD;
    v_empacado_real NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
BEGIN
    IF v_producto_id IS NULL
       AND v_lote_id IS NULL
       AND v_desde IS NULL
       AND v_hasta IS NULL
       AND COALESCE(cardinality(v_sub_codigos), 0) = 0
       AND COALESCE(cardinality(v_codigos_barras), 0) = 0 THEN
        RAISE EXCEPTION 'SELECTIVE_FILTER_REQUIRED: define al menos un filtro en Opción B antes de ejecutar';
    END IF;

    CREATE TEMP TABLE tmp_paquetes_to_return (
        id UUID,
        producto_id UUID,
        lote_id UUID,
        peso NUMERIC
    ) ON COMMIT DROP;

    WITH deleted AS (
        DELETE FROM public.paquetes pq
        WHERE pq.estado = 'DISPONIBLE'
          AND (v_producto_id IS NULL OR pq.producto_id = v_producto_id)
          AND (v_lote_id IS NULL OR pq.lote_id = v_lote_id)
          AND (v_desde IS NULL OR pq.created_at >= v_desde)
          AND (v_hasta IS NULL OR pq.created_at <= v_hasta)
          AND (COALESCE(cardinality(v_sub_codigos), 0) = 0 OR pq.sub_codigo = ANY(v_sub_codigos))
          AND (COALESCE(cardinality(v_codigos_barras), 0) = 0 OR pq.codigo_barras = ANY(v_codigos_barras))
          AND NOT EXISTS (
              SELECT 1
              FROM public.sales_order_items soi
              WHERE soi.package_id = pq.id
          )
        RETURNING pq.id, pq.producto_id, pq.lote_id, pq.peso
    )
    INSERT INTO tmp_paquetes_to_return (id, producto_id, lote_id, peso)
    SELECT id, producto_id, lote_id, peso FROM deleted;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    CREATE TEMP TABLE tmp_peso_por_producto ON COMMIT DROP AS
    SELECT producto_id, COALESCE(SUM(peso), 0) AS peso_devolver
    FROM tmp_paquetes_to_return
    GROUP BY producto_id;

    SELECT COALESCE(ARRAY_AGG(DISTINCT lote_id) FILTER (WHERE lote_id IS NOT NULL), '{}'::UUID[])
    INTO v_affected_lotes
    FROM tmp_paquetes_to_return;

    IF v_delete_orphan_lotes AND COALESCE(cardinality(v_affected_lotes), 0) > 0 THEN
        DELETE FROM public.lotes l
        WHERE l.id = ANY(v_affected_lotes)
          AND NOT EXISTS (
              SELECT 1 FROM public.paquetes pq WHERE pq.lote_id = l.id
          );
    END IF;

    -- Devolver peso a stock_granel y resincronizar stock_empacado desde paquetes DISPONIBLE restantes
    FOR r IN
        SELECT p.id, p.nombre, COALESCE(p.stock, 0) AS stock_actual, COALESCE(p.stock_granel, 0) AS granel_actual, t.peso_devolver
        FROM public.productos p
        JOIN tmp_peso_por_producto t ON t.producto_id = p.id
        ORDER BY p.id
        FOR UPDATE OF p
    LOOP
        v_stock_anterior := r.stock_actual;

        SELECT COALESCE(SUM(pq.peso), 0)
        INTO v_empacado_real
        FROM public.paquetes pq
        WHERE pq.producto_id = r.id
          AND pq.estado = 'DISPONIBLE';

        UPDATE public.productos
        SET stock_granel = r.granel_actual + r.peso_devolver,
            stock_empacado = v_empacado_real,
            updated_at = NOW()
        WHERE id = r.id
        RETURNING stock INTO v_stock_nuevo;

        IF r.peso_devolver > 0 THEN
            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                r.id,
                r.nombre,
                'ajuste',
                r.peso_devolver,
                v_stock_anterior,
                v_stock_nuevo,
                'Limpieza de paquetes por mal ingreso (reintegro a stock_granel)'
            );
        END IF;
    END LOOP;

    RAISE NOTICE 'Opción B completada: % paquete(s) DISPONIBLE eliminados y peso reintegrado a granel.', v_deleted_count;
END $$;

COMMIT;
*/


-- ==============================================================================
-- SECCIÓN 3 — LIMPIEZA TOTAL DE PAQUETES DISPONIBLES (RESET BANDEJA DISPONIBLE)
--   Mantiene intacto el historial de paquetes VENDIDO / MERMA / DEVUELTO / ANULADO.
--   DESCOMENTAR SOLO SI SE DESEA LIMPIAR TODA LA BANDEJA DISPONIBLE POR MAL INGRESO.
-- ==============================================================================
/*
BEGIN;

DO $$
BEGIN
    IF to_regclass('public.paquetes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.paquetes_backup_pre_cleanup AS TABLE public.paquetes';
    END IF;
    IF to_regclass('public.lotes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.lotes_backup_pre_cleanup AS TABLE public.lotes';
    END IF;
END $$;

DO $$
DECLARE
    v_delete_orphan_lotes BOOLEAN := TRUE;
    v_deleted_count INT := 0;
    v_affected_lotes UUID[];
    r RECORD;
    v_empacado_real NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_delta NUMERIC;
BEGIN
    CREATE TEMP TABLE tmp_all_disp_paquetes (
        id UUID,
        producto_id UUID,
        lote_id UUID,
        peso NUMERIC
    ) ON COMMIT DROP;

    WITH deleted AS (
        DELETE FROM public.paquetes pq
        WHERE pq.estado = 'DISPONIBLE'
          AND NOT EXISTS (
              SELECT 1
              FROM public.sales_order_items soi
              WHERE soi.package_id = pq.id
          )
        RETURNING pq.id, pq.producto_id, pq.lote_id, pq.peso
    )
    INSERT INTO tmp_all_disp_paquetes (id, producto_id, lote_id, peso)
    SELECT id, producto_id, lote_id, peso FROM deleted;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    SELECT COALESCE(ARRAY_AGG(DISTINCT lote_id) FILTER (WHERE lote_id IS NOT NULL), '{}'::UUID[])
    INTO v_affected_lotes
    FROM tmp_all_disp_paquetes;

    IF v_delete_orphan_lotes AND COALESCE(cardinality(v_affected_lotes), 0) > 0 THEN
        DELETE FROM public.lotes l
        WHERE l.id = ANY(v_affected_lotes)
          AND NOT EXISTS (
              SELECT 1 FROM public.paquetes pq WHERE pq.lote_id = l.id
          );
    END IF;

    -- Resincronizar stock_empacado en todos los productos afectados o con desfase
    -- (trg_sync_total_stock recalcula public.productos.stock automáticamente)
    FOR r IN
        SELECT
            p.id,
            p.nombre,
            COALESCE(p.stock, 0) AS stock_actual,
            COALESCE(p.stock_empacado, 0) AS stock_empacado_actual,
            COALESCE((
                SELECT SUM(pq.peso)
                FROM public.paquetes pq
                WHERE pq.producto_id = p.id
                  AND pq.estado = 'DISPONIBLE'
            ), 0) AS empacado_real
        FROM public.productos p
        WHERE COALESCE(p.stock_empacado, 0) <> COALESCE((
            SELECT SUM(pq.peso)
            FROM public.paquetes pq
            WHERE pq.producto_id = p.id
              AND pq.estado = 'DISPONIBLE'
        ), 0)
        ORDER BY p.id
        FOR UPDATE OF p
    LOOP
        v_stock_anterior := r.stock_actual;
        v_empacado_real := r.empacado_real;

        UPDATE public.productos
        SET stock_empacado = v_empacado_real,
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
                'Limpieza total de paquetes DISPONIBLE por mal ingreso'
            );
        END IF;
    END LOOP;

    RAISE NOTICE 'Limpieza total completada: % paquete(s) DISPONIBLE eliminados (VENDIDO intacto).', v_deleted_count;
END $$;

COMMIT;
*/


-- ==============================================================================
-- SECCIÓN 3B — LIMPIEZA DE PAQUETES MERMA INGRESADOS POR ERROR
--   Elimina paquetes con estado = 'MERMA' no referenciados en ventas
--   (sales_order_items.package_id), respalda lotes/paquetes/movimientos y
--   opcionalmente limpia las filas 'Merma - Paquete <sub_codigo>%' del Kardex.
--   IMPORTANTE: NO modifica stock_empacado ni stock_granel porque los paquetes
--               MERMA ya fueron descontados de stock_empacado al marcarse.
--   DESCOMENTAR PARA EJECUTAR.
-- ==============================================================================
/*
BEGIN;

DO $$
BEGIN
    IF to_regclass('public.paquetes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.paquetes_backup_pre_cleanup AS TABLE public.paquetes';
    END IF;
    IF to_regclass('public.lotes_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.lotes_backup_pre_cleanup AS TABLE public.lotes';
    END IF;
    IF to_regclass('public.inventario_movimientos_backup_pre_cleanup') IS NULL THEN
        EXECUTE 'CREATE TABLE public.inventario_movimientos_backup_pre_cleanup AS TABLE public.inventario_movimientos';
    END IF;
END $$;

DO $$
DECLARE
    -- Filtros opcionales: si todos quedan NULL/vacíos, limpia TODOS los MERMA sin referencia en ventas
    v_producto_id          UUID := NULL;                -- Ej. '00000000-0000-0000-0000-000000000000'::UUID
    v_desde                TIMESTAMPTZ := NULL;         -- Ej. '2026-12-16 00:00:00-06'::TIMESTAMPTZ
    v_hasta                TIMESTAMPTZ := NULL;         -- Ej. '2026-12-16 23:59:59-06'::TIMESTAMPTZ
    v_sub_codigos          TEXT[] := ARRAY[]::TEXT[];   -- Ej. ARRAY['PAQ-000101', 'PAQ-000102']
    v_delete_orphan_lotes  BOOLEAN := TRUE;
    v_limpiar_kardex_merma BOOLEAN := TRUE;

    v_deleted_paquetes INT := 0;
    v_deleted_kardex   INT := 0;
    v_affected_lotes   UUID[];
BEGIN
    CREATE TEMP TABLE tmp_merma_paquetes (
        id          UUID,
        producto_id UUID,
        lote_id     UUID,
        sub_codigo  TEXT,
        peso        NUMERIC
    ) ON COMMIT DROP;

    -- Nunca eliminar paquetes MERMA vinculados a ventas/devoluciones en sales_order_items
    WITH deleted AS (
        DELETE FROM public.paquetes pq
        WHERE pq.estado = 'MERMA'
          AND (v_producto_id IS NULL OR pq.producto_id = v_producto_id)
          AND (v_desde IS NULL OR COALESCE(pq.updated_at, pq.created_at) >= v_desde)
          AND (v_hasta IS NULL OR COALESCE(pq.updated_at, pq.created_at) <= v_hasta)
          AND (COALESCE(cardinality(v_sub_codigos), 0) = 0 OR pq.sub_codigo = ANY(v_sub_codigos))
          AND NOT EXISTS (
              SELECT 1
              FROM public.sales_order_items soi
              WHERE soi.package_id = pq.id
          )
        RETURNING pq.id, pq.producto_id, pq.lote_id, pq.sub_codigo, pq.peso
    )
    INSERT INTO tmp_merma_paquetes (id, producto_id, lote_id, sub_codigo, peso)
    SELECT id, producto_id, lote_id, sub_codigo, peso FROM deleted;

    GET DIAGNOSTICS v_deleted_paquetes = ROW_COUNT;

    SELECT COALESCE(ARRAY_AGG(DISTINCT lote_id) FILTER (WHERE lote_id IS NOT NULL), '{}'::UUID[])
    INTO v_affected_lotes
    FROM tmp_merma_paquetes;

    IF v_delete_orphan_lotes AND COALESCE(cardinality(v_affected_lotes), 0) > 0 THEN
        DELETE FROM public.lotes l
        WHERE l.id = ANY(v_affected_lotes)
          AND NOT EXISTS (
              SELECT 1 FROM public.paquetes pq WHERE pq.lote_id = l.id
          );
    END IF;

    IF v_limpiar_kardex_merma AND v_deleted_paquetes > 0 THEN
        DELETE FROM public.inventario_movimientos im
        USING tmp_merma_paquetes t
        WHERE im.producto_id = t.producto_id
          AND im.motivo LIKE 'Merma - Paquete ' || t.sub_codigo || '%';

        GET DIAGNOSTICS v_deleted_kardex = ROW_COUNT;
    END IF;

    RAISE NOTICE 'Limpieza MERMA completada: % paquete(s) eliminados, % movimiento(s) Kardex de merma eliminados (stock_empacado/stock_granel intactos).',
        v_deleted_paquetes, v_deleted_kardex;
END $$;

COMMIT;
*/


-- ==============================================================================
-- SECCIÓN 4 — VERIFICACIÓN POST-LIMPIEZA (SOLO LECTURA)
-- ==============================================================================

-- 4A. Confirmar integridad stock = stock_granel + stock_empacado
--     y stock_empacado = SUM(DISPONIBLE paquetes.peso)
WITH paq_disp AS (
    SELECT
        producto_id,
        COUNT(*) AS paquetes_disponibles,
        COALESCE(SUM(peso), 0) AS peso_disponible
    FROM public.paquetes
    WHERE estado = 'DISPONIBLE'
    GROUP BY producto_id
)
SELECT
    p.id,
    p.codigo,
    p.nombre,
    COALESCE(p.stock, 0) AS stock_total,
    COALESCE(p.stock_granel, 0) AS stock_granel,
    COALESCE(p.stock_empacado, 0) AS stock_empacado,
    COALESCE(pd.paquetes_disponibles, 0) AS paquetes_disponibles,
    COALESCE(pd.peso_disponible, 0) AS suma_paquetes_disponibles,
    (COALESCE(p.stock, 0) - (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0))) AS diff_total_vs_suma,
    (COALESCE(p.stock_empacado, 0) - COALESCE(pd.peso_disponible, 0)) AS diff_empacado_vs_paquetes
FROM public.productos p
LEFT JOIN paq_disp pd ON pd.producto_id = p.id
WHERE COALESCE(p.stock, 0) <> (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0))
   OR COALESCE(p.stock_empacado, 0) <> COALESCE(pd.peso_disponible, 0)
   OR pd.producto_id IS NOT NULL
ORDER BY p.nombre;

-- 4B. Conteo global de paquetes por estado (confirma que VENDIDO permanece intacto)
SELECT
    estado,
    COUNT(*) AS cantidad_paquetes,
    COALESCE(SUM(peso), 0) AS peso_total
FROM public.paquetes
GROUP BY estado
ORDER BY estado;
