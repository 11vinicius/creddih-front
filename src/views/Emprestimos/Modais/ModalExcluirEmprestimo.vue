<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { Button } from '@/components/ui/button'
import type { Emprestimo } from './types'

defineProps<{
  emprestimoExcluir: Emprestimo | null
  excluindo: boolean
  erroExclusao: string | null
  nomeCliente: (emp: Emprestimo | null | undefined) => string
  formatMoney: (val: string | number | null | undefined) => string
}>()

const emit = defineEmits<{
  close: []
  confirm: []
}>()
</script>

<template>
  <div
    v-if="emprestimoExcluir"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
    @click.self="emit('close')"
  >
    <div
      class="flex h-dvh w-screen max-w-none flex-col justify-between overflow-y-auto rounded-none border border-gray-200 bg-white p-5 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-md sm:justify-start sm:rounded-2xl sm:p-6 dark:border-gray-800 dark:bg-slate-900"
    >
      <div>
        <div
          class="flex items-start justify-between border-b border-gray-100 pb-4 dark:border-gray-800"
        >
          <div>
            <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
              Excluir Empréstimo · #{{ emprestimoExcluir.id }}
            </h2>
            <p class="text-sm text-gray-500 dark:text-gray-400">
              Esta ação não pode ser desfeita.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            :disabled="excluindo"
            title="Fechar"
            aria-label="Fechar"
            @click="emit('close')"
          >
            <Icon icon="lucide:x" class="h-4 w-4" />
          </Button>
        </div>

        <div class="mt-4 space-y-3 text-sm text-gray-700 dark:text-gray-300">
          <p>
            Tem a certeza de que pretende excluir o empréstimo de
            <strong class="text-gray-900 dark:text-white">
              {{ nomeCliente(emprestimoExcluir) }}
            </strong>
            no valor total de
            <strong class="text-gray-900 dark:text-white">
              {{ formatMoney(emprestimoExcluir.valor_total) }}
            </strong>?
          </p>

          <p
            v-if="erroExclusao"
            class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {{ erroExclusao }}
          </p>
        </div>
      </div>

      <div
        class="flex items-center justify-end gap-2 border-t border-gray-100 pt-4 sm:mt-4 sm:border-0 sm:pt-2 dark:border-gray-800"
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="excluindo"
          class="flex-1 sm:flex-initial"
          @click="emit('close')"
        >
          Cancelar
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          :disabled="excluindo"
          class="flex-1 sm:flex-initial"
          @click="emit('confirm')"
        >
          <Icon
            :icon="excluindo ? 'lucide:loader-2' : 'lucide:trash-2'"
            class="h-4 w-4"
            :class="{ 'animate-spin': excluindo }"
          />
          {{ excluindo ? 'A excluir...' : 'Confirmar exclusão' }}
        </Button>
      </div>
    </div>
  </div>
</template>