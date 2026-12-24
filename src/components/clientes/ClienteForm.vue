<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

interface Localizacao {
  nome: string
  link_maps: string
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

const isSubmitting = ref(false)
const isSearchingCep = ref(false)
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

const ddiOptions = [
  { value: '+55', label: '🇧🇷 Brasil (+55)' },
  { value: '+1', label: '🇺🇸 EUA (+1)' },
  { value: '+351', label: '🇵🇹 Portugal (+351)' },
  { value: '+595', label: '🇵🇾 Paraguai (+595)' },
  { value: '+591', label: '🇧🇴 Bolívia (+591)' },
]

const submitLabel = computed(() =>
  props.publicMode ? 'Enviar cadastro' : 'Salvar cliente'
)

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

function resetarFormulario() {
  form.status = 'ativo'
  form.nome_completo = ''
  form.tipo_documento = 'CPF'
  form.cpf = ''
  form.empresa_razao_social = ''
  form.cnpj_empresa = ''
  form.inscricao_estadual = ''
  form.cep_empresa = ''
  form.telefone_empresa = ''
  form.email_empresa = ''
  form.endereco_empresa = ''
  form.convenio = ''

  for (let i = 1; i <= 5; i++) {
    ;(form as any)[`telefone_${i}_ddi`] = '+55'
    ;(form as any)[`telefone_${i}`] = ''
    ;(form as any)[`telefone_${i}_quem`] = ''
  }

  form.cep = ''
  form.estado = ''
  form.cidade = ''
  form.endereco = ''
  form.localizacoes = Array.from({ length: 5 }, () => ({ nome: '', link_maps: '' }))
}

function montarPayload() {
  const localizacoes = form.localizacoes
    .map((loc) => ({
      nome: loc.nome.trim(),
      link_maps: loc.link_maps.trim(),
    }))
    .filter((loc, index) => index < 3 || loc.nome !== '' || loc.link_maps !== '')

  return {
    status: form.status || 'ativo',
    nome_completo: form.nome_completo.trim(),
    tipo_documento: form.tipo_documento || 'CPF',
    cpf: somenteDigitos(form.cpf),
    empresa_razao_social: form.empresa_razao_social.trim() || null,
    cnpj_empresa: somenteDigitos(form.cnpj_empresa) || null,
    inscricao_estadual: form.inscricao_estadual.trim() || null,
    cep_empresa: somenteDigitos(form.cep_empresa) || null,
    telefone_empresa: somenteDigitos(form.telefone_empresa) || null,
    email_empresa: form.email_empresa.trim() || null,
    endereco_empresa: form.endereco_empresa.trim() || null,
    convenio: form.convenio.trim() || null,

    telefone_1_ddi: form.telefone_1_ddi || '+55',
    telefone_1: somenteDigitos(form.telefone_1),
    telefone_1_quem: form.telefone_1_quem.trim() || null,

    telefone_2_ddi: form.telefone_2_ddi || '+55',
    telefone_2: somenteDigitos(form.telefone_2),
    telefone_2_quem: form.telefone_2_quem.trim() || null,

    telefone_3_ddi: form.telefone_3_ddi || '+55',
    telefone_3: somenteDigitos(form.telefone_3),
    telefone_3_quem: form.telefone_3_quem.trim() || null,

    telefone_4_ddi: form.telefone_4_ddi || '+55',
    telefone_4: somenteDigitos(form.telefone_4) || null,
    telefone_4_quem: form.telefone_4_quem.trim() || null,

    telefone_5_ddi: form.telefone_5_ddi || '+55',
    telefone_5: somenteDigitos(form.telefone_5) || null,
    telefone_5_quem: form.telefone_5_quem.trim() || null,

    cep: somenteDigitos(form.cep) || null,
    estado: maskUf(form.estado) || null,
    cidade: form.cidade.trim() || null,
    endereco: form.endereco.trim() || null,

    localizacoes,
  }
}

async function salvarCliente() {
  isSubmitting.value = true
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const payload = montarPayload()
    const { data } = await api.post(props.submitUrl, payload, {
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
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
</script>

<template>
  <form class="space-y-8" @submit.prevent="salvarCliente">
    <!-- DADOS PESSOAIS -->
    <div class="rounded-lg border bg-white p-5 space-y-5">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-lg font-semibold">Dados Pessoais</h2>
        <select
          v-if="!publicMode"
          v-model="form.status"
          class="h-9 rounded-md border px-3 text-sm cursor-pointer"
        >
          <option value="ativo">Ativo</option>
          <option value="inativo">Inativo</option>
          <option value="bloqueado">Bloqueado</option>
        </select>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label class="block text-sm font-medium mb-1">
            Nome Completo <span class="text-red-500">*</span>
          </label>
          <input
            v-model="form.nome_completo"
            type="text"
            required
            placeholder="Nome do cliente"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Tipo de Documento</label>
          <select
            v-model="form.tipo_documento"
            class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
            @change="onTipoDocumentoChange"
          >
            <option value="CPF">CPF</option>
            <option value="CNPJ">CNPJ</option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">
            {{ form.tipo_documento === 'CNPJ' ? 'CNPJ' : 'CPF' }} <span class="text-red-500">*</span>
          </label>
          <input
            v-model="form.cpf"
            type="text"
            required
            :maxlength="form.tipo_documento === 'CNPJ' ? 18 : 14"
            :placeholder="form.tipo_documento === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            @input="form.cpf = maskDocumento(form.cpf, form.tipo_documento)"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Empresa (Razão Social)</label>
          <input
            v-model="form.empresa_razao_social"
            type="text"
            placeholder="Nome da empresa (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">CNPJ da Empresa</label>
          <input
            v-model="form.cnpj_empresa"
            type="text"
            maxlength="18"
            placeholder="00.000.000/0000-00 (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            @input="form.cnpj_empresa = maskCnpj(form.cnpj_empresa)"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Inscrição Estadual</label>
          <input
            v-model="form.inscricao_estadual"
            type="text"
            placeholder="Inscrição estadual (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">CEP da Empresa</label>
          <input
            v-model="form.cep_empresa"
            type="text"
            maxlength="9"
            placeholder="00000-000 (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            @input="form.cep_empresa = maskCep(form.cep_empresa)"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Telefone da Empresa</label>
          <input
            v-model="form.telefone_empresa"
            type="text"
            maxlength="15"
            placeholder="(00) 00000-0000 (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            @input="form.telefone_empresa = maskTelefone(form.telefone_empresa)"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Email da Empresa</label>
          <input
            v-model="form.email_empresa"
            type="email"
            placeholder="email@empresa.com (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <!-- <div>
          <label class="block text-sm font-medium mb-1">Convênio</label>
          <input
            v-model="form.convenio"
            type="text"
            placeholder="Nome do convênio (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div> -->

        <div class="md:col-span-2">
          <label class="block text-sm font-medium mb-1">Endereço da Empresa</label>
          <input
            v-model="form.endereco_empresa"
            type="text"
            placeholder="Endereço completo da empresa (opcional)"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>
    </div>

    <!-- CONTATOS -->
    <div class="rounded-lg border bg-white p-5 space-y-4">
      <h2 class="text-lg font-semibold">Contatos (3 obrigatórios)</h2>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          v-for="n in 5"
          :key="`tel-${n}`"
          class="rounded-lg border p-4 space-y-3"
        >
          <label class="block text-sm font-medium">
            Telefone {{ n }} <span v-if="n <= 3" class="text-red-500">*</span>
          </label>

          <select
            v-model="(form as any)[`telefone_${n}_ddi`]"
            class="w-full h-10 rounded-md border px-3 text-sm cursor-pointer"
          >
            <option v-for="ddi in ddiOptions" :key="ddi.value" :value="ddi.value">
              {{ ddi.label }}
            </option>
          </select>

          <input
            v-model="(form as any)[`telefone_${n}`]"
            type="text"
            maxlength="15"
            :required="n <= 3"
            placeholder="(00) 00000-0000"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            @input="(form as any)[`telefone_${n}`] = maskTelefone((form as any)[`telefone_${n}`])"
          />

          <input
            v-model="(form as any)[`telefone_${n}_quem`]"
            type="text"
            placeholder="Quem é esse contato?"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>
    </div>

    <!-- ENDEREÇO -->
    <div class="rounded-lg border bg-white p-5 space-y-5">
      <h2 class="text-lg font-semibold">Endereço</h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label class="block text-sm font-medium mb-1">CEP</label>
          <div class="flex gap-2">
            <input
              v-model="form.cep"
              type="text"
              maxlength="9"
              placeholder="00000-000"
              class="flex-1 h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              @input="form.cep = maskCep(form.cep)"
            />
            <Button
              type="button"
              variant="default"
              class="bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
              :disabled="isSearchingCep"
              @click="buscarCep"
            >
              {{ isSearchingCep ? 'Buscando...' : 'Buscar' }}
            </Button>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Estado</label>
          <input
            v-model="form.estado"
            type="text"
            maxlength="2"
            placeholder="UF"
            class="w-full h-10 rounded-md border px-3 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-primary"
            @input="form.estado = maskUf(form.estado)"
          />
        </div>

        <div>
          <label class="block text-sm font-medium mb-1">Cidade</label>
          <input
            v-model="form.cidade"
            type="text"
            placeholder="Nome da cidade"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div class="md:col-span-2">
          <label class="block text-sm font-medium mb-1">Endereço Completo</label>
          <input
            v-model="form.endereco"
            type="text"
            placeholder="Rua, número, bairro, complemento"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>
    </div>

    <!-- LOCALIZAÇÕES -->
    <div class="rounded-lg border bg-white p-5 space-y-4">
      <h2 class="text-lg font-semibold">Localizações (3 obrigatórias)</h2>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          v-for="(loc, idx) in form.localizacoes"
          :key="`loc-${idx}`"
          class="rounded-lg border p-4 space-y-3"
        >
          <label class="block text-sm font-medium">
            Localização {{ idx + 1 }} <span v-if="idx < 3" class="text-red-500">*</span>
          </label>

          <input
            v-model="loc.nome"
            type="text"
            :required="idx < 3"
            placeholder="Nome do local"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />

          <input
            v-model="loc.link_maps"
            type="url"
            :required="idx < 3"
            placeholder="Link do Google Maps"
            class="w-full h-10 rounded-md border px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>
    </div>

    <!-- ALERTAS -->
    <div class="flex flex-col gap-3">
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

    <!-- BOTÃO -->
    <div class="flex justify-end pt-4 border-t">
      <Button type="submit" class="cursor-pointer" :disabled="isSubmitting">
        {{ isSubmitting ? 'Enviando...' : submitLabel }}
      </Button>
    </div>
  </form>
</template>