<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import { api } from '@/services/api'
import {
  Card,
  CardContent,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'

interface ClienteInfo {
  id: number | null
  nome: string
  telefone: string | null
  convenio?: string | null
}

interface MensagemEnviadaItem {
  id: number
  status: string
  category: string | null
  session_key: string | null
  sent_at: string | null
  created_at: string | null
  message: string | null
  installment_id: number | null
  parcela_numero: number | string | null
  contrato_id: number | null
  contrato_codigo: string | null
  cliente: ClienteInfo
}

interface GrupoConversa {
  chave: string
  clienteId: number | null
  nome: string
  telefoneFormatado: string
  telefoneRaw: string
  convenio: string
  sessionKey: string
  ultimaHora: string
  ultimaDataOrdenacao: number
  ultimaMensagem: string
  totalMensagens: number
  mensagens: MensagemEnviadaItem[]
}

const ENDPOINT_MENSAGENS_ENVIADAS = '/whatsapp/automacao/mensagens-enviadas'

const itens = ref<MensagemEnviadaItem[]>([])
const loading = ref(false)
const erro = ref<string | null>(null)

const busca = ref('')
const sessaoSelecionada = ref('')
const paginaAtual = ref(1)
const totalPaginas = ref(1)
const totalRegistros = ref(0)
const perPage = 100

const conversaSelecionada = ref<GrupoConversa | null>(null)
const copiado = ref(false)

function formatarTelefone(raw: string | null | undefined): string {
  if (!raw) return 'Sem telefone'
  const digitos = raw.replace(/\D/g, '')
  const semDdi = digitos.startsWith('55') && digitos.length > 11 ? digitos.slice(2) : digitos
  if (semDdi.length === 11) {
    return `(${semDdi.slice(0, 2)}) ${semDdi.slice(2, 7)}-${semDdi.slice(7)}`
  }
  if (semDdi.length === 10) {
    return `(${semDdi.slice(0, 2)}) ${semDdi.slice(2, 6)}-${semDdi.slice(6)}`
  }
  return raw
}

function formatarHora(iso: string | null | undefined): string {
  if (!iso) return '--:--'
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return '--:--'
  return data.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
}

function extrairConvenio(item: MensagemEnviadaItem): string {
  const direto = item.cliente?.convenio?.trim()
  if (direto) return direto
  if (item.session_key?.trim()) return item.session_key.trim()
  return 'Geral'
}

function inicialNome(nome: string): string {
  const limpo = (nome || 'C').trim()
  return limpo.charAt(0).toUpperCase() || 'C'
}

async function carregarMensagens(page = 1) {
  loading.value = true
  erro.value = null

  try {
    const params: Record<string, string | number> = {
      page,
      per_page: perPage,
    }
    if (sessaoSelecionada.value.trim()) {
      params.session_key = sessaoSelecionada.value.trim()
    }

    const { data } = await api.get(ENDPOINT_MENSAGENS_ENVIADAS, { params })

    const lista: MensagemEnviadaItem[] = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.logs)
        ? data.logs
        : []

    itens.value = lista
    paginaAtual.value = Number(data?.meta?.current_page ?? page)
    totalPaginas.value = Number(data?.meta?.last_page ?? 1)
    totalRegistros.value = Number(data?.meta?.total ?? lista.length)
  } catch (err: any) {
    erro.value =
      err?.response?.data?.message ||
      'Não foi possível carregar as mensagens enviadas.'
  } finally {
    loading.value = false
  }
}

const gruposFiltrados = computed<GrupoConversa[]>(() => {
  const mapa = new Map<string, GrupoConversa>()

  for (const item of itens.value) {
    const clienteId = item.cliente?.id ?? null
    const nome = item.cliente?.nome?.trim() || 'Cliente'
    const telefoneRaw = item.cliente?.telefone || ''
    const convenio = extrairConvenio(item)
    const sessionKey = item.session_key || 'default'
    const chave = clienteId ? `cli-${clienteId}` : `${nome}-${telefoneRaw}-${sessionKey}`

    const dataRef = item.sent_at || item.created_at || ''
    const timestamp = dataRef ? new Date(dataRef).getTime() : 0

    let grupo = mapa.get(chave)
    if (!grupo) {
      grupo = {
        chave,
        clienteId,
        nome,
        telefoneRaw,
        telefoneFormatado: formatarTelefone(telefoneRaw),
        convenio,
        sessionKey,
        ultimaHora: formatarHora(dataRef),
        ultimaDataOrdenacao: timestamp,
        ultimaMensagem: item.message || '',
        totalMensagens: 0,
        mensagens: [],
      }
      mapa.set(chave, grupo)
    }

    grupo.mensagens.push(item)
    grupo.totalMensagens += 1

    if (timestamp >= grupo.ultimaDataOrdenacao) {
      grupo.ultimaDataOrdenacao = timestamp
      grupo.ultimaHora = formatarHora(dataRef)
      grupo.ultimaMensagem = item.message || grupo.ultimaMensagem
    }
  }

  const termo = busca.value.trim().toLowerCase()

  return Array.from(mapa.values())
    .filter((grupo) => {
      if (!termo) return true
      const digitosTermo = termo.replace(/\D/g, '')
      const matchTexto =
        grupo.nome.toLowerCase().includes(termo) ||
        grupo.convenio.toLowerCase().includes(termo) ||
        grupo.ultimaMensagem.toLowerCase().includes(termo)
      const matchTelefone =
        digitosTermo.length > 0 && grupo.telefoneRaw.replace(/\D/g, '').includes(digitosTermo)
      return matchTexto || matchTelefone
    })
    .sort((a, b) => b.ultimaDataOrdenacao - a.ultimaDataOrdenacao)
})

