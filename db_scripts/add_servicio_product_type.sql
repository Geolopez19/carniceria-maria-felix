-- ==============================================================================
-- TIPO DE PRODUCTO 'SERVICIO' (Envíos / Delivery / Servicios sin stock)
-- Esquemas cubiertos: public (Carnicería) y mototech (JyG MotoTech)
-- Script idempotente — ejecutar en el SQL Editor de Supabase.
--
-- Incluye:
--   1. Permitir 'SERVICIO' en tipo_venta de public.productos y mototech.productos.
--   2. Actualizar public.fn_finalize_order y mototech.fn_finalize_order para
--      omitir descuento de stock y registro Kardex ('salida') en ítems SERVICIO,
--      preservando stock_granel/negativo temporal, paquetes y lock de factura.
--   3. Actualizar public.fn_cancel_order y mototech.fn_cancel_order para omitir
--      reintegro de stock y registro Kardex ('entrada') en ítems SERVICIO,
--      preservando status = 'paid', cancelled_at, cancelled_by y paquetes.
--   4. Actualizar public.get_dashboard_summary y mototech.get_dashboard_summary
--      para excluir productos 'SERVICIO' de las alertas de stock bajo.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PERMITIR 'SERVICIO' EN tipo_venta (public y mototech)
-- ------------------------------------------------------------------------------

ALTER TABLE public.productos
    ADD COLUMN IF NOT EXISTS tipo_venta TEXT DEFAULT 'UNIDAD';

ALTER TABLE mototech.productos
    ADD COLUMN IF NOT EXISTS tipo_venta TEXT DEFAULT 'UNIDAD';

ALTER TABLE public.productos
    ALTER COLUMN tipo_venta SET DEFAULT 'UNIDAD';

ALTER TABLE mototech.productos
    ALTER COLUMN tipo_venta SET DEFAULT 'UNIDAD';

-- Normalizar mayúsculas/espacios existentes antes de recrear el CHECK constraint
UPDATE public.productos
SET tipo_venta = COALESCE(NULLIF(upper(trim(tipo_venta)), ''), 'UNIDAD')
WHERE tipo_venta IS NOT NULL
  AND tipo_venta <> COALESCE(NULLIF(upper(trim(tipo_venta)), ''), 'UNIDAD');

UPDATE mototech.productos
SET tipo_venta = COALESCE(NULLIF(upper(trim(tipo_venta)), ''), 'UNIDAD')
WHERE tipo_venta IS NOT NULL
  AND tipo_venta <> COALESCE(NULLIF(upper(trim(tipo_venta)), ''), 'UNIDAD');

-- Eliminar constraint conocido y cualquier otro CHECK existente sobre tipo_venta
ALTER TABLE public.productos DROP CONSTRAINT IF EXISTS productos_tipo_venta_check;
ALTER TABLE mototech.productos DROP CONSTRAINT IF EXISTS productos_tipo_venta_check;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT con.conname, ns.nspname, cls.relname
        FROM pg_constraint con
        JOIN pg_class cls ON cls.oid = con.conrelid
        JOIN pg_namespace ns ON ns.oid = cls.relnamespace
        WHERE con.contype = 'c'
          AND cls.relname = 'productos'
          AND ns.nspname IN ('public', 'mototech')
          AND pg_get_constraintdef(con.oid) ~* '\ytipo_venta\y'
    LOOP
        EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT IF EXISTS %I', r.nspname, r.relname, r.conname);
    END LOOP;
END $$;

ALTER TABLE public.productos
    ADD CONSTRAINT productos_tipo_venta_check
    CHECK (tipo_venta IN ('PESO', 'UNIDAD', 'PAQUETE', 'SERVICIO'));

ALTER TABLE mototech.productos
    ADD CONSTRAINT productos_tipo_venta_check
    CHECK (tipo_venta IN ('PESO', 'UNIDAD', 'PAQUETE', 'SERVICIO'));

-- Asegurar columnas de auditoría de cancelación (por compatibilidad si se corre aislado)
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS cancelled_by UUID;
ALTER TABLE mototech.sales_orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE mototech.sales_orders ADD COLUMN IF NOT EXISTS cancelled_by UUID;

