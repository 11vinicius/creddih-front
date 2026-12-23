<script setup lang="ts">
import { computed, onBeforeUnmount, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

type TabId = 'pessoais' | 'documentacao' | 'profissionais'

interface CampoForm {
  name: string
  label: string
  type?: string
  required?: boolean
}

const props = withDefaults(
  defineProps<{
    submitUrl?: string
    publicMode?: boolean
    redirectTo?: string
  }>(),
  {
    submitUrl: '/clientes',
    publicMode: false,
    redirectTo: '/cliente',
  }
)

const emit = defineEmits<{
  (e: 'success', data: unknown): void
}>()

const router = useRouter()

const activeTab = ref<TabId>('pessoais')
const isSubmitting = ref(false)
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
  { name: 'selfie_cliente', label: 'Selfie do cliente', required: true },
  { name: 'documento_frente', label: 'Documento - Frente', required: true },
  { name: 'documento_verso', label: 'Documento - Verso', required: true },
  { name: 'comprovante_endereco', label: 'Comprovante de endereço', required: true },
  { name: 'documento_adicional', label: 'Documento adicional', required: false },
]

const submitLabel = computed(() =>
  props.publicMode ? 'Enviar cadastro' : 'Salvar cliente'
)

function limparPreview(campo: string) {
  const previewUrl = imagePreviews[campo]
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl)
    imagePreviews[campo] = null
  }
}

function removerArquivo(campo: string) {
  files[campo] = null
  limparPreview(campo)
  const input = fileInputs[campo]
  if (input) input.value = ''
}

function selecionarArquivo(event: Event, campo: string) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0] ?? null
  limparPreview(campo)
  files[campo] = file
  if (file && file.type.startsWith('image/')) {
    imagePreviews[campo] = URL.createObjectURL(file)
  }
  stepErrorMessage.value = ''
}

function validarAba(tabId: TabId): string | null {
  if (tabId === 'pessoais' && !form.nome_completo.trim()) {
    return 'Preencha o nome completo antes de avançar.'
  }
  if (tabId === 'documentacao') {
    const faltando = camposDocumentos
      .filter(doc => doc.required && !files[doc.name])
      .map(doc => doc.label)
    if (faltando.length > 0) {
      return `Anexe os documentos obrigatórios antes de avançar: ${faltando.join(', ')}.`
    }
  }
  return null
}

