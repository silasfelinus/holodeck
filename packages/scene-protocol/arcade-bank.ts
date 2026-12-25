import { GAMES } from './games.ts'
import type { GameId } from './games.ts'

export type CabinetKind = 'native' | 'linked' | 'preview'
export type CabinetEntry = { slug: string; game: GameId; title: string; kind: CabinetKind; deck: 'standard' | 'pinball' | 'fighter' | 'four' }
const special = [
  { slug: 'bhop-ring', game: 'bhop-ring', kind: 'linked', deck: 'standard' },
  { slug: 'chessweeper-triple', game: 'chessweeper', kind: 'linked', deck: 'standard' },
  { slug: 'zuzu-showdown', game: 'zuzu-showdown', kind: 'linked', deck: 'fighter' },
  { slug: 'save-the-plumber', game: 'save-the-plumber', kind: 'preview', deck: 'four' },
  { slug: 'rainbow-bullet-hell-space-princess', game: 'space-princess', kind: 'preview', deck: 'four' },
] as const satisfies Omit<CabinetEntry,'title'>[]
const first = 'arcade-dune-digger-dash' satisfies GameId
const native: GameId[] = [first, ...(Object.keys(GAMES) as GameId[]).filter(game => game.startsWith('arcade-') && game !== first)]
export const CABINETS: readonly CabinetEntry[] = [
  ...native.map((game): CabinetEntry => ({
    slug: game.slice(7), game, title: GAMES[game].label, kind: 'native',
    deck: game.endsWith('pinball') ? 'pinball' : 'standard',
  })),
  ...special.map(entry => ({ ...entry, title: entry.slug === 'chessweeper-triple' ? 'Chessweeper: Triple Threat' : entry.game === 'space-princess' ? 'Rainbow Bullet Hell Space Princess' : GAMES[entry.game].label })),
]
const BY_SLUG = new Map(CABINETS.map(cabinet => [cabinet.slug, cabinet]))
export const cabinetFor = (slug: string) => BY_SLUG.get(slug)

export type CabinetVisual = { part: 'shell' } | { part: 'left' | 'right'; slug: string }
export function parseCabinetVisual(path: string): CabinetVisual | null {
  if (path === 'shell') return { part: 'shell' }
  if (path === 'left' || path === 'right') return { part: path, slug: 'dune-digger-dash' }
  const [slug, side, extra] = path.split('/')
  return !extra && path === slug + '/' + side && (side === 'left' || side === 'right') && slug && cabinetFor(slug) ? { part: side, slug } : null
}
