<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import AdminLayout from '@/components/layout/AdminLayout.vue'

type TabId = 'pessoais' | 'documentacao' | 'profissionais'

interface CampoForm {
  name: string
  label: string
  type?: string
  required?: boolean
}

const props = defineProps<{
  id?: string | number
}>()

const router = useRouter()
const currentRoute = useRoute()

const clienteId = computed(() => {
  const fromProp = props.id !== undefined && props.id !== null ? String(props.id).trim() : ''
  if (fromProp) return fromProp

  const fromQuery = currentRoute.query.id
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery.trim()

  const fromParam = currentRoute.params.id
  if (typeof fromParam === 'string' && fromParam.trim()) return fromParam.trim()

  return ''
})

const activeTab = ref<TabId>('pessoais')
const isLoading = ref(true)
const isSubmitting = ref(false)
const loadErrorMessage = ref('')
const successMessage = ref('')
const errorMessage = ref('')
const stepErrorMessage = ref('')
let redirectTimeout: ReturnType<typeof setTimeout> | null = null

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'pessoais', label: 'Dados pessoais' },
  { id: 'documentacao', label: 'Documentação' },
  { id: 'profissionais', label: 'Dados profissionais' },
]

const form = reactive<Record<string, string>>({
  // Dados pessoais
  nome_completo: '',
  email: '',
  cpf: '',
  rg: '',
  data_emissao_rg: '',
  orgao_expedidor: '',
  sexo: '',
  estado_civil: '',
  data_nascimento: '',
  telefone_1: '',
  telefone_2: '',
  telefone_3: '',
  cep: '',
  endereco: '',
  cidade: '',
  estado: '',
  nome_pai: '',
  telefone_pai: '',
  nome_mae: '',
  telefone_mae: '',
  nome_conjuge: '',
  telefone_conjuge: '',
  endereco_residencial: '',
  nome_referencia_1: '',
  telefone_referencia_1: '',
  nome_referencia_2: '',
  telefone_referencia_2: '',
  status: 'ativo',

  // Dados profissionais
  profissao: '',
  renda_mensal: '',
  renda_extra: '',
  tipo_fonte_pagadora: '',
  nome_empregador: '',
  cnpj_empregador: '',
  tempo_servico: '',
  endereco_empregador: '',
  cidade_empregador: '',
  estado_empregador: '',
  observacoes_gerais: '',
})

const files = reactive<Record<string, File | null>>({
  selfie_cliente: null,
  documento_frente: null,
  documento_verso: null,
  comprovante_endereco: null,
  documento_adicional: null,
})

const imagePreviews = reactive<Record<string, string | null>>({
  selfie_cliente: null,
  documento_frente: null,
  documento_verso: null,
  comprovante_endereco: null,
  documento_adicional: null,
})

const existingDocuments = reactive<Record<string, string | null>>({
  selfie_cliente: null,
  documento_frente: null,
  documento_verso: null,
  comprovante_endereco: null,
  documento_adicional: null,
})

const objectUrlKeys = new Set<string>()
const fileInputs = reactive<Record<string, HTMLInputElement | null>>({})

const camposPessoais: CampoForm[] = [
  { name: 'nome_completo', label: 'Nome completo', required: true },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'cpf', label: 'CPF' },
  { name: 'rg', label: 'RG' },
  { name: 'data_emissao_rg', label: 'Data de emissão RG', type: 'date' },
  { name: 'orgao_expedidor', label: 'Órgão expedidor' },
  { name: 'sexo', label: 'Sexo' },
  { name: 'estado_civil', label: 'Estado civil' },
  { name: 'data_nascimento', label: 'Data de nascimento', type: 'date' },
  { name: 'telefone_1', label: 'Telefone principal' },
  { name: 'telefone_2', label: 'Telefone 2' },
  { name: 'telefone_3', label: 'Telefone 3' },
  { name: 'cep', label: 'CEP' },
  { name: 'endereco', label: 'Endereço' },
  { name: 'cidade', label: 'Cidade' },
  { name: 'estado', label: 'Estado' },
  { name: 'nome_conjuge', label: 'Nome do cônjuge' },
  { name: 'telefone_conjuge', label: 'Telefone do cônjuge' },
  { name: 'endereco_residencial', label: 'Endereço residencial' },
]

