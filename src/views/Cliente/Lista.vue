<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/services/api'

interface SessionUser {
  id?: number
  name?: string
  email?: string
  roles?: string[]
}

interface Localizacao {
  nome: string
  link_maps: string
}

interface Cliente {
  id: number
  status: string
  nome_completo: string
  tipo_documento: string | null
  cpf: string
  empresa_razao_social: string | null
  cnpj_empresa: string | null
  inscricao_estadual: string | null
  cep_empresa: string | null
  telefone_empresa: string | null
  email_empresa: string | null
  endereco_empresa: string | null
  convenio: string | null

  telefone_1_ddi: string | null
  telefone_1: string | null
  telefone_1_quem: string | null
  telefone_2_ddi: string | null
  telefone_2: string | null
  telefone_2_quem: string | null
  telefone_3_ddi: string | null
  telefone_3: string | null
  telefone_3_quem: string | null
  telefone_4_ddi: string | null
  telefone_4: string | null
  telefone_4_quem: string | null
  telefone_5_ddi: string | null
  telefone_5: string | null
  telefone_5_quem: string | null

  cep: string | null
  estado: string | null
  cidade: string | null
  endereco: string | null

  localizacoes: Localizacao[] | null
  created_at: string
}

interface PaginatedClientesResponse {
  current_page: number
  data: Cliente[]
  from: number | null
  last_page: number
  per_page: number
  to: number | null
  total: number
}

const SENTINEL_TODOS = '__all__'

const statusFilterOptions = [
  { value: SENTINEL_TODOS, label: 'Todos' },
  { value: 'ativo', label: 'Ativo' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'bloqueado', label: 'Bloqueado' },
]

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

const clientes = ref<Cliente[]>([])
const loading = ref(false)
const errorMessage = ref<string | null>(null)

const search = ref('')
const statusFilter = ref('')
const currentPage = ref(1)
const perPage = ref(15)
const total = ref(0)
const lastPage = ref(1)
const fromItem = ref<number | null>(null)
const toItem = ref<number | null>(null)

const statusFilterModel = computed({
  get: () => statusFilter.value || SENTINEL_TODOS,
  set: (val: string) => {
    statusFilter.value = val === SENTINEL_TODOS ? '' : val
  },
})

const clienteSelecionado = ref<Cliente | null>(null)
let abortController: AbortController | null = null

function onlyDigits(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '')
}

