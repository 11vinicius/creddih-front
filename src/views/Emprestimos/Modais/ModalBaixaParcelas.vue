<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { Emprestimo, ModoBaixaParcela, ParcelaResumo } from './types'

const props = defineProps<{
  emprestimoBaixa: Emprestimo | null
  parcelasBaixa: ParcelaResumo[]
  isLoadingParcelasBaixa: boolean
  isSubmittingParcelaId: number | null
  successBaixaMessage: string
  errorBaixaMessage: string
  parcelaSelecionadaBaixa: ParcelaResumo | null
  erroConfirmacaoBaixa: string
  nomeCliente: (emp: Emprestimo | null | undefined) => string
  formatMoney: (val: string | number | null | undefined) => string
  formatarDataParcela: (dataISO?: string | null) => string
  isParcelaPaga: (status?: string) => boolean
  calcularDescontoParcela: (parcela: ParcelaResumo) => number
  isQuitadaComDesconto: (parcela: ParcelaResumo) => boolean
  calcularSaldoRestanteParcela: (parcela: ParcelaResumo) => number
}>()

const modoBaixaParcela = defineModel<ModoBaixaParcela>('modoBaixaParcela', { default: 'normal' })
const valorPagoBaixaInput = defineModel<string>('valorPagoBaixaInput', { default: '' })
const dataPagamentoBaixaInput = defineModel<string>('dataPagamentoBaixaInput', { default: '' })
const permitirExcedenteBaixa = defineModel<boolean>('permitirExcedenteBaixa', { default: false })

const emit = defineEmits<{
  close: []
  abrirConfirmacao: [parcela: ParcelaResumo, modo: ModoBaixaParcela]
  fecharConfirmacao: []
  confirmarBaixa: []
}>()

const totalParcelasBaixa = computed(() => props.parcelasBaixa.length)
const totalPagasBaixa = computed(
  () => props.parcelasBaixa.filter((p) => props.isParcelaPaga(p.status)).length,
)
const totalPendentesBaixa = computed(() => totalParcelasBaixa.value - totalPagasBaixa.value)

const descontoPrevistoBaixa = computed(() => {
  const parcela = props.parcelaSelecionadaBaixa
  if (!parcela || modoBaixaParcela.value !== 'desconto') return 0
  const saldo = props.calcularSaldoRestanteParcela(parcela)
  const pago = Number(String(valorPagoBaixaInput.value).replace(',', '.'))
  if (!Number.isFinite(pago) || pago < 0) return 0
  return Number(Math.max(0, saldo - pago).toFixed(2))
})
</script>

