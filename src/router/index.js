import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '../lib/supabaseClient'
import { useCompanyStore, getCompanyRouteFallback } from '../stores/companyStore'
import { isChunkLoadError, triggerChunkReload, clearChunkReloadFlag } from '../utils/chunkReload'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../pages/Login.vue')
  },
  {
    path: '/',
    component: () => import('../layout/DashboardLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/inicio'
      },
      {
        path: 'inicio',
        name: 'Inicio',
        component: () => import('../pages/Inicio.vue')
      },
      {
        path: 'inventario',
        name: 'Inventario',
        component: () => import('../pages/Inventario.vue')
      },
      {
        path: 'inventario/empaquetar',
        name: 'Empaquetar',
        meta: { company: 'carniceria' },
        component: () => import('../pages/Empaquetar.vue')
      },
      {
        path: 'ventas',
        redirect: '/ventas/ofertas'
      },
      {
        path: 'ventas/ofertas',
        name: 'VentasOfertas',
        component: () => import('../pages/VentasOfertas.vue')
      },
      {
        path: 'ventas/facturas',
        name: 'VentasFacturas',
        component: () => import('../pages/VentasFacturas.vue')
      },
      {
        path: 'ventas/clientes',
        name: 'Clientes',
        component: () => import('../pages/Clientes.vue')
      },
      {
        path: 'clientes',
        redirect: '/ventas/clientes'
      },
      {
        path: 'apartados',
        name: 'Apartados',
        meta: { company: 'mototech' },
        component: () => import('../pages/Apartados.vue')
      },
      {
        path: 'compras',
        name: 'Compras',
        component: () => import('../pages/Compras.vue')
      },
      {
        path: 'reportes',
        name: 'Reportes',
        component: () => import('../pages/Reportes.vue')
      },
      {
        path: 'cierre-caja',
        name: 'CierreCaja',
        component: () => import('../pages/CierreCaja.vue')
      },
      {
        path: 'usuarios',
        name: 'Usuarios',
        component: () => import('../pages/Usuarios.vue')
      },
      {
        path: 'configuracion',
        name: 'Configuracion',
        component: () => import('../pages/Configuracion.vue')
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/inicio'
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(async (to, from, next) => {
  try {
    const companyStore = useCompanyStore()
    let session = companyStore.session
    if (!companyStore.sessionLoaded) {
      const { data } = await supabase.auth.getSession()
      session = data?.session || null
      companyStore.session = session
    }
    const requiresAuth = to.matched.some(record => record.meta?.requiresAuth)
    const companyFallback = getCompanyRouteFallback(to.path, companyStore.activeCompanyId)

    if (requiresAuth && !session) {
      next('/login')
    } else if (to.path === '/login' && session && !to.query.recovery) {
      next('/')
    } else if (companyFallback) {
      next(companyFallback)
    } else {
      next()
    }
  } catch (error) {
    console.error('Error en router guard:', error)
    next('/login')
  }
})

router.onError((error, to) => {
  if (isChunkLoadError(error)) {
    triggerChunkReload(to?.fullPath)
  }
})

router.afterEach(() => {
  clearChunkReloadFlag()
  // Limpiar posibles bloqueos de scroll residuales
  document.body.classList.remove('p-overflow-hidden', 'overflow-hidden')
  document.body.style.overflow = ''
})

export default router
