<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/services/api'
import { Icon } from '@iconify/vue'

interface PerfilGerente {
  id: number
  user_id: number
  owner_id: number
  comissao_percentual: number | string
  telefone: string | null
  documento: string | null
  cpf?: string | null
  observacoes: string | null
}

interface GerenteItem {
  id: number
  name: string
  email: string
  ativo: boolean
  cpf?: string | null
  documento?: string | null
  perfil_gerente?: PerfilGerente | null
}

interface UserContactItem {
  id: number
  user_id: number
  whatsapp: string | null
  whatsapp_instance?: string | null
}

interface UserPixKeyItem {
  id: number
  user_id: number
  chave_pix: string | null
}

interface UsuarioCompleto {
  id: number
  name: string
  email: string
  cpf?: string | null
  documento?: string | null
  owner_id: number | null
  ativo: boolean
  email_verified_at: string | null
  roles: string[]
  permissions: string[]
  perfil_gerente: PerfilGerente | null
  owner?: { id: number; name: string; email: string } | null
  gerentes?: GerenteItem[]
}

const usuario = ref<UsuarioCompleto | null>(null)
const gerentes = ref<GerenteItem[]>([])
const userContacts = ref<UserContactItem[]>([])
const userPixKeys = ref<UserPixKeyItem[]>([])

const loading = ref(false)
const salvandoUsuario = ref(false)
const salvandoWhatsApp = ref(false)
const salvandoPix = ref(false)
const excluindoWhatsAppId = ref<number | null>(null)
const excluindoPixId = ref<number | null>(null)
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

const modalEditarUsuarioAberto = ref(false)
const modalWhatsAppAberto = ref(false)
const modalPixAberto = ref(false)

const formUsuario = reactive({
  name: '',
  email: '',
  cpf: '',
  password: '',
})

const formWhatsApp = reactive({
  whatsapp: '',
})

const formPix = reactive({
  chave_pix: '',
})

