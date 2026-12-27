<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import ClienteForm from '@/components/clientes/ClienteForm.vue'
import { useTheme, type Theme } from '@/composables/useTheme' // ajusta o caminho se necessário

const router = useRouter()
const { theme, isDarkMode, toggleTheme, setTheme } = useTheme()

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
</script>

<template>
  <AdminLayout>
    <div
      :data-theme="theme"
      :data-dark="isDarkMode ? 'true' : 'false'"
      class="mx-auto w-full max-w-6xl p-6 text-gray-900 dark:text-slate-100"
    >
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold text-gray-900 dark:text-slate-100">
            Cadastro de cliente
          </h1>
          <p class="text-sm text-gray-500 dark:text-slate-400">
            Preencha os dados abaixo para cadastrar um novo cliente.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          

          <Button
            type="button"
            variant="outline"
            class="cursor-pointer border-gray-200 bg-white text-gray-700 hover:bg-gray-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            @click="router.push('/cliente')"
          >
            Voltar para clientes
          </Button>
        </div>
      </div>

      <ClienteForm submit-url="/clientes" redirect-to="/cliente" />
    </div>
  </AdminLayout>
</template>