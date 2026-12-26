<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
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
import { cn } from '@/utils/cn'
import { Icon } from '@iconify/vue'

interface SessionUser {
  id?: number
  name?: string
  email?: string
  roles?: string[]
  pix?: string | null
  chave_pix?: string | null
  pix_key?: string | null
  whatsapp?: string | null
  telefone?: string | null
  celular?: string | null
}

interface ClienteResumo {
  id?: number
  nome_completo?: string
  email?: string
  cpf?: string
  telefone_1?: string | null
  telefone_2?: string | null
  celular?: string | null
  whatsapp?: string | null
  telefone?: string | null
  selfie_cliente?: string | null
}

interface ParcelaResumo {
  id?: number
  numero?: number
  numero_parcela?: number
  vencimento?: string
  valor?: string | number
  valor_pago?: string | number
  status?: string
  pago_em?: string | null
  data_pagamento?: string | null
}

interface Emprestimo {
  id: number
  cliente_id: number
  cliente?: ClienteResumo | null
  valor_principal: string | number
  taxa_juros_mensal: string | number
  multa_percentual?: string | number | null
  mora_diaria_percentual?: string | number | null
  mora_minima?: string | number | null
  carencia_dias?: number | null
  teto_divida?: string | number | null
  quantidade_parcelas: number
  periodicidade: string
  tipo_cobranca_diaria?: string | null
  dias_cobranca?: Array<number | string> | string | null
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
  pix_cobrador?: string | null
  chave_pix_cobrador?: string | null
  telefone_cobranca?: string | null
  whatsapp_cliente?: string | null
  cobrador?: {
    pix?: string | null
    chave_pix?: string | null
    whatsapp?: string | null
    telefone?: string | null
  } | null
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

interface ResultadoEnvioWhatsApp {
  ok: boolean
  motivo?: string
  url?: string
  mensagem?: string
}

interface TelefoneOpcaoWhatsApp {
  chave: string
  label: string
  numero: string
}

interface ResumoReparcelamento {
  parcelas_pagas_mantidas: number
  saldo_anterior_aberto: number
  valor_acrescimo: number
  valor_desconto: number
  valor_entrada: number
  saldo_reparcelado: number
  novas_parcelas_geradas: number
  valor_nova_parcela: number
  novo_valor_total_contrato: number
}

const MAX_PAGES_FALLBACK = 20
const STORAGE_TEMPLATE_KEY = 'creddih_whatsapp_template_cobranca_v1'
const STORAGE_PIX_COBRADOR_KEY = 'creddih_whatsapp_pix_cobrador_v1'
const SENTINEL_TODAS = '__all__'

const LABELS_DIA_SEMANA: Record<number, string> = {
  1: 'Seg',
  2: 'Ter',
  3: 'Qua',
  4: 'Qui',
  5: 'Sex',
  6: 'Sáb',
  7: 'Dom',
}

const PRESETS_DIAS_COBRANCA: Record<string, number[]> = {
  seg_sex: [1, 2, 3, 4, 5],
  seg_sab: [1, 2, 3, 4, 5, 6],
  todos_os_dias: [1, 2, 3, 4, 5, 6, 7],
  todos: [1, 2, 3, 4, 5, 6, 7],
}

const periodicidadeFilterOptions = [
  { value: SENTINEL_TODAS, label: 'Todas' },
  { value: 'diaria', label: 'Diária' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'mensal', label: 'Mensal' },
]

const statusFilterOptions = [
  { value: SENTINEL_TODAS, label: 'Todos' },
  { value: 'ativo', label: 'Ativo' },
  { value: 'atrasado', label: 'Atrasado' },
  { value: 'quitado', label: 'Quitado' },
]

const reparcelarPeriodicidadeOptions = [
  { value: 'mensal', label: 'Mensal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'diario', label: 'Diária' },
]

const reparcelarCobrancaDiariaOptions = [
  { value: 'seg_sex', label: 'Segunda a sexta' },
  { value: 'seg_sab', label: 'Segunda a sábado' },
  { value: 'todos_os_dias', label: 'Todos os dias' },
  { value: 'personalizado', label: 'Personalizado' },
]

const TEMPLATE_COBRANCA_PADRAO = [
  'Olá {{cliente}}, tudo bem?',
  'Passando para lembrar do empréstimo #{{id}} ({{parcelas}}).',
  'Próxima parcela: {{proxima_parcela}} com vencimento em {{proximo_vencimento}}.',
  'Chave PIX para pagamento: {{pix_cobrador}}',
  'Valor total: {{valor_total}} (Status: {{status}}).'
].join('\n')

const VARIAVEIS_DISPONIVEIS = [
  { key: 'id', label: 'ID', token: '{{id}}' },
  { key: 'cliente', label: 'Cliente', token: '{{cliente}}' },
  { key: 'cpf', label: 'CPF', token: '{{cpf}}' },
  { key: 'telefone', label: 'Telefone', token: '{{telefone}}' },
  { key: 'principal', label: 'Principal', token: '{{principal}}' },
  { key: 'parcelas', label: 'Parcelas', token: '{{parcelas}}' },
  { key: 'valor_parcela', label: 'Valor Parcela', token: '{{valor_parcela}}' },
  { key: 'valor_total', label: 'Valor Total', token: '{{valor_total}}' },
  { key: 'vencimento', label: '1º Vencimento', token: '{{vencimento}}' },
  { key: 'proxima_parcela', label: 'Próx. Parcela', token: '{{proxima_parcela}}' },
  { key: 'proximo_vencimento', label: 'Próx. Vencimento', token: '{{proximo_vencimento}}' },
  { key: 'pix_cobrador', label: 'PIX do Cobrador', token: '{{pix_cobrador}}' },
  { key: 'status', label: 'Status', token: '{{status}}' },
] as const

function extrairPixDeObjeto(payload: unknown, profundidade = 0): string {
  if (!payload || profundidade > 4) return ''
  if (typeof payload === 'string') return ''

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const achado = extrairPixDeObjeto(item, profundidade + 1)
      if (achado) return achado
    }
    return ''
  }

  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    const chavesDiretas = [
      'chave_pix',
      'chavePix',
      'pix_key',
      'pixKey',
      'pix_cobrador',
      'chave_pix_cobrador',
      'pix',
    ]

    for (const chave of chavesDiretas) {
      const val = obj[chave]
      if (typeof val === 'string' && val.trim()) {
        return val.trim()
      }
    }

    const chavesAninhadas = [
      'data',
      'configuracao',
      'configuracoes',
      'conta',
      'usuario',
      'user',
      'profile',
    ]
    for (const chave of chavesAninhadas) {
      if (obj[chave]) {
        const achado = extrairPixDeObjeto(obj[chave], profundidade + 1)
        if (achado) return achado
      }
    }
  }

  return ''
}

function obterUsuarioSessao(): SessionUser | null {
  if (typeof window === 'undefined') return null
  const rawUser = sessionStorage.getItem('user') || localStorage.getItem('user')
  if (!rawUser) return null
  try {
    return JSON.parse(rawUser) as SessionUser
  } catch {
    return null
  }
}