-- ------------------------------------------------------------------------------
-- 2. ACTUALIZAR fn_finalize_order (public y mototech)
-- ------------------------------------------------------------------------------

-- 2A. public.fn_finalize_order: omite stock y Kardex para tipo_venta = 'SERVICIO'
CREATE OR REPLACE FUNCTION public.fn_finalize_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.sales_orders;
    v_item RECORD;
    v_pkg public.paquetes;
    v_prod public.productos;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
BEGIN
    SELECT * INTO v_order FROM public.sales_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;

    IF v_order.status = 'paid' THEN
        RETURN to_jsonb(v_order);
    END IF;

    FOR v_item IN SELECT * FROM public.sales_order_items WHERE order_id = p_order_id LOOP
        IF v_item.package_id IS NOT NULL THEN
            SELECT * INTO v_pkg FROM public.paquetes WHERE id = v_item.package_id FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'PACKAGE_NOT_FOUND %', v_item.product_name;
            END IF;
            IF v_pkg.estado <> 'DISPONIBLE' THEN
                RAISE EXCEPTION 'PACKAGE_ALREADY_SOLD %', v_item.product_name;
            END IF;

            UPDATE public.paquetes
            SET estado = 'VENDIDO',
                updated_at = NOW()
            WHERE id = v_pkg.id;

            SELECT * INTO v_prod FROM public.productos WHERE id = v_pkg.producto_id FOR UPDATE;
            v_stock_anterior := COALESCE(v_prod.stock, 0);

            UPDATE public.productos
            SET stock_empacado = COALESCE(stock_empacado, 0) - v_pkg.peso
            WHERE id = v_pkg.producto_id
            RETURNING stock INTO v_stock_nuevo;

            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                v_pkg.producto_id,
                v_prod.nombre,
                'salida',
                v_pkg.peso,
                v_stock_anterior,
                v_stock_nuevo,
                'Venta - Paquete ' || v_pkg.sub_codigo || ' - Factura #' || COALESCE(v_order.invoice_number::text, p_order_id::text)
            );

        ELSIF v_item.product_id IS NOT NULL THEN
            SELECT * INTO v_prod FROM public.productos WHERE id = v_item.product_id FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'PRODUCT_NOT_FOUND';
            END IF;

            -- Los servicios/envíos no controlan stock ni generan salida en Kardex
            IF upper(COALESCE(v_prod.tipo_venta, '')) = 'SERVICIO' THEN
                CONTINUE;
            END IF;

            v_stock_anterior := COALESCE(v_prod.stock, 0);

            UPDATE public.productos
            SET stock_granel = COALESCE(stock_granel, stock, 0) - v_item.qty
            WHERE id = v_item.product_id;

            SELECT stock INTO v_stock_nuevo FROM public.productos WHERE id = v_item.product_id;

            INSERT INTO public.inventario_movimientos (
                producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
            ) VALUES (
                v_item.product_id,
                v_prod.nombre,
                'salida',
                v_item.qty,
                v_stock_anterior,
                v_stock_nuevo,
                'Venta - Factura #' || COALESCE(v_order.invoice_number::text, p_order_id::text)
            );
        END IF;
    END LOOP;

    UPDATE public.sales_orders
    SET status = 'paid',
        paid_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

-- 2B. mototech.fn_finalize_order: omite stock y Kardex para tipo_venta = 'SERVICIO'
CREATE OR REPLACE FUNCTION mototech.fn_finalize_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_order mototech.sales_orders;
    v_item RECORD;
    v_prod mototech.productos;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_next_inv INT;
