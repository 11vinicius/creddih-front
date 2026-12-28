<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { Button } from '@/components/ui/button'
import type { Emprestimo, ParcelaResumo } from './types'

defineProps<{
  emprestimoSelecionado: Emprestimo | null
  parcelasDetalhes: ParcelaResumo[]
  parcelasPagasDetalhes: ParcelaResumo[]
  parcelasPendentesDetalhes: ParcelaResumo[]
  totalDescontosDetalhes: number
  nomeCliente: (emp: Emprestimo | null | undefined) => string
  formatMoney: (val: string | number | null | undefined) => string
  formatPercent: (val: string | number | null | undefined) => string
  formatDate: (dateStr: string | null | undefined) => string
  formatarDataParcela: (dataISO?: string | null) => string
  formatPeriodicidade: (per: string | null | undefined) => string
  isPeriodicidadeDiaria: (per: string | null | undefined) => boolean
  formatDiasCobranca: (emp: Emprestimo) => string
  formatStatus: (status: string | null | undefined) => string
  statusBadgeClass: (status: string | null | undefined) => string
  calcularDescontoDetalhe: (parcela: ParcelaResumo) => number
  calcularSaldoRestanteDetalhe: (parcela: ParcelaResumo) => number
}>()

const emit = defineEmits<{
  close: []
}>()

function nomeBaixador(parcela: ParcelaResumo): string {
  const p = parcela as ParcelaResumo & {
    baixadoPor?: { id?: number; name?: string } | null
    baixado_por?: number | { id?: number; name?: string } | null
    baixado_por_nome?: string | null
  }

  if (p.baixadoPor?.name) return p.baixadoPor.name
  if (typeof p.baixado_por === 'object' && p.baixado_por?.name) return p.baixado_por.name
  if (p.baixado_por_nome) return p.baixado_por_nome
  if (typeof p.baixado_por === 'number') return `#${p.baixado_por}`

  return '—'
}
</script>

