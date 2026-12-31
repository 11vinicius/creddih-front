<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { api } from '@/services/api'

type FilterMode = 'all' | 'due_or_overdue' | 'overdue_only' | 'due_today'

interface ClienteInfo {
  id: number
  nome?: string
  nome_completo?: string
  razao_social?: string
  name?: string
  telefone?: string | null
  celular?: string | null
  convenio?: string | null
}

interface EmprestimoInfo {
  id: number
  cliente_id: number
  status?: string
  valor_total?: number | string
  cliente?: ClienteInfo | null
}

interface ParcelaItem {
  id: number
  emprestimo_id: number
  numero?: number | null
  vencimento: string
  valor: number | string
  valor_pago?: number | string
  desconto?: number | string
  saldo_restante?: number | string
  status: string
  emprestimo?: EmprestimoInfo | null
}

interface ParcelaPaginatedResponse {
  data: ParcelaItem[]
  current_page: number
  last_page: number
  per_page: number
  total: number
}

interface ClienteCobrancaGroup {
  key: string
  clienteId: number | null
  nome: string
  telefone: string
  convenio: string
  quantidadeParcelas: number
  valorTotal: number
  parcelas: ParcelaItem[]
}

const router = useRouter()

const loading = ref(false)
const errorMessage = ref('')
const parcelas = ref<ParcelaItem[]>([])
const expandedKeys = ref<Record<string, boolean>>({})

const activeFilter = ref<FilterMode>('due_or_overdue')
const searchQuery = ref('')
const appliedSearch = ref('')
const perPage = ref<number>(10)
const currentPage = ref<number>(1)

const getTodayIso = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const todayIso = getTodayIso()

const parseIsoDateUtc = (dateStr: string) => {
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number)
  return Date.UTC(y, (m || 1) - 1, d || 1)
}

const getDaysDiffFromToday = (dateStr: string) => {
  const msPerDay = 1000 * 60 * 60 * 24
  return Math.round((parseIsoDateUtc(dateStr) - parseIsoDateUtc(todayIso)) / msPerDay)
}

const parseMoney = (val: unknown) => {
  const n = Number(val ?? 0)
  return Number.isFinite(n) ? n : 0
}

const getSaldo = (p: ParcelaItem) => {
  if (p.saldo_restante !== undefined && p.saldo_restante !== null) {
    return Math.max(0, parseMoney(p.saldo_restante))
  }
  const saldo =
    parseMoney(p.valor) - parseMoney(p.valor_pago) - parseMoney(p.desconto)
  return Math.max(0, Number(saldo.toFixed(2)))
}

const formatCurrency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

