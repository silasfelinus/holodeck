// Edits to an Infinite Gallery configuration, one press at a time (t-032
// Phase 4). The tablet and the desktop panel share these, so a screen
// programmed in the headset is the same thing as one programmed on the flat
// page. Pure: every function takes a configuration and returns a new one that
// has been through the strict parser, or throws with words fit to show.
//
// One screen gets its own program through a group of its own ('only-small-3')
// that names just that screen, so the saved format needs nothing new and any
// older reader understands it.
import {
  ASPECTS, GALLERY_TIERS, MAX_GALLERY_GROUPS, MAX_GALLERY_OVERRIDES, SLIDESHOW_SECONDS, TIER_SPEC,
  galleryName, galleryScreens, parseGalleryConfig, parseScreenId, setGroupAudio,
} from './screens.ts'
import type { Aspect, GalleryAudio, GalleryConfig, GalleryGroup, GalleryProgram, GalleryTier } from './screens.ts'
import type { GalleryFolder } from './catalog.ts'

export const MAX_PROGRAM_FOLDERS = 8
export const DEFAULT_TIMING = { minSeconds: 30, maxSeconds: 120 } as const

export function screenLabel(screen: string) {
  const at = parseScreenId(screen)
  return at ? TIER_SPEC[at.tier].label + ' ' + (at.index + 1) : screen
}
export function ownGroupId(screen: string) { return 'only-' + screen }
export function isOwnGroup(group: Pick<GalleryGroup, 'id'>) { return group.id.startsWith('only-') && !!parseScreenId(group.id.slice(5)) }
export function ownGroup(config: GalleryConfig, screen: string) { return config.groups.find(g => g.id === ownGroupId(screen)) }
/** The group that programs a screen now, its own or a shared one. */
export function groupOf(config: GalleryConfig, screen: string): GalleryGroup | undefined {
  const at = galleryScreens(config).find(s => s.id === screen)
  return at?.group ? config.groups.find(g => g.id === at.group) : undefined
}
/** The shared group a screen follows, or would if it had no program of its own. */
export function sharedGroupOf(config: GalleryConfig, screen: string): GalleryGroup | undefined {
  const at = parseScreenId(screen), shared = config.groups.filter(g => !isOwnGroup(g))
  return at ? shared.find(g => g.members.includes(screen)) ?? shared.find(g => g.members.includes('tier:' + at.tier)) : undefined
}
/** How many screens a group programs. */
export function groupSize(config: GalleryConfig, groupId: string) { return galleryScreens(config).filter(s => s.group === groupId).length }

function known(screen: string) { if (!parseScreenId(screen)) throw Error('Unknown gallery screen') }
function room(config: GalleryConfig) { if (config.groups.length >= MAX_GALLERY_GROUPS) throw Error('Too many separate programs: let some screens follow a group first') }
function edit(config: GalleryConfig, change: (next: GalleryConfig) => void): GalleryConfig {
  const next = structuredClone(config)
  change(next)
  return parseGalleryConfig(next)
}
function find(config: GalleryConfig, groupId: string) {
  const group = config.groups.find(g => g.id === groupId)
  if (!group) throw Error('That group is gone')
  return group
}

export function withProgram(config: GalleryConfig, groupId: string, program: GalleryProgram) {
  return edit(config, next => { find(next, groupId).program = structuredClone(program) })
}
/** Give one screen its own program and sound, starting from what its group does now. */
export function withOwnProgram(config: GalleryConfig, screen: string, change: { program?: GalleryProgram; audio?: Partial<GalleryAudio> } = {}): GalleryConfig {
  known(screen)
  const id = ownGroupId(screen)
  const next = edit(config, c => {
    let own = c.groups.find(g => g.id === id)
    if (!own) {
      room(c)
      const from = groupOf(c, screen)
      own = {
        id, name: screenLabel(screen), members: [screen], program: from ? structuredClone(from.program) : { kind: 'pattern' },
        // A screen split from a group that is heard starts muted: two sounds at once is never a surprise.
        audio: { muted: true, volume: from?.audio.volume ?? 0.8 }, synchronized: false,
      }
      // The first group that names a screen programs it.
      c.groups.unshift(own)
    }
    if (change.program) own.program = structuredClone(change.program)
  })
  return change.audio ? setGroupAudio(next, id, change.audio) : next
}
/** Give up the screen's own program: whichever group it belongs to programs it again. */
export function followGroup(config: GalleryConfig, screen: string) {
  return edit(config, next => { next.groups = next.groups.filter(g => g.id !== ownGroupId(screen)) })
}
/** Put a screen in a shared group, leaving any other. */
export function moveToGroup(config: GalleryConfig, screen: string, groupId: string) {
  known(screen)
  return edit(config, next => {
    if (isOwnGroup({ id: groupId })) throw Error('That program belongs to one screen')
    const target = find(next, groupId)
    next.groups = next.groups.filter(g => g.id !== ownGroupId(screen))
    for (const g of next.groups) g.members = g.members.filter(m => m !== screen)
    if (groupOf(next, screen)?.id !== groupId) target.members.push(screen)
  })
}
const sameFolder = (a: GalleryFolder, b: GalleryFolder) => a.libraryId === b.libraryId && a.folderId === b.folderId
export function programFolders(program: GalleryProgram): readonly GalleryFolder[] { return 'folders' in program ? program.folders : [] }
/** Add a folder, or take it away if it is there already. No folders left means the test pattern. */
export function toggleFolder(program: GalleryProgram, folder: GalleryFolder, kind: 'slideshow' | 'videos'): GalleryProgram {
  const now = programFolders(program)
  const folders = now.some(f => sameFolder(f, folder)) ? now.filter(f => !sameFolder(f, folder)) : [...now, folder]
  if (!folders.length) return { kind: 'pattern' }
  if (folders.length > MAX_PROGRAM_FOLDERS) throw Error('A program takes ' + MAX_PROGRAM_FOLDERS + ' folders at most')
  return withFolders(program, folders, kind)
}
/** The same folders as a slideshow or a video playlist, keeping slideshow timing where there is any. */
export function withFolders(program: GalleryProgram, folders: readonly GalleryFolder[], kind: 'slideshow' | 'videos'): GalleryProgram {
  if (kind === 'videos') return { kind, folders: [...folders] }
  const timing = program.kind === 'slideshow' ? { minSeconds: program.minSeconds, maxSeconds: program.maxSeconds } : DEFAULT_TIMING
  return { kind, folders: [...folders], ...timing }
}
export function hasFolder(program: GalleryProgram, folder: Pick<GalleryFolder, 'libraryId' | 'folderId'>) {
  return programFolders(program).some(f => f.libraryId === folder.libraryId && f.folderId === folder.folderId)
}
/**
 * How often a slideshow changes, as one choice: each screen waits a different
 * time within the range, so a wall never flips all at once.
 */
