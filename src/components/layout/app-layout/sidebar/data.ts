import {
  BoxIcon,
  CalendarIcon,
  LayoutGridIcon,
  ListIcon,
  PageIcon,
  PieChartIcon,
  PluginIcon,
  TableIcon,
  UserCircleIcon,
} from '@/icons/layout'
import type { NavItem } from './types'

export const MANAGER_BLOCKED_PATHS = ['/', '/financeiro/pagamento']

interface StoredUser {
  roles?: unknown
}

export function normalizePath(path: string): string {
  if (path === '/') return '/'
  return path.replace(/\/+$/, '')
}

export function hasManagerRole(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw =
      window.sessionStorage.getItem('user') ?? window.localStorage.getItem('user')
    if (!raw) return false
    const parsed = JSON.parse(raw) as StoredUser
    return Array.isArray(parsed?.roles) && parsed.roles.includes('manager')
  } catch {
    return false
  }
}

export function isBlockedForManager(path?: string): boolean {
  if (!path || !hasManagerRole()) return false
  const normalized = normalizePath(path)

  return MANAGER_BLOCKED_PATHS.some((blocked) => {
    const normalizedBlocked = normalizePath(blocked)
    return (
      normalized === normalizedBlocked ||
      (normalizedBlocked !== '/' && normalized.startsWith(`${normalizedBlocked}/`))
    )
  })
}

const rawNavItems: NavItem[] = [
  {
    icon: 'lucide:layout-grid',
    name: 'Dashboard',
    path: '/dashboard',
  },
  {
    icon: 'lucide:users',
    name: 'Clientes',
    path: '/cliente/',
  },
  {
    icon: 'lucide:hand-coins',
    name: 'Empréstimos',
    path: '/emprestimos/',
  },
  {
    icon: 'lucide:wallet',
    name: 'Pagamentos',
    path: '/financeiro/pagamento',
  },
  // {
  //   icon: 'lucide:link-2',
  //   name: 'Gerar link',
  //   path: '/cliente/gerar-link',
  // },
]

function filterSubItems(
  items: NonNullable<NavItem['subItems']>,
): NonNullable<NavItem['subItems']> {
  return items.filter((sub) => !isBlockedForManager(sub.path))
}

export function getNavItems(): NavItem[] {
  return rawNavItems
    .filter((item) => !isBlockedForManager(item.path))
    .map((item) => ({
      ...item,
      subItems: item.subItems ? filterSubItems(item.subItems) : undefined,
    }))
}

export const navItems: NavItem[] = getNavItems()

export const othersItems: NavItem[] = []