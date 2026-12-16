-- ==============================================================================
-- FASE 1 (3/3) · PREVENCIÓN DE DUPLICADOS, STOCK NEGATIVO TEMPORAL Y PRECISIÓN 3 DECIMALES
-- Esquemas cubiertos: public (Carnicería) y mototech (JyG MotoTech)
--
-- PRERREQUISITO:
--   Ejecutar DESPUÉS de audit_duplicates_and_stock.sql y cleanup_duplicates_and_stock.sql
--   (cuando ya no existan productos duplicados en public.productos ni mototech.productos).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ASEGURAR FUNCIÓN INMUTABLE public.fn_norm_text(TEXT)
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
-- 2. VERIFICACIÓN PREVIA DE UNICIDAD (FALLA CON MENSAJE CLARO SI QUEDAN DUPLICADOS)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_pub_name_dups INT;
    v_pub_code_dups INT;
    v_moto_var_dups INT;
    v_moto_code_dups INT;
    v_moto_bar_dups INT;
BEGIN
    SELECT COUNT(*) INTO v_pub_name_dups FROM (
        SELECT public.fn_norm_text(nombre)
        FROM public.productos
        WHERE public.fn_norm_text(nombre) <> ''
        GROUP BY 1 HAVING COUNT(*) > 1
    ) t;

    SELECT COUNT(*) INTO v_pub_code_dups FROM (
        SELECT lower(trim(codigo))
        FROM public.productos
        WHERE codigo IS NOT NULL AND trim(codigo) <> ''
        GROUP BY 1 HAVING COUNT(*) > 1
    ) t;

    SELECT COUNT(*) INTO v_moto_var_dups FROM (
        SELECT
            public.fn_norm_text(nombre),
            public.fn_norm_text(marca),
            public.fn_norm_text(modelo),
            public.fn_norm_text(talla),
            public.fn_norm_text(color)
        FROM mototech.productos
        WHERE public.fn_norm_text(nombre) <> ''
        GROUP BY 1, 2, 3, 4, 5 HAVING COUNT(*) > 1
    ) t;

    SELECT COUNT(*) INTO v_moto_code_dups FROM (
        SELECT lower(trim(codigo))
        FROM mototech.productos
        WHERE codigo IS NOT NULL AND trim(codigo) <> ''
        GROUP BY 1 HAVING COUNT(*) > 1
    ) t;

    SELECT COUNT(*) INTO v_moto_bar_dups FROM (
        SELECT lower(trim(codigo_barra))
        FROM mototech.productos
        WHERE codigo_barra IS NOT NULL AND trim(codigo_barra) <> ''
        GROUP BY 1 HAVING COUNT(*) > 1
    ) t;

    IF v_pub_name_dups > 0 OR v_pub_code_dups > 0
       OR v_moto_var_dups > 0 OR v_moto_code_dups > 0 OR v_moto_bar_dups > 0 THEN
        RAISE EXCEPTION 'DUPLICATES_EXIST: ejecuta audit_duplicates_and_stock.sql y cleanup_duplicates_and_stock.sql antes de crear índices únicos (public nombre=%, public codigo=%, mototech variante=%, mototech codigo=%, mototech codigo_barra=%)',
            v_pub_name_dups, v_pub_code_dups, v_moto_var_dups, v_moto_code_dups, v_moto_bar_dups;
    END IF;
END $$;

-- Normalizar espacios/vacíos en registros ya libres de duplicados
UPDATE public.productos
SET
    nombre = regexp_replace(trim(nombre), '\s+', ' ', 'g'),
    codigo = NULLIF(trim(codigo), '')
WHERE nombre <> regexp_replace(trim(nombre), '\s+', ' ', 'g')
   OR (codigo IS NOT NULL AND (codigo <> trim(codigo) OR trim(codigo) = ''));

UPDATE mototech.productos
SET
    nombre = regexp_replace(trim(nombre), '\s+', ' ', 'g'),
    codigo = NULLIF(trim(codigo), ''),
    codigo_barra = NULLIF(trim(codigo_barra), ''),
    marca = NULLIF(regexp_replace(trim(COALESCE(marca, '')), '\s+', ' ', 'g'), ''),
    modelo = NULLIF(regexp_replace(trim(COALESCE(modelo, '')), '\s+', ' ', 'g'), ''),
    talla = NULLIF(regexp_replace(trim(COALESCE(talla, '')), '\s+', ' ', 'g'), ''),
    color = NULLIF(regexp_replace(trim(COALESCE(color, '')), '\s+', ' ', 'g'), '')