const formatDateBr = (dateStr: string) => {
  const clean = String(dateStr).slice(0, 10)
  const parts = clean.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

const resolveClienteNome = (cliente?: ClienteInfo | null) =>
  cliente?.nome ??
  cliente?.nome_completo ??
  cliente?.razao_social ??
  cliente?.name ??
  'Cliente sem nome'

const resolveClienteTelefone = (cliente?: ClienteInfo | null) =>
  cliente?.telefone ?? cliente?.celular ?? 'Sem telefone'

const isPaid = (p: ParcelaItem) => p.status === 'pago'
const isOverdue = (p: ParcelaItem) =>
  !isPaid(p) && String(p.vencimento).slice(0, 10) < todayIso
const isDueToday = (p: ParcelaItem) =>
  !isPaid(p) && String(p.vencimento).slice(0, 10) === todayIso

const getDueLabel = (parcela: ParcelaItem) => {
  if (isPaid(parcela)) return `Paga • ${formatDateBr(parcela.vencimento)}`
  const diff = getDaysDiffFromToday(parcela.vencimento)
  if (diff < 0) return `Vencida há ${Math.abs(diff)} dia(s) • ${formatDateBr(parcela.vencimento)}`
  if (diff === 0) return `Vence hoje • ${formatDateBr(parcela.vencimento)}`
  return `Vence em ${diff} dia(s) • ${formatDateBr(parcela.vencimento)}`
}

const getDueBadge = (parcela: ParcelaItem) => {
  if (isPaid(parcela)) return 'Pago'
  const diff = getDaysDiffFromToday(parcela.vencimento)
  if (diff < 0) return `${Math.abs(diff)}d`
  if (diff === 0) return 'Hoje'
  return `${diff}d`
}

const goToAutomacao = (group?: ClienteCobrancaGroup) => {
  router.push({
    path: '/whatsapp/automacao',
   
  })
}

const fetchParcelas = async () => {
  loading.value = true
  errorMessage.value = ''

  try {
    const response = await api.get<ParcelaPaginatedResponse | ParcelaItem[]>(
      '/parcelas',
      {
        params: { per_page: 100 },
      },
    )

    const payload = response.data
    parcelas.value = Array.isArray(payload) ? payload : (payload.data ?? [])
  } catch (err: unknown) {
    errorMessage.value =
      'Não foi possível carregar as parcelas do utilizador autenticado.'
    console.error(err)
  } finally {
    loading.value = false
  }
}

onMounted(fetchParcelas)

const openParcelas = computed(() => parcelas.value.filter((p) => !isPaid(p)))
const overdueParcelas = computed(() => parcelas.value.filter(isOverdue))
const dueTodayParcelas = computed(() => parcelas.value.filter(isDueToday))
const dueOrOverdueParcelas = computed(() =>
  parcelas.value.filter((p) => isOverdue(p) || isDueToday(p)),
)

const kpis = computed(() => ({
  totalParcelas: openParcelas.value.length,
  valorTotal: openParcelas.value.reduce((acc, p) => acc + getSaldo(p), 0),
  vencidos: overdueParcelas.value.length,
  vencemHoje: dueTodayParcelas.value.length,
}))

const filterCounts = computed(() => ({
  all: openParcelas.value.length,
  due_or_overdue: dueOrOverdueParcelas.value.length,
  overdue_only: overdueParcelas.value.length,
  due_today: dueTodayParcelas.value.length,
}))

const filteredParcelas = computed(() => {
  let base = openParcelas.value

  if (activeFilter.value === 'due_or_overdue') {
    base = dueOrOverdueParcelas.value
  } else if (activeFilter.value === 'overdue_only') {
    base = overdueParcelas.value
  } else if (activeFilter.value === 'due_today') {
    base = dueTodayParcelas.value
  }

  const term = appliedSearch.value.trim().toLowerCase()
  if (!term) return base

  return base.filter((p) => {
    const cliente = p.emprestimo?.cliente
    const nome = resolveClienteNome(cliente).toLowerCase()
    const tel = resolveClienteTelefone(cliente).toLowerCase()
    const conv = String(cliente?.convenio ?? '').toLowerCase()
    return nome.includes(term) || tel.includes(term) || conv.includes(term)
  })
})

const groupedClients = computed<ClienteCobrancaGroup[]>(() => {
  const map = new Map<string, ClienteCobrancaGroup>()

  for (const p of filteredParcelas.value) {
    const cliente = p.emprestimo?.cliente
    const clienteId = cliente?.id ?? p.emprestimo?.cliente_id ?? null
    const key = clienteId ? `cliente-${clienteId}` : `emp-${p.emprestimo_id}`

    if (!map.has(key)) {
      map.set(key, {
        key,
        clienteId,
        nome: resolveClienteNome(cliente),
        telefone: resolveClienteTelefone(cliente),
        convenio: cliente?.convenio ?? 'Convênio',
        quantidadeParcelas: 0,
        valorTotal: 0,
        parcelas: [],
      })
    }

    const group = map.get(key)!
    group.quantidadeParcelas += 1
    group.valorTotal = Number((group.valorTotal + getSaldo(p)).toFixed(2))
    group.parcelas.push(p)
  }

  return Array.from(map.values()).sort((a, b) => b.valorTotal - a.valorTotal)
})

const totalPages = computed(() =>
  Math.max(1, Math.ceil(groupedClients.value.length / perPage.value)),
)

const paginatedClients = computed(() => {
  const start = (currentPage.value - 1) * perPage.value
  return groupedClients.value.slice(start, start + perPage.value)
})

const rangeStart = computed(() =>
  groupedClients.value.length === 0
    ? 0
    : (currentPage.value - 1) * perPage.value + 1,
)

const rangeEnd = computed(() =>
  Math.min(groupedClients.value.length, currentPage.value * perPage.value),
)

watch([activeFilter, perPage], () => {
  currentPage.value = 1
})

const applySearch = () => {
  appliedSearch.value = searchQuery.value
  currentPage.value = 1
}

const toggleExpand = (key: string) => {
  expandedKeys.value[key] = !expandedKeys.value[key]
}

const cobrarAgora = (group: ClienteCobrancaGroup) => {
  const digits = group.telefone.replace(/\D/g, '')
  const texto = encodeURIComponent(
    `Olá ${group.nome}, identificamos ${group.quantidadeParcelas} parcela(s) em aberto no valor total de ${formatCurrency(group.valorTotal)}.`,
  )
  if (digits.length >= 10) {
    window.open(`https://wa.me/55${digits}?text=${texto}`, '_blank', 'noopener')
  }
}
</script>

<template>
  <AdminLayout>
    <div class="mx-auto w-full max-w-7xl space-y-5">
      <!-- Cabeçalho com botão de criar automação -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-gray-900 dark:text-white">
            Cobranças
          </h1>
          <p class="text-sm text-gray-500 dark:text-gray-400">
            Acompanhe parcelas vencidas, do dia e dispare cobranças.
          </p>
        </div>

        <Button
          type="button"
          class="bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-sm hover:opacity-95 cursor-pointer"
          @click="goToAutomacao()"
        >
          <Icon icon="lucide:sparkles" class="mr-2 h-4 w-4" />
          Criar automação
        </Button>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card size="sm" class="rounded-2xl border-gray-200/80 shadow-xs">
          <CardContent class="space-y-1 p-1">
            <div class="text-2xl font-bold text-gray-900 dark:text-white">
              {{ kpis.totalParcelas }}
            </div>
            <div class="text-xs text-gray-500 dark:text-gray-400">
              Total Parcelas
            </div>
          </CardContent>
        </Card>

        <Card size="sm" class="rounded-2xl border-gray-200/80 shadow-xs">
          <CardContent class="space-y-1 p-1">
            <div class="text-2xl font-bold text-gray-900 dark:text-white">
              {{ formatCurrency(kpis.valorTotal) }}
            </div>
            <div class="text-xs text-gray-500 dark:text-gray-400">
              Valor Total
            </div>
          </CardContent>
        </Card>

        <Card size="sm" class="rounded-2xl border-gray-200/80 shadow-xs">
          <CardContent class="space-y-1 p-1">
            <div class="text-2xl font-bold text-red-600 dark:text-red-400">
              {{ kpis.vencidos }}
            </div>
            <div class="text-xs text-gray-500 dark:text-gray-400">
              Vencidos
            </div>
          </CardContent>
        </Card>

        <Card size="sm" class="rounded-2xl border-gray-200/80 shadow-xs">
          <CardContent class="space-y-1 p-1">
            <div class="text-2xl font-bold text-amber-500 dark:text-amber-400">
              {{ kpis.vencemHoje }}
            </div>
            <div class="text-xs text-gray-500 dark:text-gray-400">
              Vencem Hoje
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Abas de filtro -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          class="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer"
          :class="
            activeFilter === 'all'
              ? 'border-transparent bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-sm'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300'
          "
          @click="activeFilter = 'all'"
        >
          <span>Todos</span>
          <span
            class="rounded-full px-2 py-0.5 text-xs"
            :class="
              activeFilter === 'all'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
            "
          >
            {{ filterCounts.all }}
          </span>
        </button>

        <button
          type="button"
          class="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer"
          :class="
            activeFilter === 'due_or_overdue'
              ? 'border-transparent bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-sm'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300'
          "
          @click="activeFilter = 'due_or_overdue'"
        >
          <span>Vencidos / vence hoje</span>
          <span
            class="rounded-full px-2 py-0.5 text-xs"
            :class="
              activeFilter === 'due_or_overdue'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
            "
          >
            {{ filterCounts.due_or_overdue }}
          </span>
        </button>

        <button
          type="button"
          class="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer"
          :class="
            activeFilter === 'overdue_only'
              ? 'border-transparent bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-sm'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300'
          "
          @click="activeFilter = 'overdue_only'"
        >
          <span>Só vencidos</span>
          <span
            class="rounded-full px-2 py-0.5 text-xs"
            :class="
              activeFilter === 'overdue_only'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
            "
          >
            {{ filterCounts.overdue_only }}
          </span>
        </button>

        <button
          type="button"
          class="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer"
          :class="
            activeFilter === 'due_today'
              ? 'border-transparent bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-sm'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300'
          "
          @click="activeFilter = 'due_today'"
        >
          <span>Vencem Hoje</span>
          <span
            class="rounded-full px-2 py-0.5 text-xs"
            :class="
              activeFilter === 'due_today'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
            "
          >
            {{ filterCounts.due_today }}
          </span>
        </button>
      </div>

      <!-- Barra de pesquisa + limite + aplicar -->
      <Card size="sm" class="rounded-2xl border-gray-200/80 shadow-xs">
        <CardContent class="flex flex-col gap-3 p-1 sm:flex-row sm:items-center">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Pesquisar cliente por nome, telefone ou convênio"
            class="h-10 flex-1 rounded-lg border border-gray-200 bg-transparent px-3.5 text-base text-gray-800 outline-none focus:border-[#06b6d4] dark:border-gray-700 dark:text-white"
            @keyup.enter="applySearch"
          />

          <div class="flex items-center gap-2">
            <select
              v-model.number="perPage"
              class="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <option :value="10">10 / pág</option>
              <option :value="20">20 / pág</option>
              <option :value="50">50 / pág</option>
            </select>

            <Button type="button" variant="outline" @click="applySearch">
              Aplicar
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Resumo de paginação -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="text-sm text-gray-500 dark:text-gray-400">
          Exibindo {{ rangeStart }}–{{ rangeEnd }} de
          {{ groupedClients.length }} cliente(s) · página {{ currentPage }} de
          {{ totalPages }}
        </div>

        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="currentPage <= 1"
            @click="currentPage--"
          >
            ← Anterior
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="currentPage >= totalPages"
            @click="currentPage++"
          >
            Próxima →
          </Button>
        </div>
      </div>

      <!-- Estados -->
      <Card v-if="loading" class="rounded-2xl">
        <CardContent class="py-10 text-center text-sm text-gray-500">
          A carregar parcelas...
        </CardContent>
      </Card>

      <Card v-else-if="errorMessage" class="rounded-2xl border-red-200">
        <CardContent class="py-10 text-center text-sm text-red-600">
          {{ errorMessage }}
        </CardContent>
      </Card>

      <Card v-else-if="paginatedClients.length === 0" class="rounded-2xl">
        <CardContent class="py-10 text-center text-sm text-gray-500">
          Nenhuma parcela encontrada para os filtros selecionados.
        </CardContent>
      </Card>

      <!-- Lista de cobranças por cliente -->
      <div v-else class="space-y-3">
        <Card
          v-for="group in paginatedClients"
          :key="group.key"
          size="sm"
          class="rounded-2xl border-gray-200/80 shadow-xs transition-colors hover:border-[#06b6d4]/40"
        >
          <CardContent class="p-1">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 space-y-1">
                <div class="truncate text-base font-semibold text-gray-900 dark:text-white">
                  {{ group.nome }}
                </div>
                <div class="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <span>{{ group.telefone }}</span>
                  <span>•</span>
                  <span>{{ group.convenio }}</span>
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 sm:justify-end">
                <button
                  type="button"
                  class="text-right cursor-pointer"
                  @click="cobrarAgora(group)"
                >
                  <div class="text-sm font-bold text-red-600 dark:text-red-400">
                    {{ group.quantidadeParcelas }}
                  </div>
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-gray-500 underline-offset-2 hover:underline">
                    COBRAR AGORA
                  </div>
                </button>

                <div class="text-right">
                  <div class="text-base font-bold text-gray-900 dark:text-white">
                    {{ formatCurrency(group.valorTotal) }}
                  </div>
                  <div class="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    VALOR (HOJE+VENCIDO)
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Expandir parcelas"
                  @click="toggleExpand(group.key)"
                >
                  <Icon
                    :icon="
                      expandedKeys[group.key]
                        ? 'lucide:chevron-up'
                        : 'lucide:chevron-down'
                    "
                    class="h-4 w-4"
                  />
                </Button>
              </div>
            </div>

            <!-- Detalhe expansível das parcelas com dias de vencimento -->
            <div
              v-if="expandedKeys[group.key]"
              class="mt-4 space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800"
            >
              <div
                v-for="parcela in group.parcelas"
                :key="parcela.id"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3 text-xs dark:bg-white/[0.03]"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <span class="font-semibold text-gray-800 dark:text-gray-200">
                    #{{ parcela.numero ?? parcela.id }}
                  </span>

                  <div class="min-w-0 space-y-0.5">
                    <div class="text-gray-600 dark:text-gray-300">
                      {{ getDueLabel(parcela) }}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-[11px] text-[#2563eb] dark:text-cyan-400">
                      <span>{{ group.convenio }}</span>
                      <span>•</span>
                      <span>Contrato: #{{ parcela.emprestimo_id }}</span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-3">
                  <span class="text-sm font-bold text-gray-900 dark:text-white">
                    {{ formatCurrency(getSaldo(parcela)) }}
                  </span>

                  <span
                    class="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                    :class="
                      isOverdue(parcela)
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-300'
                        : isDueToday(parcela)
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                          : 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300'
                    "
                  >
                    {{ getDueBadge(parcela) }}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  </AdminLayout>
</template>