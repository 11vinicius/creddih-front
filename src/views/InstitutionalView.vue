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
  isDarkMode.value
    ? '/images/logo/logo-white.webp'
    : '/images/logo/logo-dark.webp',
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
            alt="Creddih Controle Financeiro"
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
            <p class="eyebrow">Creddih · Controle Financeiro</p>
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
        <p>© {{ new Date().getFullYear() }} Creddih · Controle Financeiro</p>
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

<style scoped>
.editorial-page {
  --ink: #0f172a;
  --muted: #64748b;
  --ground: #ffffff;
  --elevated: #f8fafc;
  --hairline: rgba(15, 23, 42, 0.09);
  --hairline-strong: rgba(15, 23, 42, 0.18);
  --accent: linear-gradient(120deg, #0066ff 0%, #00b8e6 55%, #00c482 100%);
  --mint: #059669;
  --float-bg: rgba(255, 255, 255, 0.92);
  --float-shadow: 0 10px 26px rgba(15, 23, 42, 0.12);
  --backdrop-bg: rgba(15, 23, 42, 0.45);

  min-height: 100vh;
  background: var(--ground);
  color: var(--ink);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  -webkit-font-smoothing: antialiased;
  transition: background-color 0.25s ease, color 0.25s ease;
}

.editorial-page.is-dark,
:global(html.dark) .editorial-page {
  --ink: #f1f5f9;
  --muted: #94a3b8;
  --ground: #0b1120;
  --elevated: #111827;
  --hairline: rgba(148, 163, 184, 0.16);
  --hairline-strong: rgba(148, 163, 184, 0.3);
  --mint: #34d399;
  --float-bg: rgba(17, 24, 39, 0.92);
  --float-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  --backdrop-bg: rgba(2, 6, 23, 0.72);
}

.wrap {
  max-width: 1160px;
  margin: 0 auto;
  padding: 0 28px;
}

/* Header no fluxo normal */
.topbar {
  position: static;
  z-index: 40;
  background: var(--ground);
  border-bottom: 1px solid var(--hairline);
}

.topbar-inner {
  min-height: 98px;
  padding-top: 9px;
  padding-bottom: 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.brand {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.brand-img {
  width: 200px;
  height: 80px;
  max-width: none;
  display: block;
  object-fit: contain;
}

.nav {
  display: flex;
  gap: 32px;
}

.nav-link {
  position: relative;
  color: var(--muted);
  text-decoration: none;
  font-size: 0.88rem;
  letter-spacing: 0.01em;
  padding-bottom: 6px;
  transition: color 0.2s, transform 0.2s;
}

.nav-link::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 2px;
  background: var(--accent);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-link:hover,
.nav-link.is-active {
  color: var(--ink);
}

.nav-link:hover::after,
.nav-link.is-active::after {
  transform: scaleX(1);
}

.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.btn-hairline {
  background: var(--ground);
  color: var(--ink);
  border: 1px solid var(--hairline-strong);
  border-radius: 6px;
  padding: 9px 16px;
  font-size: 0.86rem;
  font-weight: 500;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.btn-hairline:hover {
  border-color: #0066ff;
  background: rgba(0, 102, 255, 0.08);
}

.btn-solid {
  background: var(--accent);
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 10px 18px;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s, transform 0.2s;
}

.btn-solid:hover {
  opacity: 0.94;
  transform: translateY(-1px);
}

.full {
  width: 100%;
}

/* Hero */
.hero {
  padding: 88px 0 84px;
  border-bottom: 1px solid var(--hairline);
}

.hero-layout {
  display: grid;
  grid-template-columns: 0.95fr 1.15fr;
  gap: 56px;
  align-items: center;
}

.eyebrow {
  font-size: 0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0 0 16px;
}

.hero h1 {
  font-size: clamp(2.35rem, 4vw, 3.45rem);
  line-height: 1.06;
  letter-spacing: -0.035em;
  font-weight: 500;
  margin: 0 0 22px;
}

.lead {
  color: var(--muted);
  font-size: 1.02rem;
  line-height: 1.7;
  margin: 0 0 34px;
  max-width: 46ch;
}

.hero-cta {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}

.link-arrow {
  color: var(--ink);
  text-decoration: none;
  font-size: 0.9rem;
  border-bottom: 1px solid transparent;
  padding-bottom: 2px;
  transition: border-color 0.2s, transform 0.2s;
}

.link-arrow:hover {
  border-color: var(--hairline-strong);
  transform: translateX(3px);
}

/* Stage */
.surface-frame {
  background: var(--elevated);
  border: 1px solid var(--hairline);
  border-radius: 12px;
  padding: 22px;
}

.frame-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--hairline);
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.frame-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mint);
}

.seg-control {
  display: flex;
  background: var(--ground);
  border: 1px solid var(--hairline);
  border-radius: 6px;
  padding: 3px;
  gap: 2px;
}

.seg-btn {
  background: transparent;
  border: none;
  color: var(--muted);
  font-size: 0.76rem;
  padding: 5px 11px;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.2s, background 0.2s;
}

.seg-btn.is-active {
  background: var(--elevated);
  color: var(--ink);
  font-weight: 500;
}

.kpi-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  border: 1px solid var(--hairline);
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 18px;
}

