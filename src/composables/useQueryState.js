import { computed } from 'vue'

export function isAbortError(err) {
  if (!err) return false
  const msg = String(err.message || err)
  return err.name === 'AbortError' || msg.includes('AbortError') || msg.includes('signal is aborted')
}

/**
 * Resuelve los 5 estados estándar de carga progresiva sobre un query de Vue Query:
 * - idle: consulta aún no iniciada
 * - loading: carga inicial sin datos previos (mostrar skeleton, nunca ceros falsos)
 * - error: fallo en la consulta (mostrar estado de error + reintento)
 * - empty: consulta exitosa sin registros
 * - success: datos disponibles (con `isRefreshing` si hay actualización en segundo plano)
 */
export function resolveQueryState(query, { isEmpty } = {}) {
  const isInitialLoading = computed(() => query.isPending.value && query.data.value === undefined)
  const isRefreshing = computed(() => !isInitialLoading.value && query.isFetching.value)
  const isError = computed(() => query.isError.value && query.data.value === undefined)
  const hasRefreshError = computed(() => query.isError.value && query.data.value !== undefined)
  const isReady = computed(() => query.data.value !== undefined)

  const empty = computed(() => {
    if (!isReady.value || isInitialLoading.value || isError.value) return false
    if (typeof isEmpty === 'function') return Boolean(isEmpty(query.data.value))
    const v = query.data.value
    return Array.isArray(v) ? v.length === 0 : !v
  })

  const uiState = computed(() => {
    if (query.fetchStatus.value === 'idle' && query.status.value === 'pending' && query.data.value === undefined) {
      return 'idle'
    }
    if (isInitialLoading.value) return 'loading'
    if (isError.value) return 'error'
    if (empty.value) return 'empty'
    return 'success'
  })

  return {
    uiState,
    isInitialLoading,
    isRefreshing,
    isError,
    hasRefreshError,
    isEmpty: empty,
    isReady
  }
}

