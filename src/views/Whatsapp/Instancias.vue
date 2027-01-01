<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api } from '@/services/api'
import { useTheme, type ThemeContext } from '@/composables/useTheme'

type SessionStatus = 'disconnected' | 'starting' | 'qr' | 'connected'

interface UserContactItem {
  id: number
  user_id: number
  whatsapp: string | null
  whatsapp_instance?: string | null
  line_id?: number | null
  status?: SessionStatus | string | null
}

interface LineSessionItem {
  id: number
  label?: string
  phone_e164?: string | null
  session_key?: string | null
  status?: SessionStatus | string | null
  qr_data_url?: string | null
}

interface LineActionResponse {
  status?: SessionStatus
  qr_data_url?: string | null
  qr?: string | null
  error?: string | null
  whatsapp_instance?: string
  line?: LineSessionItem
  data?: {
    status?: SessionStatus
    qr_data_url?: string | null
    qr?: string | null
    error?: string | null
    whatsapp_instance?: string
    line?: LineSessionItem
  }
}

let themeContext: ThemeContext | null = null
try {
  themeContext = useTheme()
} catch {
  themeContext = null
}

const isDark = computed(() => {
  if (themeContext) return themeContext.isDarkMode.value
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark')
  }
  return false
})

const contacts = ref<UserContactItem[]>([])
const linesMap = ref<Record<string, number>>({})
const lineStatusMap = ref<Record<number, SessionStatus>>({})
const loading = ref(false)
const connectingId = ref<number | null>(null)
const disconnectingId = ref<number | null>(null)
const refreshingQr = ref(false)
const search = ref('')
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

const qrModalOpen = ref(false)
const activeContact = ref<UserContactItem | null>(null)
const activeLineId = ref<number | null>(null)
const qrDataUrl = ref<string | null>(null)
const qrStatus = ref<SessionStatus>('starting')
const qrError = ref<string | null>(null)

let pollTimer: ReturnType<typeof setTimeout> | null = null
let pollAttempts = 0
let isPollingRequest = false
const MAX_POLL_ATTEMPTS = 30
const POLL_INTERVAL_MS = 3500

function normalizeStatus(status: unknown): SessionStatus {
  const value = String(status || '').toLowerCase()
  if (value === 'connected' || value === 'ready' || value === 'online') {
    return 'connected'
  }
  if (value === 'qr' || value === 'qrcode') return 'qr'
  if (value === 'starting' || value === 'loading' || value === 'authenticated') {
    return 'starting'
  }
  return 'disconnected'
}

function getContactStatus(contact: UserContactItem): SessionStatus {
  const lineId = getKnownLineId(contact)
  if (lineId && lineStatusMap.value[lineId]) {
    return lineStatusMap.value[lineId]
  }
  if (contact.status) {
    return normalizeStatus(contact.status)
  }
  return 'disconnected'
}

function statusLabel(status: SessionStatus): string {
  switch (status) {
    case 'connected':
      return 'Conectado'
    case 'qr':
      return 'Aguardando QR'
    case 'starting':
      return 'Iniciando'
    default:
      return 'Desconectado'
  }
}

function statusBadgeClass(status: SessionStatus): string {
  switch (status) {
    case 'connected':
      return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
    case 'qr':
      return 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300'
    case 'starting':
      return 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300'
    default:
      return 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300'
  }
}

function maskPhone(value: string | null | undefined): string {
  if (!value) return ''
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

function formatPhone(phone: string | null | undefined): string {
  return maskPhone(phone) || '—'
}

function normalizePhoneDigits(phone: string | null | undefined): string[] {
  const digits = (phone || '').replace(/\D/g, '')
  if (!digits) return []
  const variants = new Set<string>([digits])
  if (digits.startsWith('55') && digits.length > 11) {
    variants.add(digits.slice(2))
  } else if (digits.length <= 11) {
    variants.add(`55${digits}`)
  }
  return Array.from(variants)
}

function extractItems<T>(payload: any): T[] {
  if (!payload) return []
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.lines)) return payload.lines
  if (Array.isArray(payload.data?.lines)) return payload.data.lines
  if (Array.isArray(payload.data?.data)) return payload.data.data
  if (Array.isArray(payload.data)) return payload.data
  if (payload.line && typeof payload.line === 'object' && 'id' in payload.line) {
    return [payload.line as T]
  }
  if (typeof payload === 'object' && 'id' in payload) return [payload as T]
  return []
}