.kpi-cell {
  padding: 16px 18px;
  background: var(--ground);
  border-right: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-cell:nth-child(2n) {
  border-right: none;
}

.kpi-cell:nth-last-child(-n + 2) {
  border-bottom: none;
}

.kpi-label {
  font-size: 0.75rem;
  color: var(--muted);
}

.kpi-num {
  font-size: 1.25rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.kpi-delta {
  font-size: 0.74rem;
  font-variant-numeric: tabular-nums;
}

.kpi-delta.positive {
  color: var(--mint);
}

.kpi-delta.neutral {
  color: var(--muted);
}

.chart-panel {
  background: var(--ground);
  border: 1px solid var(--hairline);
  border-radius: 8px;
  padding: 16px 18px;
}

.chart-top {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  color: var(--muted);
  margin-bottom: 16px;
}

.chart-accent {
  color: var(--ink);
  font-weight: 500;
}

.chart-bars {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 12px;
  height: 124px;
}

.bar-slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  height: 100%;
}

.bar-track {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  background: var(--elevated);
  border-radius: 3px;
  overflow: hidden;
}

.bar-value {
  width: 100%;
  background: var(--accent);
  border-radius: 3px 3px 0 0;
  transition: height 0.35s ease;
}

.bar-month {
  font-size: 0.72rem;
  color: var(--muted);
}

/* Sections */
.section {
  padding: 96px 0;
}

.anchor-section {
  scroll-margin-top: 28px;
}

.anchor-section.is-arriving .wrap {
  animation: section-arrive 0.9s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes section-arrive {
  0% {
    opacity: 0.45;
    transform: translateY(18px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

.section-rule {
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
  background: var(--elevated);
}

.section-head {
  margin-bottom: 52px;
  max-width: 34rem;
}

.section-head h2 {
  font-size: clamp(1.7rem, 3vw, 2.35rem);
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 1.15;
  margin: 0;
}

.pillars-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-top: 1px solid var(--hairline);
  border-left: 1px solid var(--hairline);
}

.pillar-card {
  padding: 32px 28px;
  border-right: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
  background: var(--ground);
}

.pillar-code {
  display: block;
  font-size: 0.74rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  margin-bottom: 20px;
}

.pillar-card h3 {
  font-size: 1.02rem;
  font-weight: 500;
  margin: 0 0 10px;
}

.pillar-card p {
  margin: 0;
  font-size: 0.89rem;
  line-height: 1.65;
  color: var(--muted);
}

/* Cobrança */
.cobranca-layout {
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 56px;
  align-items: center;
}

.cobranca-form h2 {
  font-size: clamp(1.65rem, 2.8vw, 2.2rem);
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 1.15;
  margin: 0 0 14px;
}

.sub {
  color: var(--muted);
  font-size: 0.95rem;
  margin: 0 0 28px;
}

.fields {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-span {
  grid-column: 1 / -1;
}

.field span {
  font-size: 0.76rem;
  color: var(--muted);
}

.field input {
  background: var(--ground);
  border: 1px solid var(--hairline-strong);
  border-radius: 6px;
  padding: 11px 13px;
  color: var(--ink);
  font-size: 0.9rem;
  transition: border-color 0.2s;
}

.field input:focus {
  outline: none;
  border-color: #0066ff;
}

.chat-sheet {
  background: var(--ground);
  border: 1px solid var(--hairline-strong);
  border-radius: 12px;
  overflow: hidden;
}

.chat-top {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--hairline);
}

.chat-initials {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid var(--hairline-strong);
  display: grid;
  place-items: center;
  font-size: 0.75rem;
  color: var(--ink);
  background: var(--elevated);
}

.chat-top strong {
  display: block;
  font-size: 0.9rem;
  font-weight: 500;
}

.chat-top small {
  color: var(--muted);
  font-size: 0.76rem;
}

.chat-body {
  margin: 0;
  padding: 22px 20px;
  font-family: inherit;
  font-size: 0.87rem;
  line-height: 1.65;
  color: var(--ink);
  background: var(--elevated);
  white-space: pre-wrap;
}

.chat-actions {
  padding: 14px 20px 18px;
}

/* Strip */
.metrics-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 32px;
}

.strip-item strong {
  display: block;
  font-size: 1.5rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  margin-bottom: 6px;
}

.strip-item span {
  font-size: 0.86rem;
  color: var(--muted);
  line-height: 1.5;
}

/* Footer no fluxo normal */
.foot {
  position: static !important;
  bottom: auto !important;
  background: var(--ground);
  border-top: 1px solid var(--hairline);
  padding: 36px 0;
}

.foot-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.foot-logo {
  width: 200px;
  height: 80px;
  max-width: none;
  display: block;
  object-fit: contain;
  opacity: 0.95;
}

.foot p {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
}

/* FloatButton de Tema */
.theme-float-btn {
  position: fixed;
  right: 28px;
  bottom: 28px;
  z-index: 46;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid var(--hairline-strong);
  background: var(--float-bg);
  backdrop-filter: blur(12px);
  color: var(--ink);
  font-size: 1.15rem;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: var(--float-shadow);
  transition: transform 0.22s ease, bottom 0.22s ease, border-color 0.22s ease, background 0.22s ease;
}

.theme-float-btn.is-shifted {
  bottom: 84px;
}

.theme-float-btn:hover {
  transform: translateY(-2px);
  border-color: #0066ff;
}

/* Botão Voltar ao Topo */
.scroll-top-btn {
  position: fixed;
  right: 28px;
  bottom: 28px;
  z-index: 45;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid var(--hairline-strong);
  background: var(--float-bg);
  backdrop-filter: blur(12px);
  color: var(--ink);
  font-size: 1.15rem;
  font-weight: 600;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: var(--float-shadow);
  transition: transform 0.22s ease, border-color 0.22s ease, background 0.22s ease;
}

.scroll-top-btn:hover {
  transform: translateY(-3px);
  border-color: #0066ff;
  background: var(--accent);
  color: #ffffff;
}

/* Modal */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: var(--backdrop-bg);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.sheet {
  position: relative;
  width: 100%;
  max-width: 400px;
  background: var(--ground);
  border: 1px solid var(--hairline-strong);
  border-radius: 12px;
  padding: 30px;
}

.sheet-close {
  position: absolute;
  top: 14px;
  right: 16px;
  background: none;
  border: none;
  color: var(--muted);
  font-size: 1.4rem;
  cursor: pointer;
}

.sheet h3 {
  margin: 0 0 6px;
  font-size: 1.25rem;
  font-weight: 500;
}

.sheet-sub {
  margin: 0 0 20px;
  font-size: 0.88rem;
  color: var(--muted);
}

.sheet-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sheet-form input {
  background: var(--elevated);
  border: 1px solid var(--hairline-strong);
  border-radius: 6px;
  padding: 12px 13px;
  color: var(--ink);
  font-size: 0.9rem;
}

.sheet-done {
  text-align: center;
  padding: 16px 0;
}

.done-mark {
  display: inline-block;
  color: var(--mint);
  font-size: 1.6rem;
  margin-bottom: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .nav-link::after,
  .anchor-section.is-arriving .wrap,
  .scroll-top-btn,
  .theme-float-btn,
  .editorial-page {
    animation: none;
    transition: none;
  }
}

@media (max-width: 960px) {
  .hero-layout,
  .cobranca-layout {
    grid-template-columns: 1fr;
  }

  .pillars-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .metrics-strip {
    grid-template-columns: repeat(2, 1fr);
  }

  .nav {
    display: none;
  }
}

@media (max-width: 600px) {
  .topbar-inner {
    min-height: 98px;
    flex-wrap: wrap;
  }

  .pillars-grid,
  .fields,
  .kpi-row,
  .metrics-strip {
    grid-template-columns: 1fr;
  }

  .kpi-cell {
    border-right: none;
  }

  .theme-float-btn {
    right: 18px;
    bottom: 18px;
    width: 44px;
    height: 44px;
  }

  .theme-float-btn.is-shifted {
    bottom: 72px;
  }

  .scroll-top-btn {
    right: 18px;
    bottom: 18px;
    width: 42px;
    height: 42px;
  }
}
</style>