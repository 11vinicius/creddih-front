<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useTheme } from '@/composables/useTheme'
import { api } from '@/services/api'

type TemplateMode = 'detalhada' | 'resumida' | 'resumida_2' | 'pix'
type AudienceMode = 'all_due' | 'overdue_only' | 'due_today_only'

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
  telefone_1_ddi?: string | null
  telefone_1?: string | null
  telefone_2_ddi?: string | null
  telefone_2?: string | null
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

interface DispatchLogItem {
  id: number | string
  parcela_id?: number
  emprestimo_parcela_id?: number
  cliente?: string
  phone?: string | null
  category?: string | null
  status?: string
  error?: string | null
  sent_at?: string | null
  created_at?: string | null
}

interface AutomationConfigPayload {
  template_key?: TemplateMode
  phone_slot?: number
  audience?: AudienceMode
  delay_min_sec?: number
  delay_max_sec?: number
  run_24h?: boolean
  start_time?: string
  scheduled_start_at?: string | null
  active?: boolean
}

const INPUT_CLASS =
  'h-10 w-full min-w-0 rounded-lg border border-gray-200 bg-transparent px-3.5 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white'

const route = useRoute()
const router = useRouter()
const { isDarkMode } = useTheme()

const selectedInstancia = ref<string>('')
const templateMode = ref<TemplateMode>('detalhada')

const instancias = ref<InstanciaItem[]>([])
const parcelas = ref<ParcelaItem[]>([])
const dispatchLogs = ref<DispatchLogItem[]>([])

const loadingInstancias = ref(false)
const loadingParcelas = ref(false)
const loadingLogs = ref(false)
const savingConfig = ref(false)
const dispatching = ref(false)

const feedbackMessage = ref('')
const errorMessage = ref('')
const configError = ref('')

const logsModalOpen = ref(false)
const configModalOpen = ref(false)

const configForm = ref({
  template_key: 'detalhada' as TemplateMode,
  phone_slot: 1,
  audience: 'all_due' as AudienceMode,
  delay_min_sec: 15,
  delay_max_sec: 50,
  run_24h: true,
  start_time: '09:00',
  scheduled_start_at: '',
  active: true,
})

let logsPollTimer: ReturnType<typeof setTimeout> | null = null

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

const isPaid = (p: ParcelaItem) =>
  ['pago', 'cancelado', 'baixado'].includes(String(p.status ?? '').toLowerCase())

const getVencimentoIso = (p: ParcelaItem) => String(p.vencimento ?? '').slice(0, 10)

const isOverdue = (p: ParcelaItem) => {
  const venc = getVencimentoIso(p)
  return !isPaid(p) && venc !== '' && venc < todayIso
}

const isDueToday = (p: ParcelaItem) => {
  const venc = getVencimentoIso(p)
  return !isPaid(p) && venc !== '' && venc === todayIso
}

