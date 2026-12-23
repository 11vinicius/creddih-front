<script setup lang="ts">
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import ClienteForm from '@/components/clientes/ClienteForm.vue'

const router = useRouter()
</script>

<template>
  <AdminLayout>
    <div class="w-full max-w-6xl mx-auto p-6">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">Cadastro de cliente</h1>
          <p class="text-sm text-gray-500">
            Preencha os dados abaixo para cadastrar um novo cliente.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          class="cursor-pointer"
          @click="router.push('/cliente')"
        >
          Voltar para clientes
        </Button>
      </div>

      <ClienteForm submit-url="/clientes" redirect-to="/cliente" />
    </div>
  </AdminLayout>
</template>