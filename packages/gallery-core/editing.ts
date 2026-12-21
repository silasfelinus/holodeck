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
/** The steps the shortest and longest slideshow times move through, seconds. */
export const SECONDS_STEPS = [3, 5, 8, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600] as const
export const DEFAULT_TIMING = { minSeconds: 30, maxSeconds: 120 } as const

export function screenLabel(screen: string) {
  const at = parseScreenId(screen)
  return at ? TIER_SPEC[at.tier].label + ' ' + (at.index + 1) : screen
}
export function secondsLabel(seconds: number) {
  return seconds < 60 ? seconds + ' s' : seconds % 60 ? Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s' : seconds / 60 + ' min'
}
export function ownGroupId(screen: string) { return 'only-' + screen }
export function isOwnGroup(group: Pick<GalleryGroup, 'id'>) { return group.id.startsWith('only-') && !!parseScreenId(group.id.slice(5)) }
export function ownGroup(config: GalleryConfig, screen: string) { return config.groups.find(g => g.id === ownGroupId(screen)) }
/** The group that programs a screen now, its own or a shared one. */
export function groupOf(config: GalleryConfig, screen: string): GalleryGroup | undefined {
  const at = galleryScreens(config).find(s => s.id === screen)
  return at?.group ? config.groups.find(g => g.id === at.group) : undefined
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
/** A new shared group holding one screen, with the program that screen has now. */
export function newGroupWith(config: GalleryConfig, screen: string): { config: GalleryConfig; id: string } {
  known(screen)
  let n = 1
  while (config.groups.some(g => g.id === 'group-' + n || g.name === 'Group ' + n)) n++
  const id = 'group-' + n
  return { id, config: edit(config, next => {
    const from = groupOf(next, screen)
    next.groups = next.groups.filter(g => g.id !== ownGroupId(screen))
    room(next)
    for (const g of next.groups) g.members = g.members.filter(m => m !== screen)
    next.groups.unshift({ id, name: 'Group ' + n, members: [screen], program: from ? structuredClone(from.program) : { kind: 'pattern' }, audio: { muted: true, volume: from?.audio.volume ?? 0.8 }, synchronized: false })
  }) }
}
/** A group that names a whole tier is the only thing programming it, so only the others can go. */
export function canRemoveGroup(group: Pick<GalleryGroup, 'members'>) { return !group.members.some(m => m.startsWith('tier:')) }
export function removeGroup(config: GalleryConfig, groupId: string) {
  return edit(config, next => { find(next, groupId); next.groups = next.groups.filter(g => g.id !== groupId) })
}
export function renameGroup(config: GalleryConfig, groupId: string, name: string) {
  return edit(config, next => { find(next, groupId).name = galleryName(name) })
}
export function withSynchronized(config: GalleryConfig, groupId: string, on: boolean) {
  return edit(config, next => { find(next, groupId).synchronized = on })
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
/** Move the shortest or longest time one step; the other follows so the range always holds. */
export function stepTiming(program: GalleryProgram, which: 'minSeconds' | 'maxSeconds', direction: 1 | -1): GalleryProgram {
  if (program.kind !== 'slideshow') return program
  const now = program[which]
  const value = direction > 0 ? SECONDS_STEPS.find(s => s > now) ?? SLIDESHOW_SECONDS.max : [...SECONDS_STEPS].reverse().find(s => s < now) ?? SLIDESHOW_SECONDS.min
  const next = { ...program, [which]: value }
  if (which === 'minSeconds') next.maxSeconds = Math.max(next.maxSeconds, value)
  else next.minSeconds = Math.min(next.minSeconds, value)
  return next
}
export function stepAllTiming(config: GalleryConfig, which: 'minSeconds' | 'maxSeconds', direction: 1 | -1) {
  return edit(config, next => { for (const g of next.groups) g.program = stepTiming(g.program, which, direction) })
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
/** Tier shape, then each shape in turn, then back to the tier's own. */
export function nextAspect(aspect: Aspect | null): Aspect | null { return aspect === null ? ASPECTS[0] : ASPECTS[ASPECTS.indexOf(aspect) + 1] ?? null }

export function withTierCount(config: GalleryConfig, tier: GalleryTier, count: number) {
  return edit(config, next => { next.tiers[tier].count = Math.min(TIER_SPEC[tier].max, Math.max(0, Math.round(count))) })
}
/** How far one press moves a tier's count: single big screens, small ones by the handful. */
export const COUNT_STEP: Record<GalleryTier, number> = { giant: 1, midsize: 1, small: 2, auxiliary: 5 }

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