const camposPais: CampoForm[] = [
  { name: 'nome_pai', label: 'Nome do pai' },
  { name: 'telefone_pai', label: 'Telefone do pai' },
  { name: 'nome_mae', label: 'Nome da mãe' },
  { name: 'telefone_mae', label: 'Telefone da mãe' },
]

const camposReferencias: CampoForm[] = [
  { name: 'nome_referencia_1', label: 'Nome da referência 1' },
  { name: 'telefone_referencia_1', label: 'Telefone da referência 1' },
  { name: 'nome_referencia_2', label: 'Nome da referência 2' },
  { name: 'telefone_referencia_2', label: 'Telefone da referência 2' },
]

const camposProfissionais: CampoForm[] = [
  { name: 'profissao', label: 'Profissão' },
  { name: 'renda_mensal', label: 'Renda mensal', type: 'number' },
  { name: 'renda_extra', label: 'Renda extra', type: 'number' },
  { name: 'tipo_fonte_pagadora', label: 'Tipo de fonte pagadora' },
  { name: 'nome_empregador', label: 'Nome do empregador' },
  { name: 'cnpj_empregador', label: 'CNPJ do empregador' },
  { name: 'tempo_servico', label: 'Tempo de serviço' },
  { name: 'endereco_empregador', label: 'Endereço do empregador' },
  { name: 'cidade_empregador', label: 'Cidade do empregador' },
  { name: 'estado_empregador', label: 'Estado do empregador' },
]

const camposDocumentos = [
  { name: 'selfie_cliente', label: 'Selfie do cliente', required: false },
  { name: 'documento_frente', label: 'Documento - Frente', required: false },
  { name: 'documento_verso', label: 'Documento - Verso', required: false },
  { name: 'comprovante_endereco', label: 'Comprovante de endereço', required: false },
  { name: 'documento_adicional', label: 'Documento adicional', required: false },
]

function normalizarDataInput(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(valor)) {
    return valor.slice(0, 10)
  }
  const parsed = new Date(valor)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

function resolverUrlDocumento(valor: unknown): string | null {
  if (typeof valor !== 'string' || !valor.trim()) return null
  const trimmed = valor.trim()
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return trimmed
  }
  const base = String(api.defaults.baseURL || '').replace(/\/api\/?$/, '')
  const path = trimmed.replace(/^\/+/, '').replace(/^storage\//, '')
  return base ? `${base}/storage/${path}` : `/${path}`
}

function isPdfUrl(url: string | null): boolean {
  if (!url) return false
  return /\.pdf(\?|#|$)/i.test(url)
}

function limparPreview(campo: string) {
  const previewUrl = imagePreviews[campo]
  if (previewUrl && objectUrlKeys.has(campo)) {
    URL.revokeObjectURL(previewUrl)
    objectUrlKeys.delete(campo)
  }
  imagePreviews[campo] = existingDocuments[campo] ?? null
}

function removerArquivo(campo: string) {
  files[campo] = null
  limparPreview(campo)
  const input = fileInputs[campo]
  if (input) {
    input.value = ''
  }
}

function selecionarArquivo(event: Event, campo: string) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0] ?? null

  limparPreview(campo)
  files[campo] = file

  if (file && file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file)
    objectUrlKeys.add(campo)
    imagePreviews[campo] = url
  }

  stepErrorMessage.value = ''
}

function validarAba(tabId: TabId): string | null {
  if (tabId === 'pessoais') {
    if (!form.nome_completo.trim()) {
      return 'Preencha o nome completo antes de avançar.'
    }
  }
  return null
}