<template>
  <div
    v-if="emprestimoBaixa"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
    @click.self="emit('close')"
  >
    <div
      class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-5xl sm:rounded-2xl dark:border-gray-800 dark:bg-slate-900"
    >
      <div
        class="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800"
      >
        <div>
          <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
            Baixar parcelas · Empréstimo #{{ emprestimoBaixa.id }}
          </h2>
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ nomeCliente(emprestimoBaixa) }} · Consulte o status das parcelas e registre a quitação.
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

      <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm sm:px-6">
        <Alert v-if="successBaixaMessage" variant="success">
          <AlertTitle>Sucesso</AlertTitle>
          <AlertDescription>{{ successBaixaMessage }}</AlertDescription>
        </Alert>

        <Alert v-if="errorBaixaMessage" variant="destructive">
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{{ errorBaixaMessage }}</AlertDescription>
        </Alert>

        <div
          v-if="isLoadingParcelasBaixa"
          class="py-10 text-center text-sm text-gray-500 dark:text-gray-400"
        >
          Carregando parcelas...
        </div>

        <template v-else>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/5"
            >
              <p class="text-xs text-gray-500 dark:text-gray-400">Total de parcelas</p>
              <p class="text-xl font-semibold text-gray-900 dark:text-white">{{ totalParcelasBaixa }}</p>
            </div>
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/5"
            >
              <p class="text-xs text-gray-500 dark:text-gray-400">Pagas</p>
              <p class="text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                {{ totalPagasBaixa }}
              </p>
            </div>
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/5"
            >
              <p class="text-xs text-gray-500 dark:text-gray-400">Pendentes</p>
              <p class="text-xl font-semibold text-amber-600 dark:text-amber-400">
                {{ totalPendentesBaixa }}
              </p>
            </div>
          </div>

          <!-- Mobile: cards -->
          <div
            class="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white md:hidden dark:divide-gray-800 dark:border-gray-800 dark:bg-slate-900"
          >
            <div
              v-if="parcelasBaixa.length === 0"
              class="p-6 text-center text-sm text-gray-500 dark:text-gray-400"
            >
              Nenhuma parcela encontrada para este empréstimo.
            </div>

            <div
              v-for="(parcela, idx) in parcelasBaixa"
              :key="`bm-${parcela.id ?? idx}`"
              class="space-y-3 p-4 text-sm"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-gray-900 dark:text-white">
                  Parcela #{{ parcela.numero ?? parcela.numero_parcela ?? idx + 1 }}
                </span>
                <span
                  class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                  :class="
                    isParcelaPaga(parcela.status)
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                  "
                >
                  {{ isParcelaPaga(parcela.status) ? 'Pago' : parcela.status || 'Pendente' }}
                </span>
              </div>

              <div class="space-y-1.5 rounded-xl bg-gray-50 p-3 text-xs dark:bg-white/5">
                <div class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Vencimento</span>
                  <span class="font-medium">{{ formatarDataParcela(parcela.vencimento) }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Valor</span>
                  <span class="font-medium">{{ formatMoney(parcela.valor) }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Valor pago</span>
                  <span class="font-medium">{{ formatMoney(parcela.valor_pago) }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Saldo restante</span>
                  <span class="font-semibold">
                    {{ formatMoney(calcularSaldoRestanteParcela(parcela)) }}
                  </span>
                </div>
                <div v-if="isQuitadaComDesconto(parcela)" class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Desconto</span>
                  <span class="font-medium text-red-600 dark:text-red-400">
                    {{ formatMoney(calcularDescontoParcela(parcela)) }}
                  </span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-gray-500 dark:text-gray-400">Data pagamento</span>
                  <span class="font-medium">
                    {{ formatarDataParcela(parcela.data_pagamento ?? parcela.pago_em) }}
                  </span>
                </div>
              </div>

              <div v-if="!isParcelaPaga(parcela.status)" class="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  class="w-full cursor-pointer"
                  :disabled="isSubmittingParcelaId === parcela.id"
                  @click="emit('abrirConfirmacao', parcela, 'normal')"
                >
                  {{ isSubmittingParcelaId === parcela.id ? 'Baixando...' : 'Baixar parcela' }}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="w-full cursor-pointer border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                  :disabled="isSubmittingParcelaId === parcela.id"
                  @click="emit('abrirConfirmacao', parcela, 'desconto')"
                >
                 Baixar com Desconto
                </Button>
              </div>
              <div v-else class="py-1.5 text-center text-xs font-medium text-gray-400">
                {{ isQuitadaComDesconto(parcela) ? 'Quitada c/ desconto' : 'Quitada' }}
              </div>
            </div>
          </div>

          <!-- Desktop: tabela -->
          <div
            class="hidden overflow-x-auto rounded-xl border border-gray-200 md:block dark:border-gray-800"
          >
            <table class="w-full text-left text-sm">
              <thead class="border-b bg-gray-50 dark:border-gray-800 dark:bg-white/5">
                <tr>
                  <th class="px-4 py-3 font-medium">Nº</th>
                  <th class="px-4 py-3 font-medium">Vencimento</th>
                  <th class="px-4 py-3 font-medium">Valor</th>
                  <th class="px-4 py-3 font-medium">Valor pago</th>
                  <th class="px-4 py-3 font-medium">Saldo restante</th>
                  <th class="px-4 py-3 font-medium">Data pagamento</th>
                  <th class="px-4 py-3 font-medium">Status</th>
                  <th class="px-4 py-3 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr v-if="parcelasBaixa.length === 0">
                  <td colspan="8" class="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
                    Nenhuma parcela encontrada para este empréstimo.
                  </td>
                </tr>

                <tr v-for="(parcela, idx) in parcelasBaixa" :key="parcela.id ?? `b-${idx}`">
                  <td class="px-4 py-3 font-medium">
                    {{ parcela.numero ?? parcela.numero_parcela ?? idx + 1 }}
                  </td>
                  <td class="px-4 py-3">{{ formatarDataParcela(parcela.vencimento) }}</td>
                  <td class="px-4 py-3">{{ formatMoney(parcela.valor) }}</td>
                  <td class="px-4 py-3">{{ formatMoney(parcela.valor_pago) }}</td>
                  <td class="px-4 py-3">
                    <div>{{ formatMoney(calcularSaldoRestanteParcela(parcela)) }}</div>
                    <div
                      v-if="isQuitadaComDesconto(parcela)"
                      class="text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      Desconto: {{ formatMoney(calcularDescontoParcela(parcela)) }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    {{ formatarDataParcela(parcela.data_pagamento ?? parcela.pago_em) }}
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                      :class="
                        isParcelaPaga(parcela.status)
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                      "
                    >
                      {{ isParcelaPaga(parcela.status) ? 'Pago' : parcela.status || 'Pendente' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right">
                    <div v-if="!isParcelaPaga(parcela.status)" class="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        class="cursor-pointer"
                        :disabled="isSubmittingParcelaId === parcela.id"
                        @click="emit('abrirConfirmacao', parcela, 'normal')"
                      >
                        {{ isSubmittingParcelaId === parcela.id ? 'Baixando...' : 'Baixar parcela' }}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        class="cursor-pointer border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                        :disabled="isSubmittingParcelaId === parcela.id"
                        @click="emit('abrirConfirmacao', parcela, 'desconto')"
                      >
                       Baixar com Desconto
                      </Button>
                    </div>
                    <span v-else class="text-xs text-gray-400">
                      {{ isQuitadaComDesconto(parcela) ? 'Quitada c/ desconto' : 'Quitada' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>

      <div
        class="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800"
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-full cursor-pointer sm:w-auto"
          @click="emit('close')"
        >
          Fechar
        </Button>
      </div>
    </div>
  </div>

  <!-- Submodal confirmação de baixa / pagamento com desconto -->
  <div
    v-if="parcelaSelecionadaBaixa"
    class="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4"
    @click.self="emit('fecharConfirmacao')"
  >
    <div
      class="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-800 dark:bg-slate-900"
    >
      <h3 class="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">
        {{
          modoBaixaParcela === 'desconto'
            ? `Pagar com desconto · Parcela #${parcelaSelecionadaBaixa.numero ?? parcelaSelecionadaBaixa.numero_parcela ?? ''}`
            : `Confirmar baixa da parcela #${parcelaSelecionadaBaixa.numero ?? parcelaSelecionadaBaixa.numero_parcela ?? ''}`
        }}
      </h3>
      <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
        Vencimento em {{ formatarDataParcela(parcelaSelecionadaBaixa.vencimento) }} — Saldo restante:
        <strong>{{ formatMoney(calcularSaldoRestanteParcela(parcelaSelecionadaBaixa)) }}</strong>
      </p>

      <div class="space-y-4">
        <div>
          <label class="mb-1 block text-sm font-medium">
            {{
              modoBaixaParcela === 'desconto'
                ? 'Valor a pagar com desconto (R$)'
                : 'Valor pago (R$)'
            }}
          </label>
          <Input
            v-model="valorPagoBaixaInput"
            type="number"
            step="0.01"
            min="0"
            :placeholder="modoBaixaParcela === 'desconto' ? 'Ex.: 150.00' : '0.00'"
            class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <p
            v-if="modoBaixaParcela === 'desconto'"
            class="mt-1.5 text-xs text-gray-500 dark:text-gray-400"
          >
            Desconto previsto:
            <strong class="text-red-600 dark:text-red-400">
              {{ formatMoney(descontoPrevistoBaixa) }}
            </strong>
          </p>
        </div>

        <div>
          <label class="mb-1 block text-sm font-medium">Data do pagamento</label>
          <Input
            v-model="dataPagamentoBaixaInput"
            type="date"
            class="dark:border-gray-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <label
          v-if="modoBaixaParcela === 'desconto'"
          class="flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-300"
        >
          <input
            v-model="permitirExcedenteBaixa"
            type="checkbox"
            class="h-4 w-4 rounded border-gray-300"
          />
          Permitir excedente acima do saldo restante
        </label>

        <p
          v-if="erroConfirmacaoBaixa"
          class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {{ erroConfirmacaoBaixa }}
        </p>
      </div>

      <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          class="w-full cursor-pointer sm:w-auto"
          :disabled="isSubmittingParcelaId !== null"
          @click="emit('fecharConfirmacao')"
        >
          Cancelar
        </Button>
        <Button
          type="button"
          class="w-full cursor-pointer sm:w-auto"
          :disabled="isSubmittingParcelaId !== null"
          @click="emit('confirmarBaixa')"
        >
          {{
            isSubmittingParcelaId !== null
              ? 'Salvando...'
              : modoBaixaParcela === 'desconto'
                ? 'Salvar pagamento com desconto'
                : 'Confirmar baixa'
          }}
        </Button>
      </div>
    </div>
  </div>
</template>