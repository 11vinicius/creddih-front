export type MenuType = 'main' | 'others'

export interface SubItem {
  name: string
  path: string
  pro?: boolean
  new?: boolean
  target?: string
}

export interface NavItem {
  icon: string
  name: string
  path?: string
  new?: boolean
  target?: string
  subItems?: SubItem[]
}