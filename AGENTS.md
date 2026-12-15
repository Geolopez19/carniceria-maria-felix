# Registro para Agentes de IA

## Módulo de Apartados (Exclusivo JyG MotoTech)
- **Servicio:** `src/services/apartados.js`
- **Página de Vista:** `src/pages/Apartados.vue`
- **Características:**
  - Permite la creación y actualización de Apartados de Cascos & Accesorios.
  - Permite la modificación de la **Fecha de Emisión** al crear o editar un apartado, actualizando la fecha en `mototech.apartados` y en el registro de prima inicial.
  - Permite la **Devolución Completa** de cualquier apartado (activo, liquidado o entregado), reincorporando automáticamente las cantidades de cada producto al stock en `productos`, registrando el movimiento de 'entrada' en `inventario_movimientos` y cancelando la venta asociada en `sales_orders` si ya había sido entregado.
  - Muestra en los tickets de apartado (`ReceiptAbonoTicket.vue`) y comprobante digital en imagen PNG (`downloadApartadoVoucherPNG` en `src/utils/downloadImage.js`, renderizado por Canvas 2D nativo) el **historial detallado de pagos y prima**, indicando la fecha de cada abono/prima, número de abono, método de pago y monto abonado individualmente antes de mostrar el total acumulado y saldo restante.
  - Exclusivo para J&G MotoTech.


## Regla de Validación de Estatus del Proyecto
- Cada vez que el usuario pida validar el estatus del proyecto (por ejemplo, estado de GitHub, versión más reciente, etc.), **preguntar primero con qué usuario se va a validar**, ya que existen dos usuarios.

# GL Solutions · SaaS

Sistema de gestión para pequeños negocios: ventas y ofertas, inventario, compras, proveedores, reportes y usuarios. Versión web y móvil.

## Diseño
Toda interfaz sigue el sistema de diseño **Noche y Menta**:
- Reglas: `.agents/rules/gl-diseno.md` (se carga siempre).
- Valores exactos: `design/tokens.css`, `tokens.json`, `tailwind.preset.js` o `tailwind-v4.css`.
- Componentes en HTML: `design/componentes.html`.
- Pantallas de referencia: `design/referencias/` (web en la raíz, móvil con prefijo `M`).
- Logo (solo el ícono): `design/logo/gl-icon.png`.

Antes de crear o cambiar una pantalla, abre la referencia más parecida en `design/referencias/` y copia su estructura.

## Rendimiento, Caché y Base de Datos
- **Sesión y perfil centralizados (`src/stores/companyStore.js`)**: `loadAuthorizedCompanies()` carga y deduplica en una sola consulta la sesión, el perfil (`usuarios`), el rol (`isAdmin`) y `empresas_autorizadas`. No volver a consultar `usuarios` o `auth.getUser()` en cada vista.
- **Carga diferida por empresa y librerías pesadas**: `src/pages/Inventario.vue` usa `defineAsyncComponent` para cargar solo el módulo de la empresa activa; `src/pages/VentasFacturas.vue` unifica la vista de Facturas de Venta para ambas empresas con diseño GL Solutions · Noche y Menta. `html2canvas`, `jsbarcode` y `qrcode` se importan dinámicamente bajo demanda.
- **Caché y paginación**: Vistas principales usan `@tanstack/vue-query` (`staleTime: 5 min`), paginación en servidor (`lazy` DataTable en `Inventario*` y `Clientes`) y debounce en búsquedas.
- **Carga progresiva de datos**: Usar `resolveQueryState` ([useQueryState.js](file:///c:/proyecto-personal/carniceria-maria-felix/src/composables/useQueryState.js)), `QueryBanner.vue`, `TableSkeleton.vue` y las clases `.gl-sk` / `.gl-sk-dark` / `.gl-fade-in` en `src/index.css` junto con `keepPreviousData` y `AbortSignal` para evitar ceros falsos, mostrar skeletons coherentes y conservar datos previos durante actualizaciones en segundo plano.
- **Script SQL de optimización**: `db_scripts/optimize_performance_v2.sql` (ejecutar en Supabase SQL Editor) añade índices en `public` y `mototech`, índices `pg_trgm`, optimiza políticas RLS con `(select auth.uid())` y `STABLE`, corrige concurrencia de `invoice_number` en `mototech.fn_finalize_order`, y crea los RPCs `get_dashboard_summary` y `fn_actualizar_precios_paquetes_producto`.
- **Factura de proveedor en Compras**: `db_scripts/add_supplier_invoice_to_purchases.sql` agrega `supplier_invoice_number` (y columnas opcionales de contacto/notas) a `public.purchase_orders` y `mototech.purchase_orders`. `src/services/compras.js` (`listPurchases`, `patchPurchase`) maneja de forma resiliente el caso previo a la migración descartando columnas aún no creadas si Supabase devuelve `PGRST204`/`42703`.
- **Etiquetas de inventario adaptables**: `src/components/inventory/ProductLabelModal.vue` y `src/utils/labelPrinter.js` centralizan la vista previa e impresión térmica de etiquetas para ambas empresas (`InventarioCarniceria.vue`, `InventarioMototech.vue`), priorizando nombre claro, precio pequeño y código de barras `CODE128` grande con selector de tamaños (`Auto`, presets desde `30×20 mm` hasta `56×38 mm`, o medidas personalizadas) y múltiples copias.
- **Rutas exclusivas por empresa**: `COMPANY_EXCLUSIVE_ROUTES` y `getCompanyRouteFallback()` en `src/stores/companyStore.js` junto con `router.beforeEach` (`src/router/index.js`) redirigen automáticamente al cambiar de empresa desde rutas exclusivas (`/apartados`, `/inventario/empaquetar`).
