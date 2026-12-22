<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import ClienteForm from '@/components/clientes/ClienteForm.vue'

const router = useRouter()

const isGeneratingLink = ref(false)
const generatedLink = ref('')
const expiresAtText = ref('')
const linkError = ref('')
const copied = ref(false)
const expiresInHours = ref(72)
const linkInputRef = ref<HTMLInputElement | null>(null)

async function gerarLinkCadastro() {
  isGeneratingLink.value = true
  linkError.value = ''
  copied.value = false

  try {
    const { data } = await api.post('/clientes/link-cadastro', {
      expires_in_hours: expiresInHours.value,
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
    const input = linkInputRef.value
    if (input) {
      input.focus()
      input.select()
      input.setSelectionRange(0, input.value.length)
      if (document.execCommand('copy')) {
        copied.value = true
        return
      }
    }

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
      linkError.value = 'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
    }
  } catch {
    linkError.value = 'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.'
  }
}
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-6xl mx-auto p-6">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">Cadastro de cliente</h1>
          <p class="text-sm text-gray-500">
            Cadastre agora ou gere um link público vinculado à sua conta.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            v-model.number="expiresInHours"
            class="h-10 rounded-md border px-3 text-sm cursor-pointer"
          >
            <option :value="24">Expira em 24h</option>
            <option :value="72">Expira em 3 dias</option>
            <option :value="168">Expira em 7 dias</option>
          </select>

          <Button
            type="button"
            class="cursor-pointer"
            :disabled="isGeneratingLink"
            @click="gerarLinkCadastro"
          >
            {{ isGeneratingLink ? 'Gerando...' : 'Gerar link para cliente' }}
          </Button>

          <Button
            type="button"
            variant="outline"
            class="cursor-pointer"
            @click="router.push('/cliente')"
          >
            Voltar para clientes
          </Button>
        </div>
      </div>

      <div v-if="generatedLink" class="mb-6 rounded-lg border bg-gray-50 p-4 space-y-2">
        <div class="flex flex-wrap items-center gap-3">
          <input
            ref="linkInputRef"
            :value="generatedLink"
            readonly
            class="flex-1 min-w-[260px] h-10 rounded-md border bg-white px-3 text-sm"
          />
          <Button type="button" variant="outline" class="cursor-pointer" @click="copiarLink">
            {{ copied ? 'Copiado!' : 'Copiar link' }}
          </Button>
        </div>
        <p v-if="expiresAtText" class="text-xs text-gray-500">
          Válido até {{ expiresAtText }}.
        </p>
      </div>

      <Alert v-if="linkError" variant="destructive" class="mb-6">
        <AlertTitle>Erro ao gerar ou copiar link</AlertTitle>
        <AlertDescription>{{ linkError }}</AlertDescription>
      </Alert>

      <ClienteForm submit-url="/clientes" redirect-to="/cliente" />
    </div>
  </AdminLayout>
</template>