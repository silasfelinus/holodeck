// The Infinite Gallery's desktop panel (t-032 Phase 1): the whole screen
// engine on the flat page. Screen counts and shapes, the Wall of Wonders
// settings, groups and their programs (folders, timing, sync, audio), the
// video budget, saved walls and the live diagnostics. The headset uses the
// lectern board in the gallery until the gallery tablet (roadmap Phase 4).
import { defaultGalleryConfig, ASPECTS, GALLERY_TIERS, MAX_GALLERY_GROUPS, PERFORMANCE_PROFILES, SLIDESHOW_SECONDS, TIER_SPEC, WALL_LIMITS, parseScreenId } from '../../../packages/gallery-core/screens'
import type { Aspect, GalleryConfig, GalleryGroup, GalleryProgram, PerformanceProfile, WallSettings } from '../../../packages/gallery-core/screens'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog'
import type { GalleryRoom } from './galleryRoom'
import type { FolderChoice, GalleryMedia, LibraryChoice } from './galleryMedia'

const WALL_FIELDS: { key: keyof WallSettings; label: string; step: number }[] = [
  { key: 'rows', label: 'Rows', step: 1 }, { key: 'columns', label: 'Columns', step: 1 }, { key: 'cell', label: 'Cell width (m)', step: 0.1 },
  { key: 'spacing', label: 'Spacing (m)', step: 0.02 }, { key: 'curvature', label: 'Curvature (0 flat, 1 round you)', step: 0.05 },
  { key: 'distance', label: 'Viewing distance (m)', step: 0.5 }, { key: 'elevation', label: 'Lowest edge (m)', step: 0.05 },
]
const PROGRAMS: { kind: GalleryProgram['kind']; label: string }[] = [
  { kind: 'pattern', label: 'Test pattern' }, { kind: 'slideshow', label: 'Slideshow' }, { kind: 'videos', label: 'Random videos' }, { kind: 'off', label: 'Off' },
]
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { dataset?: Record<string, string> } = {}, ...children: (Node | string)[]) {
  const node = document.createElement(tag)
  const { dataset, ...rest } = props
  Object.assign(node, rest)
  if (dataset) Object.assign(node.dataset, dataset)
  node.append(...children)
  return node
}
const labelled = (text: string, control: HTMLElement) => el('label', {}, text + ' ', control)

