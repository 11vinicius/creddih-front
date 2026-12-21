<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/services/api'

interface SessionUser {
  id?: number
  name?: string
  email?: string
  roles?: string[]
}

interface ClienteResumo {
  id?: number
  nome_completo?: string
  email?: string
  cpf?: string
  telefone_1?: string | null
  selfie_cliente?: string | null
}

interface ParcelaResumo {
  id?: number
  numero_parcela?: number
  vencimento?: string
  valor?: string | number
  status?: string
  pago_em?: string | null
}

interface Emprestimo {
  id: number
  cliente_id: number
  cliente?: ClienteResumo | null
  valor_principal: string | number
  taxa_juros_mensal: string | number
  quantidade_parcelas: number
  periodicidade: string
  tipo_calculo: string
  data_contratacao: string
  primeiro_vencimento: string
  taxa_abertura: string | number
  valor_parcela: string | number
  valor_total: string | number
  status: string
  observacoes?: string | null
  created_at?: string
  parcelas?: ParcelaResumo[]
}

interface PaginatedEmprestimosResponse {
  current_page?: number
  data?: Emprestimo[]
  from?: number | null
  last_page?: number
  per_page?: number
  to?: number | null
  total?: number
}

const MAX_PAGES_FALLBACK = 20

const isAdmin = computed(() => {
  if (typeof window === 'undefined') return false

  const rawUser = sessionStorage.getItem('user') || localStorage.getItem('user')
  if (!rawUser) return false

  try {
    const parsed = JSON.parse(rawUser) as SessionUser
    return Array.isArray(parsed.roles) && parsed.roles.includes('admin')
  } catch {
    return false
  }
})

const emprestimos = ref<Emprestimo[]>([])
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const avisoBuscaLocal = ref<string | null>(null)

const search = ref('')
const statusFilter = ref('')
const periodicidadeFilter = ref('')
const currentPage = ref(1)
const perPage = ref(15)
const total = ref(0)
const lastPage = ref(1)
const fromItem = ref<number | null>(null)
const toItem = ref<number | null>(null)

const emprestimoSelecionado = ref<Emprestimo | null>(null)
let searchTimeout: ReturnType<typeof setTimeout> | null = null
let activeRequestId = 0

const storageBaseUrl = computed(() => {
  if (import.meta.env.VITE_STORAGE_URL) {
    return String(import.meta.env.VITE_STORAGE_URL).replace(/\/+$/, '')
  }
  const apiUrl = String(api.defaults.baseURL || 'http://localhost:8000/api')
  return `${apiUrl.replace(/\/api\/?$/, '')}/storage`
})

function normalizeKey(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function onlyDigits(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '')
}

function parseMoneyQuery(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.')
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isNaN(num) ? null : num
}

function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
}