function abrirConversa(grupo: GrupoConversa) {
  conversaSelecionada.value = grupo
  copiado.value = false
}

function fecharConversa() {
  conversaSelecionada.value = null
}

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
    copiado.value = true
    setTimeout(() => {
      copiado.value = false
    }, 2000)
  } catch {
    copiado.value = false
  }
}

watch(sessaoSelecionada, () => {
  carregarMensagens(1)
})

onMounted(() => {
  carregarMensagens(1)
})
</script>

<template>
  <AdminLayout>
    <div class="mx-auto w-full max-w-6xl space-y-4 px-2 py-4 sm:px-4">
      <!-- Barra de pesquisa -->
      <Card class="border-slate-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <CardContent class="p-4">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div class="relative flex-1">
              <Icon
                icon="lucide:search"
                class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                v-model="busca"
                type="text"
                placeholder="Pesquisar cliente, telefone ou convénio"
                class="pl-10"
              />
            </div>

            <button
              type="button"
              :disabled="loading"
              class="inline-flex h-11 items-center justify-center rounded-[10px] border border-slate-200 bg-white px-3 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
              title="Atualizar"
              @click="carregarMensagens(paginaAtual)"
            >
              <Icon
                icon="lucide:refresh-cw"
                class="h-4 w-4"
                :class="{ 'animate-spin': loading }"
              />
            </button>
          </div>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-gray-400">
            <span>
              A mostrar clientes que já receberam mensagens. A pesquisa aceita nome, telefone e convénio.
            </span>
            <span v-if="totalRegistros > 0" class="font-medium text-slate-600 dark:text-gray-300">
              {{ gruposFiltrados.length }} cliente(s) · {{ totalRegistros }} envio(s)
            </span>
          </div>
        </CardContent>
      </Card>

      <!-- Estado de erro -->
      <div
        v-if="erro"
        class="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
      >
        <div class="flex items-center gap-2">
          <Icon icon="lucide:alert-circle" class="h-4 w-4 shrink-0" />
          <span>{{ erro }}</span>
        </div>
        <button
          type="button"
          class="font-medium underline"
          @click="carregarMensagens(paginaAtual)"
        >
          Tentar novamente
        </button>
      </div>

      <!-- Carregamento -->
      <Card v-if="loading && itens.length === 0" class="border-slate-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <CardContent class="space-y-3 p-4">
          <div
            v-for="n in 5"
            :key="n"
            class="flex animate-pulse items-center gap-3 rounded-lg p-2"
          >
            <div class="h-10 w-10 rounded-full bg-slate-200 dark:bg-gray-800" />
            <div class="flex-1 space-y-2">
              <div class="h-3.5 w-44 rounded bg-slate-200 dark:bg-gray-800" />
              <div class="h-3 w-72 rounded bg-slate-100 dark:bg-gray-800/70" />
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Lista de conversas -->
      <Card v-else class="overflow-hidden border-slate-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <div
          v-if="gruposFiltrados.length === 0"
          class="flex flex-col items-center justify-center px-6 py-14 text-center"
        >
          <Icon icon="lucide:message-square-off" class="mb-2 h-8 w-8 text-slate-300 dark:text-gray-600" />
          <p class="text-sm font-medium text-slate-700 dark:text-gray-200">Nenhuma mensagem enviada encontrada</p>
          <p class="mt-1 text-xs text-slate-400 dark:text-gray-500">
            Ajuste a pesquisa ou aguarde novos envios concluídos na fila.
          </p>
        </div>

        <ul v-else class="divide-y divide-slate-100 dark:divide-gray-800">
          <li
            v-for="grupo in gruposFiltrados"
            :key="grupo.chave"
            class="cursor-pointer px-4 py-3.5 transition hover:bg-slate-50/90 dark:hover:bg-gray-800/60"
            @click="abrirConversa(grupo)"
          >
            <div class="flex items-start gap-3.5">
              <!-- Avatar -->
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600 dark:bg-gray-800 dark:text-gray-200"
              >
                {{ inicialNome(grupo.nome) }}
              </div>

              <!-- Conteúdo principal -->
              <div class="min-w-0 flex-1">
                <div class="flex items-baseline justify-between gap-3">
                  <h3 class="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {{ grupo.nome }}
                  </h3>
                  <div class="flex shrink-0 items-center gap-4 text-xs text-slate-400 dark:text-gray-500">
                    <span>{{ grupo.ultimaHora }}</span>
                    <span class="hidden sm:inline">{{ grupo.ultimaHora }}</span>
                  </div>
                </div>

                <div class="mt-0.5 flex items-center justify-between gap-3">
                  <div class="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-gray-400">
                    <span>{{ grupo.telefoneFormatado }}</span>
                    <span class="text-slate-300 dark:text-gray-600">•</span>
                    <span class="font-medium text-slate-600 dark:text-gray-300">{{ grupo.convenio }}</span>
                    <span v-if="grupo.telefoneRaw" class="text-slate-400 dark:text-gray-500">
                      • {{ grupo.telefoneRaw }}
                    </span>
                  </div>

                  <span
                    class="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30"
                  >
                    {{ grupo.totalMensagens }} msg
                  </span>
                </div>

                <p class="mt-1 truncate text-xs text-slate-500 dark:text-gray-400">
                  {{ grupo.ultimaMensagem || 'Sem conteúdo registado.' }}
                </p>
              </div>
            </div>
          </li>
        </ul>

        <!-- Paginação -->
        <div
          v-if="totalPaginas > 1"
          class="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600 dark:border-gray-800 dark:bg-gray-900/80 dark:text-gray-300"
        >
          <span>Página {{ paginaAtual }} de {{ totalPaginas }}</span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              :disabled="paginaAtual <= 1 || loading"
              class="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700"
              @click="carregarMensagens(paginaAtual - 1)"
            >
              Anterior
            </button>
            <button
              type="button"
              :disabled="paginaAtual >= totalPaginas || loading"
              class="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700"
              @click="carregarMensagens(paginaAtual + 1)"
            >
              Seguinte
            </button>
          </div>
        </div>
      </Card>

      <!-- Modal de histórico completo do cliente -->
      <div
        v-if="conversaSelecionada"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
        @click.self="fecharConversa"
      >
        <div class="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-900">
          <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-gray-800">
            <div class="flex items-center gap-3">
              <div class="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {{ inicialNome(conversaSelecionada.nome) }}
              </div>
              <div>
                <h2 class="text-sm font-semibold text-slate-900 dark:text-white">
                  {{ conversaSelecionada.nome }}
                </h2>
                <p class="text-xs text-slate-500 dark:text-gray-400">
                  {{ conversaSelecionada.telefoneFormatado }} · {{ conversaSelecionada.convenio }}
                </p>
              </div>
            </div>

            <button
              type="button"
              class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              @click="fecharConversa"
            >
              <Icon icon="lucide:x" class="h-5 w-5" />
            </button>
          </div>

          <div class="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-5 dark:bg-gray-950/60">
            <div
              v-for="msg in conversaSelecionada.mensagens"
              :key="msg.id"
              class="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-gray-800 dark:bg-gray-900"
            >
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-gray-400">
                <div class="flex items-center gap-2">
                  <span class="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {{ msg.status }}
                  </span>
                  <span v-if="msg.contrato_codigo" class="font-medium text-slate-700 dark:text-gray-200">
                    Contrato {{ msg.contrato_codigo }}
                  </span>
                  <span v-if="msg.parcela_numero">
                    Parcela #{{ msg.parcela_numero }}
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  <span>{{ formatarHora(msg.sent_at || msg.created_at) }}</span>
                  <button
                    v-if="msg.message"
                    type="button"
                    class="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    @click="copiarTexto(msg.message)"
                  >
                    <Icon icon="lucide:copy" class="h-3 w-3" />
                    {{ copiado ? 'Copiado' : 'Copiar' }}
                  </button>
                </div>
              </div>

              <pre class="font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-gray-200">{{ msg.message || 'Sem conteúdo.' }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>