function normalizeText(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function formatCpf(cpf: string | null): string {
  if (!cpf) return '—'
  const digits = onlyDigits(cpf)
  if (digits.length !== 11) return cpf
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatCnpj(cnpj: string | null): string {
  if (!cnpj) return '—'
  const digits = onlyDigits(cnpj)
  if (digits.length !== 14) return cnpj
  return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
}

function formatPhone(phone: string | null): string {
  if (!phone) return '—'
  const digits = onlyDigits(phone)
  if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return phone
}

function listarContatos(cliente: Cliente) {
  const itens = []
  for (let i = 1; i <= 5; i++) {
    const tel = cliente[`telefone_${i}` as keyof Cliente] as string | null
    if (!tel) continue
    const ddi = (cliente[`telefone_${i}_ddi` as keyof Cliente] as string | null) || '+55'
    const quem = cliente[`telefone_${i}_quem` as keyof Cliente] as string | null
    itens.push({
      ordem: i,
      ddi,
      numero: formatPhone(tel),
      quem: quem || '—',
    })
  }
  return itens
}

function primeiraLocalizacao(cliente: Cliente): Localizacao | null {
  const lista = cliente.localizacoes
  if (!Array.isArray(lista)) return null
  const encontrada = lista.find((loc) => loc && typeof loc.link_maps === 'string' && loc.link_maps.trim().length > 0)
  return encontrada ?? null
}

function statusBadgeClass(status: string): string {
  switch (status?.toLowerCase()) {
    case 'ativo':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
    case 'inativo':
    case 'bloqueado':
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-slate-600/20'
  }
}

function matchesCliente(cliente: Cliente, rawSearch: string, status: string): boolean {
  if (status && normalizeText(cliente.status) !== normalizeText(status)) {
    return false
  }

  const query = normalizeText(rawSearch)
  if (!query) return true

  const queryDigits = onlyDigits(rawSearch)
  const nome = normalizeText(cliente.nome_completo)
  const empresa = normalizeText(cliente.empresa_razao_social)
  const email = normalizeText(cliente.email_empresa)
  const cidade = normalizeText(cliente.cidade)
  const cpfDigits = onlyDigits(cliente.cpf)
  const cnpjDigits = onlyDigits(cliente.cnpj_empresa)

  const matchText =
    nome.includes(query) ||
    empresa.includes(query) ||
    email.includes(query) ||
    cidade.includes(query)
  const matchDoc =
    queryDigits.length > 0 &&
    (cpfDigits.includes(queryDigits) || cnpjDigits.includes(queryDigits))

  return matchText || matchDoc
}

async function fetchClientes(page = currentPage.value) {
  abortController?.abort()
  abortController = new AbortController()

  loading.value = true
  errorMessage.value = null

  try {
    const rawSearch = search.value.trim()
    const hasActiveFilter = Boolean(rawSearch || statusFilter.value)

    const params: Record<string, string | number> = {
      page,
      per_page: hasActiveFilter ? 500 : perPage.value,
    }

    if (rawSearch) {
      params.busca = rawSearch
    }

    if (statusFilter.value) {
      params.status = statusFilter.value
    }

    const { data } = await api.get<PaginatedClientesResponse | Cliente[]>('/clientes', {
      params,
      signal: abortController.signal,
    })

    const rawList = Array.isArray(data) ? data : (data.data ?? [])
    const filteredList = hasActiveFilter
      ? rawList.filter((cliente) => matchesCliente(cliente, rawSearch, statusFilter.value))
      : rawList

    clientes.value = filteredList

    if (Array.isArray(data) || hasActiveFilter) {
      currentPage.value = 1
      lastPage.value = 1
      total.value = filteredList.length
      fromItem.value = filteredList.length ? 1 : null
      toItem.value = filteredList.length ? filteredList.length : null
    } else {
      currentPage.value = data.current_page ?? 1
      lastPage.value = data.last_page ?? 1
      total.value = data.total ?? filteredList.length
      fromItem.value = data.from ?? (filteredList.length ? 1 : null)
      toItem.value = data.to ?? (filteredList.length ? filteredList.length : null)
    }
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return
    errorMessage.value =
      err?.response?.data?.message || 'Não foi possível carregar a lista de clientes.'
  } finally {
    loading.value = false
  }
}

function dispararBusca() {
  currentPage.value = 1
  fetchClientes(1)
}

function goToPage(page: number) {
  if (page < 1 || page > lastPage.value || page === currentPage.value) return
  fetchClientes(page)
}

function abrirDetalhes(cliente: Cliente) {
  clienteSelecionado.value = cliente
}

function fecharDetalhes() {
  clienteSelecionado.value = null
}

onMounted(() => {
  fetchClientes(1)
})

onBeforeUnmount(() => {
  abortController?.abort()
})
</script>

<template>
  <AdminLayout>
    <div class="space-y-6 p-4 sm:p-6">
      <!-- Cabeçalho -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold text-slate-900">Clientes</h1>
          <p class="text-sm text-slate-500">
            {{ total }} {{ total === 1 ? 'cliente encontrado' : 'clientes encontrados' }}
          </p>
        </div>
        <RouterLink
          to="/cliente/criar"
          title="Cadastrar"
          aria-label="Cadastrar"
          class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          Novo Cliente
        </RouterLink>
      </div>

      <!-- Filtros -->
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="min-w-0 flex-1">
            <label class="mb-1 block text-xs font-medium text-slate-600">Buscar</label>
            <Input
              v-model="search"
              type="text"
              placeholder="Nome, empresa, CPF, CNPJ, e-mail ou cidade..."
              @keydown.enter.prevent="dispararBusca"
            />
          </div>

          <div class="w-full shrink-0 sm:w-48">
            <label class="mb-1 block text-xs font-medium text-slate-600">Status</label>
            <Select v-model="statusFilterModel">
              <SelectTrigger class="w-full h-10 bg-white cursor-pointer">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="item in statusFilterOptions"
                    :key="item.value"
                    :value="item.value"
                  >
                    {{ item.label }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <button
            type="button"
            :disabled="loading"
            :title="loading ? 'Buscando...' : 'Buscar'"
            :aria-label="loading ? 'Buscando...' : 'Buscar'"
            class="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 sm:w-auto"
            @click="dispararBusca"
          >
            <Icon
              v-if="loading"
              icon="lucide:loader-2"
              class="hidden h-4 w-4 animate-spin sm:block"
            />
            <Icon
              v-else
              icon="lucide:search"
              class="hidden h-4 w-4 sm:block"
            />
            <span class="sm:hidden">{{ loading ? 'Buscando...' : 'Buscar' }}</span>
          </button>
        </div>
      </div>

      <!-- Erro -->
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
      >
        {{ errorMessage }}
      </div>

      <!-- Mobile: Cards separados -->
      <div class="space-y-3 md:hidden">
        <div
          v-if="loading && clientes.length === 0"
          class="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm"
        >
          Carregando clientes...
        </div>

        <div
          v-else-if="clientes.length === 0"
          class="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm"
        >
          Nenhum cliente encontrado.
        </div>

        <div
          v-for="cliente in clientes"
          :key="`m-${cliente.id}`"
          class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
              >
                {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-slate-900">
                  {{ cliente.nome_completo }}
                </p>
                <p class="truncate text-xs text-slate-500">
                  #{{ cliente.id }} · {{ cliente.empresa_razao_social || cliente.email_empresa || '—' }}
                </p>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
              :class="statusBadgeClass(cliente.status)"
            >
              {{ cliente.status }}
            </span>
          </div>

          <div class="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
            <div class="flex justify-between gap-2">
              <span class="text-slate-500">CPF</span>
              <span class="font-mono font-medium text-slate-800">{{ formatCpf(cliente.cpf) }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-slate-500">Telefone</span>
              <span class="font-medium text-slate-800">{{ formatPhone(cliente.telefone_1) }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-slate-500">Cidade/UF</span>
              <span class="font-medium text-slate-800">
                {{ cliente.cidade || '—' }}<span v-if="cliente.estado">/{{ cliente.estado }}</span>
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-slate-500">Convênio</span>
              <span class="font-medium text-slate-800">{{ cliente.convenio || '—' }}</span>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <a
              v-if="primeiraLocalizacao(cliente)"
              :href="primeiraLocalizacao(cliente)!.link_maps"
              target="_blank"
              rel="noopener noreferrer"
              :title="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
              :aria-label="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
              class="flex w-full items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
            >
              Mapa
            </a>

            <button
              type="button"
              title="Detalhes"
              aria-label="Detalhes"
              class="flex w-full items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              @click="abrirDetalhes(cliente)"
            >
              Detalhes
            </button>

            <RouterLink
              v-if="isAdmin"
              :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
              title="Editar"
              aria-label="Editar"
              class="flex w-full items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              Editar
            </RouterLink>
          </div>
        </div>
      </div>

      <!-- Desktop + Paginação -->
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="hidden overflow-x-auto md:block">
          <Table class="divide-y divide-slate-200 text-left text-sm">
            <TableHeader class="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <TableRow>
                <TableCell :is-header="true" class="px-4 py-3">ID</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Cliente</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">CPF</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Telefone</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Cidade/UF</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Convênio</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Status</TableCell>
                <TableCell :is-header="true" class="px-4 py-3 text-right">Ações</TableCell>
              </TableRow>
            </TableHeader>

            <TableBody class="divide-y divide-slate-100 bg-white">
              <TableRow v-if="loading && clientes.length === 0">
                <TableCell colspan="8" class="px-4 py-10 text-center text-slate-500">
                  Carregando clientes...
                </TableCell>
              </TableRow>

              <TableRow v-else-if="clientes.length === 0">
                <TableCell colspan="8" class="px-4 py-10 text-center text-slate-500">
                  Nenhum cliente encontrado.
                </TableCell>
              </TableRow>

              <TableRow
                v-for="cliente in clientes"
                :key="cliente.id"
                class="transition hover:bg-slate-50/80"
              >
                <TableCell class="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                  #{{ cliente.id }}
                </TableCell>

                <TableCell class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <div
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
                    >
                      {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate font-medium text-slate-900">{{ cliente.nome_completo }}</p>
                      <p class="truncate text-xs text-slate-500">
                        {{ cliente.empresa_razao_social || cliente.email_empresa || '—' }}
                      </p>
                    </div>
                  </div>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                  {{ formatCpf(cliente.cpf) }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                  {{ formatPhone(cliente.telefone_1) }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                  {{ cliente.cidade || '—' }}<span v-if="cliente.estado">/{{ cliente.estado }}</span>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                  {{ cliente.convenio || '—' }}
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                    :class="statusBadgeClass(cliente.status)"
                  >
                    {{ cliente.status }}
                  </span>
                </TableCell>

                <TableCell class="whitespace-nowrap px-4 py-3 text-right">
                  <div class="inline-flex items-center gap-1.5">
                    <a
                      v-if="primeiraLocalizacao(cliente)"
                      :href="primeiraLocalizacao(cliente)!.link_maps"
                      target="_blank"
                      rel="noopener noreferrer"
                      :title="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
                      :aria-label="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
                      class="inline-flex items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100"
                    >
                      <Icon icon="lucide:map-pin" class="h-4 w-4" />
                    </a>

                    <button
                      type="button"
                      title="Detalhes"
                      aria-label="Detalhes"
                      class="inline-flex items-center justify-center rounded-lg border border-slate-300 p-2 text-slate-700 transition hover:bg-slate-100"
                      @click="abrirDetalhes(cliente)"
                    >
                      <Icon icon="lucide:eye" class="h-4 w-4" />
                    </button>

                    <RouterLink
                      v-if="isAdmin"
                      :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
                      title="Editar"
                      aria-label="Editar"
                      class="inline-flex items-center justify-center rounded-lg bg-slate-900 p-2 text-white transition hover:bg-slate-800"
                    >
                      <Icon icon="lucide:pencil" class="h-4 w-4" />
                    </RouterLink>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <!-- Paginação -->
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

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              :disabled="currentPage <= 1 || loading"
              title="Anterior"
              aria-label="Anterior"
              class="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              @click="goToPage(currentPage - 1)"
            >
              <Icon icon="lucide:chevron-left" class="h-4 w-4" />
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
              title="Próximo"
              aria-label="Próximo"
              class="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              @click="goToPage(currentPage + 1)"
            >
              <Icon icon="lucide:chevron-right" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Modal de Detalhes -->
      <div
        v-if="clienteSelecionado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharDetalhes"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none bg-white shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl">
          <div class="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
            <div class="min-w-0 flex-1">
              <h2 class="truncate text-lg font-semibold text-slate-900">
                {{ clienteSelecionado.nome_completo }}
              </h2>
              <p class="text-sm text-slate-500">
                {{ clienteSelecionado.tipo_documento || 'CPF' }}: {{ formatCpf(clienteSelecionado.cpf) }}
                <span v-if="clienteSelecionado.convenio"> · {{ clienteSelecionado.convenio }}</span>
              </p>
            </div>
            <button
              type="button"
              title="Fechar detalhes"
              aria-label="Fechar detalhes"
              class="inline-flex shrink-0 items-center justify-center rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              @click="fecharDetalhes"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </button>
          </div>

          <div class="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div class="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
              <div class="space-y-2">
                <h3 class="font-semibold text-slate-900">Empresa</h3>
                <p><span class="text-slate-500">Razão Social:</span> {{ clienteSelecionado.empresa_razao_social || '—' }}</p>
                <p><span class="text-slate-500">CNPJ:</span> {{ formatCnpj(clienteSelecionado.cnpj_empresa) }}</p>
                <p><span class="text-slate-500">Inscrição Estadual:</span> {{ clienteSelecionado.inscricao_estadual || '—' }}</p>
                <p><span class="text-slate-500">Telefone:</span> {{ formatPhone(clienteSelecionado.telefone_empresa) }}</p>
                <p><span class="text-slate-500">E-mail:</span> {{ clienteSelecionado.email_empresa || '—' }}</p>
                <p><span class="text-slate-500">CEP / Endereço:</span> {{ clienteSelecionado.cep_empresa || '—' }} · {{ clienteSelecionado.endereco_empresa || '—' }}</p>
              </div>

              <div class="space-y-2">
                <h3 class="font-semibold text-slate-900">Endereço</h3>
                <p>{{ clienteSelecionado.endereco || '—' }}</p>
                <p>{{ clienteSelecionado.cidade || '—' }} / {{ clienteSelecionado.estado || '—' }} · CEP {{ clienteSelecionado.cep || '—' }}</p>
              </div>
            </div>

            <div class="mt-6">
              <h3 class="mb-2 text-sm font-semibold text-slate-900">Contatos</h3>
              <div class="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div
                  v-for="contato in listarContatos(clienteSelecionado)"
                  :key="`c-${contato.ordem}`"
                  class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p class="font-medium text-slate-900">
                    Telefone {{ contato.ordem }}: {{ contato.ddi }} {{ contato.numero }}
                  </p>
                  <p class="text-xs text-slate-500">Quem é: {{ contato.quem }}</p>
                </div>
                <p v-if="listarContatos(clienteSelecionado).length === 0" class="text-xs text-slate-500">
                  Nenhum contato cadastrado.
                </p>
              </div>
            </div>

            <div class="mt-6">
              <h3 class="mb-2 text-sm font-semibold text-slate-900">Localizações</h3>
              <div class="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <a
                  v-for="(loc, idx) in (clienteSelecionado.localizacoes || []).filter((l) => l && (l.nome || l.link_maps))"
                  :key="`mloc-${idx}`"
                  :href="loc.link_maps"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="rounded-lg border border-slate-200 bg-slate-50 p-3 hover:border-slate-400"
                >
                  <p class="font-medium text-slate-900">{{ loc.nome || `Localização ${idx + 1}` }}</p>
                  <p class="mt-1 inline-flex items-center gap-1 truncate text-xs text-blue-600 underline">
                    <Icon icon="lucide:external-link" class="h-3.5 w-3.5 shrink-0" />
                    Abrir no Google Maps
                  </p>
                </a>
                <p
                  v-if="!(clienteSelecionado.localizacoes || []).some((l) => l && (l.nome || l.link_maps))"
                  class="text-xs text-slate-500"
                >
                  Nenhuma localização cadastrada.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>