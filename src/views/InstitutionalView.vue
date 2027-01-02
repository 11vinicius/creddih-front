<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import { useTheme } from '@/composables/useTheme'

// --- Theme (integrado ao useTheme.ts com fallback seguro) ---
let themeContext = null
try {
  themeContext = useTheme()
} catch {
  themeContext = null
}

const fallbackTheme = ref('light')
const fallbackIsDark = ref(false)
let fallbackMediaQuery = null
let fallbackMediaHandler = null

const isDarkMode = computed(() =>
  themeContext ? themeContext.isDarkMode.value : fallbackIsDark.value,
)

const logoUrl = computed(() =>
  isDarkMode.value ? '/images/logo/logo-white.webp' : '/images/logo/logo-dark.webp',
)

const applyFallbackHtmlClass = (dark) => {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', dark)
}

const syncFallbackTheme = (nextTheme) => {
  const normalized = nextTheme === 'dark' || nextTheme === 'auto' ? nextTheme : 'light'
  fallbackTheme.value = normalized

  if (typeof window !== 'undefined') {
    localStorage.setItem('theme', normalized)
    const dark =
      normalized === 'auto'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : normalized === 'dark'
    fallbackIsDark.value = dark
    applyFallbackHtmlClass(dark)
  }
}

const toggleTheme = () => {
  if (themeContext) {
    themeContext.toggleTheme()
    return
  }
  syncFallbackTheme(isDarkMode.value ? 'light' : 'dark')
}

// --- Dashboard Preview Interativo ---
const activeTab = ref('overview')

const dashboardData = {
  overview: {
    label: 'Visão geral',
    metrics: [
      { title: 'Total investido', value: 'R$ 184.500', delta: '+12,4%', tone: 'positive' },
      { title: 'Total recebido', value: 'R$ 231.920', delta: '+18,2%', tone: 'positive' },
      { title: 'Lucro líquido', value: 'R$ 47.420', delta: '+25,7%', tone: 'positive' },
      { title: 'Baixas pendentes', value: '14 parcelas', delta: 'R$ 6.850', tone: 'neutral' },
    ],
    bars: [42, 58, 51, 74, 68, 86, 95],
  },
  loans: {
    label: 'Carteira',
    metrics: [
      { title: 'Contratos ativos', value: '68', delta: '+8 no mês', tone: 'positive' },
      { title: 'Ticket médio', value: 'R$ 2.713', delta: '+4,1%', tone: 'positive' },
      { title: 'Clientes', value: '142', delta: '96% ativos', tone: 'positive' },
      { title: 'Renegociações', value: '5', delta: 'Em dia', tone: 'neutral' },
    ],
    bars: [35, 62, 48, 80, 60, 72, 88],
  },
  revenue: {
    label: 'Receita',
    metrics: [
      { title: 'Previsão mensal', value: 'R$ 32.400', delta: 'Meta 100%', tone: 'positive' },
      { title: 'Liquidado', value: 'R$ 25.550', delta: '78,8%', tone: 'positive' },
      { title: 'Juros e mora', value: 'R$ 3.180', delta: 'Auditado', tone: 'positive' },
      { title: 'Em atraso', value: 'R$ 2.490', delta: '-3,2%', tone: 'positive' },
    ],
    bars: [50, 45, 70, 66, 82, 91, 98],
  },
}

const currentDashboard = computed(() => dashboardData[activeTab.value])
const chartMonths = ['Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// --- Rolagem animada por seção ---
const activeSection = ref('')
const pulsingSection = ref('')
const showScrollTop = ref(false)
let sectionObserver = null
let pulseTimeout = null

const navItems = [
  { id: 'arquitetura', label: 'Arquitetura' },
  { id: 'cobranca', label: 'Cobrança' },
  { id: 'indicadores', label: 'Indicadores' },
]

const scrollToSection = (sectionId, event) => {
  event?.preventDefault()
  const target = document.getElementById(sectionId)
  if (!target) return

  activeSection.value = sectionId
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })

  if (window.history?.replaceState) {
    window.history.replaceState(null, '', `#${sectionId}`)
  }

  clearTimeout(pulseTimeout)
  pulsingSection.value = ''
  requestAnimationFrame(() => {
    pulsingSection.value = sectionId
    pulseTimeout = setTimeout(() => {
      if (pulsingSection.value === sectionId) {
        pulsingSection.value = ''
      }
    }, 950)
  })
}