const isDueTodayOrOverdue = (p: ParcelaItem) => {
  const venc = getVencimentoIso(p)
  return !isPaid(p) && getSaldo(p) > 0 && venc !== '' && venc <= todayIso
}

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
  let list = parcelas.value.filter(isDueTodayOrOverdue)

  if (convenios.length > 0) {
    const allowed = new Set(convenios.map((c) => c.toLowerCase()))
    list = list.filter((p) =>
      allowed.has(String(p.emprestimo?.cliente?.convenio ?? '').toLowerCase()),
    )
  }

  if (configForm.value.audience === 'overdue_only') {
    list = list.filter(isOverdue)
  } else if (configForm.value.audience === 'due_today_only') {
    list = list.filter(isDueToday)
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

const configPreview = computed(() => {
  const contratos = new Set(filteredParcelas.value.map((p) => p.emprestimo_id))
  const clientes = new Set(
    filteredParcelas.value.map(
      (p) => p.emprestimo?.cliente_id ?? p.emprestimo?.cliente?.id ?? `p-${p.id}`,
    ),
  )
  return {
    contratos: contratos.size,
    clientes: clientes.size,
  }
})

const resumo = computed(() => ({
  totalParcelas: filteredParcelas.value.length,
  valorTotal: filteredParcelas.value.reduce((acc, p) => acc + getSaldo(p), 0),
  vencidos: filteredParcelas.value.filter(isOverdue).length,
  vencemHoje: filteredParcelas.value.filter(isDueToday).length,
}))

const resolvePhoneFromCliente = (
  cliente?: ClienteInfo | null,
  slot = configForm.value.phone_slot,
): string | null => {
  if (!cliente) return null

  const orderedSlots = [slot, 1, 2].filter((v, i, arr) => arr.indexOf(v) === i)
  const candidatos: Array<{ ddi?: string | null; tel?: string | null }> = []

  for (const s of orderedSlots) {
    if (s === 1) candidatos.push({ ddi: cliente.telefone_1_ddi, tel: cliente.telefone_1 })
    if (s === 2) candidatos.push({ ddi: cliente.telefone_2_ddi, tel: cliente.telefone_2 })
  }
  candidatos.push({ ddi: '55', tel: cliente.celular }, { ddi: '55', tel: cliente.telefone })

  for (const c of candidatos) {
    const digits = String(c.tel ?? '').replace(/\D/g, '')
    if (!digits) continue
    const ddi = String(c.ddi ?? '55').replace(/\D/g, '') || '55'
    if (digits.startsWith(ddi) && digits.length > 11) return digits
    return `${ddi}${digits}`
  }

  return null
}

const logStatusClass = (status?: string | null) => {
  const s = String(status ?? 'PENDING').toUpperCase()
  if (s === 'SENT') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (s === 'FAILED') return 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
  if (s === 'WAITING_SESSION') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
  return 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
}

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
  errorMessage.value = ''
  try {
    const res = await api.get<any>('/parcelas', {
      params: { page: 1, per_page: 100 },
    })
    const raw = Array.isArray(res.data)
      ? res.data
      : (res.data?.data ?? res.data?.parcelas ?? [])

    if (Array.isArray(raw) && raw.length > 0) {
      parcelas.value = raw
      return
    }

    const empRes = await api.get<any>('/emprestimos', {
      params: { page: 1, per_page: 100 },
    })
    const emprestimos = Array.isArray(empRes.data)
      ? empRes.data
      : (empRes.data?.data ?? [])

    parcelas.value = emprestimos.flatMap((emp: any) =>
      (emp.parcelas ?? []).map((p: any) => ({
        ...p,
        emprestimo_id: p.emprestimo_id ?? emp.id,
        emprestimo: p.emprestimo ?? {
          id: emp.id,
          cliente_id: emp.cliente_id,
          cliente: emp.cliente ?? null,
        },
      })),
    )
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message ||
      'Não foi possível carregar as cobranças.'
  } finally {
    loadingParcelas.value = false
  }
}

const fetchLogs = async () => {
  loadingLogs.value = true
  try {
    const inst = currentInstancia.value
    const res = await api.get<
      DispatchLogItem[] | { data?: DispatchLogItem[]; logs?: DispatchLogItem[] }
    >('/whatsapp/automacao/logs', {
      params: {
        session_key: inst?.session_key ?? undefined,
        instancia_id: inst?.id ?? undefined,
        limit: 100,
      },
    })
    const list = Array.isArray(res.data)
      ? res.data
      : (res.data.logs ?? res.data.data ?? [])
    if (list.length > 0 || inst?.session_key) {
      dispatchLogs.value = list
    }
  } catch {
    // Mantém logs recebidos no disparo caso o GET ainda não exista
  } finally {
    loadingLogs.value = false
  }
}

const stopLogsPolling = () => {
  if (logsPollTimer !== null) {
    clearTimeout(logsPollTimer)
    logsPollTimer = null
  }
}