function podeAcessarAba(targetTab: TabId): boolean {
  const currentIndex = tabs.findIndex(tab => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex(tab => tab.id === targetTab)

  if (targetIndex <= currentIndex) {
    return true
  }

  for (let i = 0; i < targetIndex; i++) {
    if (validarAba(tabs[i].id) !== null) {
      return false
    }
  }

  return true
}

function selecionarAba(targetTab: TabId) {
  const currentIndex = tabs.findIndex(tab => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex(tab => tab.id === targetTab)

  if (targetIndex > currentIndex) {
    for (let i = currentIndex; i < targetIndex; i++) {
      const erro = validarAba(tabs[i].id)
      if (erro) {
        stepErrorMessage.value = erro
        return
      }
    }
  }

  stepErrorMessage.value = ''
  activeTab.value = targetTab
}

function proximaAba() {
  const erro = validarAba(activeTab.value)
  if (erro) {
    stepErrorMessage.value = erro
    return
  }

  stepErrorMessage.value = ''
  const index = tabs.findIndex(tab => tab.id === activeTab.value)

  if (index < tabs.length - 1) {
    activeTab.value = tabs[index + 1].id
  }
}

function abaAnterior() {
  stepErrorMessage.value = ''
  const index = tabs.findIndex(tab => tab.id === activeTab.value)

  if (index > 0) {
    activeTab.value = tabs[index - 1].id
  }
}

function preencherCliente(payload: Record<string, unknown>) {
  Object.keys(form).forEach((key) => {
    const raw = payload[key]
    if (key === 'data_emissao_rg' || key === 'data_nascimento') {
      form[key] = normalizarDataInput(raw)
    } else if (key === 'status') {
      form[key] = typeof raw === 'string' && raw.trim() ? raw : 'ativo'
    } else {
      form[key] = raw === null || raw === undefined ? '' : String(raw)
    }
  })

  camposDocumentos.forEach((doc) => {
    const url = resolverUrlDocumento(payload[doc.name])
    existingDocuments[doc.name] = url
    files[doc.name] = null
    limparPreview(doc.name)
  })
}

async function carregarCliente() {
  if (!clienteId.value) {
    loadErrorMessage.value = 'ID do cliente não informado.'
    isLoading.value = false
    return
  }

  isLoading.value = true
  loadErrorMessage.value = ''

  try {
    const { data } = await api.get(`/clientes/${clienteId.value}`)
    const cliente =
      data && typeof data === 'object' && 'data' in data && data.data && typeof data.data === 'object'
        ? (data.data as Record<string, unknown>)
        : (data as Record<string, unknown>)

    preencherCliente(cliente)
  } catch (error) {
    if (isAxiosError(error)) {
      loadErrorMessage.value =
        error.response?.data?.message ||
        `Erro ao carregar dados do cliente (HTTP ${error.response?.status ?? 'rede'}).`
    } else {
      loadErrorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isLoading.value = false
  }
}

function montarPayloadJson(): Record<string, string> {
  const payload: Record<string, string> = {}

  Object.entries(form).forEach(([key, value]) => {
    const trimmed = value.trim()
    if (key === 'nome_completo') {
      payload[key] = trimmed
    } else if (trimmed !== '') {
      payload[key] = trimmed
    }
  })

  payload.status = (form.status || 'ativo').trim()
  return payload
}

async function atualizarCliente() {
  const erroPessoais = validarAba('pessoais')
  if (erroPessoais) {
    activeTab.value = 'pessoais'
    stepErrorMessage.value = erroPessoais
    return
  }

  stepErrorMessage.value = ''
  isSubmitting.value = true
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const hasNewFiles = Object.values(files).some(Boolean)

    if (hasNewFiles) {
      const formData = new FormData()
      formData.append('_method', 'PUT')

      const jsonPayload = montarPayloadJson()
      Object.entries(jsonPayload).forEach(([key, value]) => {
        formData.append(key, value)
      })

      Object.entries(files).forEach(([key, file]) => {
        if (file) {
          formData.append(key, file, file.name)
        }
      })

      const { data } = await api.post(`/clientes/${clienteId.value}`, formData, {
        timeout: 30000,
        transformRequest: [(payload) => payload],
        headers: {
          'Content-Type': undefined,
        },
      })

      successMessage.value = data?.message || 'Cliente atualizado com sucesso!'
    } else {
      const payload = montarPayloadJson()

      const { data } = await api.put(`/clientes/${clienteId.value}`, payload, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
        },
      })

      successMessage.value = data?.message || 'Cliente atualizado com sucesso!'
    }

    if (redirectTimeout) {
      clearTimeout(redirectTimeout)
    }

    redirectTimeout = setTimeout(() => {
      router.push('/cliente')
    }, 1200)
  } catch (error) {
    if (isAxiosError(error)) {
      const validationErrors = error.response?.data?.errors

      if (validationErrors && typeof validationErrors === 'object') {
        errorMessage.value = Object.values(validationErrors)
          .flat()
          .join(' ')
      } else {
        errorMessage.value =
          error.response?.data?.message ||
          `Erro ao atualizar cliente (HTTP ${error.response?.status ?? 'rede'}).`
      }
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  carregarCliente()
})

onBeforeUnmount(() => {
  if (redirectTimeout) {
    clearTimeout(redirectTimeout)
  }
})

onUnmounted(() => {
  objectUrlKeys.forEach((campo) => {
    const url = imagePreviews[campo]
    if (url) URL.revokeObjectURL(url)
  })
  objectUrlKeys.clear()
})
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-6xl mx-auto p-6">
      <div class="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">Editar cliente</h1>
          <p class="text-sm text-gray-500">
            Atualize as informações do cliente abaixo.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          class="cursor-pointer"
          @click="router.push('/cliente')"
        >
          Voltar para clientes
        </Button>
      </div>

      <div v-if="isLoading" class="py-12 text-center text-sm text-gray-500">
        Carregando dados do cliente...
      </div>

      <Alert v-else-if="loadErrorMessage" variant="destructive">
        <AlertTitle>Erro ao carregar</AlertTitle>
        <AlertDescription>{{ loadErrorMessage }}</AlertDescription>
      </Alert>

      <template v-else>
        <!-- Abas -->
        <div class="flex flex-wrap border-b mb-6 gap-2">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            :disabled="!podeAcessarAba(tab.id)"
            @click="selecionarAba(tab.id)"
            class="px-5 py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            :class="activeTab === tab.id
              ? 'border-primary text-primary'
              : 'border-transparent text-gray-500 hover:text-gray-900'"
          >
            {{ tab.label }}
          </button>
        </div>

        <form @submit.prevent="atualizarCliente">
          <!-- DADOS PESSOAIS -->
          <div v-if="activeTab === 'pessoais'" class="space-y-8">
            <div class="rounded-lg border p-5">
              <h2 class="text-lg font-semibold mb-4">
                Informações pessoais
              </h2>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div v-for="campo in camposPessoais" :key="campo.name">
                  <label class="block text-sm font-medium mb-1">
                    {{ campo.label }}
                    <span v-if="campo.required" class="text-red-500">*</span>
                  </label>

                  <input
                    v-model="form[campo.name]"
                    :type="campo.type || 'text'"
                    :required="campo.required || false"
                    @input="stepErrorMessage = ''"
                    class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label class="block text-sm font-medium mb-1">
                    Status
                  </label>
                  <select
                    v-model="form.status"
                    class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="inativo">Inativo</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- INFORMAÇÕES DOS PAIS -->
            <div class="rounded-lg bg-white border p-5">
              <h2 class="text-lg font-semibold mb-4">
                Informações dos pais
              </h2>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div v-for="campo in camposPais" :key="campo.name">
                  <label class="block text-sm font-medium mb-1">
                    {{ campo.label }}
                  </label>

                  <input
                    v-model="form[campo.name]"
                    :type="campo.type || 'text'"
                    @input="stepErrorMessage = ''"
                    class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            <!-- REFERÊNCIAS -->
            <div class="rounded-lg bg-white border p-5">
              <h2 class="text-lg font-semibold mb-4">
                Referências
              </h2>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div v-for="campo in camposReferencias" :key="campo.name">
                  <label class="block text-sm font-medium mb-1">
                    {{ campo.label }}
                  </label>

                  <input
                    v-model="form[campo.name]"
                    :type="campo.type || 'text'"
                    @input="stepErrorMessage = ''"
                    class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- DOCUMENTAÇÃO -->
          <div v-if="activeTab === 'documentacao'">
            <h2 class="text-lg font-semibold mb-2">
              Documentação do cliente
            </h2>

            <p class="text-sm text-gray-500 mb-6">
              Envie novos arquivos apenas se quiser substituir os documentos atuais.
            </p>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                v-for="campo in camposDocumentos"
                :key="campo.name"
                class="border rounded-lg p-5 flex flex-col gap-3"
              >
                <div class="flex items-center justify-between gap-2">
                  <label class="block text-sm font-medium">
                    {{ campo.label }}
                  </label>

                  <button
                    v-if="files[campo.name]"
                    type="button"
                    @click="removerArquivo(campo.name)"
                    class="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Desfazer troca
                  </button>
                </div>

                <input
                  :ref="el => { fileInputs[campo.name] = el as HTMLInputElement | null }"
                  type="file"
                  accept="image/*,.pdf"
                  @change="selecionarArquivo($event, campo.name)"
                  class="w-full text-sm cursor-pointer"
                />

                <div
                  v-if="files[campo.name] && imagePreviews[campo.name]"
                  class="mt-1 rounded-md border bg-gray-50 p-2"
                >
                  <img
                    :src="imagePreviews[campo.name]!"
                    :alt="`Preview de ${campo.label}`"
                    class="h-44 w-full object-contain rounded"
                  />
                </div>

                <div
                  v-else-if="files[campo.name]"
                  class="mt-1 rounded-md border bg-gray-50 px-3 py-2 text-xs text-gray-700"
                >
                  Novo PDF selecionado (sem prévia visual).
                </div>

                <div
                  v-else-if="existingDocuments[campo.name]"
                  class="mt-1 rounded-md border bg-gray-50 p-2"
                >
                  <div v-if="isPdfUrl(existingDocuments[campo.name])" class="px-2 py-2 text-xs text-gray-700">
                    Documento PDF atual:
                    <a
                      :href="existingDocuments[campo.name]!"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-primary underline ml-1"
                    >
                      Abrir arquivo
                    </a>
                  </div>
                  <img
                    v-else
                    :src="existingDocuments[campo.name]!"
                    :alt="`Documento atual: ${campo.label}`"
                    class="h-44 w-full object-contain rounded"
                  />
                </div>

                <p
                  v-if="files[campo.name]"
                  class="text-xs text-green-600 break-all"
                >
                  Novo arquivo: {{ files[campo.name]?.name }}
                </p>
                <p
                  v-else-if="existingDocuments[campo.name]"
                  class="text-xs text-gray-500"
                >
                  Mantendo documento cadastrado.
                </p>
              </div>
            </div>
          </div>

          <!-- DADOS PROFISSIONAIS -->
          <div v-if="activeTab === 'profissionais'">
            <div class="rounded-lg bg-white border p-5">

            <h2 class="text-lg font-semibold mb-4">
              Informações profissionais
            </h2>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div
                v-for="campo in camposProfissionais"
                :key="campo.name"
              >
                <label class="block text-sm font-medium mb-1">
                  {{ campo.label }}
                </label>

                <input
                  v-model="form[campo.name]"
                  :type="campo.type || 'text'"
                  class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div class="mt-5">
              <label class="block text-sm font-medium mb-1">
                Observações gerais
              </label>

              <textarea
                v-model="form.observacoes_gerais"
                rows="4"
                class="w-full rounded-md border p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            </div>

          </div>

          <!-- ALERTAS -->
          <div class="mt-6 flex flex-col gap-3">
            <Alert v-if="stepErrorMessage" variant="warning">
              <AlertTitle>Atenção</AlertTitle>
              <AlertDescription>{{ stepErrorMessage }}</AlertDescription>
            </Alert>

            <Alert v-if="successMessage" variant="success">
              <AlertTitle>Sucesso</AlertTitle>
              <AlertDescription>
                {{ successMessage }} Redirecionando para /cliente...
              </AlertDescription>
            </Alert>

            <Alert v-if="errorMessage" variant="destructive">
              <AlertTitle>Erro ao atualizar</AlertTitle>
              <AlertDescription>{{ errorMessage }}</AlertDescription>
            </Alert>
          </div>

          <!-- BOTÕES -->
          <div class="flex justify-between mt-8 pt-5 border-t">
            <Button
              v-if="activeTab !== 'pessoais'"
              type="button"
              variant="outline"
              class="cursor-pointer"
              @click="abaAnterior"
            >
              Voltar
            </Button>

            <div v-else />

            <Button
              v-if="activeTab !== 'profissionais'"
              type="button"
              class="cursor-pointer"
              @click="proximaAba"
            >
              Próximo
            </Button>

            <Button
              v-else
              type="submit"
              class="cursor-pointer"
              :disabled="isSubmitting"
            >
              {{ isSubmitting ? 'Salvando...' : 'Salvar alterações' }}
            </Button>
          </div>
        </form>
      </template>
    </div>
  </AdminLayout>
</template>