function matchesSearch(emprestimo: Emprestimo, rawTerm: string): boolean {
  const term = rawTerm.trim()
  if (!term) return true

  const normTerm = normalizeKey(term)
  const digitsTerm = onlyDigits(term)
  const moneyTerm = parseMoneyQuery(term)

  const idMatch = String(emprestimo.id) === term.replace(/^#/, '')
  const clienteIdMatch = String(emprestimo.cliente_id) === term.replace(/^#/, '')
  const nomeMatch = normalizeKey(emprestimo.cliente?.nome_completo).includes(normTerm)
  const cpfMatch =
    digitsTerm.length > 0 && onlyDigits(emprestimo.cliente?.cpf).includes(digitsTerm)

  const valores = [
    emprestimo.valor_principal,
    emprestimo.valor_parcela,
    emprestimo.valor_total,
  ]

  const valorMatch = valores.some((v) => {
    const rawStr = String(v ?? '')
    const num = Number(v)
    const formatted = formatMoney(v)
    return (
      normalizeKey(formatted).includes(normTerm) ||
      rawStr.includes(term) ||
      (moneyTerm !== null && !Number.isNaN(num) && Math.abs(num - moneyTerm) < 0.005)
    )
  })

  return idMatch || clienteIdMatch || nomeMatch || cpfMatch || valorMatch
}

function matchesPeriodicidade(emprestimo: Emprestimo, filtro: string): boolean {
  if (!filtro) return true
  const alvo = normalizeKey(filtro)
  const itemPer = normalizeKey(emprestimo.periodicidade)
  if (alvo === 'diaria' || alvo === 'diario') {
    return itemPer === 'diaria' || itemPer === 'diario'
  }
  return itemPer === alvo
}

function podePagarParcela(emprestimo: Emprestimo | null | undefined): boolean {
  if (!emprestimo || !emprestimo.id) return false
  return isAdmin.value && normalizeKey(emprestimo.status) !== 'quitado'
}

function getDocumentUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return `${storageBaseUrl.value}/${path.replace(/^\/+/, '')}`
}

function formatCpf(cpf: string | null | undefined): string {
  if (!cpf) return '—'
  const digits = onlyDigits(cpf)
  if (digits.length !== 11) return cpf
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatPercent(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (Number.isNaN(num)) return `${value}%`
  return `${num.toFixed(2).replace('.', ',')}%`
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(date)
}

function formatPeriodicidade(periodicidade: string | null | undefined): string {
  if (!periodicidade) return '—'
  const map: Record<string, string> = {
    diaria: 'Diária',
    diario: 'Diária',
    semanal: 'Semanal',
    quinzenal: 'Quinzenal',
    mensal: 'Mensal',
  }
  return map[normalizeKey(periodicidade)] || periodicidade
}

function formatTipoCalculo(tipo: string | null | undefined): string {
  if (!tipo) return '—'
  const map: Record<string, string> = {
    price: 'Tabela Price',
    sac: 'SAC',
    simples: 'Juros Simples',
  }
  return map[normalizeKey(tipo)] || tipo
}

function formatStatus(status: string | null | undefined): string {
  if (!status) return '—'
  return status.replace(/_/g, ' ')
}

function statusBadgeClass(status: string | null | undefined): string {
  switch (normalizeKey(status)) {
    case 'ativo':
    case 'em_andamento':
    case 'pago':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
    case 'quitado':
    case 'atrasado':
    case 'inadimplente':
    case 'cancelado':
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
    case 'pendente':
      return 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20'
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-slate-600/20'
  }
}

function nomeCliente(emprestimo: Emprestimo | null | undefined): string {
  if (!emprestimo) return 'Cliente'
  return emprestimo.cliente?.nome_completo || `Cliente #${emprestimo.cliente_id}`
}

async function requestPage(page: number, termoBusca: string, pageSize = perPage.value) {
  const params: Record<string, string | number> = {
    page,
    per_page: pageSize,
  }
  if (termoBusca) {
    params.search = termoBusca
    params.q = termoBusca
    params.cpf = onlyDigits(termoBusca) || termoBusca
  }
  if (statusFilter.value) params.status = statusFilter.value
  if (periodicidadeFilter.value) params.periodicidade = periodicidadeFilter.value

  const { data } = await api.get<PaginatedEmprestimosResponse>('/emprestimos', { params })
  return {
    data,
    items: Array.isArray(data?.data) ? data.data.filter(Boolean) : [],
  }
}

async function fetchEmprestimos(page = currentPage.value) {
  const reqId = ++activeRequestId
  loading.value = true
  errorMessage.value = null
  avisoBuscaLocal.value = null

  try {
    const termoBusca = search.value.trim()
    const temPeriodicidade = Boolean(periodicidadeFilter.value)
    const { data, items } = await requestPage(page, termoBusca)
    if (reqId !== activeRequestId) return

    let lista = items.filter((item) => matchesPeriodicidade(item, periodicidadeFilter.value))

    const serverFiltered =
      !termoBusca ||
      (items.length > 0 && items.every((item) => matchesSearch(item, termoBusca)))

    if (termoBusca && !serverFiltered) {
      const firstPageMatches = lista.filter((item) => matchesSearch(item, termoBusca))
      const apiLastPage = Math.max(1, data?.last_page ?? 1)

      if (firstPageMatches.length > 0) {
        lista = firstPageMatches
        avisoBuscaLocal.value =
          'O servidor não filtrou a pesquisa; a mostrar correspondências da página atual.'
      } else if (apiLastPage > 1) {
        const acumulados: Emprestimo[] = []
        const pagesToScan = Math.min(apiLastPage, MAX_PAGES_FALLBACK)

        for (let p = 1; p <= pagesToScan; p++) {
          if (p === page) continue
          const res = await requestPage(p, termoBusca, 50)
          if (reqId !== activeRequestId) return
          const matches = res.items.filter(
            (item) =>
              matchesPeriodicidade(item, periodicidadeFilter.value) &&
              matchesSearch(item, termoBusca),
          )
          acumulados.push(...matches)
        }

        // lista = acumulados
        // avisoBuscaLocal.value =
        //   apiLastPage > MAX_PAGES_FALLBACK
        //     ? `Pesquisa local executada nas primeiras ${MAX_PAGES_FALLBACK} páginas (servidor ignorou o filtro).`
        //     : 'Pesquisa local executada em todas as páginas (servidor ignorou o filtro).'
      } else {
        lista = []
      }
    }

    const temFiltroLocal = temPeriodicidade || (Boolean(termoBusca) && !serverFiltered)

    emprestimos.value = lista
    currentPage.value = temFiltroLocal ? 1 : (data?.current_page ?? 1)
    lastPage.value = temFiltroLocal ? 1 : Math.max(1, data?.last_page ?? 1)
    total.value = temFiltroLocal ? lista.length : (data?.total ?? lista.length)
    fromItem.value = lista.length ? 1 : (data?.from ?? null)
    toItem.value = lista.length ? lista.length : (data?.to ?? null)
  } catch (err: any) {
    if (reqId !== activeRequestId) return
    errorMessage.value =
      err?.response?.data?.message || 'Não foi possível carregar a lista de empréstimos.'
  } finally {
    if (reqId === activeRequestId) loading.value = false
  }
}

watch(search, () => {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    currentPage.value = 1
    fetchEmprestimos(1)
  }, 350)
})