WHERE nombre <> regexp_replace(trim(nombre), '\s+', ' ', 'g')
   OR (codigo IS NOT NULL AND (codigo <> trim(codigo) OR trim(codigo) = ''))
   OR (codigo_barra IS NOT NULL AND (codigo_barra <> trim(codigo_barra) OR trim(codigo_barra) = ''))
   OR (marca IS NOT NULL AND marca <> regexp_replace(trim(marca), '\s+', ' ', 'g'))
   OR (modelo IS NOT NULL AND modelo <> regexp_replace(trim(modelo), '\s+', ' ', 'g'))
   OR (talla IS NOT NULL AND talla <> regexp_replace(trim(talla), '\s+', ' ', 'g'))
   OR (color IS NOT NULL AND color <> regexp_replace(trim(color), '\s+', ' ', 'g'));

-- ------------------------------------------------------------------------------
-- 3. ÍNDICES ÚNICOS FUNCIONALES PARCIALES PARA PREVENIR DUPLICADOS
--    Nota: public.productos no posee columna `activo` (a diferencia de mototech.productos),
--    por lo que el índice de nombre normalizado aplica a todo el catálogo activo de public.
-- ------------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_productos_codigo_uniq
    ON public.productos (lower(trim(codigo)))
    WHERE codigo IS NOT NULL AND trim(codigo) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_public_productos_nombre_norm_uniq
    ON public.productos (public.fn_norm_text(nombre))
    WHERE public.fn_norm_text(nombre) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_mototech_productos_codigo_uniq
    ON mototech.productos (lower(trim(codigo)))
    WHERE codigo IS NOT NULL AND trim(codigo) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_mototech_productos_codigo_barra_uniq
    ON mototech.productos (lower(trim(codigo_barra)))
    WHERE codigo_barra IS NOT NULL AND trim(codigo_barra) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_mototech_productos_variant_norm_uniq
    ON mototech.productos (
        public.fn_norm_text(nombre),
        public.fn_norm_text(marca),
        public.fn_norm_text(modelo),
        public.fn_norm_text(talla),
        public.fn_norm_text(color)
    )
    WHERE public.fn_norm_text(nombre) <> '';

-- ------------------------------------------------------------------------------
-- 4. AMPLIAR PRECISIÓN A 3 DECIMALES NUMERIC(12, 3) EN mototech (SI ESTÁ EN 12,2)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT table_schema, table_name, column_name, numeric_precision
        FROM information_schema.columns
        WHERE table_schema = 'mototech'
          AND (
              (table_name = 'productos' AND column_name = 'stock')
              OR (table_name = 'sales_order_items' AND column_name = 'qty')
              OR (table_name = 'purchase_order_items' AND column_name = 'qty')
              OR (table_name = 'inventario_movimientos' AND column_name IN ('cantidad', 'stock_anterior', 'stock_nuevo'))
              OR (table_name = 'apartados_items' AND column_name = 'qty')
          )
          AND data_type = 'numeric'
          AND numeric_scale IS NOT NULL
          AND numeric_scale < 3
    LOOP
        EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I TYPE NUMERIC(%s, 3)',
            r.table_schema,
            r.table_name,
            r.column_name,
            GREATEST(COALESCE(r.numeric_precision, 12), 12)
        );
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 5. PERMITIR STOCK 0 / NEGATIVO TEMPORAL EN public Y mototech
--    (Conserva restricciones >= 0 en stock_empacado, precio y costo)
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 6. ACTUALIZAR RPCs DE FINALIZACIÓN Y CANCELACIÓN EN public Y mototech
-- ------------------------------------------------------------------------------

-- 6A. public.fn_finalize_order: permite stock 0 / negativo temporal en granel/unidad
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

-- 6B. public.fn_cancel_order: SOLO reintegra paquetes y stock si v_order.status = 'paid'
--     (Corrige el bug previo donde cancelar un borrador 'draft' sumaba stock fantasma)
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
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

-- 6C. mototech.fn_finalize_order: permite stock 0 / negativo temporal y mantiene lock de factura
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
$$;

-- 6D. mototech.fn_cancel_order: refuerza FOR UPDATE, COALESCE y search_path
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
                    v_stock_anterior := COALESCE(v_prod.stock, 0);
                    v_stock_nuevo := v_stock_anterior + v_item.qty;

                    UPDATE mototech.productos SET stock = v_stock_nuevo WHERE id = v_item.product_id;

                    INSERT INTO mototech.inventario_movimientos (
                        producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
                    ) VALUES (
                        v_item.product_id, v_prod.nombre, 'entrada', v_item.qty, v_stock_anterior, v_stock_nuevo, 'Cancelación Venta #' || COALESCE(v_order.invoice_number, 0)
                    );
                END IF;
            END IF;
        END LOOP;
    END IF;

    UPDATE mototech.sales_orders
    SET status = 'cancelled', updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;
