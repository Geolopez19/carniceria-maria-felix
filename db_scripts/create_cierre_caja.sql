-- ==============================================================================
-- FASE 2 · CIERRE DE CAJA DIARIO (Esquemas public y mototech)
-- Script idempotente para ejecutar en el SQL Editor de Supabase.
--
-- Incluye:
--   1. Tablas `cierres_caja` y `movimientos_caja` en `public` y `mototech`
--      (máximo 1 turno abierto por empresa mediante índice parcial único).
--   2. Columnas faltantes en `purchase_orders` (`payment_method`, `paid_from_cash`)
--      y `sales_orders` (`created_by`, `apartado_id` en mototech;
--      `cancelled_at`, `cancelled_by` en ambos esquemas).
--   3. Políticas RLS por empresa (`is_staff()` + `is_user_authorized_for_company`).
--   4. RPCs `get_cierre_diario_preview`, `fn_abrir_caja`,
--      `fn_registrar_movimiento_caja`, `fn_cerrar_caja` en `public` y `mototech`.
--   5. Actualización de `fn_cancel_order` para registrar `cancelled_at`/`cancelled_by`.
-- ==============================================================================

-- ==============================================================================
-- 1. EXTENSIONES DE COLUMNAS EN TABLAS EXISTENTES
-- ==============================================================================

-- Compras: método de pago y bandera de pago con efectivo de caja
ALTER TABLE public.purchase_orders
    ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'transferencia';
ALTER TABLE public.purchase_orders
    ADD COLUMN IF NOT EXISTS paid_from_cash BOOLEAN DEFAULT FALSE;

ALTER TABLE mototech.purchase_orders
    ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'transferencia';
ALTER TABLE mototech.purchase_orders
    ADD COLUMN IF NOT EXISTS paid_from_cash BOOLEAN DEFAULT FALSE;

-- Ventas: usuario creador, vínculo explícito a apartado (MotoTech) y metadata de anulación
ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS created_by UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'mototech'
          AND table_name = 'sales_orders'
          AND column_name = 'apartado_id'
    ) THEN
        ALTER TABLE mototech.sales_orders
            ADD COLUMN apartado_id UUID REFERENCES mototech.apartados(id) ON DELETE SET NULL;
    END IF;
END $$;

ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS amount_received NUMERIC DEFAULT 0;
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS change_given NUMERIC DEFAULT 0;
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.sales_orders
    ADD COLUMN IF NOT EXISTS cancelled_by UUID;

ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS amount_received NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS change_given NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE mototech.sales_orders
    ADD COLUMN IF NOT EXISTS cancelled_by UUID;

CREATE INDEX IF NOT EXISTS idx_mototech_sales_orders_apartado_id
    ON mototech.sales_orders (apartado_id)
    WHERE apartado_id IS NOT NULL;

