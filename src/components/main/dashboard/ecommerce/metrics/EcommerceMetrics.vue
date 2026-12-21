  <script setup lang="ts">
import { BoxIcon, UsersIcon } from '@/icons/layout'
import { Icon } from '@iconify/vue'

import MetricCard from './MetricCard.vue'
</script>

<template>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
    <MetricCard title="Baixas Pendentes" value="3,782" change="11.01%" direction="up">
      <template #icon>
        <Icon icon="lucide:clock-alert" class="h-5 w-5" />
      </template>
    </MetricCard>

    <MetricCard title="Aprovadas Hoje" value="5,359" change="9.05%" direction="down">
      <template #icon>
        <Icon icon="lucide:check-circle-2" class="h-5 w-5" />
      </template>
    </MetricCard>

    <MetricCard title="Rejeitadas Hoje" value="5,359" change="9.05%" direction="down">
      <template #icon>
        <Icon icon="lucide:x-circle" class="h-5 w-5" />
      </template>
    </MetricCard>

    <MetricCard title="Clientes Cadastrado" value="5,359" change="9.05%" direction="down">
      <template #icon>
        <Icon icon="lucide:users" class="h-5 w-5" />
      </template>
    </MetricCard>
  </div>
</template>