const handleScroll = () => {
  showScrollTop.value = window.scrollY > 360
}

const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' })
  if (window.history?.replaceState) {
    window.history.replaceState(null, '', window.location.pathname)
  }
}

onMounted(() => {
  if (!themeContext && typeof window !== 'undefined') {
    const saved = localStorage.getItem('theme')
    syncFallbackTheme(saved || 'light')
    fallbackMediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    fallbackMediaHandler = (e) => {
      if (fallbackTheme.value === 'auto') {
        fallbackIsDark.value = e.matches
        applyFallbackHtmlClass(e.matches)
      }
    }
    fallbackMediaQuery.addEventListener('change', fallbackMediaHandler)
  }

  handleScroll()
  window.addEventListener('scroll', handleScroll, { passive: true })

  const sections = navItems
    .map((item) => document.getElementById(item.id))
    .filter(Boolean)

  if (!sections.length || typeof IntersectionObserver === 'undefined') return

  sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)

      if (visible[0]?.target?.id) {
        activeSection.value = visible[0].target.id
      }
    },
    {
      rootMargin: '-25% 0px -55% 0px',
      threshold: [0.15, 0.4, 0.7],
    },
  )

  sections.forEach((section) => sectionObserver.observe(section))
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
  sectionObserver?.disconnect()
  clearTimeout(pulseTimeout)
  if (fallbackMediaQuery && fallbackMediaHandler) {
    fallbackMediaQuery.removeEventListener('change', fallbackMediaHandler)
  }
})

// --- Simulador WhatsApp + Pix ---
const simCliente = ref('Carlos Eduardo Silva')
const simParcela = ref('03/06')
const simValor = ref('R$ 485,00')
const simVencimento = ref('28/12/2026')
const simPix = ref('financeiro@creddih.com.br')
const copied = ref(false)

const whatsappMessage = computed(() => {
  return `Olá, ${simCliente.value}. Tudo bem?

Passando para lembrar da sua próxima parcela do *Creddih*:

- *Parcela:* ${simParcela.value}
- *Valor:* ${simValor.value}
- *Vencimento:* ${simVencimento.value}

Chave Pix para pagamento:
*${simPix.value}*

Se precisar renegociar ou confirmar o comprovante, responda por aqui.`
})

const copyMessage = async () => {
  try {
    await navigator.clipboard.writeText(whatsappMessage.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2200)
  } catch (err) {
    console.error('Erro ao copiar mensagem:', err)
  }
}

// --- Modal de Acesso ---
const showModal = ref(false)
const formSent = ref(false)
const form = ref({ name: '', whatsapp: '', email: '' })

const submitForm = () => {
  formSent.value = true
  setTimeout(() => {
    showModal.value = false
    formSent.value = false
    form.value = { name: '', whatsapp: '', email: '' }
  }, 2000)
}

const pillars = [
  {
    code: '01',
    title: 'Dashboard financeiro',
    desc: 'Total investido, recebido, lucro líquido, baixas pendentes e leitura de evolução por período sem ruído visual.',
  },
  {
    code: '02',
    title: 'Cadastro de clientes',
    desc: 'Pessoa física ou empresa, múltiplos contatos, filtros por status e acesso direto ao endereço no Google Maps.',
  },
  {
    code: '03',
    title: 'Regras de crédito',
    desc: 'Juros, multa, mora diária, carência, teto da dívida e cobrança diária com dias personalizados.',
  },
  {
    code: '04',
    title: 'Reparcelamento auditado',
    desc: 'Fluxo de renegociação com entrada, acréscimo ou desconto, nova periodicidade e exclusão restrita a administradores.',
  },
  {
    code: '05',
    title: 'Cobrança via WhatsApp',
    desc: 'Variáveis dinâmicas com parcela, vencimento e chave Pix do cobrador, prontas para copiar ou disparar.',
  },
  {
    code: '06',
    title: 'Arquitetura sob medida',
    desc: 'Laravel e Vue 3 com navegação responsiva para operação em campo ou mesa de crédito.',
  },
]
</script>

