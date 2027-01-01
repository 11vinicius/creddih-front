import { createRouter, createWebHistory } from 'vue-router'
import { getToken } from '@/services/api'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (to.hash) {
      return { el: to.hash, behavior: 'smooth' }
    }
    return savedPosition || { left: 0, top: 0 }
  },
  routes: [
    {
      path: '/',
      redirect: '/sobre',
    },
    {
      path: '/dashboard',
      name: 'Dashboard',
      component: () => import('../views/Dashboard/Dashboard.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/cadastro/:token',
      name: 'cadastro-cliente-publico',
      component: () => import('../views/Cliente/CadastroPublico.vue'),
      meta: { public: true},
    },
    {
      path: '/configuracao',
      name: 'config',
      component: () => import('../views/Config/Config.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/whatsapp',
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'servicosWhatsapp',
          component: () => import('../views/Whatsapp/Servicos.vue'),
        },
        {
          path: 'cobranca',
          name: 'cobranca',
          component: () => import('../views/Whatsapp/Cobrancas.vue'),
        },
        {
          path: 'instancias',
          name: 'instancias',
          component: () => import('../views/Whatsapp/Instancias.vue'),
        },
        {
          path: 'automacao',
          name: 'automacao',
          component: () => import('../views/Whatsapp/Automacao.vue'),
        },
        {
          path: 'conversas',
          name: 'conversas',
          component: () => import('../views/Whatsapp/Conversas.vue'),
        },
      ],
    },
    {
      path: '/cliente',
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'listagemUsuarios',
          component: () => import('../views/Cliente/Lista.vue'),
        },
        {
          path: 'criar',
          name: 'CadastrosUsuarios',
          component: () => import('../views/Cliente/Cadastro.vue'),
        },
        {
          path: 'editar/:id',
          name: 'EditarUsuarios',
          component: () => import('../views/Cliente/Edit.vue'),
          props: true,
        },
        {
          path: 'gerar-link',
          name: 'cliente-gerar-link',
          component: () => import('../views/Cliente/GerarLinkCadastro.vue'),
        },
      ],
    },
    {
      path: '/financeiro',
      meta: { requiresAuth: true },
      children: [
        {
          path: 'pagamento',
          name: 'pagamentos',
          component: () => import('../views/Financeiro/Pagamentos.vue'),
        },
      ],
    },
    {
      path: '/emprestimos',
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'listagemEmprestimos',
          component: () => import('../views/Emprestimos/Lista.vue'),
        },
        {
          path: 'criar',
          name: 'CadastrosEmprestimos',
          component: () => import('../views/Emprestimos/Cadastro.vue'),
        },
        
      ],
    },
    {
      path: '/signin',
      name: 'Signin',
      component: () => import('../views/Auth/Signin.vue'),
    },
    {
      path: '/sobre',
      name: 'Sobre',
      component: () => import('../views/InstitutionalView.vue'),
    },
  ],
})

function hasToken(): boolean {
  const token = getToken()
  return Boolean(
    token && token.trim() !== '' && token !== 'undefined' && token !== 'null',
  )
}

router.beforeEach((to, from, next) => {
  document.title = to.meta.title ? `${to.meta.title} | Creddih` : 'Creddih'

  if (to.meta.public || to.path.startsWith('/cadastro/')) {
    return next()
  }

  const authenticated = hasToken()

  if (to.name === 'Signin') {
    return authenticated ? next({ name: 'Dashboard' }) : next()
  }

  if (!authenticated) {
    return next({ name: 'Signin' })
  }

  next()
})

export default router 