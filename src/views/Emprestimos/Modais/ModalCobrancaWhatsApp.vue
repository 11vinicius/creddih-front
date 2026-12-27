<script setup lang="ts">
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type {
  Emprestimo,
  TelefoneOpcaoWhatsApp,
  VariavelTemplateWhatsApp,
} from './types'

defineProps<{
  emprestimoCobranca: Emprestimo | null
  opcoesTelefoneCobranca: TelefoneOpcaoWhatsApp[]
  usandoTelefonePersonalizado: boolean
  variaveisDisponiveis: ReadonlyArray<VariavelTemplateWhatsApp>
  previaTemplateCobranca: string
  feedbackCobranca: { tipo: 'ok' | 'erro'; texto: string } | null
  nomeCliente: (emp: Emprestimo | null | undefined) => string
}>()

const telefoneSelecionadoChave = defineModel<string>('telefoneSelecionadoChave', { default: 'custom' })
const telefoneCobranca = defineModel<string>('telefoneCobranca', { default: '' })
const templateCobranca = defineModel<string>('templateCobranca', { default: '' })
const mensagemEditada = defineModel<string>('mensagemEditada', { default: '' })

const emit = defineEmits<{
  close: []
  restaurar: []
  salvar: []
  inserirVariavel: [chave: string]
  enviar: []
}>()

const templateTextareaRef = ref<HTMLTextAreaElement | null>(null)

defineExpose({
  textareaRef: templateTextareaRef,
})
</script>

<template>
  <div
    v-if="emprestimoCobranca"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
    @click.self="emit('close')"
  >
    <div
      class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl dark:border-gray-800 dark:bg-slate-900"
    >
      <div
        class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800"
      >
        <div>
          <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
            Cobrança via WhatsApp · #{{ emprestimoCobranca.id }}
          </h2>
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ nomeCliente(emprestimoCobranca) }} · Cliente #{{ emprestimoCobranca.cliente_id }}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Fechar"
          aria-label="Fechar"
          @click="emit('close')"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
        </Button>
      </div>

      <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm sm:px-6">
        <div class="space-y-2">
          <label
            for="select-numero-whatsapp"
            class="block text-xs font-medium text-gray-600 dark:text-gray-400"
          >
            Selecionar número para envio
          </label>
          <Select v-model="telefoneSelecionadoChave">
            <SelectTrigger
              id="select-numero-whatsapp"
              class="h-10 w-full cursor-pointer dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <SelectValue placeholder="Selecione um número" />
            </SelectTrigger>
            <SelectContent class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100">
              <SelectGroup>
                <SelectItem
                  v-for="op in opcoesTelefoneCobranca"
                  :key="op.chave"
                  :value="op.chave"
                >
                  {{ op.label }}
                </SelectItem>
                <SelectItem value="custom">Outro número (digitar manualmente)</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <div v-if="usandoTelefonePersonalizado || opcoesTelefoneCobranca.length === 0">
            <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Telefone (DDD + número)
            </label>
            <Input
              v-model="telefoneCobranca"
              type="text"
              placeholder="Ex.: 65999999999"
              class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label class="text-xs font-medium text-gray-600 dark:text-gray-400">
              Modelo com variáveis
            </label>
            <div class="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                title="Restaurar padrão"
                aria-label="Restaurar padrão"
                @click="emit('restaurar')"
              >
                <Icon icon="lucide:rotate-ccw" class="h-3.5 w-3.5" />
                Restaurar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                title="Guardar modelo"
                aria-label="Guardar modelo"
                @click="emit('salvar')"
              >
                <Icon icon="lucide:save" class="h-3.5 w-3.5" />
                Guardar
              </Button>
            </div>
          </div>

          <div class="mb-2 flex flex-wrap gap-1.5">
            <Button
              v-for="v in variaveisDisponiveis"
              :key="v.key"
              type="button"
              variant="outline"
              size="xs"
              :title="v.label"
              class="h-auto px-2 py-0.5 font-mono text-[11px]"
              @click="emit('inserirVariavel', v.key)"
            >
              {{ v.token }}
            </Button>
          </div>

          <textarea
            ref="templateTextareaRef"
            v-model="templateCobranca"
            rows="4"
            class="w-full rounded-xl border border-gray-200 bg-white p-3 font-mono text-xs text-gray-800 focus:outline-none dark:border-gray-800 dark:bg-white/5 dark:text-white/90"
          />
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
            Pré-visualização do modelo
          </label>
          <div
            class="whitespace-pre-line rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs text-gray-700 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300"
          >
            {{ previaTemplateCobranca }}
          </div>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
            Mensagem final (editável antes do envio)
          </label>
          <textarea
            v-model="mensagemEditada"
            rows="4"
            class="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 focus:outline-none dark:border-gray-800 dark:bg-white/5 dark:text-white/90"
          />
        </div>

        <p
          v-if="feedbackCobranca"
          class="rounded-lg px-3 py-2 text-xs"
          :class="
            feedbackCobranca.tipo === 'ok'
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          "
        >
          {{ feedbackCobranca.texto }}
        </p>
      </div>

      <div
        class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800"
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="flex-1 sm:flex-initial"
          @click="emit('close')"
        >
          <Icon icon="lucide:x" class="h-4 w-4" />
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          class="flex-1 bg-emerald-600 text-white hover:bg-emerald-700 sm:flex-initial"
          @click="emit('enviar')"
        >
          <Icon icon="ic:baseline-whatsapp" class="h-4 w-4" />
          Enviar no WhatsApp
        </Button>
      </div>
    </div>
  </div>
</template>