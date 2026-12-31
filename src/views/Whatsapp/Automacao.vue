<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useTheme } from '@/composables/useTheme'
import { api } from '@/services/api'

type TabMode = 'dispatch' | 'logs' | 'config'
type TemplateMode = 'detalhada' | 'resumida' | 'resumida_2' | 'pix'

interface InstanciaItem {
  id: number | string
  session_key?: string
  nome: string
  phone_e164?: string | null
  status?: string
  convenios?: string[]
}

interface WhatsappLineApiItem {
  id: number | string
  session_key?: string
  label?: string | null
  phone_e164?: string | null
  status?: string | null
  convenios?: string[] | null
  contact?: {
    convenio?: string | null
  } | null
}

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
  emprestimo?: {
    id: number
    cliente_id: number
    cliente?: ClienteInfo | null
  } | null
}

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-gray-200 bg-transparent px-3.5 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white'

const route = useRoute()
const router = useRouter()
const { isDarkMode } = useTheme()

const activeTab = ref<TabMode>('dispatch')
const selectedInstancia = ref<string>('')
const templateMode = ref<TemplateMode>('detalhada')

const instancias = ref<InstanciaItem[]>([])
const parcelas = ref<ParcelaItem[]>([])
const loadingInstancias = ref(false)
const loadingParcelas = ref(false)
const dispatching = ref(false)
const feedbackMessage = ref('')
const errorMessage = ref('')

const templates: { key: TemplateMode; label: string }[] = [
  { key: 'detalhada', label: 'Detalhada' },
  { key: 'resumida', label: 'Resumida' },
  { key: 'resumida_2', label: 'Resumida 2' },
  { key: 'pix', label: 'Chave PIX' },
]

const getTodayIso = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const todayIso = getTodayIso()

const parseMoney = (val: unknown) => {
  const n = Number(val ?? 0)
  return Number.isFinite(n) ? n : 0
}

const getSaldo = (p: ParcelaItem) => {
  if (p.saldo_restante !== undefined && p.saldo_restante !== null) {
    return Math.max(0, parseMoney(p.saldo_restante))
  }
  return Math.max(
    0,
    Number(
      (
        parseMoney(p.valor) -
        parseMoney(p.valor_pago) -
        parseMoney(p.desconto)
      ).toFixed(2),
    ),
  )
}

const formatCurrency = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const isPaid = (p: ParcelaItem) => p.status === 'pago'
const isOverdue = (p: ParcelaItem) =>
  !isPaid(p) && String(p.vencimento).slice(0, 10) < todayIso
const isDueToday = (p: ParcelaItem) =>
  !isPaid(p) && String(p.vencimento).slice(0, 10) === todayIso

const currentInstancia = computed(() =>
  instancias.value.find(
    (i) =>
      String(i.id) === String(selectedInstancia.value) ||
      String(i.session_key ?? '') === String(selectedInstancia.value),
  ),
)

const filteredParcelas = computed(() => {
  if (!selectedInstancia.value) return []

  const convenios = currentInstancia.value?.convenios ?? []
  let list = parcelas.value.filter((p) => !isPaid(p))

  if (convenios.length > 0) {
    const allowed = new Set(convenios.map((c) => c.toLowerCase()))
    list = list.filter((p) =>
      allowed.has(String(p.emprestimo?.cliente?.convenio ?? '').toLowerCase()),
    )
  }

  const clienteIdParam = route.query.clienteId
  if (clienteIdParam) {
    list = list.filter(
      (p) =>
        String(p.emprestimo?.cliente_id ?? p.emprestimo?.cliente?.id ?? '') ===
        String(clienteIdParam),
    )
  }

  return list
})

const resumo = computed(() => ({
  totalParcelas: filteredParcelas.value.length,
  valorTotal: filteredParcelas.value.reduce((acc, p) => acc + getSaldo(p), 0),
  vencidos: filteredParcelas.value.filter(isOverdue).length,
  vencemHoje: filteredParcelas.value.filter(isDueToday).length,
}))