BEGIN
    SELECT * INTO v_order FROM mototech.sales_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;

    IF v_order.status = 'paid' THEN
        RETURN to_jsonb(v_order);
    END IF;

    IF v_order.invoice_number IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtext('mototech.sales_orders.invoice_number'));
        SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO v_next_inv FROM mototech.sales_orders WHERE status = 'paid';
        UPDATE mototech.sales_orders SET invoice_number = v_next_inv WHERE id = p_order_id;
        v_order.invoice_number := v_next_inv;
    END IF;

    FOR v_item IN SELECT * FROM mototech.sales_order_items WHERE order_id = p_order_id LOOP
        IF v_item.product_id IS NOT NULL THEN
            SELECT * INTO v_prod FROM mototech.productos WHERE id = v_item.product_id FOR UPDATE;
            IF FOUND THEN
                -- Los servicios/envíos no controlan stock ni generan salida en Kardex
                IF upper(COALESCE(v_prod.tipo_venta, '')) = 'SERVICIO' THEN
                    CONTINUE;
                END IF;

                v_stock_anterior := COALESCE(v_prod.stock, 0);
                v_stock_nuevo := v_stock_anterior - v_item.qty;

                UPDATE mototech.productos SET stock = v_stock_nuevo WHERE id = v_item.product_id;

                INSERT INTO mototech.inventario_movimientos (
                    producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                ) VALUES (
                    v_item.product_id,
                    v_prod.nombre,
                    'salida',
                    v_item.qty,
                    v_stock_anterior,
                    v_stock_nuevo,
                    'Venta Factura #' || COALESCE(v_order.invoice_number, 0)
                );
            END IF;
        END IF;
    END LOOP;

    UPDATE mototech.sales_orders
    SET status = 'paid',
        paid_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. ACTUALIZAR fn_cancel_order (public y mototech)
-- ------------------------------------------------------------------------------

-- 3A. public.fn_cancel_order: preserva guarda status = 'paid', cancelled_at/by y omite SERVICIO
CREATE OR REPLACE FUNCTION public.fn_cancel_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.sales_orders;
    v_item RECORD;
    v_pkg public.paquetes;
    v_prod public.productos;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
BEGIN
    SELECT * INTO v_order FROM public.sales_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;

    IF v_order.status = 'cancelled' THEN
        RETURN to_jsonb(v_order);
    END IF;

    IF v_order.status = 'paid' THEN
        FOR v_item IN SELECT * FROM public.sales_order_items WHERE order_id = p_order_id LOOP
            IF v_item.package_id IS NOT NULL THEN
                SELECT * INTO v_pkg FROM public.paquetes WHERE id = v_item.package_id FOR UPDATE;
                IF FOUND THEN
                    UPDATE public.paquetes
                    SET estado = 'DISPONIBLE',
                        updated_at = NOW()
                    WHERE id = v_pkg.id;

                    SELECT * INTO v_prod FROM public.productos WHERE id = v_pkg.producto_id FOR UPDATE;
                    IF FOUND THEN
                        v_stock_anterior := COALESCE(v_prod.stock, 0);

                        UPDATE public.productos
                        SET stock_empacado = COALESCE(stock_empacado, 0) + v_pkg.peso
                        WHERE id = v_pkg.producto_id
                        RETURNING stock INTO v_stock_nuevo;

                        INSERT INTO public.inventario_movimientos (
                            producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                        ) VALUES (
                            v_pkg.producto_id,
                            v_prod.nombre,
                            'entrada',
                            v_pkg.peso,
                            v_stock_anterior,
                            v_stock_nuevo,
                            'Cancelación de Venta - Paquete ' || v_pkg.sub_codigo || ' - Factura #' || COALESCE(v_order.invoice_number::text, p_order_id::text)
                        );
                    END IF;
                END IF;
            ELSIF v_item.product_id IS NOT NULL THEN
                SELECT * INTO v_prod FROM public.productos WHERE id = v_item.product_id FOR UPDATE;
                IF FOUND THEN
                    -- Los servicios/envíos no reintegran stock ni generan entrada en Kardex
                    IF upper(COALESCE(v_prod.tipo_venta, '')) = 'SERVICIO' THEN
                        CONTINUE;
                    END IF;

                    v_stock_anterior := COALESCE(v_prod.stock, 0);

                    UPDATE public.productos
                    SET stock_granel = COALESCE(stock_granel, stock, 0) + v_item.qty
                    WHERE id = v_item.product_id;

                    SELECT stock INTO v_stock_nuevo FROM public.productos WHERE id = v_item.product_id;

                    INSERT INTO public.inventario_movimientos (
                        producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                    ) VALUES (
                        v_item.product_id,
                        v_prod.nombre,
                        'entrada',
                        v_item.qty,
                        v_stock_anterior,
                        v_stock_nuevo,
                        'Cancelación de Venta - Factura #' || COALESCE(v_order.invoice_number::text, p_order_id::text)
                    );
                END IF;
            END IF;
        END LOOP;
    END IF;

    UPDATE public.sales_orders
    SET status = 'cancelled',
        cancelled_at = COALESCE(cancelled_at, NOW()),
        cancelled_by = COALESCE(cancelled_by, auth.uid()),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

