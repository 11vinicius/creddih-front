<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import AdminLayout from '@/components/layout/AdminLayout.vue'

interface ParcelaItem {
  id: number
  emprestimo_id: number
  numero: number
  vencimento: string
  valor: number | string
  valor_pago?: number | string | null
  data_pagamento?: string | null
  status: string
  saldo_restante?: number | string | null
}

interface EmprestimoResponse {
  id: number
  cliente_id: number | string
  valor_principal: number | string
  valor_total?: number | string
  status: string
  parcelas?: ParcelaItem[]
}

const route = useRoute()
const router = useRouter()

const emprestimoId = computed(() => {
  const id = Number(route.params.id)
  return Number.isFinite(id) && id > 0 ? id : null
})

const isLoading = ref(false)
const isSubmittingId = ref<number | null>(null)
const emprestimo = ref<EmprestimoResponse | null>(null)
const parcelas = ref<ParcelaItem[]>([])
const successMessage = ref('')
const errorMessage = ref('')

// Controle do modal simples de baixa
const parcelaSelecionada = ref<ParcelaItem | null>(null)
const valorPagoInput = ref('')
const dataPagamentoInput = ref(new Date().toISOString().slice(0, 10))

function toNumber(valor: number | string | null | undefined): number {
  const num = Number(valor ?? 0)
  return Number.isFinite(num) ? num : 0
}

