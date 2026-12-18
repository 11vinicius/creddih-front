<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { useSidebar } from '@/composables/useSidebar'
import { HorizontalDotsIcon, MenuTwoIcon, SearchIcon, XIcon } from '@/icons/layout'
import NotificationDropdown from '../../header/notification-dropdown/NotificationDropdown.vue'
import ThemeToggleButton from '../../header/theme-toggler/ThemeToggler.vue'
import UserDropdown from '../../header/user-dropdown/UserDropdown.vue'
import { cn } from '@/utils/cn'

const inputRef = ref<InstanceType<typeof InputGroupInput> | null>(null)
const isApplicationMenuOpen = ref(false)
const { openMobile, toggleSidebar } = useSidebar()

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
        :class="
          cn(
            'flex w-full items-center justify-between gap-4 px-5 py-4 shadow-theme-md xl:flex xl:justify-end xl:px-0 xl:shadow-none',
            isApplicationMenuOpen ? 'flex' : 'hidden',
          )
        "
      >
        <div class="2xsm:gap-3 flex items-center gap-2">
          <ThemeToggleButton />
        </div>
        <UserDropdown />
      </div>
    </div>
  </header>
</template>