function normalizeQrImage(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (raw.startsWith('data:image')) return raw
  return `data:image/png;base64,${raw}`
}

function stopPolling() {
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
  pollAttempts = 0
  isPollingRequest = false
}

function closeQrModal() {
  stopPolling()
  qrModalOpen.value = false
  qrError.value = null
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && qrModalOpen.value) {
    closeQrModal()
  }
}

const filteredContacts = computed(() => {
  const query = search.value.trim().toLowerCase()
  const digitsQuery = query.replace(/\D/g, '')
  if (!query) return contacts.value

  return contacts.value.filter((item) => {
    const phoneDigits = (item.whatsapp || '').replace(/\D/g, '')
    const instance = (item.whatsapp_instance || '').toLowerCase()
    const idMatch = String(item.id).includes(query)
    const phoneMatch = digitsQuery ? phoneDigits.includes(digitsQuery) : false
    return idMatch || phoneMatch || instance.includes(query)
  })
})

function indexLines(lines: LineSessionItem[]) {
  const map: Record<string, number> = {}
  const statusMap: Record<number, SessionStatus> = {}
  for (const line of lines) {
    if (line.session_key) map[`key:${line.session_key}`] = line.id
    for (const digits of normalizePhoneDigits(line.phone_e164)) {
      map[`phone:${digits}`] = line.id
    }
    if (line.id) {
      statusMap[line.id] = normalizeStatus(line.status)
    }
  }
  linesMap.value = map
  lineStatusMap.value = statusMap
}

async function fetchContacts() {
  loading.value = true
  errorMessage.value = null

  try {
    const [contactsRes, linesRes] = await Promise.allSettled([
      api.get('/user-contacts'),
      api.get('/lines'),
    ])

    if (contactsRes.status === 'fulfilled') {
      contacts.value = extractItems<UserContactItem>(contactsRes.value.data)
    } else {
      throw contactsRes.reason
    }

    if (linesRes.status === 'fulfilled') {
      indexLines(extractItems<LineSessionItem>(linesRes.value.data))
    }
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Não foi possível carregar os contatos.'
  } finally {
    loading.value = false
  }
}

function getKnownLineId(contact: UserContactItem): number | null {
  if (contact.line_id) return contact.line_id
  const keys = [contact.whatsapp_instance, `contact-${contact.id}`].filter(Boolean)
  for (const key of keys) {
    if (linesMap.value[`key:${key}`]) return linesMap.value[`key:${key}`]
  }
  for (const digits of normalizePhoneDigits(contact.whatsapp)) {
    if (linesMap.value[`phone:${digits}`]) return linesMap.value[`phone:${digits}`]
  }
  return null
}

function applyLinePayload(contact: UserContactItem, rawData: LineActionResponse) {
  const lineObj = (rawData?.line ?? rawData?.data?.line ?? rawData?.data ?? rawData) as LineSessionItem
  const instanceKey = lineObj?.session_key ?? rawData?.whatsapp_instance ?? rawData?.data?.whatsapp_instance

  if (lineObj?.id) {
    contact.line_id = lineObj.id
    activeLineId.value = lineObj.id
  }
  if (instanceKey) {
    contact.whatsapp_instance = instanceKey
    if (lineObj?.id) linesMap.value[`key:${instanceKey}`] = lineObj.id
  }

  const nextStatus = normalizeStatus(
    lineObj?.status ?? rawData?.status ?? rawData?.data?.status ?? 'starting',
  )
  qrStatus.value = nextStatus
  contact.status = nextStatus
  if (contact.line_id) {
    lineStatusMap.value = {
      ...lineStatusMap.value,
      [contact.line_id]: nextStatus,
    }
  }

  const qrRaw = rawData?.qr_data_url ?? rawData?.data?.qr_data_url ?? rawData?.qr ?? rawData?.data?.qr ?? lineObj?.qr_data_url ?? null
  const normalizedQr = normalizeQrImage(qrRaw)
  if (normalizedQr && nextStatus !== 'connected') {
    qrDataUrl.value = normalizedQr
    qrError.value = null
  } else if (nextStatus === 'disconnected' || nextStatus === 'connected') {
    qrDataUrl.value = null
  }

  const payloadError = rawData?.error ?? rawData?.data?.error
  if (payloadError && nextStatus !== 'connected' && !normalizedQr) {
    qrError.value = payloadError
  }
}