function maskCpf(value: string | null | undefined): string {
  if (!value) return ''
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return digits.replace(/(\d{3})(\d+)/, '$1.$2')
  if (digits.length <= 9) return digits.replace(/(\d{3})(\d{3})(\d+)/, '$1.$2.$3')
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4')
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

function formatCpf(cpf: string | null | undefined): string {
  return maskCpf(cpf) || '—'
}

function formatPhone(phone: string | null | undefined): string {
  return maskPhone(phone) || '—'
}

function onWhatsappInput(event: Event) {
  const target = event.target as HTMLInputElement
  formWhatsApp.whatsapp = maskPhone(target.value)
}

function onCpfInput(event: Event) {
  const target = event.target as HTMLInputElement
  formUsuario.cpf = maskCpf(target.value)
}

const cpfUsuario = computed(() => {
  const u = usuario.value
  return (
    u?.cpf ||
    u?.documento ||
    u?.perfil_gerente?.cpf ||
    u?.perfil_gerente?.documento ||
    null
  )
})

const whatsappResumo = computed(() => {
  if (!userContacts.value.length) return '—'
  const primeiro = formatPhone(userContacts.value[0]?.whatsapp)
  return userContacts.value.length > 1
    ? `${primeiro} (+${userContacts.value.length - 1})`
    : primeiro
})

const chavePixResumo = computed(() => {
  if (!userPixKeys.value.length) return '—'
  const primeira = userPixKeys.value[0]?.chave_pix || '—'
  return userPixKeys.value.length > 1
    ? `${primeira} (+${userPixKeys.value.length - 1})`
    : primeira
})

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

function statusBadgeClass(ativo: boolean): string {
  return ativo
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
}

function abrirModalEditarUsuario() {
  if (!usuario.value) return
  errorMessage.value = null
  formUsuario.name = usuario.value.name
  formUsuario.email = usuario.value.email
  formUsuario.cpf = maskCpf(cpfUsuario.value)
  formUsuario.password = ''
  modalEditarUsuarioAberto.value = true
}

function fecharModalEditarUsuario() {
  if (salvandoUsuario.value) return
  modalEditarUsuarioAberto.value = false
}

function abrirModalWhatsApp() {
  errorMessage.value = null
  formWhatsApp.whatsapp = ''
  modalWhatsAppAberto.value = true
}

function fecharModalWhatsApp() {
  if (salvandoWhatsApp.value) return
  modalWhatsAppAberto.value = false
}

function abrirModalPix() {
  errorMessage.value = null
  formPix.chave_pix = ''
  modalPixAberto.value = true
}

function fecharModalPix() {
  if (salvandoPix.value) return
  modalPixAberto.value = false
}

async function fetchContatoEPix() {
  const [contactRes, pixRes] = await Promise.allSettled([
    api.get('/user-contacts'),
    api.get('/pix-keys'),
  ])

  if (contactRes.status === 'fulfilled') {
    userContacts.value = extractItems<UserContactItem>(contactRes.value.data)
  }

  if (pixRes.status === 'fulfilled') {
    userPixKeys.value = extractItems<UserPixKeyItem>(pixRes.value.data)
  }
}

async function fetchConfiguracoes() {
  loading.value = true
  errorMessage.value = null

  try {
    const { data: me } = await api.get<UsuarioCompleto>('/auth/me/completo')
    usuario.value = me

    if (me.roles?.includes('admin') && me.owner_id === null) {
      if (Array.isArray(me.gerentes)) {
        gerentes.value = me.gerentes
      } else {
        const { data } = await api.get<{ data: GerenteItem[] }>('/gerentes')
        gerentes.value = data.data ?? []
      }
    }

    await fetchContatoEPix()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Não foi possível carregar as configurações.'
  } finally {
    loading.value = false
  }
}

async function salvarUsuario() {
  if (!usuario.value) return

  salvandoUsuario.value = true
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    const payload: Record<string, any> = {
      name: formUsuario.name.trim(),
      email: formUsuario.email.trim(),
      cpf: formUsuario.cpf.replace(/\D/g, '') || null,
    }

    if (formUsuario.password.trim()) {
      payload.password = formUsuario.password
    }

    const { data } = await api.patch<UsuarioCompleto | { data?: UsuarioCompleto }>(
      '/auth/me',
      payload,
    )

    const atualizado =
      data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : (data as UsuarioCompleto | undefined)

    if (atualizado && 'id' in atualizado) {
      usuario.value = atualizado
    }

    feedbackMessage.value = 'Dados do utilizador atualizados com sucesso.'
    modalEditarUsuarioAberto.value = false
    await fetchConfiguracoes()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao atualizar dados do utilizador.'
  } finally {
    salvandoUsuario.value = false
  }
}

async function adicionarWhatsApp() {
  salvandoWhatsApp.value = true
  errorMessage.value = null
  feedbackMessage.value = null

  const whatsappDigits = formWhatsApp.whatsapp.replace(/\D/g, '')
  if (!whatsappDigits) {
    errorMessage.value = 'Informe um número de WhatsApp válido.'
    salvandoWhatsApp.value = false
    return
  }

  try {
    await api.post('/user-contacts', { whatsapp: whatsappDigits })
    feedbackMessage.value = 'Número de WhatsApp adicionado com sucesso.'
    formWhatsApp.whatsapp = ''
    modalWhatsAppAberto.value = false
    await fetchContatoEPix()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao adicionar WhatsApp.'
  } finally {
    salvandoWhatsApp.value = false
  }
}

async function excluirWhatsApp(id: number) {
  if (excluindoWhatsAppId.value !== null) return

  excluindoWhatsAppId.value = id
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    await api.delete(`/user-contacts/${id}`)
    userContacts.value = userContacts.value.filter((item) => item.id !== id)
    feedbackMessage.value = 'Número de WhatsApp excluído com sucesso.'
    await fetchContatoEPix()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao excluir WhatsApp.'
  } finally {
    excluindoWhatsAppId.value = null
  }
}

