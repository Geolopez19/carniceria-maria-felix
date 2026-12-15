-- ==============================================================================
-- Corrige el motivo en movimientos de inventario para usar invoice_number / number
-- en lugar del UUID interno (p_order_id / p_purchase_id), y actualiza registros previos.
-- ==============================================================================

-- 1. Backfill de movimientos existentes en public.inventario_movimientos
UPDATE public.inventario_movimientos m
SET motivo = regexp_replace(
  m.motivo,
  'Factura #' || o.id::text,
  'Factura #' || o.invoice_number::text,
  'gi'
)
FROM public.sales_orders o
WHERE o.invoice_number IS NOT NULL
  AND m.motivo ILIKE '%' || 'Factura #' || o.id::text || '%';

UPDATE public.inventario_movimientos m
SET motivo = regexp_replace(
  m.motivo,
  'Orden #' || p.id::text,
  'Orden #' || p.number::text,
  'gi'
)
FROM public.purchase_orders p
WHERE p.number IS NOT NULL
  AND m.motivo ILIKE '%' || 'Orden #' || p.id::text || '%';

-- 2. Actualizar RPCs de public para usar numeración legible en futuros movimientos
CREATE OR REPLACE FUNCTION public.fn_finalize_order(p_order_id UUID)
RETURNS JSONB AS $$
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
            v_stock_anterior := v_prod.stock;

            UPDATE public.productos
            SET stock_empacado = stock_empacado - v_pkg.peso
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

            IF v_prod.stock_granel < v_item.qty THEN
                RAISE EXCEPTION 'INSUFFICIENT_STOCK for product % (need %, have %)', v_prod.id, v_item.qty, v_prod.stock_granel;
            END IF;

            v_stock_anterior := v_prod.stock;

            UPDATE public.productos
            SET stock_granel = stock_granel - v_item.qty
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
        paid_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.fn_cancel_order(p_order_id UUID)
RETURNS JSONB AS $$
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

    FOR v_item IN SELECT * FROM public.sales_order_items WHERE order_id = p_order_id LOOP
        IF v_item.package_id IS NOT NULL THEN
            SELECT * INTO v_pkg FROM public.paquetes WHERE id = v_item.package_id FOR UPDATE;
            IF FOUND THEN
                UPDATE public.paquetes
                SET estado = 'DISPONIBLE',
                    updated_at = NOW()
                WHERE id = v_pkg.id;

                SELECT * INTO v_prod FROM public.productos WHERE id = v_pkg.producto_id FOR UPDATE;
                v_stock_anterior := v_prod.stock;

                UPDATE public.productos
                SET stock_empacado = stock_empacado + v_pkg.peso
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
        ELSIF v_item.product_id IS NOT NULL THEN
            SELECT * INTO v_prod FROM public.productos WHERE id = v_item.product_id FOR UPDATE;
            IF FOUND THEN
                v_stock_anterior := v_prod.stock;

                UPDATE public.productos
                SET stock_granel = stock_granel + v_item.qty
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

    UPDATE public.sales_orders
    SET status = 'cancelled'
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.finalize_purchase_batch(p_purchase_id UUID)
RETURNS JSONB AS $$
DECLARE
    v_item RECORD;
    v_stock_actual NUMERIC;
    v_stock_nuevo NUMERIC;
    v_purchase public.purchase_orders;
BEGIN
    SELECT * INTO v_purchase FROM public.purchase_orders WHERE id = p_purchase_id FOR UPDATE;

    FOR v_item IN SELECT * FROM public.purchase_order_items WHERE purchase_id = p_purchase_id LOOP
        IF v_item.product_id IS NOT NULL AND v_item.qty > 0 THEN
            SELECT stock_granel INTO v_stock_actual FROM public.productos WHERE id = v_item.product_id FOR UPDATE;

            IF FOUND THEN
                v_stock_actual := COALESCE(v_stock_actual, 0);
                v_stock_nuevo := v_stock_actual + v_item.qty;

                UPDATE public.productos
                SET stock_granel = v_stock_nuevo
                WHERE id = v_item.product_id;

                SELECT stock INTO v_stock_nuevo FROM public.productos WHERE id = v_item.product_id;

                INSERT INTO public.inventario_movimientos (
                    producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                ) VALUES (
                    v_item.product_id,
                    v_item.product_name,
                    'entrada',
                    v_item.qty,
                    v_stock_actual,
                    v_stock_nuevo,
                    'Compra - Orden #' || COALESCE(v_purchase.number::text, p_purchase_id::text)
                );
            END IF;
        END IF;
    END LOOP;

    UPDATE public.purchase_orders
    SET status = 'completed',
        completed_at = NOW()
    WHERE id = p_purchase_id
    RETURNING * INTO v_purchase;

    RETURN to_jsonb(v_purchase);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
