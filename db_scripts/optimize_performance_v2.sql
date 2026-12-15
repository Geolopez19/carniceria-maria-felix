-- ==============================================================================
-- OPTIMIZACIÓN INTEGRAL DE RENDIMIENTO Y CONCURRENCIA (v2)
-- Seguro e idempotente para ejecutar en Supabase SQL Editor.
-- Preserva todas las reglas de negocio, aislamiento multiempresa y políticas RLS.
-- ==============================================================================

-- 1. EXTENSIÓN PARA BÚSQUEDAS ILIKE '%texto%' CON ÍNDICES GIN
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ==============================================================================
-- 2. OPTIMIZACIÓN DE RLS (Auth InitPlan + eliminación de políticas duplicadas)
-- ==============================================================================

-- Marcar STABLE + usar (select auth.uid()) para evitar re-evaluación por fila
CREATE OR REPLACE FUNCTION public.is_user_authorized_for_company(company_id text)
RETURNS BOOLEAN AS $$
DECLARE
    v_empresas TEXT[];
BEGIN
    SELECT empresas_autorizadas INTO v_empresas
    FROM public.usuarios
    WHERE auth_id = (select auth.uid());

    RETURN company_id = ANY(COALESCE(v_empresas, '{}'::TEXT[]));
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- Eliminar políticas SELECT redundantes donde ya existe política FOR ALL equivalente
DROP POLICY IF EXISTS "public_config_select" ON public.business_config;
DROP POLICY IF EXISTS "public_productos_select" ON public.productos;
DROP POLICY IF EXISTS "public_customers_select" ON public.customers;

-- Optimizar subconsultas de fix_permissive_policies / fix_inventory_rls usando (select auth.uid())
DROP POLICY IF EXISTS "Enable update for admins only" ON public.inventario_movimientos;
CREATE POLICY "Enable update for admins only" ON public.inventario_movimientos
FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.usuarios WHERE auth_id = (select auth.uid()) AND rol = 'admin'));

DROP POLICY IF EXISTS "Enable delete for admins only" ON public.inventario_movimientos;
CREATE POLICY "Enable delete for admins only" ON public.inventario_movimientos
FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.usuarios WHERE auth_id = (select auth.uid()) AND rol = 'admin'));

-- ==============================================================================
-- 3. ÍNDICES FALTANTES EN ESQUEMA PUBLIC
-- ==============================================================================

