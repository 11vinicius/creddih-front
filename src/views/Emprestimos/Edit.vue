<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import AdminLayout from '@/components/layout/AdminLayout.vue'

type TabId = 'dados' | 'parcelas' | 'revisao'
type Periodicidade = 'semanal' | 'quinzenal' | 'mensal'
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

interface EmprestimoApiResponse {
  id: number
  cliente_id: number | string
  valor_principal: number | string
  taxa_juros_mensal: number | string
  quantidade_parcelas: number | string
  periodicidade: Periodicidade
  tipo_calculo?: string
  data_contratacao: string
  primeiro_vencimento: string
  taxa_abertura: number | string
  valor_parcela?: number | string
  valor_total?: number | string
  status: StatusEmprestimo
  observacoes?: string | null
  parcelas?: ParcelaPayload[]
}

const route = useRoute()
const router = useRouter()

const emprestimoId = computed(() => {
  const raw = route.params.id
  const id = Number(raw)
  return Number.isFinite(id) && id > 0 ? id : null
})

const isEditMode = computed(() => emprestimoId.value !== null)

const activeTab = ref<TabId>('dados')
const isSubmitting = ref(false)
const isLoadingClientes = ref(false)
const isLoadingEmprestimo = ref(false)
const successMessage = ref('')
const errorMessage = ref('')
const stepErrorMessage = ref('')
const parcelasEditadasManualmente = ref(false)
let redirectTimeout: ReturnType<typeof setTimeout> | null = null

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'dados', label: 'Dados do empréstimo' },
  { id: 'parcelas', label: 'Parcelas' },
  { id: 'revisao', label: 'Revisão e envio' },
]

function hojeISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function adicionarDias(dataISO: string, dias: number): string {
  const [y, m, d] = dataISO.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + dias)
  return dt.toISOString().slice(0, 10)
}

function adicionarMeses(dataISO: string, meses: number): string {
  const [y, m, d] = dataISO.split('-').map(Number)
  const targetMonthIndex = (m || 1) - 1 + meses
  const targetYear = y + Math.floor(targetMonthIndex / 12)
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12
  const ultimoDiaDoMes = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const diaSeguro = Math.min(d || 1, ultimoDiaDoMes)
  return new Date(Date.UTC(targetYear, targetMonth, diaSeguro)).toISOString().slice(0, 10)
}

function arredondar2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

function normalizarNumeroStr(valor: unknown, fallback = '0'): string {
  if (valor === null || valor === undefined || valor === '') return fallback
  const num = Number(valor)
  return Number.isFinite(num) ? String(num) : fallback
}

function formatarCpf(cpf?: string): string {
  if (!cpf) return ''
  const digits = cpf.replace(/\D/g, '')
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
  valor_principal: '1000',
  taxa_juros_mensal: '40',
  quantidade_parcelas: '2',
  periodicidade: 'mensal' as Periodicidade,
  tipo_calculo: 'price',
  data_contratacao: hojeISO(),
  primeiro_vencimento: adicionarMeses(hojeISO(), 1),
  taxa_abertura: '0',
  status: 'ativo' as StatusEmprestimo,
  observacoes: '',
})

const clientes = ref<ClienteOption[]>([])
const parcelas = ref<ParcelaPayload[]>([])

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

function calcularProximoVencimento(base: string, indice: number, periodicidade: Periodicidade): string {
  if (indice === 0) return base
  if (periodicidade === 'semanal') return adicionarDias(base, indice * 7)
  if (periodicidade === 'quinzenal') return adicionarDias(base, indice * 15)
  return adicionarMeses(base, indice)
}

function gerarParcelasAutomaticas() {
  const principal = Number(form.valor_principal) || 0
  const taxa = (Number(form.taxa_juros_mensal) || 0) / 100
  const qtd = Math.max(1, Math.min(120, Math.floor(Number(form.quantidade_parcelas) || 1)))
  const primeiro = form.primeiro_vencimento || adicionarMeses(form.data_contratacao || hojeISO(), 1)

  if (principal <= 0) {
    parcelas.value = []
    return
  }

  // Percentual aplicado sobre o principal e dividido igualmente entre as parcelas
  const totalComJuros = principal * (1 + taxa)
  const valorParcela = totalComJuros / qtd

  const lista: ParcelaPayload[] = []
  for (let i = 0; i < qtd; i++) {
    lista.push({
      numero: i + 1,
      vencimento: calcularProximoVencimento(primeiro, i, form.periodicidade),
      valor: arredondar2(valorParcela),
    })
  }

  parcelas.value = lista
  parcelasEditadasManualmente.value = false
}

