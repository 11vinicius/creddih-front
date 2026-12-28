<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button' // ajusta o caminho se o index.ts estiver noutro diretório
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card' // ajusta o caminho se o index.ts estiver noutro diretório
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTheme, type Theme } from '@/composables/useTheme' // ajusta o caminho para o teu composable
import { api } from '@/services/api' // ajusta o caminho se o teu api.ts estiver noutro diretório

interface UsuarioBaixa {
  id?: number | null
  nome?: string | null
  name?: string | null
}

interface PagamentoDetalhe {
  data_pagamento: string
  valor_parcela: number
  valor_pago: number
  saldo_restante: number
  status: 'pago' | 'pendente' | string
  baixado_por?: number | UsuarioBaixa | null
}

interface ClienteResumo {
  id: number
  nome?: string | null
  documento?: string | null
  telefone?: string | null
}

interface PagamentoItem {
  parcela_id: number
  emprestimo_id: number
  numero_parcela: number | null
  vencimento: string
  pagamento: PagamentoDetalhe
  cliente?: ClienteResumo | null
  baixado_por?: number | UsuarioBaixa | null
}

interface PagamentosDoDiaResponse {
  data_referencia: string
  quantidade: number
  total_recebido: number
  pagamentos: PagamentoItem[]
}

const SENTINEL_TODOS = '__all__'

const { theme, isDarkMode, toggleTheme, setTheme } = useTheme()

const hojeISO = () => new Date().toISOString().slice(0, 10)

const dataInicio = ref(hojeISO())
const dataFim = ref(hojeISO())
const filtroStatus = ref<'todos' | 'pago' | 'pendente'>('todos')
const filtroCliente = ref<string>('todos')
const pesquisa = ref('')

const loading = ref(false)
const erro = ref<string | null>(null)
const dataReferencia = ref(hojeISO())
const totalRecebidoApi = ref(0)
const pagamentos = ref<PagamentoItem[]>([])

const ciclarTema = () => {
  const ordem: Theme[] = ['light', 'dark', 'auto']
  const atual = ordem.indexOf(theme.value)
  setTheme(ordem[(atual + 1) % ordem.length])
}

const rotuloTema = computed(() => {
  if (theme.value === 'auto') {
    return isDarkMode.value ? 'Tema: Auto (Escuro)' : 'Tema: Auto (Claro)'
  }
  return isDarkMode.value ? 'Tema: Escuro' : 'Tema: Claro'
})

const formatarMoeda = (valor: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(valor || 0))

const formatarDataCurta = (iso?: string | null) => {
  if (!iso) return '—'
  const parteData = iso.slice(0, 10)
  const [ano, mes, dia] = parteData.split('-')
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}

const obterNomeBaixador = (item: PagamentoItem): string | null => {
  const origem = item.pagamento?.baixado_por ?? item.baixado_por
  if (!origem) return null
  if (typeof origem === 'object') {
    return origem.nome?.trim() || origem.name?.trim() || (origem.id ? `#${origem.id}` : null)
  }
  return `#${origem}`
}

const gerarDatasIntervalo = (inicio: string, fim: string): string[] => {
  const d1 = new Date(`${inicio}T00:00:00`)
  const d2 = new Date(`${fim}T00:00:00`)
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) {
    return [hojeISO()]
  }

  const start = d1 <= d2 ? d1 : d2
  const end = d1 <= d2 ? d2 : d1

  const datas: string[] = []
  const cursor = new Date(start)
  let guarda = 0

  while (cursor <= end && guarda < 31) {
    datas.push(cursor.toISOString().slice(0, 10))
    cursor.setDate(cursor.getDate() + 1)
    guarda++
  }

  return datas
}

const buscarPagamentos = async () => {
  loading.value = true
  erro.value = null

  try {
    const datas = gerarDatasIntervalo(dataInicio.value, dataFim.value)

    const respostas = await Promise.all(
      datas.map(async (data) => {
        const { data: payload } = await api.get<PagamentosDoDiaResponse>(
          '/parcelas/pagamentos-do-dia',
          { params: { data } },
        )
        return payload
      }),
    )

    const mapaUnico = new Map<number, PagamentoItem>()
    let somaApi = 0

    for (const payload of respostas) {
      somaApi += Number(payload.total_recebido || 0)
      for (const item of payload.pagamentos || []) {
        mapaUnico.set(item.parcela_id, item)
      }
    }

    pagamentos.value = Array.from(mapaUnico.values())
    dataReferencia.value = respostas[respostas.length - 1]?.data_referencia || dataFim.value
    totalRecebidoApi.value =
      datas.length === 1
        ? Number(respostas[0]?.total_recebido ?? somaApi)
        : Number(somaApi.toFixed(2))
  } catch (e: any) {
    const status = e?.response?.status
    erro.value =
      e?.response?.data?.message ||
      (status ? `Erro HTTP ${status} ao carregar ${dataInicio.value}` : 'Falha ao carregar pagamentos.')
    pagamentos.value = []
    totalRecebidoApi.value = 0
  } finally {
    loading.value = false
  }
}

