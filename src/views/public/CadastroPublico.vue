<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import ClienteForm from '@/components/clientes/ClienteForm.vue'

const route = useRoute()
const token = String(route.params.token || '')

const isChecking = ref(true)
const isValid = ref(false)
const invalidMessage = ref('')
const finished = ref(false)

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
  <div class="min-h-screen bg-gray-50 py-10 px-4">
    <div class="w-full max-w-5xl mx-auto rounded-xl border bg-white p-6 md:p-8 shadow-sm">
      <div class="mb-6">
        <h1 class="text-2xl font-semibold">Cadastro de cliente</h1>
        <p class="text-sm text-gray-500">
          Preencha seus dados e anexe os documentos solicitados para concluir o cadastro.
        </p>
      </div>

      <div v-if="isChecking" class="py-12 text-center text-sm text-gray-500">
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