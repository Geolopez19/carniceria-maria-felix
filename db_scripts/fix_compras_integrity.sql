-- ==============================================================================
-- FASE 3 · INTEGRIDAD DE COMPRAS, IVA POR ÍTEM Y ACTUALIZACIÓN ATÓMICA DE STOCK
-- Esquemas cubiertos: public (Carnicería) y mototech (JyG MotoTech)
-- Script idempotente — ejecutar en el SQL Editor de Supabase.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. AGREGAR tax_rate A purchase_order_items EN AMBOS ESQUEMAS
-- ------------------------------------------------------------------------------
ALTER TABLE public.purchase_order_items
    ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) DEFAULT 0;

ALTER TABLE mototech.purchase_order_items
    ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) DEFAULT 0;

-- ------------------------------------------------------------------------------
-- 2. RPC ATÓMICO DE STOCK PARA COMPRAS — public (Carnicería)
--    Agrega ítems por product_id, bloquea productos en orden determinístico (id),
--    actualiza stock_granel (trg_sync_total_stock recalcula stock) y costo,
--    y registra movimiento exacto en inventario_movimientos.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_apply_purchase_stock_delta(
    p_purchase_id UUID,
    p_items JSONB,
    p_direction TEXT DEFAULT 'in',
    p_motivo_prefix TEXT DEFAULT 'Compra'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_direction TEXT := lower(trim(COALESCE(p_direction, '')));
    v_motivo_prefix TEXT := COALESCE(NULLIF(trim(COALESCE(p_motivo_prefix, '')), ''), 'Compra');
    v_updated_count INT := 0;
    v_row RECORD;
    v_prod public.productos;
    v_signed_delta NUMERIC;
    v_stock_anterior NUMERIC;
    v_granel_nuevo NUMERIC;
    v_stock_nuevo NUMERIC;
    v_tipo TEXT;
    v_motivo TEXT;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado para actualizar stock de compras en carniceria';
    END IF;

    IF v_direction NOT IN ('in', 'out') THEN
        RAISE EXCEPTION 'INVALID_DIRECTION: p_direction debe ser ''in'' o ''out''';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RETURN jsonb_build_object(
            'updated_count', 0,
            'direction', v_direction
        );
    END IF;

    v_tipo := CASE WHEN v_direction = 'in' THEN 'entrada' ELSE 'salida' END;
    v_motivo := v_motivo_prefix || ' - Orden #' || COALESCE(p_purchase_id::text, '');

    FOR v_row IN
        WITH parsed AS (
            SELECT
                NULLIF(trim(elem.val->>'product_id'), '')::UUID AS product_id,
                NULLIF(trim(COALESCE(elem.val->>'product_name', '')), '') AS product_name,
                COALESCE(NULLIF(trim(COALESCE(elem.val->>'qty', '')), '')::NUMERIC, 0) AS qty,
                COALESCE(NULLIF(trim(COALESCE(elem.val->>'unit_cost', '')), '')::NUMERIC, 0) AS unit_cost,
                elem.ord
            FROM jsonb_array_elements(p_items) WITH ORDINALITY AS elem(val, ord)
        )
        SELECT
            p.product_id,
            ROUND(SUM(p.qty), 3) AS total_qty,
            (ARRAY_AGG(p.product_name ORDER BY p.ord DESC) FILTER (WHERE p.product_name IS NOT NULL))[1] AS item_name,
            (ARRAY_AGG(p.unit_cost ORDER BY p.ord DESC) FILTER (WHERE p.unit_cost > 0))[1] AS latest_unit_cost
        FROM parsed p
        WHERE p.product_id IS NOT NULL
          AND p.qty > 0
        GROUP BY p.product_id
        HAVING ROUND(SUM(p.qty), 3) > 0
        ORDER BY p.product_id ASC
    LOOP
        SELECT * INTO v_prod
        FROM public.productos
        WHERE id = v_row.product_id
        FOR UPDATE;

        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        v_stock_anterior := COALESCE(v_prod.stock, 0);
        v_signed_delta := CASE WHEN v_direction = 'in' THEN v_row.total_qty ELSE -v_row.total_qty END;
        v_granel_nuevo := ROUND(COALESCE(v_prod.stock_granel, v_prod.stock, 0) + v_signed_delta, 3);

        UPDATE public.productos
        SET
            stock_granel = v_granel_nuevo,
            costo = CASE
                WHEN v_direction = 'in' AND COALESCE(v_row.latest_unit_cost, 0) > 0 THEN v_row.latest_unit_cost
                ELSE costo
            END,
            updated_at = NOW()
        WHERE id = v_row.product_id
        RETURNING stock INTO v_stock_nuevo;

        v_stock_nuevo := ROUND(COALESCE(v_stock_nuevo, v_stock_anterior + v_signed_delta), 3);

        INSERT INTO public.inventario_movimientos (
            producto_id,
            producto_nombre,
            tipo,
            cantidad,
            stock_anterior,
            stock_nuevo,
            motivo
        ) VALUES (
            v_row.product_id,
            COALESCE(v_prod.nombre, v_row.item_name, 'Producto'),
            v_tipo,
            v_row.total_qty,
            v_stock_anterior,
            v_stock_nuevo,
            v_motivo
        );

        v_updated_count := v_updated_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'updated_count', v_updated_count,
        'direction', v_direction
    );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_apply_purchase_stock_delta(UUID, JSONB, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_apply_purchase_stock_delta(UUID, JSONB, TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. RPC ATÓMICO DE STOCK PARA COMPRAS — mototech (JyG MotoTech)
--    Agrega ítems por product_id, bloquea productos en orden determinístico (id),
--    actualiza stock y costo, y registra movimiento exacto en inventario_movimientos.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mototech.fn_apply_purchase_stock_delta(
    p_purchase_id UUID,
    p_items JSONB,
    p_direction TEXT DEFAULT 'in',
    p_motivo_prefix TEXT DEFAULT 'Compra'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_direction TEXT := lower(trim(COALESCE(p_direction, '')));
    v_motivo_prefix TEXT := COALESCE(NULLIF(trim(COALESCE(p_motivo_prefix, '')), ''), 'Compra');
    v_updated_count INT := 0;
    v_row RECORD;
    v_prod mototech.productos;
    v_signed_delta NUMERIC;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_tipo TEXT;
    v_motivo TEXT;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado para actualizar stock de compras en mototech';
    END IF;

    IF v_direction NOT IN ('in', 'out') THEN
        RAISE EXCEPTION 'INVALID_DIRECTION: p_direction debe ser ''in'' o ''out''';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RETURN jsonb_build_object(
            'updated_count', 0,
            'direction', v_direction
        );
    END IF;

    v_tipo := CASE WHEN v_direction = 'in' THEN 'entrada' ELSE 'salida' END;
    v_motivo := v_motivo_prefix || ' - Orden #' || COALESCE(p_purchase_id::text, '');

    FOR v_row IN
        WITH parsed AS (
            SELECT
                NULLIF(trim(elem.val->>'product_id'), '')::UUID AS product_id,
                NULLIF(trim(COALESCE(elem.val->>'product_name', '')), '') AS product_name,
                COALESCE(NULLIF(trim(COALESCE(elem.val->>'qty', '')), '')::NUMERIC, 0) AS qty,
                COALESCE(NULLIF(trim(COALESCE(elem.val->>'unit_cost', '')), '')::NUMERIC, 0) AS unit_cost,
                elem.ord
            FROM jsonb_array_elements(p_items) WITH ORDINALITY AS elem(val, ord)
        )
        SELECT
            p.product_id,
            ROUND(SUM(p.qty), 3) AS total_qty,
            (ARRAY_AGG(p.product_name ORDER BY p.ord DESC) FILTER (WHERE p.product_name IS NOT NULL))[1] AS item_name,
            (ARRAY_AGG(p.unit_cost ORDER BY p.ord DESC) FILTER (WHERE p.unit_cost > 0))[1] AS latest_unit_cost
        FROM parsed p
        WHERE p.product_id IS NOT NULL
          AND p.qty > 0
        GROUP BY p.product_id
        HAVING ROUND(SUM(p.qty), 3) > 0
        ORDER BY p.product_id ASC
    LOOP
        SELECT * INTO v_prod
        FROM mototech.productos
        WHERE id = v_row.product_id
        FOR UPDATE;

        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        v_stock_anterior := COALESCE(v_prod.stock, 0);
        v_signed_delta := CASE WHEN v_direction = 'in' THEN v_row.total_qty ELSE -v_row.total_qty END;
        v_stock_nuevo := ROUND(v_stock_anterior + v_signed_delta, 3);

        UPDATE mototech.productos
        SET
            stock = v_stock_nuevo,
            costo = CASE
                WHEN v_direction = 'in' AND COALESCE(v_row.latest_unit_cost, 0) > 0 THEN v_row.latest_unit_cost
                ELSE costo
            END,
            updated_at = NOW()
        WHERE id = v_row.product_id
        RETURNING stock INTO v_stock_nuevo;

        v_stock_nuevo := ROUND(COALESCE(v_stock_nuevo, v_stock_anterior + v_signed_delta), 3);

        INSERT INTO mototech.inventario_movimientos (
            producto_id,
            producto_nombre,
            tipo,
            cantidad,
            stock_anterior,
            stock_nuevo,
            motivo
        ) VALUES (
            v_row.product_id,
            COALESCE(v_prod.nombre, v_row.item_name, 'Producto'),
            v_tipo,
            v_row.total_qty,
            v_stock_anterior,
            v_stock_nuevo,
            v_motivo
        );

        v_updated_count := v_updated_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'updated_count', v_updated_count,
        'direction', v_direction
    );
END;
$$;

REVOKE ALL ON FUNCTION mototech.fn_apply_purchase_stock_delta(UUID, JSONB, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.fn_apply_purchase_stock_delta(UUID, JSONB, TEXT, TEXT) TO authenticated;
