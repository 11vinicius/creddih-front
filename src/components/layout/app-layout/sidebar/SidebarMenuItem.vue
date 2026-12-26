<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Icon } from '@iconify/vue'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { SidebarMenuItem as UiSidebarMenuItem } from '@/components/ui/sidebar'
import { ChevronDownIcon } from '@/icons/layout'
import { cn } from '@/utils/cn'
import { isBlockedForManager } from './data'
import SidebarSubmenuItem from './SidebarSubmenuItem.vue'
import type { NavItem } from './types'

interface SidebarMenuItemProps {
  nav: NavItem
  isOpen: boolean
  showContent: boolean
  pathname: string
}

const props = defineProps<SidebarMenuItemProps>()

const emit = defineEmits<{ (e: 'toggle'): void }>()

const isSubItemActive = (path: string) => path === props.pathname

const isItemBlocked = computed(() => {
  // Depende de props.pathname para reavaliar em navegações SPA
  void props.pathname
  if (props.nav.path && isBlockedForManager(props.nav.path)) return true
  if (props.nav.subItems?.length) {
    return props.nav.subItems.every((subItem) => isBlockedForManager(subItem.path))
  }
  return false
})

const visibleSubItems = computed(() => {
  void props.pathname
  return props.nav.subItems?.filter((subItem) => !isBlockedForManager(subItem.path)) ?? []
})

const hasSubItems = computed(() => Boolean(visibleSubItems.value.length))
const hasActiveChild = computed(() =>
  Boolean(visibleSubItems.value.some((subItem) => isSubItemActive(subItem.path))),
)
const isDirectActive = computed(() => Boolean(props.nav.path && props.nav.path === props.pathname))
const isItemActive = computed(() =>
  hasSubItems.value ? props.isOpen || hasActiveChild.value : isDirectActive.value,
)
const isPanelOpen = computed(() => props.showContent && props.isOpen)

const itemStateClasses = computed(() =>
  isItemActive.value
    ? 'bg-gradient-to-r from-[#2563eb] via-[#06b6d4] to-[#3b82f6] text-white shadow-md shadow-[#2563eb]/25'
    : 'text-slate-600 hover:bg-[#3b82f6]/10 hover:text-[#2563eb] dark:text-slate-300 dark:hover:bg-[#2563eb]/15 dark:hover:text-cyan-200',
)

const iconStateClasses = computed(() =>
  isItemActive.value
    ? 'text-white'
    : 'text-slate-500 group-hover:text-[#3b82f6] dark:text-slate-400 dark:group-hover:text-[#06b6d4]',
)
</script>

<template>
  <UiSidebarMenuItem v-if="!isItemBlocked">
    <Collapsible v-if="hasSubItems" :open="isPanelOpen" @update:open="emit('toggle')">
      <CollapsibleTrigger
        :class="
          cn(
            'group menu-item relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 cursor-pointer',
            itemStateClasses,
            !showContent ? 'lg:justify-center' : 'lg:justify-start',
          )
        "
      >
        <span :class="cn('shrink-0 transition-colors duration-200', iconStateClasses)">
          <Icon :icon="nav.icon" class="size-6 stroke-[1.5px]" />
        </span>
        <span v-if="showContent" class="menu-item-text truncate text-current">{{ nav.name }}</span>
        <span
          v-if="nav.new && showContent"
          :class="
            cn(
              'menu-dropdown-badge absolute end-10 ms-auto rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              isItemActive
                ? 'bg-white/20 text-white ring-1 ring-white/35'
                : 'bg-[#06b6d4]/15 text-[#2563eb] dark:bg-[#06b6d4]/20 dark:text-cyan-300',
            )
          "
        >
          new
        </span>
        <ChevronDownIcon
          v-if="showContent"
          :class="
            cn(
              'ms-auto h-5 w-5 shrink-0 transition-transform duration-200',
              isOpen ? 'rotate-180' : '',
              isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-[#3b82f6]',
            )
          "
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul class="ms-9 mt-2 space-y-1 border-s border-[#3b82f6]/25 ps-3 dark:border-[#06b6d4]/25">
          <SidebarSubmenuItem
            v-for="subItem in visibleSubItems"
            :key="subItem.name"
            :sub-item="subItem"
            :is-active="isSubItemActive(subItem.path)"
          />
        </ul>
      </CollapsibleContent>
    </Collapsible>
    <RouterLink
      v-else-if="nav.path"
      :to="nav.path"
      :target="nav.target"
      :class="
        cn(
          'group menu-item relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
          itemStateClasses,
          !showContent ? 'lg:justify-center' : 'lg:justify-start',
        )
      "
    >
      <span :class="cn('shrink-0 transition-colors duration-200', iconStateClasses)">
        <Icon :icon="nav.icon" class="size-6 stroke-[1.5px]" />
      </span>
      <span v-if="showContent" class="menu-item-text truncate text-current">{{ nav.name }}</span>
    </RouterLink>
  </UiSidebarMenuItem>
</template>