watch(
  () => [
    form.valor_principal,
    form.taxa_juros_mensal,
    form.quantidade_parcelas,
    form.periodicidade,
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
  } catch {
    // Permite digitar cliente_id manualmente caso o endpoint retorne formato diferente
  } finally {
    isLoadingClientes.value = false
  }
}

function preencherFormularioComApi(payload: EmprestimoApiResponse) {
  form.cliente_id = String(payload.cliente_id ?? '')
  form.valor_principal = normalizarNumeroStr(payload.valor_principal, '0')
  form.taxa_juros_mensal = normalizarNumeroStr(payload.taxa_juros_mensal, '0')
  form.quantidade_parcelas = normalizarNumeroStr(payload.quantidade_parcelas, '1')
  form.periodicidade = payload.periodicidade ?? 'mensal'
  form.tipo_calculo = payload.tipo_calculo ?? 'price'
  form.data_contratacao = payload.data_contratacao || hojeISO()
  form.primeiro_vencimento =
    payload.primeiro_vencimento || adicionarMeses(form.data_contratacao, 1)
  form.taxa_abertura = normalizarNumeroStr(payload.taxa_abertura, '0')
  form.status = payload.status ?? 'ativo'
  form.observacoes = payload.observacoes ?? ''

  if (Array.isArray(payload.parcelas) && payload.parcelas.length > 0) {
    parcelas.value = payload.parcelas.map((p, idx) => ({
      numero: Number(p.numero) || idx + 1,
      vencimento: p.vencimento,
      valor: arredondar2(Number(p.valor) || 0),
    }))
    parcelasEditadasManualmente.value = true
  } else {
    parcelasEditadasManualmente.value = false
    gerarParcelasAutomaticas()
  }
}

async function carregarEmprestimo() {
  if (!emprestimoId.value) return

  isLoadingEmprestimo.value = true
  errorMessage.value = ''

  try {
    const { data } = await api.get(`/emprestimos/${emprestimoId.value}`)
    const emprestimo: EmprestimoApiResponse | undefined = data?.data ?? data

    if (!emprestimo) {
      errorMessage.value = 'Empréstimo não encontrado na resposta da API.'
      return
    }

    preencherFormularioComApi(emprestimo)
  } catch (error) {
    if (isAxiosError(error)) {
      errorMessage.value =
        error.response?.data?.message ||
        `Erro ao carregar empréstimo (HTTP ${error.response?.status ?? 'rede'}).`
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isLoadingEmprestimo.value = false
  }
}

carregarClientes()

watch(
  emprestimoId,
  (id) => {
    if (id) carregarEmprestimo()
  },
  { immediate: true },
)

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
    if (!form.data_contratacao || !form.primeiro_vencimento) {
      return 'Preencha a data de contratação e o primeiro vencimento.'
    }
  }

  if (tabId === 'parcelas') {
    if (parcelas.value.length === 0) {
      return 'Gere ao menos uma parcela antes de continuar.'
    }
    const invalida = parcelas.value.some(
      p => !p.vencimento || Number(p.valor) <= 0,
    )
    if (invalida) {
      return 'Todas as parcelas precisam ter data de vencimento e valor maior que zero.'
    }
  }

  return null
}

