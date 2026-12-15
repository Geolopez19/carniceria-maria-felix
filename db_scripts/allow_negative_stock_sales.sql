-- ==============================================================================
-- Permite crear productos con stock 0 y venderlos en el momento (stock negativo temporal)
-- sin bloquear la factura en public (Carnicería) ni mototech (JyG MotoTech).
-- Al registrar la compra real después, el stock negativo se compensa automáticamente.
-- Ejecutar en el SQL Editor de Supabase.
-- ==============================================================================

-- 1. Eliminar restricciones CHECK sobre stock / stock_granel en public.productos y mototech.productos
ALTER TABLE public.productos DROP CONSTRAINT IF EXISTS productos_stock_check;
ALTER TABLE public.productos DROP CONSTRAINT IF EXISTS productos_stock_granel_check;
ALTER TABLE mototech.productos DROP CONSTRAINT IF EXISTS productos_stock_check;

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
          AND pg_get_constraintdef(con.oid) ~* '\y(stock|stock_granel)\y'
          AND pg_get_constraintdef(con.oid) ~ '>='
          AND pg_get_constraintdef(con.oid) !~* 'stock_empacado'
    LOOP
        EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT IF EXISTS %I', r.nspname, r.relname, r.conname);
    END LOOP;
END $$;

-- 2. Actualizar public.fn_finalize_order (Carnicería) permitiendo venta con stock 0 / negativo en granel/unidad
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
            -- Venta de paquete físico (requiere que ese paquete específico exista y esté disponible)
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
        paid_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Actualizar mototech.fn_finalize_order (JyG MotoTech) permitiendo venta con stock 0 / negativo y manteniendo lock de factura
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
                v_stock_anterior := COALESCE(v_prod.stock, 0);
                v_stock_nuevo := v_stock_anterior - v_item.qty;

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
