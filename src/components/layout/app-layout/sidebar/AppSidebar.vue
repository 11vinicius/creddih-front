<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  useSidebar,
} from '@/components/ui/sidebar'
import { clearAuth } from '@/services/api'
import { navItems } from './data'
import AppSidebarHeader from './SidebarHeader.vue'
import SidebarNavGroup from './SidebarNavGroup.vue'
import type { MenuType, NavItem } from './types'

interface StoredUser {
  id: number
  name: string
  email: string
  whatsapp?: string
  cpf?: string
  roles?: string[]
}

const getStoredUser = (): StoredUser | null => {
  try {
    const raw = sessionStorage.getItem('user')
    return raw ? (JSON.parse(raw) as StoredUser) : null
  } catch {
    return null
  }
}

const user = ref<StoredUser | null>(getStoredUser())

const formatCpf = (cpf: string) => {
  const digits = cpf.replace(/\D/g, '')
  if (digits.length !== 11) return cpf
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

const secondaryInfo = computed(() => {
  if (!user.value) return ''
  if (user.value.cpf) return `CPF: ${formatCpf(user.value.cpf)}`
  return user.value.email
})

const router = useRouter()

const menuSections: { type: MenuType; label: string; items: NavItem[] }[] = [
  { type: 'main', label: 'Menu', items: navItems },
]

const findMatchingSubmenu = (path: string) => {
  for (const section of menuSections) {
    for (let index = 0; index < section.items.length; index++) {
      const nav = section.items[index]
      if (nav.subItems?.some((subItem) => subItem.path === path)) {
        return { type: section.type, index }
      }
    }
  }
  return null
}

async function handleLogout() {
  clearAuth()
  await router.push('/signin')
}

const route = useRoute()
const { open, isMobile, isHovered } = useSidebar()

const pathname = computed(() => route.path)

const showContent = computed(() => open.value || isHovered.value || isMobile.value)

const openSubmenu = ref<{ type: MenuType; index: number } | null>(
  findMatchingSubmenu(pathname.value),
)

watch(pathname, (path) => {
  openSubmenu.value = findMatchingSubmenu(path)
})

const handleSubmenuToggle = (index: number, menuType: MenuType) => {
  const prevOpenSubmenu = openSubmenu.value
  if (prevOpenSubmenu && prevOpenSubmenu.type === menuType && prevOpenSubmenu.index === index) {
    openSubmenu.value = null
    return
  }
  openSubmenu.value = { type: menuType, index }
}
</script>

<template>
  <Sidebar side="left" collapsible="icon">
    <AppSidebarHeader :show-content="showContent" />

    <SidebarContent class="overflow-y-auto px-5 duration-300 ease-linear">
      <nav class="mb-6">
        <div class="flex flex-col gap-4">
          <SidebarNavGroup
            v-for="section in menuSections"
            :key="section.type"
            :label="section.label"
            :menu-type="section.type"
            :items="section.items"
            :open-submenu="openSubmenu"
            :show-content="showContent"
            :pathname="pathname"
            @toggle-submenu="handleSubmenuToggle"
          />
        </div>
      </nav>
      <!-- <SidebarWidget v-if="showContent" /> -->
    </SidebarContent>

    <div data-slot="sidebar-footer" class="mt-auto space-y-3 border-t px-5 py-4">
      <div
        v-if="user"
        class="flex items-center gap-3 overflow-hidden"
        :class="showContent ? 'justify-start' : 'justify-center'"
      >
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon icon="lucide:user" class="h-5 w-5" />
        </div>
        <div v-if="showContent" class="flex min-w-0 flex-col">
          <span class="truncate text-sm font-medium leading-tight">
            {{ user.name }}
          </span>
          <span class="truncate text-xs text-muted-foreground">
            {{ secondaryInfo }}
          </span>
        </div>
      </div>

      <Button
        class="w-full justify-center gap-2"
        size="lg"
        type="button"
        variant="outline"
        @click="handleLogout"
      >
        <Icon icon="lucide:log-out" class="h-5 w-5 shrink-0" />
        <span v-if="showContent">Sair</span>
      </Button>
    </div>
  </Sidebar>
</template>