const scheduleLogsPoll = () => {
  stopLogsPolling()
  if (!logsModalOpen.value) return

  const hasActive = dispatchLogs.value.some((l) =>
    ['PENDING', 'QUEUED', 'WAITING_SESSION'].includes(String(l.status ?? '').toUpperCase()),
  )
  if (!hasActive) return

  logsPollTimer = setTimeout(async () => {
    await fetchLogs()
    scheduleLogsPoll()
  }, 4000)
}

const openLogsModal = async () => {
  logsModalOpen.value = true
  await fetchLogs()
  scheduleLogsPoll()
}

const closeLogsModal = () => {
  stopLogsPolling()
  logsModalOpen.value = false
}

const openConfigModal = async () => {
  configError.value = ''
  configModalOpen.value = true
  configForm.value.template_key = templateMode.value

  const inst = currentInstancia.value
  if (!inst) return

  try {
    const res = await api.get<{ automation?: AutomationConfigPayload } & AutomationConfigPayload>(
      '/whatsapp/automacao/config',
      {
        params: {
          whatsapp_line_id: inst.id,
          session_key: inst.session_key ?? undefined,
        },
      },
    )
    const cfg = res.data?.automation ?? res.data
    if (cfg) {
      configForm.value = {
        template_key: cfg.template_key ?? templateMode.value,
        phone_slot: cfg.phone_slot ?? 1,
        audience: cfg.audience ?? 'all_due',
        delay_min_sec: cfg.delay_min_sec ?? 15,
        delay_max_sec: cfg.delay_max_sec ?? 50,
        run_24h: cfg.run_24h ?? true,
        start_time: (cfg.start_time || '09:00').slice(0, 5),
        scheduled_start_at: cfg.scheduled_start_at ?? '',
        active: cfg.active ?? true,
      }
      templateMode.value = configForm.value.template_key
    }
  } catch {
    // Mantém valores locais se o endpoint ainda não existir
  }
}

const closeConfigModal = () => {
  configError.value = ''
  configModalOpen.value = false
}

const saveConfigModal = async () => {
  configError.value = ''
  if (configForm.value.delay_max_sec < configForm.value.delay_min_sec) {
    configError.value = 'O intervalo máximo deve ser maior ou igual ao mínimo.'
    return
  }

  savingConfig.value = true
  const inst = currentInstancia.value
  templateMode.value = configForm.value.template_key

  try {
    await api.put('/whatsapp/automacao/config', {
      whatsapp_line_id: inst?.id ?? null,
      session_key: inst?.session_key ?? null,
      ...configForm.value,
      scheduled_start_at: configForm.value.scheduled_start_at || null,
    })
    feedbackMessage.value = 'Configuração da automação salva.'
    closeConfigModal()
  } catch (err: any) {
    configError.value =
      err?.response?.data?.message || 'Não foi possível salvar a configuração.'
  } finally {
    savingConfig.value = false
  }
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (configModalOpen.value) closeConfigModal()
  else if (logsModalOpen.value) closeLogsModal()
}

watch(selectedInstancia, () => {
  feedbackMessage.value = ''
})