-- 3B. mototech.fn_cancel_order: preserva guarda status = 'paid', cancelled_at/by y omite SERVICIO
CREATE OR REPLACE FUNCTION mototech.fn_cancel_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_order mototech.sales_orders;
    v_item RECORD;
    v_prod mototech.productos;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
BEGIN
    SELECT * INTO v_order FROM mototech.sales_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;

    IF v_order.status = 'cancelled' THEN
        RETURN to_jsonb(v_order);
    END IF;

    IF v_order.status = 'paid' THEN
        FOR v_item IN SELECT * FROM mototech.sales_order_items WHERE order_id = p_order_id LOOP
            IF v_item.product_id IS NOT NULL THEN
                SELECT * INTO v_prod FROM mototech.productos WHERE id = v_item.product_id FOR UPDATE;
                IF FOUND THEN
                    -- Los servicios/envíos no reintegran stock ni generan entrada en Kardex
                    IF upper(COALESCE(v_prod.tipo_venta, '')) = 'SERVICIO' THEN
                        CONTINUE;
                    END IF;

                    v_stock_anterior := COALESCE(v_prod.stock, 0);
                    v_stock_nuevo := v_stock_anterior + v_item.qty;

                    UPDATE mototech.productos SET stock = v_stock_nuevo WHERE id = v_item.product_id;

                    INSERT INTO mototech.inventario_movimientos (
                        producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                    ) VALUES (
                        v_item.product_id,
                        v_prod.nombre,
                        'entrada',
                        v_item.qty,
                        v_stock_anterior,
                        v_stock_nuevo,
                        'Cancelación Venta #' || COALESCE(v_order.invoice_number, 0)
                    );
                END IF;
            END IF;
        END LOOP;
    END IF;

    UPDATE mototech.sales_orders
    SET status = 'cancelled',
        cancelled_at = COALESCE(cancelled_at, NOW()),
        cancelled_by = COALESCE(cancelled_by, auth.uid()),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. ACTUALIZAR get_dashboard_summary (public y mototech)
--    Excluye productos con tipo_venta = 'SERVICIO' de lowStockProducts.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
    p_start_7d TIMESTAMPTZ,
    p_start_today TIMESTAMPTZ,
    p_end TIMESTAMPTZ,
    p_stock_umbral NUMERIC DEFAULT 10
)
RETURNS JSONB AS $$
DECLARE
    v_sales_by_day JSONB;
    v_top_products JSONB;
    v_low_stock JSONB;
    v_recent_purchases JSONB;