async function resolveOrCreateLineId(contact: UserContactItem): Promise<number> {
  const existing = getKnownLineId(contact)
  if (existing) return existing

  const { data } = await api.post<LineActionResponse>('/lines', {
    contact_id: contact.id,
    session_key: contact.whatsapp_instance || `contact-${contact.id}`,
    phone_e164: (contact.whatsapp || '').replace(/\D/g, '') || null,
  })

  applyLinePayload(contact, data)
  const createdId = data?.line?.id ?? data?.data?.line?.id ?? contact.line_id ?? getKnownLineId(contact)
  if (!createdId) {
    throw new Error('Linha não encontrada para este contato.')
  }
  return createdId
}

function scheduleNextPoll(contact: UserContactItem, lineId: number) {
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
  if (!qrModalOpen.value || (qrStatus.value as SessionStatus) === 'connected') return
  if (pollAttempts >= MAX_POLL_ATTEMPTS) {
    qrError.value = 'Tempo esgotado aguardando o QR Code. Clique em "Atualizar QR".'
    return
  }

  pollTimer = setTimeout(async () => {
    pollTimer = null
    if (!qrModalOpen.value || isPollingRequest) return
    pollAttempts += 1
    await checkQrStatusOnce(contact, lineId, true)
    scheduleNextPoll(contact, lineId)
  }, POLL_INTERVAL_MS)
}

async function checkQrStatusOnce(contact: UserContactItem, lineId: number, silent = false) {
  if (isPollingRequest) return
  isPollingRequest = true
  if (!silent) {
    refreshingQr.value = true
    qrError.value = null
  }

  try {
    const { data } = await api.get<LineActionResponse>(`/lines/${lineId}/status`)
    applyLinePayload(contact, data)

    if ((qrStatus.value as SessionStatus) === 'connected') {
      qrDataUrl.value = null
      qrError.value = null
      stopPolling()
      feedbackMessage.value = `WhatsApp conectado para ${formatPhone(contact.whatsapp)}.`
      await fetchContacts()
    }
  } catch (err: any) {
    if (!silent) {
      qrError.value = err?.response?.data?.message || err?.response?.data?.error || 'Não foi possível atualizar o status do QR Code.'
    }
  } finally {
    isPollingRequest = false
    if (!silent) refreshingQr.value = false
  }
}

async function connectContact(contact: UserContactItem) {
  if (connectingId.value !== null || disconnectingId.value !== null) return

  stopPolling()
  connectingId.value = contact.id
  activeContact.value = contact
  qrDataUrl.value = null
  qrStatus.value = 'starting'
  qrError.value = null
  qrModalOpen.value = true
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    const lineId = await resolveOrCreateLineId(contact)
    activeLineId.value = lineId

    const { data } = await api.post<LineActionResponse>(`/lines/${lineId}/connect`)
    applyLinePayload(contact, data)

    if ((qrStatus.value as SessionStatus) === 'connected') {
      qrDataUrl.value = null
      feedbackMessage.value = `WhatsApp conectado para ${formatPhone(contact.whatsapp)}.`
      await fetchContacts()
    } else {
      scheduleNextPoll(contact, lineId)
    }
  } catch (err: any) {
    const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Erro ao gerar QR Code de conexão.'
    qrStatus.value = 'disconnected'
    qrError.value = msg
    errorMessage.value = msg
  } finally {
    connectingId.value = null
  }
}

