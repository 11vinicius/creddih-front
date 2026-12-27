<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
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
import { useTheme, type Theme } from '@/composables/useTheme' // ajusta o caminho para o teu composable
import AdminLayout from '@/components/layout/AdminLayout.vue'

const expiracaoOptions = [
  { value: '24', label: 'Expira em 24h' },
  { value: '72', label: 'Expira em 3 dias' },
  { value: '168', label: 'Expira em 7 dias' },
]

const router = useRouter()
const { theme, isDarkMode, toggleTheme, setTheme } = useTheme()

const isGeneratingLink = ref(false)
const generatedLink = ref('')
const expiresAtText = ref('')
const linkError = ref('')
const copied = ref(false)
const expiresInHours = ref('72')

const ciclarTema = () => {
  const ordem: Theme[] = ['light', 'dark', 'auto']
  const atual = ordem.indexOf(theme.value)
  setTheme(ordem[(atual + 1) % ordem.length])
}

const rotuloTema = computed(() => {
  if (theme.value === 'auto') {
    return isDarkMode.value ? 'Tema: Auto (Escuro)' : 'Tema: Auto (Claro)'
  }
  return isDarkMode.value ? 'Tema: Escuro' : 'Tema: Claro'
})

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
    <div :data-theme="theme" class="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-6">
      <!-- Cabeçalho -->
      <Card size="sm" class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardContent class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Gerar link de <span class="text-blue-600 dark:text-blue-400">cadastro</span>
            </h1>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Gere um link público vinculado à sua conta para enviar ao cliente.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              class="cursor-pointer rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              :aria-pressed="isDarkMode"
              @click="ciclarTema"
              @contextmenu.prevent="toggleTheme"
            >
              {{ rotuloTema }}
            </Button>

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

      <!-- Conteúdo principal -->
      <Card class="rounded-2xl border-none bg-white shadow-sm dark:bg-slate-900">
        <CardContent class="space-y-6">
          <div class="flex flex-wrap items-end gap-4">
            <div class="w-full space-y-1.5 sm:w-52">
              <label
                for="expires-in"
                class="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Tempo de expiração
              </label>
              <Select v-model="expiresInHours">
                <SelectTrigger
                  id="expires-in"
                  class="h-10 w-full cursor-pointer border-none bg-slate-50 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                >
                  <SelectValue placeholder="Selecione o tempo" />
                </SelectTrigger>
                <SelectContent class="border-none shadow-lg dark:bg-slate-800 dark:text-slate-100">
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
              class="cursor-pointer rounded-xl"
              :disabled="isGeneratingLink"
              @click="gerarLinkCadastro"
            >
              {{ isGeneratingLink ? 'Gerando...' : 'Gerar link para cliente' }}
            </Button>
          </div>

          <Card
            v-if="generatedLink"
            size="sm"
            class="rounded-xl border-none bg-slate-50 shadow-inner dark:bg-slate-800/70"
          >
            <CardContent class="space-y-2">
              <div class="flex flex-wrap items-center gap-3">
                <Input
                  :model-value="generatedLink"
                  readonly
                  class="h-10 min-w-[260px] flex-1 border-none bg-white shadow-xs dark:bg-slate-900 dark:text-slate-100"
                />
                <Button
                  type="button"
                  variant="outline"
                  class="cursor-pointer rounded-xl border-none bg-white text-slate-700 shadow-xs hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                  @click="copiarLink"
                >
                  {{ copied ? 'Copiado!' : 'Copiar link' }}
                </Button>
              </div>
              <p v-if="expiresAtText" class="text-xs text-slate-500 dark:text-slate-400">
                Válido até {{ expiresAtText }}.
              </p>
            </CardContent>
          </Card>

          <Alert v-if="linkError" variant="destructive">
            <AlertTitle>Erro ao gerar ou copiar link</AlertTitle>
            <AlertDescription>{{ linkError }}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  </AdminLayout>
</template>