function obterPixSessao(): string {
  if (typeof window === 'undefined') return ''
  const parsed = obterUsuarioSessao()
  if (parsed) {
    const pixUser = extrairPixDeObjeto(parsed)
    if (pixUser) return pixUser
  }
  return (localStorage.getItem(STORAGE_PIX_COBRADOR_KEY) || '').trim()
}

const isAdmin = computed(() => {
  const parsed = obterUsuarioSessao()
  if (!parsed) return false
  return Array.isArray(parsed.roles) && parsed.roles.includes('admin')
})

const emprestimos = ref<Emprestimo[]>([])
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const feedbackGlobal = ref<string | null>(null)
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

const periodicidadeFilterModel = computed({
  get: () => periodicidadeFilter.value || SENTINEL_TODAS,
  set: (val: string) => {
    periodicidadeFilter.value = val === SENTINEL_TODAS ? '' : val
  },
})

const statusFilterModel = computed({
  get: () => statusFilter.value || SENTINEL_TODAS,
  set: (val: string) => {
    statusFilter.value = val === SENTINEL_TODAS ? '' : val
  },
})

const emprestimoSelecionado = ref<Emprestimo | null>(null)

// Estado do modal de exclusão
const emprestimoExcluir = ref<Emprestimo | null>(null)
const excluindo = ref(false)
const erroExclusao = ref<string | null>(null)

const emprestimoCobranca = ref<Emprestimo | null>(null)
const templateCobranca = ref<string>(
  typeof window !== 'undefined'
    ? localStorage.getItem(STORAGE_TEMPLATE_KEY) || TEMPLATE_COBRANCA_PADRAO
    : TEMPLATE_COBRANCA_PADRAO
)
const pixCobrador = ref<string>(obterPixSessao())
const opcoesTelefoneCobranca = ref<TelefoneOpcaoWhatsApp[]>([])
const telefoneSelecionadoChave = ref<string>('custom')
const usandoTelefonePersonalizado = ref(false)
const telefoneCobranca = ref('')
const mensagemEditada = ref('')
const feedbackCobranca = ref<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
const templateTextareaRef = ref<HTMLTextAreaElement | null>(null)

// Estado do modal de reparcelamento
const emprestimoReparcelar = ref<Emprestimo | null>(null)
const reparcelando = ref(false)
const erroReparcelamento = ref<string | null>(null)
const resumoReparcelamento = ref<ResumoReparcelamento | null>(null)
const formReparcelar = ref({
  quantidade_parcelas: 6,
  primeiro_vencimento: '',
  periodicidade: 'mensal' as 'diario' | 'semanal' | 'quinzenal' | 'mensal',
  tipo_cobranca_diaria: 'seg_sex' as 'seg_sex' | 'seg_sab' | 'todos_os_dias' | 'personalizado',
  dias_cobranca: [1, 2, 3, 4, 5] as number[],
  tipo_calculo: 'price' as 'price' | 'simples',
  taxa_juros_mensal: 0,
  valor_acrescimo: 0,
  valor_desconto: 0,
  valor_entrada: 0,
  data_entrada: '',
  observacoes: '',
})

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

function formatTelefoneBR(telefone: string | null | undefined): string {
  const digits = onlyDigits(telefone)
  if (!digits) return String(telefone ?? '').trim()
  const semPais = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits
  if (semPais.length === 11) {
    return semPais.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  }
  if (semPais.length === 10) {
    return semPais.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  }
  return telefone ? String(telefone).trim() : digits
}

function extrairTelefonesEmprestimo(emprestimo: Emprestimo): TelefoneOpcaoWhatsApp[] {
  const cliente = emprestimo.cliente
  const sessao = obterUsuarioSessao()

  const candidatos: Array<{ origem: string; valor: string | null | undefined }> = [
    { origem: 'Telefone 1', valor: cliente?.telefone_1 },
    { origem: 'Telefone 2', valor: cliente?.telefone_2 },
    { origem: 'Celular', valor: cliente?.celular },
    { origem: 'WhatsApp', valor: cliente?.whatsapp ?? emprestimo.whatsapp_cliente },
    { origem: 'Telefone', valor: cliente?.telefone },
    { origem: 'Cobrança', valor: emprestimo.telefone_cobranca },
    { origem: 'Cobrador (WhatsApp)', valor: emprestimo.cobrador?.whatsapp ?? sessao?.whatsapp },
    { origem: 'Cobrador (Telefone)', valor: emprestimo.cobrador?.telefone ?? sessao?.telefone ?? sessao?.celular },
  ]

  const vistos = new Set<string>()
  const opcoes: TelefoneOpcaoWhatsApp[] = []

  for (const item of candidatos) {
    const bruto = String(item.valor ?? '').trim()
    const digitos = onlyDigits(bruto)
    if (!digitos || digitos.length < 8) continue
    const chaveNormalizada = digitos.startsWith('55') && digitos.length > 11 ? digitos.slice(2) : digitos
    if (vistos.has(chaveNormalizada)) continue
    vistos.add(chaveNormalizada)

    opcoes.push({
      chave: `tel_${opcoes.length}_${chaveNormalizada}`,
      label: `${item.origem} · ${formatTelefoneBR(bruto)}`,
      numero: bruto,
    })
  }

  return opcoes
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

function podeExcluirEmprestimo(emprestimo: Emprestimo | null | undefined): boolean {
  if (!emprestimo || !emprestimo.id) return false
  return isAdmin.value
}

function abrirModalExcluir(emprestimo: Emprestimo) {
  emprestimoExcluir.value = emprestimo
  erroExclusao.value = null
}

function fecharModalExcluir() {
  if (excluindo.value) return
  emprestimoExcluir.value = null
  erroExclusao.value = null
}

async function confirmarExclusao() {
  const alvo = emprestimoExcluir.value
  if (!alvo) return

  excluindo.value = true
  erroExclusao.value = null
  feedbackGlobal.value = null

  try {
    const { data } = await api.delete(`/emprestimos/${alvo.id}`, {
      headers: { Accept: 'application/json' },
    })

    if (emprestimoSelecionado.value?.id === alvo.id) {
      emprestimoSelecionado.value = null
    }

    feedbackGlobal.value =
      data?.message || `Empréstimo #${alvo.id} excluído com sucesso.`

    emprestimoExcluir.value = null
    erroExclusao.value = null

    const pageDestino =
      emprestimos.value.length === 1 && currentPage.value > 1
        ? currentPage.value - 1
        : currentPage.value
    await fetchEmprestimos(pageDestino)
  } catch (err: any) {
    erroExclusao.value =
      err?.response?.data?.message || 'Não foi possível excluir o empréstimo.'
  } finally {
    excluindo.value = false
  }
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

function hojeIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function isPeriodicidadeDiaria(periodicidade: string | null | undefined): boolean {
  const key = normalizeKey(periodicidade)
  return key === 'diaria' || key === 'diario'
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

function normalizarDiasCobranca(raw: Emprestimo['dias_cobranca']): number[] {
  let lista: unknown[] = []
  if (Array.isArray(raw)) {
    lista = raw
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) lista = parsed
    } catch {
      lista = raw.split(',')
    }
  }

  return Array.from(
    new Set(
      lista
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7),
    ),
  ).sort((a, b) => a - b)
}

