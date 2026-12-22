<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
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

interface Cliente {
  id: number
  nome_completo: string
  email: string
  cpf: string
  rg: string | null
  data_emissao_rg: string | null
  orgao_expedidor: string | null
  sexo: string | null
  estado_civil: string | null
  data_nascimento: string | null
  telefone_1: string | null
  telefone_2: string | null
  telefone_3: string | null
  cep: string | null
  endereco: string | null
  cidade: string | null
  estado: string | null
  nome_pai: string | null
  telefone_pai: string | null
  nome_mae: string | null
  telefone_mae: string | null
  nome_conjuge: string | null
  telefone_conjuge: string | null
  endereco_residencial: string | null
  nome_referencia_1: string | null
  telefone_referencia_1: string | null
  nome_referencia_2: string | null
  telefone_referencia_2: string | null
  status: string
  selfie_cliente: string | null
  documento_frente: string | null
  documento_verso: string | null
  comprovante_endereco: string | null
  documento_adicional: string | null
  profissao: string | null
  renda_mensal: string | number | null
  renda_extra: string | number | null
  tipo_fonte_pagadora: string | null
  nome_empregador: string | null
  cnpj_empregador: string | null
  tempo_servico: string | null
  endereco_empregador: string | null
  cidade_empregador: string | null
  estado_empregador: string | null
  observacoes_gerais: string | null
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

const clienteSelecionado = ref<Cliente | null>(null)
let abortController: AbortController | null = null

const storageBaseUrl = computed(() => {
  if (import.meta.env.VITE_STORAGE_URL) {
    return String(import.meta.env.VITE_STORAGE_URL).replace(/\/+$/, '')
  }
  const apiUrl = String(api.defaults.baseURL || 'http://localhost:8000/api')
  return `${apiUrl.replace(/\/api\/?$/, '')}/storage`
})

function getDocumentUrl(path: string | null): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return `${storageBaseUrl.value}/${path.replace(/^\/+/, '')}`
}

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

function formatPhone(phone: string | null): string {
  if (!phone) return '—'
  const digits = onlyDigits(phone)
  if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return phone
}

function formatMoney(value: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(date)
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
  const email = normalizeText(cliente.email)
  const cidade = normalizeText(cliente.cidade)
  const cpfDigits = onlyDigits(cliente.cpf)

  const matchText = nome.includes(query) || email.includes(query) || cidade.includes(query)
  const matchCpf = queryDigits.length > 0 && cpfDigits.includes(queryDigits)

  return matchText || matchCpf
}

