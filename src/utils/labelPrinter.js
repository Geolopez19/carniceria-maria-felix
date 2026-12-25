import { loadWithChunkRetry } from './chunkReload.js'

export const LABEL_PRESETS = [
  { id: 'auto', label: 'Auto (ajustar al papel de la impresora)', widthMm: null, heightMm: null },
  { id: '30x20', label: '30 × 20 mm (Mini)', widthMm: 30, heightMm: 20 },
  { id: '32x25', label: '32 × 25 mm (Pequeña)', widthMm: 32, heightMm: 25 },
  { id: '40x20', label: '40 × 20 mm (Compacta ancha)', widthMm: 40, heightMm: 20 },
  { id: '40x25', label: '40 × 25 mm (Estándar pequeña)', widthMm: 40, heightMm: 25 },
  { id: '40x30', label: '40 × 30 mm (Mediana)', widthMm: 40, heightMm: 30 },
  { id: '50x25', label: '50 × 25 mm (Ancha baja)', widthMm: 50, heightMm: 25 },
  { id: '50x30', label: '50 × 30 mm (Estándar)', widthMm: 50, heightMm: 30 },
  { id: '56x38', label: '56 × 38 mm (Clásica)', widthMm: 56, heightMm: 38 },
  { id: 'custom', label: 'Personalizada (mm)', widthMm: 40, heightMm: 25 }
]

const clamp = (val, min, max) => Math.max(min, Math.min(max, val))

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Calcula dimensiones tipográficas y de código de barras proporcionales a cualquier tamaño de etiqueta,
 * priorizando nombre claro, precio pequeño y código de barras grande y escaneable.
 */
export function computeLabelLayout(widthMm, heightMm, { barcodeOnly = false } = {}) {
  const isAuto = !widthMm || !heightMm
  const w = isAuto ? 40 : clamp(Number(widthMm) || 40, 15, 120)
  const h = isAuto ? 25 : clamp(Number(heightMm) || 25, 12, 100)

  const padX = Number(clamp(w * 0.04, 0.9, 2.4).toFixed(2))
  const padY = Number(clamp(h * 0.04, 0.7, 1.8).toFixed(2))
  const titleMm = Number(clamp(h * 0.115, 1.9, 3.6).toFixed(2))
  const priceMm = Number(clamp(h * 0.088, 1.55, 2.7).toFixed(2))

  const availW = Math.max(10, w - padX * 2)
  const availH = Math.max(6, h * (barcodeOnly ? 0.86 : 0.64))
  const barcodeHeightPx = Math.round(clamp((availH / availW) * 210, barcodeOnly ? 48 : 38, barcodeOnly ? 120 : 95))
  const barcodeFontPx = Math.round(clamp(h * (barcodeOnly ? 0.46 : 0.42), 10, 15))

  return {
    isAuto,
    barcodeOnly,
    widthMm: w,
    heightMm: h,
    padX,
    padY,
    titleMm,
    priceMm,
    barcodeHeightPx,
    barcodeFontPx
  }
}

export function renderBarcodeIntoSvg(JsBarcode, svgEl, code, { barcodeHeightPx = 62, barcodeFontPx = 12 } = {}) {
  if (!JsBarcode || !svgEl) return
  JsBarcode(svgEl, String(code || '00000'), {
    format: 'CODE128',
    lineColor: '#000000',
    background: '#ffffff',
    width: 2,
    height: barcodeHeightPx,
    displayValue: true,
    font: 'Arial, Helvetica, sans-serif',
    fontOptions: 'bold',
    fontSize: barcodeFontPx,
    textMargin: 1,
    margin: 2
  })

  if (!svgEl.getAttribute('viewBox')) {
    const rawW = parseFloat(svgEl.getAttribute('width') || '200')
    const rawH = parseFloat(svgEl.getAttribute('height') || String(barcodeHeightPx + 18))
    svgEl.setAttribute('viewBox', `0 0 ${rawW} ${rawH}`)
  }
  svgEl.setAttribute('width', '100%')
  svgEl.setAttribute('height', '100%')
  svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svgEl.style.display = 'block'
  svgEl.style.width = '100%'
  svgEl.style.height = '100%'
}

