<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ApexOptions } from 'apexcharts'
import VueApexCharts from 'vue3-apexcharts'
import { api } from '@/services/api'
import { useTheme } from '@/composables/useTheme'
import MetricCardRaw from '@/components/main/dashboard/ecommerce/metrics/MetricCard.vue'
import CardHeaderRaw from '@/components/main/dashboard/ecommerce/statistics-chart/CardHeader.vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'

const MetricCard = MetricCardRaw as any
const CardHeader = CardHeaderRaw as any

type StatisticTab = 'overview' | 'sales' | 'revenue'

interface MetricCardApi {
  valor: number
  variacao_percentual: number
  tendencia: 'up' | 'down'
}

interface DashboardSeriePoint {
  data: string
  label: string
  valor: number
  emprestimos_quantidade: number
  emprestimos_volume: number
  receita: number
}

interface ResumoFinanceiro {
  total_investido: number
  total_recebido: number
  total_lucro: number
}

interface DashboardResponse {
  periodo: {
    data_inicio: string
    data_fim: string
    label: string
  }
  cards: {
    baixas_pendentes: MetricCardApi
    clientes_cadastrados: MetricCardApi
  }
  meta_a_bater: {
    percentual: number
    meta: number
    receita: number
    hoje: number
  }
  resumo_financeiro?: ResumoFinanceiro
  estatisticas: {
    aba: 'visao_geral' | 'emprestimos_realizados' | 'receita'
    series: DashboardSeriePoint[]
  }
}

interface TooltipSeriesItem {
  name?: string
}

const { isDarkMode } = useTheme()

const getStoredUserName = () => {
  const raw =
    localStorage.getItem('user') ?? sessionStorage.getItem('user') ?? ''
  if (!raw) return 'Usuário'

  try {
    const parsed = JSON.parse(raw)
    return parsed?.name || parsed?.nome || parsed?.email || 'Usuário'
  } catch {
    return 'Usuário'
  }
}

const userName = ref(getStoredUserName())

const dashboard = ref<DashboardResponse | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const selectedTab = ref<StatisticTab>('overview')
const dateRange = ref<{ inicio?: string; fim?: string }>({})

const tabToApiMap: Record<StatisticTab, 'visao_geral' | 'emprestimos_realizados' | 'receita'> = {
  overview: 'visao_geral',
  sales: 'emprestimos_realizados',
  revenue: 'receita',
}

const toIsoDate = (date: Date) => date.toISOString().slice(0, 10)

const formatCount = (value?: number) => {
  if (loading.value && !dashboard.value) return '...'
  return (value ?? 0).toLocaleString('pt-PT')
}

const formatPercent = (value?: number) => `${(value ?? 0).toFixed(2)}%`

const formatCurrencyExactBRL = (value?: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value ?? 0)

const resumoFinanceiro = computed<ResumoFinanceiro>(() => {
  if (dashboard.value?.resumo_financeiro) {
    return dashboard.value.resumo_financeiro
  }

  return {
    total_investido: 37000,
    total_recebido: 21734.43,
    total_lucro: -15265.57,
  }
})

async function fetchDashboard() {
  loading.value = true
  error.value = null

  try {
    const params: Record<string, string> = {
      aba: tabToApiMap[selectedTab.value],
    }
    if (dateRange.value.inicio) params.data_inicio = dateRange.value.inicio
    if (dateRange.value.fim) params.data_fim = dateRange.value.fim

    const { data } = await api.get<DashboardResponse>('/dashboard', { params })
    dashboard.value = data
  } catch (err: any) {
    error.value =
      err?.response?.data?.message ||
      (err instanceof Error ? err.message : 'Erro inesperado')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  userName.value = getStoredUserName()
  fetchDashboard()
})

const handleTabChange = (tab: StatisticTab) => {
  selectedTab.value = tab
  fetchDashboard()
}

const handleDateRangeChange = ([start, end]: [Date, Date]) => {
  dateRange.value = {
    inicio: toIsoDate(start),
    fim: toIsoDate(end),
  }
  fetchDashboard()
}

