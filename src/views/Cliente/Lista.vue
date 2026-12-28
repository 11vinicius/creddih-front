<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { isAxiosError } from 'axios'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { useTheme } from '@/composables/useTheme'
import { api } from '@/services/api'
import { cn } from '@/utils/cn'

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

  comprovante_residencia_path?: string | null
  selfie_path?: string | null
  rg_frente_path?: string | null
  rg_verso_path?: string | null

  comprovante_residencia_url?: string | null
  selfie_url?: string | null
  rg_frente_url?: string | null
  rg_verso_url?: string | null

  created_at: string
}

interface DocumentoDetalhe {
  key: 'comprovante_residencia' | 'selfie' | 'rg_frente' | 'rg_verso'
  label: string
  url: string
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

const expiracaoOptions = [
  { value: '24', label: 'Expira em 24h' },
  { value: '72', label: 'Expira em 3 dias' },
  { value: '168', label: 'Expira em 7 dias' },
]

const { theme, isDarkMode } = useTheme()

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
const imagemAmpliada = ref<DocumentoDetalhe | null>(null)

// Estado do modal de gerar link de cadastro
const showGerarLinkModal = ref(false)
const isGeneratingLink = ref(false)
const generatedLink = ref('')
const expiresAtText = ref('')
const linkError = ref('')
const copied = ref(false)
const expiresInHours = ref('72')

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

function resolverUrlDocumento(
  url?: string | null,
  path?: string | null,
): string | null {
  if (url && url.trim()) return url.trim()
  if (!path || !path.trim()) return null

  const cleanPath = path.trim().replace(/^\/+/, '')
  if (cleanPath.startsWith('http://') || cleanPath.startsWith('https://')) {
    return cleanPath
  }

  const baseUrl = String(api.defaults.baseURL || '').replace(/\/api\/?$/, '')
  if (cleanPath.startsWith('storage/')) {
    return baseUrl ? `${baseUrl}/${cleanPath}` : `/${cleanPath}`
  }

  return baseUrl ? `${baseUrl}/storage/${cleanPath}` : `/storage/${cleanPath}`
}

function listarDocumentos(cliente: Cliente): DocumentoDetalhe[] {
  const itens: Array<{
    key: DocumentoDetalhe['key']
    label: string
    url: string | null
  }> = [
    {
      key: 'comprovante_residencia',
      label: 'Comprovante de Residência',
      url: resolverUrlDocumento(
        cliente.comprovante_residencia_url,
        cliente.comprovante_residencia_path,
      ),
    },
    {
      key: 'selfie',
      label: 'Selfie',
      url: resolverUrlDocumento(cliente.selfie_url, cliente.selfie_path),
    },
    {
      key: 'rg_frente',
      label: 'RG - Frente',
      url: resolverUrlDocumento(cliente.rg_frente_url, cliente.rg_frente_path),
    },
    {
      key: 'rg_verso',
      label: 'RG - Verso',
      url: resolverUrlDocumento(cliente.rg_verso_url, cliente.rg_verso_path),
    },
  ]

  return itens.filter((item): item is DocumentoDetalhe => Boolean(item.url))
}

function primeiraLocalizacao(cliente: Cliente): Localizacao | null {
  const lista = cliente.localizacoes
  if (!Array.isArray(lista)) return null
  const encontrada = lista.find(
    (loc) => loc && typeof loc.link_maps === 'string' && loc.link_maps.trim().length > 0,
  )
  return encontrada ?? null
}

function statusBadgeClass(status: string): string {
  switch (status?.toLowerCase()) {
    case 'ativo':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    case 'inativo':
    case 'bloqueado':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-300'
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

async function abrirDetalhes(cliente: Cliente) {
  imagemAmpliada.value = null
  clienteSelecionado.value = cliente

  try {
    const { data } = await api.get<{ data?: Cliente } | Cliente>(`/clientes/${cliente.id}`)
    const detalhe =
      data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : (data as Cliente)

    if (clienteSelecionado.value?.id === cliente.id) {
      clienteSelecionado.value = {
        ...cliente,
        ...detalhe,
      }
    }
  } catch {
    // Mantém os dados já carregados na listagem caso o GET individual falhe
  }
}

function fecharDetalhes() {
  imagemAmpliada.value = null
  clienteSelecionado.value = null
}

function abrirImagemAmpliada(doc: DocumentoDetalhe) {
  imagemAmpliada.value = doc
}

function fecharImagemAmpliada() {
  imagemAmpliada.value = null
}

function abrirModalGerarLink() {
  linkError.value = ''
  copied.value = false
  showGerarLinkModal.value = true
}

function fecharModalGerarLink() {
  showGerarLinkModal.value = false
  linkError.value = ''
  copied.value = false
}

async function gerarLinkCadastro() {
  isGeneratingLink.value = true
  linkError.value = ''
  copied.value = false

  try {
    const { data } = await api.post('/clientes/link-cadastro', {
      expires_in_hours: Number(expiresInHours.value),
    })
    generatedLink.value = data.url
    expiresAtText.value = data.expires_at
      ? new Date(data.expires_at).toLocaleString('pt-BR')
      : ''
  } catch (error) {
    linkError.value = isAxiosError(error)
      ? error.response?.data?.message || 'Não foi possível gerar o link.'
      : 'Erro ao conectar com o servidor.'
  } finally {
    isGeneratingLink.value = false
  }
}

async function copiarLink() {
  if (!generatedLink.value) return
  linkError.value = ''

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(generatedLink.value)
      copied.value = true
      return
    }
  } catch {
    // Fallback para contextos HTTP ou permissões bloqueadas
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = generatedLink.value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)

    if (ok) {
      copied.value = true
    } else {
      linkError.value =
        'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
    }
  } catch {
    linkError.value =
      'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
  }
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
    <div
      :data-theme="theme"
      :data-dark="isDarkMode ? 'true' : 'false'"
      class="space-y-6 p-3.5 text-gray-900 sm:p-6 dark:text-slate-100"
    >
      <!-- Erro -->
      <div
        v-if="errorMessage"
        class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <!-- Mobile: Cards separados -->
      <div class="space-y-3 md:hidden">
        <div
          class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-white px-3.5 py-3 dark:border-gray-800 dark:bg-slate-900"
        >
          <div>
            <h1 class="text-lg font-semibold text-gray-800 dark:text-white/90">Clientes</h1>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ total }} {{ total === 1 ? 'cliente encontrado' : 'clientes encontrados' }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" @click="abrirModalGerarLink">
              <Icon icon="lucide:link" class="h-4 w-4" />
              Gerar link de cadastro
            </Button>
            <Button :as="RouterLink" to="/cliente/criar" size="sm">Novo Cliente</Button>
          </div>
        </div>

        <!-- Card de Busca / Filtros (Mobile) -->
        <div
          class="space-y-3 rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-slate-900"
        >
          <div>
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Buscar
            </label>
            <Input
              v-model="search"
              type="text"
              placeholder="Nome, empresa, CPF, CNPJ, e-mail ou cidade..."
              class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
              @keydown.enter.prevent="dispararBusca"
            />
          </div>

          <div>
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Status
            </label>
            <Select v-model="statusFilterModel">
              <SelectTrigger
                class="h-10 w-full cursor-pointer dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100">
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

          <Button type="button" :disabled="loading" class="h-9 w-full" @click="dispararBusca">
            <Icon v-if="loading" icon="lucide:loader-2" class="h-4 w-4 animate-spin" />
            <Icon v-else icon="lucide:search" class="h-4 w-4" />
            {{ loading ? 'A buscar...' : 'Buscar' }}
          </Button>
        </div>

        <div
          v-if="loading && clientes.length === 0"
          class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-400"
        >
          A carregar clientes...
        </div>

        <div
          v-else-if="clientes.length === 0"
          class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-400"
        >
          Nenhum cliente encontrado.
        </div>

        <div
          v-for="cliente in clientes"
          :key="`m-${cliente.id}`"
          class="space-y-3 rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-slate-900"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-200"
              >
                {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-gray-800 dark:text-white/90">
                  {{ cliente.nome_completo }}
                </p>
                <p class="truncate text-xs text-gray-500 dark:text-gray-400">
                  #{{ cliente.id }} ·
                  {{ cliente.empresa_razao_social || cliente.email_empresa || '—' }}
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

          <div
            class="space-y-1.5 rounded-xl border border-gray-100 bg-gray-50/70 p-2.5 text-xs dark:border-gray-800 dark:bg-white/5"
          >
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">CPF</span>
              <span class="font-mono font-medium text-gray-800 dark:text-gray-200">
                {{ formatCpf(cliente.cpf) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Telefone</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ formatPhone(cliente.telefone_1) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Cidade/UF</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ cliente.cidade || '—' }}<span v-if="cliente.estado">/{{ cliente.estado }}</span>
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Convênio</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ cliente.convenio || '—' }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-2 items-center gap-2">
            <Button
              v-if="primeiraLocalizacao(cliente)"
              :as="'a'"
              :href="primeiraLocalizacao(cliente)!.link_maps"
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              size="sm"
              class="h-9 w-full border-none bg-slate-100 text-xs text-slate-700 shadow-xs hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Icon icon="lucide:map-pin" class="h-4 w-4 shrink-0" />
              Mapa
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-9 w-full border-none bg-slate-100 text-xs text-slate-700 shadow-xs hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              :class="{ 'col-span-2': !primeiraLocalizacao(cliente) && !isAdmin }"
              @click="abrirDetalhes(cliente)"
            >
              <Icon icon="lucide:eye" class="h-4 w-4 shrink-0" />
              Detalhes
            </Button>

            <Button
              v-if="isAdmin"
              :as="RouterLink"
              :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
              variant="outline"
              size="sm"
              class="h-9 w-full border-none bg-slate-100 text-xs text-slate-700 shadow-xs hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              :class="{ 'col-span-2': Boolean(primeiraLocalizacao(cliente)) }"
            >
              <Icon icon="lucide:pencil" class="h-4 w-4 shrink-0" />
              Editar
            </Button>
          </div>
        </div>
      </div>

      <!-- Desktop: Componente de Tabela -->
      <div
        :class="
          cn(
            'hidden overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 pt-4 pb-3 sm:px-6 md:block dark:border-gray-800 dark:bg-slate-900',
          )
        "
      >
        <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 class="text-lg font-semibold text-gray-800 dark:text-white/90">Clientes</h1>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ total }} {{ total === 1 ? 'cliente encontrado' : 'clientes encontrados' }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" @click="abrirModalGerarLink">
              <Icon icon="lucide:link" class="h-4 w-4" />
              Gerar link de cadastro
            </Button>
            <Button :as="RouterLink" to="/cliente/criar">
              Novo Cliente
            </Button>
          </div>
        </div>

        <!-- Filtros sempre visíveis -->
        <div class="mb-8 mt-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div class="min-w-0 flex-1">
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Buscar
              </label>
              <Input
                v-model="search"
                type="text"
                placeholder="Nome, empresa, CPF, CNPJ, e-mail ou cidade..."
                class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
                @keydown.enter.prevent="dispararBusca"
              />
            </div>

            <div class="w-full shrink-0 sm:w-48">
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Status
              </label>
              <Select v-model="statusFilterModel">
                <SelectTrigger
                  class="h-10 w-full cursor-pointer dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100">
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

            <Button type="button" :disabled="loading" @click="dispararBusca">
              <Icon v-if="loading" icon="lucide:loader-2" class="h-4 w-4 animate-spin" />
              <Icon v-else icon="lucide:search" class="h-4 w-4" />
              Buscar
            </Button>
          </div>
        </div>

        <div class="-mx-4 overflow-x-auto sm:-mx-6">
          <Table>
            <TableHeader class="border-y border-gray-100 dark:border-gray-800">
              <TableRow>
                <TableCell
                  is-header
                  class="py-3 ps-4 text-start text-xs font-medium text-gray-500 sm:ps-6 dark:text-gray-400"
                >
                  ID
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Cliente
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  CPF
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Telefone
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Cidade/UF
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Convênio
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Status
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 pe-4 text-end text-xs font-medium text-gray-500 sm:pe-6 dark:text-gray-400"
                >
                  Ações
                </TableCell>
              </TableRow>
            </TableHeader>

            <TableBody class="divide-y divide-gray-100 dark:divide-gray-800">
              <TableRow v-if="loading && clientes.length === 0">
                <TableCell colspan="8" class="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                  A carregar clientes...
                </TableCell>
              </TableRow>

              <TableRow v-else-if="clientes.length === 0">
                <TableCell colspan="8" class="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                  Nenhum cliente encontrado.
                </TableCell>
              </TableRow>

              <TableRow
                v-for="cliente in clientes"
                :key="cliente.id"
                class="transition hover:bg-gray-50/70 dark:hover:bg-white/5"
              >
                <TableCell class="whitespace-nowrap py-3.5 ps-4 font-mono text-xs text-gray-500 sm:ps-6 dark:text-gray-400">
                  #{{ cliente.id }}
                </TableCell>

                <TableCell class="py-3.5">
                  <div class="flex items-center gap-3">
                    <div
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-200"
                    >
                      {{ cliente.nome_completo.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium text-gray-800 dark:text-white/90">
                        {{ cliente.nome_completo }}
                      </p>
                      <p class="truncate text-xs text-gray-500 dark:text-gray-400">
                        {{ cliente.empresa_razao_social || cliente.email_empresa || '—' }}
                      </p>
                    </div>
                  </div>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 font-mono text-xs text-gray-700 dark:text-gray-300">
                  {{ formatCpf(cliente.cpf) }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {{ formatPhone(cliente.telefone_1) }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {{ cliente.cidade || '—' }}<span v-if="cliente.estado">/{{ cliente.estado }}</span>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {{ cliente.convenio || '—' }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                    :class="statusBadgeClass(cliente.status)"
                  >
                    {{ cliente.status }}
                  </span>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3 pe-4 text-end sm:pe-6">
                  <div class="ml-auto grid w-fit grid-cols-[repeat(2,2.25rem)] items-center justify-end gap-2">
                    <Button
                      v-if="primeiraLocalizacao(cliente)"
                      :as="'a'"
                      :href="primeiraLocalizacao(cliente)!.link_maps"
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="outline"
                      size="icon-sm"
                      class="h-9 w-9 dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                      :title="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
                      :aria-label="primeiraLocalizacao(cliente)!.nome || 'Abrir localização no Google Maps'"
                    >
                      <Icon icon="lucide:map-pin" class="h-4 w-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      class="h-9 w-9 dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                      title="Detalhes"
                      aria-label="Detalhes"
                      @click="abrirDetalhes(cliente)"
                    >
                      <Icon icon="lucide:eye" class="h-4 w-4" />
                    </Button>

                    <Button
                      v-if="isAdmin"
                      :as="RouterLink"
                      :to="{ name: 'EditarUsuarios', params: { id: cliente.id } }"
                      size="icon-sm"
                      class="h-9 w-9"
                      title="Editar"
                      aria-label="Editar"
                    >
                      <Icon icon="lucide:pencil" class="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <!-- Paginação -->
        <div
          class="mt-2 flex flex-col gap-3 border-t border-gray-100 pt-3 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:text-gray-400"
        >
          <div>
            A mostrar
            <span class="font-semibold text-gray-800 dark:text-white/90">{{ fromItem ?? 0 }}</span>
            até
            <span class="font-semibold text-gray-800 dark:text-white/90">{{ toItem ?? 0 }}</span>
            de
            <span class="font-semibold text-gray-800 dark:text-white/90">{{ total }}</span>
            registos
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              :disabled="currentPage <= 1 || loading"
              title="Anterior"
              aria-label="Anterior"
              @click="goToPage(currentPage - 1)"
            >
              <Icon icon="lucide:chevron-left" class="h-4 w-4" />
            </Button>

            <Button
              v-for="page in lastPage"
              :key="page"
              type="button"
              size="xs"
              :variant="page === currentPage ? 'default' : 'outline'"
              :disabled="loading"
              @click="goToPage(page)"
            >
              {{ page }}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              :disabled="currentPage >= lastPage || loading"
              title="Próximo"
              aria-label="Próximo"
              @click="goToPage(currentPage + 1)"
            >
              <Icon icon="lucide:chevron-right" class="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <!-- Modal Gerar Link de Cadastro -->
      <div
        v-if="showGerarLinkModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalGerarLink"
      >
        <div
          class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-xl sm:rounded-2xl dark:border-gray-800 dark:bg-slate-900"
        >
          <div
            class="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800"
          >
            <div class="min-w-0 flex-1">
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                Gerar link de <span class="text-blue-600 dark:text-blue-400">cadastro</span>
              </h2>
              <p class="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                Gere um link público vinculado à sua conta para enviar ao cliente.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Fechar modal"
              aria-label="Fechar modal"
              @click="fecharModalGerarLink"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <div class="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            <div class="flex flex-wrap items-end gap-4">
              <div class="w-full space-y-1.5 sm:w-52">
                <label
                  for="expires-in"
                  class="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Tempo de expiração
                </label>
                <Select v-model="expiresInHours">
                  <SelectTrigger
                    id="expires-in"
                    class="h-10 w-full cursor-pointer border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                  >
                    <SelectValue placeholder="Selecione o tempo" />
                  </SelectTrigger>
                  <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
                    <SelectGroup>
                      <SelectItem
                        v-for="item in expiracaoOptions"
                        :key="item.value"
                        :value="item.value"
                      >
                        {{ item.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                class="cursor-pointer rounded-xl"
                :disabled="isGeneratingLink"
                @click="gerarLinkCadastro"
              >
                <Icon v-if="isGeneratingLink" icon="lucide:loader-2" class="h-4 w-4 animate-spin" />
                {{ isGeneratingLink ? 'Gerando...' : 'Gerar link para cliente' }}
              </Button>
            </div>

            <Card
              v-if="generatedLink"
              size="sm"
              class="rounded-xl border-none bg-slate-50 shadow-inner dark:bg-slate-800/70"
            >
              <CardContent class="space-y-2">
                <div class="flex flex-wrap items-center gap-3">
                  <Input
                    :model-value="generatedLink"
                    readonly
                    class="h-10 min-w-[220px] flex-1 border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    class="cursor-pointer rounded-xl border-none bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                    @click="copiarLink"
                  >
                    {{ copied ? 'Copiado!' : 'Copiar link' }}
                  </Button>
                </div>
                <p v-if="expiresAtText" class="text-xs text-slate-500 dark:text-slate-400">
                  Válido até {{ expiresAtText }}.
                </p>
              </CardContent>
            </Card>

            <Alert v-if="linkError" variant="destructive">
              <AlertTitle>Erro ao gerar ou copiar link</AlertTitle>
              <AlertDescription>{{ linkError }}</AlertDescription>
            </Alert>
          </div>
        </div>
      </div>

      <!-- Modal de Detalhes -->
      <div
        v-if="clienteSelecionado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharDetalhes"
      >
        <div
          class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl dark:border-gray-800 dark:bg-slate-900"
        >
          <div class="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div class="min-w-0 flex-1">
              <h2 class="truncate text-lg font-semibold text-gray-800 dark:text-white/90">
                {{ clienteSelecionado.nome_completo }}
              </h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                {{ clienteSelecionado.tipo_documento || 'CPF' }}:
                {{ formatCpf(clienteSelecionado.cpf) }}
                <span v-if="clienteSelecionado.convenio"> · {{ clienteSelecionado.convenio }}</span>
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Fechar detalhes"
              aria-label="Fechar detalhes"
              @click="fecharDetalhes"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <div class="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div class="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
              <div class="space-y-2">
                <h3 class="font-semibold text-gray-800 dark:text-white/90">Empresa</h3>
                <p><span class="text-gray-500 dark:text-gray-400">Razão Social:</span> {{ clienteSelecionado.empresa_razao_social || '—' }}</p>
                <p><span class="text-gray-500 dark:text-gray-400">CNPJ:</span> {{ formatCnpj(clienteSelecionado.cnpj_empresa) }}</p>
                <p><span class="text-gray-500 dark:text-gray-400">Inscrição Estadual:</span> {{ clienteSelecionado.inscricao_estadual || '—' }}</p>
                <p><span class="text-gray-500 dark:text-gray-400">Telefone:</span> {{ formatPhone(clienteSelecionado.telefone_empresa) }}</p>
                <p><span class="text-gray-500 dark:text-gray-400">E-mail:</span> {{ clienteSelecionado.email_empresa || '—' }}</p>
                <p><span class="text-gray-500 dark:text-gray-400">CEP / Endereço:</span> {{ clienteSelecionado.cep_empresa || '—' }} · {{ clienteSelecionado.endereco_empresa || '—' }}</p>
              </div>

              <div class="space-y-2">
                <h3 class="font-semibold text-gray-800 dark:text-white/90">Endereço</h3>
                <p>{{ clienteSelecionado.endereco || '—' }}</p>
                <p>
                  {{ clienteSelecionado.cidade || '—' }} / {{ clienteSelecionado.estado || '—' }} ·
                  CEP {{ clienteSelecionado.cep || '—' }}
                </p>
              </div>
            </div>

            <div class="mt-6">
              <h3 class="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">Contatos</h3>
              <div class="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div
                  v-for="contato in listarContatos(clienteSelecionado)"
                  :key="`c-${contato.ordem}`"
                  class="rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2 dark:border-gray-800 dark:bg-white/5"
                >
                  <p class="font-medium text-gray-800 dark:text-white/90">
                    Telefone {{ contato.ordem }}: {{ contato.ddi }} {{ contato.numero }}
                  </p>
                  <p class="text-xs text-gray-500 dark:text-gray-400">Quem é: {{ contato.quem }}</p>
                </div>
                <p
                  v-if="listarContatos(clienteSelecionado).length === 0"
                  class="text-xs text-gray-500 dark:text-gray-400"
                >
                  Nenhum contato cadastrado.
                </p>
              </div>
            </div>

            <div class="mt-6">
              <h3 class="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">Localizações</h3>
              <div class="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <a
                  v-for="(loc, idx) in (clienteSelecionado.localizacoes || []).filter(
                    (l) => l && (l.nome || l.link_maps),
                  )"
                  :key="`mloc-${idx}`"
                  :href="loc.link_maps"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="rounded-xl border border-gray-100 bg-gray-50/70 p-3 transition hover:bg-gray-100 dark:border-gray-800 dark:bg-white/5 dark:hover:bg-white/10"
                >
                  <p class="font-medium text-gray-800 dark:text-white/90">
                    {{ loc.nome || `Localização ${idx + 1}` }}
                  </p>
                  <p class="mt-1 inline-flex items-center gap-1 truncate text-xs text-blue-600 underline dark:text-blue-400">
                    <Icon icon="lucide:external-link" class="h-3.5 w-3.5 shrink-0" />
                    Abrir no Google Maps
                  </p>
                </a>
                <p
                  v-if="!(clienteSelecionado.localizacoes || []).some((l) => l && (l.nome || l.link_maps))"
                  class="text-xs text-gray-500 dark:text-gray-400"
                >
                  Nenhuma localização cadastrada.
                </p>
              </div>
            </div>

            <div class="mt-6">
              <h3 class="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">
                Documentos / Imagens
              </h3>

              <div
                v-if="listarDocumentos(clienteSelecionado).length > 0"
                class="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <div
                  v-for="doc in listarDocumentos(clienteSelecionado)"
                  :key="doc.key"
                  class="overflow-hidden rounded-xl border border-gray-100 bg-gray-50/70 dark:border-gray-800 dark:bg-white/5"
                >
                  <button
                    type="button"
                    class="group block w-full cursor-pointer text-left"
                    @click="abrirImagemAmpliada(doc)"
                  >
                    <img
                      :src="doc.url"
                      :alt="doc.label"
                      class="h-44 w-full object-cover transition group-hover:scale-[1.02]"
                    />
                  </button>
                  <div class="flex items-center justify-between gap-2 px-3 py-2">
                    <span class="truncate text-xs font-medium text-gray-800 dark:text-white/90">
                      {{ doc.label }}
                    </span>
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        class="cursor-pointer text-xs text-blue-600 hover:underline dark:text-blue-400"
                        @click="abrirImagemAmpliada(doc)"
                      >
                        Ampliar
                      </button>
                      <a
                        :href="doc.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-xs text-gray-500 hover:underline dark:text-gray-400"
                      >
                        Abrir
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <p v-else class="text-xs text-gray-500 dark:text-gray-400">
                Nenhuma imagem enviada.
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Lightbox da Imagem Ampliada -->
      <div
        v-if="imagemAmpliada"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
        @click.self="fecharImagemAmpliada"
      >
        <div class="w-full max-w-4xl overflow-hidden rounded-2xl border border-gray-800 bg-slate-900 shadow-2xl">
          <div class="flex items-center justify-between gap-3 border-b border-gray-800 px-4 py-3">
            <h3 class="text-sm font-semibold text-white">
              {{ imagemAmpliada.label }}
            </h3>
            <div class="flex items-center gap-2">
              <a
                :href="imagemAmpliada.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Icon icon="lucide:external-link" class="h-3.5 w-3.5" />
                Nova aba
              </a>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                class="text-slate-200 hover:bg-slate-800"
                title="Fechar imagem"
                aria-label="Fechar imagem"
                @click="fecharImagemAmpliada"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div class="flex max-h-[80vh] items-center justify-center bg-slate-950 p-4">
            <img
              :src="imagemAmpliada.url"
              :alt="imagemAmpliada.label"
              class="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>