import { useToastStore } from '../stores/toastStore'
import { getInvoicePDF } from './pdfGenerator'

export async function downloadInvoicePDF({ order, items, business }) {
  const toastStore = useToastStore()
  try {
    const pdf = await getInvoicePDF({ order, items, business })
    
    // Generar nombre de archivo sanitizado (solo caracteres seguros)
    const isFactura = String(order?.status || '').toLowerCase() === 'paid'
    const titulo = isFactura ? 'FACTURA' : 'OFERTA'
    const safeNumber = String(order.invoice_number || order.number || '000').replace(/[^a-zA-Z0-9_-]+/g, '_')
    const safeCustomer = String(order.customer_name || 'cliente').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'cliente'
    const fileName = `${titulo}_${safeNumber}_${safeCustomer}.pdf`
    
    pdf.save(fileName)
    return Promise.resolve()
  } catch (error) {
    console.error('Error al descargar PDF:', error)
    toastStore.showError('Error PDF', error.message)
    return Promise.reject(error)
  }
}
