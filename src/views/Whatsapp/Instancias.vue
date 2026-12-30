<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
  qr?: string | null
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
const loading = ref(false)
const connectingId = ref<number | null>(null)
const deletingId = ref<number | null>(null)
const refreshingQr = ref(false)
const search = ref('')
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

// Estado do modal de QR Code
const qrModalOpen = ref(false)
const activeContact = ref<UserContactItem | null>(null)
const activeLineId = ref<number | null>(null)
const qrDataUrl = ref<string | null>(null)
const qrStatus = ref<SessionStatus>('starting')
const qrError = ref<string | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null
let pollAttempts = 0
const MAX_POLL_ATTEMPTS = 24 // ~60s a cada 2500ms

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
  if (payload.data && typeof payload.data === 'object' && 'id' in payload.data) {
    return [payload.data as T]
  }
  if (typeof payload === 'object' && 'id' in payload) {
    return [payload as T]
  }
  return []
}

function normalizeQrImage(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (raw.startsWith('data:image')) return raw
  return `data:image/png;base64,${raw}`
}

function stopPolling() {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  pollAttempts = 0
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
  for (const line of lines) {
    if (line.session_key) map[`key:${line.session_key}`] = line.id
    const phoneDigits = (line.phone_e164 || '').replace(/\D/g, '')
    if (phoneDigits) map[`phone:${phoneDigits}`] = line.id
  }
  linesMap.value = map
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
  const key = contact.whatsapp_instance || `contact-${contact.id}`
  if (linesMap.value[`key:${key}`]) return linesMap.value[`key:${key}`]
  const digits = (contact.whatsapp || '').replace(/\D/g, '')
  if (digits && linesMap.value[`phone:${digits}`]) return linesMap.value[`phone:${digits}`]
  return null
}

function applyLinePayload(contact: UserContactItem, rawData: LineActionResponse) {
  const linePayload = rawData?.line ?? rawData?.data?.line ?? rawData?.data ?? rawData
  const lineObj = linePayload as LineSessionItem
  const instanceKey =
    lineObj?.session_key ??
    rawData?.whatsapp_instance ??
    rawData?.data?.whatsapp_instance

  if (lineObj?.id) {
    contact.line_id = lineObj.id
    activeLineId.value = lineObj.id
  }

  if (instanceKey) {
    contact.whatsapp_instance = instanceKey
    if (lineObj?.id) {
      linesMap.value[`key:${instanceKey}`] = lineObj.id
    }
  }

  const nextStatus = (
    lineObj?.status ??
    rawData?.status ??
    rawData?.data?.status ??
    'starting'
  ) as SessionStatus

  qrStatus.value = nextStatus

  const qrRaw =
    rawData?.qr_data_url ??
    rawData?.data?.qr_data_url ??
    rawData?.qr ??
    rawData?.data?.qr ??
    lineObj?.qr ??
    null

  const normalizedQr = normalizeQrImage(qrRaw)
  if (normalizedQr) {
    qrDataUrl.value = normalizedQr
  }

  const payloadError = rawData?.error ?? rawData?.data?.error
  if (payloadError && nextStatus !== 'connected') {
    qrError.value = payloadError
  }
}

async function checkQrStatusOnce(
  contact: UserContactItem,
  lineId: number,
  silent = false
) {
  if (!silent) {
    refreshingQr.value = true
    qrError.value = null
  }

  try {
    const { data } = await api.get<LineActionResponse>(`/lines/${lineId}/status`)
    applyLinePayload(contact, data)

    if (qrStatus.value === 'connected') {
      contact.status = 'connected'
      qrDataUrl.value = null
      qrError.value = null
      stopPolling()
      feedbackMessage.value = `WhatsApp conectado para ${formatPhone(contact.whatsapp)}.`
      await fetchContacts()
    }
  } catch (err: any) {
    if (!silent) {
      qrError.value =
        err?.response?.data?.message || 'Não foi possível atualizar o status do QR Code.'
    }
  } finally {
    if (!silent) {
      refreshingQr.value = false
    }
  }
}

