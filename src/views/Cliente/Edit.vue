<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTheme } from '@/composables/useTheme' // ajusta o caminho se necessário
import AdminLayout from '@/components/layout/AdminLayout.vue'

interface Localizacao {
  nome: string
  link_maps: string
}

type DocumentoKey = 'comprovante_residencia' | 'selfie' | 'rg_frente' | 'rg_verso'

interface DocumentoConfig {
  key: DocumentoKey
  urlKey: `${DocumentoKey}_url`
  label: string
  accept: string
  hint: string
}

const props = defineProps<{
  id?: string | number
}>()

const router = useRouter()
const currentRoute = useRoute()
const { theme, isDarkMode } = useTheme()

const clienteId = computed(() => {
  const fromProp = props.id !== undefined && props.id !== null ? String(props.id).trim() : ''
  if (fromProp) return fromProp

  const fromQuery = currentRoute.query.id
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery.trim()

  const fromParam = currentRoute.params.id
  if (typeof fromParam === 'string' && fromParam.trim()) return fromParam.trim()

  return ''
})

const isLoading = ref(true)
const isSubmitting = ref(false)
const isSearchingCep = ref(false)
const loadErrorMessage = ref('')
const successMessage = ref('')
const errorMessage = ref('')
let redirectTimeout: ReturnType<typeof setTimeout> | null = null

const form = reactive({
  status: 'ativo',

  // Dados Pessoais
  nome_completo: '',
  tipo_documento: 'CPF',
  cpf: '',
  empresa_razao_social: '',
  cnpj_empresa: '',
  inscricao_estadual: '',
  cep_empresa: '',
  telefone_empresa: '',
  email_empresa: '',
  endereco_empresa: '',
  convenio: '',

  // Contatos (1..5)
  telefone_1_ddi: '+55',
  telefone_1: '',
  telefone_1_quem: '',

  telefone_2_ddi: '+55',
  telefone_2: '',
  telefone_2_quem: '',

  telefone_3_ddi: '+55',
  telefone_3: '',
  telefone_3_quem: '',

  telefone_4_ddi: '+55',
  telefone_4: '',
  telefone_4_quem: '',

  telefone_5_ddi: '+55',
  telefone_5: '',
  telefone_5_quem: '',

  // Endereço
  cep: '',
  estado: '',
  cidade: '',
  endereco: '',

  // Localizações (3 obrigatórias, até 5)
  localizacoes: [
    { nome: '', link_maps: '' },
    { nome: '', link_maps: '' },
    { nome: '', link_maps: '' },
    { nome: '', link_maps: '' },
    { nome: '', link_maps: '' },
  ] as Localizacao[],
})

// Documentos / Imagens
const documentosConfig: DocumentoConfig[] = [
  {
    key: 'comprovante_residencia',
    urlKey: 'comprovante_residencia_url',
    label: 'Comprovante de Residência',
    accept: 'image/jpeg,image/jpg,image/png,image/webp',
    hint: 'JPG, PNG ou WEBP (máx. 5 MB)',
  },
  {
    key: 'selfie',
    urlKey: 'selfie_url',
    label: 'Selfie',
    accept: 'image/jpeg,image/jpg,image/png,image/webp',
    hint: 'JPG, PNG ou WEBP (máx. 5 MB)',
  },
  {
    key: 'rg_frente',
    urlKey: 'rg_frente_url',
    label: 'RG - Frente',
    accept: 'image/jpeg,image/jpg,image/png,image/webp',
    hint: 'JPG, PNG ou WEBP (máx. 5 MB)',
  },
  {
    key: 'rg_verso',
    urlKey: 'rg_verso_url',
    label: 'RG - Verso',
    accept: 'image/jpeg,image/jpg,image/png,image/webp',
    hint: 'JPG, PNG ou WEBP (máx. 5 MB)',
  },
]

const documentos = reactive<Record<DocumentoKey, File | null>>({
  comprovante_residencia: null,
  selfie: null,
  rg_frente: null,
  rg_verso: null,
})

const previews = reactive<Record<DocumentoKey, string | null>>({
  comprovante_residencia: null,
  selfie: null,
  rg_frente: null,
  rg_verso: null,
})