export function generateBarcodeSvgMarkup(JsBarcode, code, layoutOpts = {}) {
  if (typeof document === 'undefined' || !JsBarcode) return ''
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  renderBarcodeIntoSvg(JsBarcode, svg, code, layoutOpts)
  return svg.outerHTML
}

export function buildLabelPrintHtml({
  producto,
  presetId = '40x25',
  widthMm = 40,
  heightMm = 25,
  copies = 1,
  barcodeSvg = '',
  barcodeOnly = false,
  customCode = null
}) {
  const isAuto = presetId === 'auto'
  const layout = computeLabelLayout(isAuto ? null : widthMm, isAuto ? null : heightMm, { barcodeOnly })
  const safeName = escapeHtml(producto?.nombre || customCode || 'ETIQUETA')
  const safeDocTitle = escapeHtml(barcodeOnly ? (customCode || 'Código de barras') : safeName)
  const safePrice = `C$ ${Number(producto?.precio || 0).toFixed(2)}`
  const totalCopies = Math.max(1, Math.min(100, Math.round(Number(copies) || 1)))

  const pageCss = isAuto
    ? '@page { margin: 0; }'
    : `@page { size: ${layout.widthMm}mm ${layout.heightMm}mm; margin: 0; }`

  const containerCss = isAuto
    ? `width: 100vw; height: 100vh; padding: 3vh 3.5vw;`
    : `width: ${layout.widthMm}mm; height: ${layout.heightMm}mm; padding: ${layout.padY}mm ${layout.padX}mm;`

  const titleCss = isAuto
    ? `font-size: clamp(6px, 11.5vh, 13px);`
    : `font-size: ${layout.titleMm}mm;`

  const priceCss = isAuto
    ? `font-size: clamp(5.5px, 8.8vh, 10px);`
    : `font-size: ${layout.priceMm}mm;`

  const headerHtml = barcodeOnly
    ? ''
    : `
      <div class="label-header">
        <div class="product-title">${safeName}</div>
        <div class="product-price">${safePrice}</div>
      </div>`

  const labelsHtml = Array.from({ length: totalCopies }, () => `
    <div class="label-container">${headerHtml}
      <div class="barcode-wrapper">${barcodeSvg}</div>
    </div>
  `).join('')

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Etiqueta ${safeDocTitle}</title>
    <style>
      ${pageCss}
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #fff;
        color: #000;
        font-family: Arial, Helvetica, sans-serif;
      }
      .label-container {
        ${containerCss}
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        text-align: center;
        overflow: hidden;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .label-container:not(:last-child) {
        page-break-after: always;
        break-after: page;
      }
      .label-header {
        width: 100%;
        flex: 0 0 auto;
        margin-bottom: 0.5mm;
      }
      .product-title {
        ${titleCss}
        font-weight: 800;
        text-transform: uppercase;
        line-height: 1.08;
        color: #000;
        width: 100%;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .product-price {
        ${priceCss}
        font-weight: 700;
        line-height: 1.1;
        color: #000;
        margin-top: 0.4mm;
      }
      .barcode-wrapper {
        width: 100%;
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      .barcode-wrapper svg {
        width: 100%;
        height: 100%;
        display: block;
      }
    </style>
  </head>
  <body>
    ${labelsHtml}
    <script>
      window.onload = function() {
        setTimeout(function() {
          window.print();
          setTimeout(function() { window.close(); }, 500);
        }, 120);
      };
    <\/script>
  </body>
</html>`
}

export async function printProductLabel({
  producto,
  presetId = '40x25',
  widthMm = 40,
  heightMm = 25,
  copies = 1,
  barcodeOnly = false,
  customCode = null
}) {
  if (!producto && !customCode) return
  const code = customCode || producto?.codigo || producto?.nombre || '00000'
  const layout = computeLabelLayout(presetId === 'auto' ? null : widthMm, presetId === 'auto' ? null : heightMm, { barcodeOnly })
  const { default: JsBarcode } = await loadWithChunkRetry(() => import('jsbarcode'))
  const barcodeSvg = generateBarcodeSvgMarkup(JsBarcode, code, layout)

  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    throw new Error('El navegador bloqueó la ventana emergente de impresión')
  }

  const html = buildLabelPrintHtml({
    producto,
    presetId,
    widthMm: layout.widthMm,
    heightMm: layout.heightMm,
    copies,
    barcodeSvg,
    barcodeOnly,
    customCode: code
  })

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}