BEGIN
    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_sales_by_day
    FROM (
        SELECT DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
               COUNT(id) AS cantidad,
               COALESCE(SUM(total), 0) AS total
        FROM public.sales_orders
        WHERE status = 'paid'
          AND COALESCE(paid_at, created_at) BETWEEN p_start_7d AND p_end
        GROUP BY DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
        ORDER BY fecha ASC
    ) d;

    SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) INTO v_top_products
    FROM (
        SELECT i.product_id,
               i.product_name,
               ROUND(SUM(i.qty)::numeric, 2) AS cantidad,
               ROUND(SUM(i.line_total)::numeric, 2) AS ingresos
        FROM public.sales_order_items i
        JOIN public.sales_orders o ON o.id = i.order_id
        WHERE o.status = 'paid'
          AND COALESCE(o.paid_at, o.created_at) BETWEEN p_start_today AND p_end
        GROUP BY i.product_id, i.product_name
        ORDER BY cantidad DESC
        LIMIT 4
    ) p;

    SELECT COALESCE(jsonb_agg(ls), '[]'::jsonb) INTO v_low_stock
    FROM (
        SELECT id, nombre, stock
        FROM public.productos
        WHERE stock <= p_stock_umbral
          AND upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
        ORDER BY stock ASC
    ) ls;

    SELECT COALESCE(jsonb_agg(po), '[]'::jsonb) INTO v_recent_purchases
    FROM (
        SELECT id, number, supplier_name, status, total, created_at
        FROM public.purchase_orders
        ORDER BY created_at DESC
        LIMIT 8
    ) po;

    RETURN jsonb_build_object(
        'salesByDay', v_sales_by_day,
        'topProducts', v_top_products,
        'lowStockProducts', v_low_stock,
        'recentPurchases', v_recent_purchases
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION mototech.get_dashboard_summary(
    p_start_7d TIMESTAMPTZ,
    p_start_today TIMESTAMPTZ,
    p_end TIMESTAMPTZ,
    p_stock_umbral NUMERIC DEFAULT 10
)
RETURNS JSONB AS $$
DECLARE
    v_sales_by_day JSONB;
    v_top_products JSONB;
    v_low_stock JSONB;
    v_recent_purchases JSONB;
BEGIN
    SELECT COALESCE(jsonb_agg(d ORDER BY d.fecha ASC), '[]'::jsonb) INTO v_sales_by_day
    FROM (
        SELECT fecha, SUM(cantidad) AS cantidad, SUM(total) AS total
        FROM (
            SELECT DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
                   COUNT(id) AS cantidad,
                   COALESCE(SUM(total), 0) AS total
            FROM mototech.sales_orders
            WHERE status = 'paid'
              AND COALESCE(paid_at, created_at) BETWEEN p_start_7d AND p_end
            GROUP BY DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
            UNION ALL
            SELECT DATE(ab.created_at AT TIME ZONE 'America/Managua')::text AS fecha,
                   COUNT(ab.id) AS cantidad,
                   COALESCE(SUM(ab.monto), 0) AS total
            FROM mototech.apartados_abonos ab
            JOIN mototech.apartados a ON a.id = ab.apartado_id
            WHERE a.status <> 'cancelado'
              AND ab.created_at BETWEEN p_start_7d AND p_end
            GROUP BY DATE(ab.created_at AT TIME ZONE 'America/Managua')
        ) combined
        GROUP BY fecha
    ) d;

    SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) INTO v_top_products
    FROM (
        SELECT product_id, product_name,
               ROUND(SUM(qty)::numeric, 2) AS cantidad,
               ROUND(SUM(line_total)::numeric, 2) AS ingresos
        FROM (
            SELECT i.product_id, i.product_name, i.qty, i.line_total
            FROM mototech.sales_order_items i
            JOIN mototech.sales_orders o ON o.id = i.order_id
            WHERE o.status = 'paid'
              AND COALESCE(o.paid_at, o.created_at) BETWEEN p_start_today AND p_end
            UNION ALL
            SELECT ai.product_id, ai.product_name, ai.qty, ai.line_total
            FROM mototech.apartados_items ai
            JOIN mototech.apartados a ON a.id = ai.apartado_id
            WHERE a.status <> 'cancelado'
              AND a.created_at BETWEEN p_start_today AND p_end
        ) items_all
        GROUP BY product_id, product_name
        ORDER BY cantidad DESC
        LIMIT 4
    ) p;

    SELECT COALESCE(jsonb_agg(ls), '[]'::jsonb) INTO v_low_stock
    FROM (
        SELECT id, nombre, stock
        FROM mototech.productos
        WHERE stock <= p_stock_umbral
          AND upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
        ORDER BY stock ASC
    ) ls;

    SELECT COALESCE(jsonb_agg(po), '[]'::jsonb) INTO v_recent_purchases
    FROM (
        SELECT id, number, supplier_name, status, total, created_at
        FROM mototech.purchase_orders
        ORDER BY created_at DESC
        LIMIT 8
    ) po;

    RETURN jsonb_build_object(
        'salesByDay', v_sales_by_day,
        'topProducts', v_top_products,
        'lowStockProducts', v_low_stock,
        'recentPurchases', v_recent_purchases
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = mototech, public;

GRANT EXECUTE ON FUNCTION public.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;
