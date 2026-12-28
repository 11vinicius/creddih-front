<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { useTheme } from '@/composables/useTheme'

type TabId = 'dados' | 'parcelas' | 'revisao'
type Periodicidade = 'diario' | 'semanal' | 'quinzenal' | 'mensal'
type TipoCobrancaDiaria = 'seg_sex' | 'seg_sab' | 'todos_os_dias'
type StatusEmprestimo = 'ativo' | 'pendente' | 'quitado' | 'cancelado'

interface ClienteOption {
  id: number
  nome_completo: string
  cpf?: string
}

interface ParcelaPayload {
  numero: number
  vencimento: string
  valor: number
}

const OPCOES_DIAS_SEMANA: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
]

const PRESETS_DIAS: Record<TipoCobrancaDiaria, number[]> = {
  seg_sex: [1, 2, 3, 4, 5],
  seg_sab: [1, 2, 3, 4, 5, 6],
  todos_os_dias: [1, 2, 3, 4, 5, 6, 7],
}

const periodicidadeOptions: Array<{ value: Periodicidade; label: string }> = [
  { value: 'diario', label: 'Diária' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'mensal', label: 'Mensal' },
]

const tipoCobrancaDiariaOptions: Array<{ value: TipoCobrancaDiaria; label: string }> = [
  { value: 'seg_sex', label: 'Segunda a sexta' },
  { value: 'seg_sab', label: 'Segunda a sábado' },
  { value: 'todos_os_dias', label: 'Todos os dias (seg a dom)' },
]

const statusOptions: Array<{ value: StatusEmprestimo; label: string }> = [
  { value: 'ativo', label: 'Ativo' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'quitado', label: 'Quitado' },
  { value: 'cancelado', label: 'Cancelado' },
]

const router = useRouter()

let themeContext: ReturnType<typeof useTheme> | null = null
try {
  themeContext = useTheme()
} catch {
  themeContext = null
}
const isDarkMode = computed(() => themeContext?.isDarkMode.value ?? false)

const activeTab = ref<TabId>('dados')
const isSubmitting = ref(false)
const isLoadingClientes = ref(false)
const successMessage = ref('')
const errorMessage = ref('')
const stepErrorMessage = ref('')
const parcelasEditadasManualmente = ref(false)

const clienteSearch = ref('')
const clienteDropdownOpen = ref(false)
const clienteComboboxRef = ref<HTMLElement | null>(null)

let redirectTimeout: ReturnType<typeof setTimeout> | null = null

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'dados', label: 'Dados do empréstimo' },
  { id: 'parcelas', label: 'Parcelas' },
  { id: 'revisao', label: 'Revisão e envio' },
]

function hojeISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function formatarDataBR(dataISO?: string): string {
  if (!dataISO) return '—'
  const partes = dataISO.slice(0, 10).split('-')
  if (partes.length !== 3) return dataISO
  const [ano, mes, dia] = partes
  return `${dia}/${mes}/${ano}`
}

function parseDataUTC(dataISO: string): Date {
  const [y, m, d] = dataISO.split('-').map(Number)
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1))
}

function dayOfWeekIsoUTC(dataISO: string): number {
  const day = parseDataUTC(dataISO).getUTCDay()
  return day === 0 ? 7 : day
}

function adicionarDias(dataISO: string, dias: number): string {
  const dt = parseDataUTC(dataISO)
  dt.setUTCDate(dt.getUTCDate() + dias)
  return dt.toISOString().slice(0, 10)
}

function adicionarMeses(dataISO: string, meses: number): string {
  const [y, m, d] = dataISO.split('-').map(Number)
  const baseYear = y || 1970
  const targetMonthIndex = (m || 1) - 1 + meses
  const targetYear = baseYear + Math.floor(targetMonthIndex / 12)
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12
  const ultimoDiaDoMes = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const diaSeguro = Math.min(d || 1, ultimoDiaDoMes)
  return new Date(Date.UTC(targetYear, targetMonth, diaSeguro)).toISOString().slice(0, 10)
}

function arredondar2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