const imagensAtuais = reactive<Record<DocumentoKey, string | null>>({
  comprovante_residencia: null,
  selfie: null,
  rg_frente: null,
  rg_verso: null,
})

const fileInputRefs = reactive<Partial<Record<DocumentoKey, HTMLInputElement | null>>>({})

const statusOptions = [
  { value: 'ativo', label: 'Ativo' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'bloqueado', label: 'Bloqueado' },
]

const tipoDocumentoOptions = [
  { value: 'CPF', label: 'CPF' },
  { value: 'CNPJ', label: 'CNPJ' },
]

const ddiOptions = [
  { value: '+55', label: '🇧🇷 Brasil (+55)' },
  { value: '+1', label: '🇺🇸 EUA (+1)' },
  { value: '+351', label: '🇵🇹 Portugal (+351)' },
  { value: '+595', label: '🇵🇾 Paraguai (+595)' },
  { value: '+591', label: '🇧🇴 Bolívia (+591)' },
]

// ===================== MÁSCARAS =====================
function somenteDigitos(valor: string): string {
  return String(valor || '').replace(/\D/g, '')
}

function maskCpf(valor: string): string {
  const v = somenteDigitos(valor).slice(0, 11)
  return v
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function maskCnpj(valor: string): string {
  const v = somenteDigitos(valor).slice(0, 14)
  return v
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

function maskDocumento(valor: string, tipo: string): string {
  return tipo === 'CNPJ' ? maskCnpj(valor) : maskCpf(valor)
}

function maskCep(valor: string): string {
  const v = somenteDigitos(valor).slice(0, 8)
  return v.replace(/(\d{5})(\d)/, '$1-$2')
}

function maskTelefone(valor: string): string {
  const v = somenteDigitos(valor).slice(0, 11)
  if (v.length <= 10) {
    return v
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
  }
  return v
    .replace(/^(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
}

function maskUf(valor: string): string {
  return String(valor || '')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase()
}

function onTipoDocumentoChange() {
  form.cpf = maskDocumento(form.cpf, form.tipo_documento)
}
// ====================================================

// ===================== IMAGENS ======================
function setFileInputRef(key: DocumentoKey, el: unknown) {
  fileInputRefs[key] = el as HTMLInputElement | null
}

function onDocumentoChange(key: DocumentoKey, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  errorMessage.value = ''

  if (!file) {
    removerNovaImagem(key)
    return
  }

  const tiposPermitidos = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
  if (!tiposPermitidos.includes(file.type)) {
    errorMessage.value = 'Formato inválido. Envie uma imagem JPG, PNG ou WEBP.'
    input.value = ''
    return
  }

  const maxBytes = 5 * 1024 * 1024
  if (file.size > maxBytes) {
    errorMessage.value = 'A imagem deve ter no máximo 5 MB.'
    input.value = ''
    return
  }

  if (previews[key]) {
    URL.revokeObjectURL(previews[key]!)
  }

  documentos[key] = file
  previews[key] = URL.createObjectURL(file)
}

function removerNovaImagem(key: DocumentoKey) {
  if (previews[key]) {
    URL.revokeObjectURL(previews[key]!)
    previews[key] = null
  }
  documentos[key] = null

  const input = fileInputRefs[key]
  if (input) {
    input.value = ''
  }
}

function imagemParaExibir(key: DocumentoKey): string | null {
  return previews[key] || imagensAtuais[key]
}
// ====================================================

function normalizarLocalizacoes(raw: unknown): Localizacao[] {
  const base: Localizacao[] = Array.from({ length: 5 }, () => ({ nome: '', link_maps: '' }))

  if (!Array.isArray(raw)) return base

  raw.slice(0, 5).forEach((item, index) => {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>
      base[index] = {
        nome: obj.nome ? String(obj.nome) : '',
        link_maps: obj.link_maps ? String(obj.link_maps) : '',
      }
    }
  })

  return base
}

function preencherCliente(payload: Record<string, unknown>) {
  form.status = typeof payload.status === 'string' && payload.status.trim() ? payload.status : 'ativo'

  // Dados Pessoais
  form.nome_completo = payload.nome_completo ? String(payload.nome_completo) : ''
  form.tipo_documento = payload.tipo_documento ? String(payload.tipo_documento) : 'CPF'
  form.cpf = payload.cpf ? maskDocumento(String(payload.cpf), form.tipo_documento) : ''
  form.empresa_razao_social = payload.empresa_razao_social ? String(payload.empresa_razao_social) : ''
  form.cnpj_empresa = payload.cnpj_empresa ? maskCnpj(String(payload.cnpj_empresa)) : ''
  form.inscricao_estadual = payload.inscricao_estadual ? String(payload.inscricao_estadual) : ''
  form.cep_empresa = payload.cep_empresa ? maskCep(String(payload.cep_empresa)) : ''
  form.telefone_empresa = payload.telefone_empresa ? maskTelefone(String(payload.telefone_empresa)) : ''
  form.email_empresa = payload.email_empresa ? String(payload.email_empresa) : ''
  form.endereco_empresa = payload.endereco_empresa ? String(payload.endereco_empresa) : ''
  form.convenio = payload.convenio ? String(payload.convenio) : ''

  // Contatos
  for (let i = 1; i <= 5; i++) {
    const keyDdi = `telefone_${i}_ddi` as keyof typeof form
    const keyTel = `telefone_${i}` as keyof typeof form
    const keyQuem = `telefone_${i}_quem` as keyof typeof form

    ;(form[keyDdi] as string) = payload[keyDdi] ? String(payload[keyDdi]) : '+55'
    ;(form[keyTel] as string) = payload[keyTel] ? maskTelefone(String(payload[keyTel])) : ''
    ;(form[keyQuem] as string) = payload[keyQuem] ? String(payload[keyQuem]) : ''
  }

  // Endereço
  form.cep = payload.cep ? maskCep(String(payload.cep)) : ''
  form.estado = payload.estado ? maskUf(String(payload.estado)) : ''
  form.cidade = payload.cidade ? String(payload.cidade) : ''
  form.endereco = payload.endereco ? String(payload.endereco) : ''

  // Localizações
  form.localizacoes = normalizarLocalizacoes(payload.localizacoes)

  // Imagens atuais
  documentosConfig.forEach((doc) => {
    const url = payload[doc.urlKey]
    imagensAtuais[doc.key] = typeof url === 'string' && url.trim() ? url : null
    removerNovaImagem(doc.key)
  })
}

async function buscarCep() {
  const cepLimpo = somenteDigitos(form.cep)
  if (cepLimpo.length !== 8) {
    errorMessage.value = 'Informe um CEP válido com 8 dígitos.'
    return
  }

  isSearchingCep.value = true
  errorMessage.value = ''

  try {
    const resp = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`)
    const data = await resp.json()

    if (data?.erro) {
      errorMessage.value = 'CEP não encontrado.'
      return
    }

    form.estado = maskUf(data.uf || form.estado)
    form.cidade = data.localidade || form.cidade
    const partes = [data.logradouro, data.bairro].filter(Boolean)
    if (partes.length) {
      form.endereco = partes.join(', ')
    }
  } catch {
    errorMessage.value = 'Não foi possível consultar o CEP.'
  } finally {
    isSearchingCep.value = false
  }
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

function appendIfPresent(fd: FormData, key: string, value: string | null) {
  if (value !== null && value !== '') {
    fd.append(key, value)
  }
}

function montarFormData(): FormData {
  const fd = new FormData()

  // Necessário para o Laravel interpretar PUT com multipart/form-data
  fd.append('_method', 'PUT')

  fd.append('status', form.status || 'ativo')
  fd.append('nome_completo', form.nome_completo.trim())
  fd.append('tipo_documento', form.tipo_documento || 'CPF')
  fd.append('cpf', somenteDigitos(form.cpf))

  appendIfPresent(fd, 'empresa_razao_social', form.empresa_razao_social.trim() || null)
  appendIfPresent(fd, 'cnpj_empresa', somenteDigitos(form.cnpj_empresa) || null)
  appendIfPresent(fd, 'inscricao_estadual', form.inscricao_estadual.trim() || null)
  appendIfPresent(fd, 'cep_empresa', somenteDigitos(form.cep_empresa) || null)
  appendIfPresent(fd, 'telefone_empresa', somenteDigitos(form.telefone_empresa) || null)
  appendIfPresent(fd, 'email_empresa', form.email_empresa.trim() || null)
  appendIfPresent(fd, 'endereco_empresa', form.endereco_empresa.trim() || null)
  appendIfPresent(fd, 'convenio', form.convenio.trim() || null)

  for (let i = 1; i <= 5; i++) {
    const ddi = (form as any)[`telefone_${i}_ddi`] || '+55'
    const tel = somenteDigitos((form as any)[`telefone_${i}`])
    const quem = String((form as any)[`telefone_${i}_quem`] || '').trim()

    if (i <= 3) {
      fd.append(`telefone_${i}_ddi`, ddi)
      fd.append(`telefone_${i}`, tel)
      appendIfPresent(fd, `telefone_${i}_quem`, quem || null)
    } else if (tel) {
      fd.append(`telefone_${i}_ddi`, ddi)
      fd.append(`telefone_${i}`, tel)
      appendIfPresent(fd, `telefone_${i}_quem`, quem || null)
    }
  }

  appendIfPresent(fd, 'cep', somenteDigitos(form.cep) || null)
  appendIfPresent(fd, 'estado', maskUf(form.estado) || null)
  appendIfPresent(fd, 'cidade', form.cidade.trim() || null)
  appendIfPresent(fd, 'endereco', form.endereco.trim() || null)

  const localizacoes = form.localizacoes
    .map((loc) => ({
      nome: loc.nome.trim(),
      link_maps: loc.link_maps.trim(),
    }))
    .filter((loc, index) => index < 3 || loc.nome !== '' || loc.link_maps !== '')

  localizacoes.forEach((loc, index) => {
    fd.append(`localizacoes[${index}][nome]`, loc.nome)
    fd.append(`localizacoes[${index}][link_maps]`, loc.link_maps)
  })

  documentosConfig.forEach((doc) => {
    const file = documentos[doc.key]
    if (file) {
      fd.append(doc.key, file)
    }
  })

  return fd
}

async function atualizarCliente() {
  isSubmitting.value = true
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const payload = montarFormData()
    const { data } = await api.post(`/clientes/${clienteId.value}`, payload, {
      timeout: 30000,
    })

    successMessage.value = data?.message || 'Cliente atualizado com sucesso!'

    if (redirectTimeout) clearTimeout(redirectTimeout)
    redirectTimeout = setTimeout(() => {
      router.push('/cliente')
    }, 1200)
  } catch (error) {
    if (isAxiosError(error)) {
      const validationErrors = error.response?.data?.errors
      if (validationErrors && typeof validationErrors === 'object') {
        errorMessage.value = Object.values(validationErrors).flat().join(' ')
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
  if (redirectTimeout) clearTimeout(redirectTimeout)
  documentosConfig.forEach((doc) => {
    if (previews[doc.key]) {
      URL.revokeObjectURL(previews[doc.key]!)
    }
  })
})
</script>

<template>
  <AdminLayout>
    <div
      :data-theme="theme"
      :data-dark="isDarkMode ? 'true' : 'false'"
      class="mx-auto w-full max-w-6xl space-y-6 p-6 text-slate-900 dark:text-slate-100"
    >
      <!-- Cabeçalho -->
      <Card size="sm" class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardContent class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Editar <span class="text-blue-600 dark:text-blue-400">cliente</span>
            </h1>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Atualize as informações do cliente abaixo.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="cursor-pointer rounded-xl border-none bg-slate-50 text-slate-700 shadow-xs hover:bg-slate-100 hover:shadow-sm dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              @click="router.push('/cliente')"
            >
              Voltar para clientes
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card
        v-if="isLoading"
        size="sm"
        class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900"
      >
        <CardContent class="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Carregando dados do cliente...
        </CardContent>
      </Card>

      <Alert v-else-if="loadErrorMessage" variant="destructive">
        <AlertTitle>Erro ao carregar</AlertTitle>
        <AlertDescription>{{ loadErrorMessage }}</AlertDescription>
      </Alert>

      <form v-else class="space-y-6" @submit.prevent="atualizarCliente">
        <!-- DADOS PESSOAIS -->
        <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent class="space-y-5">
            <div class="flex items-center justify-between gap-4">
              <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Dados Pessoais
              </h2>
              <Select v-model="form.status">
                <SelectTrigger class="h-9 w-40 cursor-pointer border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
                  <SelectGroup>
                    <SelectItem
                      v-for="item in statusOptions"
                      :key="item.value"
                      :value="item.value"
                    >
                      {{ item.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Nome Completo <span class="text-red-500">*</span>
                </label>
                <Input
                  v-model="form.nome_completo"
                  type="text"
                  required
                  placeholder="Nome do cliente"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Tipo de Documento
                </label>
                <Select
                  v-model="form.tipo_documento"
                  @update:model-value="onTipoDocumentoChange"
                >
                  <SelectTrigger class="h-10 w-full cursor-pointer border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
                    <SelectGroup>
                      <SelectItem
                        v-for="doc in tipoDocumentoOptions"
                        :key="doc.value"
                        :value="doc.value"
                      >
                        {{ doc.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {{ form.tipo_documento === 'CNPJ' ? 'CNPJ' : 'CPF' }} <span class="text-red-500">*</span>
                </label>
                <Input
                  v-model="form.cpf"
                  type="text"
                  required
                  :maxlength="form.tipo_documento === 'CNPJ' ? 18 : 14"
                  :placeholder="form.tipo_documento === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                  @input="form.cpf = maskDocumento(form.cpf, form.tipo_documento)"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Empresa (Razão Social)
                </label>
                <Input
                  v-model="form.empresa_razao_social"
                  type="text"
                  placeholder="Nome da empresa (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  CNPJ da Empresa
                </label>
                <Input
                  v-model="form.cnpj_empresa"
                  type="text"
                  maxlength="18"
                  placeholder="00.000.000/0000-00 (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                  @input="form.cnpj_empresa = maskCnpj(form.cnpj_empresa)"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Inscrição Estadual
                </label>
                <Input
                  v-model="form.inscricao_estadual"
                  type="text"
                  placeholder="Inscrição estadual (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  CEP da Empresa
                </label>
                <Input
                  v-model="form.cep_empresa"
                  type="text"
                  maxlength="9"
                  placeholder="00000-000 (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                  @input="form.cep_empresa = maskCep(form.cep_empresa)"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Telefone da Empresa
                </label>
                <Input
                  v-model="form.telefone_empresa"
                  type="text"
                  maxlength="15"
                  placeholder="(00) 00000-0000 (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                  @input="form.telefone_empresa = maskTelefone(form.telefone_empresa)"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Email da Empresa
                </label>
                <Input
                  v-model="form.email_empresa"
                  type="email"
                  placeholder="email@empresa.com (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>

              <div class="md:col-span-2">
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Endereço da Empresa
                </label>
                <Input
                  v-model="form.endereco_empresa"
                  type="text"
                  placeholder="Endereço completo da empresa (opcional)"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- CONTATOS -->
        <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent class="space-y-4">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Contatos (3 obrigatórios)
            </h2>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card
                v-for="n in 5"
                :key="`tel-${n}`"
                size="sm"
                class="rounded-xl border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <CardContent class="space-y-3">
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Telefone {{ n }} <span v-if="n <= 3" class="text-red-500">*</span>
                  </label>

                  <Select v-model="(form as any)[`telefone_${n}_ddi`]">
                    <SelectTrigger class="h-10 w-full cursor-pointer border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100">
                      <SelectValue placeholder="DDI" />
                    </SelectTrigger>
                    <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
                      <SelectGroup>
                        <SelectItem
                          v-for="ddi in ddiOptions"
                          :key="ddi.value"
                          :value="ddi.value"
                        >
                          {{ ddi.label }}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  <Input
                    v-model="(form as any)[`telefone_${n}`]"
                    type="text"
                    maxlength="15"
                    :required="n <= 3"
                    placeholder="(00) 00000-0000"
                    class="border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                    @input="(form as any)[`telefone_${n}`] = maskTelefone((form as any)[`telefone_${n}`])"
                  />

                  <Input
                    v-model="(form as any)[`telefone_${n}_quem`]"
                    type="text"
                    placeholder="Quem é esse contato?"
                    class="border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  />
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        <!-- ENDEREÇO -->
        <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent class="space-y-5">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Endereço
            </h2>

            <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  CEP
                </label>
                <div class="flex gap-2">
                  <Input
                    v-model="form.cep"
                    type="text"
                    maxlength="9"
                    placeholder="00000-000"
                    class="flex-1 border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                    @input="form.cep = maskCep(form.cep)"
                  />
                  <Button
                    type="button"
                    variant="default"
                    class="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700"
                    :disabled="isSearchingCep"
                    @click="buscarCep"
                  >
                    {{ isSearchingCep ? 'Buscando...' : 'Buscar' }}
                  </Button>
                </div>
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Estado
                </label>
                <Input
                  v-model="form.estado"
                  type="text"
                  maxlength="2"
                  placeholder="UF"
                  class="border-none bg-slate-50 uppercase shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                  @input="form.estado = maskUf(form.estado)"
                />
              </div>

              <div>
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Cidade
                </label>
                <Input
                  v-model="form.cidade"
                  type="text"
                  placeholder="Nome da cidade"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>

              <div class="md:col-span-2">
                <label class="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Endereço Completo
                </label>
                <Input
                  v-model="form.endereco"
                  type="text"
                  placeholder="Rua, número, bairro, complemento"
                  class="border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- LOCALIZAÇÕES -->
        <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent class="space-y-4">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Localizações (3 obrigatórias)
            </h2>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card
                v-for="(loc, idx) in form.localizacoes"
                :key="`loc-${idx}`"
                size="sm"
                class="rounded-xl border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <CardContent class="space-y-3">
                  <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Localização {{ idx + 1 }} <span v-if="idx < 3" class="text-red-500">*</span>
                  </label>

                  <Input
                    v-model="loc.nome"
                    type="text"
                    :required="idx < 3"
                    placeholder="Nome do local"
                    class="border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  />

                  <Input
                    v-model="loc.link_maps"
                    type="url"
                    :required="idx < 3"
                    placeholder="Link do Google Maps"
                    class="border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  />
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        <!-- DOCUMENTOS / IMAGENS -->
        <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
          <CardContent class="space-y-4">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Documentos / Imagens
            </h2>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card
                v-for="doc in documentosConfig"
                :key="doc.key"
                size="sm"
                class="rounded-xl border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <CardContent class="space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <label class="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {{ doc.label }}
                    </label>
                    <Button
                      v-if="documentos[doc.key]"
                      type="button"
                      variant="ghost"
                      size="sm"
                      class="h-7 cursor-pointer px-2 text-xs text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                      @click="removerNovaImagem(doc.key)"
                    >
                      Desfazer troca
                    </Button>
                  </div>

                  <input
                    :ref="(el) => setFileInputRef(doc.key, el)"
                    type="file"
                    :accept="doc.accept"
                    class="block w-full cursor-pointer rounded-lg bg-white px-3 py-2 text-sm text-slate-700 shadow-xs file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:file:bg-slate-700 dark:file:text-slate-100"
                    @change="onDocumentoChange(doc.key, $event)"
                  />

                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    {{ doc.hint }}
                    <span v-if="!documentos[doc.key] && imagensAtuais[doc.key]">
                      — deixe vazio para manter a imagem atual.
                    </span>
                  </p>

                  <div
                    v-if="imagemParaExibir(doc.key)"
                    class="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                  >
                    <img
                      :src="imagemParaExibir(doc.key)!"
                      :alt="`Imagem de ${doc.label}`"
                      class="h-44 w-full object-cover"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        <!-- ALERTAS -->
        <div class="flex flex-col gap-3">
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

        <!-- AÇÕES -->
        <div class="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button type="submit" class="cursor-pointer" :disabled="isSubmitting">
            {{ isSubmitting ? 'Salvando...' : 'Salvar alterações' }}
          </Button>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>