const PACES = [
  { label: '5 s', minSeconds: 3, maxSeconds: 8 }, { label: '10 s', minSeconds: 6, maxSeconds: 15 }, { label: '30 s', minSeconds: 20, maxSeconds: 45 },
  { label: '1 min', ...DEFAULT_TIMING }, { label: '3 min', minSeconds: 120, maxSeconds: 300 }, { label: '10 min', minSeconds: 600, maxSeconds: 600 },
] as const
type Timed = Extract<GalleryProgram, { kind: 'slideshow' }>
/** The nearest choice to any range, typed ones from the desktop panel included. */
function paceIndex(program: Timed) {
  const middle = (p: { minSeconds: number; maxSeconds: number }) => Math.log(p.minSeconds * p.maxSeconds), now = middle(program)
  return PACES.reduce((best, p, i) => Math.abs(middle(p) - now) < Math.abs(middle(PACES[best]!) - now) ? i : best, 0)
}
export function paceLabel(program: Timed) { return PACES[paceIndex(program)]!.label }
/** One step slower or faster; the same program again at either end. */
export function stepPace(program: GalleryProgram, direction: 1 | -1): GalleryProgram {
  if (program.kind !== 'slideshow') return program
  const to = PACES[paceIndex(program) + direction]
  return to ? { ...program, minSeconds: to.minSeconds, maxSeconds: to.maxSeconds } : program
}

/** The size and shape of one screen; a screen back at its tier's own size and shape carries no override. */
export function adjustScreen(config: GalleryConfig, screen: string, change: { scale?: number; aspect?: Aspect | null }) {
  known(screen)
  return edit(config, next => {
    const old = next.overrides.find(o => o.screen === screen)
    const row = { ...(old ?? { screen, scale: 1, offset: [0, 0, 0] as [number, number, number], aspect: null }) }
    if (change.scale !== undefined) row.scale = Math.round(Math.min(1.6, Math.max(0.4, change.scale)) * 100) / 100
    if (change.aspect !== undefined) row.aspect = change.aspect
    const plain = row.scale === 1 && row.aspect === null && row.offset.every(v => v === 0)
    next.overrides = next.overrides.filter(o => o !== old)
    if (plain) return
    if (next.overrides.length >= MAX_GALLERY_OVERRIDES) throw Error('Too many screens with their own size or shape')
    next.overrides.push(row)
  })
}
export function screenScale(config: GalleryConfig, screen: string) { return config.overrides.find(o => o.screen === screen)?.scale ?? 1 }
export function screenAspect(config: GalleryConfig, screen: string): Aspect | null { return config.overrides.find(o => o.screen === screen)?.aspect ?? null }
/**
 * A saved setup opened on this device. How many videos may play at once
 * belongs to the device, not the setup: a wall saved at the desk must not ask a
 * Quest 2 for the desktop's players.
 */
export function openedHere(saved: GalleryConfig, here: GalleryConfig): GalleryConfig {
  return parseGalleryConfig({ ...structuredClone(saved), performance: { ...here.performance } })
}
/** Whether two configurations are the same setup, leaving out what belongs to the device. */
export function sameSetup(a: GalleryConfig, b: GalleryConfig) {
  return JSON.stringify({ ...a, performance: null }) === JSON.stringify({ ...b, performance: null })
}
export function programLabel(program: GalleryProgram): string {
  const folders = programFolders(program).length
  const from = ' · ' + folders + (folders === 1 ? ' folder' : ' folders')
  return program.kind === 'slideshow' ? 'Slideshow' + from : program.kind === 'videos' ? 'Random videos' + from
    : program.kind === 'fixed' ? (program.item.kind === 'image' ? 'One picture' : 'One video') : program.kind === 'off' ? 'Off' : 'Test pattern'
}
export { GALLERY_TIERS }
