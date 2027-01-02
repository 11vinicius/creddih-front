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
  <div class="min-h-screen bg-white text-slate-900 antialiased transition-colors dark:bg-[#0b1120] dark:text-slate-100">
    <!-- Header sem padding vertical, logo grande -->
    <header class="relative z-40 overflow-visible border-b border-slate-900/10 bg-white py-0 dark:border-slate-400/15 dark:bg-[#0b1120]">
      <div class="mx-auto flex max-w-[1160px] items-center justify-between gap-6 overflow-visible px-4 py-0 sm:px-7">
        <RouterLink to="/sobre" class="-my-2 inline-flex shrink-0 items-center leading-none" aria-label="Creddih">
          <img
            :src="logoUrl"
            alt="Creddih Gestão de Pagamentos"
            class="h-[76px] w-[220px] max-w-none object-contain sm:h-[112px] sm:w-[340px]"
            width="360"
            height="120"
          />
        </RouterLink>

        <nav class="hidden gap-8 md:flex" aria-label="Seções da página">
          <a
            v-for="item in navItems"
            :key="item.id"
            :href="`#${item.id}`"
            :class="[
              'relative pb-1.5 text-sm tracking-[0.01em] transition-colors after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:origin-left after:bg-brand after:transition-transform after:duration-300',
              activeSection === item.id
                ? 'text-slate-900 after:scale-x-100 dark:text-slate-100'
                : 'text-slate-500 after:scale-x-0 hover:text-slate-900 hover:after:scale-x-100 dark:text-slate-400 dark:hover:text-slate-100',
            ]"
            @click="scrollToSection(item.id, $event)"
          >
            {{ item.label }}
          </a>
        </nav>

        <div class="flex shrink-0 items-center gap-3">
          <RouterLink
            to="/signin"
            class="inline-flex items-center justify-center rounded-md border border-slate-900/20 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition hover:border-[#0066ff] hover:bg-[#0066ff]/5 dark:border-slate-400/30 dark:bg-[#0b1120] dark:text-slate-100"
          >
            Entrar
          </RouterLink>
        </div>
      </div>
    </header>

    <main>
      <!-- Hero -->
      <section class="border-b border-slate-900/10 py-20 dark:border-slate-400/15 lg:py-24">
        <div class="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-14 px-7 lg:grid-cols-[0.95fr_1.15fr]">
          <div>
            <p class="mb-4 text-xs uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Creddih · Gestão de Pagamentos
            </p>
            <h1 class="mb-5 text-[clamp(2.35rem,4vw,3.45rem)] font-medium leading-[1.06] tracking-[-0.035em]">
              Crédito, parcelas e cobrança com precisão de mesa.
            </h1>
            <p class="mb-8 max-w-[46ch] text-[1.02rem] leading-[1.7] text-slate-500 dark:text-slate-400">
              Uma plataforma web para administrar carteiras de empréstimos, regras de mora,
              renegociações e mensagens Pix via WhatsApp — com clareza contábil do início ao fim.
            </p>
            <div class="flex flex-wrap items-center gap-6">
              <button
                type="button"
                class="cursor-pointer rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:opacity-95"
                @click="showModal = true"
              >
                Agendar apresentação
              </button>
              <a
                href="#arquitetura"
                class="border-b border-transparent pb-0.5 text-sm text-slate-900 transition hover:translate-x-1 hover:border-slate-900/20 dark:text-slate-100 dark:hover:border-slate-400/30"
                @click="scrollToSection('arquitetura', $event)"
              >
                Explorar módulos →
              </a>
            </div>
          </div>

          <div class="rounded-xl border border-slate-900/10 bg-slate-50 p-5 dark:border-slate-400/15 dark:bg-slate-900">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-4 dark:border-slate-400/15">
              <div class="flex items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span class="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                <span>creddih.com.br</span>
              </div>
              <div class="flex gap-0.5 rounded-md border border-slate-900/10 bg-white p-0.5 dark:border-slate-400/15 dark:bg-[#0b1120]" role="tablist">
                <button
                  v-for="(item, key) in dashboardData"
                  :key="key"
                  type="button"
                  role="tab"
                  :aria-selected="activeTab === key"
                  :class="[
                    'cursor-pointer rounded px-3 py-1 text-xs transition',
                    activeTab === key
                      ? 'bg-slate-50 font-medium text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400',
                  ]"
                  @click="activeTab = key"
                >
                  {{ item.label }}
                </button>
              </div>
            </div>

            <div class="mb-4 grid grid-cols-1 divide-y divide-slate-900/10 overflow-hidden rounded-lg border border-slate-900/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-slate-400/15 dark:border-slate-400/15">
              <div
                v-for="(m, idx) in currentDashboard.metrics"
                :key="m.title"
                :class="[
                  'flex flex-col gap-1 bg-white px-4 py-4 dark:bg-[#0b1120]',
                  idx >= 2 ? 'sm:border-t sm:border-slate-900/10 dark:sm:border-slate-400/15' : '',
                ]"
              >
                <span class="text-xs text-slate-500 dark:text-slate-400">{{ m.title }}</span>
                <strong class="text-xl font-medium tracking-[-0.02em] tabular-nums">{{ m.value }}</strong>
                <span
                  :class="[
                    'text-xs tabular-nums',
                    m.tone === 'positive'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400',
                  ]"
                >
                  {{ m.delta }}
                </span>
              </div>
            </div>

            <div class="rounded-lg border border-slate-900/10 bg-white px-4 py-4 dark:border-slate-400/15 dark:bg-[#0b1120]">
              <div class="mb-4 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Fluxo semestral</span>
                <span class="font-medium text-slate-900 dark:text-slate-100">{{ currentDashboard.label }}</span>
              </div>
              <div class="grid h-[124px] grid-cols-7 gap-3">
                <div v-for="(h, i) in currentDashboard.bars" :key="chartMonths[i]" class="flex h-full flex-col items-center gap-2">
                  <div class="flex w-full flex-1 items-end overflow-hidden rounded-[3px] bg-slate-50 dark:bg-slate-900">
                    <div class="w-full rounded-t-[3px] bg-brand transition-[height] duration-300" :style="{ height: `${h}%` }" />
                  </div>
                  <span class="text-xs text-slate-500 dark:text-slate-400">{{ chartMonths[i] }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Arquitetura -->
      <section id="arquitetura" class="scroll-mt-7 py-24">
        <div class="mx-auto max-w-[1160px] px-7" :class="{ 'animate-arrive': pulsingSection === 'arquitetura' }">
          <div class="mb-12 max-w-xl">
            <p class="mb-3 text-xs uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Arquitetura funcional
            </p>
            <h2 class="text-[clamp(1.7rem,3vw,2.35rem)] font-medium leading-[1.15] tracking-[-0.03em]">
              Cada etapa do ciclo, sem improviso.
            </h2>
          </div>

          <div class="grid grid-cols-1 border-t border-l border-slate-900/10 md:grid-cols-2 lg:grid-cols-3 dark:border-slate-400/15">
            <article
              v-for="p in pillars"
              :key="p.code"
              class="border-r border-b border-slate-900/10 bg-white px-7 py-8 dark:border-slate-400/15 dark:bg-[#0b1120]"
            >
              <span class="mb-5 block text-xs text-slate-500 tabular-nums dark:text-slate-400">{{ p.code }}</span>
              <h3 class="mb-2.5 text-base font-medium">{{ p.title }}</h3>
              <p class="text-sm leading-[1.65] text-slate-500 dark:text-slate-400">{{ p.desc }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- Cobrança -->
      <section id="cobranca" class="scroll-mt-7 border-y border-slate-900/10 bg-slate-50 py-24 dark:border-slate-400/15 dark:bg-slate-900">
        <div class="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-14 px-7 lg:grid-cols-[1.05fr_0.95fr]" :class="{ 'animate-arrive': pulsingSection === 'cobranca' }">
          <div>
            <p class="mb-3 text-xs uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Comunicação direta
            </p>
            <h2 class="mb-3.5 text-[clamp(1.65rem,2.8vw,2.2rem)] font-medium leading-[1.15] tracking-[-0.03em]">
              Variáveis dinâmicas no WhatsApp, Pix pronto para copiar.
            </h2>
            <p class="mb-7 text-[0.95rem] text-slate-500 dark:text-slate-400">
              Padronize lembretes de vencimento com os dados do contrato e a chave do cobrador.
            </p>

            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label class="flex flex-col gap-1.5">
                <span class="text-xs text-slate-500 dark:text-slate-400">Cliente</span>
                <input v-model="simCliente" type="text" class="rounded-md border border-slate-900/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0066ff] dark:border-slate-400/30 dark:bg-[#0b1120]" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-xs text-slate-500 dark:text-slate-400">Parcela</span>
                <input v-model="simParcela" type="text" class="rounded-md border border-slate-900/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0066ff] dark:border-slate-400/30 dark:bg-[#0b1120]" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-xs text-slate-500 dark:text-slate-400">Valor</span>
                <input v-model="simValor" type="text" class="rounded-md border border-slate-900/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0066ff] dark:border-slate-400/30 dark:bg-[#0b1120]" />
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-xs text-slate-500 dark:text-slate-400">Vencimento</span>
                <input v-model="simVencimento" type="text" class="rounded-md border border-slate-900/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0066ff] dark:border-slate-400/30 dark:bg-[#0b1120]" />
              </label>
              <label class="flex flex-col gap-1.5 sm:col-span-2">
                <span class="text-xs text-slate-500 dark:text-slate-400">Chave Pix do cobrador</span>
                <input v-model="simPix" type="text" class="rounded-md border border-slate-900/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0066ff] dark:border-slate-400/30 dark:bg-[#0b1120]" />
              </label>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl border border-slate-900/20 bg-white dark:border-slate-400/30 dark:bg-[#0b1120]">
            <div class="flex items-center gap-3 border-b border-slate-900/10 px-5 py-4 dark:border-slate-400/15">
              <span class="grid h-8 w-8 place-items-center rounded-full border border-slate-900/20 bg-slate-50 text-xs dark:border-slate-400/30 dark:bg-slate-900">
                {{ simCliente.slice(0, 2).toUpperCase() }}
              </span>
              <div>
                <strong class="block text-sm font-medium">{{ simCliente }}</strong>
                <small class="text-xs text-slate-500 dark:text-slate-400">Prévia da mensagem</small>
              </div>
            </div>
            <pre class="m-0 whitespace-pre-wrap bg-slate-50 px-5 py-5 font-sans text-sm leading-[1.65] dark:bg-slate-900">{{ whatsappMessage }}</pre>
            <div class="px-5 py-4">
              <button
                type="button"
                class="w-full cursor-pointer rounded-md border border-slate-900/20 bg-white px-4 py-2.5 text-sm font-medium transition hover:border-[#0066ff] hover:bg-[#0066ff]/5 dark:border-slate-400/30 dark:bg-[#0b1120]"
                @click="copyMessage"
              >
                {{ copied ? 'Copiado para a área de transferência' : 'Copiar mensagem' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Indicadores -->
      <section id="indicadores" class="scroll-mt-7 py-24">
        <div class="mx-auto grid max-w-[1160px] grid-cols-1 gap-8 px-7 sm:grid-cols-2 lg:grid-cols-4" :class="{ 'animate-arrive': pulsingSection === 'indicadores' }">
          <div>
            <strong class="mb-1.5 block text-2xl font-medium tracking-[-0.02em]">100%</strong>
            <span class="text-sm leading-relaxed text-slate-500 dark:text-slate-400">Regras de juros, multa e mora parametrizáveis</span>
          </div>
          <div>
            <strong class="mb-1.5 block text-2xl font-medium tracking-[-0.02em]">RBAC</strong>
            <span class="text-sm leading-relaxed text-slate-500 dark:text-slate-400">Exclusão e ações sensíveis restritas a administradores</span>
          </div>
          <div>
            <strong class="mb-1.5 block text-2xl font-medium tracking-[-0.02em]">Pix</strong>
            <span class="text-sm leading-relaxed text-slate-500 dark:text-slate-400">Chave do cobrador integrada ao fluxo de cobrança</span>
          </div>
          <div>
            <strong class="mb-1.5 block text-2xl font-medium tracking-[-0.02em]">Web</strong>
            <span class="text-sm leading-relaxed text-slate-500 dark:text-slate-400">Acesso contínuo em desktop e dispositivos móveis</span>
          </div>
        </div>
      </section>
    </main>

    <!-- Footer -->
    <footer class="border-t border-slate-900/10 bg-white py-9 dark:border-slate-400/15 dark:bg-[#0b1120]">
      <div class="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-7">
        <img
          :src="logoUrl"
          alt="Creddih"
          class="h-24 w-[260px] max-w-none object-contain opacity-95"
          width="280"
          height="93"
        />
        <p class="m-0 text-xs text-slate-500 dark:text-slate-400">
          © {{ new Date().getFullYear() }} Creddih · Gestão de Pagamentos
        </p>
      </div>
    </footer>

    <!-- Botões flutuantes -->
    <button
      type="button"
      :class="[
        'fixed right-7 z-[46] grid h-[46px] w-[46px] cursor-pointer place-items-center rounded-full border border-slate-900/20 bg-white/90 text-lg shadow-lg backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#0066ff] dark:border-slate-400/30 dark:bg-slate-900/90',
        showScrollTop ? 'bottom-[84px]' : 'bottom-7',
      ]"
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
      class="fixed right-7 bottom-7 z-[45] grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-slate-900/20 bg-white/90 text-lg font-semibold shadow-lg backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#0066ff] hover:bg-brand hover:text-white dark:border-slate-400/30 dark:bg-slate-900/90"
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
      @click="scrollToTop"
    >
      ↑
    </button>

    <!-- Modal -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-[60] grid place-items-center bg-slate-900/45 p-5 backdrop-blur-sm dark:bg-slate-950/70"
      @click.self="showModal = false"
    >
      <div class="relative w-full max-w-[400px] rounded-xl border border-slate-900/20 bg-white p-7 dark:border-slate-400/30 dark:bg-[#0b1120]">
        <button
          type="button"
          class="absolute top-3.5 right-4 cursor-pointer border-0 bg-transparent text-2xl text-slate-500"
          aria-label="Fechar"
          @click="showModal = false"
        >
          ×
        </button>

        <div v-if="!formSent">
          <p class="mb-3 text-xs uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Acesso</p>
          <h3 class="mb-1.5 text-xl font-medium">Solicitar apresentação</h3>
          <p class="mb-5 text-sm text-slate-500 dark:text-slate-400">Deixe seus dados para agendar uma demonstração.</p>
          <form class="flex flex-col gap-3" @submit.prevent="submitForm">
            <input v-model="form.name" type="text" placeholder="Nome completo" required class="rounded-md border border-slate-900/20 bg-slate-50 px-3.5 py-3 text-sm dark:border-slate-400/30 dark:bg-slate-900" />
            <input v-model="form.whatsapp" type="tel" placeholder="WhatsApp com DDD" required class="rounded-md border border-slate-900/20 bg-slate-50 px-3.5 py-3 text-sm dark:border-slate-400/30 dark:bg-slate-900" />
            <input v-model="form.email" type="email" placeholder="E-mail corporativo" required class="rounded-md border border-slate-900/20 bg-slate-50 px-3.5 py-3 text-sm dark:border-slate-400/30 dark:bg-slate-900" />
            <button type="submit" class="w-full cursor-pointer rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white">
              Enviar
            </button>
          </form>
        </div>

        <div v-else class="py-4 text-center">
          <span class="mb-2 inline-block text-2xl text-emerald-600 dark:text-emerald-400">—</span>
          <h3 class="mb-1 text-xl font-medium">Solicitação registrada</h3>
          <p class="text-sm text-slate-500 dark:text-slate-400">Retornaremos em breve.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bg-brand {
  background: linear-gradient(120deg, #0066ff 0%, #00b8e6 55%, #00c482 100%);
}

.animate-arrive {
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

@media (prefers-reduced-motion: reduce) {
  .animate-arrive {
    animation: none;
  }
}
</style>