const fetchInstancias = async () => {
  loadingInstancias.value = true
  try {
    const res = await api.get<
      WhatsappLineApiItem[] | { lines?: WhatsappLineApiItem[]; data?: WhatsappLineApiItem[] }
    >('/lines')

    const rawList = Array.isArray(res.data)
      ? res.data
      : (res.data.lines ?? res.data.data ?? [])

    instancias.value = rawList.map((line) => {
      const contactConvenio = line.contact?.convenio
      const convenios =
        line.convenios && line.convenios.length > 0
          ? line.convenios
          : contactConvenio
            ? [contactConvenio]
            : []

      return {
        id: line.id,
        session_key: line.session_key,
        nome: line.label || line.session_key || `Linha #${line.id}`,
        phone_e164: line.phone_e164 ?? null,
        status: line.status ?? 'disconnected',
        convenios,
      }
    })
  } catch (err: any) {
    instancias.value = []
    errorMessage.value =
      err?.response?.data?.message ||
      'Não foi possível carregar as instâncias do WhatsApp.'
  } finally {
    loadingInstancias.value = false
  }
}

const fetchParcelas = async () => {
  loadingParcelas.value = true
  try {
    const res = await api.get<ParcelaItem[] | { data: ParcelaItem[] }>(
      '/parcelas',
      { params: { per_page: 100 } },
    )
    parcelas.value = Array.isArray(res.data) ? res.data : (res.data.data ?? [])
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message ||
      'Não foi possível carregar as cobranças.'
  } finally {
    loadingParcelas.value = false
  }
}

watch(selectedInstancia, () => {
  feedbackMessage.value = ''
})

const handleDispatch = async () => {
  if (!selectedInstancia.value || filteredParcelas.value.length === 0) return
  dispatching.value = true
  feedbackMessage.value = ''
  errorMessage.value = ''
  try {
    await api.post('/whatsapp/automacao/disparar', {
      instancia_id: currentInstancia.value?.id ?? selectedInstancia.value,
      session_key: currentInstancia.value?.session_key ?? null,
      modelo: templateMode.value,
      parcela_ids: filteredParcelas.value.map((p) => p.id),
    })
    feedbackMessage.value = 'Disparo iniciado com sucesso.'
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message ||
      'Falha ao iniciar o disparo da automação.'
  } finally {
    dispatching.value = false
  }
}

onMounted(() => {
  errorMessage.value = ''
  fetchInstancias()
  fetchParcelas()
})
</script>

