-- ==============================================================================
-- FASE 1 (1/3) · AUDITORÍA READ-ONLY DE PRODUCTOS DUPLICADOS Y STOCK ANÓMALO
-- Esquemas cubiertos: public (Carnicería) y mototech (JyG MotoTech)
-- IMPORTANTE: Este script es ESTRICTAMENTE DE SOLO LECTURA (solo SELECT).
--             Ejecutar en Supabase SQL Editor para diagnosticar antes de limpiar.
-- ==============================================================================

-- ==============================================================================
-- SECCIÓN A: DETECCIÓN DE PRODUCTOS DUPLICADOS EN public (Carnicería)
-- ==============================================================================

-- A1. Duplicados por nombre normalizado (mayúsculas, espacios y acentos españoles)
WITH norm_public AS (
    SELECT
        p.id,
        p.nombre,
        p.codigo,
        p.categoria,
        p.unidad_medida,
        p.tipo_venta,
        COALESCE(p.stock, 0) AS stock,
        COALESCE(p.stock_granel, 0) AS stock_granel,
        COALESCE(p.stock_empacado, 0) AS stock_empacado,
        p.created_at,
        lower(trim(regexp_replace(
            translate(
                COALESCE(p.nombre, ''),
                'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ',
                'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'
            ),
            '\s+', ' ', 'g'
        ))) AS nombre_norm,
        (SELECT COUNT(*) FROM public.sales_order_items soi WHERE soi.product_id = p.id) AS cnt_sales_items,
        (SELECT COUNT(*) FROM public.purchase_order_items poi WHERE poi.product_id = p.id) AS cnt_purchase_items,
        (SELECT COUNT(*) FROM public.inventario_movimientos im WHERE im.producto_id = p.id) AS cnt_movimientos,
        (SELECT COUNT(*) FROM public.lotes l WHERE l.producto_id = p.id) AS cnt_lotes,
        (SELECT COUNT(*) FROM public.paquetes pq WHERE pq.producto_id = p.id) AS cnt_paquetes
    FROM public.productos p
),
ranked_public AS (
    SELECT
        *,
        (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_lotes + cnt_paquetes) AS total_refs,
        ROW_NUMBER() OVER (
            PARTITION BY nombre_norm
            ORDER BY
                (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_lotes + cnt_paquetes) DESC,
                (NULLIF(trim(codigo), '') IS NOT NULL) DESC,
                stock DESC,
                created_at ASC,
                id ASC
        ) AS rn
    FROM norm_public
    WHERE nombre_norm <> ''
)
SELECT
    'public.productos (nombre normalizado)' AS origen,
    nombre_norm,
    COUNT(*) AS cantidad_duplicados,
    (ARRAY_AGG(id ORDER BY rn))[1] AS keep_id,
    (ARRAY_AGG(nombre ORDER BY rn))[1] AS keep_nombre,
    (ARRAY_AGG(codigo ORDER BY rn))[1] AS keep_codigo,
    ARRAY_AGG(id ORDER BY rn) FILTER (WHERE rn > 1) AS dup_ids,
    ARRAY_AGG(nombre ORDER BY rn) FILTER (WHERE rn > 1) AS dup_nombres,
    SUM(stock) AS stock_total_grupo,
    SUM(stock_granel) AS stock_granel_grupo,
    SUM(stock_empacado) AS stock_empacado_grupo,
    SUM(cnt_sales_items) AS ref_sales_items,
    SUM(cnt_purchase_items) AS ref_purchase_items,
    SUM(cnt_movimientos) AS ref_movimientos,
    SUM(cnt_lotes) AS ref_lotes,
    SUM(cnt_paquetes) AS ref_paquetes
FROM ranked_public
GROUP BY nombre_norm
HAVING COUNT(*) > 1
ORDER BY cantidad_duplicados DESC, nombre_norm;

