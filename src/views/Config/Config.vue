<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/services/api' // ajuste o caminho para o seu api.ts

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
    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
}

function abrirModalAdicionar() {
  errorMessage.value = null
  modalAdicionarAberto.value = true
}

function fecharModalAdicionar() {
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
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold text-slate-900">Configurações</h1>
          <p class="text-sm text-slate-500">
            Dados da conta, permissões e gestão de gerentes.
          </p>
        </div>

        <span
          v-if="usuario"
          class="inline-flex w-fit items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-600/20"
        >
          {{ usuario.roles.join(', ') }}
        </span>
      </div>

      <!-- Feedback / Erro -->
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
      >
        {{ errorMessage }}
      </div>

      <div
        v-if="feedbackMessage"
        class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
      >
        {{ feedbackMessage }}
      </div>

      <!-- Loading inicial -->
      <div
        v-if="loading && !usuario"
        class="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500 shadow-sm"
      >
        Carregando configurações...
      </div>

      <template v-else-if="usuario">
        <!-- Dados do usuário -->
        <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-semibold text-slate-900">Dados da Conta</h2>
              <span class="font-mono text-xs text-slate-400">#{{ usuario.id }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="statusBadgeClass(usuario.ativo)"
              >
                {{ usuario.ativo ? 'Ativo' : 'Inativo' }}
              </span>
              <button
                type="button"
                class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                @click="abrirModalEditarUsuario"
              >
                Editar dados
              </button>
            </div>
          </div>

          <div class="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p class="text-xs font-medium text-slate-500">Usuário</p>
              <p class="mt-0.5 font-medium text-slate-900">{{ usuario.name }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-slate-500">E-mail</p>
              <p class="mt-0.5 text-slate-900">{{ usuario.email }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-slate-500">CPF</p>
              <p class="mt-0.5 font-mono text-xs text-slate-900">{{ formatCpf(cpfUsuario) }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-slate-500">WhatsApp</p>
              <p class="mt-0.5 text-slate-900">{{ formatPhone(whatsappUsuario) }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-slate-500">Chave PIX</p>
              <p class="mt-0.5 text-slate-900">{{ chavePixUsuario || '—' }}</p>
            </div>

            <div>
              <p class="text-xs font-medium text-slate-500">Permissões</p>
              <div v-if="usuario.roles?.length" class="mt-1 flex flex-wrap gap-1.5">
                <span
                  v-for="role in usuario.roles"
                  :key="role"
                  class="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-600/20"
                >
                  {{ role }}
                </span>
              </div>
              <p v-else class="mt-0.5 text-sm text-slate-500">—</p>
            </div>

            <div v-if="usuario.perfil_gerente">
              <p class="text-xs font-medium text-slate-500">Comissão vinculada</p>
              <p class="mt-0.5 font-medium text-slate-900">
                {{ usuario.perfil_gerente.comissao_percentual }}%
              </p>
            </div>
          </div>
        </div>

        <!-- Gerentes (apenas admin) -->
        <div v-if="isAdmin" class="space-y-4">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">Gerentes</h2>
              <p class="text-sm text-slate-500">
                {{ gerentes.length }} {{ gerentes.length === 1 ? 'gerente cadastrado' : 'gerentes cadastrados' }}
              </p>
            </div>

            <button
              type="button"
              class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
              @click="abrirModalAdicionar"
            >
              Adicionar gerente
            </button>
          </div>

          <!-- Tabela -->
          <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div class="overflow-x-auto">
              <Table class="divide-y divide-slate-200 text-left text-sm">
                <TableHeader class="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <TableRow>
                    <TableCell :is-header="true" class="px-4 py-3">ID</TableCell>
                    <TableCell :is-header="true" class="px-4 py-3">Gerente</TableCell>
                    <TableCell :is-header="true" class="px-4 py-3">Telefone</TableCell>
                    <TableCell :is-header="true" class="px-4 py-3">Comissão %</TableCell>
                    <TableCell :is-header="true" class="px-4 py-3">Status</TableCell>
                    <TableCell :is-header="true" class="px-4 py-3 text-right">Ações</TableCell>
                  </TableRow>
                </TableHeader>

                <TableBody class="divide-y divide-slate-100 bg-white">
                  <TableRow v-if="loading && gerentes.length === 0">
                    <TableCell colspan="6" class="px-4 py-10 text-center text-slate-500">
                      Carregando gerentes...
                    </TableCell>
                  </TableRow>

                  <TableRow v-else-if="gerentes.length === 0">
                    <TableCell colspan="6" class="px-4 py-10 text-center text-slate-500">
                      Nenhum gerente cadastrado.
                    </TableCell>
                  </TableRow>

                  <TableRow
                    v-for="gerente in gerentes"
                    :key="gerente.id"
                    class="transition hover:bg-slate-50/80"
                  >
                    <TableCell class="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                      #{{ gerente.id }}
                    </TableCell>

                    <TableCell class="px-4 py-3">
                      <div class="flex items-center gap-3">
                        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                          {{ gerente.name.slice(0, 2).toUpperCase() }}
                        </div>
                        <div class="min-w-0">
                          <p class="truncate font-medium text-slate-900">{{ gerente.name }}</p>
                          <p class="truncate text-xs text-slate-500">{{ gerente.email }}</p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell class="whitespace-nowrap px-4 py-3 text-slate-700">
                      {{ formatPhone(gerente.perfil_gerente?.telefone) }}
                    </TableCell>

                    <TableCell class="whitespace-nowrap px-4 py-3">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        :value="gerente.perfil_gerente?.comissao_percentual ?? 0"
                        class="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        @change="atualizarComissao(gerente.id, ($event.target as HTMLInputElement).value)"
                      />
                    </TableCell>

                    <TableCell class="whitespace-nowrap px-4 py-3">
                      <span
                        class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                        :class="statusBadgeClass(gerente.ativo)"
                      >
                        {{ gerente.ativo ? 'Ativo' : 'Inativo' }}
                      </span>
                    </TableCell>

                    <TableCell class="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                        @click="alternarAtivo(gerente)"
                      >
                        {{ gerente.ativo ? 'Desativar' : 'Ativar' }}
                      </button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </template>

      <!-- Modal Editar Dados do Usuário -->
      <div
        v-if="modalEditarUsuarioAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="fecharModalEditarUsuario"
      >
        <div class="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">Editar dados da conta</h2>
              <p class="text-sm text-slate-500">
                Atualize suas informações pessoais, WhatsApp e chave PIX.
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              @click="fecharModalEditarUsuario"
            >
              ✕
            </button>
          </div>

          <form class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" @submit.prevent="salvarUsuario">
            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Nome</label>
              <input
                v-model="formUsuario.name"
                type="text"
                required
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">E-mail</label>
              <input
                v-model="formUsuario.email"
                type="email"
                required
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">CPF</label>
              <input
                v-model="formUsuario.cpf"
                type="text"
                placeholder="000.000.000-00"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">WhatsApp</label>
              <input
                v-model="formUsuario.whatsapp"
                type="tel"
                placeholder="(65) 99999-9999"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2">
              <label class="mb-1 block text-xs font-medium text-slate-600">Chave PIX</label>
              <input
                v-model="formUsuario.chave_pix"
                type="text"
                placeholder="E-mail, CPF, telefone ou chave aleatória"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2">
              <label class="mb-1 block text-xs font-medium text-slate-600">
                Nova senha (opcional)
              </label>
              <input
                v-model="formUsuario.password"
                type="password"
                minlength="8"
                placeholder="Deixe em branco para manter a senha atual"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 sm:col-span-2">
              <button
                type="button"
                class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                @click="fecharModalEditarUsuario"
              >
                Cancelar
              </button>
              <button
                type="submit"
                :disabled="salvandoUsuario"
                class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                {{ salvandoUsuario ? 'Salvando...' : 'Salvar alterações' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Adicionar Gerente -->
      <div
        v-if="modalAdicionarAberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="fecharModalAdicionar"
      >
        <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">Adicionar gerente</h2>
              <p class="text-sm text-slate-500">
                Cria o acesso do gerente vinculado à sua conta com percentual de comissão.
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              @click="fecharModalAdicionar"
            >
              ✕
            </button>
          </div>

          <form class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" @submit.prevent="cadastrarGerente">
            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Nome</label>
              <input
                v-model="formGerente.name"
                type="text"
                required
                placeholder="Nome completo"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">E-mail</label>
              <input
                v-model="formGerente.email"
                type="email"
                required
                placeholder="gerente@exemplo.com"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Senha</label>
              <input
                v-model="formGerente.password"
                type="password"
                required
                minlength="8"
                placeholder="Mínimo 8 caracteres"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Comissão (%)</label>
              <input
                v-model.number="formGerente.comissao_percentual"
                type="number"
                step="0.5"
                min="0"
                max="100"
                required
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Telefone</label>
              <input
                v-model="formGerente.telefone"
                type="text"
                placeholder="65999999999"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-medium text-slate-600">Documento / CPF</label>
              <input
                v-model="formGerente.documento"
                type="text"
                placeholder="12345678900"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2">
              <label class="mb-1 block text-xs font-medium text-slate-600">Observações</label>
              <input
                v-model="formGerente.observacoes"
                type="text"
                placeholder="Ex.: Gerente da região norte"
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 sm:col-span-2">
              <button
                type="button"
                class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                @click="fecharModalAdicionar"
              >
                Cancelar
              </button>
              <button
                type="submit"
                :disabled="salvando"
                class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                {{ salvando ? 'Salvando...' : 'Salvar gerente' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>