-- ==============================================================================
-- MIGRACIÓN QA: DINERO, TOTALES, CONFIGURACIÓN POR NEGOCIO, KPIs Y REPORTES
-- Seguro e idempotente para ejecutar en Supabase SQL Editor.
-- NO borra ni modifica registros existentes de ventas, compras o productos.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. COLUMNAS DE CONFIGURACIÓN POR NEGOCIO (IVA, Umbral Stock Bajo, Auto-impresión)
-- ------------------------------------------------------------------------------
ALTER TABLE public.business_config
    ADD COLUMN IF NOT EXISTS cobra_iva BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS stock_bajo_umbral NUMERIC(12, 2) DEFAULT 10,
    ADD COLUMN IF NOT EXISTS auto_print_invoice BOOLEAN DEFAULT false;

ALTER TABLE mototech.business_config
    ADD COLUMN IF NOT EXISTS cobra_iva BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS stock_bajo_umbral NUMERIC(12, 2) DEFAULT 6,
    ADD COLUMN IF NOT EXISTS auto_print_invoice BOOLEAN DEFAULT false;

-- ------------------------------------------------------------------------------
-- 2. COLUMNAS EN VENTAS (pos_fee_total en orden y costo_unitario en ítems)
-- ------------------------------------------------------------------------------
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS pos_fee_total NUMERIC(12, 2) DEFAULT 0;

ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS pos_fee_total NUMERIC(12, 2) DEFAULT 0;

ALTER TABLE public.sales_order_items
    ADD COLUMN IF NOT EXISTS costo_unitario NUMERIC(12, 2) DEFAULT NULL;

ALTER TABLE mototech.sales_order_items
    ADD COLUMN IF NOT EXISTS costo_unitario NUMERIC(12, 2) DEFAULT NULL;