const seriesPontos = computed(() => dashboard.value?.estatisticas.series ?? [])
const categories = computed(() => seriesPontos.value.map((p) => p.label))

const chartSeries = computed(() => {
  const pontos = seriesPontos.value

  if (selectedTab.value === 'sales') {
    return [{ name: 'Empréstimos Realizados', data: pontos.map((p) => p.emprestimos_quantidade) }]
  }

  if (selectedTab.value === 'revenue') {
    return [{ name: 'Receita', data: pontos.map((p) => p.receita) }]
  }

  return [
    { name: 'Empréstimos (R$)', data: pontos.map((p) => p.emprestimos_volume) },
    { name: 'Receita (R$)', data: pontos.map((p) => p.receita) },
  ]
})

const chartColors = computed(() => {
  if (selectedTab.value === 'sales') return ['#465FFF']
  if (selectedTab.value === 'revenue') return ['#9CB9FF']
  return ['#465FFF', '#9CB9FF']
})

const chartOptions = computed<ApexOptions>(() => ({
  legend: { show: false },
  colors: chartColors.value,
  chart: {
    fontFamily: 'Outfit, sans-serif',
    height: 310,
    type: 'area',
    toolbar: { show: false },
  },
  stroke: {
    curve: 'straight',
    width: selectedTab.value === 'overview' ? [2, 2] : [2],
  },
  fill: {
    type: 'gradient',
    gradient: { opacityFrom: 0.55, opacityTo: 0 },
  },
  markers: {
    size: 0,
    strokeColors: '#fff',
    strokeWidth: 2,
    hover: { size: 6 },
  },
  grid: {
    borderColor: isDarkMode.value ? '#1E2640' : '#F3F4F6',
    strokeDashArray: 0,
    xaxis: { lines: { show: false } },
    yaxis: { lines: { show: true } },
  },
  dataLabels: { enabled: false },
  tooltip: {
    enabled: true,
    shared: true,
    intersect: false,
    custom: ({
      series: values,
      dataPointIndex,
      w,
    }: {
      series: number[][]
      dataPointIndex: number
      w: any
    }) => {
      const category =
        w.globals?.categoryLabels?.[dataPointIndex] ??
        w.config.xaxis?.categories?.[dataPointIndex] ??
        ''
      const tooltipColors = w.config.colors ?? ['#465FFF']
      const seriesList = (w.config.series as unknown as TooltipSeriesItem[]) ?? []

      const rows = seriesList
        .map((s, idx) => {
          const val = values[idx]?.[dataPointIndex]
          const color = tooltipColors[idx] ?? '#465FFF'
          const formattedVal = typeof val === 'number' ? val.toLocaleString('pt-PT') : (val ?? '')
          return `
            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1.5">
                <span class="size-1.5 rounded-full shrink-0" style="background-color: ${color}"></span>
                <span class="w-24 text-xs text-gray-800 dark:text-white/90">${s.name ?? ''}</span>
                <span class="text-xs font-medium text-gray-400 dark:text-gray-500">:</span>
              </div>
              <span class="text-xs font-medium text-gray-800 dark:text-white/90">${formattedVal}</span>
            </div>
          `
        })
        .join('')

      return `
        <div class="min-w-36 p-2">
          <p class="mb-1 text-[10px] leading-4 text-gray-500 dark:text-gray-400">${category}</p>
          <div class="flex flex-col gap-1">${rows}</div>
        </div>
      `
    },
  },
  xaxis: {
    type: 'category',
    categories: categories.value,
    axisBorder: { show: false },
    axisTicks: { show: false },
    tooltip: { enabled: false },
    labels: {
      style: {
        fontSize: '12px',
        fontFamily: 'Outfit, sans-serif',
        colors: isDarkMode.value ? '#94A3B8' : '#6B7280',
      },
    },
  },
  yaxis: {
    labels: {
      style: {
        fontSize: '12px',
        fontFamily: 'Outfit, sans-serif',
        colors: isDarkMode.value ? '#94A3B8' : '#6B7280',
      },
    },
  },
}))
</script>