function startQrPolling(contact: UserContactItem, lineId: number) {
  stopPolling()
  pollTimer = setInterval(() => {
    const currentStatus = qrStatus.value as SessionStatus
    if (!qrModalOpen.value || currentStatus === 'connected') {
      stopPolling()
      return
    }
    pollAttempts += 1
    if (pollAttempts > MAX_POLL_ATTEMPTS) {
      stopPolling()
      return
    }
    void checkQrStatusOnce(contact, lineId, true)
  }, 2500)
}

async function connectContact(contact: UserContactItem) {
  if (connectingId.value !== null || deletingId.value !== null) return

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
    const lineId = getKnownLineId(contact)
    if (!lineId) {
      throw new Error('Linha não encontrada para este contato.')
    }
    activeLineId.value = lineId

    // Uma única requisição principal de conexão
    const { data } = await api.post<LineActionResponse>(`/lines/${lineId}/connect`)
    applyLinePayload(contact, data)

    if (qrStatus.value === 'connected') {
      contact.status = 'connected'
      qrDataUrl.value = null
      feedbackMessage.value = `WhatsApp conectado para ${formatPhone(contact.whatsapp)}.`
      await fetchContacts()
    } else if (!qrDataUrl.value) {
      startQrPolling(contact, lineId)
    }
  } catch (err: any) {
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      'Erro ao gerar QR Code de conexão.'
    qrStatus.value = 'disconnected'
    qrError.value = msg
    errorMessage.value = msg
  } finally {
    connectingId.value = null
  }
}

async function deleteContact(id: number) {
  if (deletingId.value !== null || connectingId.value !== null) return

  deletingId.value = id
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    await api.delete(`/user-contacts/${id}`)
    contacts.value = contacts.value.filter((item) => item.id !== id)
    if (activeContact.value?.id === id) {
      closeQrModal()
      activeContact.value = null
      activeLineId.value = null
    }
    feedbackMessage.value = 'Contato excluído com sucesso.'
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao excluir contato.'
  } finally {
    deletingId.value = null
  }
}