-- ==============================================================================
-- 2. TABLAS DE CIERRE DE CAJA Y MOVIMIENTOS EN public (Carnicería)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.cierres_caja (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha_cierre DATE NOT NULL,
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    opened_by UUID,
    opened_by_name TEXT,
    closed_by UUID,
    closed_by_name TEXT,
    status TEXT NOT NULL DEFAULT 'abierto' CHECK (status IN ('abierto', 'cerrado')),
    fondo_inicial NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_tarjeta NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_transferencia NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_credito NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_otro NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_recibido_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_vuelto NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_cancelado NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cantidad_ventas INTEGER NOT NULL DEFAULT 0,
    cantidad_canceladas INTEGER NOT NULL DEFAULT 0,
    abonos_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    abonos_otros NUMERIC(12, 2) NOT NULL DEFAULT 0,
    apartados_entregados_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ingresos_caja NUMERIC(12, 2) NOT NULL DEFAULT 0,
    egresos_caja NUMERIC(12, 2) NOT NULL DEFAULT 0,
    compras_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    efectivo_esperado NUMERIC(12, 2) NOT NULL DEFAULT 0,
    efectivo_contado NUMERIC(12, 2),
    diferencia NUMERIC(12, 2),
    denominaciones JSONB NOT NULL DEFAULT '{}'::jsonb,
    notas TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.movimientos_caja (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cierre_id UUID REFERENCES public.cierres_caja(id) ON DELETE CASCADE,
    fecha DATE NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('ingreso', 'retiro', 'gasto')),
    monto NUMERIC(12, 2) NOT NULL CHECK (monto > 0),
    motivo TEXT NOT NULL,
    created_by UUID,
    created_by_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_public_cierres_caja_single_open
    ON public.cierres_caja (status)
    WHERE status = 'abierto';

CREATE INDEX IF NOT EXISTS idx_public_cierres_caja_fecha_desc
    ON public.cierres_caja (fecha_cierre DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_movimientos_caja_cierre_desc
    ON public.movimientos_caja (cierre_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_movimientos_caja_fecha_desc
    ON public.movimientos_caja (fecha DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_public_cierres_caja_updated_at ON public.cierres_caja;
CREATE TRIGGER trg_public_cierres_caja_updated_at
    BEFORE UPDATE ON public.cierres_caja
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================================================
-- 3. TABLAS DE CIERRE DE CAJA Y MOVIMIENTOS EN mototech (JyG MotoTech)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS mototech.cierres_caja (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha_cierre DATE NOT NULL,
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    opened_by UUID,
    opened_by_name TEXT,
    closed_by UUID,
    closed_by_name TEXT,
    status TEXT NOT NULL DEFAULT 'abierto' CHECK (status IN ('abierto', 'cerrado')),
    fondo_inicial NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_tarjeta NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_transferencia NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_credito NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ventas_otro NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_recibido_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_vuelto NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_cancelado NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cantidad_ventas INTEGER NOT NULL DEFAULT 0,
    cantidad_canceladas INTEGER NOT NULL DEFAULT 0,
    abonos_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    abonos_otros NUMERIC(12, 2) NOT NULL DEFAULT 0,
    apartados_entregados_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ingresos_caja NUMERIC(12, 2) NOT NULL DEFAULT 0,
    egresos_caja NUMERIC(12, 2) NOT NULL DEFAULT 0,
    compras_efectivo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    efectivo_esperado NUMERIC(12, 2) NOT NULL DEFAULT 0,
    efectivo_contado NUMERIC(12, 2),
    diferencia NUMERIC(12, 2),
    denominaciones JSONB NOT NULL DEFAULT '{}'::jsonb,
    notas TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mototech.movimientos_caja (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cierre_id UUID REFERENCES mototech.cierres_caja(id) ON DELETE CASCADE,
    fecha DATE NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('ingreso', 'retiro', 'gasto')),
    monto NUMERIC(12, 2) NOT NULL CHECK (monto > 0),
    motivo TEXT NOT NULL,
    created_by UUID,
    created_by_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mototech_cierres_caja_single_open
    ON mototech.cierres_caja (status)
    WHERE status = 'abierto';

CREATE INDEX IF NOT EXISTS idx_mototech_cierres_caja_fecha_desc
    ON mototech.cierres_caja (fecha_cierre DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mototech_movimientos_caja_cierre_desc
    ON mototech.movimientos_caja (cierre_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mototech_movimientos_caja_fecha_desc
    ON mototech.movimientos_caja (fecha DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_mototech_cierres_caja_updated_at ON mototech.cierres_caja;
CREATE TRIGGER trg_mototech_cierres_caja_updated_at
    BEFORE UPDATE ON mototech.cierres_caja
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==============================================================================
-- 4. SEGURIDAD RLS Y PERMISOS SOBRE TABLAS DE CAJA
-- ==============================================================================

ALTER TABLE public.cierres_caja ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos_caja ENABLE ROW LEVEL SECURITY;
ALTER TABLE mototech.cierres_caja ENABLE ROW LEVEL SECURITY;
ALTER TABLE mototech.movimientos_caja ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_cierres_caja_staff_all" ON public.cierres_caja;
CREATE POLICY "public_cierres_caja_staff_all" ON public.cierres_caja
    FOR ALL TO authenticated
    USING ((select public.is_staff()) AND public.is_user_authorized_for_company('carniceria'))
    WITH CHECK ((select public.is_staff()) AND public.is_user_authorized_for_company('carniceria'));

DROP POLICY IF EXISTS "public_movimientos_caja_staff_all" ON public.movimientos_caja;
CREATE POLICY "public_movimientos_caja_staff_all" ON public.movimientos_caja
    FOR ALL TO authenticated
    USING ((select public.is_staff()) AND public.is_user_authorized_for_company('carniceria'))
    WITH CHECK ((select public.is_staff()) AND public.is_user_authorized_for_company('carniceria'));

DROP POLICY IF EXISTS "mototech_cierres_caja_staff_all" ON mototech.cierres_caja;
CREATE POLICY "mototech_cierres_caja_staff_all" ON mototech.cierres_caja
    FOR ALL TO authenticated
    USING ((select public.is_staff()) AND public.is_user_authorized_for_company('mototech'))
    WITH CHECK ((select public.is_staff()) AND public.is_user_authorized_for_company('mototech'));

DROP POLICY IF EXISTS "mototech_movimientos_caja_staff_all" ON mototech.movimientos_caja;
CREATE POLICY "mototech_movimientos_caja_staff_all" ON mototech.movimientos_caja
    FOR ALL TO authenticated
    USING ((select public.is_staff()) AND public.is_user_authorized_for_company('mototech'))
    WITH CHECK ((select public.is_staff()) AND public.is_user_authorized_for_company('mototech'));

REVOKE ALL ON TABLE public.cierres_caja FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.movimientos_caja FROM PUBLIC, anon;
REVOKE ALL ON TABLE mototech.cierres_caja FROM PUBLIC, anon;
REVOKE ALL ON TABLE mototech.movimientos_caja FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cierres_caja TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.movimientos_caja TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mototech.cierres_caja TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mototech.movimientos_caja TO authenticated;

GRANT ALL ON TABLE public.cierres_caja TO service_role;
GRANT ALL ON TABLE public.movimientos_caja TO service_role;
GRANT ALL ON TABLE mototech.cierres_caja TO service_role;
GRANT ALL ON TABLE mototech.movimientos_caja TO service_role;

-- ==============================================================================
-- 5. RPCs EN public (Carnicería)
-- ==============================================================================

-- 5A. Preview / resumen diario de caja (Carnicería)
CREATE OR REPLACE FUNCTION public.get_cierre_diario_preview(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE)
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_cierre_abierto public.cierres_caja;
    v_cierres_dia JSONB;
    v_historial JSONB;
    v_movimientos JSONB;
    v_ventas_efectivo NUMERIC := 0;
    v_ventas_tarjeta NUMERIC := 0;
    v_ventas_transferencia NUMERIC := 0;
    v_ventas_credito NUMERIC := 0;
    v_ventas_otro NUMERIC := 0;
    v_ventas_total NUMERIC := 0;
    v_cantidad_ventas INTEGER := 0;
    v_total_recibido_efectivo NUMERIC := 0;
    v_total_vuelto NUMERIC := 0;
    v_total_cancelado NUMERIC := 0;
    v_cantidad_canceladas INTEGER := 0;
    v_ingresos_caja NUMERIC := 0;
    v_egresos_caja NUMERIC := 0;
    v_compras_efectivo NUMERIC := 0;
    v_fondo_inicial NUMERIC := 0;
    v_efectivo_esperado NUMERIC := 0;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    SELECT * INTO v_cierre_abierto
    FROM public.cierres_caja
    WHERE status = 'abierto'
    ORDER BY opened_at DESC
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(c ORDER BY c.created_at DESC), '[]'::jsonb)
    INTO v_cierres_dia
    FROM public.cierres_caja c
    WHERE c.fecha_cierre = v_fecha;

    SELECT COALESCE(jsonb_agg(h ORDER BY h.fecha_cierre DESC, h.created_at DESC), '[]'::jsonb)
    INTO v_historial
    FROM (
        SELECT *
        FROM public.cierres_caja
        ORDER BY fecha_cierre DESC, created_at DESC
        LIMIT 15
    ) h;

    -- Ventas pagadas del día (Carnicería)
    SELECT
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'tarjeta' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'transferencia' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'credito' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) NOT IN ('efectivo', 'tarjeta', 'transferencia', 'credito') THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COUNT(o.id)::INTEGER,
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.amount_received, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.change_given, 0) ELSE 0 END), 0)
    INTO
        v_ventas_efectivo,
        v_ventas_tarjeta,
        v_ventas_transferencia,
        v_ventas_credito,
        v_ventas_otro,
        v_cantidad_ventas,
        v_total_recibido_efectivo,
        v_total_vuelto
    FROM public.sales_orders o
    WHERE o.status = 'paid'
      AND (COALESCE(o.paid_at, o.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    v_ventas_total := v_ventas_efectivo + v_ventas_tarjeta + v_ventas_transferencia + v_ventas_credito + v_ventas_otro;

    -- Ventas anuladas del día
    SELECT
        COALESCE(SUM(COALESCE(o.total, 0)), 0),
        COUNT(o.id)::INTEGER
    INTO v_total_cancelado, v_cantidad_canceladas
    FROM public.sales_orders o
    WHERE o.status = 'cancelled'
      AND (COALESCE(o.cancelled_at, o.updated_at, o.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    -- Compras pagadas con efectivo de caja
    SELECT COALESCE(SUM(COALESCE(po.total, 0)), 0)
    INTO v_compras_efectivo
    FROM public.purchase_orders po
    WHERE po.status = 'completed'
      AND COALESCE(po.paid_from_cash, FALSE) = TRUE
      AND (COALESCE(po.completed_at, po.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    -- Movimientos manuales de caja del día
    SELECT
        COALESCE(SUM(CASE WHEN m.tipo = 'ingreso' THEN m.monto ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN m.tipo IN ('retiro', 'gasto') THEN m.monto ELSE 0 END), 0),
        COALESCE(jsonb_agg(m ORDER BY m.created_at DESC), '[]'::jsonb)
    INTO v_ingresos_caja, v_egresos_caja, v_movimientos
    FROM public.movimientos_caja m
    WHERE m.fecha = v_fecha;

    IF v_cierre_abierto.id IS NOT NULL AND v_cierre_abierto.fecha_cierre = v_fecha THEN
        v_fondo_inicial := COALESCE(v_cierre_abierto.fondo_inicial, 0);
    ELSE
        SELECT COALESCE(c.fondo_inicial, 0)
        INTO v_fondo_inicial
        FROM public.cierres_caja c
        WHERE c.fecha_cierre = v_fecha
        ORDER BY c.created_at DESC
        LIMIT 1;
        v_fondo_inicial := COALESCE(v_fondo_inicial, 0);
    END IF;

    v_efectivo_esperado := ROUND(
        v_fondo_inicial + v_ventas_efectivo + v_ingresos_caja - v_egresos_caja - v_compras_efectivo,
        2
    );

    RETURN jsonb_build_object(
        'fecha', v_fecha::TEXT,
        'cierre_abierto', CASE WHEN v_cierre_abierto.id IS NOT NULL THEN to_jsonb(v_cierre_abierto) ELSE NULL END,
        'cierres_del_dia', v_cierres_dia,
        'resumen', jsonb_build_object(
            'ventas_efectivo', ROUND(v_ventas_efectivo, 2),
            'ventas_tarjeta', ROUND(v_ventas_tarjeta, 2),
            'ventas_transferencia', ROUND(v_ventas_transferencia, 2),
            'ventas_credito', ROUND(v_ventas_credito, 2),
            'ventas_otro', ROUND(v_ventas_otro, 2),
            'ventas_total', ROUND(v_ventas_total, 2),
            'cantidad_ventas', v_cantidad_ventas,
            'total_recibido_efectivo', ROUND(v_total_recibido_efectivo, 2),
            'total_vuelto', ROUND(v_total_vuelto, 2),
            'total_cancelado', ROUND(v_total_cancelado, 2),
            'cantidad_canceladas', v_cantidad_canceladas,
            'abonos_efectivo', 0,
            'abonos_otros', 0,
            'apartados_entregados_total', 0,
            'ingresos_caja', ROUND(v_ingresos_caja, 2),
            'egresos_caja', ROUND(v_egresos_caja, 2),
            'compras_efectivo', ROUND(v_compras_efectivo, 2),
            'fondo_inicial', ROUND(v_fondo_inicial, 2),
            'efectivo_esperado', v_efectivo_esperado
        ),
        'movimientos', v_movimientos,
        'historial_reciente', v_historial
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_cierre_diario_preview(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cierre_diario_preview(DATE) TO authenticated;

-- 5B. Abrir turno de caja (Carnicería)
CREATE OR REPLACE FUNCTION public.fn_abrir_caja(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_fondo_inicial NUMERIC DEFAULT 0,
    p_notas TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_fondo NUMERIC := ROUND(COALESCE(p_fondo_inicial, 0), 2);
    v_user_name TEXT;
    v_existing_id UUID;
    v_cierre public.cierres_caja;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_fondo < 0 THEN
        RAISE EXCEPTION 'INVALID_OPENING_FLOAT';
    END IF;

    SELECT id INTO v_existing_id
    FROM public.cierres_caja
    WHERE status = 'abierto'
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        RAISE EXCEPTION 'OPEN_SHIFT_EXISTS';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    INSERT INTO public.cierres_caja (
        fecha_cierre,
        opened_at,
        opened_by,
        opened_by_name,
        status,
        fondo_inicial,
        notas
    ) VALUES (
        v_fecha,
        NOW(),
        auth.uid(),
        v_user_name,
        'abierto',
        v_fondo,
        NULLIF(trim(COALESCE(p_notas, '')), '')
    )
    RETURNING * INTO v_cierre;

    RETURN jsonb_build_object('cierre', to_jsonb(v_cierre));
END;
$$;

REVOKE ALL ON FUNCTION public.fn_abrir_caja(DATE, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_abrir_caja(DATE, NUMERIC, TEXT) TO authenticated;

-- 5C. Registrar movimiento manual de caja (Carnicería)
CREATE OR REPLACE FUNCTION public.fn_registrar_movimiento_caja(
    p_cierre_id UUID DEFAULT NULL,
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_tipo TEXT DEFAULT 'gasto',
    p_monto NUMERIC DEFAULT 0,
    p_motivo TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_tipo TEXT := lower(trim(COALESCE(p_tipo, 'gasto')));
    v_monto NUMERIC := ROUND(COALESCE(p_monto, 0), 2);
    v_motivo TEXT := NULLIF(trim(COALESCE(p_motivo, '')), '');
    v_user_name TEXT;
    v_cierre public.cierres_caja;
    v_mov public.movimientos_caja;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_tipo NOT IN ('ingreso', 'retiro', 'gasto') THEN
        RAISE EXCEPTION 'INVALID_CASH_MOVEMENT_TYPE';
    END IF;

    IF v_monto <= 0 THEN
        RAISE EXCEPTION 'INVALID_CASH_MOVEMENT_AMOUNT';
    END IF;

    IF v_motivo IS NULL THEN
        RAISE EXCEPTION 'CASH_MOVEMENT_REASON_REQUIRED';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    IF p_cierre_id IS NOT NULL THEN
        SELECT * INTO v_cierre
        FROM public.cierres_caja
        WHERE id = p_cierre_id
        FOR UPDATE;

        IF NOT FOUND OR v_cierre.status <> 'abierto' THEN
            RAISE EXCEPTION 'SHIFT_NOT_OPEN';
        END IF;
    ELSE
        SELECT * INTO v_cierre
        FROM public.cierres_caja
        WHERE status = 'abierto'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE;

        IF NOT FOUND THEN
            INSERT INTO public.cierres_caja (
                fecha_cierre,
                opened_at,
                opened_by,
                opened_by_name,
                status,
                fondo_inicial
            ) VALUES (
                v_fecha,
                NOW(),
                auth.uid(),
                v_user_name,
                'abierto',
                0
            )
            RETURNING * INTO v_cierre;
        END IF;
    END IF;

    INSERT INTO public.movimientos_caja (
        cierre_id,
        fecha,
        tipo,
        monto,
        motivo,
        created_by,
        created_by_name
    ) VALUES (
        v_cierre.id,
        COALESCE(v_cierre.fecha_cierre, v_fecha),
        v_tipo,
        v_monto,
        v_motivo,
        auth.uid(),
        v_user_name
    )
    RETURNING * INTO v_mov;

    RETURN jsonb_build_object(
        'movimiento', to_jsonb(v_mov),
        'cierre_id', v_cierre.id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_registrar_movimiento_caja(UUID, DATE, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_registrar_movimiento_caja(UUID, DATE, TEXT, NUMERIC, TEXT) TO authenticated;

-- 5D. Cerrar turno / día de caja (Carnicería)
CREATE OR REPLACE FUNCTION public.fn_cerrar_caja(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_efectivo_contado NUMERIC DEFAULT 0,
    p_fondo_inicial NUMERIC DEFAULT 0,
    p_denominaciones JSONB DEFAULT '{}'::jsonb,
    p_notas TEXT DEFAULT NULL,
    p_cierre_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fecha DATE;
    v_cierre public.cierres_caja;
    v_user_name TEXT;
    v_fondo NUMERIC := 0;
    v_contado NUMERIC := ROUND(COALESCE(p_efectivo_contado, 0), 2);
    v_preview JSONB;
    v_res JSONB;
    v_esperado NUMERIC;
    v_diferencia NUMERIC;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('carniceria')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_contado < 0 THEN
        RAISE EXCEPTION 'INVALID_COUNTED_CASH';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    IF p_cierre_id IS NOT NULL THEN
        SELECT * INTO v_cierre
        FROM public.cierres_caja
        WHERE id = p_cierre_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'SHIFT_NOT_FOUND';
        END IF;
        IF v_cierre.status = 'cerrado' THEN
            RAISE EXCEPTION 'SHIFT_ALREADY_CLOSED';
        END IF;
    ELSE
        SELECT * INTO v_cierre
        FROM public.cierres_caja
        WHERE status = 'abierto'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE;
    END IF;

    v_fecha := COALESCE(p_fecha, v_cierre.fecha_cierre, (NOW() AT TIME ZONE 'America/Managua')::DATE);

    IF v_cierre.id IS NOT NULL THEN
        v_fondo := CASE
            WHEN p_fondo_inicial IS NOT NULL AND p_fondo_inicial > 0 THEN ROUND(p_fondo_inicial, 2)
            ELSE COALESCE(v_cierre.fondo_inicial, 0)
        END;
    ELSE
        v_fondo := ROUND(GREATEST(COALESCE(p_fondo_inicial, 0), 0), 2);
        INSERT INTO public.cierres_caja (
            fecha_cierre,
            opened_at,
            opened_by,
            opened_by_name,
            status,
            fondo_inicial
        ) VALUES (
            v_fecha,
            NOW(),
            auth.uid(),
            v_user_name,
            'abierto',
            v_fondo
        )
        RETURNING * INTO v_cierre;
    END IF;

    v_preview := public.get_cierre_diario_preview(v_fecha);
    v_res := v_preview->'resumen';

    v_esperado := ROUND(
        v_fondo
        + COALESCE((v_res->>'ventas_efectivo')::NUMERIC, 0)
        + COALESCE((v_res->>'ingresos_caja')::NUMERIC, 0)
        - COALESCE((v_res->>'egresos_caja')::NUMERIC, 0)
        - COALESCE((v_res->>'compras_efectivo')::NUMERIC, 0),
        2
    );
    v_diferencia := ROUND(v_contado - v_esperado, 2);

    UPDATE public.cierres_caja
    SET
        fecha_cierre = v_fecha,
        closed_at = NOW(),
        closed_by = auth.uid(),
        closed_by_name = v_user_name,
        status = 'cerrado',
        fondo_inicial = v_fondo,
        ventas_efectivo = COALESCE((v_res->>'ventas_efectivo')::NUMERIC, 0),
        ventas_tarjeta = COALESCE((v_res->>'ventas_tarjeta')::NUMERIC, 0),
        ventas_transferencia = COALESCE((v_res->>'ventas_transferencia')::NUMERIC, 0),
        ventas_credito = COALESCE((v_res->>'ventas_credito')::NUMERIC, 0),
        ventas_otro = COALESCE((v_res->>'ventas_otro')::NUMERIC, 0),
        total_recibido_efectivo = COALESCE((v_res->>'total_recibido_efectivo')::NUMERIC, 0),
        total_vuelto = COALESCE((v_res->>'total_vuelto')::NUMERIC, 0),
        total_cancelado = COALESCE((v_res->>'total_cancelado')::NUMERIC, 0),
        cantidad_ventas = COALESCE((v_res->>'cantidad_ventas')::INTEGER, 0),
        cantidad_canceladas = COALESCE((v_res->>'cantidad_canceladas')::INTEGER, 0),
        abonos_efectivo = 0,
        abonos_otros = 0,
        apartados_entregados_total = 0,
        ingresos_caja = COALESCE((v_res->>'ingresos_caja')::NUMERIC, 0),
        egresos_caja = COALESCE((v_res->>'egresos_caja')::NUMERIC, 0),
        compras_efectivo = COALESCE((v_res->>'compras_efectivo')::NUMERIC, 0),
        efectivo_esperado = v_esperado,
        efectivo_contado = v_contado,
        diferencia = v_diferencia,
        denominaciones = COALESCE(p_denominaciones, '{}'::jsonb),
        notas = COALESCE(NULLIF(trim(COALESCE(p_notas, '')), ''), notas)
    WHERE id = v_cierre.id
    RETURNING * INTO v_cierre;

    RETURN jsonb_build_object('cierre', to_jsonb(v_cierre));
END;
$$;

REVOKE ALL ON FUNCTION public.fn_cerrar_caja(DATE, NUMERIC, NUMERIC, JSONB, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_cerrar_caja(DATE, NUMERIC, NUMERIC, JSONB, TEXT, UUID) TO authenticated;

-- ==============================================================================
-- 6. RPCs EN mototech (JyG MotoTech)
-- ==============================================================================

-- 6A. Preview / resumen diario de caja (MotoTech)
--     Excluye ventas de entrega de apartados de ventas_* y suma abonos reales
--     de mototech.apartados_abonos (apartados no cancelados).
CREATE OR REPLACE FUNCTION mototech.get_cierre_diario_preview(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE)
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_cierre_abierto mototech.cierres_caja;
    v_cierres_dia JSONB;
    v_historial JSONB;
    v_movimientos JSONB;
    v_ventas_efectivo NUMERIC := 0;
    v_ventas_tarjeta NUMERIC := 0;
    v_ventas_transferencia NUMERIC := 0;
    v_ventas_credito NUMERIC := 0;
    v_ventas_otro NUMERIC := 0;
    v_ventas_total NUMERIC := 0;
    v_cantidad_ventas INTEGER := 0;
    v_total_recibido_efectivo NUMERIC := 0;
    v_total_vuelto NUMERIC := 0;
    v_total_cancelado NUMERIC := 0;
    v_cantidad_canceladas INTEGER := 0;
    v_abonos_efectivo NUMERIC := 0;
    v_abonos_otros NUMERIC := 0;
    v_abonos_recibido_efectivo NUMERIC := 0;
    v_abonos_vuelto NUMERIC := 0;
    v_apartados_entregados_total NUMERIC := 0;
    v_ingresos_caja NUMERIC := 0;
    v_egresos_caja NUMERIC := 0;
    v_compras_efectivo NUMERIC := 0;
    v_fondo_inicial NUMERIC := 0;
    v_efectivo_esperado NUMERIC := 0;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    SELECT * INTO v_cierre_abierto
    FROM mototech.cierres_caja
    WHERE status = 'abierto'
    ORDER BY opened_at DESC
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(c ORDER BY c.created_at DESC), '[]'::jsonb)
    INTO v_cierres_dia
    FROM mototech.cierres_caja c
    WHERE c.fecha_cierre = v_fecha;

    SELECT COALESCE(jsonb_agg(h ORDER BY h.fecha_cierre DESC, h.created_at DESC), '[]'::jsonb)
    INTO v_historial
    FROM (
        SELECT *
        FROM mototech.cierres_caja
        ORDER BY fecha_cierre DESC, created_at DESC
        LIMIT 15
    ) h;

    -- Ventas pagadas directas (excluyendo entregas de apartado para evitar doble conteo con apartados_abonos)
    SELECT
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'tarjeta' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'transferencia' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'credito' THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) NOT IN ('efectivo', 'tarjeta', 'transferencia', 'credito') THEN COALESCE(o.total, 0) ELSE 0 END), 0),
        COALESCE(COUNT(o.id) FILTER (WHERE NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        )), 0)::INTEGER,
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.amount_received, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN NOT (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) AND lower(trim(COALESCE(o.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(o.change_given, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN (
            o.apartado_id IS NOT NULL
            OR COALESCE(o.notes, '') LIKE 'Venta generada por entrega de apartado %'
            OR COALESCE(o.customer_name, '') ~ '\(Apartado [^)]+\)$'
        ) THEN COALESCE(o.total, 0) ELSE 0 END), 0)
    INTO
        v_ventas_efectivo,
        v_ventas_tarjeta,
        v_ventas_transferencia,
        v_ventas_credito,
        v_ventas_otro,
        v_cantidad_ventas,
        v_total_recibido_efectivo,
        v_total_vuelto,
        v_apartados_entregados_total
    FROM mototech.sales_orders o
    WHERE o.status = 'paid'
      AND (COALESCE(o.paid_at, o.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    -- Abonos y primas reales de apartados no cancelados
    SELECT
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(ab.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(ab.monto, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(ab.payment_method, 'efectivo'))) <> 'efectivo' THEN COALESCE(ab.monto, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(ab.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(ab.amount_received, 0) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN lower(trim(COALESCE(ab.payment_method, 'efectivo'))) = 'efectivo' THEN COALESCE(ab.change_given, 0) ELSE 0 END), 0)
    INTO
        v_abonos_efectivo,
        v_abonos_otros,
        v_abonos_recibido_efectivo,
        v_abonos_vuelto
    FROM mototech.apartados_abonos ab
    JOIN mototech.apartados a ON a.id = ab.apartado_id
    WHERE a.status <> 'cancelado'
      AND (ab.created_at AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    v_total_recibido_efectivo := v_total_recibido_efectivo + v_abonos_recibido_efectivo;
    v_total_vuelto := v_total_vuelto + v_abonos_vuelto;
    v_ventas_total := v_ventas_efectivo + v_ventas_tarjeta + v_ventas_transferencia + v_ventas_credito + v_ventas_otro;

    -- Ventas anuladas del día
    SELECT
        COALESCE(SUM(COALESCE(o.total, 0)), 0),
        COUNT(o.id)::INTEGER
    INTO v_total_cancelado, v_cantidad_canceladas
    FROM mototech.sales_orders o
    WHERE o.status = 'cancelled'
      AND (COALESCE(o.cancelled_at, o.updated_at, o.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    -- Compras pagadas con efectivo de caja
    SELECT COALESCE(SUM(COALESCE(po.total, 0)), 0)
    INTO v_compras_efectivo
    FROM mototech.purchase_orders po
    WHERE po.status = 'completed'
      AND COALESCE(po.paid_from_cash, FALSE) = TRUE
      AND (COALESCE(po.completed_at, po.created_at) AT TIME ZONE 'America/Managua')::DATE = v_fecha;

    -- Movimientos manuales de caja del día
    SELECT
        COALESCE(SUM(CASE WHEN m.tipo = 'ingreso' THEN m.monto ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN m.tipo IN ('retiro', 'gasto') THEN m.monto ELSE 0 END), 0),
        COALESCE(jsonb_agg(m ORDER BY m.created_at DESC), '[]'::jsonb)
    INTO v_ingresos_caja, v_egresos_caja, v_movimientos
    FROM mototech.movimientos_caja m
    WHERE m.fecha = v_fecha;

    IF v_cierre_abierto.id IS NOT NULL AND v_cierre_abierto.fecha_cierre = v_fecha THEN
        v_fondo_inicial := COALESCE(v_cierre_abierto.fondo_inicial, 0);
    ELSE
        SELECT COALESCE(c.fondo_inicial, 0)
        INTO v_fondo_inicial
        FROM mototech.cierres_caja c
        WHERE c.fecha_cierre = v_fecha
        ORDER BY c.created_at DESC
        LIMIT 1;
        v_fondo_inicial := COALESCE(v_fondo_inicial, 0);
    END IF;

    v_efectivo_esperado := ROUND(
        v_fondo_inicial + v_ventas_efectivo + v_abonos_efectivo + v_ingresos_caja - v_egresos_caja - v_compras_efectivo,
        2
    );

    RETURN jsonb_build_object(
        'fecha', v_fecha::TEXT,
        'cierre_abierto', CASE WHEN v_cierre_abierto.id IS NOT NULL THEN to_jsonb(v_cierre_abierto) ELSE NULL END,
        'cierres_del_dia', v_cierres_dia,
        'resumen', jsonb_build_object(
            'ventas_efectivo', ROUND(v_ventas_efectivo, 2),
            'ventas_tarjeta', ROUND(v_ventas_tarjeta, 2),
            'ventas_transferencia', ROUND(v_ventas_transferencia, 2),
            'ventas_credito', ROUND(v_ventas_credito, 2),
            'ventas_otro', ROUND(v_ventas_otro, 2),
            'ventas_total', ROUND(v_ventas_total, 2),
            'cantidad_ventas', v_cantidad_ventas,
            'total_recibido_efectivo', ROUND(v_total_recibido_efectivo, 2),
            'total_vuelto', ROUND(v_total_vuelto, 2),
            'total_cancelado', ROUND(v_total_cancelado, 2),
            'cantidad_canceladas', v_cantidad_canceladas,
            'abonos_efectivo', ROUND(v_abonos_efectivo, 2),
            'abonos_otros', ROUND(v_abonos_otros, 2),
            'apartados_entregados_total', ROUND(v_apartados_entregados_total, 2),
            'ingresos_caja', ROUND(v_ingresos_caja, 2),
            'egresos_caja', ROUND(v_egresos_caja, 2),
            'compras_efectivo', ROUND(v_compras_efectivo, 2),
            'fondo_inicial', ROUND(v_fondo_inicial, 2),
            'efectivo_esperado', v_efectivo_esperado
        ),
        'movimientos', v_movimientos,
        'historial_reciente', v_historial
    );
END;
$$;

REVOKE ALL ON FUNCTION mototech.get_cierre_diario_preview(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.get_cierre_diario_preview(DATE) TO authenticated;

-- 6B. Abrir turno de caja (MotoTech)
CREATE OR REPLACE FUNCTION mototech.fn_abrir_caja(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_fondo_inicial NUMERIC DEFAULT 0,
    p_notas TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_fondo NUMERIC := ROUND(COALESCE(p_fondo_inicial, 0), 2);
    v_user_name TEXT;
    v_existing_id UUID;
    v_cierre mototech.cierres_caja;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_fondo < 0 THEN
        RAISE EXCEPTION 'INVALID_OPENING_FLOAT';
    END IF;

    SELECT id INTO v_existing_id
    FROM mototech.cierres_caja
    WHERE status = 'abierto'
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
        RAISE EXCEPTION 'OPEN_SHIFT_EXISTS';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    INSERT INTO mototech.cierres_caja (
        fecha_cierre,
        opened_at,
        opened_by,
        opened_by_name,
        status,
        fondo_inicial,
        notas
    ) VALUES (
        v_fecha,
        NOW(),
        auth.uid(),
        v_user_name,
        'abierto',
        v_fondo,
        NULLIF(trim(COALESCE(p_notas, '')), '')
    )
    RETURNING * INTO v_cierre;

    RETURN jsonb_build_object('cierre', to_jsonb(v_cierre));
END;
$$;

REVOKE ALL ON FUNCTION mototech.fn_abrir_caja(DATE, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.fn_abrir_caja(DATE, NUMERIC, TEXT) TO authenticated;

-- 6C. Registrar movimiento manual de caja (MotoTech)
CREATE OR REPLACE FUNCTION mototech.fn_registrar_movimiento_caja(
    p_cierre_id UUID DEFAULT NULL,
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_tipo TEXT DEFAULT 'gasto',
    p_monto NUMERIC DEFAULT 0,
    p_motivo TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_fecha DATE := COALESCE(p_fecha, (NOW() AT TIME ZONE 'America/Managua')::DATE);
    v_tipo TEXT := lower(trim(COALESCE(p_tipo, 'gasto')));
    v_monto NUMERIC := ROUND(COALESCE(p_monto, 0), 2);
    v_motivo TEXT := NULLIF(trim(COALESCE(p_motivo, '')), '');
    v_user_name TEXT;
    v_cierre mototech.cierres_caja;
    v_mov mototech.movimientos_caja;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_tipo NOT IN ('ingreso', 'retiro', 'gasto') THEN
        RAISE EXCEPTION 'INVALID_CASH_MOVEMENT_TYPE';
    END IF;

    IF v_monto <= 0 THEN
        RAISE EXCEPTION 'INVALID_CASH_MOVEMENT_AMOUNT';
    END IF;

    IF v_motivo IS NULL THEN
        RAISE EXCEPTION 'CASH_MOVEMENT_REASON_REQUIRED';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    IF p_cierre_id IS NOT NULL THEN
        SELECT * INTO v_cierre
        FROM mototech.cierres_caja
        WHERE id = p_cierre_id
        FOR UPDATE;

        IF NOT FOUND OR v_cierre.status <> 'abierto' THEN
            RAISE EXCEPTION 'SHIFT_NOT_OPEN';
        END IF;
    ELSE
        SELECT * INTO v_cierre
        FROM mototech.cierres_caja
        WHERE status = 'abierto'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE;

        IF NOT FOUND THEN
            INSERT INTO mototech.cierres_caja (
                fecha_cierre,
                opened_at,
                opened_by,
                opened_by_name,
                status,
                fondo_inicial
            ) VALUES (
                v_fecha,
                NOW(),
                auth.uid(),
                v_user_name,
                'abierto',
                0
            )
            RETURNING * INTO v_cierre;
        END IF;
    END IF;

    INSERT INTO mototech.movimientos_caja (
        cierre_id,
        fecha,
        tipo,
        monto,
        motivo,
        created_by,
        created_by_name
    ) VALUES (
        v_cierre.id,
        COALESCE(v_cierre.fecha_cierre, v_fecha),
        v_tipo,
        v_monto,
        v_motivo,
        auth.uid(),
        v_user_name
    )
    RETURNING * INTO v_mov;

    RETURN jsonb_build_object(
        'movimiento', to_jsonb(v_mov),
        'cierre_id', v_cierre.id
    );
END;
$$;

REVOKE ALL ON FUNCTION mototech.fn_registrar_movimiento_caja(UUID, DATE, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.fn_registrar_movimiento_caja(UUID, DATE, TEXT, NUMERIC, TEXT) TO authenticated;

-- 6D. Cerrar turno / día de caja (MotoTech)
CREATE OR REPLACE FUNCTION mototech.fn_cerrar_caja(
    p_fecha DATE DEFAULT ((NOW() AT TIME ZONE 'America/Managua')::DATE),
    p_efectivo_contado NUMERIC DEFAULT 0,
    p_fondo_inicial NUMERIC DEFAULT 0,
    p_denominaciones JSONB DEFAULT '{}'::jsonb,
    p_notas TEXT DEFAULT NULL,
    p_cierre_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = mototech, public
AS $$
DECLARE
    v_fecha DATE;
    v_cierre mototech.cierres_caja;
    v_user_name TEXT;
    v_fondo NUMERIC := 0;
    v_contado NUMERIC := ROUND(COALESCE(p_efectivo_contado, 0), 2);
    v_preview JSONB;
    v_res JSONB;
    v_esperado NUMERIC;
    v_diferencia NUMERIC;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT (
        public.is_staff() AND public.is_user_authorized_for_company('mototech')
    ) THEN
        RAISE EXCEPTION 'PERMISSION_DENIED: usuario no autorizado';
    END IF;

    IF v_contado < 0 THEN
        RAISE EXCEPTION 'INVALID_COUNTED_CASH';
    END IF;

    SELECT COALESCE(NULLIF(trim(u.nombre), ''), u.email)
    INTO v_user_name
    FROM public.usuarios u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;

    IF p_cierre_id IS NOT NULL THEN
        SELECT * INTO v_cierre
        FROM mototech.cierres_caja
        WHERE id = p_cierre_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'SHIFT_NOT_FOUND';
        END IF;
        IF v_cierre.status = 'cerrado' THEN
            RAISE EXCEPTION 'SHIFT_ALREADY_CLOSED';
        END IF;
    ELSE
        SELECT * INTO v_cierre
        FROM mototech.cierres_caja
        WHERE status = 'abierto'
        ORDER BY opened_at DESC
        LIMIT 1
        FOR UPDATE;
    END IF;

    v_fecha := COALESCE(p_fecha, v_cierre.fecha_cierre, (NOW() AT TIME ZONE 'America/Managua')::DATE);

    IF v_cierre.id IS NOT NULL THEN
        v_fondo := CASE
            WHEN p_fondo_inicial IS NOT NULL AND p_fondo_inicial > 0 THEN ROUND(p_fondo_inicial, 2)
            ELSE COALESCE(v_cierre.fondo_inicial, 0)
        END;
    ELSE
        v_fondo := ROUND(GREATEST(COALESCE(p_fondo_inicial, 0), 0), 2);
        INSERT INTO mototech.cierres_caja (
            fecha_cierre,
            opened_at,
            opened_by,
            opened_by_name,
            status,
            fondo_inicial
        ) VALUES (
            v_fecha,
            NOW(),
            auth.uid(),
            v_user_name,
            'abierto',
            v_fondo
        )
        RETURNING * INTO v_cierre;
    END IF;

    v_preview := mototech.get_cierre_diario_preview(v_fecha);
    v_res := v_preview->'resumen';

    v_esperado := ROUND(
        v_fondo
        + COALESCE((v_res->>'ventas_efectivo')::NUMERIC, 0)
        + COALESCE((v_res->>'abonos_efectivo')::NUMERIC, 0)
        + COALESCE((v_res->>'ingresos_caja')::NUMERIC, 0)
        - COALESCE((v_res->>'egresos_caja')::NUMERIC, 0)
        - COALESCE((v_res->>'compras_efectivo')::NUMERIC, 0),
        2
    );
    v_diferencia := ROUND(v_contado - v_esperado, 2);

    UPDATE mototech.cierres_caja
    SET
        fecha_cierre = v_fecha,
        closed_at = NOW(),
        closed_by = auth.uid(),
        closed_by_name = v_user_name,
        status = 'cerrado',
        fondo_inicial = v_fondo,
        ventas_efectivo = COALESCE((v_res->>'ventas_efectivo')::NUMERIC, 0),
        ventas_tarjeta = COALESCE((v_res->>'ventas_tarjeta')::NUMERIC, 0),
        ventas_transferencia = COALESCE((v_res->>'ventas_transferencia')::NUMERIC, 0),
        ventas_credito = COALESCE((v_res->>'ventas_credito')::NUMERIC, 0),
        ventas_otro = COALESCE((v_res->>'ventas_otro')::NUMERIC, 0),
        total_recibido_efectivo = COALESCE((v_res->>'total_recibido_efectivo')::NUMERIC, 0),
        total_vuelto = COALESCE((v_res->>'total_vuelto')::NUMERIC, 0),
        total_cancelado = COALESCE((v_res->>'total_cancelado')::NUMERIC, 0),
        cantidad_ventas = COALESCE((v_res->>'cantidad_ventas')::INTEGER, 0),
        cantidad_canceladas = COALESCE((v_res->>'cantidad_canceladas')::INTEGER, 0),
        abonos_efectivo = COALESCE((v_res->>'abonos_efectivo')::NUMERIC, 0),
        abonos_otros = COALESCE((v_res->>'abonos_otros')::NUMERIC, 0),
        apartados_entregados_total = COALESCE((v_res->>'apartados_entregados_total')::NUMERIC, 0),
        ingresos_caja = COALESCE((v_res->>'ingresos_caja')::NUMERIC, 0),
        egresos_caja = COALESCE((v_res->>'egresos_caja')::NUMERIC, 0),
        compras_efectivo = COALESCE((v_res->>'compras_efectivo')::NUMERIC, 0),
        efectivo_esperado = v_esperado,
        efectivo_contado = v_contado,
        diferencia = v_diferencia,
        denominaciones = COALESCE(p_denominaciones, '{}'::jsonb),
        notas = COALESCE(NULLIF(trim(COALESCE(p_notas, '')), ''), notas)
    WHERE id = v_cierre.id
    RETURNING * INTO v_cierre;

    RETURN jsonb_build_object('cierre', to_jsonb(v_cierre));
END;
$$;

REVOKE ALL ON FUNCTION mototech.fn_cerrar_caja(DATE, NUMERIC, NUMERIC, JSONB, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mototech.fn_cerrar_caja(DATE, NUMERIC, NUMERIC, JSONB, TEXT, UUID) TO authenticated;

-- ==============================================================================
-- 7. ACTUALIZAR fn_cancel_order PARA REGISTRAR cancelled_at Y cancelled_by
--    Preserva la guarda IF v_order.status = 'paid' THEN y el manejo de paquetes.
-- ==============================================================================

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
        cancelled_at = COALESCE(cancelled_at, NOW()),
        cancelled_by = COALESCE(cancelled_by, auth.uid()),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;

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
    SET status = 'cancelled',
        cancelled_at = COALESCE(cancelled_at, NOW()),
        cancelled_by = COALESCE(cancelled_by, auth.uid()),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN to_jsonb(v_order);
END;
$$;