-- Productos y búsqueda por texto
CREATE INDEX IF NOT EXISTS idx_productos_created_at_desc ON public.productos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_productos_stock ON public.productos (stock);
CREATE INDEX IF NOT EXISTS idx_productos_nombre_trgm ON public.productos USING gin (nombre gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_productos_codigo_trgm ON public.productos USING gin (codigo gin_trgm_ops);

-- Clientes y proveedores
CREATE INDEX IF NOT EXISTS idx_customers_created_at_desc ON public.customers (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm ON public.customers USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_suppliers_name_trgm ON public.suppliers USING gin (name gin_trgm_ops);

-- Ventas / Compras / Kardex
CREATE INDEX IF NOT EXISTS idx_sales_orders_paid_at_desc ON public.sales_orders (COALESCE(paid_at, created_at) DESC) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS idx_sales_orders_created_desc ON public.sales_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_completed_desc ON public.purchase_orders (COALESCE(completed_at, created_at) DESC) WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_desc ON public.purchase_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventario_mov_created_desc ON public.inventario_movimientos (created_at DESC);

-- Paquetes y Lotes
CREATE INDEX IF NOT EXISTS idx_lotes_producto_id ON public.lotes (producto_id);
CREATE INDEX IF NOT EXISTS idx_paquetes_producto_estado ON public.paquetes (producto_id, estado);
CREATE INDEX IF NOT EXISTS idx_paquetes_lote_id ON public.paquetes (lote_id);
CREATE INDEX IF NOT EXISTS idx_sales_order_items_package_id ON public.sales_order_items (package_id) WHERE package_id IS NOT NULL;

-- ==============================================================================
-- 4. ÍNDICES FALTANTES EN ESQUEMA MOTOTECH
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_mototech_prod_created_desc ON mototech.productos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mototech_prod_stock ON mototech.productos (stock);
CREATE INDEX IF NOT EXISTS idx_mototech_prod_categoria ON mototech.productos (categoria);
CREATE INDEX IF NOT EXISTS idx_mototech_prod_nombre_trgm ON mototech.productos USING gin (nombre gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mototech_prod_codigo_trgm ON mototech.productos USING gin (codigo gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_mototech_clientes_created_desc ON mototech.clientes (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mototech_clientes_nombre_trgm ON mototech.clientes USING gin (nombre gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_mototech_sales_orders_status_date ON mototech.sales_orders (status, created_at DESC, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_mototech_sales_orders_paid_date ON mototech.sales_orders (COALESCE(paid_at, created_at) DESC) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS idx_mototech_sales_orders_invoice_num ON mototech.sales_orders (invoice_number);
CREATE INDEX IF NOT EXISTS idx_mototech_so_items_order_id ON mototech.sales_order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_mototech_so_items_product_id ON mototech.sales_order_items (product_id);

CREATE INDEX IF NOT EXISTS idx_mototech_movs_prod_date ON mototech.inventario_movimientos (producto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mototech_movs_created_desc ON mototech.inventario_movimientos (created_at DESC);

-- Compras / Customers en mototech (si existen)
DO $$
BEGIN
    IF to_regclass('mototech.customers') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_customers_created_desc ON mototech.customers (created_at DESC)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_customers_name_trgm ON mototech.customers USING gin (name gin_trgm_ops)';
    END IF;
    IF to_regclass('mototech.purchase_orders') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_po_status_date ON mototech.purchase_orders (status, created_at DESC, completed_at DESC)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_po_completed_desc ON mototech.purchase_orders (COALESCE(completed_at, created_at) DESC) WHERE status = ''completed''';
    END IF;
    IF to_regclass('mototech.purchase_order_items') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_po_items_purchase_id ON mototech.purchase_order_items (purchase_id)';
    END IF;
    IF to_regclass('mototech.apartados') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apartados_status_date ON mototech.apartados (status, created_at DESC)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apartados_codigo ON mototech.apartados (codigo_apartado)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apt_items_apartado_id ON mototech.apartados_items (apartado_id)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apt_items_product_id ON mototech.apartados_items (product_id)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apt_abonos_apt_num ON mototech.apartados_abonos (apartado_id, numero_abono)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_mototech_apt_abonos_created_desc ON mototech.apartados_abonos (created_at DESC)';
    END IF;
END $$;

-- ==============================================================================
-- 5. CONCURRENCIA Y SEARCH_PATH SEGURO EN MOTOTECH
-- ==============================================================================

CREATE OR REPLACE FUNCTION mototech.fn_finalize_order(p_order_id UUID)
RETURNS JSONB AS $$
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
        RAISE EXCEPTION 'Venta no encontrada en mototech';
    END IF;

    IF v_order.status = 'paid' THEN
        RETURN to_jsonb(v_order);
    END IF;

    -- Lock transaccional para evitar colisión de consecutivo bajo concurrencia
    IF v_order.invoice_number IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtext('mototech.sales_orders.invoice_number'));
        SELECT COALESCE(MAX(invoice_number), 0) + 1 INTO v_next_inv FROM mototech.sales_orders WHERE status = 'paid';
        UPDATE mototech.sales_orders SET invoice_number = v_next_inv WHERE id = p_order_id;
        v_order.invoice_number := v_next_inv;
    END IF;

    -- Descontar stock
    FOR v_item IN SELECT * FROM mototech.sales_order_items WHERE order_id = p_order_id LOOP
        IF v_item.product_id IS NOT NULL THEN
            SELECT * INTO v_prod FROM mototech.productos WHERE id = v_item.product_id FOR UPDATE;
            IF FOUND THEN
                IF v_prod.stock < v_item.qty THEN
                    RAISE EXCEPTION 'INSUFFICIENT_STOCK for product % (need %, have %)', v_item.product_id, v_item.qty, v_prod.stock;
                END IF;

                v_stock_anterior := v_prod.stock;
                v_stock_nuevo := v_prod.stock - v_item.qty;

                UPDATE mototech.productos SET stock = v_stock_nuevo WHERE id = v_item.product_id;

                INSERT INTO mototech.inventario_movimientos (
                    producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                ) VALUES (
                    v_item.product_id, v_prod.nombre, 'salida', v_item.qty, v_stock_anterior, v_stock_nuevo, 'Venta Factura #' || COALESCE(v_order.invoice_number, 0)
                );
            END IF;
        END IF;
    END LOOP;

    UPDATE mototech.sales_orders
    SET status = 'paid', paid_at = NOW(), updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = mototech, public;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT oid::regprocedure AS func_signature
        FROM pg_proc
        WHERE proname IN ('fn_cancel_order', 'fn_crear_apartado', 'fn_registrar_abono', 'fn_cancelar_apartado', 'trg_set_apartado_codigo')
          AND pronamespace = 'mototech'::regnamespace
    LOOP
        EXECUTE 'ALTER FUNCTION ' || r.func_signature || ' SET search_path = mototech, public';
    END LOOP;
END $$;

-- ==============================================================================
-- 6. RPCs DE AGREGACIÓN Y ACTUALIZACIÓN MASIVA (ELIMINA N+1 Y DESCARGAS MASIVAS)
-- ==============================================================================

-- Actualización masiva de precios de paquetes disponibles en 1 solo UPDATE SQL
CREATE OR REPLACE FUNCTION public.fn_actualizar_precios_paquetes_producto(
    p_producto_id UUID,
    p_precio_por_unidad NUMERIC
)
RETURNS JSONB AS $$
DECLARE
    v_count INT;
BEGIN
    IF p_producto_id IS NULL OR p_precio_por_unidad IS NULL OR p_precio_por_unidad <= 0 THEN
        RAISE EXCEPTION 'Parámetros inválidos';
    END IF;

    UPDATE public.paquetes
    SET precio_por_unidad = p_precio_por_unidad,
        precio_total = ROUND(peso * p_precio_por_unidad, 2),
        updated_at = NOW()
    WHERE producto_id = p_producto_id
      AND estado = 'DISPONIBLE';

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN jsonb_build_object('count', v_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Resumen de Dashboard (Inicio.vue) para PUBLIC (Carnicería) en 1 sola consulta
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

-- Resumen de Dashboard (Inicio.vue) para MOTOTECH (incluye primas/abonos y items de apartados)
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
            SELECT DATE(created_at AT TIME ZONE 'America/Managua')::text AS fecha,
                   COUNT(id) AS cantidad,
                   COALESCE(SUM(monto), 0) AS total
            FROM mototech.apartados_abonos
            WHERE created_at BETWEEN p_start_7d AND p_end
            GROUP BY DATE(created_at AT TIME ZONE 'America/Managua')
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

GRANT EXECUTE ON FUNCTION public.fn_actualizar_precios_paquetes_producto(UUID, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;

