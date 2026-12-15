---
trigger: always_on
description: Sistema de diseño GL Solutions (estilo Noche y Menta). Aplica a toda interfaz web y móvil del SaaS.
---

# Sistema de diseño GL Solutions · Noche y Menta

Eres responsable de que TODA pantalla nueva o modificada siga este sistema. Si una petición choca con estas reglas, sigue las reglas y menciona el conflicto.

Fuentes de verdad, en este orden:
1. Este archivo (reglas y criterios).
2. `design/tokens.css` y `design/tokens.json` (valores exactos). Nunca escribas un color, radio o tamaño "a ojo": usa el token.
3. `design/componentes.html` (cómo se ven los componentes, en HTML plano).
4. `design/referencias/` (pantallas completas de referencia, web y móvil).

## 1. Personalidad
SaaS de gestión para pequeños negocios en Nicaragua: ventas, ofertas, inventario, compras, proveedores, reportes y usuarios. Cálido como una red social de trabajo, serio como un sistema contable. Limpio, mucho aire, tarjetas redondeadas, avatares con iniciales, cifras grandes y legibles.

## 2. Color
| Token | Hex | Uso |
|---|---|---|
| `--gl-bg` | #F3F5FA | Fondo de toda pantalla |
| `--gl-surface` | #FFFFFF | Tarjetas, barras, campos |
| `--gl-brand` | #23235B | Marca: menú activo, tarjeta héroe, pestaña elegida, botón secundario oscuro |
| `--gl-ink` | #14153A | Texto principal |
| `--gl-ink-2` | #43476B | Texto de menú y botones neutros |
| `--gl-muted` | #54587A | Texto secundario, etiquetas, fechas |
| `--gl-border` | #E1E4F0 | Bordes de tarjetas y campos |
| `--gl-divider` | #EAECF5 | Separadores entre filas |
| `--gl-track` | #E4E7F2 | Fondo de barras de progreso |
| `--gl-tint` | #E8EAF8 | Fondo suave de marca (íconos, chips, oferta) |
| `--gl-on-brand-muted` | #C9CCEB | Texto secundario sobre `--gl-brand` |
| `--gl-accent` | #7FD8BE | Menta. SOLO el botón principal de cada pantalla, el ícono activo del menú y una barra destacada en gráficos |
| `--gl-info` | #4DA3FF | Punto de "no leído" |
| `--gl-alert-dot` | #E5484D | Punto rojo de la campana |

Estados (fondo / texto), siempre en etiquetas tipo píldora:
- Éxito: `#E3F6EC` / `#17714A` (Pagada, Recibida, Disponible, Al día)
- Aviso: `#FFF1E0` / `#8A4B00` (Por cobrar, Por recibir, Stock bajo)
- Peligro: `#FDE9E3` / `#9B2C1F` (Crítico, Agotado, Sin acceso, Cerrar sesión)
- Marca: `#E8EAF8` / `#23235B` (Oferta enviada, Borrador)

Reglas duras:
- La menta va en UN solo botón principal por pantalla. Texto sobre menta: `--gl-ink`, nunca blanco.
- Nada de degradados de fondo, sombras de colores ni bordes de acento a la izquierda.
- Sin emojis en la interfaz. Íconos de trazo (ver §6).
- Contraste mínimo 4.5:1 en texto. El gris más claro permitido para texto es `--gl-muted`.

## 3. Tipografía
- Familia única: **Plus Jakarta Sans** (Google Fonts, pesos 400, 500, 600, 700, 800). Respaldo: `system-ui, sans-serif`.
- Cifras siempre con `font-variant-numeric: tabular-nums`, alineadas a la derecha en tablas.
- Escala (web / móvil):
  - Título de página: 32 / 28 px, peso 800, `letter-spacing: -0.03em`
  - Título de sección: 20 / 17 px, 800, `-0.02em`
  - Cifra destacada (KPI): 30–34 px, 800, `-0.03em`; héroe 56–62 px web, 34 px móvil
  - Cuerpo: 15–16 px, 400–500
  - Etiqueta de campo: 14 px, 700
  - Secundario: 13 px; leyenda: 12 px
- Etiquetas en mayúsculas solo en encabezados de grupo pequeños (12–14 px, 700–800, `letter-spacing: .06–.16em`).

## 4. Forma, espacio y tamaño
- Radios: campo 16 px · tarjeta web 24–28 px · tarjeta móvil 20–22 px · caja de ícono 12–16 px · botones, chips y buscador: píldora (999 px).
- Tarjetas: fondo `--gl-surface` + borde 1 px `--gl-border`, sin sombra. Sombra solo en elementos flotantes (modales, hojas inferiores, tarjetas sobre fondo oscuro).
- Espaciado en múltiplos de 4: separaciones habituales 8, 12, 16, 20, 24. Relleno de página: web 28–40 px, móvil 16 px. Relleno de tarjeta: 20–24 px web, 14–16 px móvil.
- Alturas: campo 54 px · botón principal 56 px · botón secundario 48–50 px · chip/pestaña 40–44 px. Todo lo tocable mide al menos 44 × 44 px.

