<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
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
import AdminLayout from '@/components/layout/AdminLayout.vue'

const expiracaoOptions = [
  { value: '24', label: 'Expira em 24h' },
  { value: '72', label: 'Expira em 3 dias' },
  { value: '168', label: 'Expira em 7 dias' },
]

const router = useRouter()

const isGeneratingLink = ref(false)
const generatedLink = ref('')
const expiresAtText = ref('')
const linkError = ref('')
const copied = ref(false)
const expiresInHours = ref('72')

async function gerarLinkCadastro() {
  isGeneratingLink.value = true
  linkError.value = ''
  copied.value = false

  try {
    const { data } = await api.post('/clientes/link-cadastro', {
      expires_in_hours: Number(expiresInHours.value),
    })
    generatedLink.value = data.url
    expiresAtText.value = data.expires_at
      ? new Date(data.expires_at).toLocaleString('pt-BR')
      : ''
  } catch (error) {
    linkError.value = isAxiosError(error)
      ? error.response?.data?.message || 'Não foi possível gerar o link.'
      : 'Erro ao conectar com o servidor.'
  } finally {
    isGeneratingLink.value = false
  }
}

async function copiarLink() {
  if (!generatedLink.value) return
  linkError.value = ''

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(generatedLink.value)
      copied.value = true
      return
    }
  } catch {
    // Fallback para contextos HTTP ou permissões bloqueadas
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = generatedLink.value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)

    if (ok) {
      copied.value = true
    } else {
      linkError.value =
        'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
    }
  } catch {
    linkError.value =
      'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
  }
}
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-3xl mx-auto p-6">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">Gerar link de cadastro</h1>
          <p class="text-sm text-gray-500">
            Gere um link público vinculado à sua conta para enviar ao cliente.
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

      <div class="rounded-2xl bg-white p-6 space-y-6 shadow-sm">
        <div class="flex flex-wrap items-end gap-4">
          <div class="w-full sm:w-52 space-y-1.5">
            <label for="expires-in" class="block text-sm font-medium">
              Tempo de expiração
            </label>
            <Select v-model="expiresInHours">
              <SelectTrigger id="expires-in" class="w-full h-10 bg-white cursor-pointer dark:bg-gray-900">
                <SelectValue placeholder="Selecione o tempo" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem
                    v-for="item in expiracaoOptions"
                    :key="item.value"
                    :value="item.value"
                  >
                    {{ item.label }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            class="cursor-pointer"
            :disabled="isGeneratingLink"
            @click="gerarLinkCadastro"
          >
            {{ isGeneratingLink ? 'Gerando...' : 'Gerar link para cliente' }}
          </Button>
        </div>

        <div v-if="generatedLink" class="rounded-xl bg-gray-50 p-4 space-y-2 shadow-inner">
          <div class="flex flex-wrap items-center gap-3">
            <Input
              :model-value="generatedLink"
              readonly
              class="flex-1 min-w-[260px] h-10 bg-white dark:bg-gray-900"
            />
            <Button
              type="button"
              variant="outline"
              class="cursor-pointer"
              @click="copiarLink"
            >
              {{ copied ? 'Copiado!' : 'Copiar link' }}
            </Button>
          </div>
          <p v-if="expiresAtText" class="text-xs text-gray-500">
            Válido até {{ expiresAtText }}.
          </p>
        </div>

        <Alert v-if="linkError" variant="destructive">
          <AlertTitle>Erro ao gerar ou copiar link</AlertTitle>
          <AlertDescription>{{ linkError }}</AlertDescription>
        </Alert>
      </div>
    </div>
  </AdminLayout>
</template>