watch([statusFilter, periodicidadeFilter], () => {
  currentPage.value = 1
  fetchEmprestimos(1)
})

function goToPage(page: number) {
  if (page < 1 || page > lastPage.value || page === currentPage.value) return
  fetchEmprestimos(page)
}

function abrirDetalhes(emprestimo: Emprestimo) {
  emprestimoSelecionado.value = emprestimo
}

function fecharDetalhes() {
  emprestimoSelecionado.value = null
}

onMounted(() => {
  fetchEmprestimos(1)
})

onBeforeUnmount(() => {
  if (searchTimeout) clearTimeout(searchTimeout)
})
</script>

<template>
  <AdminLayout>
    <div class="space-y-6 p-4 sm:p-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold text-slate-900">Empréstimos</h1>
          <p class="text-sm text-slate-500">
            {{ total }} {{ total === 1 ? 'empréstimo encontrado' : 'empréstimos encontrados' }}
          </p>
        </div>
        <RouterLink
          to="/emprestimos/criar"
          class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          Novo Empréstimo
        </RouterLink>
      </div>

      <div class="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div class="sm:col-span-2">
          <label class="mb-1 block text-xs font-medium text-slate-600">Buscar</label>
          <input
            v-model="search"
            type="text"
            placeholder="ID, cliente, CPF ou valor..."
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">Periodicidade</label>
          <select
            v-model="periodicidadeFilter"
            class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Todas</option>
            <option value="diaria">Diária</option>
            <option value="semanal">Semanal</option>
            <option value="quinzenal">Quinzenal</option>
            <option value="mensal">Mensal</option>
          </select>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">Status</label>
          <select
            v-model="statusFilter"
            class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Todos</option>
            <option value="ativo">Ativo</option>
            <option value="atrasado">Atrasado</option>
            <option value="quitado">Quitado</option>
          </select>
        </div>
      </div>

      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
      >
        {{ errorMessage }}
      </div>

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="overflow-x-auto">
          <Table class="divide-y divide-slate-200 text-left text-sm">
            <TableHeader class="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <TableRow>
                <TableCell :is-header="true" class="px-4 py-3">ID</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Cliente</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Principal</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Parcelas</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Valor Total</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">1º Vencimento</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Status</TableCell>
                <TableCell :is-header="true" class="px-4 py-3 text-right">Ações</TableCell>
              </TableRow>
            </TableHeader>

            <TableBody class="divide-y divide-slate-100 bg-white">
              <TableRow v-if="loading && emprestimos.length === 0">
                <TableCell colspan="8" class="px-4 py-10 text-center text-slate-500">
                  Carregando empréstimos...
                </TableCell>
              </TableRow>

              <TableRow v-else-if="emprestimos.length === 0">
                <TableCell colspan="8" class="px-4 py-10 text-center text-slate-500">
                  Nenhum empréstimo encontrado.
                </TableCell>
              </TableRow>

              <TableRow
                v-for="(emprestimo, index) in emprestimos"
                :key="emprestimo?.id ?? `emp-${index}`"
                class="transition hover:bg-slate-50/80"
              >
                <TableCell class="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                  #{{ emprestimo.id }}
                </TableCell>

                <TableCell class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <img
                      v-if="getDocumentUrl(emprestimo.cliente?.selfie_cliente)"
                      :src="getDocumentUrl(emprestimo.cliente?.selfie_cliente)!"
                      :alt="nomeCliente(emprestimo)"
                      class="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                      loading="lazy"
                    />
                    <div
                      v-else
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
                    >
                      {{ nomeCliente(emprestimo).slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate font-medium text-slate-900">{{ nomeCliente(emprestimo) }}</p>
                      <p class="truncate text-xs text-slate-500">
                        Cliente ID #{{ emprestimo.cliente_id }}
                        <span v-if="emprestimo.cliente?.cpf"> · {{ formatCpf(emprestimo.cliente.cpf) }}</span>
                      </p>
                    </div>
                  </div>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {{ formatMoney(emprestimo.valor_principal) }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                  <span class="font-medium text-slate-900">{{ emprestimo.quantidade_parcelas }}x</span>
                  <span class="text-slate-500"> de {{ formatMoney(emprestimo.valor_parcela) }}</span>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                  {{ formatMoney(emprestimo.valor_total) }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                  {{ formatDate(emprestimo.primeiro_vencimento) }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                    :class="statusBadgeClass(emprestimo.status)"
                  >
                    {{ formatStatus(emprestimo.status) }}
                  </span>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-right">
                  <div class="inline-flex items-center gap-2">
                    <button
                      type="button"
                      class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      @click="abrirDetalhes(emprestimo)"
                    >
                      Detalhes
                    </button>

                    <RouterLink
                      v-if="podePagarParcela(emprestimo)"
                      :to="{ name: 'EditarEmprestimos', params: { id: emprestimo.id } }"
                      class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                    >
                      Pagar Parcela
                    </RouterLink>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <div class="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div>
            Mostrando
            <span class="font-semibold text-slate-900">{{ fromItem ?? 0 }}</span>
            até
            <span class="font-semibold text-slate-900">{{ toItem ?? 0 }}</span>
            de
            <span class="font-semibold text-slate-900">{{ total }}</span>
            registros
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              :disabled="currentPage <= 1 || loading"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              @click="goToPage(currentPage - 1)"
            >
              Anterior
            </button>

            <button
              v-for="page in lastPage"
              :key="page"
              type="button"
              :disabled="loading"
              class="rounded-lg border px-3 py-1.5 font-medium transition"
              :class="
                page === currentPage
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              "
              @click="goToPage(page)"
            >
              {{ page }}
            </button>

            <button
              type="button"
              :disabled="currentPage >= lastPage || loading"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              @click="goToPage(currentPage + 1)"
            >
              Próximo
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="emprestimoSelecionado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="fecharDetalhes"
      >
        <div class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">
                Empréstimo #{{ emprestimoSelecionado.id }}
              </h2>
              <p class="text-sm text-slate-500">
                {{ nomeCliente(emprestimoSelecionado) }} · Cliente #{{ emprestimoSelecionado.cliente_id }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                :class="statusBadgeClass(emprestimoSelecionado.status)"
              >
                {{ formatStatus(emprestimoSelecionado.status) }}
              </span>
              <RouterLink
                v-if="podePagarParcela(emprestimoSelecionado)"
                :to="{ name: 'EditarEmprestimos', params: { id: emprestimoSelecionado.id } }"
                class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                @click="fecharDetalhes"
              >
                Pagar Parcela
              </RouterLink>
              <button
                type="button"
                class="rounded-lg px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                @click="fecharDetalhes"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="mt-5 grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
            <div class="space-y-2">
              <h3 class="font-semibold text-slate-900">Valores e Taxas</h3>
              <p><span class="text-slate-500">Valor Principal:</span> {{ formatMoney(emprestimoSelecionado.valor_principal) }}</p>
              <p><span class="text-slate-500">Taxa de Juros Mensal:</span> {{ formatPercent(emprestimoSelecionado.taxa_juros_mensal) }}</p>
              <p><span class="text-slate-500">Taxa de Abertura:</span> {{ formatMoney(emprestimoSelecionado.taxa_abertura) }}</p>
              <p><span class="text-slate-500">Valor da Parcela:</span> {{ formatMoney(emprestimoSelecionado.valor_parcela) }}</p>
              <p><span class="text-slate-500">Valor Total:</span> <strong class="text-slate-900">{{ formatMoney(emprestimoSelecionado.valor_total) }}</strong></p>
            </div>

            <div class="space-y-2">
              <h3 class="font-semibold text-slate-900">Condições e Datas</h3>
              <p><span class="text-slate-500">Quantidade de Parcelas:</span> {{ emprestimoSelecionado.quantidade_parcelas }}x</p>
              <p><span class="text-slate-500">Periodicidade:</span> {{ formatPeriodicidade(emprestimoSelecionado.periodicidade) }}</p>
              <p><span class="text-slate-500">Tipo de Cálculo:</span> {{ formatTipoCalculo(emprestimoSelecionado.tipo_calculo) }}</p>
              <p><span class="text-slate-500">Data de Contratação:</span> {{ formatDate(emprestimoSelecionado.data_contratacao) }}</p>
              <p><span class="text-slate-500">Primeiro Vencimento:</span> {{ formatDate(emprestimoSelecionado.primeiro_vencimento) }}</p>
            </div>
          </div>

          <div
            v-if="emprestimoSelecionado.parcelas && emprestimoSelecionado.parcelas.length > 0"
            class="mt-6"
          >
            <h3 class="mb-3 text-sm font-semibold text-slate-900">Parcelas</h3>
            <div class="overflow-hidden rounded-lg border border-slate-200">
              <table class="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead class="bg-slate-50 font-semibold uppercase text-slate-600">
                  <tr>
                    <th class="px-3 py-2">#</th>
                    <th class="px-3 py-2">Vencimento</th>
                    <th class="px-3 py-2">Valor</th>
                    <th class="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 bg-white">
                  <tr v-for="(parcela, idx) in emprestimoSelecionado.parcelas" :key="parcela.id ?? idx">
                    <td class="px-3 py-2 font-mono">{{ parcela.numero_parcela ?? idx + 1 }}</td>
                    <td class="px-3 py-2">{{ formatDate(parcela.vencimento) }}</td>
                    <td class="px-3 py-2 font-medium">{{ formatMoney(parcela.valor) }}</td>
                    <td class="px-3 py-2">
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 font-medium capitalize"
                        :class="statusBadgeClass(parcela.status || '')"
                      >
                        {{ formatStatus(parcela.status) }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <p
            v-if="emprestimoSelecionado.observacoes"
            class="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"
          >
            <strong class="text-slate-800">Observações:</strong> {{ emprestimoSelecionado.observacoes }}
          </p>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>