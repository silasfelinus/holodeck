// Unreal vault on the tablet: the packs downloaded to the PC's Fab vault that
// are not in Holodeck yet, five to a page, with Import for the chosen one.
// Pure, so the layout and hit testing are unit tested.
import type { Rect } from './desktopLayout.ts'

/** The Assets page's button that opens the vault list. */
export const VAULT_TABLET_ENTRY: Rect = { x: 392, y: 220, width: 344, height: 56 }
export const VAULT_ROWS = 5
export function vaultRowRect(index: number): Rect { return { x: 32, y: 196 + index * 46, width: 704, height: 42 } }

export type VaultTabletAction = 'vault-prev' | 'vault-filter' | 'vault-search' | 'vault-next' | 'vault-refresh' | 'vault-import' |
  'vault-confirm' | 'vault-cancel' | 'vault-row-0' | 'vault-row-1' | 'vault-row-2' | 'vault-row-3' | 'vault-row-4'
export const VAULT_TABLET_BUTTONS: Record<Exclude<VaultTabletAction, 'vault-confirm' | 'vault-cancel' | `vault-row-${number}`>, Rect> = {
  'vault-prev': { x: 32, y: 426, width: 80, height: 36 },
  'vault-filter': { x: 122, y: 426, width: 180, height: 36 },
  'vault-search': { x: 312, y: 426, width: 240, height: 36 },
  'vault-next': { x: 562, y: 426, width: 80, height: 36 },
  'vault-refresh': { x: 652, y: 426, width: 84, height: 36 },
  'vault-import': { x: 32, y: 468, width: 470, height: 38 },
}
/** Back to the Assets page. */
export const VAULT_BACK: Rect = { x: 512, y: 468, width: 224, height: 38 }

const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
export function vaultTabletActionAt(x: number, y: number, reviewing = false): VaultTabletAction | 'assets' | null {
  if (reviewing) {
    if (inside(VAULT_TABLET_BUTTONS['vault-import'], x, y)) return 'vault-cancel'
    if (inside(VAULT_BACK, x, y)) return 'vault-confirm'
    return null
  }
  for (let i = 0; i < VAULT_ROWS; i++) if (inside(vaultRowRect(i), x, y)) return ('vault-row-' + i) as VaultTabletAction
  for (const [action, rect] of Object.entries(VAULT_TABLET_BUTTONS)) if (inside(rect, x, y)) return action as VaultTabletAction
  if (inside(VAULT_BACK, x, y)) return 'assets'
  return null
}
export function isVaultTabletAction(action: unknown): action is VaultTabletAction {
  return typeof action === 'string' && (Object.hasOwn(VAULT_TABLET_BUTTONS, action) || action === 'vault-confirm' || action === 'vault-cancel' || /^vault-row-[0-4]$/.test(action))
}

export type VaultTabletRow = { id: string; name: string; label: string; selected: boolean; selectable: boolean }
export type VaultTabletState = {
  /** The vault is switched on at the PC and this account may see it. */
  available: boolean
  status: string
  rows: VaultTabletRow[]
  page: number
  pages: number
  filterLabel: string
  query: string
  importLabel: string
  canImport: boolean
  review: string[] | null
  busy: boolean
}
export function vaultPages(count: number) { return Math.max(1, Math.ceil(count / VAULT_ROWS)) }
