<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Icon } from '@iconify/vue'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

interface WhatsAppServiceItem {
  title: string
  description: string
  icon: string
  to: string
}

const services: WhatsAppServiceItem[] = [
  {
    title: 'Cobrança',
    description: 'Acompanhe vencidos e vencem hoje com filtros e paginação rápida.',
    icon: 'lucide:circle-dollar-sign',
    to: '/whatsapp/cobranca',
  },
  {
    title: 'Conversas',
    description: 'Veja o histórico e detalhes de mensagens enviadas por cliente.',
    icon: 'lucide:message-circle',
    to: '/whatsapp/conversas',
  },
  // {
  //   title: 'Recados',
  //   description: 'Disparo direcionado para clientes quitados com instância selecionada.',
  //   icon: 'lucide:message-square',
  //   to: '/whatsapp/recados',
  // },
  {
    title: 'Instâncias',
    description: 'Crie, conecte e gerencie instâncias e convênios vinculados.',
    icon: 'lucide:monitor',
    to: '/whatsapp/instancias',
  },
]
</script>

<template>
  <AdminLayout>
    <div class="mx-auto w-full max-w-7xl space-y-5">
      <!-- Cabeçalho da Central WhatsApp -->
      <Card
        size="sm"
        class="rounded-2xl border-[#3b82f6]/20 bg-white shadow-sm dark:border-[#06b6d4]/20 dark:bg-white/[0.03]"
      >
        <CardHeader class="gap-1">
          <CardTitle class="text-xl font-semibold text-gray-900 dark:text-white">
            Central WhatsApp
          </CardTitle>
          <CardDescription class="text-sm text-gray-500 dark:text-gray-400">
            Tudo pronto para operação: cobrança, conversas, recados e gestão de instâncias em um só lugar.
          </CardDescription>
        </CardHeader>
      </Card>

      <!-- Grid de serviços -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <RouterLink
          v-for="item in services"
          :key="item.title"
          :to="item.to"
          class="group block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#06b6d4]"
        >
          <Card
            class="relative h-full gap-3 overflow-hidden rounded-2xl border-[#3b82f6]/15 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#06b6d4]/50 hover:shadow-lg hover:shadow-[#2563eb]/15 dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-[#06b6d4]/50 dark:hover:shadow-[#2563eb]/20"
          >
            <CardContent class="flex flex-col gap-3 p-0">
              <!-- Ícone principal com gradiente azul -> ciano -->
              <div
                class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-md shadow-[#2563eb]/25"
              >
                <Icon :icon="item.icon" class="h-5 w-5" />
              </div>

              <div class="space-y-1 pr-2">
                <CardTitle class="text-base font-semibold text-gray-900 transition-colors group-hover:text-[#06b6d4] dark:text-white">
                  {{ item.title }}
                </CardTitle>
                <CardDescription class="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                  {{ item.description }}
                </CardDescription>
              </div>
            </CardContent>
          </Card>
        </RouterLink>
      </div>
    </div>
  </AdminLayout>
</template>