## 5. Componentes (ver `design/componentes.html`)
- **Botón principal**: píldora menta, texto `--gl-ink` peso 800, ícono "+" opcional. Uno por pantalla.
- **Botón secundario**: píldora blanca con borde `--gl-border`; o píldora `--gl-brand` con texto blanco para acciones dentro de tarjetas.
- **Campo**: etiqueta encima (14/700), caja blanca 54 px, radio 16, borde 1 px; enfocado: borde 2 px `--gl-brand`.
- **Pestañas/filtros**: grupo píldora blanco con borde; la opción activa en `--gl-brand` con texto blanco.
- **Tarjeta de cifra**: caja de ícono 36–44 px con fondo de estado + etiqueta 13–14 `--gl-muted` + cifra grande.
- **Tarjeta héroe**: fondo `--gl-brand`, texto blanco, secundario `--gl-on-brand-muted`, píldora menta con la variación, mini barras de 7 días (la de hoy en menta).
- **Fila de lista**: avatar o caja de ícono 40–46 px + nombre (800) + detalle (12–13 `--gl-muted`) + monto a la derecha (800) + etiqueta de estado.
- **Avatar**: círculo con iniciales en 800. Pares (fondo/texto): #F4B740/#3A2A00, #B8E0C8/#0F4A30, #C9C6F7/#2A2370, #F7C6D6/#6B1235, #BFE0F7/#0E3F66.
- **Interruptor**: 56 × 32, encendido `--gl-brand`, apagado `#C9CCEB`, perilla blanca.
- **Selector de cantidad**: botones − y + de 44 px con borde, número en 800 al centro.

## 6. Navegación
- **Web**: barra lateral fija a la izquierda de 256 px, fondo blanco. Arriba el logo (solo el ícono, imagen `design/logo/gl-icon.png`) + "GL Solutions" en texto 20/800. Módulos en este orden: Inicio, Ventas, Inventario, Compras, Proveedores, Reportes, Usuarios. Ítem activo: fondo `--gl-brand`, texto blanco, ícono menta. Contadores en píldora (Ventas, Inventario, Compras). Abajo: "Tu equipo en línea" y la tarjeta del usuario, que lleva a Configuración. Barra superior: buscador global en píldora ("Buscar productos, ventas, compras o personas") + campana con punto rojo que lleva a Notificaciones.
- **Móvil (390 px de ancho)**: barra inferior de 84 px con Inicio · Ventas · [+] · Inventario · Más. El "+" central es un círculo menta de 58 px que abre una hoja "¿Qué quieres crear?" (Nueva venta, Nueva oferta, Nueva compra, Agregar producto). Compras, Proveedores, Reportes, Usuarios, Notificaciones, Configuración y Cerrar sesión viven en "Más". Formularios móviles: botón y total fijos abajo.
- No repitas el menú dentro del contenido (nada de cuadrícula de módulos que duplique la barra lateral o la inferior).
- Íconos: trazo de 2 px, esquinas redondeadas, 20–22 px, estilo Lucide/Feather. Mismo ícono para el mismo módulo en todo el producto (casa, carrito, caja, carrito de compras, edificio, barras, personas).

## 7. Contenido y formato
- Todo en español de Nicaragua, tuteo cercano ("Agrega", "Revisa tu correo").
- Moneda: `C$ 24,580` en tarjetas; `C$ 2,435.70` con dos decimales en documentos y totales. IVA por defecto 15%.
- Fechas: `14 nov 2026`; tiempos relativos en novedades ("Hace 12 min", "Ayer").
- Numeración: facturas `F-1185`, ofertas `OF-29`, compras `#1043`.
- Textos cortos y concretos. Nada de relleno, estadísticas inventadas ni lorem ipsum: si falta un dato, usa un marcador claro como `[Nombre del negocio]`.
- Inicio de sesión: no hay "Crear cuenta"; el alta la hace un asesor de GL Solutions.

## 8. Accesibilidad
- Elementos reales: `<button>`, `<a href>`, `<input>` con `<label>`. Nunca un `div` clickeable.
- `aria-label` en botones solo de ícono; íconos decorativos con `aria-hidden="true"`.
- Estados que se distinguen también por texto, no solo por color.
- Las pantallas web se adaptan al teléfono: la barra lateral se apila, las tablas anchas se desplazan dentro de su caja.

## 9. Al terminar una pantalla, revisa
- [ ] Un solo botón menta.
- [ ] Todos los colores salen de los tokens.
- [ ] Cifras con `tabular-nums` y montos con formato `C$`.
- [ ] Zonas tocables de 44 px o más.
- [ ] Menú no duplicado en el contenido.
