<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/services/api' // ajuste o caminho para o seu api.ts
import { cn } from '@/utils/cn'
import { Icon } from '@iconify/vue'

interface PerfilGerente {
  id: number
  user_id: number
  owner_id: number
  comissao_percentual: number | string
  telefone: string | null
  documento: string | null
  cpf?: string | null
  whatsapp?: string | null
  chave_pix?: string | null
  pix?: string | null
  observacoes: string | null
}

interface GerenteItem {
  id: number
  name: string
  email: string
  ativo: boolean
  cpf?: string | null
  whatsapp?: string | null
  documento?: string | null
  chave_pix?: string | null
  perfil_gerente?: PerfilGerente | null
}

interface UsuarioCompleto {
  id: number
  name: string
  email: string
  cpf?: string | null
  whatsapp?: string | null
  documento?: string | null
  chave_pix?: string | null
  pix?: string | null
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
const loading = ref(false)
const salvando = ref(false)
const salvandoUsuario = ref(false)
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

const modalAdicionarAberto = ref(false)
const modalEditarUsuarioAberto = ref(false)

const formGerente = reactive({
  name: '',
  email: '',
  password: '',
  comissao_percentual: 15,
  telefone: '',
  documento: '',
  observacoes: '',
})

const formUsuario = reactive({
  name: '',
  email: '',
  cpf: '',
  whatsapp: '',
  chave_pix: '',
  password: '',
})

const isAdmin = computed(() => {
  const roles = usuario.value?.roles ?? []
  return roles.includes('admin') && usuario.value?.owner_id === null
})

function formatCpf(cpf: string | null | undefined): string {
  if (!cpf) return '—'
  const digits = cpf.replace(/\D/g, '')
  if (digits.length !== 11) return cpf
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '—'
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return phone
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

const whatsappUsuario = computed(() => {
  const u = usuario.value
  return (
    u?.whatsapp ||
    u?.perfil_gerente?.whatsapp ||
    u?.perfil_gerente?.telefone ||
    null
  )
})

const chavePixUsuario = computed(() => {
  const u = usuario.value
  return (
    u?.chave_pix ||
    u?.pix ||
    u?.perfil_gerente?.chave_pix ||
    u?.perfil_gerente?.pix ||
    null
  )
})

function statusBadgeClass(ativo: boolean): string {
  return ativo
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
}

function abrirModalAdicionar() {
  errorMessage.value = null
  modalAdicionarAberto.value = true
}

function fecharModalAdicionar() {
  if (salvando.value) return
  modalAdicionarAberto.value = false
}

function abrirModalEditarUsuario() {
  if (!usuario.value) return
  errorMessage.value = null
  formUsuario.name = usuario.value.name
  formUsuario.email = usuario.value.email
  formUsuario.cpf = cpfUsuario.value ?? ''
  formUsuario.whatsapp = whatsappUsuario.value ?? ''
  formUsuario.chave_pix = chavePixUsuario.value ?? ''
  formUsuario.password = ''
  modalEditarUsuarioAberto.value = true
}

function fecharModalEditarUsuario() {
  if (salvandoUsuario.value) return
  modalEditarUsuarioAberto.value = false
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
      whatsapp: formUsuario.whatsapp.replace(/\D/g, '') || null,
      chave_pix: formUsuario.chave_pix.trim() || null,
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

async function cadastrarGerente() {
  salvando.value = true
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    await api.post('/gerentes', {
      name: formGerente.name.trim(),
      email: formGerente.email.trim(),
      password: formGerente.password,
      comissao_percentual: Number(formGerente.comissao_percentual),
      telefone: formGerente.telefone.replace(/\D/g, '') || null,
      documento: formGerente.documento.replace(/\D/g, '') || null,
      observacoes: formGerente.observacoes.trim() || null,
    })

    feedbackMessage.value = 'Gerente cadastrado com sucesso.'
    formGerente.name = ''
    formGerente.email = ''
    formGerente.password = ''
    formGerente.comissao_percentual = 15
    formGerente.telefone = ''
    formGerente.documento = ''
    formGerente.observacoes = ''
    modalAdicionarAberto.value = false

    await fetchConfiguracoes()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao cadastrar gerente.'
  } finally {
    salvando.value = false
  }
}

async function alternarAtivo(gerente: GerenteItem) {
  errorMessage.value = null
  feedbackMessage.value = null

  try {
    if (gerente.ativo) {
      await api.delete(`/gerentes/${gerente.id}`)
      feedbackMessage.value = 'Gerente desativado com sucesso.'
    } else {
      await api.patch(`/gerentes/${gerente.id}`, { ativo: true })
      feedbackMessage.value = 'Gerente reativado com sucesso.'
    }

    await fetchConfiguracoes()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao atualizar status do gerente.'
  }
}

async function atualizarComissao(gerenteId: number, valor: string) {
  errorMessage.value = null
  feedbackMessage.value = null

  const comissao = Number(valor)
  if (Number.isNaN(comissao) || comissao < 0 || comissao > 100) {
    errorMessage.value = 'Informe uma comissão válida entre 0 e 100.'
    return
  }

  try {
    await api.patch(`/gerentes/${gerenteId}`, {
      comissao_percentual: comissao,
    })
    feedbackMessage.value = 'Comissão atualizada com sucesso.'
    await fetchConfiguracoes()
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message || 'Erro ao atualizar comissão.'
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
            Dados da conta, permissões e gestão de gerentes.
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
        Carregando configurações...
      </div>

      <template v-else-if="usuario">
        <!-- Dados do usuário -->
        <div
          class="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3.5 dark:border-gray-800">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-semibold text-gray-800 dark:text-white/90">Dados da Conta</h2>
              <span class="font-mono text-xs text-gray-400">#{{ usuario.id }}</span>
            </div>
            <div class="flex items-center gap-2">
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
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Usuário</p>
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
              <p class="mt-0.5 text-gray-800 dark:text-gray-200">{{ formatPhone(whatsappUsuario) }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Chave PIX</p>
              <p class="mt-0.5 text-gray-800 dark:text-gray-200">{{ chavePixUsuario || '—' }}</p>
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

            <div v-if="usuario.perfil_gerente">
              <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Comissão vinculada</p>
              <p class="mt-0.5 font-medium text-gray-800 dark:text-white/90">
                {{ usuario.perfil_gerente.comissao_percentual }}%
              </p>
            </div>
          </div>
        </div>

        <!-- Gerentes (apenas admin) -->
        
      </template>

      <!-- Modal Editar Dados do Usuário -->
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
                Atualize suas informações pessoais, WhatsApp e chave PIX.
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
                <Input v-model="formUsuario.name" type="text" required />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">E-mail</label>
                <Input v-model="formUsuario.email" type="email" required />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">CPF</label>
                <Input v-model="formUsuario.cpf" type="text" placeholder="000.000.000-00" />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">WhatsApp</label>
                <Input v-model="formUsuario.whatsapp" type="tel" placeholder="(65) 99999-9999" />
              </div>

              <div class="sm:col-span-2">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Chave PIX</label>
                <Input
                  v-model="formUsuario.chave_pix"
                  type="text"
                  placeholder="E-mail, CPF, telefone ou chave aleatória"
                />
              </div>

              <div class="sm:col-span-2">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                  Nova senha (opcional)
                </label>
                <Input
                  v-model="formUsuario.password"
                  type="password"
                  minlength="8"
                  placeholder="Deixe em branco para manter a senha atual"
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
                {{ salvandoUsuario ? 'Salvando...' : 'Salvar alterações' }}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Adicionar Gerente -->
      <!-- <div
        v-if="modalAdicionarAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        @click.self="fecharModalAdicionar"
      >
        <div class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
            <div>
              <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">Adicionar gerente</h2>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                Cria o acesso do gerente vinculado à sua conta com percentual de comissão.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Fechar"
              aria-label="Fechar"
              @click="fecharModalAdicionar"
            >
              <Icon icon="lucide:x" class="h-4 w-4" />
            </Button>
          </div>

          <form class="flex flex-1 flex-col justify-between overflow-y-auto" @submit.prevent="cadastrarGerente">
            <div class="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2 sm:px-6">
              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Nome</label>
                <Input v-model="formGerente.name" type="text" required placeholder="Nome completo" />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">E-mail</label>
                <Input v-model="formGerente.email" type="email" required placeholder="gerente@exemplo.com" />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Senha</label>
                <Input
                  v-model="formGerente.password"
                  type="password"
                  required
                  minlength="8"
                  placeholder="Mínimo 8 caracteres"
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Comissão (%)</label>
                <Input
                  v-model.number="formGerente.comissao_percentual"
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  required
                />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Telefone</label>
                <Input v-model="formGerente.telefone" type="text" placeholder="65999999999" />
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Documento / CPF</label>
                <Input v-model="formGerente.documento" type="text" placeholder="12345678900" />
              </div>

              <div class="sm:col-span-2">
                <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Observações</label>
                <Input v-model="formGerente.observacoes" type="text" placeholder="Ex.: Gerente da região norte" />
              </div>
            </div>

            <div class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="salvando"
                class="flex-1 sm:flex-initial"
                @click="fecharModalAdicionar"
              >
                <Icon icon="lucide:x" class="h-4 w-4" />
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                :disabled="salvando"
                class="flex-1 sm:flex-initial"
              >
                <Icon
                  :icon="salvando ? 'lucide:loader-2' : 'lucide:check'"
                  class="h-4 w-4"
                  :class="{ 'animate-spin': salvando }"
                />
                {{ salvando ? 'Salvando...' : 'Salvar gerente' }}
              </Button>
            </div>
          </form>
        </div>
      </div> -->
    </div>
  </AdminLayout>
</template>