async function fetchClientes(page = currentPage.value) {
  abortController?.abort()
  abortController = new AbortController()

  loading.value = true
  errorMessage.value = null

  try {
    const rawSearch = search.value.trim()
    const digitsOnly = onlyDigits(rawSearch)
    const hasActiveFilter = Boolean(rawSearch || statusFilter.value)

    const params: Record<string, string | number> = {
      page,
      per_page: hasActiveFilter ? 500 : perPage.value,
    }

    if (rawSearch) {
      params.search = rawSearch
      params.q = rawSearch
      if (digitsOnly.length >= 1) {
        params.cpf = digitsOnly
      }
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
          class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          Cadastrar
        </RouterLink>
      </div>

      <!-- Filtros -->
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="min-w-0 flex-1">
            <label class="mb-1 block text-xs font-medium text-slate-600">Buscar</label>
            <input
              v-model="search"
              type="text"
              placeholder="Nome, e-mail, CPF ou cidade..."
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              @keydown.enter.prevent="dispararBusca"
            />
          </div>

          <div class="w-full sm:w-48 shrink-0">
            <label class="mb-1 block text-xs font-medium text-slate-600">Status</label>
            <select
              v-model="statusFilter"
              class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Todos</option>
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo</option>
              <option value="bloqueado">Bloqueado</option>
            </select>
          </div>

          <button
            type="button"
            :disabled="loading"
            class="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
            @click="dispararBusca"
          >
            {{ loading ? 'Buscando...' : 'Buscar' }}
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

      <!-- Listagem -->
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <!-- Mobile: cards verticais sem rolagem lateral -->
        <div class="divide-y divide-slate-200 md:hidden">
          <div v-if="loading && clientes.length === 0" class="p-8 text-center text-sm text-slate-500">
            Carregando clientes...
          </div>

          <div v-else-if="clientes.length === 0" class="p-8 text-center text-sm text-slate-500">
            Nenhum cliente encontrado.
          </div>

          <div
            v-for="cliente in clientes"
            :key="`m-${cliente.id}`"
            class="space-y-3 p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                <img
                  v-if="getDocumentUrl(cliente.selfie_cliente)"
                  :src="getDocumentUrl(cliente.selfie_cliente)!"
                  :alt="cliente.nome_completo"
                  class="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
                  loading="lazy"
                />
                <div
                  v-else
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
                >
                  {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
                </div>
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-slate-900">
                    {{ cliente.nome_completo }}
                  </p>
                  <p class="truncate text-xs text-slate-500">
                    #{{ cliente.id }} · {{ cliente.email }}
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
                <span class="text-slate-500">Renda Mensal</span>
                <span class="font-semibold text-slate-900">{{ formatMoney(cliente.renda_mensal) }}</span>
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <button
                type="button"
                class="flex w-full items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                @click="abrirDetalhes(cliente)"
              >
                Detalhes
              </button>

              <RouterLink
                v-if="isAdmin"
                :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
                class="flex w-full items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                Editar
              </RouterLink>
            </div>
          </div>
        </div>

        <!-- Desktop: tabela tradicional -->
        <div class="hidden overflow-x-auto md:block">
          <Table class="divide-y divide-slate-200 text-left text-sm">
            <TableHeader class="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <TableRow>
                <TableCell :is-header="true" class="px-4 py-3">ID</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Cliente</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">CPF</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Telefone</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Cidade/UF</TableCell>
                <TableCell :is-header="true" class="px-4 py-3">Renda Mensal</TableCell>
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
                    <img
                      v-if="getDocumentUrl(cliente.selfie_cliente)"
                      :src="getDocumentUrl(cliente.selfie_cliente)!"
                      :alt="cliente.nome_completo"
                      class="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                      loading="lazy"
                    />
                    <div
                      v-else
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
                    >
                      {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate font-medium text-slate-900">{{ cliente.nome_completo }}</p>
                      <p class="truncate text-xs text-slate-500">{{ cliente.email }}</p>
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

                <TableCell class="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {{ formatMoney(cliente.renda_mensal) }}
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
                  <div class="inline-flex items-center gap-2">
                    <button
                      type="button"
                      class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      @click="abrirDetalhes(cliente)"
                    >
                      Detalhes
                    </button>

                    <RouterLink
                      v-if="isAdmin"
                      :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
                      class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                    >
                      Editar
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

      <!-- Modal de Detalhes -->
      <div
        v-if="clienteSelecionado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="fecharDetalhes"
      >
        <div class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">
                {{ clienteSelecionado.nome_completo }}
              </h2>
              <p class="text-sm text-slate-500">
                {{ clienteSelecionado.email }} · CPF {{ formatCpf(clienteSelecionado.cpf) }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                v-if="isAdmin && clienteSelecionado"
                :to="{ name: 'EditarUsuarios', params: { id: clienteSelecionado.id } }"
                class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                Editar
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
              <h3 class="font-semibold text-slate-900">Dados Pessoais</h3>
              <p><span class="text-slate-500">RG:</span> {{ clienteSelecionado.rg || '—' }} ({{ clienteSelecionado.orgao_expedidor || '—' }})</p>
              <p><span class="text-slate-500">Nascimento:</span> {{ formatDate(clienteSelecionado.data_nascimento) }}</p>
              <p><span class="text-slate-500">Sexo / Estado Civil:</span> {{ clienteSelecionado.sexo || '—' }} / {{ clienteSelecionado.estado_civil || '—' }}</p>
              <p><span class="text-slate-500">Telefones:</span> {{ [clienteSelecionado.telefone_1, clienteSelecionado.telefone_2, clienteSelecionado.telefone_3].filter(Boolean).map(formatPhone).join(' · ') || '—' }}</p>
            </div>

            <div class="space-y-2">
              <h3 class="font-semibold text-slate-900">Endereço</h3>
              <p>{{ clienteSelecionado.endereco_residencial || clienteSelecionado.endereco || '—' }}</p>
              <p>{{ clienteSelecionado.cidade || '—' }} / {{ clienteSelecionado.estado || '—' }} · CEP {{ clienteSelecionado.cep || '—' }}</p>
            </div>

            <div class="space-y-2">
              <h3 class="font-semibold text-slate-900">Renda e Emprego</h3>
              <p><span class="text-slate-500">Profissão:</span> {{ clienteSelecionado.profissao || '—' }} ({{ clienteSelecionado.tipo_fonte_pagadora || '—' }})</p>
              <p><span class="text-slate-500">Renda Mensal:</span> {{ formatMoney(clienteSelecionado.renda_mensal) }}</p>
              <p><span class="text-slate-500">Renda Extra:</span> {{ formatMoney(clienteSelecionado.renda_extra) }}</p>
              <p><span class="text-slate-500">Empregador:</span> {{ clienteSelecionado.nome_empregador || '—' }}</p>
            </div>

            <div class="space-y-2">
              <h3 class="font-semibold text-slate-900">Filiação e Referências</h3>
              <p><span class="text-slate-500">Pai:</span> {{ clienteSelecionado.nome_pai || '—' }}</p>
              <p><span class="text-slate-500">Mãe:</span> {{ clienteSelecionado.nome_mae || '—' }}</p>
              <p><span class="text-slate-500">Cônjuge:</span> {{ clienteSelecionado.nome_conjuge || '—' }}</p>
              <p><span class="text-slate-500">Ref. 1:</span> {{ clienteSelecionado.nome_referencia_1 || '—' }} ({{ formatPhone(clienteSelecionado.telefone_referencia_1) }})</p>
              <p><span class="text-slate-500">Ref. 2:</span> {{ clienteSelecionado.nome_referencia_2 || '—' }} ({{ formatPhone(clienteSelecionado.telefone_referencia_2) }})</p>
            </div>
          </div>

          <div class="mt-6">
            <h3 class="mb-3 text-sm font-semibold text-slate-900">Documentos</h3>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <template
                v-for="doc in [
                  { label: 'Selfie', path: clienteSelecionado.selfie_cliente },
                  { label: 'Frente', path: clienteSelecionado.documento_frente },
                  { label: 'Verso', path: clienteSelecionado.documento_verso },
                  { label: 'Comprovante', path: clienteSelecionado.comprovante_endereco },
                  { label: 'Adicional', path: clienteSelecionado.documento_adicional },
                ]"
                :key="doc.label"
              >
                <a
                  v-if="getDocumentUrl(doc.path)"
                  :href="getDocumentUrl(doc.path)!"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2 text-center hover:border-slate-400"
                >
                  <img
                    :src="getDocumentUrl(doc.path)!"
                    :alt="doc.label"
                    class="h-20 w-full rounded object-cover"
                  />
                  <span class="mt-1.5 block text-xs font-medium text-slate-700 group-hover:underline">
                    {{ doc.label }}
                  </span>
                </a>
              </template>
            </div>
          </div>

          <p
            v-if="clienteSelecionado.observacoes_gerais"
            class="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"
          >
            <strong class="text-slate-800">Observações:</strong> {{ clienteSelecionado.observacoes_gerais }}
          </p>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>