function formatTipoCobrancaDiaria(tipo: string | null | undefined): string | null {
  const key = normalizeKey(tipo)
  if (!key) return null
  const map: Record<string, string> = {
    seg_sex: 'Segunda a sexta',
    seg_sab: 'Segunda a sábado',
    todos_os_dias: 'Todos os dias (seg a dom)',
    todos: 'Todos os dias (seg a dom)',
  }
  return map[key] || tipo || null
}

function formatDiasCobranca(emprestimo: Emprestimo): string {
  const dias = normalizarDiasCobranca(emprestimo.dias_cobranca)
  const presetDias = PRESETS_DIAS_COBRANCA[normalizeKey(emprestimo.tipo_cobranca_diaria)]
  const diasEfetivos = dias.length > 0 ? dias : (presetDias ?? [])
  const labelTipo = formatTipoCobrancaDiaria(emprestimo.tipo_cobranca_diaria)

  if (diasEfetivos.length === 0) {
    return labelTipo || 'Não informado'
  }

  const nomes = diasEfetivos.map((d) => LABELS_DIA_SEMANA[d] || String(d)).join(', ')
  return labelTipo ? `${labelTipo} (${nomes})` : nomes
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
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    case 'quitado':
    case 'atrasado':
    case 'inadimplente':
    case 'cancelado':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
    case 'pendente':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-300'
  }
}

function nomeCliente(emprestimo: Emprestimo | null | undefined): string {
  if (!emprestimo) return 'Cliente'
  return emprestimo.cliente?.nome_completo || `Cliente #${emprestimo.cliente_id}`
}

function obterProximaParcela(emprestimo: Emprestimo): ParcelaResumo | null {
  const parcelas = Array.isArray(emprestimo.parcelas) ? emprestimo.parcelas : []
  if (!parcelas.length) return null
  const pendente = parcelas.find((p) => {
    const st = normalizeKey(p.status)
    return st !== 'pago' && st !== 'quitado'
  })
  return pendente ?? parcelas[0]
}

function calcularSaldoEstimadoEmAberto(emprestimo: Emprestimo | null | undefined): number {
  if (!emprestimo) return 0
  const parcelas = Array.isArray(emprestimo.parcelas) ? emprestimo.parcelas : []
  if (parcelas.length > 0) {
    const pendentes = parcelas.filter((p) => {
      const st = normalizeKey(p.status)
      return st !== 'pago' && st !== 'quitado'
    })
    if (pendentes.length > 0) {
      return Number(
        pendentes
          .reduce((acc, p) => {
            const valor = Number(p.valor ?? 0)
            const pago = Number(p.valor_pago ?? 0)
            return acc + Math.max(0, valor - pago)
          }, 0)
          .toFixed(2),
      )
    }
  }
  return Number(emprestimo.valor_total ?? 0)
}

function resolverPixCobrador(emprestimo: Emprestimo): string {
  const doEmprestimo =
    emprestimo.pix_cobrador ||
    emprestimo.chave_pix_cobrador ||
    emprestimo.cobrador?.chave_pix ||
    emprestimo.cobrador?.pix
  return (pixCobrador.value || doEmprestimo || obterPixSessao() || '').trim()
}

async function buscarPixConfiguracao(): Promise<string> {
  const endpoints = ['/auth/me/completo', '/auth/me']
  for (const endpoint of endpoints) {
    try {
      const { data } = await api.get(endpoint)
      const pixEncontrado = extrairPixDeObjeto(data)
      if (pixEncontrado) {
        pixCobrador.value = pixEncontrado
        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_PIX_COBRADOR_KEY, pixEncontrado)
        }
        return pixEncontrado
      }
    } catch {
      // tenta próxima rota disponível
    }
  }
  return pixCobrador.value
}

function montarMapaVariaveis(emprestimo: Emprestimo): Record<string, string> {
  const proxima = obterProximaParcela(emprestimo)
  return {
    id: String(emprestimo.id),
    cliente: nomeCliente(emprestimo),
    cpf: formatCpf(emprestimo.cliente?.cpf),
    telefone: telefoneCobranca.value || emprestimo.cliente?.telefone_1 || '',
    principal: formatMoney(emprestimo.valor_principal),
    parcelas: `${emprestimo.quantidade_parcelas}x de ${formatMoney(emprestimo.valor_parcela)}`,
    valor_parcela: formatMoney(emprestimo.valor_parcela),
    valor_total: formatMoney(emprestimo.valor_total),
    vencimento: formatDate(emprestimo.primeiro_vencimento),
    proxima_parcela:
      proxima?.valor !== undefined
        ? formatMoney(proxima.valor)
        : formatMoney(emprestimo.valor_parcela),
    proximo_vencimento: proxima?.vencimento
      ? formatDate(proxima.vencimento)
      : formatDate(emprestimo.primeiro_vencimento),
    pix_cobrador: resolverPixCobrador(emprestimo) || '—',
    status: formatStatus(emprestimo.status),
  }
}

function renderizarMensagemVariaveis(template: string, emprestimo: Emprestimo): string {
  const mapa = montarMapaVariaveis(emprestimo)
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, chave) => {
    return Object.prototype.hasOwnProperty.call(mapa, chave) ? mapa[chave] : match
  })
}

function normalizarTelefoneBR(telefone: string | null | undefined): string {
  const digitos = onlyDigits(telefone)
  if (!digitos) return ''
  return digitos.startsWith('55') ? digitos : `55${digitos}`
}

function enviarCobrancaWhatsApp(params: {
  emprestimo: Emprestimo
  template?: string
  telefoneOverride?: string
  mensagemOverride?: string
}): ResultadoEnvioWhatsApp {
  const telefone = params.telefoneOverride ?? params.emprestimo.cliente?.telefone_1
  const fone = normalizarTelefoneBR(telefone)
  if (!fone) {
    return { ok: false, motivo: 'Cliente sem telefone válido para WhatsApp.' }
  }

  const mensagem =
    params.mensagemOverride ??
    renderizarMensagemVariaveis(
      params.template ?? templateCobranca.value,
      params.emprestimo
    )

  const url = `https://wa.me/${fone}?text=${encodeURIComponent(mensagem)}`
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return { ok: true, url, mensagem }
}

const previaTemplateCobranca = computed(() => {
  if (!emprestimoCobranca.value) return ''
  return renderizarMensagemVariaveis(templateCobranca.value, emprestimoCobranca.value)
})

watch(templateCobranca, (novoTemplate) => {
  if (emprestimoCobranca.value) {
    mensagemEditada.value = renderizarMensagemVariaveis(novoTemplate, emprestimoCobranca.value)
  }
})

watch(telefoneSelecionadoChave, (novaChave) => {
  if (novaChave === 'custom') {
    usandoTelefonePersonalizado.value = true
    return
  }
  usandoTelefonePersonalizado.value = false
  const encontrada = opcoesTelefoneCobranca.value.find((op) => op.chave === novaChave)
  if (encontrada) {
    telefoneCobranca.value = encontrada.numero
  }
})