async function adicionarPix() {
  salvandoPix.value = true
  errorMessage.value = null
  feedbackMessage.value = null

  const chavePix = formPix.chave_pix.trim()
  if (!chavePix) {
    errorMessage.value = 'Informe uma chave PIX válida.'
    salvandoPix.value = false
    return
  }

  try {
    await api.post('/pix-keys', { chave_pix: chavePix })
    feedbackMessage.value = 'Chave PIX adicionada com sucesso.'
    formPix.chave_pix = ''
    modalPixAberto.value = false
    await fetchContatoEPix()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao adicionar chave PIX.'
  } finally {
    salvandoPix.value = false
  }
}

async function excluirPix(id: number) {
  if (excluindoPixId.value !== null) return

  excluindoPixId.value = id
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    await api.delete(`/pix-keys/${id}`)
    userPixKeys.value = userPixKeys.value.filter((item) => item.id !== id)
    feedbackMessage.value = 'Chave PIX excluída com sucesso.'
    await fetchContatoEPix()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao excluir chave PIX.'
  } finally {
    excluindoPixId.value = null
  }
}

onMounted(() => {
  fetchConfiguracoes()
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
            Configurações
          </h1>
          <p class="text-xs text-gray-500 sm:text-sm dark:text-gray-400">
            Dados da conta, permissões, números de WhatsApp e chaves PIX.
          </p>
        </div>

        <span
          v-if="usuario"
          class="inline-flex w-fit items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-white/10 dark:text-gray-200"
        >
          {{ usuario.roles.join(', ') }}
        </span>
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
          title="Fechar"
          aria-label="Fechar"
          class="text-rose-700 hover:bg-rose-100 dark:text-rose-200 dark:hover:bg-rose-500/20"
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
          title="Fechar"
          aria-label="Fechar"
          class="text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
          @click="feedbackMessage = null"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <!-- Loading inicial -->
      <div
        v-if="loading && !usuario"
        class="rounded-2xl border border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400"
      >
        A carregar configurações...
      </div>

      <template v-else-if="usuario">
        <!-- Dados da conta -->
        <div
          class="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3.5 dark:border-gray-800">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-semibold text-gray-800 dark:text-white/90">Dados da Conta</h2>
              <span class="font-mono text-xs text-gray-400">#{{ usuario.id }}</span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="statusBadgeClass(usuario.ativo)"
              >
                {{ usuario.ativo ? 'Ativo' : 'Inativo' }}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                class="border-none bg-slate-100 text-slate-700 shadow-xs hover:bg-slate-200 dark:bg-white/10 dark:text-gray-200 dark:hover:bg-white/15"
                @click="abrirModalEditarUsuario"
              >
                <Icon icon="lucide:pencil" class="h-4 w-4" />
                Editar dados
              </Button>
            </div>
          </div>

          <div class="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Utilizador</p>
              <p class="mt-0.5 font-medium text-gray-800 dark:text-white/90">{{ usuario.name }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">E-mail</p>
              <p class="mt-0.5 text-gray-800 dark:text-gray-200">{{ usuario.email }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">CPF</p>
              <p class="mt-0.5 font-mono text-xs text-gray-800 dark:text-gray-200">{{ formatCpf(cpfUsuario) }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">WhatsApp</p>
              <p class="mt-0.5 text-gray-800 dark:text-gray-200">{{ whatsappResumo }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Chave PIX</p>
              <p class="mt-0.5 text-gray-800 dark:text-gray-200">{{ chavePixResumo }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Permissões</p>
              <div v-if="usuario.roles?.length" class="mt-1 flex flex-wrap gap-1.5">
                <span
                  v-for="role in usuario.roles"
                  :key="role"
                  class="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/10 dark:text-gray-200"
                >
                  {{ role }}
                </span>
              </div>
              <p v-else class="mt-0.5 text-sm text-gray-500 dark:text-gray-400">—</p>
            </div>
          </div>
        </div>

        <!-- Seções separadas: Números (user_contacts) e Chaves PIX (user_pix_keys) -->
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <!-- Listagem Números de WhatsApp -->
          <div
            class="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3.5 dark:border-gray-800">
              <div>
                <h2 class="text-base font-semibold text-gray-800 dark:text-white/90">Números de WhatsApp</h2>
                <p class="text-xs text-gray-500 dark:text-gray-400">Tabela user_contacts</p>
              </div>
              <Button type="button" size="sm" @click="abrirModalWhatsApp">
                <Icon icon="lucide:plus" class="h-4 w-4" />
                Adicionar
              </Button>
            </div>

            <div v-if="userContacts.length" class="mt-4 space-y-2.5">
              <div
                v-for="item in userContacts"
                :key="item.id"
                class="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-slate-50/70 px-4 py-3 dark:border-gray-800 dark:bg-white/5"
              >
                <div class="min-w-0">
                  <p class="text-sm font-medium text-gray-800 dark:text-white/90">
                    {{ formatPhone(item.whatsapp) }}
                  </p>
                  <p class="font-mono text-[11px] text-gray-400">#{{ item.id }}</p>
                </div>

                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  :disabled="excluindoWhatsAppId === item.id"
                  @click="excluirWhatsApp(item.id)"
                >
                  <Icon
                    :icon="excluindoWhatsAppId === item.id ? 'lucide:loader-2' : 'lucide:trash-2'"
                    class="h-4 w-4"
                    :class="{ 'animate-spin': excluindoWhatsAppId === item.id }"
                  />
                  {{ excluindoWhatsAppId === item.id ? 'A excluir...' : 'Excluir' }}
                </Button>
              </div>
            </div>

            <div
              v-else
              class="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400"
            >
              Nenhum número de WhatsApp registado.
            </div>
          </div>

          <!-- Listagem Chaves PIX -->
          <div
            class="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3.5 dark:border-gray-800">
              <div>
                <h2 class="text-base font-semibold text-gray-800 dark:text-white/90">Chaves PIX</h2>
                <p class="text-xs text-gray-500 dark:text-gray-400">Tabela user_pix_keys</p>
              </div>
              <Button type="button" variant="outline" size="sm" @click="abrirModalPix">
                <Icon icon="lucide:plus" class="h-4 w-4" />
                Adicionar
              </Button>
            </div>

            <div v-if="userPixKeys.length" class="mt-4 space-y-2.5">
              <div
                v-for="item in userPixKeys"
                :key="item.id"
                class="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-slate-50/70 px-4 py-3 dark:border-gray-800 dark:bg-white/5"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-gray-800 dark:text-white/90">
                    {{ item.chave_pix || '—' }}
                  </p>
                  <p class="font-mono text-[11px] text-gray-400">#{{ item.id }}</p>
                </div>

                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  :disabled="excluindoPixId === item.id"
                  @click="excluirPix(item.id)"
                >
                  <Icon
                    :icon="excluindoPixId === item.id ? 'lucide:loader-2' : 'lucide:trash-2'"
                    class="h-4 w-4"
                    :class="{ 'animate-spin': excluindoPixId === item.id }"
                  />
                  {{ excluindoPixId === item.id ? 'A excluir...' : 'Excluir' }}
                </Button>
              </div>
            </div>

            <div
              v-else
              class="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400"
            >
              Nenhuma chave PIX registada.
            </div>
          </div>
        </div>
      </template>

      <!-- Modal Adicionar Número de WhatsApp (user_contacts) -->
      <div
        v-if="modalWhatsAppAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalWhatsApp"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                Adicionar número de WhatsApp
              </h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                Guarda na tabela user_contacts.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalWhatsApp"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <form class="flex flex-1 flex-col justify-between overflow-y-auto" @submit.prevent="adicionarWhatsApp">
            <div class="space-y-4 px-5 py-4 sm:px-6">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  Número de WhatsApp
                </label>
                <Input
                  :model-value="formWhatsApp.whatsapp"
                  type="tel"
                  inputmode="numeric"
                  maxlength="15"
                  class="text-base"
                  placeholder="(65) 99999-9999"
                  @input="onWhatsappInput"
                />
              </div>
            </div>

            <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="salvandoWhatsApp"
                class="flex-1 sm:flex-initial"
                @click="fecharModalWhatsApp"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                :disabled="salvandoWhatsApp"
                class="flex-1 sm:flex-initial"
              >
                <Icon
                  :icon="salvandoWhatsApp ? 'lucide:loader-2' : 'lucide:check'"
                  class="h-4 w-4"
                  :class="{ 'animate-spin': salvandoWhatsApp }"
                />
                {{ salvandoWhatsApp ? 'A adicionar...' : 'Adicionar' }}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Adicionar Chave PIX (user_pix_keys) -->
      <div
        v-if="modalPixAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalPix"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
                Adicionar chave PIX
              </h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                Guarda na tabela user_pix_keys.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalPix"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <form class="flex flex-1 flex-col justify-between overflow-y-auto" @submit.prevent="adicionarPix">
            <div class="space-y-4 px-5 py-4 sm:px-6">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  Chave PIX
                </label>
                <Input
                  v-model="formPix.chave_pix"
                  type="text"
                  class="text-base"
                  placeholder="CPF, e-mail, telefone ou chave aleatória"
                />
              </div>
            </div>

            <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="salvandoPix"
                class="flex-1 sm:flex-initial"
                @click="fecharModalPix"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                :disabled="salvandoPix"
                class="flex-1 sm:flex-initial"
              >
                <Icon
                  :icon="salvandoPix ? 'lucide:loader-2' : 'lucide:check'"
                  class="h-4 w-4"
                  :class="{ 'animate-spin': salvandoPix }"
                />
                {{ salvandoPix ? 'A adicionar...' : 'Adicionar' }}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Editar Dados do Utilizador -->
      <div
        v-if="modalEditarUsuarioAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalEditarUsuario"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-xl sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">Editar dados da conta</h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                Atualize as suas informações pessoais e palavra-passe.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalEditarUsuario"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <form class="flex flex-1 flex-col justify-between overflow-y-auto" @submit.prevent="salvarUsuario">
            <div class="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2 sm:px-6">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Nome</label>
                <Input v-model="formUsuario.name" type="text" required class="text-base" />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">E-mail</label>
                <Input v-model="formUsuario.email" type="email" required class="text-base" />
              </div>

              <div class="sm:col-span-2">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">CPF</label>
                <Input
                  :model-value="formUsuario.cpf"
                  type="text"
                  inputmode="numeric"
                  maxlength="14"
                  placeholder="000.000.000-00"
                  class="text-base"
                  @input="onCpfInput"
                />
              </div>

              <div class="sm:col-span-2">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  Nova palavra-passe (opcional)
                </label>
                <Input
                  v-model="formUsuario.password"
                  type="password"
                  minlength="8"
                  class="text-base"
                  placeholder="Deixe em branco para manter a palavra-passe atual"
                />
              </div>
            </div>

            <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="salvandoUsuario"
                class="flex-1 sm:flex-initial"
                @click="fecharModalEditarUsuario"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                :disabled="salvandoUsuario"
                class="flex-1 sm:flex-initial"
              >
                <Icon
                  :icon="salvandoUsuario ? 'lucide:loader-2' : 'lucide:check'"
                  class="h-4 w-4"
                  :class="{ 'animate-spin': salvandoUsuario }"
                />
                {{ salvandoUsuario ? 'A guardar...' : 'Guardar alterações' }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>