-- A2. Duplicados por codigo en public.productos (case-insensitive y trimmed)
WITH code_public AS (
    SELECT
        p.id,
        p.nombre,
        p.codigo,
        lower(trim(p.codigo)) AS codigo_norm,
        COALESCE(p.stock, 0) AS stock,
        p.created_at,
        (SELECT COUNT(*) FROM public.sales_order_items soi WHERE soi.product_id = p.id) AS cnt_sales_items,
        (SELECT COUNT(*) FROM public.purchase_order_items poi WHERE poi.product_id = p.id) AS cnt_purchase_items,
        (SELECT COUNT(*) FROM public.inventario_movimientos im WHERE im.producto_id = p.id) AS cnt_movimientos,
        (SELECT COUNT(*) FROM public.lotes l WHERE l.producto_id = p.id) AS cnt_lotes,
        (SELECT COUNT(*) FROM public.paquetes pq WHERE pq.producto_id = p.id) AS cnt_paquetes
    FROM public.productos p
    WHERE NULLIF(trim(p.codigo), '') IS NOT NULL
),
ranked_code_public AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY codigo_norm
            ORDER BY
                (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_lotes + cnt_paquetes) DESC,
                stock DESC,
                created_at ASC,
                id ASC
        ) AS rn
    FROM code_public
)
SELECT
    'public.productos (codigo)' AS origen,
    codigo_norm,
    COUNT(*) AS cantidad_duplicados,
    (ARRAY_AGG(id ORDER BY rn))[1] AS keep_id,
    (ARRAY_AGG(nombre ORDER BY rn))[1] AS keep_nombre,
    ARRAY_AGG(id ORDER BY rn) FILTER (WHERE rn > 1) AS dup_ids,
    ARRAY_AGG(codigo ORDER BY rn) AS codigos_encontrados,
    SUM(stock) AS stock_total_grupo,
    SUM(cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_lotes + cnt_paquetes) AS total_refs
FROM ranked_code_public
GROUP BY codigo_norm
HAVING COUNT(*) > 1
ORDER BY cantidad_duplicados DESC, codigo_norm;

-- ==============================================================================
-- SECCIÓN B: DETECCIÓN DE PRODUCTOS DUPLICADOS EN mototech (JyG MotoTech)
-- ==============================================================================

-- B1. Duplicados por (nombre, marca, modelo, talla, color) normalizados
WITH norm_mototech AS (
    SELECT
        p.id,
        p.nombre,
        p.codigo,
        p.codigo_barra,
        p.marca,
        p.modelo,
        p.talla,
        p.color,
        p.activo,
        COALESCE(p.stock, 0) AS stock,
        p.created_at,
        lower(trim(regexp_replace(translate(COALESCE(p.nombre, ''), 'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ', 'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'), '\s+', ' ', 'g'))) AS nombre_norm,
        lower(trim(regexp_replace(translate(COALESCE(p.marca, ''),  'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ', 'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'), '\s+', ' ', 'g'))) AS marca_norm,
        lower(trim(regexp_replace(translate(COALESCE(p.modelo, ''), 'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ', 'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'), '\s+', ' ', 'g'))) AS modelo_norm,
        lower(trim(regexp_replace(translate(COALESCE(p.talla, ''),  'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ', 'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'), '\s+', ' ', 'g'))) AS talla_norm,
        lower(trim(regexp_replace(translate(COALESCE(p.color, ''),  'áàäâãÁÀÄÂÃéèëêÉÈËÊíìïîÍÌÏÎóòöôõÓÒÖÔÕúùüûÚÙÜÛñÑçÇ', 'aaaaaAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUnNcC'), '\s+', ' ', 'g'))) AS color_norm,
        (SELECT COUNT(*) FROM mototech.sales_order_items soi WHERE soi.product_id = p.id) AS cnt_sales_items,
        (SELECT COUNT(*) FROM mototech.purchase_order_items poi WHERE poi.product_id = p.id) AS cnt_purchase_items,
        (SELECT COUNT(*) FROM mototech.inventario_movimientos im WHERE im.producto_id = p.id) AS cnt_movimientos,
        (SELECT COUNT(*) FROM mototech.apartados_items ai WHERE ai.product_id = p.id) AS cnt_apartados_items
    FROM mototech.productos p
),
ranked_mototech AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY nombre_norm, marca_norm, modelo_norm, talla_norm, color_norm
            ORDER BY
                COALESCE(activo, true) DESC,
                (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_apartados_items) DESC,
                (NULLIF(trim(codigo), '') IS NOT NULL) DESC,
                (NULLIF(trim(codigo_barra), '') IS NOT NULL) DESC,
                stock DESC,
                created_at ASC,
                id ASC
        ) AS rn
    FROM norm_mototech
    WHERE nombre_norm <> ''
)
SELECT
    'mototech.productos (nombre + variante)' AS origen,
    nombre_norm,
    marca_norm,
    modelo_norm,
    talla_norm,
    color_norm,
    COUNT(*) AS cantidad_duplicados,
    (ARRAY_AGG(id ORDER BY rn))[1] AS keep_id,
    (ARRAY_AGG(nombre ORDER BY rn))[1] AS keep_nombre,
    (ARRAY_AGG(codigo ORDER BY rn))[1] AS keep_codigo,
    ARRAY_AGG(id ORDER BY rn) FILTER (WHERE rn > 1) AS dup_ids,
    ARRAY_AGG(nombre ORDER BY rn) FILTER (WHERE rn > 1) AS dup_nombres,
    SUM(stock) AS stock_total_grupo,
    SUM(cnt_sales_items) AS ref_sales_items,
    SUM(cnt_purchase_items) AS ref_purchase_items,
    SUM(cnt_movimientos) AS ref_movimientos,
    SUM(cnt_apartados_items) AS ref_apartados_items