async function abrirModalCobranca(emprestimo: Emprestimo) {
  emprestimoCobranca.value = emprestimo
  const opcoes = extrairTelefonesEmprestimo(emprestimo)
  opcoesTelefoneCobranca.value = opcoes

  if (opcoes.length > 0) {
    telefoneSelecionadoChave.value = opcoes[0].chave
    usandoTelefonePersonalizado.value = false
    telefoneCobranca.value = opcoes[0].numero
  } else {
    telefoneSelecionadoChave.value = 'custom'
    usandoTelefonePersonalizado.value = true
    telefoneCobranca.value = emprestimo.cliente?.telefone_1 || ''
  }

  pixCobrador.value = resolverPixCobrador(emprestimo)
  feedbackCobranca.value = null
  mensagemEditada.value = renderizarMensagemVariaveis(templateCobranca.value, emprestimo)

  const pixApi = await buscarPixConfiguracao()
  if (pixApi && emprestimoCobranca.value?.id === emprestimo.id) {
    mensagemEditada.value = renderizarMensagemVariaveis(templateCobranca.value, emprestimo)
  }
}

function fecharModalCobranca() {
  emprestimoCobranca.value = null
  feedbackCobranca.value = null
}

function abrirModalReparcelar(emprestimo: Emprestimo) {
  emprestimoReparcelar.value = emprestimo
  erroReparcelamento.value = null
  resumoReparcelamento.value = null

  const perKey = normalizeKey(emprestimo.periodicidade)
  const periodicidadeNormalizada: 'diario' | 'semanal' | 'quinzenal' | 'mensal' =
    perKey === 'diaria' || perKey === 'diario'
      ? 'diario'
      : perKey === 'semanal' || perKey === 'quinzenal' || perKey === 'mensal'
        ? perKey
        : 'mensal'

  const tipoDiarioKey = normalizeKey(emprestimo.tipo_cobranca_diaria)
  const tipoDiario: 'seg_sex' | 'seg_sab' | 'todos_os_dias' | 'personalizado' =
    tipoDiarioKey === 'seg_sab' ||
    tipoDiarioKey === 'todos_os_dias' ||
    tipoDiarioKey === 'personalizado'
      ? tipoDiarioKey
      : 'seg_sex'

  const diasExistentes = normalizarDiasCobranca(emprestimo.dias_cobranca)

  formReparcelar.value = {
    quantidade_parcelas: Math.max(1, Number(emprestimo.quantidade_parcelas) || 6),
    primeiro_vencimento: hojeIsoDate(),
    periodicidade: periodicidadeNormalizada,
    tipo_cobranca_diaria: tipoDiario,
    dias_cobranca: diasExistentes.length > 0 ? diasExistentes : [1, 2, 3, 4, 5],
    tipo_calculo: normalizeKey(emprestimo.tipo_calculo) === 'simples' ? 'simples' : 'price',
    taxa_juros_mensal: Number(emprestimo.taxa_juros_mensal ?? 0) || 0,
    valor_acrescimo: 0,
    valor_desconto: 0,
    valor_entrada: 0,
    data_entrada: hojeIsoDate(),
    observacoes: '',
  }
}

function fecharModalReparcelar() {
  if (reparcelando.value) return
  emprestimoReparcelar.value = null
  erroReparcelamento.value = null
  resumoReparcelamento.value = null
}

function toggleDiaReparcelar(dia: number) {
  const atual = formReparcelar.value.dias_cobranca
  if (atual.includes(dia)) {
    if (atual.length > 1) {
      formReparcelar.value.dias_cobranca = atual.filter((d) => d !== dia)
    }
  } else {
    formReparcelar.value.dias_cobranca = [...atual, dia].sort((a, b) => a - b)
  }
}

const saldoNegociadoEstimado = computed(() => {
  const base = calcularSaldoEstimadoEmAberto(emprestimoReparcelar.value)
  const acrescimo = Number(formReparcelar.value.valor_acrescimo || 0)
  const desconto = Number(formReparcelar.value.valor_desconto || 0)
  const entrada = Number(formReparcelar.value.valor_entrada || 0)
  return Number(Math.max(0, base + acrescimo - desconto - entrada).toFixed(2))
})

async function confirmarReparcelamento() {
  if (!emprestimoReparcelar.value) return

  reparcelando.value = true
  erroReparcelamento.value = null
  feedbackGlobal.value = null

  try {
    const payload: Record<string, unknown> = {
      quantidade_parcelas: Number(formReparcelar.value.quantidade_parcelas),
      primeiro_vencimento: formReparcelar.value.primeiro_vencimento,
      periodicidade: formReparcelar.value.periodicidade,
      tipo_calculo: formReparcelar.value.tipo_calculo,
      taxa_juros_mensal: Number(formReparcelar.value.taxa_juros_mensal || 0),
      valor_acrescimo: Number(formReparcelar.value.valor_acrescimo || 0),
      valor_desconto: Number(formReparcelar.value.valor_desconto || 0),
      valor_entrada: Number(formReparcelar.value.valor_entrada || 0),
      observacoes: formReparcelar.value.observacoes?.trim() || null,
    }

    if (Number(formReparcelar.value.valor_entrada || 0) > 0 && formReparcelar.value.data_entrada) {
      payload.data_entrada = formReparcelar.value.data_entrada
    }

    if (formReparcelar.value.periodicidade === 'diario') {
      payload.tipo_cobranca_diaria = formReparcelar.value.tipo_cobranca_diaria
      if (formReparcelar.value.tipo_cobranca_diaria === 'personalizado') {
        payload.dias_cobranca = formReparcelar.value.dias_cobranca
      }
    }

    const { data } = await api.post(
      `/emprestimos/${emprestimoReparcelar.value.id}/reparcelar`,
      payload,
    )

    const atualizado: Emprestimo | null = data?.data ?? null
    resumoReparcelamento.value = data?.resumo_reparcelamento ?? null

    if (atualizado) {
      emprestimos.value = emprestimos.value.map((item) =>
        item.id === atualizado.id ? atualizado : item,
      )
      if (emprestimoSelecionado.value?.id === atualizado.id) {
        emprestimoSelecionado.value = atualizado
      }
    }

    const resumo = data?.resumo_reparcelamento as ResumoReparcelamento | undefined
    const detalheResumo = resumo
      ? ` (${resumo.novas_parcelas_geradas}x de ${formatMoney(resumo.valor_nova_parcela)})`
      : ''

    feedbackGlobal.value =
      (data?.message || 'Empréstimo reparcelado com sucesso!') + detalheResumo

    emprestimoReparcelar.value = null
    erroReparcelamento.value = null
    resumoReparcelamento.value = null

    await fetchEmprestimos(currentPage.value)
  } catch (err: any) {
    const errors = err?.response?.data?.errors
    if (errors && typeof errors === 'object') {
      const primeiroErro = Object.values(errors).flat()[0]
      erroReparcelamento.value = String(primeiroErro || 'Falha de validação ao reparcelar.')
    } else {
      erroReparcelamento.value =
        err?.response?.data?.message || 'Não foi possível reparcelar o empréstimo.'
    }
  } finally {
    reparcelando.value = false
  }
}

function salvarTemplatePadrao() {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_TEMPLATE_KEY, templateCobranca.value)
  }
  feedbackCobranca.value = { tipo: 'ok', texto: 'Modelo guardado.' }
}

function restaurarTemplatePadrao() {
  templateCobranca.value = TEMPLATE_COBRANCA_PADRAO
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_TEMPLATE_KEY, TEMPLATE_COBRANCA_PADRAO)
  }
  feedbackCobranca.value = { tipo: 'ok', texto: 'Modelo padrão restaurado.' }
}