export function createGalleryPanel(root: HTMLElement, room: GalleryRoom, media: GalleryMedia, go: () => void, leave: () => void) {
  const status = el('p', { id: 'gallery-status' })
  status.setAttribute('role', 'status')
  const travel = el('button', { id: 'gallery-go', type: 'button', textContent: 'Go to the Infinite Gallery' })
  travel.addEventListener('click', () => { room.inside ? leave() : go() })
  const diagnostics = el('p', { id: 'gallery-diagnostics', className: 'hint' })

  // Screens: count and aspect per tier.
  const counts = new Map<string, HTMLInputElement>(), aspects = new Map<string, HTMLSelectElement>()
  const fleet = el('fieldset', {}, el('legend', { textContent: 'Screens' }))
  for (const tier of GALLERY_TIERS) {
    const count = el('input', { type: 'number', min: '0', max: String(TIER_SPEC[tier].max), step: '1', id: 'gallery-count-' + tier })
    const aspect = el('select', { id: 'gallery-aspect-' + tier })
    for (const a of ASPECTS) aspect.add(new Option(a, a))
    counts.set(tier, count); aspects.set(tier, aspect)
    fleet.append(el('div', { className: 'gallery-row' }, labelled(TIER_SPEC[tier].label, count), labelled('Shape', aspect)))
  }
  const applyFleet = el('button', { type: 'button', id: 'gallery-apply-fleet', textContent: 'Apply screens' })
  fleet.append(applyFleet)

  const wallInputs = new Map<keyof WallSettings, HTMLInputElement>()
  const wall = el('fieldset', {}, el('legend', { textContent: 'Wall of Wonders' }))
  for (const f of WALL_FIELDS) {
    const [min, max] = WALL_LIMITS[f.key]
    const input = el('input', { type: 'number', min: String(min), max: String(max), step: String(f.step), id: 'gallery-wall-' + f.key })
    wallInputs.set(f.key, input)
    wall.append(labelled(f.label, input))
  }
  const applyWall = el('button', { type: 'button', id: 'gallery-apply-wall', textContent: 'Apply wall' })
  wall.append(applyWall)

  // Groups: choose one, give it a program.
  const groupSelect = el('select', { id: 'gallery-group' })
  const program = el('select', { id: 'gallery-program' })
  for (const p of PROGRAMS) program.add(new Option(p.label, p.kind))
  const members = el('input', { type: 'text', id: 'gallery-members', placeholder: 'tier:small, giant-0, auxiliary-4', spellcheck: false })
  const minSeconds = el('input', { type: 'number', id: 'gallery-min', min: String(SLIDESHOW_SECONDS.min), max: String(SLIDESHOW_SECONDS.max), step: '1' })
  const maxSeconds = el('input', { type: 'number', id: 'gallery-max', min: String(SLIDESHOW_SECONDS.min), max: String(SLIDESHOW_SECONDS.max), step: '1' })
  const synced = el('input', { type: 'checkbox', id: 'gallery-sync' })
  const muted = el('input', { type: 'checkbox', id: 'gallery-muted' })
  const volume = el('input', { type: 'range', id: 'gallery-volume', min: '0', max: '1', step: '0.05' })
  const folderList = el('ul', { id: 'gallery-folders', className: 'gallery-folders' })
  const library = el('select', { id: 'gallery-library' })
  const folder = el('select', { id: 'gallery-folder' })
  const recursive = el('input', { type: 'checkbox', id: 'gallery-recursive', checked: true })
  const open = el('button', { type: 'button', textContent: 'Open ▸' }), up = el('button', { type: 'button', textContent: '⬆ Up' })
  const add = el('button', { type: 'button', id: 'gallery-add-folder', textContent: 'Add folder' })
  const applyGroup = el('button', { type: 'button', id: 'gallery-apply-group', textContent: 'Apply group' })
  const newName = el('input', { type: 'text', id: 'gallery-new-group', placeholder: 'New group name', maxLength: 80 })
  const addGroup = el('button', { type: 'button', textContent: 'Add group' }), removeGroup = el('button', { type: 'button', textContent: 'Remove group' })
  const pause = el('button', { type: 'button', textContent: 'Pause all' }), next = el('button', { type: 'button', textContent: 'Next on all' }), shuffle = el('button', { type: 'button', textContent: 'Reshuffle' })
  const groups = el('fieldset', {}, el('legend', { textContent: 'Groups and programs' }),
    labelled('Group', groupSelect), labelled('Screens', members), labelled('Program', program),
    el('div', { className: 'gallery-row' }, labelled('Shortest (s)', minSeconds), labelled('Longest (s)', maxSeconds)),
    el('div', { className: 'gallery-row' }, labelled('Synchronized', synced), labelled('Muted', muted), labelled('Volume', volume)),
    el('p', { className: 'hint', textContent: 'Folders for this group' }), folderList,
    el('div', { className: 'gallery-row' }, labelled('Library', library), labelled('Folder', folder)),
    el('div', { className: 'gallery-row' }, up, open, labelled('Include subfolders', recursive), add),
    applyGroup, el('div', { className: 'gallery-row' }, newName, addGroup, removeGroup),
    el('div', { className: 'gallery-row' }, pause, next, shuffle))

  const profile = el('select', { id: 'gallery-profile' })
  for (const [id, p] of Object.entries(PERFORMANCE_PROFILES)) profile.add(new Option(p.label + ' (' + p.maxVideos + ' videos)', id))
  const maxVideos = el('input', { type: 'number', id: 'gallery-max-videos', min: '0', max: '6', step: '1' })
  const focus = el('input', { type: 'checkbox', id: 'gallery-focus' })
  const perf = el('fieldset', {}, el('legend', { textContent: 'Video and sound' }), labelled('Profile', profile), labelled('Live videos at most', maxVideos), labelled('One group heard at a time', focus))

  const saveName = el('input', { type: 'text', id: 'gallery-save-name', placeholder: 'Name this wall', maxLength: 80 })
  const save = el('button', { type: 'button', id: 'gallery-save', textContent: 'Save' })
  const savedSelect = el('select', { id: 'gallery-saved' })
  const load = el('button', { type: 'button', id: 'gallery-load', textContent: 'Load' }), remove = el('button', { type: 'button', textContent: 'Delete' })
  const reset = el('button', { type: 'button', textContent: 'Default 36 screens' })
  const savedStatus = el('p', { className: 'hint', id: 'gallery-saved-status' })
  const saved = el('fieldset', {}, el('legend', { textContent: 'Saved walls' }), el('div', { className: 'gallery-row' }, saveName, save),
    el('div', { className: 'gallery-row' }, savedSelect, load, remove), reset, savedStatus)

  root.append(status, travel, diagnostics, fleet, wall, groups, perf, saved)

  // Fields edited since the last Apply keep what was typed until it is applied or the panel reopens.
  const dirty = new Set<EventTarget>()
  root.addEventListener('input', event => { if (event.target) dirty.add(event.target) })
  const keep = (el: HTMLElement) => dirty.has(el) || document.activeElement === el
  let selected = 0
  let editFolders: GalleryFolder[] = []
  let libraries: LibraryChoice[] = []
  let trail: string[] = ['root']
  const say = (text: string) => { status.textContent = text }
  const current = (): GalleryConfig => structuredClone(room.config)
  const apply = (config: GalleryConfig, done: string) => {
    dirty.clear()
    try { room.setConfig(config); say(done) } catch (error) { say('Not applied: ' + (error as Error).message) }
  }
  const group = () => room.config.groups[selected]

  function fill() {
    const c = room.config
    for (const tier of GALLERY_TIERS) {
      const count = counts.get(tier)!, aspect = aspects.get(tier)!
      if (!keep(count)) count.value = String(c.tiers[tier].count)
      if (!keep(aspect)) aspect.value = c.tiers[tier].aspect
    }
    for (const [key, input] of wallInputs) if (!keep(input)) input.value = String(c.wall[key])
    if (selected >= c.groups.length) selected = Math.max(0, c.groups.length - 1)
    groupSelect.replaceChildren(...c.groups.map((g, i) => new Option(g.name, String(i))))
    groupSelect.value = String(selected)
    const g = group()
    if (g) {
      program.value = g.program.kind === 'fixed' ? 'pattern' : g.program.kind
      if (document.activeElement !== members) members.value = g.members.join(', ')
      const p = g.program
      minSeconds.value = String(p.kind === 'slideshow' ? p.minSeconds : 30)
      maxSeconds.value = String(p.kind === 'slideshow' ? p.maxSeconds : 120)
      synced.checked = g.synchronized; muted.checked = g.audio.muted; volume.value = String(g.audio.volume)
      editFolders = p.kind === 'slideshow' || p.kind === 'videos' ? structuredClone(p.folders) : []
      drawFolders()
    }
    profile.value = c.performance.profile
    maxVideos.value = String(c.performance.maxVideos)
    focus.checked = c.audio.focus
    fillStatus()
  }
  /** Labels and the saved list only: never touches a setting being edited. */
  function fillStatus() {
    pause.textContent = room.allPaused() ? 'Resume all' : 'Pause all'
    travel.textContent = room.inside ? 'Back to the hub' : 'Go to the Infinite Gallery'
    const s = room.saved
    savedSelect.replaceChildren(...(s.list.length ? s.list.map(g => new Option(g.name, g.id)) : [new Option(s.state === 'unavailable' ? 'Join a private room to save' : 'No saved walls', '')]))
    savedSelect.value = s.list[s.index]?.id ?? ''
    load.disabled = remove.disabled = !s.list.length
    save.disabled = !media.available
    savedStatus.textContent = s.hidden ? 'Some saved walls are hidden: they use folders you cannot open on this account now.' : ''
  }
  function drawDiagnostics() {
    const d = room.diagnostics
    diagnostics.textContent = d.placed + ' of ' + d.screens + ' screens placed' + (d.unplaced ? ' (' + d.unplaced + ' have no room: add rows or columns)' : '') +
      ' · ' + d.videoCapable + ' video-first · videos ' + d.videosLive + ' live of ' + d.videosRequested + ' wanted, budget ' + room.config.performance.maxVideos +
      ' · textures about ' + d.textureMB + ' MB · ' + d.fps + ' fps · ' + d.columns + ' columns, ' + d.sweep + '° sweep'
  }
  function drawFolders() {
    folderList.replaceChildren(...editFolders.map((f, i) => {
      const name = folderNames.get(f.libraryId + ':' + f.folderId) ?? f.libraryId + ' folder ' + f.folderId.slice(0, 8)
      const drop = el('button', { type: 'button', textContent: 'Remove' })
      drop.addEventListener('click', () => { editFolders.splice(i, 1); drawFolders() })
      return el('li', {}, name + (f.recursive ? ' (with subfolders)' : '') + ' ', drop)
    }))
  }
  const folderNames = new Map<string, string>()
  async function loadLibraries() {
    if (!media.available) { library.replaceChildren(new Option('Join a private room first', '')); folder.replaceChildren(); return }
    try {
      libraries = await media.libraries()
      library.replaceChildren(...libraries.map(l => new Option(l.label, l.id)))
      trail = ['root']
      await loadFolders()
    } catch { library.replaceChildren(new Option('Libraries unavailable', '')) }
  }
  async function loadFolders() {
    const lib = library.value
    if (!lib) return
    try {
      const list: FolderChoice[] = await media.folders(lib, trail[trail.length - 1]!)
      for (const f of list) folderNames.set(lib + ':' + f.id, (libraries.find(l => l.id === lib)?.label ?? lib) + ' / ' + f.name)
      folder.replaceChildren(...list.map(f => new Option(f.name, f.id)))
      up.disabled = trail.length <= 1
    } catch { folder.replaceChildren(new Option('Folders unavailable', '')) }
  }
  library.addEventListener('change', () => { trail = ['root']; void loadFolders() })
  open.addEventListener('click', () => { if (folder.value) { trail.push(folder.value); void loadFolders() } })
  up.addEventListener('click', () => { if (trail.length > 1) { trail.pop(); void loadFolders() } })
  add.addEventListener('click', () => {
    if (!library.value || !folder.value) return
    const f = { libraryId: library.value, folderId: folder.value, recursive: recursive.checked }
    if (editFolders.length >= 8 || editFolders.some(x => x.libraryId === f.libraryId && x.folderId === f.folderId)) return
    editFolders.push(f); drawFolders()
  })
  groupSelect.addEventListener('change', () => { selected = Number(groupSelect.value); fill() })
  applyFleet.addEventListener('click', () => {
    const c = current()
    for (const tier of GALLERY_TIERS) {
      c.tiers[tier].count = Math.round(Number(counts.get(tier)!.value))
      c.tiers[tier].aspect = aspects.get(tier)!.value as Aspect
    }
    apply(c, 'Screens updated')
  })
  applyWall.addEventListener('click', () => {
    const c = current()
    for (const [key, input] of wallInputs) c.wall[key] = Number(input.value)
    apply(c, 'Wall updated')
  })
  applyGroup.addEventListener('click', () => {
    const c = current(), g = c.groups[selected]
    if (!g) return
    const list = members.value.split(/[\s,]+/).map(m => m.trim()).filter(Boolean)
    const bad = list.find(m => !(m.startsWith('tier:') ? (GALLERY_TIERS as readonly string[]).includes(m.slice(5)) : parseScreenId(m)))
    if (bad) { say('Unknown screen ' + bad + ': use tier:giant, tier:small or screen names like small-3'); return }
    g.members = [...new Set(list)]
    const kind = program.value as GalleryProgram['kind']
    if ((kind === 'slideshow' || kind === 'videos') && !editFolders.length) { say('Add at least one folder for a ' + (kind === 'slideshow' ? 'slideshow' : 'video playlist')); return }
    g.program = kind === 'slideshow' ? { kind, folders: editFolders, minSeconds: Math.round(Number(minSeconds.value)), maxSeconds: Math.round(Number(maxSeconds.value)) }
      : kind === 'videos' ? { kind, folders: editFolders } : kind === 'off' ? { kind } : { kind: 'pattern' }
    g.synchronized = synced.checked
    g.audio = { muted: muted.checked, volume: Number(volume.value) }
    if (c.audio.focus && !g.audio.muted) for (const other of c.groups) if (other !== g) other.audio.muted = true
    apply(c, g.name + ' updated')
  })
  addGroup.addEventListener('click', () => {
    const c = current()
    const name = newName.value.trim()
    if (!name) { say('Name the new group first'); return }
    if (c.groups.length >= MAX_GALLERY_GROUPS) { say('A gallery has at most ' + MAX_GALLERY_GROUPS + ' groups'); return }
    let n = c.groups.length + 1
    while (c.groups.some(g => g.id === 'group-' + n)) n++
    const created: GalleryGroup = { id: 'group-' + n, name, members: [], program: { kind: 'pattern' }, audio: { muted: true, volume: 0.8 }, synchronized: false }
    // A new group goes first, so the screens named in it leave their tier group.
    c.groups.unshift(created)
    selected = 0
    newName.value = ''
    apply(c, name + ' added: list its screens, choose a program, then Apply group')
  })
  removeGroup.addEventListener('click', () => {
    const c = current()
    const g = c.groups[selected]
    if (!g) return
    c.groups.splice(selected, 1)
    selected = 0
    apply(c, g.name + ' removed; its screens show the test pattern unless another group lists them')
  })
  pause.addEventListener('click', () => room.pauseAll())
  next.addEventListener('click', () => room.nextAll())
  shuffle.addEventListener('click', () => room.reshuffleAll())
  profile.addEventListener('change', () => {
    const c = current(); const p = profile.value as PerformanceProfile
    c.performance = { profile: p, maxVideos: PERFORMANCE_PROFILES[p].maxVideos }
    apply(c, 'Video budget: ' + PERFORMANCE_PROFILES[p].label)
  })
  maxVideos.addEventListener('change', () => { const c = current(); c.performance.maxVideos = Math.round(Number(maxVideos.value)); apply(c, 'Video budget updated') })
  focus.addEventListener('change', () => { const c = current(); c.audio.focus = focus.checked; apply(c, focus.checked ? 'One group heard at a time' : 'Groups may play sound together') })
  save.addEventListener('click', () => {
    room.saveAs(saveName.value).then(() => { say('Saved ' + saveName.value.trim()); saveName.value = '' },
      error => say(error?.constructor?.name === 'GalleryConflictError' ? 'Another device saved first; your list is refreshed, save again' : 'Not saved: ' + (error as Error).message))
  })
  savedSelect.addEventListener('change', () => { const i = room.saved.list.findIndex(g => g.id === savedSelect.value); if (i >= 0) room.selectSaved(i - room.saved.index) })
  load.addEventListener('click', () => { if (savedSelect.value) { room.loadSaved(savedSelect.value); say('Loaded ' + savedSelect.selectedOptions[0]?.textContent) } })
  remove.addEventListener('click', () => {
    const id = savedSelect.value
    if (!id) return
    room.deleteSaved(id).then(() => say('Deleted'), () => say('Not deleted; try again'))
  })
  reset.addEventListener('click', () => apply(defaultGalleryConfig(room.config.performance.profile), 'Back to the default 36 screens'))

  let shownDiag = 0
  let filledConfig: GalleryConfig | undefined
  let filledSaved = ''
  room.subscribe(() => {
    if (!(root as HTMLDetailsElement).open) return
    if (performance.now() - shownDiag > 400) { shownDiag = performance.now(); drawDiagnostics() }
    // Refill only when the wall or the saved list changed, so a group being edited is not reset.
    const savedKey = JSON.stringify(room.saved) + room.inside + room.allPaused()
    if (filledConfig !== room.config) { filledConfig = room.config; filledSaved = savedKey; fill() }
    else if (filledSaved !== savedKey) { filledSaved = savedKey; fillStatus() }
  })
  root.addEventListener('toggle', () => { if ((root as HTMLDetailsElement).open) { fill(); void loadLibraries(); void room.refreshSaved() } })
  fill(); drawDiagnostics()
  return {
    /** The private room was joined or left: catalog access changed. */
    accessChanged() { if ((root as HTMLDetailsElement).open) { void loadLibraries(); void room.refreshSaved(); fill() } },
  }
}
