import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '../lib/supabaseClient'
import { business as defaultSettings } from '../config/business'
import { useCompanyStore } from './companyStore'

export const useBusinessStore = defineStore('business', () => {
  const companyStore = useCompanyStore()
  const settings = ref({
    ...defaultSettings,
    cobraIva: false,
    stockBajoUmbral: 10,
    autoPrintInvoice: false
  })
  const isLoading = ref(false)
  const lastFetched = ref(null)
  const lastFetchedCompanyId = ref(null)

  const getDefaultSettings = () => {
    if (companyStore.isMotoTech) {
      return {
        name: 'JyG MotoTech',
        address: 'Managua, Nicaragua',
        phone: '+505 0000-0000',
        email: 'contacto@jygmototech.com',
        website: 'https://www.jygmototech.com',
        ruc: '',
        currency: 'C$',
        logo: '/mototech_logo.png',
        cobraIva: true,
        stockBajoUmbral: 6,
        autoPrintInvoice: false
      }
    }
    return {
      ...defaultSettings,
      logo: '/logo.png',
      cobraIva: false,
      stockBajoUmbral: 10,
      autoPrintInvoice: false
    }
  }

  // Mapping to/from database snake_case to app camelCase
  const mapFromDb = (data) => ({
    name: data.name,
    address: data.address,
    phone: data.phone,
    email: data.email,
    website: data.website,
    ruc: data.ruc,
    currency: data.currency,
    logo: data.logo_url || data.logo || (companyStore.isMotoTech ? '/mototech_logo.png' : '/logo.png'),
    cobraIva: data.cobra_iva !== undefined && data.cobra_iva !== null
      ? Boolean(data.cobra_iva)
      : Boolean(companyStore.isMotoTech),
    stockBajoUmbral: data.stock_bajo_umbral !== undefined && data.stock_bajo_umbral !== null && Number(data.stock_bajo_umbral) > 0
      ? Number(data.stock_bajo_umbral)
      : (companyStore.isMotoTech ? 6 : 10),
    autoPrintInvoice: data.auto_print_invoice !== undefined && data.auto_print_invoice !== null
      ? Boolean(data.auto_print_invoice)
      : false
  })

  const mapToDb = (data) => ({
    name: data.name,
    address: data.address,
    phone: data.phone,
    email: data.email,
    website: data.website,
    ruc: data.ruc,
    currency: data.currency,
    cobra_iva: Boolean(data.cobraIva),
    stock_bajo_umbral: Math.max(1, Number(data.stockBajoUmbral) || (companyStore.isMotoTech ? 6 : 10)),
    auto_print_invoice: Boolean(data.autoPrintInvoice)
  })

  const fetchSettings = async (force = false) => {
    const activeId = companyStore.activeCompanyId
    if (
      !force &&
      lastFetchedCompanyId.value === activeId &&
      lastFetched.value &&
      (Date.now() - lastFetched.value < 60000)
    ) {
      return settings.value
    }

    isLoading.value = true
    try {
      const client = companyStore.getClient()
      const { data, error } = await client
        .from('business_config')
        .select('*')
        .limit(1)
        .maybeSingle()

      if (error) throw error

      if (data) {
        const defaults = getDefaultSettings()
        const mapped = mapFromDb(data)
        const cleanDb = Object.fromEntries(
          Object.entries(mapped).filter(([, value]) => value !== null && value !== undefined)
        )
        settings.value = { ...defaults, ...cleanDb }
      } else {
        settings.value = getDefaultSettings()
      }
      lastFetched.value = Date.now()
      lastFetchedCompanyId.value = activeId
    } catch (error) {
      console.warn('Error fetching business settings, using defaults:', error.message)
      settings.value = getDefaultSettings()
    } finally {
      isLoading.value = false
    }
  }

  const saveSettings = async (newSettings) => {
    isLoading.value = true
    try {
      const client = companyStore.getClient()
      const { data: existing } = await client
        .from('business_config')
        .select('id')
        .limit(1)
        .maybeSingle()

      const payload = mapToDb(newSettings)
      const saveRow = async (body) => {
        if (existing) {
          return client.from('business_config').update(body).eq('id', existing.id).select().single()
        }
        return client.from('business_config').insert(body).select().single()
      }

      let { data: result, error } = await saveRow(payload)

      // Resiliencia si las columnas nuevas aún no fueron migradas en business_config
      if (error && (error.code === 'PGRST204' || error.code === '42703')) {
        const fallbackPayload = { ...payload }
        delete fallbackPayload.cobra_iva
        delete fallbackPayload.stock_bajo_umbral
        delete fallbackPayload.auto_print_invoice
        ;({ data: result, error } = await saveRow(fallbackPayload))
      }

      if (error) throw error

      if (result) {
        settings.value = {
          ...getDefaultSettings(),
          ...mapFromDb(result),
          cobraIva: Boolean(newSettings.cobraIva),
          stockBajoUmbral: Math.max(1, Number(newSettings.stockBajoUmbral) || (companyStore.isMotoTech ? 6 : 10)),
          autoPrintInvoice: Boolean(newSettings.autoPrintInvoice)
        }
        lastFetched.value = Date.now()
        lastFetchedCompanyId.value = companyStore.activeCompanyId
        return true
      }
    } catch (error) {
      console.error('Error saving business settings:', error)
      throw error
    } finally {
      isLoading.value = false
    }
  }

  return {
    settings,
    isLoading,
    fetchSettings,
    saveSettings
  }
})