const opcoesClientes = computed(() => {
  const nomes = new Set<string>()
  for (const item of pagamentos.value) {
    const nome = item.cliente?.nome?.trim()
    if (nome) nomes.add(nome)
  }
  return Array.from(nomes).sort((a, b) => a.localeCompare(b))
})

const filtroClienteModel = computed({
  get: () => (filtroCliente.value === 'todos' ? SENTINEL_TODOS : filtroCliente.value),
  set: (val: string) => {
    filtroCliente.value = val === SENTINEL_TODOS ? 'todos' : val
  },
})

const pagamentosFiltrados = computed(() => {
  const termo = pesquisa.value.trim().toLowerCase()

  return pagamentos.value.filter((item) => {
    if (filtroStatus.value !== 'todos' && item.pagamento.status !== filtroStatus.value) {
      return false
    }

    const nomeCliente = item.cliente?.nome?.trim() || `Cliente #${item.emprestimo_id}`
    if (filtroCliente.value !== 'todos' && nomeCliente !== filtroCliente.value) {
      return false
    }

    if (termo) {
      const baixador = obterNomeBaixador(item) || ''
      const alvo = [
        nomeCliente,
        item.cliente?.documento || '',
        `parcela ${item.numero_parcela ?? ''}`,
        `emprestimo ${item.emprestimo_id}`,
        String(item.parcela_id),
        baixador,
      ]
        .join(' ')
        .toLowerCase()

      if (!alvo.includes(termo)) return false
    }

    return true
  })
})

const totalFiltrado = computed(() =>
  pagamentosFiltrados.value.reduce((acc, item) => acc + Number(item.pagamento.valor_pago || 0), 0),
)

const contagemPorStatus = computed(() => {
  let pagos = 0
  let pendentes = 0
  for (const item of pagamentos.value) {
    if (item.pagamento.status === 'pago') pagos++
    else pendentes++
  }
  return { pagos, pendentes, total: pagamentos.value.length }
})

const gruposPorData = computed(() => {
  const grupos = new Map<string, { data: string; total: number; itens: PagamentoItem[] }>()

  for (const item of pagamentosFiltrados.value) {
    const chave = (item.pagamento.data_pagamento || dataReferencia.value).slice(0, 10)
    if (!grupos.has(chave)) {
      grupos.set(chave, { data: chave, total: 0, itens: [] })
    }
    const grupo = grupos.get(chave)!
    grupo.itens.push(item)
    grupo.total += Number(item.pagamento.valor_pago || 0)
  }

  return Array.from(grupos.values()).sort((a, b) => b.data.localeCompare(a.data))
})

const limparFiltros = () => {
  const hoje = hojeISO()
  dataInicio.value = hoje
  dataFim.value = hoje
  filtroStatus.value = 'todos'
  filtroCliente.value = 'todos'
  pesquisa.value = ''
  buscarPagamentos()
}

watch([dataInicio, dataFim], ([inicio, fim]) => {
  if (inicio && fim) {
    buscarPagamentos()
  }
})

onMounted(() => {
  buscarPagamentos()
})
</script>