<template>
  <AdminLayout>
    <div
      class="mx-auto w-full max-w-7xl space-y-5"
      :data-theme="isDarkMode ? 'dark' : 'light'"
    >
      <!-- Barra superior -->
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white px-4 py-3 text-gray-900 shadow-xs dark:border-gray-800/80 dark:bg-[#0b100d] dark:text-white"
      >
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            aria-label="Voltar"
            @click="router.back()"
          >
            <Icon icon="lucide:chevron-left" class="h-5 w-5" />
          </button>
          <span class="text-base font-bold">WhatsApp - Automação</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'dispatch'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15'
            "
            @click="activeTab = 'dispatch'"
          >
            Disparar
          </button>
          <button
            type="button"
            class="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'logs'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15'
            "
            @click="activeTab = 'logs'"
          >
            Logs
          </button>
          <button
            type="button"
            class="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'config'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15'
            "
            @click="activeTab = 'config'"
          >
            Configurar automação
          </button>
          <button
            type="button"
            class="cursor-pointer rounded-xl bg-gray-100 px-3.5 py-2 text-xs font-semibold text-gray-900 underline underline-offset-4 hover:bg-gray-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            @click="router.back()"
          >
            Voltar
          </button>
        </div>
      </div>

      <template v-if="activeTab === 'dispatch'">
        <!-- Configuração -->
        <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
          <CardContent class="space-y-3 p-5">
            <h2 class="text-sm font-bold text-gray-900 dark:text-white">
              Configuração
            </h2>

            <div class="grid gap-4 lg:grid-cols-2">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Instância
                </label>
                <select
                  v-model="selectedInstancia"
                  :disabled="loadingInstancias"
                  :class="INPUT_CLASS"
                >
                  <option value="">
                    {{ loadingInstancias ? 'Carregando instâncias...' : 'Selecione uma instância' }}
                  </option>
                  <option
                    v-for="inst in instancias"
                    :key="inst.id"
                    :value="String(inst.id)"
                  >
                    {{ inst.nome }}{{ inst.phone_e164 ? ` (${inst.phone_e164})` : '' }}{{ inst.status ? ` • ${inst.status}` : '' }}
                  </option>
                </select>
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Modelo de cobrança
                </label>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    v-for="tpl in templates"
                    :key="tpl.key"
                    type="button"
                    class="h-10 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors"
                    :class="
                      templateMode === tpl.key
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'border-gray-200 bg-transparent text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800'
                    "
                    @click="templateMode = tpl.key"
                  >
                    {{ tpl.label }}
                  </button>
                </div>
              </div>
            </div>

            <p class="text-xs text-gray-500 dark:text-gray-400">
              Selecione a instância para carregar somente as cobranças dos convênios vinculados a ela.
            </p>
          </CardContent>
        </Card>

        <!-- Resumo -->
        <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
          <CardContent class="space-y-3 p-5">
            <h2 class="text-sm font-bold text-gray-900 dark:text-white">
              Resumo
            </h2>

            <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
                <div class="text-xl font-bold text-gray-900 dark:text-white">
                  {{ resumo.totalParcelas }}
                </div>
                <div class="text-xs text-gray-500 dark:text-gray-400">
                  Total parcelas
                </div>
              </div>

              <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
                <div class="text-xl font-bold text-gray-900 dark:text-white">
                  {{ formatCurrency(resumo.valorTotal) }}
                </div>
                <div class="text-xs text-gray-500 dark:text-gray-400">
                  Valor total
                </div>
              </div>

              <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
                <div class="text-xl font-bold text-red-600 dark:text-red-400">
                  {{ resumo.vencidos }}
                </div>
                <div class="text-xs text-gray-500 dark:text-gray-400">
                  Vencidos
                </div>
              </div>

              <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
                <div class="text-xl font-bold text-amber-500 dark:text-amber-400">
                  {{ resumo.vencemHoje }}
                </div>
                <div class="text-xs text-gray-500 dark:text-gray-400">
                  Vence hoje
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- Cobranças filtradas -->
        <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
          <CardContent class="space-y-4 p-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-sm font-bold text-gray-900 dark:text-white">
                Cobranças (filtradas por convênio da instância)
              </h2>

              <Button
                type="button"
                class="cursor-pointer"
                :disabled="!selectedInstancia || filteredParcelas.length === 0 || dispatching"
                @click="handleDispatch"
              >
                {{ dispatching ? 'A disparar...' : 'Disparar cobranças' }}
              </Button>
            </div>

            <p v-if="feedbackMessage" class="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {{ feedbackMessage }}
            </p>
            <p v-if="errorMessage" class="text-xs font-medium text-red-600 dark:text-red-400">
              {{ errorMessage }}
            </p>

            <p v-if="!selectedInstancia" class="text-sm text-gray-500 dark:text-gray-400">
              Selecione uma instância para visualizar as cobranças.
            </p>
            <p v-else-if="loadingParcelas" class="text-sm text-gray-500 dark:text-gray-400">
              A carregar cobranças...
            </p>
            <p v-else-if="filteredParcelas.length === 0" class="text-sm text-gray-500 dark:text-gray-400">
              Nenhuma cobrança encontrada para os convênios desta instância.
            </p>
            <div
              v-else
              class="divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800"
            >
              <div
                v-for="item in filteredParcelas"
                :key="item.id"
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <div class="font-semibold text-gray-900 dark:text-white">
                    {{
                      item.emprestimo?.cliente?.nome ??
                      item.emprestimo?.cliente?.nome_completo ??
                      'Cliente sem nome'
                    }}
                  </div>
                  <div class="text-xs text-gray-500 dark:text-gray-400">
                    Contrato #{{ item.emprestimo_id }} • Parcela #{{ item.numero ?? item.id }}
                  </div>
                </div>
                <div class="font-bold text-gray-900 dark:text-white">
                  {{ formatCurrency(getSaldo(item)) }}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </template>

      <Card v-else-if="activeTab === 'logs'" class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
        <CardContent class="p-5 text-sm text-gray-500 dark:text-gray-400">
          Nenhum log de disparo registado para esta sessão.
        </CardContent>
      </Card>

      <Card v-else class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
        <CardContent class="space-y-4 p-5">
          <h2 class="text-sm font-bold text-gray-900 dark:text-white">
            Configurar automação
          </h2>
          <div class="grid gap-4 md:grid-cols-2">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Horário padrão de envio
              </label>
              <input type="time" value="09:00" :class="INPUT_CLASS" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Intervalo entre mensagens (segundos)
              </label>
              <input type="number" min="1" value="5" :class="INPUT_CLASS" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </AdminLayout>
</template>