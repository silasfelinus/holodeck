import type { GalleryDepthActions } from './galleryTablet'
// The Infinite Gallery's desktop panel (t-032): the whole screen engine on
// the flat page. Layout and environment, screen counts and shapes, the Wall of
// Wonders, Infinite Museum and Floating Dreamscape settings, groups and their programs (folders, timing, sync, audio), the
// one screen at a time, the video budget, saved setups and the live diagnostics.
// The headset has the everyday ones on the gallery tablet (galleryTablet.ts).
import { defaultGalleryConfig, ARRANGEMENTS, ARRANGEMENT_LABELS, ASPECTS, DREAMSCAPE_LIMITS, ENVIRONMENT_LABELS, FRAME_CHOICES, FRAME_LABELS, FURNISHINGS, FURNISHING_LABELS, GALLERY_ENVIRONMENTS, GALLERY_LAYOUTS, GALLERY_TIERS, LAYOUT_LABELS, MAX_GALLERY_GROUPS, MUSEUM_LIMITS, MAX_GALLERY_VIDEOS, PERFORMANCE_PROFILES, VIDEO_RATES, profileSettings, SLIDESHOW_SECONDS, TIER_SPEC, WALL_LIMITS, floorShown, parseScreenId, withFloor, withLayout } from '../../../packages/gallery-core/screens'
import type { Arrangement, Aspect, GalleryConfig, GalleryEnvironment, GalleryGroup, GalleryLayout, EdgeDetail, FrameChoice, Furnishing, HeadsetPace, GalleryProgram, MuseumSettings, PerformanceProfile, PerformanceSettings, PictureDetail, WallSettings } from '../../../packages/gallery-core/screens'
import { adjustScreen, followGroup, groupOf, isOwnGroup, MAX_PROGRAM_FOLDERS, moveToGroup, ownGroup, ownGroupId, programLabel, screenAspect, screenLabel, screenScale, withOwnProgram } from '../../../packages/gallery-core/editing'
import { galleryScreens } from '../../../packages/gallery-core/screens'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog'
import { speedReport, speedTitle, suggestedSettings } from '../../../packages/gallery-core/speedTest'
import type { GalleryRoom } from './galleryRoom'
import { FolderPicker } from './folderPicker'
import { LibraryPage } from './libraryPage'
import type { GalleryMedia } from './galleryMedia'