FROM ranked_mototech
GROUP BY nombre_norm, marca_norm, modelo_norm, talla_norm, color_norm
HAVING COUNT(*) > 1
ORDER BY cantidad_duplicados DESC, nombre_norm;

-- B2. Duplicados por codigo en mototech.productos (case-insensitive y trimmed)
WITH code_moto AS (
    SELECT
        p.id,
        p.nombre,
        p.codigo,
        lower(trim(p.codigo)) AS codigo_norm,
        COALESCE(p.stock, 0) AS stock,
        p.created_at,
        (SELECT COUNT(*) FROM mototech.sales_order_items soi WHERE soi.product_id = p.id) AS cnt_sales_items,
        (SELECT COUNT(*) FROM mototech.purchase_order_items poi WHERE poi.product_id = p.id) AS cnt_purchase_items,
        (SELECT COUNT(*) FROM mototech.inventario_movimientos im WHERE im.producto_id = p.id) AS cnt_movimientos,
        (SELECT COUNT(*) FROM mototech.apartados_items ai WHERE ai.product_id = p.id) AS cnt_apartados_items
    FROM mototech.productos p
    WHERE NULLIF(trim(p.codigo), '') IS NOT NULL
),
ranked_code_moto AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY codigo_norm
            ORDER BY
                (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_apartados_items) DESC,
                stock DESC,
                created_at ASC,
                id ASC
        ) AS rn
    FROM code_moto
)
SELECT
    'mototech.productos (codigo)' AS origen,
    codigo_norm,
    COUNT(*) AS cantidad_duplicados,
    (ARRAY_AGG(id ORDER BY rn))[1] AS keep_id,
    (ARRAY_AGG(nombre ORDER BY rn))[1] AS keep_nombre,
    ARRAY_AGG(id ORDER BY rn) FILTER (WHERE rn > 1) AS dup_ids,
    ARRAY_AGG(codigo ORDER BY rn) AS codigos_encontrados,
    SUM(stock) AS stock_total_grupo,
    SUM(cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_apartados_items) AS total_refs
FROM ranked_code_moto
GROUP BY codigo_norm
HAVING COUNT(*) > 1
ORDER BY cantidad_duplicados DESC, codigo_norm;