function normalizarTexto(texto?: string): string {
  if (!texto) return ''
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function somenteDigitos(valor?: string): string {
  return (valor || '').replace(/\D/g, '')
}

function formatarCpf(cpf?: string): string {
  if (!cpf) return ''
  const digits = somenteDigitos(cpf)
  if (digits.length !== 11) return cpf.trim()
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatarClienteOption(cli: ClienteOption): string {
  const cpfFormatado = formatarCpf(cli.cpf)
  return cpfFormatado
    ? `#${cli.id} — ${cli.nome_completo} (${cpfFormatado})`
    : `#${cli.id} — ${cli.nome_completo}`
}

const form = reactive({
  cliente_id: '',
  valor_principal: '0',
  taxa_juros_mensal: '0',
  multa_percentual: '3.0',
  mora_diaria_percentual: '3.0',
  mora_minima: '3.00',
  carencia_dias: '0',
  teto_divida: '5',
  quantidade_parcelas: '0',
  periodicidade: 'mensal' as Periodicidade,
  tipo_cobranca_diaria: 'seg_sex' as TipoCobrancaDiaria,
  dias_cobranca: [...PRESETS_DIAS.seg_sex] as number[],
  tipo_calculo: 'price',
  data_contratacao: hojeISO(),
  primeiro_vencimento: adicionarMeses(hojeISO(), 1),
  taxa_abertura: '0',
  status: 'ativo' as StatusEmprestimo,
  observacoes: '',
})

const clientes = ref<ClienteOption[]>([])
const parcelas = ref<ParcelaPayload[]>([])

const clienteSelecionado = computed(() =>
  clientes.value.find((c) => String(c.id) === String(form.cliente_id)) ?? null,
)

const clientesFiltrados = computed<ClienteOption[]>(() => {
  const termo = clienteSearch.value.trim()
  if (!termo) return clientes.value

  const termoNorm = normalizarTexto(termo)
  const termoDigitos = somenteDigitos(termo)

  return clientes.value.filter((cli) => {
    const nomeMatch = normalizarTexto(cli.nome_completo).includes(termoNorm)
    const idMatch = String(cli.id).includes(termoNorm)
    const cpfDigitos = somenteDigitos(cli.cpf)
    const cpfMatch = termoDigitos.length > 0 && cpfDigitos.includes(termoDigitos)
    return nomeMatch || idMatch || cpfMatch
  })
})

function abrirBuscaCliente() {
  clienteDropdownOpen.value = true
}

function onClienteSearchInput() {
  stepErrorMessage.value = ''
  clienteDropdownOpen.value = true

  if (clienteSelecionado.value) {
    const labelAtual = formatarClienteOption(clienteSelecionado.value)
    if (clienteSearch.value !== labelAtual) {
      form.cliente_id = ''
    }
  }
}

function selecionarCliente(cli: ClienteOption) {
  form.cliente_id = String(cli.id)
  clienteSearch.value = formatarClienteOption(cli)
  clienteDropdownOpen.value = false
  stepErrorMessage.value = ''
}

function limparClienteSelecionado() {
  form.cliente_id = ''
  clienteSearch.value = ''
  clienteDropdownOpen.value = true
  stepErrorMessage.value = ''
}

function handleClickOutside(event: MouseEvent) {
  const target = event.target as Node | null
  if (clienteComboboxRef.value && target && !clienteComboboxRef.value.contains(target)) {
    clienteDropdownOpen.value = false
    if (clienteSelecionado.value) {
      clienteSearch.value = formatarClienteOption(clienteSelecionado.value)
    }
  }
}

watch(
  () => form.cliente_id,
  (novoId) => {
    if (!novoId) return
    const encontrado = clientes.value.find((c) => String(c.id) === String(novoId))
    if (encontrado) {
      clienteSearch.value = formatarClienteOption(encontrado)
    }
  },
)

const diasAtivosDiarios = computed<number[]>(() => {
  if (form.periodicidade !== 'diario') return []
  return PRESETS_DIAS[form.tipo_cobranca_diaria] ?? PRESETS_DIAS.seg_sex
})

const resumoDiasCobranca = computed(() => {
  if (form.periodicidade !== 'diario') return null
  const labels = diasAtivosDiarios.value
    .map((d) => OPCOES_DIAS_SEMANA.find((op) => op.value === d)?.label)
    .filter(Boolean)

  if (labels.length === 0) return 'Nenhum dia selecionado'

  const presetLabel =
    form.tipo_cobranca_diaria === 'seg_sex'
      ? 'Segunda a sexta'
      : form.tipo_cobranca_diaria === 'seg_sab'
        ? 'Segunda a sábado'
        : 'Todos os dias'

  return `${presetLabel} (${labels.join(', ')})`
})

watch(
  () => form.tipo_cobranca_diaria,
  (tipo) => {
    form.dias_cobranca = [...(PRESETS_DIAS[tipo] ?? PRESETS_DIAS.seg_sex)]
    stepErrorMessage.value = ''
  },
)

watch(
  () => form.periodicidade,
  (nova) => {
    if (nova === 'diario') {
      if (!form.tipo_cobranca_diaria) {
        form.tipo_cobranca_diaria = 'seg_sex'
      }
      form.dias_cobranca = [...(PRESETS_DIAS[form.tipo_cobranca_diaria] ?? PRESETS_DIAS.seg_sex)]
    }
  },
)

const valorParcelaResumo = computed(() => {
  if (parcelas.value.length === 0) return 0
  const soma = parcelas.value.reduce((acc, p) => acc + (Number(p.valor) || 0), 0)
  return arredondar2(soma / parcelas.value.length)
})

const valorTotalResumo = computed(() => {
  const taxaAbertura = Number(form.taxa_abertura) || 0
  const somaParcelas = parcelas.value.reduce((acc, p) => acc + (Number(p.valor) || 0), 0)
  return arredondar2(somaParcelas + taxaAbertura)
})

function gerarDatasParcelas(base: string, qtd: number, periodicidade: Periodicidade): string[] {
  if (periodicidade !== 'diario') {
    return Array.from({ length: qtd }, (_, i) => {
      if (i === 0) return base
      if (periodicidade === 'semanal') return adicionarDias(base, i * 7)
      if (periodicidade === 'quinzenal') return adicionarDias(base, i * 15)
      return adicionarMeses(base, i)
    })
  }

  const permitidos = new Set(diasAtivosDiarios.value)
  if (permitidos.size === 0) {
    return Array.from({ length: qtd }, (_, i) => adicionarDias(base, i))
  }

  const datas: string[] = []
  let cursor = base
  let guard = 0

  while (datas.length < qtd && guard < qtd * 30 + 365) {
    if (permitidos.has(dayOfWeekIsoUTC(cursor))) {
      datas.push(cursor)
    }
    cursor = adicionarDias(cursor, 1)
    guard++
  }

  return datas
}

function gerarParcelasAutomaticas() {
  const principal = Number(form.valor_principal) || 0
  const taxa = (Number(form.taxa_juros_mensal) || 0) / 100
  const qtd = Math.max(1, Math.min(120, Math.floor(Number(form.quantidade_parcelas) || 1)))
  const primeiro = form.primeiro_vencimento || adicionarMeses(form.data_contratacao || hojeISO(), 1)

  if (principal <= 0) {
    parcelas.value = []
    parcelasEditadasManualmente.value = false
    return
  }

  const totalComJuros = principal * (1 + taxa)
  const valorParcela = totalComJuros / qtd
  const datas = gerarDatasParcelas(primeiro, qtd, form.periodicidade)

  parcelas.value = datas.map((vencimento, i) => ({
    numero: i + 1,
    vencimento,
    valor: arredondar2(valorParcela),
  }))
  parcelasEditadasManualmente.value = false
}

watch(
  () => [
    form.valor_principal,
    form.taxa_juros_mensal,
    form.quantidade_parcelas,
    form.periodicidade,
    form.tipo_cobranca_diaria,
    form.dias_cobranca.join(','),
    form.primeiro_vencimento,
  ],
  () => {
    if (!parcelasEditadasManualmente.value) {
      gerarParcelasAutomaticas()
    }
  },
  { immediate: true },
)

async function carregarClientes() {
  isLoadingClientes.value = true
  try {
    const { data } = await api.get('/clientes')
    const lista = Array.isArray(data) ? data : data?.data ?? []
    clientes.value = lista

    if (form.cliente_id && clienteSelecionado.value) {
      clienteSearch.value = formatarClienteOption(clienteSelecionado.value)
    }
  } catch {
    // Permite digitar cliente_id manualmente caso o endpoint retorne formato diferente
  } finally {
    isLoadingClientes.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  carregarClientes()
})

function validarAba(tabId: TabId): string | null {
  if (tabId === 'dados') {
    const clienteId = Number(form.cliente_id)
    const principal = Number(form.valor_principal)
    const qtd = Number(form.quantidade_parcelas)

    if (!clienteId || clienteId <= 0) {
      return 'Informe ou selecione um cliente válido antes de avançar.'
    }
    if (!principal || principal <= 0) {
      return 'Informe um valor principal maior que zero.'
    }
    if (!qtd || qtd <= 0) {
      return 'Informe a quantidade de parcelas.'
    }
    if (form.periodicidade === 'diario') {
      if (!form.tipo_cobranca_diaria) {
        return 'Selecione o tipo de cobrança diária.'
      }
      if (diasAtivosDiarios.value.length === 0) {
        return 'Selecione ao menos um dia de cobrança para a periodicidade diária.'
      }
    }
    if (!form.data_contratacao || !form.primeiro_vencimento) {
      return 'Preencha a data de contratação e o primeiro vencimento.'
    }
  }

  if (tabId === 'parcelas') {
    if (parcelas.value.length === 0) {
      return 'Gere ao menos uma parcela antes de continuar.'
    }
    const invalida = parcelas.value.some(
      (p) => !p.vencimento || Number(p.valor) <= 0,
    )
    if (invalida) {
      return 'Todas as parcelas precisam ter data de vencimento e valor maior que zero.'
    }
  }

  return null
}

function podeAcessarAba(targetTab: TabId): boolean {
  const currentIndex = tabs.findIndex((tab) => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex((tab) => tab.id === targetTab)

  if (targetIndex <= currentIndex) return true

  for (let i = 0; i < targetIndex; i++) {
    if (validarAba(tabs[i].id) !== null) return false
  }
  return true
}

function selecionarAba(targetTab: TabId) {
  const currentIndex = tabs.findIndex((tab) => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex((tab) => tab.id === targetTab)

  if (targetIndex > currentIndex) {
    for (let i = currentIndex; i < targetIndex; i++) {
      const erro = validarAba(tabs[i].id)
      if (erro) {
        stepErrorMessage.value = erro
        return
      }
    }
  }

  stepErrorMessage.value = ''
  activeTab.value = targetTab
}

function proximaAba() {
  const erro = validarAba(activeTab.value)
  if (erro) {
    stepErrorMessage.value = erro
    return
  }
  stepErrorMessage.value = ''
  const index = tabs.findIndex((tab) => tab.id === activeTab.value)
  if (index < tabs.length - 1) {
    activeTab.value = tabs[index + 1].id
  }
}

function abaAnterior() {
  stepErrorMessage.value = ''
  const index = tabs.findIndex((tab) => tab.id === activeTab.value)
  if (index > 0) {
    activeTab.value = tabs[index - 1].id
  }
}

function resetarFormulario() {
  const hoje = hojeISO()
  form.cliente_id = ''
  clienteSearch.value = ''
  clienteDropdownOpen.value = false
  form.valor_principal = '0'
  form.taxa_juros_mensal = '0'
  form.multa_percentual = '3.0'
  form.mora_diaria_percentual = '3.0'
  form.mora_minima = '3.00'
  form.carencia_dias = '0'
  form.teto_divida = '5'
  form.quantidade_parcelas = '0'
  form.periodicidade = 'mensal'
  form.tipo_cobranca_diaria = 'seg_sex'
  form.dias_cobranca = [...PRESETS_DIAS.seg_sex]
  form.tipo_calculo = 'price'
  form.data_contratacao = hoje
  form.primeiro_vencimento = adicionarMeses(hoje, 1)
  form.taxa_abertura = '0'
  form.status = 'ativo'
  form.observacoes = ''
  parcelasEditadasManualmente.value = false
  activeTab.value = 'dados'
  gerarParcelasAutomaticas()
}

const payloadPreview = computed(() => {
  const isDiaria = form.periodicidade === 'diario'
  const tipoDiario: TipoCobrancaDiaria = form.tipo_cobranca_diaria || 'seg_sex'

  return {
    cliente_id: Number(form.cliente_id) || 0,
    valor_principal: Number(form.valor_principal) || 0,
    taxa_juros_mensal: Number(form.taxa_juros_mensal) || 0,
    multa_percentual: Number(form.multa_percentual) || 0,
    mora_diaria_percentual: Number(form.mora_diaria_percentual) || 0,
    mora_minima: Number(form.mora_minima) || 0,
    carencia_dias: Math.max(0, Math.floor(Number(form.carencia_dias) || 0)),
    teto_divida: Number(form.teto_divida) || 0,
    quantidade_parcelas: Number(form.quantidade_parcelas) || 0,
    periodicidade: form.periodicidade,
    tipo_cobranca_diaria: isDiaria ? tipoDiario : null,
    dias_cobranca: isDiaria ? diasAtivosDiarios.value : null,
    tipo_calculo: form.tipo_calculo,
    data_contratacao: form.data_contratacao,
    primeiro_vencimento: form.primeiro_vencimento,
    taxa_abertura: Number(form.taxa_abertura) || 0,
    valor_parcela: valorParcelaResumo.value,
    valor_total: valorTotalResumo.value,
    status: form.status,
    observacoes: form.observacoes.trim(),
    parcelas: parcelas.value.map((p, idx) => ({
      numero: idx + 1,
      vencimento: p.vencimento,
      valor: arredondar2(Number(p.valor) || 0),
    })),
  }
})

async function salvarEmprestimo() {
  const erroDados = validarAba('dados')
  if (erroDados) {
    activeTab.value = 'dados'
    stepErrorMessage.value = erroDados
    return
  }

  const erroParcelas = validarAba('parcelas')
  if (erroParcelas) {
    activeTab.value = 'parcelas'
    stepErrorMessage.value = erroParcelas
    return
  }

  stepErrorMessage.value = ''
  isSubmitting.value = true
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const { data } = await api.post('/emprestimos', payloadPreview.value, {
      timeout: 30000,
    })

    successMessage.value = data?.message || 'Empréstimo cadastrado com sucesso!'
    resetarFormulario()

    if (redirectTimeout) clearTimeout(redirectTimeout)
    redirectTimeout = setTimeout(() => {
      router.push('/emprestimos')
    }, 1200)
  } catch (error) {
    if (isAxiosError(error)) {
      const validationErrors = error.response?.data?.errors
      if (validationErrors && typeof validationErrors === 'object') {
        errorMessage.value = Object.values(validationErrors).flat().join(' ')
      } else {
        errorMessage.value =
          error.response?.data?.message ||
          `Erro ao cadastrar empréstimo (HTTP ${error.response?.status ?? 'rede'}).`
      }
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isSubmitting.value = false
  }
}

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
  if (redirectTimeout) clearTimeout(redirectTimeout)
})
</script>

<template>
  <AdminLayout>
    <div :data-theme="isDarkMode ? 'dark' : 'light'" class="w-full max-w-6xl mx-auto p-4 sm:p-6">
      <div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold text-gray-900 dark:text-white/90">
            Cadastro de empréstimo
          </h1>
          <p class="text-sm text-gray-500 dark:text-gray-400">
            Configure o empréstimo e confira as parcelas antes de enviar.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          class="w-full sm:w-auto cursor-pointer"
          @click="router.push('/emprestimos')"
        >
          Voltar para empréstimos
        </Button>
      </div>

      <Alert v-if="errorMessage" variant="destructive" class="mb-4">
        <AlertTitle>Erro ao cadastrar empréstimo</AlertTitle>
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>

      <Alert v-if="stepErrorMessage" variant="destructive" class="mb-4">
        <AlertTitle>Verifique os dados</AlertTitle>
        <AlertDescription>{{ stepErrorMessage }}</AlertDescription>
      </Alert>

      <Alert v-if="successMessage" class="mb-4">
        <AlertTitle>Sucesso</AlertTitle>
        <AlertDescription>{{ successMessage }}</AlertDescription>
      </Alert>

      <!-- ABAS COM CONTRASTE EXPLÍCITO NO LIGHT E DARK -->
      <div
        role="tablist"
        class="flex flex-col sm:flex-row sm:flex-wrap border-b border-gray-200 dark:border-gray-800 mb-6 gap-1 sm:gap-2"
      >
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :disabled="!podeAcessarAba(tab.id)"
          @click="selecionarAba(tab.id)"
          class="px-4 py-2.5 sm:px-5 sm:py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer text-left sm:text-center disabled:opacity-50 disabled:cursor-not-allowed"
          :class="activeTab === tab.id
            ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
            : 'border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
        >
          {{ tab.label }}
        </button>
      </div>

      <form @submit.prevent="salvarEmprestimo">
        <!-- ABA 1: DADOS -->
        <div v-if="activeTab === 'dados'" class="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Condições do empréstimo</CardTitle>
            </CardHeader>

            <CardContent class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div ref="clienteComboboxRef" class="relative">
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Cliente <span class="text-red-500">*</span>
                  </label>

                  <template v-if="clientes.length > 0">
                    <div class="relative flex items-center">
                      <Input
                        v-model="clienteSearch"
                        type="text"
                        autocomplete="off"
                        :placeholder="isLoadingClientes ? 'Carregando clientes...' : 'Buscar por nome ou CPF...'"
                        class="bg-white pl-3 pr-20 dark:bg-gray-900"
                        @focus="abrirBuscaCliente"
                        @input="onClienteSearchInput"
                      />
                      <div class="absolute right-1.5 flex items-center gap-0.5">
                        <Button
                          v-if="clienteSearch"
                          type="button"
                          variant="ghost"
                          size="xs"
                          class="h-7 px-2 text-xs text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white cursor-pointer"
                          aria-label="Limpar cliente"
                          @click="limparClienteSelecionado"
                        >
                          Limpar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          class="h-7 w-7 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white cursor-pointer"
                          aria-label="Abrir lista de clientes"
                          @click="clienteDropdownOpen = !clienteDropdownOpen"
                        >
                          ▾
                        </Button>
                      </div>
                    </div>

                    <div
                      v-if="clienteDropdownOpen"
                      class="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-800 dark:bg-gray-900"
                    >
                      <button
                        v-for="cli in clientesFiltrados"
                        :key="cli.id"
                        type="button"
                        @click="selecionarCliente(cli)"
                        class="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                        :class="String(cli.id) === String(form.cliente_id) ? 'bg-gray-50 font-medium dark:bg-gray-800/70' : ''"
                      >
                        <span class="text-gray-900 dark:text-white">
                          #{{ cli.id }} — {{ cli.nome_completo }}
                        </span>
                        <span v-if="cli.cpf" class="text-xs text-gray-500 dark:text-gray-400">
                          CPF: {{ formatarCpf(cli.cpf) }}
                        </span>
                      </button>

                      <div
                        v-if="clientesFiltrados.length === 0"
                        class="px-3 py-3 text-sm text-gray-500 dark:text-gray-400"
                      >
                        Nenhum cliente encontrado para "{{ clienteSearch }}".
                      </div>
                    </div>
                  </template>

                  <Input
                    v-else
                    v-model="form.cliente_id"
                    type="number"
                    min="1"
                    placeholder="ID do cliente (ex: 4)"
                    @input="stepErrorMessage = ''"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Valor principal (R$) <span class="text-red-500">*</span>
                  </label>
                  <Input
                    v-model="form.valor_principal"
                    type="number"
                    step="0.01"
                    min="0"
                    @input="stepErrorMessage = ''"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Taxa de juros (%)
                  </label>
                  <Input
                    v-model="form.taxa_juros_mensal"
                    type="number"
                    step="0.01"
                    min="0"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Quantidade de parcelas <span class="text-red-500">*</span>
                  </label>
                  <Input
                    v-model="form.quantidade_parcelas"
                    type="number"
                    min="1"
                    max="120"
                    @input="stepErrorMessage = ''"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Periodicidade
                  </label>
                  <Select v-model="form.periodicidade">
                    <SelectTrigger class="w-full h-10 bg-white cursor-pointer dark:bg-gray-900">
                      <SelectValue placeholder="Selecione a periodicidade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem
                          v-for="item in periodicidadeOptions"
                          :key="item.value"
                          :value="item.value"
                        >
                          {{ item.label }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div v-if="form.periodicidade === 'diario'">
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Dias de cobrança <span class="text-red-500">*</span>
                  </label>
                  <Select v-model="form.tipo_cobranca_diaria">
                    <SelectTrigger class="w-full h-10 bg-white cursor-pointer dark:bg-gray-900">
                      <SelectValue placeholder="Selecione os dias" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem
                          v-for="item in tipoCobrancaDiariaOptions"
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
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Data de contratação <span class="text-red-500">*</span>
                  </label>
                  <Input
                    v-model="form.data_contratacao"
                    type="date"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Primeiro vencimento <span class="text-red-500">*</span>
                  </label>
                  <Input
                    v-model="form.primeiro_vencimento"
                    type="date"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Taxa de abertura (R$)
                  </label>
                  <Input
                    v-model="form.taxa_abertura"
                    type="number"
                    step="0.01"
                    min="0"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Status
                  </label>
                  <Select v-model="form.status">
                    <SelectTrigger class="w-full h-10 bg-white cursor-pointer dark:bg-gray-900">
                      <SelectValue placeholder="Selecione o status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem
                          v-for="item in statusOptions"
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

              <div class="border-t border-gray-200 dark:border-gray-800 pt-5">
                <h3 class="text-base font-semibold text-gray-800 dark:text-white/90 mb-3">
                  Mora e multa por atraso
                </h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Multa (%)</label>
                    <Input v-model="form.multa_percentual" type="number" step="0.01" min="0" max="100" />
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mora / dia (%)</label>
                    <Input v-model="form.mora_diaria_percentual" type="number" step="0.001" min="0" max="100" />
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mora mín. (R$)</label>
                    <Input v-model="form.mora_minima" type="number" step="0.01" min="0" />
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Carência (dias)</label>
                    <Input v-model="form.carencia_dias" type="number" step="1" min="0" max="365" />
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Teto (× emprestado)</label>
                    <Input v-model="form.teto_divida" type="number" step="0.01" min="0" />
                  </div>
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Observações</label>
                <textarea
                  v-model="form.observacoes"
                  rows="3"
                  placeholder="Ex: Teste API"
                  class="w-full rounded-md border border-gray-200 bg-white p-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <!-- ABA 2: PARCELAS -->
        <div v-if="activeTab === 'parcelas'" class="space-y-4">
          <Card size="sm">
            <CardContent class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
              <div>
                <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Cronograma de parcelas
                </h2>
                <p class="text-sm text-gray-500 dark:text-gray-400">
                  Valor médio da parcela: <strong class="text-gray-900 dark:text-white">R$ {{ valorParcelaResumo.toFixed(2) }}</strong>
                  · Total estimado: <strong class="text-gray-900 dark:text-white">R$ {{ valorTotalResumo.toFixed(2) }}</strong>
                  <span v-if="resumoDiasCobranca">
                    · Cobrança: <strong class="text-gray-900 dark:text-white">{{ resumoDiasCobranca }}</strong>
                  </span>
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                class="w-full sm:w-auto cursor-pointer"
                @click="gerarParcelasAutomaticas"
              >
                Recalcular automaticamente
              </Button>
            </CardContent>
          </Card>

          <Card size="sm" class="p-0 overflow-hidden md:hidden">
            <div class="divide-y divide-gray-200 dark:divide-gray-800">
              <div
                v-for="(parcela, index) in parcelas"
                :key="`m-${parcela.numero}`"
                class="space-y-3 p-4"
              >
                <div class="text-sm font-semibold text-gray-900 dark:text-white">
                  Parcela #{{ index + 1 }}
                </div>
                <div class="space-y-1">
                  <label class="block text-xs text-gray-500 dark:text-gray-400">Vencimento</label>
                  <Input
                    v-model="parcela.vencimento"
                    type="date"
                    @change="parcelasEditadasManualmente = true"
                  />
                </div>
                <div class="space-y-1">
                  <label class="block text-xs text-gray-500 dark:text-gray-400">Valor (R$)</label>
                  <Input
                    v-model.number="parcela.valor"
                    type="number"
                    step="0.01"
                    min="0"
                    @input="parcelasEditadasManualmente = true"
                  />
                </div>
              </div>
              <div v-if="parcelas.length === 0" class="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                Nenhuma parcela gerada.
              </div>
            </div>
          </Card>

          <Card class="hidden p-0 overflow-hidden md:block">
            <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="bg-gray-50 border-b border-gray-200 dark:bg-gray-900 dark:border-gray-800">
                  <tr>
                    <th class="px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Nº</th>
                    <th class="px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Vencimento</th>
                    <th class="px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Valor (R$)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                  <tr
                    v-for="(parcela, index) in parcelas"
                    :key="parcela.numero"
                  >
                    <td class="px-4 py-2.5 font-medium text-gray-900 dark:text-white">{{ index + 1 }}</td>
                    <td class="px-4 py-2.5">
                      <Input
                        v-model="parcela.vencimento"
                        type="date"
                        class="h-9"
                        @change="parcelasEditadasManualmente = true"
                      />
                    </td>
                    <td class="px-4 py-2.5">
                      <Input
                        v-model.number="parcela.valor"
                        type="number"
                        step="0.01"
                        min="0"
                        class="h-9 w-36"
                        @input="parcelasEditadasManualmente = true"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <!-- ABA 3: REVISÃO -->
        <div v-if="activeTab === 'revisao'" class="space-y-5">
          <div>
            <h2 class="text-lg font-semibold text-gray-900 dark:text-white">
              Revisão do empréstimo
            </h2>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card size="sm">
              <p class="text-xs text-gray-500 dark:text-gray-400">Cliente</p>
              <p class="mt-1 text-sm font-semibold text-gray-900 dark:text-white">
                {{
                  clienteSelecionado
                    ? formatarClienteOption(clienteSelecionado)
                    : form.cliente_id ? `#${form.cliente_id}` : '—'
                }}
              </p>
            </Card>

            <Card size="sm">
              <p class="text-xs text-gray-500 dark:text-gray-400">Valor principal</p>
              <p class="mt-1 text-sm font-semibold text-gray-900 dark:text-white">
                R$ {{ (Number(form.valor_principal) || 0).toFixed(2) }}
              </p>
            </Card>

            <Card size="sm">
              <p class="text-xs text-gray-500 dark:text-gray-400">Valor médio da parcela</p>
              <p class="mt-1 text-sm font-semibold text-gray-900 dark:text-white">
                R$ {{ valorParcelaResumo.toFixed(2) }}
              </p>
            </Card>

            <Card size="sm">
              <p class="text-xs text-gray-500 dark:text-gray-400">Total estimado</p>
              <p class="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                R$ {{ valorTotalResumo.toFixed(2) }}
              </p>
            </Card>
          </div>

          <Card class="p-0 overflow-hidden">
            <dl class="divide-y divide-gray-100 text-sm dark:divide-gray-800">
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Taxa de juros</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  {{ Number(form.taxa_juros_mensal) || 0 }}%
                </dd>
              </div>
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Mora e multa por atraso</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  Multa {{ Number(form.multa_percentual) || 0 }}% · Mora {{ Number(form.mora_diaria_percentual) || 0 }}%/dia · Mín. R$ {{ (Number(form.mora_minima) || 0).toFixed(2) }} · Carência {{ Number(form.carencia_dias) || 0 }}d · Teto {{ Number(form.teto_divida) || 0 }}×
                </dd>
              </div>
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Quantidade de parcelas</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  {{ Number(form.quantidade_parcelas) || 0 }}x ({{ form.periodicidade }})
                </dd>
              </div>
              <div
                v-if="form.periodicidade === 'diario'"
                class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3"
              >
                <dt class="text-gray-500 dark:text-gray-400">Dias de cobrança</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  {{ resumoDiasCobranca }}
                </dd>
              </div>
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Contratação / 1º vencimento</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  {{ formatarDataBR(form.data_contratacao) }} → {{ formatarDataBR(form.primeiro_vencimento) }}
                </dd>
              </div>
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Taxa de abertura / Status</dt>
                <dd class="font-medium text-gray-900 sm:col-span-2 dark:text-white">
                  R$ {{ (Number(form.taxa_abertura) || 0).toFixed(2) }} · {{ form.status }}
                </dd>
              </div>
              <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
                <dt class="text-gray-500 dark:text-gray-400">Observações</dt>
                <dd class="text-gray-900 sm:col-span-2 dark:text-white">
                  {{ form.observacoes.trim() || '—' }}
                </dd>
              </div>
            </dl>
          </Card>

          <Card class="p-0 overflow-hidden">
            <div class="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900 dark:border-gray-800 dark:text-white">
              Parcelas ({{ payloadPreview.parcelas.length }})
            </div>

            <div class="divide-y divide-gray-100 md:hidden dark:divide-gray-800">
              <div
                v-for="p in payloadPreview.parcelas"
                :key="`rev-m-${p.numero}`"
                class="space-y-1 p-4 text-sm"
              >
                <div class="flex justify-between">
                  <span class="text-gray-500 dark:text-gray-400">Parcela</span>
                  <span class="font-medium text-gray-900 dark:text-white">#{{ p.numero }}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-gray-500 dark:text-gray-400">Vencimento</span>
                  <span class="text-gray-700 dark:text-gray-300">{{ formatarDataBR(p.vencimento) }}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-gray-500 dark:text-gray-400">Valor</span>
                  <span class="font-semibold text-gray-900 dark:text-white">
                    R$ {{ p.valor.toFixed(2) }}
                  </span>
                </div>
              </div>
              <div v-if="payloadPreview.parcelas.length === 0" class="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                Nenhuma parcela gerada.
              </div>
            </div>

            <div class="hidden overflow-x-auto md:block">
              <table class="w-full text-left text-sm">
                <thead class="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th class="px-4 py-2.5">Nº</th>
                    <th class="px-4 py-2.5">Vencimento</th>
                    <th class="px-4 py-2.5 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                  <tr v-for="p in payloadPreview.parcelas" :key="p.numero">
                    <td class="px-4 py-2.5 font-medium text-gray-900 dark:text-white">{{ p.numero }}</td>
                    <td class="px-4 py-2.5 text-gray-700 dark:text-gray-300">{{ formatarDataBR(p.vencimento) }}</td>
                    <td class="px-4 py-2.5 text-right font-medium text-gray-900 dark:text-white">
                      R$ {{ p.valor.toFixed(2) }}
                    </td>
                  </tr>
                  <tr v-if="payloadPreview.parcelas.length === 0">
                    <td colspan="3" class="px-4 py-4 text-center text-gray-500 dark:text-gray-400">
                      Nenhuma parcela gerada.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div class="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-200 dark:border-gray-800 pt-5">
          <Button
            v-if="activeTab !== 'dados'"
            type="button"
            variant="outline"
            class="w-full sm:w-auto cursor-pointer"
            :disabled="isSubmitting"
            @click="abaAnterior"
          >
            Anterior
          </Button>
          <div v-else class="hidden sm:block" />

          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Button
              v-if="activeTab !== 'revisao'"
              type="button"
              variant="default"
              class="w-full sm:w-auto cursor-pointer"
              :disabled="isSubmitting"
              @click="proximaAba"
            >
              Próximo
            </Button>

            <Button
              v-else
              type="submit"
              variant="default"
              class="w-full sm:w-auto cursor-pointer"
              :disabled="isSubmitting"
            >
              {{ isSubmitting ? 'Salvando...' : 'Salvar empréstimo' }}
            </Button>
          </div>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>