<template>
  <div
    v-if="emprestimoSelecionado"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
    @click.self="emit('close')"
  >
    <div
      class="flex h-dvh w-screen max-w-none flex-col overflow-hidden rounded-none border border-gray-200 bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl dark:border-gray-800 dark:bg-slate-900"
    >
      <div class="shrink-0 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
        <div class="flex items-center justify-between gap-3">
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <h2 class="text-lg font-semibold text-gray-800 dark:text-white/90">
              Empréstimo #{{ emprestimoSelecionado.id }}
            </h2>
            <span
              class="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
              :class="statusBadgeClass(emprestimoSelecionado.status)"
            >
              {{ formatStatus(emprestimoSelecionado.status) }}
            </span>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title="Fechar detalhes"
            aria-label="Fechar detalhes"
            @click="emit('close')"
          >
            <Icon icon="lucide:x" class="h-4 w-4" />
          </Button>
        </div>

        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {{ nomeCliente(emprestimoSelecionado) }} · Cliente #{{ emprestimoSelecionado.cliente_id }}
        </p>
      </div>

      <div class="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        <div class="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
          <div class="space-y-2">
            <h3 class="font-semibold text-gray-800 dark:text-white/90">Valores e Taxas</h3>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Valor Principal:</span>
              {{ formatMoney(emprestimoSelecionado.valor_principal) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Taxa de Juros Mensal:</span>
              {{ formatPercent(emprestimoSelecionado.taxa_juros_mensal) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Taxa de Abertura:</span>
              {{ formatMoney(emprestimoSelecionado.taxa_abertura) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Valor da Parcela:</span>
              {{ formatMoney(emprestimoSelecionado.valor_parcela) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Valor Total:</span>
              <strong class="text-gray-900 dark:text-white">
                {{ formatMoney(emprestimoSelecionado.valor_total) }}
              </strong>
            </p>

            <div class="space-y-1 border-t border-gray-100 pt-2 dark:border-gray-800">
              <p class="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Mora e Multa por Atraso
              </p>
              <p>
                <span class="text-gray-500 dark:text-gray-400">Multa:</span>
                {{ formatPercent(emprestimoSelecionado.multa_percentual ?? 0) }}
              </p>
              <p>
                <span class="text-gray-500 dark:text-gray-400">Mora / dia:</span>
                {{ formatPercent(emprestimoSelecionado.mora_diaria_percentual ?? 0) }}
              </p>
              <p>
                <span class="text-gray-500 dark:text-gray-400">Mora Mínima:</span>
                {{ formatMoney(emprestimoSelecionado.mora_minima ?? 0) }}
              </p>
              <p>
                <span class="text-gray-500 dark:text-gray-400">Carência:</span>
                {{ emprestimoSelecionado.carencia_dias ?? 0 }} dias
              </p>
              <p>
                <span class="text-gray-500 dark:text-gray-400">Teto da Dívida:</span>
                {{ emprestimoSelecionado.teto_divida ?? 0 }}× emprestado
              </p>
            </div>
          </div>

          <div class="space-y-2">
            <h3 class="font-semibold text-gray-800 dark:text-white/90">Condições e Datas</h3>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Quantidade de Parcelas:</span>
              {{ emprestimoSelecionado.quantidade_parcelas }}x
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Periodicidade:</span>
              {{ formatPeriodicidade(emprestimoSelecionado.periodicidade) }}
            </p>
            <p v-if="isPeriodicidadeDiaria(emprestimoSelecionado.periodicidade)">
              <span class="text-gray-500 dark:text-gray-400">Dias de Cobrança:</span>
              {{ formatDiasCobranca(emprestimoSelecionado) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Data de Contratação:</span>
              {{ formatDate(emprestimoSelecionado.data_contratacao) }}
            </p>
            <p>
              <span class="text-gray-500 dark:text-gray-400">Primeiro Vencimento:</span>
              {{ formatDate(emprestimoSelecionado.primeiro_vencimento) }}
            </p>
          </div>
        </div>

        <div v-if="parcelasDetalhes.length > 0" class="mt-6 space-y-5">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-white/5"
            >
              <span class="text-gray-500 dark:text-gray-400">Parcelas pagas</span>
              <p class="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                {{ parcelasPagasDetalhes.length }}
              </p>
            </div>
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-white/5"
            >
              <span class="text-gray-500 dark:text-gray-400">Parcelas pendentes</span>
              <p class="text-base font-semibold text-amber-600 dark:text-amber-400">
                {{ parcelasPendentesDetalhes.length }}
              </p>
            </div>
            <div
              class="rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs dark:border-gray-800 dark:bg-white/5"
            >
              <span class="text-gray-500 dark:text-gray-400">Total em descontos</span>
              <p class="text-base font-semibold text-red-600 dark:text-red-400">
                {{ formatMoney(totalDescontosDetalhes) }}
              </p>
            </div>
          </div>

          <!-- Parcelas pagas -->
          <div>
            <h3 class="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">
              Parcelas pagas ({{ parcelasPagasDetalhes.length }})
            </h3>
            <div class="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
              <table class="min-w-full text-left text-xs">
                <thead
                  class="border-b border-gray-100 font-semibold uppercase text-gray-500 dark:border-gray-800 dark:text-gray-400"
                >
                  <tr>
                    <th class="px-3 py-2">#</th>
                    <th class="px-3 py-2">Vencimento</th>
                    <th class="px-3 py-2">Pagamento</th>
                    <th class="px-3 py-2">Valor</th>
                    <th class="px-3 py-2">Pago</th>
                    <th class="px-3 py-2">Desconto</th>
                    <th class="px-3 py-2">Baixado por</th>
                    <th class="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                  <tr v-if="parcelasPagasDetalhes.length === 0">
                    <td colspan="8" class="px-3 py-4 text-center text-gray-500 dark:text-gray-400">
                      Nenhuma parcela paga até o momento.
                    </td>
                  </tr>
                  <tr
                    v-for="(parcela, idx) in parcelasPagasDetalhes"
                    :key="parcela.id ?? `paga-${idx}`"
                  >
                    <td class="px-3 py-2 font-mono">
                      {{ parcela.numero ?? parcela.numero_parcela ?? idx + 1 }}
                    </td>
                    <td class="px-3 py-2">{{ formatDate(parcela.vencimento) }}</td>
                    <td class="px-3 py-2">
                      {{ formatarDataParcela(parcela.data_pagamento ?? parcela.pago_em) }}
                    </td>
                    <td class="px-3 py-2 font-medium">{{ formatMoney(parcela.valor) }}</td>
                    <td class="px-3 py-2">{{ formatMoney(parcela.valor_pago) }}</td>
                    <td
                      class="px-3 py-2 font-medium"
                      :class="
                        calcularDescontoDetalhe(parcela) > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-400'
                      "
                    >
                      {{ formatMoney(calcularDescontoDetalhe(parcela)) }}
                    </td>
                    <td class="px-3 py-2 text-gray-700 dark:text-gray-300">
                      {{ nomeBaixador(parcela) }}
                    </td>
                    <td class="px-3 py-2">
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 font-medium capitalize"
                        :class="statusBadgeClass(parcela.status || 'pago')"
                      >
                        {{ formatStatus(parcela.status || 'pago') }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Parcelas não pagas / pendentes -->
          <div>
            <h3 class="mb-2 text-sm font-semibold text-gray-800 dark:text-white/90">
              Parcelas não pagas ({{ parcelasPendentesDetalhes.length }})
            </h3>
            <div class="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
              <table class="min-w-full text-left text-xs">
                <thead
                  class="border-b border-gray-100 font-semibold uppercase text-gray-500 dark:border-gray-800 dark:text-gray-400"
                >
                  <tr>
                    <th class="px-3 py-2">#</th>
                    <th class="px-3 py-2">Vencimento</th>
                    <th class="px-3 py-2">Valor</th>
                    <th class="px-3 py-2">Pago</th>
                    <th class="px-3 py-2">Desconto</th>
                    <th class="px-3 py-2">Saldo restante</th>
                    <th class="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                  <tr v-if="parcelasPendentesDetalhes.length === 0">
                    <td colspan="7" class="px-3 py-4 text-center text-gray-500 dark:text-gray-400">
                      Não há parcelas pendentes.
                    </td>
                  </tr>
                  <tr
                    v-for="(parcela, idx) in parcelasPendentesDetalhes"
                    :key="parcela.id ?? `pend-${idx}`"
                  >
                    <td class="px-3 py-2 font-mono">
                      {{ parcela.numero ?? parcela.numero_parcela ?? idx + 1 }}
                    </td>
                    <td class="px-3 py-2">{{ formatDate(parcela.vencimento) }}</td>
                    <td class="px-3 py-2 font-medium">{{ formatMoney(parcela.valor) }}</td>
                    <td class="px-3 py-2">{{ formatMoney(parcela.valor_pago) }}</td>
                    <td
                      class="px-3 py-2 font-medium"
                      :class="
                        calcularDescontoDetalhe(parcela) > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-400'
                      "
                    >
                      {{ formatMoney(calcularDescontoDetalhe(parcela)) }}
                    </td>
                    <td class="px-3 py-2 font-semibold">
                      {{ formatMoney(calcularSaldoRestanteDetalhe(parcela)) }}
                    </td>
                    <td class="px-3 py-2">
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 font-medium capitalize"
                        :class="statusBadgeClass(parcela.status || 'pendente')"
                      >
                        {{ formatStatus(parcela.status || 'pendente') }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <p
          v-if="emprestimoSelecionado.observacoes"
          class="mt-5 whitespace-pre-line rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400"
        >
          <strong class="text-gray-800 dark:text-white/90">Observações:</strong>
          {{ emprestimoSelecionado.observacoes }}
        </p>
      </div>
    </div>
  </div>
</template>