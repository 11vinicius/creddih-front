<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { useSidebar } from '@/composables/useSidebar'
import { HorizontalDotsIcon, MenuTwoIcon, SearchIcon, XIcon } from '@/icons/layout'
import ThemeToggleButton from '../../header/theme-toggler/ThemeToggler.vue'
import { cn } from '@/utils/cn'

interface SessionUser {
  id: number
  name: string
  email: string
  whatsapp?: string
  cpf?: string
  roles?: string[]
}

const inputRef = ref<InstanceType<typeof InputGroupInput> | null>(null)
const isApplicationMenuOpen = ref(false)
const { openMobile, toggleSidebar } = useSidebar()

const sessionUser = ref<SessionUser | null>(null)

const loadSessionUser = () => {
  try {
    const raw = window.sessionStorage.getItem('user')
    sessionUser.value = raw ? (JSON.parse(raw) as SessionUser) : null
  } catch {
    sessionUser.value = null
  }
}

const formatCpf = (cpf: string) => {
  const digits = cpf.replace(/\D/g, '')
  if (digits.length !== 11) return cpf
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

const secondaryInfo = computed(() => {
  if (!sessionUser.value) return ''
  if (sessionUser.value.cpf) return `CPF: ${formatCpf(sessionUser.value.cpf)}`
  return sessionUser.value.email
})

const isAdmin = computed(() => {
  const roles = sessionUser.value?.roles ?? []
  return roles.some((role) => role.toLowerCase() === 'admin')
})

const toggleApplicationMenu = () => {
  isApplicationMenuOpen.value = !isApplicationMenuOpen.value
}

const handleKeyDown = (event: KeyboardEvent) => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
    event.preventDefault()
    inputRef.value?.focus()
  }
}

onMounted(() => {
  loadSessionUser()
  document.addEventListener('keydown', handleKeyDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <header
    class="sticky top-0 z-50 flex w-full shrink-0 border-gray-200 bg-white xl:border-b dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="flex grow flex-col items-center justify-between xl:flex-row xl:px-6">
      <!-- Left side content -->
      <div
        class="flex w-full items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 sm:gap-4 xl:justify-normal xl:border-b-0 xl:px-0 xl:py-4 dark:border-gray-800"
      >
        <Button
          variant="outline"
          size="icon"
          aria-label="Toggle Sidebar"
          class="flex h-10 w-10 items-center justify-center rounded-lg border-gray-200 text-gray-500 hover:bg-gray-100 xl:h-11 xl:w-11 dark:border-gray-800 dark:text-gray-400 dark:hover:bg-gray-800"
          @click="toggleSidebar"
        >
          <XIcon v-if="openMobile" class="size-5" />
          <MenuTwoIcon v-else class="size-5" />
        </Button>
      </div>

      <!-- Right side content -->
      <div
        class="flex w-full items-center justify-end gap-3 px-3 py-2.5 xl:w-auto xl:px-0 xl:py-0"
      >
        <!-- <ThemeToggleButton /> -->

        <!-- Dados do usuário -->
        <div
          v-if="sessionUser"
          class="flex items-center gap-2.5 pr-1 text-right"
        >
          <div class="flex min-w-0 flex-col leading-tight">
            <span class="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
              {{ sessionUser.name }}
            </span>
            <span class="truncate text-xs text-gray-500 dark:text-gray-400">
              {{ secondaryInfo }}
            </span>
          </div>
          <div
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="size-4"
              aria-hidden="true"
            >
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
        </div>

        <Button
          v-if="isAdmin"
          as-child
          variant="outline"
          size="icon"
          aria-label="Configurações"
          title="Configurações"
          class="flex h-10 w-10 items-center justify-center rounded-lg border-gray-200 text-gray-500 hover:bg-gray-100 xl:h-11 xl:w-11 dark:border-gray-800 dark:text-gray-400 dark:hover:bg-gray-800"
        >
          <RouterLink to="/configuracao">
            <!-- Ícone de engrenagem (substitua pelo seu SettingsIcon de @/icons/layout se tiver) -->
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="size-5"
              aria-hidden="true"
            >
              <path
                d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
              />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </RouterLink>
        </Button>
      </div>
    </div>
  </header>
</template>