watch(search, () => {
  // Ponto de extensão caso queira acionar busca paginada no backend
})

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
      <!-- Cabeçalho -->
      <div
        class="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800 dark:bg-white/3"
      >
        <div>
          <h1 class="text-lg font-semibold text-gray-800 sm:text-2xl dark:text-white/90">
            Contatos
          </h1>
          <p class="text-xs text-gray-500 sm:text-sm dark:text-gray-400">
            Lista de números de WhatsApp cadastrados em user_contacts.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="loading"
          @click="fetchContacts"
        >
          <Icon
            icon="lucide:refresh-cw"
            class="h-4 w-4"
            :class="{ 'animate-spin': loading }"
          />
          Atualizar
        </Button>
      </div>

      <!-- Feedback / Erro -->
      <div
        v-if="errorMessage"
        class="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
      >
        <span>{{ errorMessage }}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Fechar"
          @click="errorMessage = null"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <div
        v-if="feedbackMessage"
        class="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
      >
        <span>{{ feedbackMessage }}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Fechar"
          @click="feedbackMessage = null"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <!-- Tabela de contatos -->
      <Card class="overflow-hidden rounded-2xl border-gray-200 dark:border-gray-800 dark:bg-white/3">
        <CardContent class="p-0">
          <div class="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
            <div class="relative w-full sm:max-w-xs">
              <Icon
                icon="lucide:search"
                class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400"
              />
              <input
                v-model="search"
                type="text"
                placeholder="Buscar por ID, número ou instância..."
                class="h-9 w-full rounded-lg border border-gray-200 bg-white pr-3 pl-9 text-base text-gray-800 outline-none focus:border-slate-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              />
            </div>

            <span class="text-xs text-gray-500 dark:text-gray-400">
              {{ filteredContacts.length }} contato(s)
            </span>
          </div>

          <div v-if="loading && !contacts.length" class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            Carregando contatos...
          </div>

          <div v-else-if="!filteredContacts.length" class="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            Nenhum contato encontrado.
          </div>

          <div v-else class="overflow-x-auto">
            <Table class="text-left text-sm">
              <TableHeader class="border-b border-gray-100 bg-slate-50/70 text-xs uppercase text-gray-500 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400">
                <TableRow>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">ID</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">WhatsApp</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">Instância</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 font-medium">Usuário</TableCell>
                  <TableCell :is-header="true" class="px-4 py-3 text-right font-medium">Ações</TableCell>
                </TableRow>
              </TableHeader>

              <TableBody class="divide-y divide-gray-100 dark:divide-gray-800">
                <TableRow
                  v-for="contact in filteredContacts"
                  :key="contact.id"
                  class="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5"
                >
                  <TableCell class="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">
                    #{{ contact.id }}
                  </TableCell>
                  <TableCell class="px-4 py-3 font-medium text-gray-800 dark:text-white/90">
                    {{ formatPhone(contact.whatsapp) }}
                  </TableCell>
                  <TableCell class="px-4 py-3 text-gray-600 dark:text-gray-300">
                    {{ contact.whatsapp_instance || '—' }}
                  </TableCell>
                  <TableCell class="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">
                    #{{ contact.user_id }}
                  </TableCell>
                  <TableCell class="px-4 py-3 text-right">
                    <div class="inline-flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        :disabled="connectingId === contact.id || deletingId === contact.id"
                        @click="connectContact(contact)"
                      >
                        <Icon
                          :icon="connectingId === contact.id ? 'lucide:loader-2' : 'lucide:qr-code'"
                          class="h-4 w-4"
                          :class="{ 'animate-spin': connectingId === contact.id }"
                        />
                        {{ connectingId === contact.id ? 'Conectando...' : 'Conectar' }}
                      </Button>

                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        :disabled="deletingId === contact.id || connectingId === contact.id"
                        @click="deleteContact(contact.id)"
                      >
                        <Icon
                          :icon="deletingId === contact.id ? 'lucide:loader-2' : 'lucide:trash-2'"
                          class="h-4 w-4"
                          :class="{ 'animate-spin': deletingId === contact.id }"
                        />
                        {{ deletingId === contact.id ? 'Excluindo...' : 'Excluir' }}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <!-- Modal de QR Code do WhatsApp -->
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
                <h2 id="wa-qr-modal-title" class="text-base font-semibold text-gray-900 dark:text-white">
                  Conectar WhatsApp
                </h2>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                  {{ activeContact ? formatPhone(activeContact.whatsapp) : '' }}
                  <span v-if="activeContact?.whatsapp_instance">
                    • {{ activeContact.whatsapp_instance }}
                  </span>
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Fechar modal"
                @click="closeQrModal"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
              </Button>
            </div>

            <div class="my-6 flex flex-col items-center justify-center text-center">
              <div
                v-if="qrError"
                class="w-full rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200"
              >
                {{ qrError }}
              </div>

              <div
                v-else-if="qrStatus === 'connected'"
                class="flex flex-col items-center gap-3 py-6 text-emerald-600 dark:text-emerald-300"
              >
                <Icon icon="lucide:check-circle-2" class="h-14 w-14" />
                <p class="text-sm font-medium">WhatsApp conectado com sucesso!</p>
              </div>

              <template v-else-if="qrDataUrl">
                <div class="rounded-2xl border border-gray-200 bg-white p-3 shadow-md dark:border-slate-700">
                  <img
                    :src="qrDataUrl"
                    alt="QR Code para conectar o WhatsApp"
                    class="h-60 w-60 object-contain"
                  />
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
                <Icon
                  icon="lucide:refresh-cw"
                  class="h-4 w-4"
                  :class="{ 'animate-spin': refreshingQr }"
                />
                Atualizar QR
              </Button>
              <Button
                type="button"
                class="w-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white sm:w-auto"
                @click="closeQrModal"
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </AdminLayout>
</template>