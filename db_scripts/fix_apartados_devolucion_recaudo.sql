-- ==============================================================================
-- Excluye apartados cancelados/devueltos del recaudo en el resumen del dashboard
-- y limpia registros previos de devoluciones en mototech.
-- Ejecutar en el SQL Editor de Supabase.
-- ==============================================================================

-- 1. Cancelar ventas asociadas en mototech.sales_orders de apartados ya devueltos
UPDATE mototech.sales_orders o
SET status = 'cancelled',
    updated_at = NOW()
FROM mototech.apartados a
WHERE a.status = 'cancelado'
  AND a.codigo_apartado IS NOT NULL
  AND o.status = 'paid'
  AND o.customer_name ILIKE '%' || a.codigo_apartado || '%';

-- 2. Reiniciar total_abonado = 0 y saldo_pendiente = 0 en apartados cancelados/devueltos previos (respaldando el reembolso en notas si no existía)
UPDATE mototech.apartados
SET notas = CASE
        WHEN COALESCE(notas, '') ~* 'Reembolso:' THEN notas
        ELSE COALESCE(NULLIF(notas, '') || ' | ', '') || 'Devolución completa (Reembolso: C$ ' || COALESCE(total_abonado, 0)::text || ')'
    END,
    total_abonado = 0,
    saldo_pendiente = 0,
    updated_at = NOW()
WHERE status = 'cancelado'
  AND (COALESCE(total_abonado, 0) <> 0 OR COALESCE(saldo_pendiente, 0) <> 0);

-- 3. Actualizar mototech.get_dashboard_summary para omitir abonos de apartados cancelados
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