<template>
  <AdminLayout>
    <div :data-theme="theme" class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <!-- Cabeçalho -->
      <Card size="sm" class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardContent class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Gestão de <span class="text-blue-600 dark:text-blue-400">Pagamentos</span>
            </h1>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Histórico de recebimentos · Referência {{ formatarDataCurta(dataReferencia) }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              class="rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              :aria-pressed="isDarkMode"
              @click="ciclarTema"
              @contextmenu.prevent="toggleTheme"
            >
              {{ rotuloTema }}
            </Button>

            <Button
              variant="outline"
              size="sm"
              :disabled="loading"
              class="rounded-xl border-none bg-slate-50 text-slate-700 shadow-xs hover:bg-slate-100 hover:shadow-sm disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              @click="buscarPagamentos"
            >
              {{ loading ? 'A atualizar...' : 'Atualizar' }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Cards de resumo -->
      <section class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card size="sm" class="gap-1 rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent>
            <p class="text-lg font-bold text-slate-900 dark:text-slate-100">
              {{ formatarMoeda(totalRecebidoApi) }}
            </p>
            <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total recebido (API)
            </p>
          </CardContent>
        </Card>

        <Card size="sm" class="gap-1 rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent>
            <p class="text-lg font-bold text-blue-600 dark:text-blue-400">
              {{ formatarMoeda(totalFiltrado) }}
            </p>
            <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total filtrado
            </p>
          </CardContent>
        </Card>

        <Card size="sm" class="gap-1 rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent>
            <p class="text-lg font-bold text-slate-900 dark:text-slate-100">
              {{ contagemPorStatus.pagos }}
            </p>
            <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Parcelas pagas
            </p>
          </CardContent>
        </Card>

        <Card size="sm" class="gap-1 rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent>
            <p class="text-lg font-bold text-amber-600 dark:text-amber-400">
              {{ contagemPorStatus.pendentes }}
            </p>
            <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Parciais / pendentes
            </p>
          </CardContent>
        </Card>
      </section>

      <!-- Filtros -->
      <Card size="sm" class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardContent>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Data início
              </label>
              <Input
                v-model="dataInicio"
                type="date"
                class="border-none bg-slate-50 shadow-xs focus-visible:bg-white focus-visible:shadow-sm dark:bg-slate-800 dark:text-slate-100 dark:focus-visible:bg-slate-800"
              />
            </div>

            <div>
              <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Data fim
              </label>
              <Input
                v-model="dataFim"
                type="date"
                class="border-none bg-slate-50 shadow-xs focus-visible:bg-white focus-visible:shadow-sm dark:bg-slate-800 dark:text-slate-100 dark:focus-visible:bg-slate-800"
              />
            </div>

            <div>
              <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Cliente
              </label>
              <Select v-model="filtroClienteModel">
                <SelectTrigger class="w-full cursor-pointer border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
                  <SelectGroup>
                    <SelectItem :value="SENTINEL_TODOS">Todos</SelectItem>
                    <SelectItem v-for="nome in opcoesClientes" :key="nome" :value="nome">
                      {{ nome }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div class="flex items-end">
              <Button
                variant="ghost"
                size="sm"
                class="w-full rounded-xl bg-rose-50 text-rose-600 shadow-xs hover:bg-rose-100 hover:text-rose-700 hover:shadow-sm dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/70"
                @click="limparFiltros"
              >
                × Limpar Filtros
              </Button>
            </div>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <Button
                :variant="filtroStatus === 'todos' ? 'default' : 'ghost'"
                size="xs"
                class="rounded-full font-semibold"
                :class="
                  filtroStatus === 'todos'
                    ? 'bg-slate-800 text-white shadow-xs hover:bg-slate-900 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white'
                    : 'bg-slate-100 text-slate-600 shadow-xs hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                "
                @click="filtroStatus = 'todos'"
              >
                Todos
                <span class="rounded-full bg-white/20 px-1.5 py-0.5 dark:bg-black/15">
                  {{ contagemPorStatus.total }}
                </span>
              </Button>

              <Button
                :variant="filtroStatus === 'pago' ? 'default' : 'ghost'"
                size="xs"
                class="rounded-full font-semibold"
                :class="
                  filtroStatus === 'pago'
                    ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                    : 'bg-blue-50 text-blue-700 shadow-xs hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/70'
                "
                @click="filtroStatus = 'pago'"
              >
                ✓ Pagos
                <span class="rounded-full bg-black/10 px-1.5 py-0.5 dark:bg-white/15">
                  {{ contagemPorStatus.pagos }}
                </span>
              </Button>

              <Button
                :variant="filtroStatus === 'pendente' ? 'default' : 'ghost'"
                size="xs"
                class="rounded-full font-semibold"
                :class="
                  filtroStatus === 'pendente'
                    ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600'
                    : 'bg-amber-50 text-amber-700 shadow-xs hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/70'
                "
                @click="filtroStatus = 'pendente'"
              >
                Pendentes / Parciais
                <span class="rounded-full bg-black/10 px-1.5 py-0.5 dark:bg-white/15">
                  {{ contagemPorStatus.pendentes }}
                </span>
              </Button>
            </div>

            <Input
              v-model="pesquisa"
              type="text"
              placeholder="Buscar cliente, parcela, empréstimo ou baixador..."
              class="w-full border-none bg-slate-50 shadow-xs focus-visible:bg-white focus-visible:shadow-sm sm:w-72 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:bg-slate-800"
            />
          </div>
        </CardContent>
      </Card>

      <!-- Lista de pagamentos -->
      <Card size="sm" class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardHeader class="flex-row flex-wrap items-center justify-between gap-2 pb-3 shadow-[inset_0_-1px_0_0_rgba(15,23,42,0.06)] dark:shadow-[inset_0_-1px_0_0_rgba(255,255,255,0.08)]">
          <div class="flex items-center gap-2">
            <CardTitle class="mb-0 text-base font-bold text-slate-900 dark:text-slate-100">
              Pagamentos Recebidos
            </CardTitle>
            <span class="text-xs text-slate-500 dark:text-slate-400">
              {{ pagamentosFiltrados.length }} pagamentos
            </span>
          </div>

          <span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 shadow-xs dark:bg-blue-950/70 dark:text-blue-300">
            Total recebido: {{ formatarMoeda(totalFiltrado) }}
          </span>
        </CardHeader>

        <CardContent>
          <div v-if="erro" class="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 shadow-xs dark:bg-rose-950/60 dark:text-rose-300">
            {{ erro }}
          </div>

          <div v-else-if="loading" class="space-y-3">
            <div v-for="n in 3" :key="n" class="h-20 animate-pulse rounded-xl bg-slate-100 shadow-xs dark:bg-slate-800" />
          </div>

          <div
            v-else-if="gruposPorData.length === 0"
            class="rounded-xl bg-slate-50 py-10 text-center text-sm text-slate-500 shadow-inner dark:bg-slate-800/70 dark:text-slate-400"
          >
            Nenhum pagamento encontrado para os filtros selecionados.
          </div>

          <div v-else class="space-y-5">
            <div v-for="grupo in gruposPorData" :key="grupo.data" class="space-y-2.5">
              <div class="flex items-center justify-between rounded-lg bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-blue-800 shadow-xs dark:bg-blue-950/60 dark:text-blue-200">
                <span>{{ formatarDataCurta(grupo.data) }}</span>
                <span>
                  {{ formatarMoeda(grupo.total) }} ({{ grupo.itens.length }} pgtos)
                </span>
              </div>

              <Card
                v-for="item in grupo.itens"
                :key="item.parcela_id"
                size="sm"
                class="flex-row flex-wrap items-center justify-between gap-4 rounded-xl border-none bg-white p-4 shadow-xs transition hover:bg-slate-50/80 hover:shadow-md dark:bg-slate-800/80 dark:hover:bg-slate-800"
              >
                <div class="space-y-1">
                  <p class="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {{ item.cliente?.nome || `Cliente não informado` }}
                  </p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    CTR-{{ item.emprestimo_id }} · Parcela #{{ item.numero_parcela ?? item.parcela_id }}
                    · Venc. {{ formatarDataCurta(item.vencimento) }}
                  </p>
                  <div class="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                    <span
                      class="rounded-md px-2 py-0.5 font-semibold shadow-xs"
                      :class="
                        item.pagamento.status === 'pago'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/70 dark:text-blue-200'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/70 dark:text-amber-200'
                      "
                    >
                      {{ item.pagamento.status }}
                    </span>
                    <span v-if="item.cliente?.documento" class="text-slate-500 dark:text-slate-400">
                      Doc: {{ item.cliente.documento }}
                    </span>
                    <span v-if="obterNomeBaixador(item)" class="text-slate-600 dark:text-slate-300">
                      Baixado por: <strong class="font-semibold">{{ obterNomeBaixador(item) }}</strong>
                    </span>
                    <span v-if="item.pagamento.saldo_restante > 0" class="text-amber-700 dark:text-amber-300">
                      Saldo restante: {{ formatarMoeda(item.pagamento.saldo_restante) }}
                    </span>
                  </div>
                </div>

                <div class="text-right">
                  <p class="text-lg font-bold text-blue-600 dark:text-blue-400">
                    {{ formatarMoeda(item.pagamento.valor_pago) }}
                  </p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    Parcela {{ formatarMoeda(item.pagamento.valor_parcela) }}
                  </p>
                </div>
              </Card>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </AdminLayout>
</template>