-- ------------------------------------------------------------------------------
-- 3. ACTUALIZAR fn_finalize_order (public y mototech) PARA GUARDAR costo_unitario
--    Preserva lógica de SERVICIO, stock_granel/paquetes y lock de invoice_number.
-- ------------------------------------------------------------------------------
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

            UPDATE public.sales_order_items
            SET costo_unitario = COALESCE(costo_unitario, v_prod.costo, 0)
            WHERE id = v_item.id;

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

            UPDATE public.sales_order_items
            SET costo_unitario = COALESCE(costo_unitario, v_prod.costo, 0)
            WHERE id = v_item.id;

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
                UPDATE mototech.sales_order_items
                SET costo_unitario = COALESCE(costo_unitario, v_prod.costo, 0)
                WHERE id = v_item.id;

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
-- 4. KPIs COMPLETOS DE VENTAS / FACTURAS SIN LÍMITE DE 500 REGISTROS
--    Misma fuente y criterio ("Por cobrar" = status = 'paid' AND payment_method = 'credito')
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_sales_kpis()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'total_count', COUNT(*),
        'facturado_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'paid')::numeric, 2), 0),
        'facturado_count', COUNT(*) FILTER (WHERE status = 'paid'),
        'por_cobrar_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'paid' AND payment_method = 'credito')::numeric, 2), 0),
        'por_cobrar_count', COUNT(*) FILTER (WHERE status = 'paid' AND payment_method = 'credito'),
        'ofertas_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'draft')::numeric, 2), 0),
        'ofertas_count', COUNT(*) FILTER (WHERE status = 'draft'),
        'canceladas_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'cancelled')::numeric, 2), 0),
        'canceladas_count', COUNT(*) FILTER (WHERE status = 'cancelled'),
        'month_total', COALESCE(ROUND(SUM(total) FILTER (
            WHERE status = 'paid'
              AND date_trunc('month', COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
                = date_trunc('month', NOW() AT TIME ZONE 'America/Managua')
        )::numeric, 2), 0),
        'month_count', COUNT(*) FILTER (
            WHERE status = 'paid'
              AND date_trunc('month', COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
                = date_trunc('month', NOW() AT TIME ZONE 'America/Managua')
        )
    )
    FROM public.sales_orders;
$$;

CREATE OR REPLACE FUNCTION mototech.get_sales_kpis()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = mototech, public
AS $$
    SELECT jsonb_build_object(
        'total_count', COUNT(*),
        'facturado_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'paid')::numeric, 2), 0),
        'facturado_count', COUNT(*) FILTER (WHERE status = 'paid'),
        'por_cobrar_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'paid' AND payment_method = 'credito')::numeric, 2), 0),
        'por_cobrar_count', COUNT(*) FILTER (WHERE status = 'paid' AND payment_method = 'credito'),
        'ofertas_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'draft')::numeric, 2), 0),
        'ofertas_count', COUNT(*) FILTER (WHERE status = 'draft'),
        'canceladas_total', COALESCE(ROUND(SUM(total) FILTER (WHERE status = 'cancelled')::numeric, 2), 0),
        'canceladas_count', COUNT(*) FILTER (WHERE status = 'cancelled'),
        'month_total', COALESCE(ROUND(SUM(total) FILTER (
            WHERE status = 'paid'
              AND date_trunc('month', COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
                = date_trunc('month', NOW() AT TIME ZONE 'America/Managua')
        )::numeric, 2), 0),
        'month_count', COUNT(*) FILTER (
            WHERE status = 'paid'
              AND date_trunc('month', COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
                = date_trunc('month', NOW() AT TIME ZONE 'America/Managua')
        )
    )
    FROM mototech.sales_orders;
$$;

GRANT EXECUTE ON FUNCTION public.get_sales_kpis() TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_sales_kpis() TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. REPORTES COMPLETOS (public y mototech)
--    - Solo status = 'paid' (excluye ofertas draft y canceladas)
--    - Excluye SERVICIO ('Costo de Envío', etc.) de productosMasVendidos
--    - Ordena productosMasVendidos por ingresos DESC
--    - Calcula ganancia = ingresos - costo_vendido (mantiene gastos/compras aparte)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_reportes_completos(
    p_fecha_inicio TIMESTAMPTZ,
    p_fecha_fin TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ingresos NUMERIC := 0;
    v_gastos NUMERIC := 0;
    v_costo_vendido NUMERIC := 0;
    v_total_ventas INT := 0;
    v_total_compras INT := 0;
    v_ventas_por_dia JSONB;
    v_compras_por_dia JSONB;
    v_top_productos JSONB;
BEGIN
    SELECT COALESCE(SUM(total), 0), COUNT(id)
    INTO v_ingresos, v_total_ventas
    FROM public.sales_orders
    WHERE status = 'paid'
      AND COALESCE(paid_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(SUM(total), 0), COUNT(id)
    INTO v_gastos, v_total_compras
    FROM public.purchase_orders
    WHERE status = 'completed'
      AND COALESCE(completed_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(SUM(i.qty * COALESCE(i.costo_unitario, p.costo, 0)), 0)
    INTO v_costo_vendido
    FROM public.sales_order_items i
    JOIN public.sales_orders o ON o.id = i.order_id
    LEFT JOIN public.productos p ON p.id = i.product_id
    WHERE o.status = 'paid'
      AND COALESCE(o.paid_at, o.created_at) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_ventas_por_dia
    FROM (
        SELECT DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
               COUNT(id) AS cantidad,
               ROUND(SUM(total)::numeric, 2) AS total
        FROM public.sales_orders
        WHERE status = 'paid'
          AND COALESCE(paid_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
        GROUP BY DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
        ORDER BY fecha ASC
    ) d;

    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_compras_por_dia
    FROM (
        SELECT DATE(COALESCE(completed_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
               COUNT(id) AS cantidad,
               ROUND(SUM(total)::numeric, 2) AS total
        FROM public.purchase_orders
        WHERE status = 'completed'
          AND COALESCE(completed_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
        GROUP BY DATE(COALESCE(completed_at, created_at) AT TIME ZONE 'America/Managua')
        ORDER BY fecha ASC
    ) d;

    SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) INTO v_top_productos
    FROM (
        SELECT i.product_id,
               MAX(i.product_name) AS product_name,
               ROUND(SUM(i.qty)::numeric, 2) AS cantidad,
               ROUND(SUM(i.line_total)::numeric, 2) AS ingresos,
               ROUND(SUM(i.qty * COALESCE(i.costo_unitario, pr.costo, 0))::numeric, 2) AS costo,
               ROUND((SUM(i.line_total) - SUM(i.qty * COALESCE(i.costo_unitario, pr.costo, 0)))::numeric, 2) AS ganancia
        FROM public.sales_order_items i
        JOIN public.sales_orders o ON o.id = i.order_id
        LEFT JOIN public.productos pr ON pr.id = i.product_id
        WHERE o.status = 'paid'
          AND COALESCE(o.paid_at, o.created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
          AND upper(COALESCE(pr.tipo_venta, '')) <> 'SERVICIO'
        GROUP BY i.product_id, lower(trim(i.product_name))
        ORDER BY ingresos DESC, cantidad DESC
        LIMIT 10
    ) p;

    RETURN jsonb_build_object(
        'resumen', jsonb_build_object(
            'ingresos', ROUND(v_ingresos::numeric, 2),
            'gastos', ROUND(v_gastos::numeric, 2),
            'costoVendido', ROUND(v_costo_vendido::numeric, 2),
            'ganancia', ROUND((v_ingresos - v_costo_vendido)::numeric, 2),
            'totalVentas', v_total_ventas,
            'totalCompras', v_total_compras
        ),
        'ventasPorDia', v_ventas_por_dia,
        'comprasPorDia', v_compras_por_dia,
        'productosMasVendidos', v_top_productos
    );
END;
$$;

CREATE OR REPLACE FUNCTION mototech.get_reportes_completos(
    p_fecha_inicio TIMESTAMPTZ,
    p_fecha_fin TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_ingresos_ventas NUMERIC := 0;
    v_ingresos_abonos NUMERIC := 0;
    v_ingresos NUMERIC := 0;
    v_gastos NUMERIC := 0;
    v_costo_vendido NUMERIC := 0;
    v_total_ventas INT := 0;
    v_total_abonos INT := 0;
    v_total_compras INT := 0;
    v_ventas_por_dia JSONB;
    v_compras_por_dia JSONB;
    v_top_productos JSONB;
BEGIN
    SELECT COALESCE(SUM(total), 0), COUNT(id)
    INTO v_ingresos_ventas, v_total_ventas
    FROM mototech.sales_orders
    WHERE status = 'paid'
      AND COALESCE(paid_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
      AND apartado_id IS NULL
      AND COALESCE(notes, '') NOT LIKE 'Venta generada por entrega de apartado %'
      AND COALESCE(customer_name, '') !~ '\(Apartado [^)]+\)\s*$';

    SELECT COALESCE(SUM(ab.monto), 0), COUNT(ab.id)
    INTO v_ingresos_abonos, v_total_abonos
    FROM mototech.apartados_abonos ab
    JOIN mototech.apartados a ON a.id = ab.apartado_id
    WHERE a.status <> 'cancelado'
      AND ab.created_at BETWEEN p_fecha_inicio AND p_fecha_fin;

    v_ingresos := v_ingresos_ventas + v_ingresos_abonos;

    SELECT COALESCE(SUM(total), 0), COUNT(id)
    INTO v_gastos, v_total_compras
    FROM mototech.purchase_orders
    WHERE status = 'completed'
      AND COALESCE(completed_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(SUM(i.qty * COALESCE(i.costo_unitario, p.costo, 0)), 0)
    INTO v_costo_vendido
    FROM mototech.sales_order_items i
    JOIN mototech.sales_orders o ON o.id = i.order_id
    LEFT JOIN mototech.productos p ON p.id = i.product_id
    WHERE o.status = 'paid'
      AND COALESCE(o.paid_at, o.created_at) BETWEEN p_fecha_inicio AND p_fecha_fin;

    SELECT COALESCE(jsonb_agg(d ORDER BY d.fecha ASC), '[]'::jsonb) INTO v_ventas_por_dia
    FROM (
        SELECT fecha, SUM(cantidad) AS cantidad, ROUND(SUM(total)::numeric, 2) AS total
        FROM (
            SELECT DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
                   COUNT(id) AS cantidad,
                   SUM(total) AS total
            FROM mototech.sales_orders
            WHERE status = 'paid'
              AND COALESCE(paid_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
              AND apartado_id IS NULL
              AND COALESCE(notes, '') NOT LIKE 'Venta generada por entrega de apartado %'
              AND COALESCE(customer_name, '') !~ '\(Apartado [^)]+\)\s*$'
            GROUP BY DATE(COALESCE(paid_at, created_at) AT TIME ZONE 'America/Managua')
            UNION ALL
            SELECT DATE(ab.created_at AT TIME ZONE 'America/Managua')::text AS fecha,
                   COUNT(ab.id) AS cantidad,
                   SUM(ab.monto) AS total
            FROM mototech.apartados_abonos ab
            JOIN mototech.apartados a ON a.id = ab.apartado_id
            WHERE a.status <> 'cancelado'
              AND ab.created_at BETWEEN p_fecha_inicio AND p_fecha_fin
            GROUP BY DATE(ab.created_at AT TIME ZONE 'America/Managua')
        ) combined
        GROUP BY fecha
    ) d;

    SELECT COALESCE(jsonb_agg(d), '[]'::jsonb) INTO v_compras_por_dia
    FROM (
        SELECT DATE(COALESCE(completed_at, created_at) AT TIME ZONE 'America/Managua')::text AS fecha,
               COUNT(id) AS cantidad,
               ROUND(SUM(total)::numeric, 2) AS total
        FROM mototech.purchase_orders
        WHERE status = 'completed'
          AND COALESCE(completed_at, created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
        GROUP BY DATE(COALESCE(completed_at, created_at) AT TIME ZONE 'America/Managua')
        ORDER BY fecha ASC
    ) d;

    -- Solo facturas pagadas/a crédito (excluye ofertas draft, canceladas, apartados sin facturar y SERVICIO)
    SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) INTO v_top_productos
    FROM (
        SELECT i.product_id,
               MAX(i.product_name) AS product_name,
               ROUND(SUM(i.qty)::numeric, 2) AS cantidad,
               ROUND(SUM(i.line_total)::numeric, 2) AS ingresos,
               ROUND(SUM(i.qty * COALESCE(i.costo_unitario, pr.costo, 0))::numeric, 2) AS costo,
               ROUND((SUM(i.line_total) - SUM(i.qty * COALESCE(i.costo_unitario, pr.costo, 0)))::numeric, 2) AS ganancia
        FROM mototech.sales_order_items i
        JOIN mototech.sales_orders o ON o.id = i.order_id
        LEFT JOIN mototech.productos pr ON pr.id = i.product_id
        WHERE o.status = 'paid'
          AND COALESCE(o.paid_at, o.created_at) BETWEEN p_fecha_inicio AND p_fecha_fin
          AND upper(COALESCE(pr.tipo_venta, '')) <> 'SERVICIO'
        GROUP BY i.product_id, lower(trim(i.product_name))
        ORDER BY ingresos DESC, cantidad DESC
        LIMIT 10
    ) p;

    RETURN jsonb_build_object(
        'resumen', jsonb_build_object(
            'ingresos', ROUND(v_ingresos::numeric, 2),
            'gastos', ROUND(v_gastos::numeric, 2),
            'costoVendido', ROUND(v_costo_vendido::numeric, 2),
            'ganancia', ROUND((v_ingresos - v_costo_vendido)::numeric, 2),
            'totalVentas', v_total_ventas + v_total_abonos,
            'totalCompras', v_total_compras
        ),
        'ventasPorDia', v_ventas_por_dia,
        'comprasPorDia', v_compras_por_dia,
        'productosMasVendidos', v_top_productos
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_reportes_completos(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_reportes_completos(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. DASHBOARD SUMMARY (Opción B para stock bajo: stock > 0 AND stock <= umbral)
--    Excluye SERVICIO de topProducts y lowStockProducts.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
    p_start_7d TIMESTAMPTZ,
    p_start_today TIMESTAMPTZ,
    p_end TIMESTAMPTZ,
    p_stock_umbral NUMERIC DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
               MAX(i.product_name) AS product_name,
               ROUND(SUM(i.qty)::numeric, 2) AS cantidad,
               ROUND(SUM(i.line_total)::numeric, 2) AS ingresos
        FROM public.sales_order_items i
        JOIN public.sales_orders o ON o.id = i.order_id
        LEFT JOIN public.productos pr ON pr.id = i.product_id
        WHERE o.status = 'paid'
          AND COALESCE(o.paid_at, o.created_at) BETWEEN p_start_today AND p_end
          AND upper(COALESCE(pr.tipo_venta, '')) <> 'SERVICIO'
        GROUP BY i.product_id, lower(trim(i.product_name))
        ORDER BY ingresos DESC, cantidad DESC
        LIMIT 4
    ) p;

    SELECT COALESCE(jsonb_agg(ls), '[]'::jsonb) INTO v_low_stock
    FROM (
        SELECT id, nombre, stock
        FROM public.productos
        WHERE stock > 0
          AND stock <= p_stock_umbral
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
$$;

CREATE OR REPLACE FUNCTION mototech.get_dashboard_summary(
    p_start_7d TIMESTAMPTZ,
    p_start_today TIMESTAMPTZ,
    p_end TIMESTAMPTZ,
    p_stock_umbral NUMERIC DEFAULT 6
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = mototech, public
AS $$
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
        SELECT i.product_id,
               MAX(i.product_name) AS product_name,
               ROUND(SUM(i.qty)::numeric, 2) AS cantidad,
               ROUND(SUM(i.line_total)::numeric, 2) AS ingresos
        FROM mototech.sales_order_items i
        JOIN mototech.sales_orders o ON o.id = i.order_id
        LEFT JOIN mototech.productos pr ON pr.id = i.product_id
        WHERE o.status = 'paid'
          AND COALESCE(o.paid_at, o.created_at) BETWEEN p_start_today AND p_end
          AND upper(COALESCE(pr.tipo_venta, '')) <> 'SERVICIO'
        GROUP BY i.product_id, lower(trim(i.product_name))
        ORDER BY ingresos DESC, cantidad DESC
        LIMIT 4
    ) p;

    SELECT COALESCE(jsonb_agg(ls), '[]'::jsonb) INTO v_low_stock
    FROM (
        SELECT id, nombre, stock
        FROM mototech.productos
        WHERE stock > 0
          AND stock <= p_stock_umbral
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
$$;

GRANT EXECUTE ON FUNCTION public.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_dashboard_summary(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, NUMERIC) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. RESUMEN DE INVENTARIO CON FILTROS Y SIN LÍMITE DE FILAS (public y mototech)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_norm_cat_text(p_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT lower(
        regexp_replace(
            trim(
                translate(
                    COALESCE(p_text, ''),
                    'ÁÉÍÓÚÜÑáéíóúüñ',
                    'AEIOUUNaeiouun'
                )
            ),
            '\s+', ' ', 'g'
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.get_inventario_resumen(
    p_search TEXT DEFAULT NULL,
    p_categoria TEXT DEFAULT NULL,
    p_umbral NUMERIC DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_search TEXT := NULLIF(trim(COALESCE(p_search, '')), '');
    v_cat_norm TEXT := NULLIF(public.fn_norm_cat_text(p_categoria), '');
    v_total_productos BIGINT := 0;
    v_stock_total NUMERIC := 0;
    v_valor_total NUMERIC := 0;
    v_inversion_total NUMERIC := 0;
    v_bajo_stock BIGINT := 0;
    v_agotados BIGINT := 0;
    v_categorias JSONB := '[]'::jsonb;
BEGIN
    SELECT
        COUNT(*),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(stock, 0) END)::numeric, 2), 0),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(precio, 0) * COALESCE(stock, 0) END)::numeric, 2), 0),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(costo, 0) * COALESCE(stock, 0) END)::numeric, 2), 0),
        COUNT(*) FILTER (
            WHERE upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
              AND COALESCE(stock, 0) > 0
              AND COALESCE(stock, 0) <= p_umbral
        ),
        COUNT(*) FILTER (
            WHERE upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
              AND COALESCE(stock, 0) <= 0
        )
    INTO v_total_productos, v_stock_total, v_valor_total, v_inversion_total, v_bajo_stock, v_agotados
    FROM public.productos
    WHERE (v_search IS NULL OR nombre ILIKE '%' || v_search || '%' OR codigo ILIKE '%' || v_search || '%')
      AND (v_cat_norm IS NULL OR public.fn_norm_cat_text(categoria) = v_cat_norm);

    SELECT COALESCE(jsonb_agg(c.cat_label ORDER BY c.cat_norm), '[]'::jsonb)
    INTO v_categorias
    FROM (
        SELECT public.fn_norm_cat_text(categoria) AS cat_norm,
               MIN(trim(categoria)) AS cat_label
        FROM public.productos
        WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL
        GROUP BY public.fn_norm_cat_text(categoria)
    ) c;

    RETURN jsonb_build_object(
        'totalProductos', v_total_productos,
        'stockTotal', v_stock_total,
        'valorTotal', v_valor_total,
        'inversionTotal', v_inversion_total,
        'gananciaProyectada', ROUND((v_valor_total - v_inversion_total)::numeric, 2),
        'bajoStock', v_bajo_stock,
        'agotados', v_agotados,
        'categorias', v_categorias
    );
END;
$$;

CREATE OR REPLACE FUNCTION mototech.get_inventario_resumen(
    p_search TEXT DEFAULT NULL,
    p_categoria TEXT DEFAULT NULL,
    p_umbral NUMERIC DEFAULT 6
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_search TEXT := NULLIF(trim(COALESCE(p_search, '')), '');
    v_cat_norm TEXT := NULLIF(public.fn_norm_cat_text(p_categoria), '');
    v_total_productos BIGINT := 0;
    v_stock_total NUMERIC := 0;
    v_valor_total NUMERIC := 0;
    v_inversion_total NUMERIC := 0;
    v_bajo_stock BIGINT := 0;
    v_agotados BIGINT := 0;
    v_categorias JSONB := '[]'::jsonb;
BEGIN
    SELECT
        COUNT(*),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(stock, 0) END)::numeric, 2), 0),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(precio, 0) * COALESCE(stock, 0) END)::numeric, 2), 0),
        COALESCE(ROUND(SUM(CASE WHEN upper(COALESCE(tipo_venta, '')) = 'SERVICIO' THEN 0 ELSE COALESCE(costo, 0) * COALESCE(stock, 0) END)::numeric, 2), 0),
        COUNT(*) FILTER (
            WHERE upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
              AND COALESCE(stock, 0) > 0
              AND COALESCE(stock, 0) <= p_umbral
        ),
        COUNT(*) FILTER (
            WHERE upper(COALESCE(tipo_venta, '')) <> 'SERVICIO'
              AND COALESCE(stock, 0) <= 0
        )
    INTO v_total_productos, v_stock_total, v_valor_total, v_inversion_total, v_bajo_stock, v_agotados
    FROM mototech.productos
    WHERE (
        v_search IS NULL
        OR nombre ILIKE '%' || v_search || '%'
        OR codigo ILIKE '%' || v_search || '%'
        OR codigo_barra ILIKE '%' || v_search || '%'
        OR marca ILIKE '%' || v_search || '%'
        OR modelo ILIKE '%' || v_search || '%'
    )
      AND (v_cat_norm IS NULL OR public.fn_norm_cat_text(categoria) = v_cat_norm);

    SELECT COALESCE(jsonb_agg(c.cat_label ORDER BY c.cat_norm), '[]'::jsonb)
    INTO v_categorias
    FROM (
        SELECT public.fn_norm_cat_text(categoria) AS cat_norm,
               MIN(trim(categoria)) AS cat_label
        FROM mototech.productos
        WHERE NULLIF(trim(COALESCE(categoria, '')), '') IS NOT NULL
        GROUP BY public.fn_norm_cat_text(categoria)
    ) c;

    RETURN jsonb_build_object(
        'totalProductos', v_total_productos,
        'stockTotal', v_stock_total,
        'valorTotal', v_valor_total,
        'inversionTotal', v_inversion_total,
        'gananciaProyectada', ROUND((v_valor_total - v_inversion_total)::numeric, 2),
        'bajoStock', v_bajo_stock,
        'agotados', v_agotados,
        'categorias', v_categorias
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.fn_norm_cat_text(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_inventario_resumen(TEXT, TEXT, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION mototech.get_inventario_resumen(TEXT, TEXT, NUMERIC) TO authenticated;