-- B3. Duplicados por codigo_barra en mototech.productos (case-insensitive y trimmed)
WITH barcode_moto AS (
    SELECT
        p.id,
        p.nombre,
        p.codigo,
        p.codigo_barra,
        lower(trim(p.codigo_barra)) AS codigo_barra_norm,
        COALESCE(p.stock, 0) AS stock,
        p.created_at,
        (SELECT COUNT(*) FROM mototech.sales_order_items soi WHERE soi.product_id = p.id) AS cnt_sales_items,
        (SELECT COUNT(*) FROM mototech.purchase_order_items poi WHERE poi.product_id = p.id) AS cnt_purchase_items,
        (SELECT COUNT(*) FROM mototech.inventario_movimientos im WHERE im.producto_id = p.id) AS cnt_movimientos,
        (SELECT COUNT(*) FROM mototech.apartados_items ai WHERE ai.product_id = p.id) AS cnt_apartados_items
    FROM mototech.productos p
    WHERE NULLIF(trim(p.codigo_barra), '') IS NOT NULL
),
ranked_barcode_moto AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY codigo_barra_norm
            ORDER BY
                (cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_apartados_items) DESC,
                stock DESC,
                created_at ASC,
                id ASC
        ) AS rn
    FROM barcode_moto
)
SELECT
    'mototech.productos (codigo_barra)' AS origen,
    codigo_barra_norm,
    COUNT(*) AS cantidad_duplicados,
    (ARRAY_AGG(id ORDER BY rn))[1] AS keep_id,
    (ARRAY_AGG(nombre ORDER BY rn))[1] AS keep_nombre,
    ARRAY_AGG(id ORDER BY rn) FILTER (WHERE rn > 1) AS dup_ids,
    ARRAY_AGG(codigo_barra ORDER BY rn) AS codigos_barra_encontrados,
    SUM(stock) AS stock_total_grupo,
    SUM(cnt_sales_items + cnt_purchase_items + cnt_movimientos + cnt_apartados_items) AS total_refs
FROM ranked_barcode_moto
GROUP BY codigo_barra_norm
HAVING COUNT(*) > 1
ORDER BY cantidad_duplicados DESC, codigo_barra_norm;

-- ==============================================================================
-- SECCIÓN C: AUDITORÍA DE STOCK ANÓMALO EN public (Carnicería)
-- ==============================================================================