function inserirVariavelNoTemplate(chave: string) {
  const token = `{{${chave}}}`
  const el = templateTextareaRef.value
  if (!el) {
    templateCobranca.value += token
    return
  }

  const inicio = el.selectionStart ?? templateCobranca.value.length
  const fim = el.selectionEnd ?? templateCobranca.value.length
  templateCobranca.value =
    templateCobranca.value.slice(0, inicio) + token + templateCobranca.value.slice(fim)

  requestAnimationFrame(() => {
    el.focus()
    const pos = inicio + token.length
    el.setSelectionRange(pos, pos)
  })
}

function dispararWhatsAppModal() {
  if (!emprestimoCobranca.value) return
  const resultado = enviarCobrancaWhatsApp({
    emprestimo: emprestimoCobranca.value,
    template: templateCobranca.value,
    telefoneOverride: telefoneCobranca.value,
    mensagemOverride: mensagemEditada.value,
  })

  if (!resultado.ok) {
    feedbackCobranca.value = {
      tipo: 'erro',
      texto: resultado.motivo || 'Não foi possível abrir o WhatsApp.',
    }
    return
  }

  feedbackCobranca.value = {
    tipo: 'ok',
    texto: 'WhatsApp aberto com a mensagem pronta para envio.',
  }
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
        lista = acumulados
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

function dispararBusca() {
  currentPage.value = 1
  fetchEmprestimos(1)
}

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
  buscarPixConfiguracao()
})
</script>

