import { useToastStore } from '../stores/toastStore'
import { getInvoicePDF } from './pdfGenerator'

export async function printInvoice({ order = {}, items = [], business = {} } = {}) {
  const toastStore = useToastStore()
  try {
    const pdf = await getInvoicePDF({ order, items, business })

    // Auto impresión: abre el diálogo de impresión cuando carga el visor PDF
    pdf.autoPrint()

    const blobUrl = pdf.output('bloburl')
    const printWindow = window.open(blobUrl, '_blank')

    if (!printWindow || printWindow.closed) {
      toastStore.showWarn(
        'Ventana emergente bloqueada',
        'El navegador bloqueó la vista de impresión. Permite las ventanas emergentes o usa la opción PDF.'
      )
      return Promise.resolve(false)
    }

    return Promise.resolve(true)
  } catch (error) {
    console.error('Error en printInvoice:', error)
    toastStore.showError('Error de Impresión', error?.message || 'No se pudo generar el documento para imprimir.')
    return Promise.reject(error)
  }
}