function podeAcessarAba(targetTab: TabId): boolean {
  const currentIndex = tabs.findIndex(tab => tab.id === activeTab.value)
  const targetIndex = tabs.findIndex(tab => tab.id === targetTab)
  if (targetIndex <= currentIndex) return true
  for (let i = 0; i < targetIndex; i++) {
    if (validarAba(tabs[i].id) !== null) return false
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
  if (index < tabs.length - 1) activeTab.value = tabs[index + 1].id
}

function abaAnterior() {
  stepErrorMessage.value = ''
  const index = tabs.findIndex(tab => tab.id === activeTab.value)
  if (index > 0) activeTab.value = tabs[index - 1].id
}

function resetarFormulario() {
  Object.keys(form).forEach((key) => {
    form[key] = key === 'status' ? 'ativo' : ''
  })
  Object.keys(files).forEach((key) => removerArquivo(key))
  activeTab.value = 'pessoais'
}

async function salvarCliente() {
  const erroPessoais = validarAba('pessoais')
  if (erroPessoais) {
    activeTab.value = 'pessoais'
    stepErrorMessage.value = erroPessoais
    return
  }
  const erroDocs = validarAba('documentacao')
  if (erroDocs) {
    activeTab.value = 'documentacao'
    stepErrorMessage.value = erroDocs
    return
  }

  stepErrorMessage.value = ''
  isSubmitting.value = true
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const formData = new FormData()
    Object.entries(form).forEach(([key, value]) => {
      const trimmed = value.trim()
      if (trimmed !== '') formData.append(key, trimmed)
    })
    if (!formData.has('status')) formData.append('status', form.status || 'ativo')

    Object.entries(files).forEach(([key, file]) => {
      if (file) formData.append(key, file, file.name)
    })

    const { data } = await api.post(props.submitUrl, formData, {
      timeout: 30000,
      transformRequest: [(payload) => payload],
      headers: { 'Content-Type': undefined },
    })

    successMessage.value = data?.message || 'Cadastro salvo com sucesso!'
    resetarFormulario()
    emit('success', data)

    if (!props.publicMode && props.redirectTo) {
      if (redirectTimeout) clearTimeout(redirectTimeout)
      redirectTimeout = setTimeout(() => router.push(props.redirectTo!), 1200)
    }
  } catch (error) {
    if (isAxiosError(error)) {
      const validationErrors = error.response?.data?.errors
      errorMessage.value =
        validationErrors && typeof validationErrors === 'object'
          ? Object.values(validationErrors).flat().join(' ')
          : error.response?.data?.message ||
            `Erro ao salvar cadastro (HTTP ${error.response?.status ?? 'rede'}).`
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isSubmitting.value = false
  }
}

onBeforeUnmount(() => {
  if (redirectTimeout) clearTimeout(redirectTimeout)
})

onUnmounted(() => {
  Object.keys(imagePreviews).forEach(campo => limparPreview(campo))
})
</script>

<template>
  <div>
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

    <form @submit.prevent="salvarCliente">
      <!-- DADOS PESSOAIS -->
      <div v-if="activeTab === 'pessoais'" class="space-y-8">
        <div class="rounded-lg border bg-white p-5">
          <h2 class="text-lg font-semibold mb-4">Informações pessoais</h2>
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

            <div v-if="!publicMode">
              <label class="block text-sm font-medium mb-1">Status</label>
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
        <div class="rounded-lg border bg-white p-5">
          <h2 class="text-lg font-semibold mb-4">Informações dos pais</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div v-for="campo in camposPais" :key="campo.name">
              <label class="block text-sm font-medium mb-1">{{ campo.label }}</label>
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
        <div class="rounded-lg border bg-white p-5">
          <h2 class="text-lg font-semibold mb-4">Referências</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div v-for="campo in camposReferencias" :key="campo.name">
              <label class="block text-sm font-medium mb-1">{{ campo.label }}</label>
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
  <h2 class="text-lg font-semibold mb-2">Documentação do cliente</h2>
  <p class="text-sm text-gray-500 mb-6">
    Anexe os documentos solicitados. Itens com <span class="text-red-500">*</span> são obrigatórios para avançar.
  </p>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div
        v-for="campo in camposDocumentos"
        :key="campo.name"
        class="border rounded-lg p-5 flex flex-col gap-3"
      >
        <div class="flex items-center justify-between gap-2">
          <label :for="`file-${campo.name}`" class="block text-sm font-medium cursor-pointer">
            {{ campo.label }}
            <span v-if="campo.required" class="text-red-500">*</span>
          </label>
          <button
            v-if="files[campo.name]"
            type="button"
            @click="removerArquivo(campo.name)"
            class="text-xs text-red-600 hover:underline cursor-pointer"
          >
            Remover
          </button>
        </div>

        <input
          :id="`file-${campo.name}`"
          :ref="el => { fileInputs[campo.name] = el as HTMLInputElement | null }"
          type="file"
          accept="image/*,.pdf"
          @change="selecionarArquivo($event, campo.name)"
          class="w-full text-sm cursor-pointer file:cursor-pointer"
        />

        <div v-if="imagePreviews[campo.name]" class="mt-1 rounded-md border bg-gray-50 p-2">
          <img
            :src="imagePreviews[campo.name]!"
            :alt="`Preview de ${campo.label}`"
            class="h-44 w-full object-contain rounded"
          />
        </div>
        <div v-else-if="files[campo.name]" class="mt-1 rounded-md border bg-gray-50 px-3 py-2 text-xs text-gray-700">
          PDF anexado (sem prévia visual).
        </div>
        <p v-if="files[campo.name]" class="text-xs text-green-600 break-all">
          Arquivo selecionado: {{ files[campo.name]?.name }}
        </p>
      </div>
    </div>
  </div>

      <!-- DADOS PROFISSIONAIS -->
      <div v-if="activeTab === 'profissionais'">
        <div class="rounded-lg border bg-white p-5">

          <h2 class="text-lg font-semibold mb-4">Informações profissionais</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div v-for="campo in camposProfissionais" :key="campo.name">
              <label class="block text-sm font-medium mb-1">{{ campo.label }}</label>
              <input
                v-model="form[campo.name]"
                :type="campo.type || 'text'"
                class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <div class="mt-5">
            <label class="block text-sm font-medium mb-1">Observações gerais</label>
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
            {{ successMessage }}
            <span v-if="!publicMode"> Redirecionando para /cliente...</span>
          </AlertDescription>
        </Alert>

        <Alert v-if="errorMessage" variant="destructive">
          <AlertTitle>Erro</AlertTitle>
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
          {{ isSubmitting ? 'Enviando...' : submitLabel }}
        </Button>
      </div>
    </form>
  </div>
</template>