<template>
  <AdminLayout>
    <div class="space-y-6 p-4 sm:p-6">
      <div
        v-if="feedbackGlobal"
        class="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
      >
        <span>{{ feedbackGlobal }}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Fechar"
          aria-label="Fechar"
          class="text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
          @click="feedbackGlobal = null"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <div
        v-if="avisoBuscaLocal"
        class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
      >
        {{ avisoBuscaLocal }}
      </div>

      <div
        v-if="errorMessage"
        class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <!-- Mobile: Cards separados -->
      <div class="space-y-3 md:hidden">
        <div
          class="flex items-center justify-between rounded-2xl border border-gray-200 bg-white px-4 py-3.5 dark:border-gray-800 dark:bg-white/3"
        >
          <div>
            <h1 class="text-lg font-semibold text-gray-800 dark:text-white/90">Empréstimos</h1>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ total }} {{ total === 1 ? 'empréstimo encontrado' : 'empréstimos encontrados' }}
            </p>
          </div>
          <Button :as="RouterLink" to="/emprestimos/criar" size="sm">Novo Empréstimo</Button>
        </div>

        <!-- Card de Busca / Filtros (Mobile) -->
        <div
          class="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/3"
        >
          <div>
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Buscar
            </label>
            <Input
              v-model="search"
              type="text"
              placeholder="ID, cliente, CPF ou valor..."
              @keydown.enter.prevent="dispararBusca"
            />
          </div>

          <div>
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Periodicidade
            </label>
            <Select v-model="periodicidadeFilterModel">
              <SelectTrigger class="h-10 w-full cursor-pointer">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="item in periodicidadeFilterOptions"
                    :key="item.value"
                    :value="item.value"
                  >
                    {{ item.label }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Status
            </label>
            <Select v-model="statusFilterModel">
              <SelectTrigger class="h-10 w-full cursor-pointer">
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

          <Button type="button" :disabled="loading" class="w-full" @click="dispararBusca">
            <Icon v-if="loading" icon="lucide:loader-2" class="h-4 w-4 animate-spin" />
            <Icon v-else icon="lucide:search" class="h-4 w-4" />
            {{ loading ? 'A buscar...' : 'Buscar' }}
          </Button>
        </div>

        <div
          v-if="loading && emprestimos.length === 0"
          class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400"
        >
          A carregar empréstimos...
        </div>

        <div
          v-else-if="emprestimos.length === 0"
          class="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400"
        >
          Nenhum empréstimo encontrado.
        </div>

        <div
          v-for="(emprestimo, index) in emprestimos"
          :key="emprestimo?.id ?? `emp-m-${index}`"
          class="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/3"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <img
                v-if="getDocumentUrl(emprestimo.cliente?.selfie_cliente)"
                :src="getDocumentUrl(emprestimo.cliente?.selfie_cliente)!"
                :alt="nomeCliente(emprestimo)"
                class="h-10 w-10 shrink-0 rounded-full object-cover"
                loading="lazy"
              />
              <div
                v-else
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-200"
              >
                {{ nomeCliente(emprestimo).slice(0, 2).toUpperCase() }}
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-gray-800 dark:text-white/90">
                  {{ nomeCliente(emprestimo) }}
                </p>
                <p class="text-xs text-gray-500 dark:text-gray-400">
                  #{{ emprestimo.id }} · Cliente #{{ emprestimo.cliente_id }}
                </p>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
              :class="statusBadgeClass(emprestimo.status)"
            >
              {{ formatStatus(emprestimo.status) }}
            </span>
          </div>

          <div
            class="space-y-1.5 rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-white/5"
          >
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">CPF</span>
              <span class="font-mono font-medium text-gray-800 dark:text-gray-200">
                {{ formatCpf(emprestimo.cliente?.cpf) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Principal</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ formatMoney(emprestimo.valor_principal) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Parcelas</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ emprestimo.quantidade_parcelas }}x de {{ formatMoney(emprestimo.valor_parcela) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">Valor Total</span>
              <span class="font-semibold text-gray-800 dark:text-gray-200">
                {{ formatMoney(emprestimo.valor_total) }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500 dark:text-gray-400">1º Vencimento</span>
              <span class="font-medium text-gray-800 dark:text-gray-200">
                {{ formatDate(emprestimo.primeiro_vencimento) }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-2 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="w-full border-none bg-slate-100 text-slate-700 shadow-xs hover:bg-slate-200"
              @click="abrirDetalhes(emprestimo)"
            >
              <Icon icon="lucide:eye" class="h-4 w-4" />
              Detalhes
            </Button>

            <Button
              v-if="podePagarParcela(emprestimo)"
              type="button"
              variant="outline"
              size="sm"
              class="w-full border-none bg-amber-50 text-amber-700 shadow-xs hover:bg-amber-100"
              @click="abrirModalReparcelar(emprestimo)"
            >
              <Icon icon="lucide:repeat" class="h-4 w-4" />
              Reparcelar
            </Button>

            <Button
              v-if="podePagarParcela(emprestimo)"
              type="button"
              variant="outline"
              size="sm"
              class="w-full border-none bg-emerald-50 text-emerald-600 shadow-xs hover:bg-emerald-100"
              @click="abrirModalCobranca(emprestimo)"
            >
              <Icon icon="ic:baseline-whatsapp" class="h-4 w-4" />
              WhatsApp
            </Button>

            <Button
              v-if="podePagarParcela(emprestimo)"
              :as="RouterLink"
              :to="{ name: 'EditarEmprestimos', params: { id: emprestimo.id } }"
              size="sm"
              class="w-full bg-slate-900 text-white shadow-xs hover:bg-slate-800"
            >
              <Icon icon="lucide:banknote" class="h-4 w-4" />
              Pagar Parcela
            </Button>

            <Button
              v-if="podeExcluirEmprestimo(emprestimo)"
              type="button"
              variant="outline"
              size="sm"
              class="w-full border-none bg-rose-50 text-rose-700 shadow-xs hover:bg-rose-100"
              @click="abrirModalExcluir(emprestimo)"
            >
              <Icon icon="lucide:trash-2" class="h-4 w-4" />
              Excluir
            </Button>
          </div>
        </div>
      </div>

      <!-- Desktop: Componente de Tabela -->
      <div
        :class="
          cn(
            'hidden overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 pt-4 pb-3 sm:px-6 md:block dark:border-gray-800 dark:bg-white/3',
          )
        "
      >
        <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 class="text-lg font-semibold text-gray-800 dark:text-white/90">Empréstimos</h1>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ total }} {{ total === 1 ? 'empréstimo encontrado' : 'empréstimos encontrados' }}
            </p>
          </div>

          <div class="flex items-center gap-3">
            <Button :as="RouterLink" to="/emprestimos/criar">Novo Empréstimo</Button>
          </div>
        </div>

        <!-- Filtros sempre visíveis (sem borda/fundo distinto no desktop) -->
        <div class="mb-8 mt-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div class="min-w-0 flex-1">
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Buscar
              </label>
              <Input
                v-model="search"
                type="text"
                placeholder="ID, cliente, CPF ou valor..."
                @keydown.enter.prevent="dispararBusca"
              />
            </div>

            <div class="w-full shrink-0 sm:w-44">
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Periodicidade
              </label>
              <Select v-model="periodicidadeFilterModel">
                <SelectTrigger class="h-10 w-full cursor-pointer">
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem
                      v-for="item in periodicidadeFilterOptions"
                      :key="item.value"
                      :value="item.value"
                    >
                      {{ item.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div class="w-full shrink-0 sm:w-44">
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Status
              </label>
              <Select v-model="statusFilterModel">
                <SelectTrigger class="h-10 w-full cursor-pointer">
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
                  Principal
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Parcelas
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  Valor Total
                </TableCell>
                <TableCell
                  is-header
                  class="py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400"
                >
                  1º Vencimento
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
              <TableRow v-if="loading && emprestimos.length === 0">
                <TableCell colspan="8" class="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                  A carregar empréstimos...
                </TableCell>
              </TableRow>

              <TableRow v-else-if="emprestimos.length === 0">
                <TableCell colspan="8" class="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                  Nenhum empréstimo encontrado.
                </TableCell>
              </TableRow>

              <TableRow
                v-for="(emprestimo, index) in emprestimos"
                :key="emprestimo?.id ?? `emp-${index}`"
                class="transition hover:bg-gray-50/70 dark:hover:bg-white/5"
              >
                <TableCell class="whitespace-nowrap py-3.5 ps-4 font-mono text-xs text-gray-500 sm:ps-6 dark:text-gray-400">
                  #{{ emprestimo.id }}
                </TableCell>

                <TableCell class="py-3.5">
                  <div class="flex items-center gap-3">
                    <img
                      v-if="getDocumentUrl(emprestimo.cliente?.selfie_cliente)"
                      :src="getDocumentUrl(emprestimo.cliente?.selfie_cliente)!"
                      :alt="nomeCliente(emprestimo)"
                      class="h-9 w-9 shrink-0 rounded-full object-cover"
                      loading="lazy"
                    />
                    <div
                      v-else
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-200"
                    >
                      {{ nomeCliente(emprestimo).slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium text-gray-800 dark:text-white/90">
                        {{ nomeCliente(emprestimo) }}
                      </p>
                      <p class="truncate text-xs text-gray-500 dark:text-gray-400">
                        Cliente ID #{{ emprestimo.cliente_id }}
                        <span v-if="emprestimo.cliente?.cpf"> · {{ formatCpf(emprestimo.cliente.cpf) }}</span>
                      </p>
                    </div>
                  </div>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm font-medium text-gray-700 dark:text-gray-300">
                  {{ formatMoney(emprestimo.valor_principal) }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm text-gray-700 dark:text-gray-300">
                  <span class="font-medium text-gray-800 dark:text-white/90">{{ emprestimo.quantidade_parcelas }}x</span>
                  <span class="text-gray-500 dark:text-gray-400"> de {{ formatMoney(emprestimo.valor_parcela) }}</span>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm font-semibold text-gray-800 dark:text-white/90">
                  {{ formatMoney(emprestimo.valor_total) }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 text-sm text-gray-700 dark:text-gray-300">
                  {{ formatDate(emprestimo.primeiro_vencimento) }}
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                    :class="statusBadgeClass(emprestimo.status)"
                  >
                    {{ formatStatus(emprestimo.status) }}
                  </span>
                </TableCell>

                <TableCell class="whitespace-nowrap py-3.5 pe-4 text-end sm:pe-6">
                  <div class="grid grid-cols-2 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title="Detalhes"
                      aria-label="Detalhes"
                      class="w-full border-none bg-slate-100 text-slate-700 shadow-xs hover:bg-slate-200"
                      @click="abrirDetalhes(emprestimo)"
                    >
                      <Icon icon="lucide:eye" class="h-4 w-4" />
                    </Button>

                    <Button
                      v-if="podePagarParcela(emprestimo)"
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title="Reparcelar"
                      aria-label="Reparcelar"
                      class="w-full border-none bg-amber-50 text-amber-700 shadow-xs hover:bg-amber-100"
                      @click="abrirModalReparcelar(emprestimo)"
                    >
                      <Icon icon="lucide:repeat" class="h-4 w-4" />
                    </Button>

                    <Button
                      v-if="podePagarParcela(emprestimo)"
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title="WhatsApp"
                      aria-label="WhatsApp"
                      class="w-full border-none bg-emerald-50 text-emerald-600 shadow-xs hover:bg-emerald-100"
                      @click="abrirModalCobranca(emprestimo)"
                    >
                      <Icon icon="ic:baseline-whatsapp" class="h-4 w-4" />
                    </Button>

                    <Button
                      v-if="podePagarParcela(emprestimo)"
                      :as="RouterLink"
                      :to="{ name: 'EditarEmprestimos', params: { id: emprestimo.id } }"
                      size="icon-sm"
                      title="Pagar Parcela"
                      aria-label="Pagar Parcela"
                      class="w-full bg-slate-900 text-white shadow-xs hover:bg-slate-800"
                    >
                      <Icon icon="lucide:banknote" class="h-4 w-4" />
                    </Button>

                    <Button
                      v-if="podeExcluirEmprestimo(emprestimo)"
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title="Excluir empréstimo"
                      aria-label="Excluir empréstimo"
                      class="w-full border-none bg-rose-50 text-rose-700 shadow-xs hover:bg-rose-100"
                      @click="abrirModalExcluir(emprestimo)"
                    >
                      <Icon icon="lucide:trash-2" class="h-4 w-4" />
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

      <!-- Modal Confirmar Exclusão -->
      <div
        v-if="emprestimoExcluir"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalExcluir"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col justify-between overflow-y-auto rounded-none border border-gray-200 bg-white p-5 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:justify-start sm:rounded-2xl sm:p-6 dark:border-gray-800 dark:bg-gray-900">
          <div>
            <div class="flex items-start justify-between border-b border-gray-100 pb-4 dark:border-gray-800">
              <div>
                <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Excluir Empréstimo · #{{ emprestimoExcluir.id }}
                </h2>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  Esta ação não pode ser desfeita.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :disabled="excluindo"
                title="Fechar"
                aria-label="Fechar"
                @click="fecharModalExcluir"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
              </Button>
            </div>

            <div class="mt-4 space-y-3 text-sm text-gray-700 dark:text-gray-300">
              <p>
                Tem a certeza de que pretende excluir o empréstimo de
                <strong class="text-gray-900 dark:text-white">{{ nomeCliente(emprestimoExcluir) }}</strong>
                no valor total de
                <strong class="text-gray-900 dark:text-white">{{ formatMoney(emprestimoExcluir.valor_total) }}</strong>?
              </p>

              <p
                v-if="erroExclusao"
                class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {{ erroExclusao }}
              </p>
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 border-t border-gray-100 pt-4 sm:mt-4 sm:border-0 sm:pt-2 dark:border-gray-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="excluindo"
              class="flex-1 sm:flex-initial"
              @click="fecharModalExcluir"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              :disabled="excluindo"
              class="flex-1 sm:flex-initial"
              @click="confirmarExclusao"
            >
              <Icon
                :icon="excluindo ? 'lucide:loader-2' : 'lucide:trash-2'"
                class="h-4 w-4"
                :class="{ 'animate-spin': excluindo }"
              />
              {{ excluindo ? 'A excluir...' : 'Confirmar exclusão' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Modal Reparcelamento -->
      <div
        v-if="emprestimoReparcelar"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalReparcelar"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                Reparcelar Empréstimo · #{{ emprestimoReparcelar.id }}
              </h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                {{ nomeCliente(emprestimoReparcelar) }} · Saldo estimado em aberto:
                <strong class="text-gray-800 dark:text-white/90">{{ formatMoney(calcularSaldoEstimadoEmAberto(emprestimoReparcelar)) }}</strong>
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalReparcelar"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm sm:px-6">
            <div class="grid grid-cols-1 gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs sm:grid-cols-3 dark:border-gray-800 dark:bg-white/5">
              <div>
                <span class="text-gray-500 dark:text-gray-400">Saldo em aberto</span>
                <p class="font-semibold text-gray-800 dark:text-white/90">
                  {{ formatMoney(calcularSaldoEstimadoEmAberto(emprestimoReparcelar)) }}
                </p>
              </div>
              <div>
                <span class="text-gray-500 dark:text-gray-400">Saldo negociado estimado</span>
                <p class="font-semibold text-amber-700 dark:text-amber-300">{{ formatMoney(saldoNegociadoEstimado) }}</p>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Novas parcelas</label>
                <Input
                  v-model.number="formReparcelar.quantidade_parcelas"
                  type="number"
                  min="1"
                  max="120"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">1º vencimento</label>
                <Input
                  v-model="formReparcelar.primeiro_vencimento"
                  type="date"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Periodicidade</label>
                <Select v-model="formReparcelar.periodicidade">
                  <SelectTrigger class="h-10 w-full cursor-pointer">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem
                        v-for="item in reparcelarPeriodicidadeOptions"
                        :key="item.value"
                        :value="item.value"
                      >
                        {{ item.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div
              v-if="formReparcelar.periodicidade === 'diario'"
              class="space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 dark:border-gray-800 dark:bg-white/5"
            >
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Cobrança diária</label>
                <Select v-model="formReparcelar.tipo_cobranca_diaria">
                  <SelectTrigger class="h-10 w-full cursor-pointer">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem
                        v-for="item in reparcelarCobrancaDiariaOptions"
                        :key="item.value"
                        :value="item.value"
                      >
                        {{ item.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div v-if="formReparcelar.tipo_cobranca_diaria === 'personalizado'" class="flex flex-wrap gap-1.5">
                <Button
                  v-for="dia in [1, 2, 3, 4, 5, 6, 7]"
                  :key="dia"
                  type="button"
                  size="xs"
                  :variant="formReparcelar.dias_cobranca.includes(dia) ? 'default' : 'outline'"
                  @click="toggleDiaReparcelar(dia)"
                >
                  {{ LABELS_DIA_SEMANA[dia] }}
                </Button>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Taxa juros mensal (%)</label>
                <Input
                  v-model.number="formReparcelar.taxa_juros_mensal"
                  type="number"
                  step="0.01"
                  min="0"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Acréscimo (R$)</label>
                <Input
                  v-model.number="formReparcelar.valor_acrescimo"
                  type="number"
                  step="0.01"
                  min="0"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Desconto (R$)</label>
                <Input
                  v-model.number="formReparcelar.valor_desconto"
                  type="number"
                  step="0.01"
                  min="0"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Entrada (R$)</label>
                <Input
                  v-model.number="formReparcelar.valor_entrada"
                  type="number"
                  step="0.01"
                  min="0"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Data da entrada</label>
                <Input
                  v-model="formReparcelar.data_entrada"
                  type="date"
                />
              </div>
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Observações da renegociação</label>
              <textarea
                v-model="formReparcelar.observacoes"
                rows="2"
                placeholder="Ex.: Acordo fechado com entrada no PIX..."
                class="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 focus:outline-none dark:border-gray-800 dark:bg-white/5 dark:text-white/90"
              />
            </div>

            <p
              v-if="erroReparcelamento"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {{ erroReparcelamento }}
            </p>
          </div>

          <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="reparcelando"
              class="flex-1 sm:flex-initial"
              @click="fecharModalReparcelar"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              :disabled="reparcelando"
              class="flex-1 bg-amber-600 text-white hover:bg-amber-700 sm:flex-initial"
              @click="confirmarReparcelamento"
            >
              <Icon
                :icon="reparcelando ? 'lucide:loader-2' : 'lucide:check'"
                class="h-4 w-4"
                :class="{ 'animate-spin': reparcelando }"
              />
              {{ reparcelando ? 'A reparcelar...' : 'Confirmar reparcelamento' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Modal Cobrança WhatsApp -->
      <div
        v-if="emprestimoCobranca"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalCobranca"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                Cobrança via WhatsApp · #{{ emprestimoCobranca.id }}
              </h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                {{ nomeCliente(emprestimoCobranca) }} · Cliente #{{ emprestimoCobranca.cliente_id }}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalCobranca"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm sm:px-6">
            <div class="space-y-2">
              <label
                for="select-numero-whatsapp"
                class="block text-xs font-medium text-gray-600 dark:text-gray-400"
              >
                Selecionar número para envio
              </label>
              <Select v-model="telefoneSelecionadoChave">
                <SelectTrigger id="select-numero-whatsapp" class="h-10 w-full cursor-pointer">
                  <SelectValue placeholder="Selecione um número" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem
                      v-for="op in opcoesTelefoneCobranca"
                      :key="op.chave"
                      :value="op.chave"
                    >
                      {{ op.label }}
                    </SelectItem>
                    <SelectItem value="custom">Outro número (digitar manualmente)</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              <div v-if="usandoTelefonePersonalizado || opcoesTelefoneCobranca.length === 0">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  Telefone (DDD + número)
                </label>
                <Input
                  v-model="telefoneCobranca"
                  type="text"
                  placeholder="Ex.: 65999999999"
                />
              </div>
            </div>

            <div>
              <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label class="text-xs font-medium text-gray-600 dark:text-gray-400">Modelo com variáveis</label>
                <div class="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    title="Restaurar padrão"
                    aria-label="Restaurar padrão"
                    @click="restaurarTemplatePadrao"
                  >
                    <Icon icon="lucide:rotate-ccw" class="h-3.5 w-3.5" />
                    Restaurar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    title="Guardar modelo"
                    aria-label="Guardar modelo"
                    @click="salvarTemplatePadrao"
                  >
                    <Icon icon="lucide:save" class="h-3.5 w-3.5" />
                    Guardar
                  </Button>
                </div>
              </div>

              <div class="mb-2 flex flex-wrap gap-1.5">
                <Button
                  v-for="v in VARIAVEIS_DISPONIVEIS"
                  :key="v.key"
                  type="button"
                  variant="outline"
                  size="xs"
                  :title="v.label"
                  class="h-auto px-2 py-0.5 font-mono text-[11px]"
                  @click="inserirVariavelNoTemplate(v.key)"
                >
                  {{ v.token }}
                </Button>
              </div>

              <textarea
                ref="templateTextareaRef"
                v-model="templateCobranca"
                rows="4"
                class="w-full rounded-xl border border-gray-200 bg-white p-3 font-mono text-xs text-gray-800 focus:outline-none dark:border-gray-800 dark:bg-white/5 dark:text-white/90"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Pré-visualização do modelo
              </label>
              <div class="whitespace-pre-line rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs text-gray-700 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                {{ previaTemplateCobranca }}
              </div>
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Mensagem final (editável antes do envio)
              </label>
              <textarea
                v-model="mensagemEditada"
                rows="4"
                class="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 focus:outline-none dark:border-gray-800 dark:bg-white/5 dark:text-white/90"
              />
            </div>

            <p
              v-if="feedbackCobranca"
              class="rounded-lg px-3 py-2 text-xs"
              :class="
                feedbackCobranca.tipo === 'ok'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
              "
            >
              {{ feedbackCobranca.texto }}
            </p>
          </div>

          <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="flex-1 sm:flex-initial"
              @click="fecharModalCobranca"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              class="flex-1 bg-emerald-600 text-white hover:bg-emerald-700 sm:flex-initial"
              @click="dispararWhatsAppModal"
            >
              <Icon icon="ic:baseline-whatsapp" class="h-4 w-4" />
              Enviar no WhatsApp
            </Button>
          </div>
        </div>
      </div>

      <!-- Modal Detalhes -->
      <div
        v-if="emprestimoSelecionado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharDetalhes"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="shrink-0 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div class="flex items-center justify-between gap-3">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Empréstimo #{{ emprestimoSelecionado.id }}
                </h2>
                <span
                  class="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                  :class="statusBadgeClass(emprestimoSelecionado.status)"
                >
                  {{ formatStatus(emprestimoSelecionado.status) }}
                </span>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                title="Fechar detalhes"
                aria-label="Fechar detalhes"
                @click="fecharDetalhes"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
              </Button>
            </div>

            <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {{ nomeCliente(emprestimoSelecionado) }} · Cliente #{{ emprestimoSelecionado.cliente_id }}
            </p>
          </div>

          <div class="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div class="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
              <div class="space-y-2">
                <h3 class="font-semibold text-gray-800 dark:text-white/90">Valores e Taxas</h3>
                <p><span class="text-gray-500">Valor Principal:</span> {{ formatMoney(emprestimoSelecionado.valor_principal) }}</p>
                <p><span class="text-gray-500">Taxa de Juros Mensal:</span> {{ formatPercent(emprestimoSelecionado.taxa_juros_mensal) }}</p>
                <p><span class="text-gray-500">Taxa de Abertura:</span> {{ formatMoney(emprestimoSelecionado.taxa_abertura) }}</p>
                <p><span class="text-gray-500">Valor da Parcela:</span> {{ formatMoney(emprestimoSelecionado.valor_parcela) }}</p>
                <p><span class="text-gray-500">Valor Total:</span> <strong class="text-gray-900 dark:text-white">{{ formatMoney(emprestimoSelecionado.valor_total) }}</strong></p>

                <div class="space-y-1 border-t border-gray-100 pt-2 dark:border-gray-800">
                  <p class="text-xs font-semibold text-gray-700 dark:text-gray-300">Mora e Multa por Atraso</p>
                  <p><span class="text-gray-500">Multa:</span> {{ formatPercent(emprestimoSelecionado.multa_percentual ?? 0) }}</p>
                  <p><span class="text-gray-500">Mora / dia:</span> {{ formatPercent(emprestimoSelecionado.mora_diaria_percentual ?? 0) }}</p>
                  <p><span class="text-gray-500">Mora Mínima:</span> {{ formatMoney(emprestimoSelecionado.mora_minima ?? 0) }}</p>
                  <p><span class="text-gray-500">Carência:</span> {{ emprestimoSelecionado.carencia_dias ?? 0 }} dias</p>
                  <p><span class="text-gray-500">Teto da Dívida:</span> {{ emprestimoSelecionado.teto_divida ?? 0 }}× emprestado</p>
                </div>
              </div>

              <div class="space-y-2">
                <h3 class="font-semibold text-gray-800 dark:text-white/90">Condições e Datas</h3>
                <p><span class="text-gray-500">Quantidade de Parcelas:</span> {{ emprestimoSelecionado.quantidade_parcelas }}x</p>
                <p><span class="text-gray-500">Periodicidade:</span> {{ formatPeriodicidade(emprestimoSelecionado.periodicidade) }}</p>
                <p v-if="isPeriodicidadeDiaria(emprestimoSelecionado.periodicidade)">
                  <span class="text-gray-500">Dias de Cobrança:</span> {{ formatDiasCobranca(emprestimoSelecionado) }}
                </p>
                <p><span class="text-gray-500">Data de Contratação:</span> {{ formatDate(emprestimoSelecionado.data_contratacao) }}</p>
                <p><span class="text-gray-500">Primeiro Vencimento:</span> {{ formatDate(emprestimoSelecionado.primeiro_vencimento) }}</p>
              </div>
            </div>

            <div
              v-if="emprestimoSelecionado.parcelas && emprestimoSelecionado.parcelas.length > 0"
              class="mt-6"
            >
              <h3 class="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">Parcelas</h3>
              <div class="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                <table class="min-w-full text-left text-xs">
                  <thead class="border-b border-gray-100 font-semibold uppercase text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <tr>
                      <th class="px-3 py-2">#</th>
                      <th class="px-3 py-2">Vencimento</th>
                      <th class="px-3 py-2">Valor</th>
                      <th class="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                    <tr v-for="(parcela, idx) in emprestimoSelecionado.parcelas" :key="parcela.id ?? idx">
                      <td class="px-3 py-2 font-mono">{{ parcela.numero ?? parcela.numero_parcela ?? idx + 1 }}</td>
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
              class="mt-5 whitespace-pre-line rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400"
            >
              <strong class="text-gray-800 dark:text-white/90">Observações:</strong> {{ emprestimoSelecionado.observacoes }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>