const handleDispatch = async () => {
  if (!selectedInstancia.value || filteredParcelas.value.length === 0) return

  dispatching.value = true
  feedbackMessage.value = ''
  errorMessage.value = ''

  const inst = currentInstancia.value
  const itens = filteredParcelas.value.map((p) => ({
    parcela_id: p.id,
    emprestimo_id: p.emprestimo_id,
    numero_parcela: p.numero ?? p.id,
    cliente_nome:
      p.emprestimo?.cliente?.nome ??
      p.emprestimo?.cliente?.nome_completo ??
      'Cliente',
    phone: resolvePhoneFromCliente(p.emprestimo?.cliente),
    saldo_restante: getSaldo(p),
    vencimento: getVencimentoIso(p),
  }))

  try {
    const res = await api.post<{
      message?: string
      queued_count?: number
      logs?: DispatchLogItem[]
      queued?: DispatchLogItem[]
    }>('/whatsapp/automacao/disparar', {
      instancia_id: inst?.id ?? selectedInstancia.value,
      session_key: inst?.session_key ?? null,
      modelo: templateMode.value,
      parcela_ids: filteredParcelas.value.map((p) => p.id),
      itens,
    })

    const novosLogs = res.data?.logs ?? res.data?.queued ?? []
    if (novosLogs.length > 0) {
      dispatchLogs.value = [...novosLogs, ...dispatchLogs.value]
    } else {
      const fallbackLogs: DispatchLogItem[] = itens.map((it, idx) => ({
        id: `${Date.now()}-${it.parcela_id}-${idx}`,
        parcela_id: it.parcela_id,
        cliente: it.cliente_nome,
        phone: it.phone,
        status: it.phone ? 'PENDING' : 'FAILED',
        error: it.phone ? null : 'Telefone ausente',
      }))
      dispatchLogs.value = [...fallbackLogs, ...dispatchLogs.value]
    }

    const qtd = res.data?.queued_count ?? itens.filter((i) => i.phone).length
    feedbackMessage.value =
      res.data?.message || `Disparo iniciado para ${qtd} cobrança(s).`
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
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  stopLogsPolling()
  window.removeEventListener('keydown', handleKeydown)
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
            class="cursor-pointer rounded-xl bg-gray-100 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15"
            @click="openLogsModal"
          >
            Logs
          </button>
          <button
            type="button"
            class="cursor-pointer rounded-xl bg-gray-100 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15"
            @click="openConfigModal"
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

      <!-- Configuração -->
      <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
        <CardContent class="space-y-3 p-5">
          <h2 class="text-sm font-bold text-gray-900 dark:text-white">Configuração</h2>

          <div class="grid gap-4">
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
          </div>

          <p class="text-xs text-gray-500 dark:text-gray-400">
            Selecione a instância para carregar somente as cobranças vencidas ou do dia dos convênios vinculados a ela.
          </p>
        </CardContent>
      </Card>

      <!-- Resumo -->
      <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
        <CardContent class="space-y-3 p-5">
          <h2 class="text-sm font-bold text-gray-900 dark:text-white">Resumo</h2>

          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
              <div class="text-xl font-bold text-gray-900 dark:text-white">{{ resumo.totalParcelas }}</div>
              <div class="text-xs text-gray-500 dark:text-gray-400">Total parcelas</div>
            </div>

            <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
              <div class="text-xl font-bold text-gray-900 dark:text-white">{{ formatCurrency(resumo.valorTotal) }}</div>
              <div class="text-xs text-gray-500 dark:text-gray-400">Valor total</div>
            </div>

            <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
              <div class="text-xl font-bold text-red-600 dark:text-red-400">{{ resumo.vencidos }}</div>
              <div class="text-xs text-gray-500 dark:text-gray-400">Vencidos</div>
            </div>

            <div class="rounded-xl border border-gray-200/80 p-4 dark:border-gray-800 dark:bg-gray-950/50">
              <div class="text-xl font-bold text-amber-500 dark:text-amber-400">{{ resumo.vencemHoje }}</div>
              <div class="text-xs text-gray-500 dark:text-gray-400">Vence hoje</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Cobranças filtradas -->
      <Card class="rounded-2xl border-gray-200/80 shadow-xs dark:border-gray-800 dark:bg-gray-900/70">
        <CardContent class="space-y-4 p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-sm font-bold text-gray-900 dark:text-white">
              Cobranças (vencem hoje e atrasadas)
            </h2>

            <Button
              type="button"
              class="cursor-pointer"
              :disabled="!selectedInstancia || filteredParcelas.length === 0 || dispatching"
              @click="handleDispatch"
            >
              {{ dispatching ? 'Disparando...' : 'Disparar cobranças' }}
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
            Carregando cobranças...
          </p>
          <p v-else-if="filteredParcelas.length === 0" class="text-sm text-gray-500 dark:text-gray-400">
            Nenhuma cobrança vencida ou do dia encontrada para os convênios desta instância.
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
                  Contrato #{{ item.emprestimo_id }} • Parcela #{{ item.numero ?? item.id }} • Venc. {{ getVencimentoIso(item) }}
                  <span v-if="resolvePhoneFromCliente(item.emprestimo?.cliente)">
                    • {{ resolvePhoneFromCliente(item.emprestimo?.cliente) }}
                  </span>
                </div>
              </div>
              <div class="font-bold text-gray-900 dark:text-white">
                {{ formatCurrency(getSaldo(item)) }}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Modal de Logs -->
      <Teleport to="body">
        <div
          v-if="logsModalOpen"
          class="no-scrollbar fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
          :class="{ dark: isDarkMode }"
          role="dialog"
          aria-modal="true"
          @click.self="closeLogsModal"
        >
          <div class="no-scrollbar max-h-[90dvh] w-full overflow-y-auto bg-white text-gray-900 sm:max-w-3xl sm:rounded-2xl sm:border sm:border-gray-200 dark:bg-slate-950 dark:text-slate-100 dark:sm:border-slate-800">
            <div class="flex items-center justify-between gap-3 px-5 py-4">
              <div>
                <h2 class="text-base font-semibold">Logs de disparo</h2>
                <p class="text-xs text-gray-500 dark:text-slate-400">
                  {{ currentInstancia?.session_key || 'Todas as sessões' }}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="loadingLogs"
                  @click="fetchLogs"
                >
                  <Icon icon="lucide:refresh-cw" class="h-4 w-4" :class="{ 'animate-spin': loadingLogs }" />
                  Atualizar
                </Button>
                <button
                  type="button"
                  class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                  aria-label="Fechar modal de logs"
                  title="Fechar"
                  @click="closeLogsModal"
                >
                  <Icon icon="lucide:x" class="h-4 w-4" />
                </button>
              </div>
            </div>

            <div class="p-5">
              <p v-if="dispatchLogs.length === 0" class="text-sm text-gray-500 dark:text-slate-400">
                Nenhum log de disparo registrado para esta sessão.
              </p>
              <div
                v-else
                class="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-slate-800 dark:border-slate-800"
              >
                <div
                  v-for="log in dispatchLogs"
                  :key="log.id"
                  class="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div class="min-w-0 flex-1">
                    <div class="font-semibold text-gray-900 dark:text-white">
                      {{ log.cliente || `Parcela #${log.parcela_id ?? log.emprestimo_parcela_id ?? log.id}` }}
                    </div>
                    <div class="text-xs text-gray-500 dark:text-slate-400">
                      {{ log.phone || 'Sem telefone' }}
                      <span v-if="log.category"> • {{ log.category }}</span>
                    </div>
                    <div v-if="log.error" class="mt-1 break-words text-xs text-rose-600 dark:text-rose-400">
                      {{ log.error }}
                    </div>
                  </div>
                  <span
                    class="inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    :class="logStatusClass(log.status)"
                  >
                    {{ log.status || 'PENDING' }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- Modal de Configurar automação -->
      <Teleport to="body">
        <div
          v-if="configModalOpen"
          class="no-scrollbar fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
          :class="{ dark: isDarkMode }"
          role="dialog"
          aria-modal="true"
          @click.self="closeConfigModal"
        >
          <div class="no-scrollbar max-h-[90dvh] w-full overflow-y-auto bg-white text-gray-900 sm:max-w-2xl sm:rounded-2xl sm:border sm:border-gray-200 dark:bg-slate-950 dark:text-slate-100 dark:sm:border-slate-800">
            <div class="flex items-center justify-between gap-3 px-5 py-4">
              <h2 class="text-base font-semibold">Configurar automação</h2>
              <button
                type="button"
                class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label="Fechar modal"
                title="Fechar"
                @click="closeConfigModal"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
              </button>
            </div>

            <div class="space-y-4 p-5">
              <div class="grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-2 dark:border-slate-800">
                <div class="space-y-1.5">
                  <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Modelo padrão</label>
                  <select v-model="configForm.template_key" :class="INPUT_CLASS">
                    <option value="detalhada">Detalhada</option>
                    <option value="resumida">Resumida</option>
                    <option value="resumida_2">Resumida 2</option>
                    <option value="pix">Chave PIX</option>
                  </select>
                </div>

                <div class="space-y-1.5">
                  <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Telefone padrão</label>
                  <select v-model.number="configForm.phone_slot" :class="INPUT_CLASS">
                    <option :value="1">Telefone 1</option>
                    <option :value="2">Telefone 2</option>
                  </select>
                </div>

                <div class="space-y-1.5 sm:col-span-2">
                  <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Público do disparo</label>
                  <select
                    v-model="configForm.audience"
                    :class="INPUT_CLASS"
                    class="truncate"
                    title="Vencidos ou vence hoje"
                  >
                    <option value="all_due">Vencidos ou vence hoje (qualquer saldo)</option>
                    <option value="overdue_only">Somente vencidos</option>
                    <option value="due_today_only">Somente vence hoje</option>
                  </select>
                  <p class="text-xs text-gray-500 dark:text-slate-400">
                    Essa configuração vale somente para a instância selecionada.
                  </p>
                </div>
              </div>

              <div class="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-slate-800">
                <div class="grid gap-4 sm:grid-cols-2">
                  <div class="space-y-1.5">
                    <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Intervalo mínimo (seg)</label>
                    <input v-model.number="configForm.delay_min_sec" type="number" min="1" :class="INPUT_CLASS" />
                  </div>
                  <div class="space-y-1.5">
                    <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Intervalo máximo (seg)</label>
                    <input v-model.number="configForm.delay_max_sec" type="number" min="1" :class="INPUT_CLASS" />
                  </div>
                </div>

                <label class="flex items-start gap-2.5 text-sm">
                  <input v-model="configForm.run_24h" type="checkbox" class="mt-0.5 h-4 w-4 rounded" />
                  <span>
                    <strong class="block font-medium">Rodar 24 horas (sem restrição de horário)</strong>
                    <span class="text-xs text-gray-500 dark:text-slate-400">O dia finaliza às 01:00 da manhã.</span>
                  </span>
                </label>

                <div v-if="!configForm.run_24h" class="space-y-1.5">
                  <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Horário inicial</label>
                  <input v-model="configForm.start_time" type="time" :class="INPUT_CLASS" />
                </div>

                <div class="space-y-1.5">
                  <label class="block text-xs font-medium text-gray-600 dark:text-slate-300">Programar início único</label>
                  <input v-model="configForm.scheduled_start_at" type="datetime-local" :class="INPUT_CLASS" />
                </div>
              </div>

              <div class="rounded-xl border border-gray-200 p-4 dark:border-slate-800">
                <div class="text-xs font-medium text-gray-500 dark:text-slate-400">Prévia dos clientes do filtro</div>
                <div class="mt-1 text-sm font-semibold">{{ configPreview.contratos }} contrato(s) no filtro</div>
                <div class="text-xs text-gray-500 dark:text-slate-400">{{ configPreview.clientes }} cliente(s) únicos para disparo</div>
              </div>

              <p v-if="configError" class="text-xs font-medium text-rose-600 dark:text-rose-400">
                {{ configError }}
              </p>
            </div>

            <div class="flex justify-end gap-2 px-5 py-4">
              <Button type="button" variant="outline" @click="closeConfigModal">Cancelar</Button>
              <Button type="button" :disabled="savingConfig" @click="saveConfigModal">
                {{ savingConfig ? 'Salvando...' : 'Salvar' }}
              </Button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </AdminLayout>
</template>

<style scoped>
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.no-scrollbar::-webkit-scrollbar {
  display: none;
}
</style>