-- C1. Stock negativo, residual fraccional (< 1 o decimal en productos UNIDAD) y desfase granel+empacado
SELECT
    p.id,
    p.codigo,
    p.nombre,
    p.tipo_venta,
    p.unidad_medida,
    p.stock,
    p.stock_granel,
    p.stock_empacado,
    (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0)) AS suma_granel_empacado,
    (COALESCE(p.stock, 0) - (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0))) AS desfase_total,
    ARRAY_REMOVE(ARRAY[
        CASE WHEN COALESCE(p.stock, 0) < 0 THEN 'stock_negativo' END,
        CASE WHEN COALESCE(p.stock_granel, 0) < 0 THEN 'stock_granel_negativo' END,
        CASE WHEN COALESCE(p.stock_empacado, 0) < 0 THEN 'stock_empacado_negativo' END,
        CASE WHEN ABS(COALESCE(p.stock, 0)) > 0 AND ABS(COALESCE(p.stock, 0)) < 1 THEN 'stock_residual_menor_1' END,
        CASE WHEN ABS(COALESCE(p.stock_granel, 0)) > 0 AND ABS(COALESCE(p.stock_granel, 0)) < 1 THEN 'stock_granel_residual_menor_1' END,
        CASE
            WHEN upper(COALESCE(p.tipo_venta, '')) = 'UNIDAD'
             AND lower(COALESCE(p.unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete')
             AND (COALESCE(p.stock, 0) <> trunc(COALESCE(p.stock, 0)) OR COALESCE(p.stock_granel, 0) <> trunc(COALESCE(p.stock_granel, 0)))
            THEN 'decimal_en_producto_unidad'
        END,
        CASE WHEN COALESCE(p.stock, 0) <> (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0)) THEN 'desfase_stock_vs_suma' END
    ], NULL) AS anomalias
FROM public.productos p
WHERE COALESCE(p.stock, 0) < 0
   OR COALESCE(p.stock_granel, 0) < 0
   OR COALESCE(p.stock_empacado, 0) < 0
   OR (ABS(COALESCE(p.stock, 0)) > 0 AND ABS(COALESCE(p.stock, 0)) < 1)
   OR (ABS(COALESCE(p.stock_granel, 0)) > 0 AND ABS(COALESCE(p.stock_granel, 0)) < 1)
   OR (
       upper(COALESCE(p.tipo_venta, '')) = 'UNIDAD'
       AND lower(COALESCE(p.unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete')
       AND (COALESCE(p.stock, 0) <> trunc(COALESCE(p.stock, 0)) OR COALESCE(p.stock_granel, 0) <> trunc(COALESCE(p.stock_granel, 0)))
   )
   OR COALESCE(p.stock, 0) <> (COALESCE(p.stock_granel, 0) + COALESCE(p.stock_empacado, 0))
ORDER BY p.nombre;

-- C2. Desfase entre public.productos.stock_empacado y SUM(paquetes.peso) DISPONIBLE
WITH paq_disp AS (
    SELECT
        producto_id,
        COUNT(*) AS paquetes_disponibles,
        COALESCE(SUM(peso), 0) AS peso_total_disponible
    FROM public.paquetes
    WHERE estado = 'DISPONIBLE'
    GROUP BY producto_id
)
SELECT
    p.id,
    p.codigo,
    p.nombre,
    COALESCE(p.stock_empacado, 0) AS stock_empacado_producto,
    COALESCE(pd.paquetes_disponibles, 0) AS paquetes_disponibles,
    COALESCE(pd.peso_total_disponible, 0) AS suma_paquetes_disponibles,
    (COALESCE(p.stock_empacado, 0) - COALESCE(pd.peso_total_disponible, 0)) AS diferencia_empacado
FROM public.productos p
LEFT JOIN paq_disp pd ON pd.producto_id = p.id
WHERE COALESCE(p.stock_empacado, 0) <> COALESCE(pd.peso_total_disponible, 0)
ORDER BY ABS(COALESCE(p.stock_empacado, 0) - COALESCE(pd.peso_total_disponible, 0)) DESC, p.nombre;

-- C3. Desfase entre public.productos.stock y Kardex (public.inventario_movimientos)
WITH kardex_public AS (
    SELECT DISTINCT ON (im.producto_id)
        im.producto_id,
        im.stock_nuevo AS ultimo_stock_kardex,
        im.created_at AS ultimo_mov_at,
        im.motivo AS ultimo_motivo
    FROM public.inventario_movimientos im
    WHERE im.producto_id IS NOT NULL
    ORDER BY im.producto_id, im.created_at DESC, im.id DESC
),
kardex_sum_public AS (
    SELECT
        im.producto_id,
        COUNT(*) AS total_movimientos,
        SUM(
            CASE
                WHEN im.tipo = 'entrada' THEN im.cantidad
                WHEN im.tipo = 'salida' THEN -im.cantidad
                ELSE COALESCE(im.stock_nuevo, 0) - COALESCE(im.stock_anterior, 0)
            END
        ) AS saldo_neto_kardex
    FROM public.inventario_movimientos im
    WHERE im.producto_id IS NOT NULL
    GROUP BY im.producto_id
)
SELECT
    p.id,
    p.codigo,
    p.nombre,
    COALESCE(p.stock, 0) AS stock_actual,
    kp.ultimo_stock_kardex,
    ks.saldo_neto_kardex,
    (COALESCE(p.stock, 0) - COALESCE(kp.ultimo_stock_kardex, 0)) AS diff_vs_ultimo_kardex,
    (COALESCE(p.stock, 0) - COALESCE(ks.saldo_neto_kardex, 0)) AS diff_vs_suma_kardex,
    COALESCE(ks.total_movimientos, 0) AS total_movimientos,
    kp.ultimo_mov_at,
    kp.ultimo_motivo
FROM public.productos p
LEFT JOIN kardex_public kp ON kp.producto_id = p.id
LEFT JOIN kardex_sum_public ks ON ks.producto_id = p.id
WHERE (kp.producto_id IS NOT NULL AND COALESCE(p.stock, 0) <> COALESCE(kp.ultimo_stock_kardex, 0))
   OR (ks.producto_id IS NOT NULL AND COALESCE(p.stock, 0) <> COALESCE(ks.saldo_neto_kardex, 0))
   OR (kp.producto_id IS NULL AND COALESCE(p.stock, 0) <> 0)
ORDER BY ABS(COALESCE(p.stock, 0) - COALESCE(kp.ultimo_stock_kardex, 0)) DESC, p.nombre;

-- ==============================================================================
-- SECCIÓN D: AUDITORÍA DE STOCK ANÓMALO EN mototech (JyG MotoTech)
-- ==============================================================================

-- D1. Stock negativo o residual fraccional en mototech.productos
SELECT
    p.id,
    p.codigo,
    p.codigo_barra,
    p.nombre,
    p.marca,
    p.modelo,
    p.talla,
    p.color,
    p.tipo_venta,
    p.unidad_medida,
    p.stock,
    p.activo,
    ARRAY_REMOVE(ARRAY[
        CASE WHEN COALESCE(p.stock, 0) < 0 THEN 'stock_negativo' END,
        CASE WHEN ABS(COALESCE(p.stock, 0)) > 0 AND ABS(COALESCE(p.stock, 0)) < 1 THEN 'stock_residual_menor_1' END,
        CASE
            WHEN upper(COALESCE(p.tipo_venta, '')) = 'UNIDAD'
             AND lower(COALESCE(p.unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete', 'par', 'kit')
             AND COALESCE(p.stock, 0) <> trunc(COALESCE(p.stock, 0))
            THEN 'decimal_en_producto_unidad'
        END
    ], NULL) AS anomalias
FROM mototech.productos p
WHERE COALESCE(p.stock, 0) < 0
   OR (ABS(COALESCE(p.stock, 0)) > 0 AND ABS(COALESCE(p.stock, 0)) < 1)
   OR (
       upper(COALESCE(p.tipo_venta, '')) = 'UNIDAD'
       AND lower(COALESCE(p.unidad_medida, '')) IN ('und', 'unidad', 'unidades', 'pieza', 'piezas', 'pza', 'caja', 'paquete', 'par', 'kit')
       AND COALESCE(p.stock, 0) <> trunc(COALESCE(p.stock, 0))
   )
ORDER BY p.nombre;

-- D2. Desfase entre mototech.productos.stock y Kardex (mototech.inventario_movimientos)
WITH kardex_moto AS (
    SELECT DISTINCT ON (im.producto_id)
        im.producto_id,
        im.stock_nuevo AS ultimo_stock_kardex,
        im.created_at AS ultimo_mov_at,
        im.motivo AS ultimo_motivo
    FROM mototech.inventario_movimientos im
    WHERE im.producto_id IS NOT NULL
    ORDER BY im.producto_id, im.created_at DESC, im.id DESC
),
kardex_sum_moto AS (
    SELECT
        im.producto_id,
        COUNT(*) AS total_movimientos,
        SUM(
            CASE
                WHEN im.tipo = 'entrada' THEN im.cantidad
                WHEN im.tipo = 'salida' THEN -im.cantidad
                ELSE COALESCE(im.stock_nuevo, 0) - COALESCE(im.stock_anterior, 0)
            END
        ) AS saldo_neto_kardex
    FROM mototech.inventario_movimientos im
    WHERE im.producto_id IS NOT NULL
    GROUP BY im.producto_id
)
SELECT
    p.id,
    p.codigo,
    p.nombre,
    COALESCE(p.stock, 0) AS stock_actual,
    km.ultimo_stock_kardex,
    ksm.saldo_neto_kardex,
    (COALESCE(p.stock, 0) - COALESCE(km.ultimo_stock_kardex, 0)) AS diff_vs_ultimo_kardex,
    (COALESCE(p.stock, 0) - COALESCE(ksm.saldo_neto_kardex, 0)) AS diff_vs_suma_kardex,
    COALESCE(ksm.total_movimientos, 0) AS total_movimientos,
    km.ultimo_mov_at,
    km.ultimo_motivo
FROM mototech.productos p
LEFT JOIN kardex_moto km ON km.producto_id = p.id
LEFT JOIN kardex_sum_moto ksm ON ksm.producto_id = p.id
WHERE (km.producto_id IS NOT NULL AND COALESCE(p.stock, 0) <> COALESCE(km.ultimo_stock_kardex, 0))
   OR (ksm.producto_id IS NOT NULL AND COALESCE(p.stock, 0) <> COALESCE(ksm.saldo_neto_kardex, 0))
   OR (km.producto_id IS NULL AND COALESCE(p.stock, 0) <> 0)
ORDER BY ABS(COALESCE(p.stock, 0) - COALESCE(km.ultimo_stock_kardex, 0)) DESC, p.nombre;
