<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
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

interface UserContactItem {
  id: number
  user_id: number
  whatsapp: string | null
  whatsapp_instance?: string | null
}

const contacts = ref<UserContactItem[]>([])
const loading = ref(false)
const connectingId = ref<number | null>(null)
const deletingId = ref<number | null>(null)
const search = ref('')
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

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
  if (Array.isArray(payload.data)) return payload.data
  if (payload.data && typeof payload.data === 'object' && 'id' in payload.data) {
    return [payload.data as T]
  }
  if (typeof payload === 'object' && 'id' in payload) {
    return [payload as T]
  }
  return []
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

async function fetchContacts() {
  loading.value = true
  errorMessage.value = null

  try {
    const { data } = await api.get('/user-contacts')
    contacts.value = extractItems<UserContactItem>(data)
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Não foi possível carregar os contatos.'
  } finally {
    loading.value = false
  }
}

async function connectContact(contact: UserContactItem) {
  if (connectingId.value !== null || deletingId.value !== null) return

  connectingId.value = contact.id
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    const { data } = await api.post(`/user-contacts/${contact.id}/connect`)
    if (data?.whatsapp_instance) {
      contact.whatsapp_instance = data.whatsapp_instance
    }
    feedbackMessage.value = `Conexão iniciada para ${formatPhone(contact.whatsapp)}.`
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao conectar contato.'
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
                class="h-9 w-full rounded-lg border border-gray-200 bg-white pr-3 pl-9 text-sm text-gray-800 outline-none focus:border-slate-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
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
                          :icon="connectingId === contact.id ? 'lucide:loader-2' : 'lucide:plug'"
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
    </div>
  </AdminLayout>
</template>