async function disconnectContact(contact: UserContactItem) {
  if (disconnectingId.value !== null || connectingId.value !== null) return

  disconnectingId.value = contact.id
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    const lineId = await resolveOrCreateLineId(contact)
    const { data } = await api.post<LineActionResponse>(`/lines/${lineId}/logout`)

    applyLinePayload(contact, {
      ...data,
      status: 'disconnected',
      qr_data_url: null,
      qr: null,
    })
    contact.status = 'disconnected'

    if (activeContact.value?.id === contact.id) {
      qrDataUrl.value = null
      qrStatus.value = 'disconnected'
      qrError.value = null
      closeQrModal()
    }

    feedbackMessage.value = `Sessão desconectada para ${formatPhone(contact.whatsapp)}.`
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.error ||
      err?.response?.data?.message ||
      'Erro ao desconectar a sessão do WhatsApp.'
  } finally {
    disconnectingId.value = null
  }
}

onMounted(() => {
  fetchContacts()
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  stopPolling()
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <AdminLayout>
    <div class="space-y-6 p-4 sm:p-6">
      <div class="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800 dark:bg-white/3">
        <div>
          <h1 class="text-lg font-semibold text-gray-800 sm:text-2xl dark:text-white/90">Contatos</h1>
          <p class="text-xs text-gray-500 sm:text-sm dark:text-gray-400">Lista de números de WhatsApp cadastrados em user_contacts.</p>
        </div>
        <Button type="button" variant="outline" size="sm" :disabled="loading" @click="fetchContacts">
          <Icon icon="lucide:refresh-cw" class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          Atualizar
        </Button>
      </div>

      <div v-if="errorMessage" class="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        <span>{{ errorMessage }}</span>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Fechar" @click="errorMessage = null">
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <div v-if="feedbackMessage" class="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        <span>{{ feedbackMessage }}</span>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Fechar" @click="feedbackMessage = null">
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <Card class="overflow-hidden rounded-2xl border-gray-200 dark:border-gray-800 dark:bg-white/3">
        <CardContent class="p-0">
          <div class="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
            <div class="relative w-full sm:max-w-xs">
              <Icon icon="lucide:search" class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                v-model="search"
                type="text"
                placeholder="Buscar por ID, número ou instância..."
                class="h-9 w-full rounded-lg border border-gray-200 bg-white pr-3 pl-9 text-base text-gray-800 outline-none focus:border-slate-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              />
            </div>
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ filteredContacts.length }} contato(s)</span>
          </div>

          <div v-if="loading && !contacts.length" class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">Carregando contatos...</div>
          <div v-else-if="!filteredContacts.length" class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">Nenhum contato encontrado.</div>

          <div v-else class="overflow-x-auto">
            <Table class="text-left text-sm">
              <TableHeader class="border-b border-gray-100 bg-slate-50/70 text-xs uppercase text-gray-500 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400">
                <TableRow>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">ID</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">WhatsApp</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">Instância</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">Status</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">Usuário</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 text-right font-medium">Ações</TableCell>
                </TableRow>
              </TableHeader>

              <TableBody class="divide-y divide-gray-100 dark:divide-gray-800">
                <TableRow v-for="contact in filteredContacts" :key="contact.id" class="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5">
                  <TableCell class="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">#{{ contact.id }}</TableCell>
                  <TableCell class="px-4 py-3 font-medium text-gray-800 dark:text-white/90">{{ formatPhone(contact.whatsapp) }}</TableCell>
                  <TableCell class="px-4 py-3 text-gray-600 dark:text-gray-300">{{ contact.whatsapp_instance || '—' }}</TableCell>
                  <TableCell class="px-4 py-3">
                    <span
                      class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium"
                      :class="statusBadgeClass(getContactStatus(contact))"
                    >
                      {{ statusLabel(getContactStatus(contact)) }}
                    </span>
                  </TableCell>
                  <TableCell class="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">#{{ contact.user_id }}</TableCell>
                  <TableCell class="px-4 py-3 text-right">
                    <div class="inline-flex items-center justify-end gap-2">
                      <Button
                        v-if="getContactStatus(contact) !== 'connected'"
                        type="button"
                        variant="default"
                        size="sm"
                        :disabled="connectingId === contact.id || disconnectingId === contact.id"
                        @click="connectContact(contact)"
                      >
                        <Icon :icon="connectingId === contact.id ? 'lucide:loader-2' : 'lucide:qr-code'" class="h-4 w-4" :class="{ 'animate-spin': connectingId === contact.id }" />
                        {{ connectingId === contact.id ? 'Conectando...' : 'Conectar' }}
                      </Button>
                      <Button
                        v-if="getContactStatus(contact) === 'connected'"
                        type="button"
                        variant="destructive"
                        size="sm"
                        :disabled="disconnectingId === contact.id || connectingId === contact.id"
                        @click="disconnectContact(contact)"
                      >
                        <Icon :icon="disconnectingId === contact.id ? 'lucide:loader-2' : 'lucide:log-out'" class="h-4 w-4" :class="{ 'animate-spin': disconnectingId === contact.id }" />
                        {{ disconnectingId === contact.id ? 'Desconectando...' : 'Desconectar' }}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Teleport to="body">
        <div
          v-if="qrModalOpen"
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
          :class="{ dark: isDark }"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-qr-modal-title"
          @click.self="closeQrModal"
        >
          <div class="flex h-dvh w-full flex-col justify-between bg-white p-5 text-gray-900 sm:h-auto sm:max-w-md sm:rounded-2xl sm:border sm:border-gray-200 sm:p-6 dark:bg-slate-950 dark:text-slate-100 dark:sm:border-slate-800">
            <div class="flex items-start justify-between gap-3 border-b border-gray-200 pb-4 dark:border-slate-800">
              <div>
                <h2 id="wa-qr-modal-title" class="text-base font-semibold text-gray-900 dark:text-white">Conectar WhatsApp</h2>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                  {{ activeContact ? formatPhone(activeContact.whatsapp) : '' }}
                  <span v-if="activeContact?.whatsapp_instance">• {{ activeContact.whatsapp_instance }}</span>
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon-xs" aria-label="Fechar modal" @click="closeQrModal">
                <Icon icon="lucide:x" class="h-4 w-4" />
              </Button>
            </div>

            <div class="my-6 flex flex-col items-center justify-center text-center">
              <div v-if="qrError && !qrDataUrl" class="w-full rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200">
                {{ qrError }}
              </div>
              <div v-else-if="qrStatus === 'connected'" class="flex flex-col items-center gap-3 py-6 text-emerald-600 dark:text-emerald-300">
                <Icon icon="lucide:check-circle-2" class="h-14 w-14" />
                <p class="text-sm font-medium">WhatsApp conectado com sucesso!</p>
              </div>
              <template v-else-if="qrDataUrl">
                <div class="rounded-2xl border border-gray-200 bg-white p-3 shadow-md dark:border-slate-700">
                  <img :src="qrDataUrl" alt="QR Code para conectar o WhatsApp" class="h-60 w-60 object-contain" />
                </div>
                <p class="mt-4 text-xs text-gray-500 dark:text-slate-400">
                  Abra o WhatsApp no celular &gt; <strong>Aparelhos conectados</strong> &gt; <strong>Conectar aparelho</strong>.
                </p>
              </template>
              <div v-else class="flex flex-col items-center gap-3 py-10 text-gray-600 dark:text-slate-300">
                <Icon icon="lucide:loader-2" class="h-10 w-10 animate-spin text-cyan-500" />
                <p class="text-sm">Gerando QR Code...</p>
              </div>
            </div>

            <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                v-if="activeContact && activeLineId && qrStatus !== 'connected'"
                type="button"
                variant="outline"
                class="w-full sm:w-auto"
                :disabled="refreshingQr"
                @click="checkQrStatusOnce(activeContact, activeLineId, false)"
              >
                <Icon icon="lucide:refresh-cw" class="h-4 w-4" :class="{ 'animate-spin': refreshingQr }" />
                Atualizar QR
              </Button>
              <Button type="button" class="w-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white sm:w-auto" @click="closeQrModal">
                Fechar
              </Button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </AdminLayout>
</template>