const WALL_FIELDS: { key: keyof WallSettings; label: string; step: number }[] = [
  { key: 'rows', label: 'Rows', step: 1 }, { key: 'columns', label: 'Columns', step: 1 }, { key: 'cell', label: 'Cell width (m)', step: 0.1 },
  { key: 'spacing', label: 'Spacing (m)', step: 0.02 }, { key: 'curvature', label: 'Curvature (0 flat, 1 round you)', step: 0.05 },
  { key: 'distance', label: 'Viewing distance (m)', step: 0.5 }, { key: 'elevation', label: 'Lowest edge (m)', step: 0.05 },
]
const DREAM_FIELDS: { key: 'distance' | 'scale' | 'density'; label: string; step: number }[] = [
  { key: 'distance', label: 'Distance (m)', step: 0.5 }, { key: 'scale', label: 'Screen size (1 is normal)', step: 0.1 },
  { key: 'density', label: 'Density (0 spread out, 1 close together)', step: 0.1 },
]
const MUSEUM_FIELDS: { key: keyof MuseumSettings; label: string; step: number }[] = [
  { key: 'storeys', label: 'Floors', step: 1 }, { key: 'rooms', label: 'Rooms between halls', step: 1 },
  { key: 'scale', label: 'Picture size (1 is normal)', step: 0.1 }, { key: 'plan', label: 'Museum number', step: 1 },
]
const PROGRAMS: { kind: GalleryProgram['kind']; label: string }[] = [
  { kind: 'pattern', label: 'Test pattern' }, { kind: 'slideshow', label: 'Slideshow' }, { kind: 'videos', label: 'Random videos' }, { kind: 'off', label: 'Off' }, { kind: 'fixed', label: 'The one that was kept' },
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

export function createGalleryPanel(root: HTMLElement, room: GalleryRoom, media: GalleryMedia, go: () => void, leave: () => void, depth?: GalleryDepthActions) {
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

  // Where the gallery is: both apply as soon as they are chosen.
  const layout = el('select', { id: 'gallery-layout' }), environment = el('select', { id: 'gallery-environment' })
  for (const l of GALLERY_LAYOUTS) layout.add(new Option(LAYOUT_LABELS[l], l))
  for (const e of GALLERY_ENVIRONMENTS) environment.add(new Option(ENVIRONMENT_LABELS[e], e))
  const effects = el('input', { type: 'checkbox', id: 'gallery-effects' })
  const floor = el('input', { type: 'checkbox', id: 'gallery-floor' })
  const frames = el('select', { id: 'gallery-frames' })
  for (const f of FRAME_CHOICES) frames.add(new Option(FRAME_LABELS[f], f))
  const place = el('fieldset', {}, el('legend', { textContent: 'Layout and surroundings' }), labelled('Layout', layout), labelled('Around you', environment), labelled('Floor', floor), labelled('Frames', frames), labelled('Moving scenery', effects))

  const arrangement = el('select', { id: 'gallery-arrangement' })
  for (const a of ARRANGEMENTS) arrangement.add(new Option(ARRANGEMENT_LABELS[a], a))
  const dreamInputs = new Map<typeof DREAM_FIELDS[number]['key'], HTMLInputElement>()
  const dream = el('fieldset', { id: 'gallery-dream' }, el('legend', { textContent: 'Floating Dreamscape' }), labelled('Arrangement', arrangement))
  for (const f of DREAM_FIELDS) {
    const [min, max] = DREAMSCAPE_LIMITS[f.key]
    const input = el('input', { type: 'number', min: String(min), max: String(max), step: String(f.step), id: 'gallery-dream-' + f.key })
    dreamInputs.set(f.key, input)
    dream.append(labelled(f.label, input))
  }
  const applyDream = el('button', { type: 'button', id: 'gallery-apply-dream', textContent: 'Apply arrangement' })
  const flight = el('input', { type: 'checkbox', id: 'gallery-flight' })
  const spot = el('button', { type: 'button', id: 'gallery-spot', textContent: 'Next spot' })
  dream.append(applyDream, labelled('Flight', flight), spot,
    el('p', { className: 'hint', textContent: 'Nobody walks here, with or without a floor. Click a floating light to stand there, or switch on Flight and use W A S D to fly where you look.' }))

  const wallInputs = new Map<keyof WallSettings, HTMLInputElement>()
  const wall = el('fieldset', { id: 'gallery-wall' }, el('legend', { textContent: 'Wall of Wonders' }))
  for (const f of WALL_FIELDS) {
    const [min, max] = WALL_LIMITS[f.key]
    const input = el('input', { type: 'number', min: String(min), max: String(max), step: String(f.step), id: 'gallery-wall-' + f.key })
    wallInputs.set(f.key, input)
    wall.append(labelled(f.label, input))
  }
  const applyWall = el('button', { type: 'button', id: 'gallery-apply-wall', textContent: 'Apply wall' })
  wall.append(applyWall)

  const museumInputs = new Map<keyof MuseumSettings, HTMLInputElement>()
  const museum = el('fieldset', { id: 'gallery-museum' }, el('legend', { textContent: 'Infinite Museum' }))
  for (const f of MUSEUM_FIELDS) {
    const [min, max] = MUSEUM_LIMITS[f.key]
    const input = el('input', { type: 'number', min: String(min), max: String(max), step: String(f.step), id: 'gallery-museum-' + f.key })
    museumInputs.set(f.key, input)
    museum.append(labelled(f.label, input))
  }
  const applyMuseum = el('button', { type: 'button', id: 'gallery-apply-museum', textContent: 'Apply museum' })
  const another = el('button', { type: 'button', id: 'gallery-new-museum', textContent: 'Another museum' })
  const nextRoom = el('button', { type: 'button', id: 'gallery-next-room', textContent: 'Next room' }), nextFloor = el('button', { type: 'button', id: 'gallery-next-floor', textContent: 'Next floor' })
  museum.append(applyMuseum, another, el('div', { className: 'gallery-row' }, nextRoom, nextFloor),
    el('p', { className: 'hint', textContent: 'Walk with W A S D: doors open as you come up to them, and the stairs and the ramp lead to the other floors. Click a floating light to stand there.' }))

  // One screen: click it in the gallery, or choose it here.
  const oneScreen = el('select', { id: 'gallery-screen' })
  const oneStatus = el('p', { className: 'hint', id: 'gallery-screen-status' })
  const oneOwn = el('button', { type: 'button', id: 'gallery-screen-own', textContent: 'Give it its own program' })
  const oneFollow = el('button', { type: 'button', id: 'gallery-screen-follow', textContent: 'Follow its group' })
  const oneNext = el('button', { type: 'button', textContent: 'Next' }), oneKeep = el('button', { type: 'button', id: 'gallery-screen-keep', textContent: 'Keep this one' })
  const oneDepth = el('button', { type: 'button', id: 'gallery-screen-depth', textContent: 'Play in 3D', hidden: true })
  const oneGroup = el('select', { id: 'gallery-screen-group' })
  const oneScale = el('input', { type: 'number', id: 'gallery-screen-scale', min: '40', max: '160', step: '10' })
  const oneAspect = el('select', { id: 'gallery-screen-aspect' })
  oneAspect.add(new Option('Like the others', ''))
  for (const a of ASPECTS) oneAspect.add(new Option(a, a))
  const one = el('fieldset', { id: 'gallery-one' }, el('legend', { textContent: 'One screen' }), labelled('Screen', oneScreen), oneStatus,
    el('div', { className: 'gallery-row' }, oneOwn, oneFollow, oneNext, oneKeep, oneDepth),
    el('div', { className: 'gallery-row' }, labelled('Group', oneGroup), labelled('Size (%)', oneScale), labelled('Shape', oneAspect)))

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
  // The same wall of posters as the gallery tablet's, in the panel's own column.
  const pickPath = el('strong', { id: 'gallery-pick-path' }), pickWall = el('div', { id: 'gallery-pick-wall', className: 'gallery-pick' })
  const recursive = el('input', { type: 'checkbox', id: 'gallery-recursive', checked: true })
  const up = el('button', { type: 'button', id: 'gallery-pick-up', textContent: '‹ Back' })
  const all = el('button', { type: 'button', id: 'gallery-pick-all' }), again = el('button', { type: 'button', textContent: 'Try again' })
  const applyGroup = el('button', { type: 'button', id: 'gallery-apply-group', textContent: 'Apply group' })
  const newName = el('input', { type: 'text', id: 'gallery-new-group', placeholder: 'New group name', maxLength: 80 })
  const addGroup = el('button', { type: 'button', textContent: 'Add group' }), removeGroup = el('button', { type: 'button', textContent: 'Remove group' })
  const pause = el('button', { type: 'button', textContent: 'Pause all' }), next = el('button', { type: 'button', textContent: 'Next on all' }), shuffle = el('button', { type: 'button', textContent: 'Reshuffle' })
  const groups = el('fieldset', {}, el('legend', { textContent: 'Groups and programs' }),
    labelled('Group', groupSelect), labelled('Screens', members), labelled('Program', program),
    el('div', { className: 'gallery-row' }, labelled('Shortest (s)', minSeconds), labelled('Longest (s)', maxSeconds)),
    el('div', { className: 'gallery-row' }, labelled('Synchronized', synced), labelled('Muted', muted), labelled('Volume', volume)),
    el('p', { className: 'hint', textContent: 'Folders for this group' }), folderList,
    el('div', { className: 'gallery-row' }, up, pickPath, all, again), pickWall,
    labelled('Include subfolders of what I choose', recursive),
    applyGroup, el('div', { className: 'gallery-row' }, newName, addGroup, removeGroup),
    el('div', { className: 'gallery-row' }, pause, next, shuffle))

  // Performance: what the gallery costs right now, what this device may spend, and the speed test.
  const gauges = el('dl', { id: 'gallery-gauges', className: 'gallery-gauges' }), gauge = new Map<string, { value: HTMLElement; note: HTMLElement; row: HTMLElement }>()
  for (const [key, label] of [['rate', 'Frame rate'], ['work', 'Work a frame'], ['drawn', 'Drawn a frame'], ['videos', 'Videos playing'], ['memory', 'Texture memory'], ['pictures', 'Picture loading'], ['waiting', 'Screens on hold']] as const) {
    const value = el('strong', { id: 'gallery-gauge-' + key }), note = el('span', { className: 'hint' }), row = el('div', {}, el('dt', { textContent: label }), el('dd', {}, value, ' ', note))
    gauge.set(key, { value, note, row }); gauges.append(row)
  }
  const pictures = el('select', { id: 'gallery-pictures' }), videoRate = el('select', { id: 'gallery-video-rate' }), edges = el('select', { id: 'gallery-edges' }), smooth = el('input', { type: 'checkbox', id: 'gallery-smooth' }), pace = el('select', { id: 'gallery-pace' }), furnishing = el('select', { id: 'gallery-furnishing' })
  for (const f of FURNISHINGS) furnishing.add(new Option(FURNISHING_LABELS[f], f))
  pace.add(new Option('72, steadier', 'steady')); pace.add(new Option('As the headset has it', 'headset'))
  for (const [value, label] of [['full', 'Full'], ['medium', 'Medium (about half the memory)'], ['light', 'Light (a quarter)']] as const) pictures.add(new Option(label, value))
  for (const r of VIDEO_RATES) videoRate.add(new Option(r + ' times a second', String(r)))
  for (const [value, label] of [['headset', 'As the headset has them'], ['sharp', 'Sharp'], ['soft', 'Soft'], ['softest', 'Softest']] as const) edges.add(new Option(label, value))
  const speedStart = el('button', { type: 'button', id: 'gallery-speed-start', textContent: 'Run the speed test' }), speedStatus = el('p', { className: 'hint', id: 'gallery-speed-status' })
  const speedResults = el('select', { id: 'gallery-speed-results' }), speedText = el('pre', { id: 'gallery-speed-report', className: 'gallery-report' }), speedCopy = el('button', { type: 'button', id: 'gallery-speed-copy', textContent: 'Copy this result' }), speedUse = el('button', { type: 'button', id: 'gallery-speed-use', textContent: 'Use its settings' })
  const speedKept = el('div', { id: 'gallery-speed-kept' }, el('div', { className: 'gallery-row' }, labelled('Results', speedResults), speedCopy, speedUse), speedText)
  const profile = el('select', { id: 'gallery-profile' })
  for (const [id, p] of Object.entries(PERFORMANCE_PROFILES)) profile.add(new Option(p.label + ' (' + p.maxVideos + ' videos)', id))
  const maxVideos = el('input', { type: 'number', id: 'gallery-max-videos', min: '0', max: String(MAX_GALLERY_VIDEOS), step: '1' })
  const focus = el('input', { type: 'checkbox', id: 'gallery-focus' })
  const perf = el('fieldset', { id: 'gallery-performance' }, el('legend', { textContent: 'Performance' }), gauges,
    labelled('Profile', profile), labelled('Live videos at most', maxVideos), labelled('Picture detail', pictures), labelled('Videos drawn at most', videoRate), labelled('Seats, lights and trees round the screens', furnishing), labelled('Corners of the view in VR', edges), labelled('Frames a second in VR', pace), labelled('Ease off by itself to stay smooth', smooth),
    el('p', { className: 'hint', textContent: 'These belong to this device and are not changed by opening a saved setup.' }),
    el('div', { className: 'gallery-row' }, speedStart), speedStatus, speedKept)
  const sound = el('fieldset', {}, el('legend', { textContent: 'Sound' }), labelled('One group heard at a time', focus))

  const saveName = el('input', { type: 'text', id: 'gallery-save-name', placeholder: 'Name this setup', maxLength: 80 })
  const save = el('button', { type: 'button', id: 'gallery-save', textContent: 'Save as' })
  const savedSelect = el('select', { id: 'gallery-saved' })
  const load = el('button', { type: 'button', id: 'gallery-load', textContent: 'Load' }), remove = el('button', { type: 'button', textContent: 'Delete' })
  const saveOver = el('button', { type: 'button', id: 'gallery-save-over', textContent: 'Save' }), undo = el('button', { type: 'button', id: 'gallery-undo', textContent: 'Undo load' })
  const rename = el('button', { type: 'button', id: 'gallery-rename', textContent: 'Rename to the name above' })
  const reset = el('button', { type: 'button', textContent: 'Default 36 screens' })
  const savedStatus = el('p', { className: 'hint', id: 'gallery-saved-status' })
  const saved = el('fieldset', {}, el('legend', { textContent: 'Saved setups' }), savedStatus, el('div', { className: 'gallery-row' }, saveOver, undo), el('div', { className: 'gallery-row' }, saveName, save),
    el('div', { className: 'gallery-row' }, savedSelect, load, rename, remove), reset)

  root.append(status, travel, diagnostics, place, fleet, wall, museum, dream, one, groups, sound, perf, saved)

  // Fields edited since the last Apply keep what was typed until it is applied or the panel reopens.
  const dirty = new Set<EventTarget>()
  root.addEventListener('input', event => { if (event.target) dirty.add(event.target) })
  const keep = (el: HTMLElement) => dirty.has(el) || document.activeElement === el
  let selected = 0
  /** The group being edited, so another group appearing above it never moves the choice. */
  let selectedId: string | undefined
  let editFolders: GalleryFolder[] = []
  const picker = new FolderPicker(media, { chosen: () => editFolders, toggle: f => toggleFolder(f), changed: () => drawPicker() })
  const posters = media.art && new LibraryPage(pickWall, media.art, { home: 150, poster: 112 })
  const say = (text: string) => { status.textContent = text }
  const notSaved = (error: unknown) => say((error as Error)?.name === 'GalleryConflictError' ? 'Another device saved first; your list is refreshed, save again' : 'Not saved: ' + (error as Error).message)
  const current = (): GalleryConfig => structuredClone(room.config)
  const apply = (config: GalleryConfig, done: string) => {
    dirty.clear()
    try { room.setConfig(config); say(done) } catch (error) { say('Not applied: ' + (error as Error).message) }
  }
  const group = () => room.config.groups[selected]

  let picked: string | null = null
  let clicked = false
  // Catalog media can become ready after the editor has drawn. Refresh only
  // the action so a loading slideshow never discards unsaved group edits.
  function fillDepth() {
    const hidden = !picked || !depth?.available(picked)
    if (oneDepth.hidden !== hidden) oneDepth.hidden = hidden
  }
  function fillOne() {
    const c = room.config, screens = galleryScreens(c)
    if (!picked || !screens.some(s => s.id === picked)) picked = screens[0]?.id ?? null
    if (oneScreen.options.length !== screens.length || oneScreen.options[0]?.value !== screens[0]?.id || oneScreen.options[screens.length - 1]?.value !== screens.at(-1)?.id)
      oneScreen.replaceChildren(...screens.map(s => new Option(screenLabel(s.id), s.id)))
    fillDepth()
    oneOwn.disabled = oneNext.disabled = oneKeep.disabled = !picked
    if (!picked) { oneStatus.textContent = 'There are no screens'; return }
    oneScreen.value = picked
    const own = ownGroup(c, picked), g = groupOf(c, picked)
    oneStatus.textContent = own ? 'Its own program: ' + programLabel(own.program) : g ? 'Follows ' + g.name + ': ' + programLabel(g.program) : 'In no group: it shows the test pattern'
    oneOwn.textContent = own ? 'Edit its program below' : 'Give it its own program'
    oneFollow.disabled = !own
    oneKeep.textContent = own?.program.kind === 'fixed' ? 'Let go of the kept one' : 'Keep this one'
    oneGroup.replaceChildren(...(own || !g ? [new Option(own ? 'Its own' : 'None', '')] : []), ...c.groups.filter(x => !isOwnGroup(x)).map(x => new Option(x.name, x.id)))
    oneGroup.value = own || !g ? '' : g.id
    if (!keep(oneScale)) oneScale.value = String(Math.round(screenScale(c, picked) * 100))
    oneAspect.value = screenAspect(c, picked) ?? ''
  }
  const change = (work: () => void, done: string) => { dirty.clear(); try { work(); say(done) } catch (error) { say('Not applied: ' + (error as Error).message) } }
  oneScreen.addEventListener('change', () => { picked = oneScreen.value; clicked = true; fillOne() })
  oneOwn.addEventListener('click', () => {
    if (!picked) return
    const id = picked
    change(() => { if (!ownGroup(room.config, id)) room.setConfig(withOwnProgram(room.config, id)); selectedId = ownGroupId(id); fill() }, screenLabel(id) + ' has its own program: change it under Groups and programs')
    groups.scrollIntoView({ block: 'nearest' })
  })
  oneFollow.addEventListener('click', () => { if (picked) change(() => room.setConfig(followGroup(room.config, picked!)), screenLabel(picked) + ' follows its group') })
  oneDepth.addEventListener('click', () => {
    if (!picked || !depth?.available(picked)) return
    oneDepth.disabled = true
    void depth.play(picked).then(say).finally(() => { oneDepth.disabled = false })
  })
  oneNext.addEventListener('click', () => { if (picked) room.nextScreen(picked) })
  oneKeep.addEventListener('click', () => { if (picked) change(() => room.keepScreen(picked!), screenLabel(picked) + ' updated') })
  oneGroup.addEventListener('change', () => { if (picked && oneGroup.value) change(() => room.setConfig(moveToGroup(room.config, picked!, oneGroup.value)), screenLabel(picked) + ' moved') })
  oneScale.addEventListener('change', () => { if (picked) change(() => room.setConfig(adjustScreen(room.config, picked!, { scale: Number(oneScale.value) / 100 })), screenLabel(picked) + ' resized') })
  oneAspect.addEventListener('change', () => { if (picked) change(() => room.setConfig(adjustScreen(room.config, picked!, { aspect: (oneAspect.value || null) as Aspect | null })), screenLabel(picked) + ' reshaped') })

  function fill() {
    const c = room.config
    fillOne()
    for (const tier of GALLERY_TIERS) {
      const count = counts.get(tier)!, aspect = aspects.get(tier)!
      if (!keep(count)) count.value = String(c.tiers[tier].count)
      if (!keep(aspect)) aspect.value = c.tiers[tier].aspect
    }
    for (const [key, input] of wallInputs) if (!keep(input)) input.value = String(c.wall[key])
    for (const [key, input] of dreamInputs) if (!keep(input)) input.value = String(c.dreamscape[key])
    for (const [key, input] of museumInputs) if (!keep(input)) input.value = String(c.museum[key])
    layout.value = c.layout; environment.value = c.environment; effects.checked = c.effects; floor.checked = floorShown(c); frames.value = c.frames
    arrangement.value = c.dreamscape.arrangement; flight.checked = c.dreamscape.flight
    // Only the chosen layout's own settings.
    wall.hidden = c.layout !== 'wall-of-wonders'; dream.hidden = c.layout !== 'floating-dreamscape'; museum.hidden = c.layout !== 'infinite-museum'
    // The Dreamscape has nothing to float in without an environment.
    for (const option of environment.options) option.disabled = option.value === 'void' && c.layout === 'floating-dreamscape'
    const at = c.groups.findIndex(g => g.id === selectedId)
    if (at >= 0) selected = at
    if (selected >= c.groups.length) selected = Math.max(0, c.groups.length - 1)
    groupSelect.replaceChildren(...c.groups.map((g, i) => new Option(g.name, String(i))))
    groupSelect.value = String(selected)
    const g = group()
    selectedId = g?.id
    if (g) {
      program.value = g.program.kind
      // Kept on a screen, never chosen from a list.
      for (const option of program.options) if (option.value === 'fixed') option.hidden = option.disabled = g.program.kind !== 'fixed'
      if (document.activeElement !== members) members.value = g.members.join(', ')
      const p = g.program
      minSeconds.value = String(p.kind === 'slideshow' ? p.minSeconds : 30)
      maxSeconds.value = String(p.kind === 'slideshow' ? p.maxSeconds : 120)
      synced.checked = g.synchronized; muted.checked = g.audio.muted; volume.value = String(g.audio.volume)
      editFolders = p.kind === 'slideshow' || p.kind === 'videos' ? structuredClone(p.folders) : []
      drawFolders()
    }
    profile.value = c.performance.profile
    if (!keep(maxVideos)) maxVideos.value = String(c.performance.maxVideos)
    pictures.value = c.performance.pictures; videoRate.value = String(c.performance.videoRate); edges.value = c.performance.edges; smooth.checked = c.performance.smooth; pace.value = c.performance.pace; furnishing.value = c.performance.furnishing
    focus.checked = c.audio.focus
    fillStatus()
  }
  /** Labels and the saved list only: never touches a setting being edited. */
  function fillStatus() {
    fillDepth()
    pause.textContent = room.allPaused() ? 'Resume all' : 'Pause all'
    travel.textContent = room.inside ? 'Back to the hub' : 'Go to the Infinite Gallery'
    const s = room.saved
    savedSelect.replaceChildren(...(s.list.length ? s.list.map(g => new Option(g.name, g.id)) : [new Option(s.state === 'unavailable' ? 'Join a private room to save' : 'No saved setups', '')]))
    savedSelect.value = s.list[s.index]?.id ?? ''
    load.disabled = remove.disabled = rename.disabled = !s.list.length
    save.disabled = !media.available
    const setup = room.setup
    saveOver.textContent = setup ? 'Save ' + setup.name : 'Save'
    saveOver.disabled = !media.available || !setup?.changed
    undo.disabled = !room.canUndoLoad
    savedStatus.textContent = (setup ? 'Open now: ' + setup.name + (setup.changed ? ' (changed since you saved it)' : '') : 'This wall is not saved under a name yet.') +
      (s.hidden ? ' Some saved setups are hidden: they use something you cannot open on this account now.' : '')
  }
  function drawDiagnostics() {
    const d = room.diagnostics
    diagnostics.textContent = d.placed + ' of ' + d.screens + ' screens placed' + (d.unplaced ? ' (' + d.unplaced + ' have no room: ' + (room.dreaming || room.inMuseum ? 'use fewer or smaller screens' : 'add rows or columns') + ')' : '') +
      ' · ' + d.videoCapable + ' video-first · videos ' + d.videosLive + ' live of ' + d.videosRequested + ' wanted, budget ' + room.config.performance.maxVideos +
      ' · textures about ' + d.textureMB + ' MB · ' + d.fps + ' fps · ' + d.note
    const set = (key: string, value: string, note: string, tone = '') => { const g = gauge.get(key)!; g.value.textContent = value; g.note.textContent = note; g.row.dataset.tone = tone }
    const budget = room.config.performance.maxVideos, frame = d.target ? 1000 / d.target : 0
    if (!room.inside) for (const g of gauge.values()) { g.value.textContent = '–'; g.note.textContent = ''; g.row.dataset.tone = '' }
    else {
      set('rate', d.fps + ' of ' + d.target, 'frames a second · ' + d.late + '% late · slowest ' + d.slowMs + ' ms', d.late > 12 ? 'bad' : d.late > 3 ? 'fair' : 'good')
      set('work', d.scriptMs + ' ms', 'by the page' + (d.gpuMs === null ? '' : ', ' + d.gpuMs + ' ms by the graphics chip') + ', of ' + Math.round(frame * 10) / 10 + ' ms to spend', Math.max(d.scriptMs, d.gpuMs ?? 0) > frame ? 'bad' : Math.max(d.scriptMs, d.gpuMs ?? 0) > frame * 0.8 ? 'fair' : 'good')
      set('drawn', d.drawCalls + ' draw calls', d.triangles.toLocaleString() + ' triangles')
      set('videos', d.videosLive + ' of ' + budget, d.videosRequested + ' wanted' + (d.videosLive ? ' · ' + d.videoFrames + ' new video frames a second' : ''))
      set('memory', 'about ' + d.textureMB + ' MB', 'pictures, videos and surroundings')
      set('pictures', d.pictureMs ? d.pictureMs + ' ms' : '–', d.pictureMs ? 'usually · slowest lately ' + d.pictureSlowMs + ' ms · ' + d.imagesLoading + ' on their way' : 'no pictures loaded yet')
      set('waiting', String(d.videosSuspended + d.resting), [d.videosSuspended ? d.videosSuspended + ' waiting for a video player' : '', d.resting ? d.resting + ' out of sight' : '', d.eased ? 'easing off, step ' + d.eased + ' of 3' : ''].filter(Boolean).join(' · ') || 'every screen is showing', d.eased ? 'fair' : '')
    }
  }
  let shownResult = ''
  function fillSpeed() {
    const { state, step, at, of, before, target } = room.speed.view, results = room.tests, going = room.speed.running
    speedStart.textContent = going ? 'Stop the speed test' : 'Run the speed test'
    speedStart.disabled = !going && !room.inside
    speedStatus.textContent = state === 'preparing' ? 'Making test pictures and videos…' : step ? at + ' of ' + of + ': ' + step.label + (before === null ? '' : ' · the last one made ' + Math.round(before) + ' of ' + target + ' frames a second') + '. Leave this page in front.'
      : room.inside ? 'Three to four minutes: five sizes from 16 to 200 screens, what pictures and videos each cost, every place, then more and more scenery. Your own wall comes back afterwards. In the headset it is on the gallery tablet’s Home page.' : 'Go to the Infinite Gallery first.'
    // A test still going would read as one cut short.
    speedKept.hidden = going || !results.length
    const key = JSON.stringify([results.map(r => r.id + r.steps.length + r.end), speedResults.value])
    if (key === shownResult) return
    const newest = results[0]?.id !== speedResults.options[0]?.value, chosen = newest ? results[0]?.id : speedResults.value
    speedResults.replaceChildren(...results.map(r => new Option(new Date(r.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + speedTitle(r), r.id)))
    const result = results.find(r => r.id === chosen) ?? results[0]
    if (result) speedResults.value = result.id
    speedText.textContent = result ? speedReport(result) : ''
    // Another device's result says nothing about this one.
    speedUse.disabled = !result || !room.speed.results.some(r => r.id === result.id) || !suggestedSettings(result)
    shownResult = JSON.stringify([results.map(r => r.id + r.steps.length + r.end), speedResults.value])
  }
  function drawFolders() {
    folderList.replaceChildren(...editFolders.map((f, i) => {
      const name = media.folderName(f) ?? (media.allows(f.libraryId) ? 'A folder' : 'A folder that is not shown now')
      const drop = el('button', { type: 'button', textContent: 'Remove' })
      drop.addEventListener('click', () => { editFolders.splice(i, 1); drawFolders() })
      return el('li', {}, name + (f.recursive ? ' (with subfolders)' : '') + ' ', drop)
    }))
    picker.refresh(); drawPicker()
  }
  const kindNow = () => program.value === 'videos' ? 'video' as const : 'image' as const
  function toggleFolder(f: GalleryFolder) {
    const at = editFolders.findIndex(x => x.libraryId === f.libraryId && x.folderId === f.folderId)
    if (at < 0 && editFolders.length >= MAX_PROGRAM_FOLDERS) { say('A program takes ' + MAX_PROGRAM_FOLDERS + ' folders at most'); return }
    if (at >= 0) editFolders.splice(at, 1); else editFolders.push({ ...f, recursive: recursive.checked })
    // Folders are for a slideshow or videos: the first one says so.
    if (editFolders.length && program.value !== 'slideshow' && program.value !== 'videos') program.value = 'slideshow'
    say('Press Apply group to play ' + (editFolders.length === 1 ? 'this folder' : 'these folders'))
    drawFolders()
  }
  let drawing = false
  function drawPicker() {
    // Asked for by the wall itself while it draws: once is enough.
    if (drawing || !(root as HTMLDetailsElement).open) return
    drawing = true
    try {
      if (picker.kind !== kindNow()) picker.open(kindNow())
      const { path, here, message } = picker, added = !!here && editFolders.some(f => f.libraryId === here.folder.libraryId && f.folderId === here.folder.folderId)
      up.hidden = !path.length
      pickPath.textContent = path.join(' / ') || (kindNow() === 'video' ? 'Everything with videos' : 'Everything with pictures')
      all.hidden = !here; all.textContent = (added ? '✓ All of ' : '+ All of ') + (here?.name ?? ''); all.setAttribute('aria-pressed', String(added))
      again.hidden = !message?.retry
      posters?.show(picker.tiles(), message?.text)
    } finally { drawing = false }
  }
  up.addEventListener('click', () => picker.up())
  again.addEventListener('click', () => picker.retry())
  all.addEventListener('click', () => { if (picker.here) toggleFolder(picker.here.folder) })
  program.addEventListener('change', () => drawPicker())
  groupSelect.addEventListener('change', () => { selected = Number(groupSelect.value); selectedId = group()?.id; fill() })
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
  layout.addEventListener('change', () => { const l = layout.value as GalleryLayout; apply(withLayout(current(), l), LAYOUT_LABELS[l]) })
  environment.addEventListener('change', () => { const c = current(); c.environment = environment.value as GalleryEnvironment; apply(c, ENVIRONMENT_LABELS[c.environment]) })
  frames.addEventListener('change', () => { const c = current(); c.frames = frames.value as FrameChoice; apply(c, 'Frames: ' + FRAME_LABELS[c.frames]) })
  floor.addEventListener('change', () => apply(withFloor(current(), floor.checked), floor.checked ? 'The floor shows' : 'The floor is hidden'))
  effects.addEventListener('change', () => { const c = current(); c.effects = effects.checked; apply(c, effects.checked ? 'The scenery moves' : 'The scenery holds still') })
  arrangement.addEventListener('change', () => { const c = current(); c.dreamscape.arrangement = arrangement.value as Arrangement; apply(c, ARRANGEMENT_LABELS[c.dreamscape.arrangement]) })
  applyDream.addEventListener('click', () => {
    const c = current()
    for (const [key, input] of dreamInputs) c.dreamscape[key] = Number(input.value)
    apply(c, 'Arrangement updated')
  })
  applyMuseum.addEventListener('click', () => {
    const c = current()
    for (const [key, input] of museumInputs) c.museum[key] = Number(input.value)
    apply(c, 'Museum updated')
  })
  another.addEventListener('click', () => { dirty.clear(); room.newMuseum(); say('Another museum: number ' + room.config.museum.plan) })
  nextRoom.addEventListener('click', () => { room.nextRoom(); say(room.whereabouts) })
  nextFloor.addEventListener('click', () => { room.nextFloor(); say(room.whereabouts) })
  flight.addEventListener('change', () => { const c = current(); c.dreamscape.flight = flight.checked; apply(c, flight.checked ? 'Flight on: W A S D flies where you look' : 'Flight off') })
  spot.addEventListener('click', () => room.nextPerch())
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
      : kind === 'videos' ? { kind, folders: editFolders } : kind === 'off' ? { kind } : kind === 'fixed' && g.program.kind === 'fixed' ? g.program : { kind: 'pattern' }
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
    selectedId = created.id
    newName.value = ''
    apply(c, name + ' added: list its screens, choose a program, then Apply group')
  })
  removeGroup.addEventListener('click', () => {
    const c = current()
    const g = c.groups[selected]
    if (!g) return
    c.groups.splice(selected, 1)
    selected = 0; selectedId = undefined
    apply(c, g.name + ' removed; its screens show the test pattern unless another group lists them')
  })
  pause.addEventListener('click', () => room.pauseAll())
  next.addEventListener('click', () => room.nextAll())
  shuffle.addEventListener('click', () => room.reshuffleAll())
  profile.addEventListener('change', () => {
    const c = current(); const p = profile.value as PerformanceProfile
    c.performance = profileSettings(p)
    apply(c, 'Performance: ' + PERFORMANCE_PROFILES[p].label)
  })
  const tune = (change: Partial<PerformanceSettings>, done: string) => { const c = current(); Object.assign(c.performance, change); apply(c, done) }
  pictures.addEventListener('change', () => tune({ pictures: pictures.value as PictureDetail }, 'Picture detail updated'))
  videoRate.addEventListener('change', () => tune({ videoRate: Number(videoRate.value) as PerformanceSettings['videoRate'] }, 'Videos are drawn up to ' + videoRate.value + ' times a second'))
  edges.addEventListener('change', () => tune({ edges: edges.value as EdgeDetail }, 'The corners change in VR, while you are in the gallery'))
  pace.addEventListener('change', () => tune({ pace: pace.value as HeadsetPace }, 'The headset is asked for this while you are in the gallery'))
  furnishing.addEventListener('change', () => tune({ furnishing: furnishing.value as Furnishing }, 'Seats, lights and trees updated'))
  smooth.addEventListener('change', () => tune({ smooth: smooth.checked }, smooth.checked ? 'The gallery eases off by itself when it falls behind' : 'The gallery never eases off by itself'))
  speedStart.addEventListener('click', () => { if (room.speed.running) room.speed.stop(); else void room.speed.start().catch(error => { room.speed.stop(); say('The speed test did not start: ' + (error as Error).message) }) })
  speedResults.addEventListener('change', fillSpeed)
  speedCopy.addEventListener('click', () => {
    const copied = () => { speedCopy.textContent = 'Copied'; setTimeout(() => { speedCopy.textContent = 'Copy this result' }, 2000) }
    navigator.clipboard.writeText(speedText.textContent ?? '').then(copied, () => { getSelection()?.selectAllChildren(speedText); say('Press Ctrl+C to copy the selected result') })
  })
  speedUse.addEventListener('click', () => { const r = room.tests.find(x => x.id === speedResults.value), s = r && suggestedSettings(r); if (s) change(() => room.useSettings(s), 'Using what the speed test held') })
  maxVideos.addEventListener('change', () => { const c = current(); c.performance.maxVideos = Math.round(Number(maxVideos.value)); apply(c, 'Video budget updated') })
  focus.addEventListener('change', () => { const c = current(); c.audio.focus = focus.checked; apply(c, focus.checked ? 'One group heard at a time' : 'Groups may play sound together') })
  save.addEventListener('click', () => {
    room.saveAs(saveName.value).then(() => { say('Saved ' + saveName.value.trim()); saveName.value = '' }, notSaved)
  })
  saveOver.addEventListener('click', () => { const name = room.setup?.name; room.saveSetup().then(() => say('Saved ' + name), notSaved) })
  undo.addEventListener('click', () => { room.undoLoad(); say('Back to the wall you had') })
  rename.addEventListener('click', () => { if (savedSelect.value) room.renameSaved(savedSelect.value, saveName.value).then(() => { say('Renamed'); saveName.value = '' }, notSaved) })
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
  let speedState = ''
  /** The graphics chip is timed only while someone can see the number. */
  const watchChip = () => { if (!room.speed.running) room.meter.watch((root as HTMLDetailsElement).open && room.inside) }
  room.subscribe(() => {
    watchChip()
    if (!(root as HTMLDetailsElement).open) return
    fillDepth()
    // Nobody reads this page from inside a headset, and the speed test there would measure it being written.
    const measured = room.speed.view.state === 'running' && room.immersive
    if (!measured && performance.now() - shownDiag > 400) { shownDiag = performance.now(); drawDiagnostics(); fillSpeed() }
    else if (speedState !== room.speed.view.state + room.speed.view.at) fillSpeed()
    speedState = room.speed.view.state + room.speed.view.at
    // Refill only when the wall or the saved list changed, so a group being edited is not reset.
    const savedKey = JSON.stringify([room.saved, room.setup, room.canUndoLoad]) + room.inside + room.allPaused()
    if (filledConfig !== room.config) { filledConfig = room.config; filledSaved = savedKey; fill() }
    else if (filledSaved !== savedKey) { filledSaved = savedKey; fillStatus() }
  })
  root.addEventListener('toggle', () => { watchChip(); if ((root as HTMLDetailsElement).open) { fill(); fillSpeed(); picker.open(kindNow()); drawPicker(); void room.refreshSaved() } })
  fill(); drawDiagnostics(); fillSpeed()
  return {
    /** The screen being edited, for its lit frame. */
    screen: () => (root as HTMLDetailsElement).open && room.inside && clicked ? picked : null,
    /** A screen was clicked in the gallery: open its controls. */
    openScreen(id: string) {
      picked = id; clicked = true
      const drawer = root as HTMLDetailsElement
      if (!drawer.open) drawer.open = true
      fill()
      say(screenLabel(id))
      // Once the panel has taken its place beside the picture; the page itself never scrolls.
      setTimeout(() => one.scrollIntoView({ block: 'start' }))
    },
    /** The private room was joined or left: catalog access changed. */
    accessChanged() { picker.forget(); if ((root as HTMLDetailsElement).open) { picker.open(kindNow()); void room.refreshSaved(); fill() } },
    /** The mature switch was turned, or there are other libraries. */
    mediaChanged() { picker.recheck(); drawFolders(); fillDepth() },
  }
}
