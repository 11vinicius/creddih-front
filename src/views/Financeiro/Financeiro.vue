<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'

interface PagamentoDetalhe {
  data_pagamento: string
  valor_parcela: number
  valor_pago: number
  saldo_restante: number
  status: 'pago' | 'pendente' | string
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
}

interface PagamentosDoDiaResponse {
  data_referencia: string
  quantidade: number
  total_recebido: number
  pagamentos: PagamentoItem[]
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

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

const obterHeadersAuth = (): HeadersInit => {
  const token =
    localStorage.getItem('token') ||
    localStorage.getItem('auth_token') ||
    sessionStorage.getItem('token')

  const headers: HeadersInit = {
    Accept: 'application/json',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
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
        const url = `${API_BASE_URL}/parcelas/pagamentos-do-dia?data=${encodeURIComponent(data)}`
        const res = await fetch(url, {
          method: 'GET',
          headers: obterHeadersAuth(),
        })

        if (!res.ok) {
          const corpo = await res.json().catch(() => null)
          throw new Error(corpo?.message || `Erro HTTP ${res.status} ao carregar ${data}`)
        }

        return (await res.json()) as PagamentosDoDiaResponse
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
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Falha ao carregar pagamentos.'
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
      const alvo = [
        nomeCliente,
        item.cliente?.documento || '',
        `parcela ${item.numero_parcela ?? ''}`,
        `emprestimo ${item.emprestimo_id}`,
        String(item.parcela_id),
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
    <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <!-- Cabeçalho -->
      <section class="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900">
              Gestão de <span class="text-emerald-600">Pagamentos</span>
            </h1>
            <p class="mt-0.5 text-sm text-slate-500">
              Histórico de recebimentos · Referência {{ formatarDataCurta(dataReferencia) }}
            </p>
          </div>

          <button
            type="button"
            :disabled="loading"
            class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            @click="buscarPagamentos"
          >
            <span>{{ loading ? 'A atualizar...' : 'Atualizar' }}</span>
          </button>
        </div>
      </section>

      <!-- Cards de resumo -->
      <section class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p class="text-lg font-bold text-slate-900">{{ formatarMoeda(totalRecebidoApi) }}</p>
          <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total recebido (API)
          </p>
        </div>

        <div class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p class="text-lg font-bold text-emerald-600">{{ formatarMoeda(totalFiltrado) }}</p>
          <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total filtrado
          </p>
        </div>

        <div class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p class="text-lg font-bold text-slate-900">{{ contagemPorStatus.pagos }}</p>
          <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Parcelas pagas
          </p>
        </div>

        <div class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p class="text-lg font-bold text-amber-600">{{ contagemPorStatus.pendentes }}</p>
          <p class="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Parciais / pendentes
          </p>
        </div>
      </section>

      <!-- Filtros -->
      <section class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div class="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Data início
            </label>
            <input
              v-model="dataInicio"
              type="date"
              class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Data fim
            </label>
            <input
              v-model="dataFim"
              type="date"
              class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label class="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Cliente
            </label>
            <select
              v-model="filtroCliente"
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-emerald-500"
            >
              <option value="todos">Todos</option>
              <option v-for="nome in opcoesClientes" :key="nome" :value="nome">
                {{ nome }}
              </option>
            </select>
          </div>

          <div class="flex items-end">
            <button
              type="button"
              class="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-100"
              @click="limparFiltros"
            >
              × Limpar Filtros
            </button>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
              :class="
                filtroStatus === 'todos'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              "
              @click="filtroStatus = 'todos'"
            >
              Todos
              <span class="rounded-full bg-white/20 px-1.5 py-0.5">{{ contagemPorStatus.total }}</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
              :class="
                filtroStatus === 'pago'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              "
              @click="filtroStatus = 'pago'"
            >
              ✓ Pagos
              <span class="rounded-full bg-black/10 px-1.5 py-0.5">{{ contagemPorStatus.pagos }}</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
              :class="
                filtroStatus === 'pendente'
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              "
              @click="filtroStatus = 'pendente'"
            >
              Pendentes / Parciais
              <span class="rounded-full bg-black/10 px-1.5 py-0.5">
                {{ contagemPorStatus.pendentes }}
              </span>
            </button>
          </div>

          <input
            v-model="pesquisa"
            type="text"
            placeholder="Buscar cliente, parcela ou empréstimo..."
            class="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-emerald-500 sm:w-72"
          />
        </div>
      </section>

      <!-- Lista de pagamentos -->
      <section class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">Pagamentos Recebidos</h2>
            <span class="text-xs text-slate-400">
              {{ pagamentosFiltrados.length }} pagamentos
            </span>
          </div>

          <span class="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            Total recebido: {{ formatarMoeda(totalFiltrado) }}
          </span>
        </div>

        <div v-if="erro" class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {{ erro }}
        </div>

        <div v-else-if="loading" class="space-y-3">
          <div v-for="n in 3" :key="n" class="h-20 animate-pulse rounded-xl bg-slate-100" />
        </div>

        <div
          v-else-if="gruposPorData.length === 0"
          class="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400"
        >
          Nenhum pagamento encontrado para os filtros selecionados.
        </div>

        <div v-else class="space-y-5">
          <div v-for="grupo in gruposPorData" :key="grupo.data" class="space-y-2.5">
            <div class="flex items-center justify-between rounded-lg bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-emerald-800">
              <span>{{ formatarDataCurta(grupo.data) }}</span>
              <span>
                {{ formatarMoeda(grupo.total) }} ({{ grupo.itens.length }} pgtos)
              </span>
            </div>

            <div
              v-for="item in grupo.itens"
              :key="item.parcela_id"
              class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-100 p-4 transition hover:border-emerald-200 hover:bg-slate-50/60"
            >
              <div class="space-y-1">
                <p class="text-sm font-bold text-slate-900">
                  {{ item.cliente?.nome || `Cliente não informado` }}
                </p>
                <p class="text-xs text-slate-400">
                  CTR-{{ item.emprestimo_id }} · Parcela #{{ item.numero_parcela ?? item.parcela_id }}
                  · Venc. {{ formatarDataCurta(item.vencimento) }}
                </p>
                <div class="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                  <span
                    class="rounded-md px-2 py-0.5 font-semibold"
                    :class="
                      item.pagamento.status === 'pago'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    "
                  >
                    {{ item.pagamento.status }}
                  </span>
                  <span v-if="item.cliente?.documento" class="text-slate-500">
                    Doc: {{ item.cliente.documento }}
                  </span>
                  <span v-if="item.pagamento.saldo_restante > 0" class="text-amber-700">
                    Saldo restante: {{ formatarMoeda(item.pagamento.saldo_restante) }}
                  </span>
                </div>
              </div>

              <div class="text-right">
                <p class="text-lg font-bold text-emerald-600">
                  {{ formatarMoeda(item.pagamento.valor_pago) }}
                </p>
                <p class="text-xs text-slate-400">
                  Parcela {{ formatarMoeda(item.pagamento.valor_parcela) }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </AdminLayout>
</template>