function formatarMoeda(valor: number | string | null | undefined): string {
  return toNumber(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatarData(dataISO?: string | null): string {
  if (!dataISO) return '-'
  const [y, m, d] = dataISO.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : dataISO
}

function isPaga(status?: string): boolean {
  return (status || '').toLowerCase() === 'pago'
}

function calcularDescontoParcela(parcela: ParcelaItem): number {
  if (!isPaga(parcela.status)) return 0

  const valor = toNumber(parcela.valor)
  const valorPago = toNumber(parcela.valor_pago)
  const desconto = valor - valorPago

  return desconto > 0.009 ? Number(desconto.toFixed(2)) : 0
}

function isQuitadaComDesconto(parcela: ParcelaItem): boolean {
  return calcularDescontoParcela(parcela) > 0
}

function calcularSaldoRestante(parcela: ParcelaItem): number {
  if (isPaga(parcela.status)) return 0

  if (parcela.saldo_restante !== undefined && parcela.saldo_restante !== null) {
    return Math.max(0, Number(toNumber(parcela.saldo_restante).toFixed(2)))
  }

  const saldo = toNumber(parcela.valor) - toNumber(parcela.valor_pago)
  return Math.max(0, Number(saldo.toFixed(2)))
}

const totalParcelas = computed(() => parcelas.value.length)
const totalPagas = computed(() => parcelas.value.filter(p => isPaga(p.status)).length)
const totalPendentes = computed(() => totalParcelas.value - totalPagas.value)

async function carregarEmprestimo() {
  if (!emprestimoId.value) return

  isLoading.value = true
  errorMessage.value = ''

  try {
    const { data } = await api.get(`/emprestimos/${emprestimoId.value}`)
    const payload: EmprestimoResponse | undefined = data?.data ?? data

    if (!payload) {
      errorMessage.value = 'Empréstimo não encontrado.'
      return
    }

    emprestimo.value = payload
    parcelas.value = Array.isArray(payload.parcelas) ? payload.parcelas : []
  } catch (error) {
    if (isAxiosError(error)) {
      errorMessage.value =
        error.response?.data?.message ||
        `Erro ao carregar parcelas (HTTP ${error.response?.status ?? 'rede'}).`
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isLoading.value = false
  }
}

function abrirModalBaixa(parcela: ParcelaItem) {
  parcelaSelecionada.value = parcela
  valorPagoInput.value = String(calcularSaldoRestante(parcela))
  dataPagamentoInput.value = new Date().toISOString().slice(0, 10)
  successMessage.value = ''
  errorMessage.value = ''
}

function fecharModalBaixa() {
  parcelaSelecionada.value = null
}

async function confirmarBaixa() {
  const parcela = parcelaSelecionada.value
  if (!parcela) return

  isSubmittingId.value = parcela.id
  successMessage.value = ''
  errorMessage.value = ''

  try {
    const { data } = await api.patch(`/parcelas/${parcela.id}/baixar`, {
      valor_pago: Number(valorPagoInput.value) || calcularSaldoRestante(parcela),
      data_pagamento: dataPagamentoInput.value,
    })

    const atualizadas: ParcelaItem[] = Array.isArray(data?.parcelas_atualizadas)
      ? data.parcelas_atualizadas
      : data?.data
        ? [data.data]
        : []

    if (atualizadas.length > 0) {
      for (const item of atualizadas) {
        const idx = parcelas.value.findIndex(p => p.id === item.id)
        if (idx !== -1) {
          parcelas.value[idx] = { ...parcelas.value[idx], ...item }
        }
      }
    } else {
      await carregarEmprestimo()
    }

    successMessage.value = data?.message || 'Parcela baixada (quitada) com sucesso.'
    fecharModalBaixa()
  } catch (error) {
    if (isAxiosError(error)) {
      errorMessage.value =
        error.response?.data?.message ||
        `Erro ao baixar parcela (HTTP ${error.response?.status ?? 'rede'}).`
    } else {
      errorMessage.value = 'Erro ao conectar com o servidor.'
    }
  } finally {
    isSubmittingId.value = null
  }
}

watch(
  emprestimoId,
  (id) => {
    if (id) carregarEmprestimo()
  },
  { immediate: true },
)
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-6xl mx-auto p-4 sm:p-6">
      <!-- Cabeçalho -->
      <div class="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold">
            Baixar parcelas {{ emprestimoId ? `— Empréstimo #${emprestimoId}` : '' }}
          </h1>
          <p class="text-sm text-gray-500">
            Consulte o status das parcelas e registre a quitação.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          class="w-full sm:w-auto cursor-pointer"
          @click="router.push('/emprestimos')"
        >
          Voltar para empréstimos
        </Button>
      </div>

      <!-- Alertas -->
      <div class="mb-6 flex flex-col gap-3">
        <Alert v-if="successMessage" variant="success">
          <AlertTitle>Sucesso</AlertTitle>
          <AlertDescription>{{ successMessage }}</AlertDescription>
        </Alert>

        <Alert v-if="errorMessage" variant="destructive">
          <AlertTitle>Erro</AlertTitle>
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>
      </div>

      <!-- Carregando -->
      <div v-if="isLoading" class="py-12 text-center text-sm text-gray-500">
        Carregando parcelas...
      </div>

      <template v-else>
        <!-- Resumo rápido -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div class="rounded-lg border p-4">
            <p class="text-xs text-gray-500">Total de parcelas</p>
            <p class="text-xl font-semibold">{{ totalParcelas }}</p>
          </div>
          <div class="rounded-lg border p-4">
            <p class="text-xs text-gray-500">Pagas</p>
            <p class="text-xl font-semibold text-green-600">{{ totalPagas }}</p>
          </div>
          <div class="rounded-lg border p-4">
            <p class="text-xs text-gray-500">Pendentes</p>
            <p class="text-xl font-semibold text-amber-600">{{ totalPendentes }}</p>
          </div>
        </div>

        <!-- Mobile: cards verticais sem rolagem lateral -->
        <div class="divide-y divide-gray-200 border rounded-lg bg-white md:hidden">
          <div
            v-if="parcelas.length === 0"
            class="p-6 text-center text-sm text-gray-500"
          >
            Nenhuma parcela encontrada para este empréstimo.
          </div>

          <div
            v-for="parcela in parcelas"
            :key="`m-${parcela.id}`"
            class="space-y-3 p-4 text-sm"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-gray-900">Parcela #{{ parcela.numero }}</span>
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="isPaga(parcela.status)
                  ? 'bg-green-100 text-green-800'
                  : 'bg-amber-100 text-amber-800'"
              >
                {{ isPaga(parcela.status) ? 'Pago' : (parcela.status || 'Pendente') }}
              </span>
            </div>

            <div class="space-y-1.5 rounded-lg bg-gray-50 p-3 text-xs">
              <div class="flex justify-between gap-2">
                <span class="text-gray-500">Vencimento</span>
                <span class="font-medium text-gray-800">{{ formatarData(parcela.vencimento) }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="text-gray-500">Valor</span>
                <span class="font-medium text-gray-900">{{ formatarMoeda(parcela.valor) }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="text-gray-500">Valor pago</span>
                <span class="font-medium text-gray-800">{{ formatarMoeda(parcela.valor_pago) }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="text-gray-500">Saldo restante</span>
                <span class="font-semibold text-gray-900">{{ formatarMoeda(calcularSaldoRestante(parcela)) }}</span>
              </div>
              <div v-if="isQuitadaComDesconto(parcela)" class="flex justify-between gap-2">
                <span class="text-gray-500">Desconto</span>
                <span class="font-medium text-red-600">{{ formatarMoeda(calcularDescontoParcela(parcela)) }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="text-gray-500">Data pagamento</span>
                <span class="font-medium text-gray-800">{{ formatarData(parcela.data_pagamento) }}</span>
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <Button
                v-if="!isPaga(parcela.status)"
                type="button"
                size="sm"
                class="w-full cursor-pointer"
                :disabled="isSubmittingId === parcela.id"
                @click="abrirModalBaixa(parcela)"
              >
                {{ isSubmittingId === parcela.id ? 'Baixando...' : 'Baixar parcela' }}
              </Button>
              <div
                v-else
                class="py-1.5 text-center text-xs font-medium text-gray-400"
              >
                {{ isQuitadaComDesconto(parcela) ? 'Quitada c/ desconto' : 'Quitada' }}
              </div>
            </div>
          </div>
        </div>

        <!-- Desktop: tabela tradicional -->
        <div class="hidden overflow-x-auto border rounded-lg md:block">
          <table class="w-full text-sm text-left">
            <thead class="bg-gray-50 border-b">
              <tr>
                <th class="px-4 py-3 font-medium">Nº</th>
                <th class="px-4 py-3 font-medium">Vencimento</th>
                <th class="px-4 py-3 font-medium">Valor</th>
                <th class="px-4 py-3 font-medium">Valor pago</th>
                <th class="px-4 py-3 font-medium">Saldo restante</th>
                <th class="px-4 py-3 font-medium">Data pagamento</th>
                <th class="px-4 py-3 font-medium">Status</th>
                <th class="px-4 py-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-if="parcelas.length === 0"
                class="border-b last:border-b-0"
              >
                <td colspan="8" class="px-4 py-8 text-center text-gray-500">
                  Nenhuma parcela encontrada para este empréstimo.
                </td>
              </tr>

              <tr
                v-for="parcela in parcelas"
                :key="parcela.id"
                class="border-b last:border-b-0"
              >
                <td class="px-4 py-3 font-medium">{{ parcela.numero }}</td>
                <td class="px-4 py-3">{{ formatarData(parcela.vencimento) }}</td>
                <td class="px-4 py-3">{{ formatarMoeda(parcela.valor) }}</td>
                <td class="px-4 py-3">{{ formatarMoeda(parcela.valor_pago) }}</td>
                <td class="px-4 py-3">
                  <div>{{ formatarMoeda(calcularSaldoRestante(parcela)) }}</div>
                  <div
                    v-if="isQuitadaComDesconto(parcela)"
                    class="text-xs font-medium text-emerald-700"
                  >
                    Desconto: {{ formatarMoeda(calcularDescontoParcela(parcela)) }}
                  </div>
                </td>
                <td class="px-4 py-3">{{ formatarData(parcela.data_pagamento) }}</td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                    :class="isPaga(parcela.status)
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800'"
                  >
                    {{ isPaga(parcela.status) ? 'Pago' : (parcela.status || 'Pendente') }}
                  </span>
                </td>
                <td class="px-4 py-3 text-right">
                  <Button
                    v-if="!isPaga(parcela.status)"
                    type="button"
                    size="sm"
                    class="cursor-pointer"
                    :disabled="isSubmittingId === parcela.id"
                    @click="abrirModalBaixa(parcela)"
                  >
                    {{ isSubmittingId === parcela.id ? 'Baixando...' : 'Baixar parcela' }}
                  </Button>
                  <span v-else class="text-xs text-gray-400">
                    {{ isQuitadaComDesconto(parcela) ? 'Quitada c/ desconto' : 'Quitada' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <!-- Modal de confirmação -->
      <div
        v-if="parcelaSelecionada"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <div class="w-full max-w-md rounded-lg bg-white p-6 shadow-lg">
          <h2 class="text-lg font-semibold mb-1">
            Confirmar baixa da parcela #{{ parcelaSelecionada.numero }}
          </h2>
          <p class="text-sm text-gray-500 mb-4">
            Vencimento em {{ formatarData(parcelaSelecionada.vencimento) }} —
            Saldo restante: <strong>{{ formatarMoeda(calcularSaldoRestante(parcelaSelecionada)) }}</strong>
          </p>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium mb-1">Valor pago (R$)</label>
              <Input
                v-model="valorPagoInput"
                type="number"
                step="0.01"
                min="0"
              />
            </div>

            <div>
              <label class="block text-sm font-medium mb-1">Data do pagamento</label>
              <Input
                v-model="dataPagamentoInput"
                type="date"
              />
            </div>
          </div>

          <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              class="w-full sm:w-auto cursor-pointer"
              @click="fecharModalBaixa"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              class="w-full sm:w-auto cursor-pointer"
              :disabled="isSubmittingId !== null"
              @click="confirmarBaixa"
            >
              {{ isSubmittingId !== null ? 'Processando...' : 'Confirmar baixa' }}
            </Button>
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>