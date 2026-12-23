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
      name: 'Dashboard',
      component: () => import('../views/Dashboard/Dashboard.vue'),
    },
    {
      path: '/cadastro/:token',
      name: 'cadastro-cliente-publico',
      component: () => import('../views/public/CadastroPublico.vue'),
      meta: { public: true, title: 'Cadastro de cliente' },
    },
    {
      path: '/configuracao',
      name: 'config',
      component: () => import('../views/Config/Config.vue'),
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
          component: () => import('../views/Cliente/GerarLinkCadastro.vue'), // ajuste o caminho conforme sua pasta
        }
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
        {
          path: 'fluxocaixa',
          name: 'FluxoCaixar',
          component: () => import('../views/Financeiro/FluxoCaixa.vue'),
        },
        {
          path: 'financeiro',
          name: 'Financeiro',
          component: () => import('../views/Financeiro/Financeiro.vue'),
          props: true,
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
        {
          path: 'editar/:id',
          name: 'EditarEmprestimos',
          component: () => import('../views/Emprestimos/Edit.vue'),
          props: true,
        },
      ],
    },
    // {
    //   path: '/calendar',
    //   name: 'Calendar',
    //   component: () => import('../views/Calendar.vue'),
    // },
    // {
    //   path: '/profile',
    //   name: 'Profile',
    //   component: () => import('../views/Profile.vue'),
    // },
    // {
    //   path: '/form-elements',
    //   name: 'Form Elements',
    //   component: () => import('../views/Forms/FormElements.vue'),
    // },
    // {
    //   path: '/basic-tables',
    //   name: 'Basic Tables',
    //   component: () => import('../views/Tables/BasicTables.vue'),
    // },
    // {
    //   path: '/line-chart',
    //   name: 'Line Chart',
    //   component: () => import('../views/Charts/LineChart.vue'),
    // },
    // {
    //   path: '/bar-chart',
    //   name: 'Bar Chart',
    //   component: () => import('../views/Charts/BarChart.vue'),
    // },
    // {
    //   path: '/alerts',
    //   name: 'Alerts',
    //   component: () => import('../views/UiElements/Alerts.vue'),
    // },
    // {
    //   path: '/avatars',
    //   name: 'Avatars',
    //   component: () => import('../views/UiElements/Avatars.vue'),
    // },
    // {
    //   path: '/badge',
    //   name: 'Badge',
    //   component: () => import('../views/UiElements/Badge.vue'),
    // },
    // {
    //   path: '/buttons',
    //   name: 'Buttons',
    //   component: () => import('../views/UiElements/Buttons.vue'),
    // },
    // {
    //   path: '/images',
    //   name: 'Images',
    //   component: () => import('../views/UiElements/Images.vue'),
    // },
    // {
    //   path: '/videos',
    //   name: 'Videos',
    //   component: () => import('../views/UiElements/Videos.vue'),
    // },
    // {
    //   path: '/blank',
    //   name: 'Blank',
    //   component: () => import('../views/Pages/BlankPage.vue'),
    // },
    // {
    //   path: '/error-404',
    //   name: '404 Error',
    //   component: () => import('../views/Errors/FourZeroFour.vue'),
    // },
    {
      path: '/signin',
      name: 'Signin',
      component: () => import('../views/Auth/Signin.vue'),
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