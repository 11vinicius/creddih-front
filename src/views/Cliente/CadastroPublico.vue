<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import ClienteForm from '@/components/clientes/ClienteForm.vue'
import { useTheme, type Theme } from '@/composables/useTheme' // ajusta o caminho para o teu composable

const route = useRoute()
const token = String(route.params.token || '')
const { theme, isDarkMode, toggleTheme, setTheme } = useTheme()

const isChecking = ref(true)
const isValid = ref(false)
const invalidMessage = ref('')
const finished = ref(false)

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

onMounted(async () => {
  if (!token) {
    invalidMessage.value = 'Link inválido.'
    isChecking.value = false
    return
  }

  try {
    await api.get(`/cadastro-cliente/${encodeURIComponent(token)}`)
    isValid.value = true
  } catch (error) {
    invalidMessage.value = isAxiosError(error)
      ? error.response?.data?.message || 'Este link não é válido ou já expirou.'
      : 'Erro ao validar o link.'
  } finally {
    isChecking.value = false
  }
})
</script>

<template>
  <div
    :data-theme="theme"
    :data-dark="isDarkMode ? 'true' : 'false'"
    class="min-h-screen bg-gray-50 px-4 py-10 text-gray-900 transition-colors dark:bg-slate-950 dark:text-slate-100"
  >
    <div class="mx-auto w-full max-w-5xl">
      <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold text-gray-900 dark:text-slate-100">
            Cadastro de cliente
          </h1>
          <p class="text-sm text-gray-500 dark:text-slate-400">
            Preencha seus dados e anexe os documentos solicitados para concluir o cadastro.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          class="cursor-pointer rounded-xl border-gray-200 bg-white text-gray-700 hover:bg-gray-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :aria-pressed="isDarkMode"
          @click="ciclarTema"
          @contextmenu.prevent="toggleTheme"
        >
          {{ rotuloTema }}
        </Button>
      </div>

      <div
        v-if="isChecking"
        class="rounded-2xl bg-white py-12 text-center text-sm text-gray-500 shadow-sm dark:bg-slate-900 dark:text-slate-400"
      >
        Validando link de cadastro...
      </div>

      <Alert v-else-if="!isValid" variant="destructive">
        <AlertTitle>Link indisponível</AlertTitle>
        <AlertDescription>{{ invalidMessage }}</AlertDescription>
      </Alert>

      <Alert v-else-if="finished" variant="success">
        <AlertTitle>Cadastro enviado</AlertTitle>
        <AlertDescription>
          Seus dados foram recebidos com sucesso. Você já pode fechar esta página.
        </AlertDescription>
      </Alert>

      <ClienteForm
        v-else
        :submit-url="`/cadastro-cliente/${encodeURIComponent(token)}`"
        :public-mode="true"
        @success="finished = true"
      />
    </div>
  </div>
</template>