<template>
  <div :class="['editorial-page', { 'is-dark': isDarkMode }]">
    <header class="topbar">
      <div class="wrap topbar-inner">
        <RouterLink to="/sobre" class="brand" aria-label="Creddih">
          <img
            :src="logoUrl"
            alt="Creddih Gestão de Pagamentos"
            class="brand-img"
            width="200"
            height="80"
          />
        </RouterLink>

        <nav class="nav" aria-label="Seções da página">
          <a
            v-for="item in navItems"
            :key="item.id"
            :href="`#${item.id}`"
            :class="['nav-link', { 'is-active': activeSection === item.id }]"
            @click="scrollToSection(item.id, $event)"
          >
            {{ item.label }}
          </a>
        </nav>

        <div class="actions">
          <RouterLink to="/signin" class="btn-hairline">Entrar</RouterLink>
        </div>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="wrap hero-layout">
          <div class="hero-copy">
            <p class="eyebrow">Creddih · Gestão de Pagamentos</p>
            <h1>Crédito, parcelas e cobrança com precisão de mesa.</h1>
            <p class="lead">
              Uma plataforma web para administrar carteiras de empréstimos, regras de mora,
              renegociações e mensagens Pix via WhatsApp — com clareza contábil do início ao fim.
            </p>
            <div class="hero-cta">
              <button type="button" class="btn-solid" @click="showModal = true">
                Agendar apresentação
              </button>
              <a
                href="#arquitetura"
                class="link-arrow"
                @click="scrollToSection('arquitetura', $event)"
              >
                Explorar módulos →
              </a>
            </div>
          </div>

          <div class="hero-stage">
            <div class="surface-frame">
              <div class="frame-head">
                <div class="frame-meta">
                  <span class="status-dot"></span>
                  <span>creddih.com.br</span>
                </div>
                <div class="seg-control" role="tablist">
                  <button
                    v-for="(item, key) in dashboardData"
                    :key="key"
                    type="button"
                    role="tab"
                    :aria-selected="activeTab === key"
                    :class="['seg-btn', { 'is-active': activeTab === key }]"
                    @click="activeTab = key"
                  >
                    {{ item.label }}
                  </button>
                </div>
              </div>

              <div class="kpi-row">
                <div v-for="m in currentDashboard.metrics" :key="m.title" class="kpi-cell">
                  <span class="kpi-label">{{ m.title }}</span>
                  <strong class="kpi-num">{{ m.value }}</strong>
                  <span :class="['kpi-delta', m.tone]">{{ m.delta }}</span>
                </div>
              </div>

              <div class="chart-panel">
                <div class="chart-top">
                  <span>Fluxo semestral</span>
                  <span class="chart-accent">{{ currentDashboard.label }}</span>
                </div>
                <div class="chart-bars">
                  <div v-for="(h, i) in currentDashboard.bars" :key="chartMonths[i]" class="bar-slot">
                    <div class="bar-track">
                      <div class="bar-value" :style="{ height: `${h}%` }"></div>
                    </div>
                    <span class="bar-month">{{ chartMonths[i] }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="arquitetura"
        :class="['section anchor-section', { 'is-arriving': pulsingSection === 'arquitetura' }]"
      >
        <div class="wrap">
          <div class="section-head">
            <p class="eyebrow">Arquitetura funcional</p>
            <h2>Cada etapa do ciclo, sem improviso.</h2>
          </div>

          <div class="pillars-grid">
            <article v-for="p in pillars" :key="p.code" class="pillar-card">
              <span class="pillar-code">{{ p.code }}</span>
              <h3>{{ p.title }}</h3>
              <p>{{ p.desc }}</p>
            </article>
          </div>
        </div>
      </section>

      <section
        id="cobranca"
        :class="['section section-rule anchor-section', { 'is-arriving': pulsingSection === 'cobranca' }]"
      >
        <div class="wrap cobranca-layout">
          <div class="cobranca-form">
            <p class="eyebrow">Comunicação direta</p>
            <h2>Variáveis dinâmicas no WhatsApp, Pix pronto para copiar.</h2>
            <p class="sub">
              Padronize lembretes de vencimento com os dados do contrato e a chave do cobrador.
            </p>

            <div class="fields">
              <label class="field">
                <span>Cliente</span>
                <input v-model="simCliente" type="text" />
              </label>
              <label class="field">
                <span>Parcela</span>
                <input v-model="simParcela" type="text" />
              </label>
              <label class="field">
                <span>Valor</span>
                <input v-model="simValor" type="text" />
              </label>
              <label class="field">
                <span>Vencimento</span>
                <input v-model="simVencimento" type="text" />
              </label>
              <label class="field field-span">
                <span>Chave Pix do cobrador</span>
                <input v-model="simPix" type="text" />
              </label>
            </div>
          </div>

          <div class="cobranca-preview">
            <div class="chat-sheet">
              <div class="chat-top">
                <span class="chat-initials">{{ simCliente.slice(0, 2).toUpperCase() }}</span>
                <div>
                  <strong>{{ simCliente }}</strong>
                  <small>Prévia da mensagem</small>
                </div>
              </div>
              <pre class="chat-body">{{ whatsappMessage }}</pre>
              <div class="chat-actions">
                <button type="button" class="btn-hairline full" @click="copyMessage">
                  {{ copied ? 'Copiado para a área de transferência' : 'Copiar mensagem' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="indicadores"
        :class="['section anchor-section', { 'is-arriving': pulsingSection === 'indicadores' }]"
      >
        <div class="wrap metrics-strip">
          <div class="strip-item">
            <strong>100%</strong>
            <span>Regras de juros, multa e mora parametrizáveis</span>
          </div>
          <div class="strip-item">
            <strong>RBAC</strong>
            <span>Exclusão e ações sensíveis restritas a administradores</span>
          </div>
          <div class="strip-item">
            <strong>Pix</strong>
            <span>Chave do cobrador integrada ao fluxo de cobrança</span>
          </div>
          <div class="strip-item">
            <strong>Web</strong>
            <span>Acesso contínuo em desktop e dispositivos móveis</span>
          </div>
        </div>
      </section>
    </main>

    <footer class="foot">
      <div class="wrap foot-inner">
        <img :src="logoUrl" alt="Creddih" class="foot-logo" width="200" height="80" />
        <p>© {{ new Date().getFullYear() }} Creddih · Gestão de Pagamentos</p>
      </div>
    </footer>

    <!-- FloatButton de Tema -->
    <button
      type="button"
      :class="['theme-float-btn', { 'is-shifted': showScrollTop }]"
      :aria-label="isDarkMode ? 'Ativar tema claro' : 'Ativar tema escuro'"
      :title="isDarkMode ? 'Tema escuro ativo — clique para claro' : 'Tema claro ativo — clique para escuro'"
      :aria-pressed="isDarkMode"
      @click="toggleTheme"
    >
      <span aria-hidden="true">{{ isDarkMode ? '☀️' : '🌙' }}</span>
    </button>

    <button
      v-show="showScrollTop"
      type="button"
      class="scroll-top-btn"
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
      @click="scrollToTop"
    >
      ↑
    </button>

    <div v-if="showModal" class="backdrop" @click.self="showModal = false">
      <div class="sheet">
        <button type="button" class="sheet-close" aria-label="Fechar" @click="showModal = false">
          ×
        </button>
        <div v-if="!formSent">
          <p class="eyebrow">Acesso</p>
          <h3>Solicitar apresentação</h3>
          <p class="sheet-sub">Deixe seus dados para agendar uma demonstração.</p>
          <form class="sheet-form" @submit.prevent="submitForm">
            <input v-model="form.name" type="text" placeholder="Nome completo" required />
            <input v-model="form.whatsapp" type="tel" placeholder="WhatsApp com DDD" required />
            <input v-model="form.email" type="email" placeholder="E-mail corporativo" required />
            <button type="submit" class="btn-solid full">Enviar</button>
          </form>
        </div>
        <div v-else class="sheet-done">
          <span class="done-mark">—</span>
          <h3>Solicitação registrada</h3>
          <p>Retornaremos em breve.</p>
        </div>
      </div>
    </div>
  </div>
</template>