function podeAcessarAba(targetTab: TabId): boolean {
  const currentIndex = tabs.findIndex(tab => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex(tab => tab.id === targetTab)

  if (targetIndex <= currentIndex) return true

  for (let i = 0; i < targetIndex; i++) {
    if (validarAba(tabs[i].id) !== null) return false
  }
  return true
}

function selecionarAba(targetTab: TabId) {
  const currentIndex = tabs.findIndex(tab => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex(tab => tab.id === targetTab)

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
  const index = tabs.findIndex(tab => tab.id === activeTab.value)
  if (index < tabs.length - 1) {
    activeTab.value = tabs[index + 1].id
  }
}

function abaAnterior() {
  stepErrorMessage.value = ''
  const index = tabs.findIndex(tab => tab.id === activeTab.value)
  if (index > 0) {
    activeTab.value = tabs[index - 1].id
  }
}

function resetarFormulario() {
  const hoje = hojeISO()
  form.cliente_id = ''
  form.valor_principal = '1000'
  form.taxa_juros_mensal = '40'
  form.quantidade_parcelas = '2'
  form.periodicidade = 'mensal'
  form.tipo_calculo = 'price'
  form.data_contratacao = hoje
  form.primeiro_vencimento = adicionarMeses(hoje, 1)
  form.taxa_abertura = '0'
  form.status = 'ativo'
  form.observacoes = ''
  activeTab.value = 'dados'
  gerarParcelasAutomaticas()
}

const payloadPreview = computed(() => ({
  cliente_id: Number(form.cliente_id) || 0,
  valor_principal: Number(form.valor_principal) || 0,
  taxa_juros_mensal: Number(form.taxa_juros_mensal) || 0,
  quantidade_parcelas: Number(form.quantidade_parcelas) || 0,
  periodicidade: form.periodicidade,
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
}))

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
    const { data } = isEditMode.value
      ? await api.put(`/emprestimos/${emprestimoId.value}`, payloadPreview.value, {
          timeout: 30000,
        })
      : await api.post('/emprestimos', payloadPreview.value, {
          timeout: 30000,
        })

    successMessage.value =
      data?.message ||
      (isEditMode.value
        ? 'Empréstimo atualizado com sucesso!'
        : 'Empréstimo cadastrado com sucesso!')

    if (!isEditMode.value) {
      resetarFormulario()
    }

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
          `Erro ao ${isEditMode.value ? 'atualizar' : 'cadastrar'} empréstimo (HTTP ${error.response?.status ?? 'rede'}).`
      }
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isSubmitting.value = false
  }
}

