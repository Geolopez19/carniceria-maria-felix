-- ==============================================================================
-- INTEGRIDAD DE PAQUETES Y KARDEX (Esquema public · Carnicería)
-- Ejecutar en el SQL Editor de Supabase.
--
-- Incluye:
--   1. public.fn_crear_paquete(...) actualizado: acepta p_codigo_barras opcional,
--      bloquea producto FOR UPDATE, captura stock_anterior ANTES de actualizar
--      stock_empacado/stock_granel y registra tipo 'entrada' cuando p_descontar_granel = FALSE.
--   2. public.fn_anular_paquete(p_paquete_id, p_devolver_granel, p_motivo):
--      anula/elimina un paquete DISPONIBLE no referenciado en ventas,
--      recalcula stock_empacado desde paquetes DISPONIBLE restantes, opcionalmente
--      devuelve el peso a stock_granel y registra el movimiento en Kardex.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ACTUALIZAR public.fn_crear_paquete
--    Elimina la sobrecarga previa de 7 parámetros para evitar ambigüedad
--    al agregar p_codigo_barras opcional.
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.fn_crear_paquete(UUID, UUID, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN);

CREATE OR REPLACE FUNCTION public.fn_crear_paquete(
    p_producto_id UUID,
    p_lote_id UUID,
    p_peso NUMERIC,
    p_precio_por_unidad NUMERIC,
    p_fecha_empaque TIMESTAMPTZ,
    p_fecha_vencimiento TIMESTAMPTZ,
    p_descontar_granel BOOLEAN DEFAULT TRUE,
    p_codigo_barras TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_seq BIGINT;
    v_sub_codigo TEXT;
    v_codigo_barras TEXT;
    v_custom_barcode TEXT;
    v_precio_total NUMERIC;
    v_prod public.productos;
    v_paquete public.paquetes;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_descontar BOOLEAN := COALESCE(p_descontar_granel, TRUE);
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado para crear paquetes';
    END IF;

    IF p_peso IS NULL OR p_peso <= 0 THEN
        RAISE EXCEPTION 'INVALID_PACKAGE_WEIGHT';
    END IF;

    IF p_precio_por_unidad IS NULL OR p_precio_por_unidad < 0 THEN
        RAISE EXCEPTION 'INVALID_PACKAGE_PRICE';
    END IF;

    v_custom_barcode := NULLIF(trim(COALESCE(p_codigo_barras, '')), '');

    IF v_custom_barcode IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.paquetes
        WHERE codigo_barras = v_custom_barcode
           OR sub_codigo = v_custom_barcode
    ) THEN
        RAISE EXCEPTION 'PACKAGE_BARCODE_ALREADY_EXISTS';
    END IF;

    -- Bloquear producto y capturar stock_anterior ANTES de modificar existencias
    SELECT * INTO v_prod
    FROM public.productos
    WHERE id = p_producto_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PRODUCT_NOT_FOUND';
    END IF;

    IF v_descontar AND COALESCE(v_prod.stock_granel, 0) < p_peso THEN
        RAISE EXCEPTION 'INSUFFICIENT_BULK_STOCK';
    END IF;

    v_stock_anterior := COALESCE(v_prod.stock, 0);

    -- Generar sub_codigo y código de barras incremental (o usar código personalizado)
    v_seq := nextval('public.paquete_seq');
    v_sub_codigo := 'PAQ-' || lpad(v_seq::text, 6, '0');
    v_codigo_barras := COALESCE(v_custom_barcode, '2' || lpad(v_seq::text, 11, '0'));
    v_precio_total := round(p_peso * p_precio_por_unidad, 2);

    -- Actualizar stock (trg_sync_total_stock recalcula stock = stock_granel + stock_empacado)
    IF v_descontar THEN
        UPDATE public.productos
        SET stock_granel = COALESCE(stock_granel, 0) - p_peso,
            stock_empacado = COALESCE(stock_empacado, 0) + p_peso,
            updated_at = NOW()
        WHERE id = p_producto_id
        RETURNING stock INTO v_stock_nuevo;
    ELSE
        UPDATE public.productos
        SET stock_empacado = COALESCE(stock_empacado, 0) + p_peso,
            updated_at = NOW()
        WHERE id = p_producto_id
        RETURNING stock INTO v_stock_nuevo;
    END IF;

    -- Registrar paquete físico
    INSERT INTO public.paquetes (
        producto_id, lote_id, sub_codigo, codigo_barras, peso,
        precio_por_unidad, precio_total, fecha_empaque, fecha_vencimiento, estado
    ) VALUES (
        p_producto_id, p_lote_id, v_sub_codigo, v_codigo_barras, p_peso,
        p_precio_por_unidad, v_precio_total, COALESCE(p_fecha_empaque, NOW()), p_fecha_vencimiento, 'DISPONIBLE'
    )
    RETURNING * INTO v_paquete;

    -- Registrar movimiento exacto en Kardex
    INSERT INTO public.inventario_movimientos (
        producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
    ) VALUES (
        p_producto_id,
        v_prod.nombre,
        CASE WHEN v_descontar THEN 'ajuste' ELSE 'entrada' END,
        p_peso,
        v_stock_anterior,
        COALESCE(v_stock_nuevo, v_stock_anterior),
        'Empaquetado - Paquete ' || v_sub_codigo
    );

    RETURN to_jsonb(v_paquete);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_crear_paquete(UUID, UUID, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_crear_paquete(UUID, UUID, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. NUEVO RPC public.fn_anular_paquete
--    Anula (elimina) un paquete DISPONIBLE erróneo sin ventas asociadas.
--    Nota: Se deja el lote en public.lotes porque otros paquetes pueden compartirlo.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_anular_paquete(
    p_paquete_id UUID,
    p_devolver_granel BOOLEAN DEFAULT FALSE,
    p_motivo TEXT DEFAULT 'Anulación de paquete por mal ingreso'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pkg public.paquetes;
    v_prod public.productos;
    v_stock_anterior NUMERIC;
    v_stock_nuevo NUMERIC;
    v_granel_nuevo NUMERIC;
    v_empacado_nuevo NUMERIC;
    v_empacado_real NUMERIC;
    v_delta NUMERIC;
    v_tipo TEXT;
    v_cantidad NUMERIC;
    v_devolver BOOLEAN := COALESCE(p_devolver_granel, FALSE);
    v_motivo_final TEXT;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado para anular paquetes';
    END IF;

    IF p_paquete_id IS NULL THEN
        RAISE EXCEPTION 'PACKAGE_NOT_FOUND';
    END IF;

    SELECT * INTO v_pkg
    FROM public.paquetes
    WHERE id = p_paquete_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PACKAGE_NOT_FOUND';
    END IF;

    IF v_pkg.estado <> 'DISPONIBLE' THEN
        RAISE EXCEPTION 'PACKAGE_NOT_AVAILABLE';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.sales_order_items
        WHERE package_id = p_paquete_id
    ) THEN
        RAISE EXCEPTION 'PACKAGE_REFERENCED_IN_SALE';
    END IF;

    SELECT * INTO v_prod
    FROM public.productos
    WHERE id = v_pkg.producto_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PRODUCT_NOT_FOUND';
    END IF;

    v_stock_anterior := COALESCE(v_prod.stock, 0);

    -- Eliminar el paquete erróneo (solo DISPONIBLE y sin referencias en ventas)
    DELETE FROM public.paquetes
    WHERE id = p_paquete_id;

    -- Recalcular stock_empacado desde los paquetes DISPONIBLE restantes
    SELECT COALESCE(SUM(peso), 0)
    INTO v_empacado_real
    FROM public.paquetes
    WHERE producto_id = v_pkg.producto_id
      AND estado = 'DISPONIBLE';

    IF v_devolver THEN
        UPDATE public.productos
        SET stock_granel = COALESCE(stock_granel, 0) + v_pkg.peso,
            stock_empacado = v_empacado_real,
            updated_at = NOW()
        WHERE id = v_pkg.producto_id
        RETURNING stock, stock_granel, stock_empacado
        INTO v_stock_nuevo, v_granel_nuevo, v_empacado_nuevo;
    ELSE
        UPDATE public.productos
        SET stock_empacado = v_empacado_real,
            updated_at = NOW()
        WHERE id = v_pkg.producto_id
        RETURNING stock, stock_granel, stock_empacado
        INTO v_stock_nuevo, v_granel_nuevo, v_empacado_nuevo;
    END IF;

    v_delta := COALESCE(v_stock_nuevo, 0) - v_stock_anterior;
    v_tipo := CASE
        WHEN v_delta < 0 THEN 'salida'
        WHEN v_delta > 0 THEN 'entrada'
        ELSE 'ajuste'
    END;
    v_cantidad := CASE
        WHEN v_delta <> 0 THEN ABS(v_delta)
        ELSE v_pkg.peso
    END;

    v_motivo_final := COALESCE(NULLIF(trim(p_motivo), ''), 'Anulación de paquete por mal ingreso')
        || ' - Paquete ' || v_pkg.sub_codigo
        || CASE
            WHEN v_devolver THEN ' (devuelto a granel)'
            ELSE ' (sin reintegro a granel)'
        END;

    INSERT INTO public.inventario_movimientos (
        producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo
    ) VALUES (
        v_pkg.producto_id,
        v_prod.nombre,
        v_tipo,
        v_cantidad,
        v_stock_anterior,
        COALESCE(v_stock_nuevo, 0),
        v_motivo_final
    );

    RETURN jsonb_build_object(
        'deleted_package_id', v_pkg.id,
        'sub_codigo', v_pkg.sub_codigo,
        'codigo_barras', v_pkg.codigo_barras,
        'producto_id', v_pkg.producto_id,
        'peso', v_pkg.peso,
        'devolver_granel', v_devolver,
        'stock_anterior', v_stock_anterior,
        'stock_nuevo', COALESCE(v_stock_nuevo, 0),
        'stock_granel', v_granel_nuevo,
        'stock_empacado', v_empacado_nuevo
    );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_anular_paquete(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_anular_paquete(UUID, BOOLEAN, TEXT) TO authenticated;