<template>
  <AdminLayout>
    <div class="space-y-6">
      <div
        class="flex flex-col gap-1 rounded-2xl border border-gray-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800 dark:bg-white/3"
      >
        <div>
          <h1 class="text-lg font-semibold text-gray-900 dark:text-white">
            Bem-vindo, {{ userName }}
          </h1>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ dashboard?.periodo?.label ?? 'Resumo geral do painel' }}
          </p>
        </div>
      </div>

      <!-- Botões de ação rápida -->
      <div class="flex flex-wrap gap-3">
        <router-link
          :to="{ name: 'CadastrosUsuarios' }"
          class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" y1="8" x2="19" y2="14" />
            <line x1="22" y1="11" x2="16" y2="11" />
          </svg>
          Cadastrar Cliente
        </router-link>

        <router-link
          :to="{ name: 'CadastrosEmprestimos' }"
          class="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
          Cadastrar Empréstimo
        </router-link>
      </div>

      <div
        v-if="error"
        class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
      >
        {{ error }}
      </div>

      <!-- Linha superior: Baixas, Clientes e Resumo Financeiro na mesma linha -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12 xl:gap-6 items-stretch">
        <div class="xl:col-span-3">
          <MetricCard
            class="h-full"
            title="Baixas Pendentes"
            :value="formatCount(dashboard?.cards.baixas_pendentes.valor)"
            :change="formatPercent(dashboard?.cards.baixas_pendentes.variacao_percentual)"
            :direction="dashboard?.cards.baixas_pendentes.tendencia ?? 'up'"
          >
            <template #icon>
              <svg
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="6" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </template>
          </MetricCard>
        </div>

        <div class="xl:col-span-3">
          <MetricCard
            class="h-full"
            title="Clientes Cadastrados"
            :value="formatCount(dashboard?.cards.clientes_cadastrados.valor)"
            :change="formatPercent(dashboard?.cards.clientes_cadastrados.variacao_percentual)"
            :direction="dashboard?.cards.clientes_cadastrados.tendencia ?? 'up'"
          >
            <template #icon>
              <svg
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </template>
          </MetricCard>
        </div>

        <div class="md:col-span-2 xl:col-span-6">
          <div
            class="flex h-full flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/3"
          >
            <div class="mb-3 flex items-center justify-between">
              <h2 class="text-sm font-semibold text-gray-800 dark:text-white/90">
                Resumo Financeiro
              </h2>
              <span class="text-xs text-gray-500 dark:text-gray-400">Carteira</span>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-gray-100 bg-gray-50 p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                <p class="text-xs text-gray-500 dark:text-gray-400">Total Investido</p>
                <p class="mt-1 text-base font-semibold text-gray-900 dark:text-white">
                  {{ formatCurrencyExactBRL(resumoFinanceiro.total_investido) }}
                </p>
              </div>

              <div class="rounded-xl border border-gray-100 bg-gray-50 p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                <p class="text-xs text-gray-500 dark:text-gray-400">Total Recebido</p>
                <p class="mt-1 text-base font-semibold text-gray-900 dark:text-white">
                  {{ formatCurrencyExactBRL(resumoFinanceiro.total_recebido) }}
                </p>
              </div>

              <div class="rounded-xl border border-gray-100 bg-gray-50 p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                <p class="text-xs text-gray-500 dark:text-gray-400">Lucro</p>
                <p
                  class="mt-1 text-base font-semibold"
                  :class="
                    resumoFinanceiro.total_lucro >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  "
                >
                  {{ formatCurrencyExactBRL(resumoFinanceiro.total_lucro) }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Gráfico -->
      <div
        class="rounded-2xl border border-gray-200 bg-white px-5 pt-5 pb-5 sm:px-6 sm:pt-6 dark:border-gray-800 dark:bg-white/3"
      >
        <CardHeader
          :selected-tab="selectedTab"
          @tab-change="handleTabChange"
          @date-range-change="handleDateRangeChange"
        />

        <div class="custom-scrollbar max-w-full overflow-x-auto">
          <div class="min-w-250 xl:min-w-full">
            <VueApexCharts
              type="area"
              :height="310"
              :options="chartOptions"
              :series="chartSeries"
            />
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>