onBeforeUnmount(() => {
  if (redirectTimeout) clearTimeout(redirectTimeout)
})
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-6xl mx-auto p-6">
      <div class="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">
            {{ isEditMode ? `Editar empréstimo #${emprestimoId}` : 'Cadastro de empréstimo' }}
          </h1>
          <p class="text-sm text-gray-500">
            {{
              isEditMode
                ? 'Atualize os dados do empréstimo e confira as parcelas antes de salvar.'
                : 'Configure o empréstimo e confira as parcelas antes de enviar.'
            }}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          class="cursor-pointer"
          @click="router.push('/emprestimos')"
        >
          Voltar para empréstimos
        </Button>
      </div>

      <!-- Abas -->
      <div class="flex flex-wrap border-b mb-6 gap-2">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          :disabled="!podeAcessarAba(tab.id) || isLoadingEmprestimo"
          @click="selecionarAba(tab.id)"
          class="px-5 py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          :class="activeTab === tab.id
            ? 'border-primary text-primary'
            : 'border-transparent text-gray-500 hover:text-gray-900'"
        >
          {{ tab.label }}
        </button>
      </div>

      <div v-if="isLoadingEmprestimo" class="py-12 text-center text-sm text-gray-500">
        Carregando dados do empréstimo...
      </div>

      <form v-else @submit.prevent="salvarEmprestimo">
        <!-- DADOS DO EMPRÉSTIMO -->
        <div v-if="activeTab === 'dados'">
          <h2 class="text-lg font-semibold mb-4">Condições do empréstimo</h2>

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label class="block text-sm font-medium mb-1">
                Cliente <span class="text-red-500">*</span>
              </label>
              <select
                v-if="clientes.length > 0"
                v-model="form.cliente_id"
                @change="stepErrorMessage = ''"
                class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
              >
                <option value="">
                  {{ isLoadingClientes ? 'Carregando...' : 'Selecione um cliente' }}
                </option>
                <option v-for="cli in clientes" :key="cli.id" :value="String(cli.id)">
                  {{ formatarClienteOption(cli) }}
                </option>
              </select>
              <input
                v-else
                v-model="form.cliente_id"
                type="number"
                min="1"
                placeholder="ID do cliente (ex: 4)"
                @input="stepErrorMessage = ''"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">
                Valor principal (R$) <span class="text-red-500">*</span>
              </label>
              <input
                v-model="form.valor_principal"
                type="number"
                step="0.01"
                min="0"
                @input="stepErrorMessage = ''"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">
                Taxa de juros (%)
              </label>
              <input
                v-model="form.taxa_juros_mensal"
                type="number"
                step="0.01"
                min="0"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">
                Quantidade de parcelas <span class="text-red-500">*</span>
              </label>
              <input
                v-model="form.quantidade_parcelas"
                type="number"
                min="1"
                max="120"
                @input="stepErrorMessage = ''"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">Periodicidade</label>
              <select
                v-model="form.periodicidade"
                class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
              >
                <option value="mensal">Mensal</option>
                <option value="quinzenal">Quinzenal</option>
                <option value="semanal">Semanal</option>
              </select>
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">
                Data de contratação <span class="text-red-500">*</span>
              </label>
              <input
                v-model="form.data_contratacao"
                type="date"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">
                Primeiro vencimento <span class="text-red-500">*</span>
              </label>
              <input
                v-model="form.primeiro_vencimento"
                type="date"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">Taxa de abertura (R$)</label>
              <input
                v-model="form.taxa_abertura"
                type="number"
                step="0.01"
                min="0"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">Status</label>
              <select
                v-model="form.status"
                class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
              >
                <option value="ativo">Ativo</option>
                <option value="pendente">Pendente</option>
                <option value="quitado">Quitado</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </div>
          </div>

          <div class="mt-5">
            <label class="block text-sm font-medium mb-1">Observações</label>
            <textarea
              v-model="form.observacoes"
              rows="3"
              placeholder="Ex: Teste API"
              class="w-full rounded-md border p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <!-- PARCELAS -->
        <div v-if="activeTab === 'parcelas'">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 class="text-lg font-semibold">Cronograma de parcelas</h2>
              <p class="text-sm text-gray-500">
                Valor médio da parcela: <strong>R$ {{ valorParcelaResumo.toFixed(2) }}</strong>
                · Total estimado: <strong>R$ {{ valorTotalResumo.toFixed(2) }}</strong>
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              class="cursor-pointer"
              @click="gerarParcelasAutomaticas"
            >
              Recalcular automaticamente
            </Button>
          </div>

          <div class="overflow-x-auto border rounded-lg">
            <table class="w-full text-sm text-left">
              <thead class="bg-gray-50 border-b">
                <tr>
                  <th class="px-4 py-3 font-medium">Nº</th>
                  <th class="px-4 py-3 font-medium">Vencimento</th>
                  <th class="px-4 py-3 font-medium">Valor (R$)</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(parcela, index) in parcelas"
                  :key="parcela.numero"
                  class="border-b last:border-b-0"
                >
                  <td class="px-4 py-2.5 font-medium">{{ index + 1 }}</td>
                  <td class="px-4 py-2.5">
                    <input
                      v-model="parcela.vencimento"
                      type="date"
                      @change="parcelasEditadasManualmente = true"
                      class="h-9 rounded-md border px-2.5 text-sm"
                    />
                  </td>
                  <td class="px-4 py-2.5">
                    <input
                      v-model.number="parcela.valor"
                      type="number"
                      step="0.01"
                      min="0"
                      @input="parcelasEditadasManualmente = true"
                      class="h-9 w-36 rounded-md border px-2.5 text-sm"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- REVISÃO E ENVIO -->
        <div v-if="activeTab === 'revisao'">
          <h2 class="text-lg font-semibold mb-3">
            Payload JSON ({{ isEditMode ? `PUT /emprestimos/${emprestimoId}` : 'POST /emprestimos' }})
          </h2>
          <pre class="rounded-lg border bg-gray-950 text-gray-100 p-4 text-xs overflow-x-auto">{{ JSON.stringify(payloadPreview, null, 2) }}</pre>
        </div>

        <!-- ALERTAS -->
        <div class="mt-6 flex flex-col gap-3">
          <Alert v-if="stepErrorMessage" variant="warning">
            <AlertTitle>Atenção</AlertTitle>
            <AlertDescription>{{ stepErrorMessage }}</AlertDescription>
          </Alert>

          <Alert v-if="successMessage" variant="success">
            <AlertTitle>Sucesso</AlertTitle>
            <AlertDescription>
              {{ successMessage }} Redirecionando para /emprestimos...
            </AlertDescription>
          </Alert>

          <Alert v-if="errorMessage" variant="destructive">
            <AlertTitle>Erro</AlertTitle>
            <AlertDescription>{{ errorMessage }}</AlertDescription>
          </Alert>
        </div>

        <!-- BOTÕES -->
        <div class="flex justify-between mt-8 pt-5 border-t">
          <Button
            v-if="activeTab !== 'dados'"
            type="button"
            variant="outline"
            class="cursor-pointer"
            @click="abaAnterior"
          >
            Voltar
          </Button>
          <div v-else />

          <Button
            v-if="activeTab !== 'revisao'"
            type="button"
            class="cursor-pointer"
            @click="proximaAba"
          >
            Próximo
          </Button>

          <Button
            v-else
            type="submit"
            class="cursor-pointer"
            :disabled="isSubmitting"
          >
            {{
              isSubmitting
                ? 'Salvando...'
                : isEditMode
                  ? 'Salvar alterações'
                  : 'Salvar empréstimo'
            }}
          </Button>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>