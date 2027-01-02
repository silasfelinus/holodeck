import { StudioGalleryTablet, STUDIO_ENTRY, studioEntryAt } from './studioGallery'
import { AR_TARGETS_CONTROLS, AR_TARGETS_ENTRY, arTargetButtons, arTargetsHit } from './arTargetsTablet.ts'
import { drawGymMap, GYM_ENTRY, inGymRect } from './arGymSetup.ts'
import { AR_ROOM_LINE, arRoomAt, arRoomEntry, arRoomSpots } from './arRoomTablet.ts'
import { AR_BUTTON, arButtonHit, arButtonLabel, isActiveAR, type ArControls } from './arControl.ts'
import { createTabletShell, nearTablet, TABLET_SCREEN_Z } from './tabletShell'
import type { CastTablet } from './castTablet'
import type { GuestbookTablet } from './guestbookTablet'
import { FRIENDS_BACK, drawFriends } from './friends'
import type { Friends } from './friends'
import { DEFAULT_STARTER_PIECES, type StarterSlot } from '../../../packages/scene-protocol/starter-costume.ts'
import { PIN_KEYS, PIN_MIN, pinRect, type MaturePinKey } from './matureMedia'
import { isMeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog'
import type { MeshChoice, MeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog'
import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import { drawAvatarGeometry } from './avatarGeometryPreview.ts'
import { HEAD_LABELS, SHAPE_LABELS, styleName, isAvatarAction, type AvatarWardrobe } from './avatarWardrobe'
import { SHAPE_LIMIT, SHAPE_SLIDERS, SKIN_EXTRAS } from '../../../packages/scene-protocol/makeover.ts'
import { drawAvatarWardrobe } from './avatarWardrobeView'
import { drawPicture } from './libraryTileDraw'
import { drawMedia, mediaAt, mediaView } from './mediaTablet'
import type { MediaPress, MediaShelf } from './mediaTablet'
import { accountAt, cornerAt, cornerSpots, drawAccount, drawCorner } from './tabletCorner'
import type { AccountControls } from './tabletCorner'
import type { TabletPage } from './toolkitState'
import { DESKTOP_TABLET_BUTTONS, DESKTOP_TABLET_ENTRY, desktopKeyAt, desktopKeyboard, isDesktopTabletAction, monitorLabel, softKeyCommands } from './desktopLayout'
import type { DesktopTabletAction, SoftLayer, SoftModifier } from './desktopLayout'
import { STEAM_TABLET_BUTTONS, STEAM_TABLET_ENTRY, GAME_KEY_HELP, isSteamTabletAction, steamSlotRect } from './steamLayout'
import type { SteamTabletControls, VaultTabletControls } from './toolkitState'
import { GALLERY_EXIT, drawGalleryTablet } from './galleryTabletView'
import type { GalleryTablet } from './galleryTablet'
import { drawEffectBars } from './effectsTablet'
import type { EffectsTablet } from './effectsTablet'
import { VAULT_BACK, VAULT_TABLET_BUTTONS, VAULT_TABLET_ENTRY, isVaultTabletAction, vaultRowRect } from './vaultLayout'
import {
  Color3,
  DynamicTexture,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  TransformNode,
  Vector3,
  Matrix,
  WebXRState,
} from '@babylonjs/core'
import { Ray } from '@babylonjs/core'
import type { Scene, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import { CAT_EDIT_ENTRY, catEditEntryAt, drawCatRoomEditor, pressCatRoomEditor } from './catRoomEditorTablet.ts'
import type { CatRoomEditor } from './catRoomEditor.ts'
import { MAKEOVER_ROW, Toolkit, editMediaSearch, shapeSpot, tabletActionAt, TABLET_SCALE, GRIP_PLACEMENTS, tabOf, pulseToolkitFeedback, TABLET_RETURN, isTabletReturn, MEDIA_SEARCH_ROWS, isMediaSearchAction, isLibraryTabletAction, tabletTabAt, tabletTabs, tabWidth, TAB_X } from './toolkitState'
import { LibraryTablet } from './libraryTablet'
import type { TabletTab, Hand, DesktopTabletControls, MediaTabletControls, MediaSearchKey, LibraryTabletControls, SkyTabletControls } from './toolkitState'
import { isSkyTabletAction, isFitTabletAction, isEffectsPage, fitTurn, FIT_ROW_Y, FIT_STEP_X, FIT_STEP_WIDTH } from './toolkitState'
import { FIT_AXES, FIT_STEPS, FitStore, fitLabel, fitQuaternion, nextHandLook, nextHandSize, nextWalkSpeed, nextWalkStick, resetFit, turnFit } from './xrFit'
import type { FitTarget, XrFit } from './xrFit'
import { padOf } from './handPads.ts'
import { LOOKS, isLookId } from './visualLooks'
import type { LookId } from './visualLooks'
import { frameJob } from './galleryPerformance'
import { drawPowers, POWER_TABS, powerAt, powersSignature, powersSpots } from './powersTablet'
import type { PowerId, PowersControls } from './powersTablet'
import { PowerPictures } from './powerPictures'
import { drawPlaces, inPlacesCatalog, placesAt, placesCatalog, PLACES_SCROLL_STEP, placesSpots, worldNow, worldPage } from './placesTablet'
import type { PlaceGroup } from './placesList'
import type { PlacesControls } from './placesTablet'
import { PlacePictures } from './placePictures'
import { MessagesTablet, messagesAt, messagesSpots, messagesTabLabel } from './messagesTablet'
import { FRONT, tabletBackdrop, tabletSurface } from './tabletFront.ts'
import type { Messages } from './messages'
import type { MessageFaces } from './messageFaces'
import { ControlsPages, controlsSpots, drawControls } from './controlsMap'
import type { ControlsNow } from './controlsMap'
import type { Device } from './rebind'
import { drawToys, toyAt, toySpots } from './toyTablet'
import type { ToyControls } from './toyTablet'
import { DeckTablet, DECK_ENTRY } from './deckTablet'
import { PORTABLE_LAB_ENTRY, portableLabEntryAt } from './portableCauldron.ts'
import type { ItemId } from '../../../packages/toys/items.ts'
import { EquipmentPaletteChoice } from './equipmentPalette'
import type { EquipmentPalette } from './equipmentPalette'
import { XrArtCollectionPicker } from './xrArtCollectionPicker'
import { DEFAULT_STATION, STATION_STYLES, isStationStyle, nextStationStyle, stationLabel } from './mediaStationLayout'
import type { StationStyle } from './mediaStationLayout'
import type { ArtCollectionChoice } from './artCollectionState'
import type { MicState } from './micState'
import { HandShare, Steps, Touch, nearestSpot, nextSpot, spotAt } from './tabletInput'
import type { Point, Rect, Side, Spot, Tip, Way } from './tabletInput'

// The same state and comfort control are available in desktop and XR.
// Private tool visuals are never serialized into the room snapshot.
/** Pages with the whole face to themselves, corner and all. */
import { FamiliarPage, type FamiliarControls } from './familiarTablet.ts'

const CARD_TABLE_ENTRY = { x: 655, y: 456, w: 81, h: 46 }
const COVERED: ReadonlySet<string> = new Set<TabletPage>(['guestbook', 'gallery-tablet', 'desktop-keys'])

export function createToolkit(canvas: HTMLCanvasElement, selectObject: (id: string) => void,
    applyLook: (id: LookId) => void) {
  const state = new Toolkit()
  const studioGallery = new StudioGalleryTablet(() => { if (state.page === 'studio-catalog') draw() })
  const wantsStudioGallery = () => state.page === 'studio-catalog' || state.page === 'studio-catalog-search'
  const decks = new DeckTablet(() => sync())
  let drawnDecks = '', decksCheck = 0
  const equipment = new EquipmentPaletteChoice()
  const equipmentSelect = document.querySelector<HTMLSelectElement>('#tool-equipment')!
  for (const choice of equipment.choices) equipmentSelect.add(new Option(choice.label, choice.id))
  let ar: ArControls | undefined
  let alchemyStation: { available(): boolean; active(): boolean; toggle(): void } | undefined
  let catEditor: { controller: CatRoomEditor; available(): boolean } | undefined
  const catEditBack=()=>{state.page='places';catEditor?.controller.show(false)}
  let familiar: FamiliarControls & Pick<import('./debbieFamiliar.ts').DebbieFamiliar,'view'|'poseStudio'|'canPose'|'preparePortrait'|'animate'|'animatePress'|'stopAnimate'> | undefined
  const familiarPage = new FamiliarPage()
  let guestbook: GuestbookTablet | undefined
  let cast: CastTablet | undefined
  // Friends (docs/invites.md): the link they come by, and who is here.
  let friends: Friends | undefined
  let inCity = () => false
  let updateGloves: (palette: EquipmentPalette) => void = () => {}
  let media: MediaTabletControls | undefined
  let library: LibraryTabletControls | undefined
  const shelf = new LibraryTablet()
  // The poster wall as this person's own big screen (posterWall.ts).
  let wall: { state(): 'none' | 'call' | 'away'; toggle(): void } | undefined
  let canReturn = () => false
  // A closing hand that is not taking the tablet across takes hold of something in the room.
  let takesHold: (controller: WebXRInputSource) => void = () => {}
  let returnToHolodeck = () => {}
  let meshControls: { list(before: number | null, signal: AbortSignal): Promise<{ items: MeshChoice[]; next: number | null }>; place(choice: MeshChoice): Promise<string>; transform(objectId: string, action: MeshTransformAction): Promise<void> } | undefined
  let meshRoom = 0, meshIndex = 0, meshAuthorized = false, meshBusy = false
  let meshItems: MeshChoice[] = []
  let meshOffset = 0, meshNext: number | null = null
  let meshStatus = 'Approved runtime meshes'
  let meshAbort: AbortController | undefined
  let roomMeshes = new Set<string>()
  const hasSelectedMesh = () => roomMeshes.has(state.selectedObject)
  function setMeshRoom(revision: number, ids: readonly string[] = []) {
    roomMeshes = new Set(ids)
    if (revision === meshRoom) return
    meshRoom = revision
    meshAbort?.abort()
    meshAuthorized = false; meshBusy = false; meshItems = []; meshIndex = 0; meshOffset = 0; meshNext = null
    if (!revision) { if (state.page === 'assets' || state.page === 'asset-transform' || state.page === 'cast' || state.page === 'vault' || state.page === 'vault-search') state.page = 'items'; updateXR(); return }
    void refreshMeshes()
  }
  async function refreshMeshes(append = false) {
    if (!meshRoom || !meshControls || (append && (meshBusy || meshNext === null || !meshAuthorized))) return
    const before = append ? meshNext : null
    meshAbort?.abort()
    const request = new AbortController()
    meshAbort = request; meshBusy = true; meshStatus = 'Loading approved assets'; updateXR()
    try {
      const { items, next } = await meshControls.list(before, request.signal)
      if (request.signal.aborted) return
      meshAuthorized = true; meshNext = next
      if (append) {
        const seen = new Set(meshItems.map(item => item.id))
        meshItems.push(...items.filter(item => !seen.has(item.id)))
        if (meshOffset + 1 < meshItems.length) meshOffset++
      } else { meshItems = items; meshOffset = 0; meshIndex = 0 }
      meshStatus = meshItems.length ? 'Ready to place (no previews available)' : next !== null ? 'More results to scan' : 'No approved runtime meshes yet'
    } catch {
      if (request.signal.aborted) return
      meshAuthorized = false; meshItems = []; meshNext = null; meshStatus = 'Asset catalogue unavailable'
      if ((state.page === 'assets' && !studioGallery.scope) || state.page === 'cast' || state.page === 'vault' || state.page === 'vault-search') state.page = 'items'
    } finally { if (!request.signal.aborted) { meshBusy = false; updateXR() } }
  }
  function scrollMeshes(by: 1 | -1) {
    if (!meshAuthorized || meshBusy) return false
    if (by > 0 && meshOffset + 2 >= meshItems.length && meshNext !== null) { void refreshMeshes(true); return true }
    const next = Math.max(0, Math.min(Math.max(0, meshItems.length - 2), meshOffset + by))
    if (next === meshOffset) return false
    meshOffset = next
    return true
  }
  async function transformSelectedMesh(action: MeshTransformAction) {
    const id = state.selectedObject
    if (!meshAuthorized || !meshControls || !hasSelectedMesh() || meshBusy) return
    meshBusy = true; meshStatus = 'Saving transform'; updateXR()
    try { await meshControls.transform(id, action); selectObject(id) }
    catch { meshStatus = 'Transform refused; select again' }
    finally { meshBusy = false; updateXR() }
  }
  async function placeMesh() {
    const item = meshItems[meshIndex], revision = meshRoom
    if (!meshAuthorized || meshBusy || !item || !meshControls) return
    meshBusy = true; meshStatus = 'Placing asset in shared room'; updateXR()
    try {
      const id = await meshControls.place(item)
      if (meshRoom !== revision && meshRoom !== revision + 1) return
      state.page = 'assets'
      selectObject(id)
    } catch { if (meshRoom === revision) meshStatus = 'Placement refused; refresh assets' }
    finally { if (meshRoom === revision) meshBusy = false; updateXR() }
  }
  let wardrobe: AvatarWardrobe | undefined
  let sky: SkyTabletControls | undefined
  // Music effects: presets, controls and saved profiles for the world somebody stands in.
  let effects: EffectsTablet | undefined
  let drawnEffects = '', effectsCheck = 0
  // Virtual PC desktop: its page, and a keyboard that takes over the tablet face.
  let desktop: DesktopTabletControls | undefined
  let softLayer: SoftLayer = 'letters'
  let armed = new Set<SoftModifier>()
  const desktopSignature = () => JSON.stringify([desktop?.snapshot() ?? null, softLayer, [...armed]])
  // Steam library (t-097): a shelf reached from the Desktop page.
  let steam: SteamTabletControls | undefined
  const steamSignature = () => {
    const view = steam?.snapshot()
    return JSON.stringify([view ? { ...view, slots: view.slots.map(slot => ({ ...slot, cover: !!slot.cover })) } : null, steam?.searchDraft() ?? ''])
  }
  // Unreal vault: packs on the PC not in Holodeck yet, reached from Assets.
  let vault: VaultTabletControls | undefined
  const vaultSignature = () => JSON.stringify([vault?.snapshot() ?? null, vault?.searchDraft() ?? ''])
  // Superpowers: the first tab, chosen here and used in the city.
  let powers: PowersControls | undefined
  const powerPictures = new PowerPictures()
  let drawnPowers = '', powersCheck = 0
  let powerTab: (typeof POWER_TABS)[number] = 'mobility'
  const powersNow = () => powersSignature(powers?.view(), powerTab, powerPictures.revision)
  // Places: the second tab, to go anywhere from anywhere.
  let places: PlacesControls | undefined
  let lastPlaceGroups: readonly PlaceGroup[] | undefined
  let placesOpen = 0, placesOffset = 0, placesIn: string | undefined
  /** The pages of the tab. In a music world its map is the first of them, and the one that is open after coming in. */
  const placesPage = () => {
    const groups = typeof places?.groups === 'function' ? places.groups() : places?.groups
    if (groups !== lastPlaceGroups) { lastPlaceGroups = groups }
    const here = places?.world?.()
    if (here?.world.id !== placesIn) { placesOpen = here ? 0 : Math.max(0, placesOpen - (placesIn ? 1 : 0)); placesIn = here?.world.id }
    const catalog = placesCatalog(lastPlaceGroups ?? [], placesOffset)
    placesOffset = catalog.catalog?.offset ?? 0
    const pages = here ? [worldPage(here), catalog] : [catalog]
    placesOpen = Math.min(placesOpen, Math.max(0, pages.length - 1))
    return pages
  }
  const placePictures = new PlacePictures()
  let drawnPlaces = '', placesCheck = 0
  const placesNow = () => { const page = placesPage()[placesOpen]; return [placesOpen, placesOffset, places?.here(), placePictures.revision, page?.places.map(place => place.id).join(','), page?.here ? worldNow(places?.world?.()) : ''].join('|') }
  function scrollPlaces(amount: number) {
    const pages = placesPage(), current = pages[placesOpen]
    if (!current || !Number.isFinite(amount) || amount === 0) return false
    if (!current.catalog) {
      if (amount < 0 || pages.length < 2) return false
      placesOpen = 1; placesOffset = 0; return true
    }
    const limited = Math.max(0, Math.min(current.catalog.max, placesOffset + amount))
    if (limited !== placesOffset) { placesOffset = limited; return true }
    if (amount < 0 && placesOffset === 0 && placesOpen > 0 && pages.length > 1) { placesOpen = 0; return true }
    return false
  }
  // Messages: an administrator's own conversations and voice notes, after Assets.
  let messages: Messages | undefined, faces: MessageFaces | undefined
  const talk = new MessagesTablet()
  let drawnMessages = '', messagesCheck = 0
  /** On its own page everything that changes; elsewhere only what its tab says. */
  const messagesNow = () => !messages?.admin ? '' : state.page === 'messages' ? [messages.revision, faces?.revision, Math.round(messages.recorder.loud * 4)].join('|') : messagesTabLabel(messages) + messages.unread
  // Controls: what every button does, a picture for each way to play (Conductor holodeck/t-159).
  const controlsPages = new ControlsPages()
  let playing: (() => Omit<ControlsNow, 'walk' | 'tablet'>) | undefined, drawnControls = '', controlsCheck = 0
  let account: AccountControls | undefined, drawnAccount = '', accountCheck = 0
  /** Who is signed in, as far as the face shows it: the corner always, the rest on its own page. */
  const accountNow = () => { const view = account?.view(); return !view ? '' : immersed() + (state.page === 'account' ? JSON.stringify(view) : view.state) }
  /** The page that a sheet of the page's lies on, for when it goes. */
  let underneath: TabletPage | 'controls' | undefined, sheet: 'account' | 'more' = 'more'
  const controlsNow = (): ControlsNow => ({ ...(playing?.() ?? { place: 'walk', used: 'mouse', pad: null, stranger: false, bare: false }), walk: fit.walk, tablet: state.hand })
  // Assets: the third tab, the items that do something first (owner direction 2026-12-24).
  let toys: ToyControls | undefined
  const itemPictures = new PowerPictures<ItemId>('/kr-item/')
  let drawnToys = '', toysCheck = 0
  const toysNow = () => JSON.stringify([toys?.view(), meshAuthorized, itemPictures.revision, alchemyStation?.active(), toys?.cardTableState])
  let sorter: { available(): boolean; launch(): void } | undefined
  // The Infinite Gallery (t-032): there and back, and its own pages of controls.
  let gallery: { inside(): boolean; go(): void; controls: GalleryTablet } | undefined
  let drawnGallery = false
  /** The open page's own wall of pictures, pulled and lit like the library's, if it has one. */
  const wallNow = () => state.page === 'library' ? shelf : state.page === 'gallery-tablet' ? gallery?.controls.shelf : undefined
  const viewOf = () => wallNow()?.surface.view
  const letWallGo = () => { shelf.cancel(); gallery?.controls.shelf?.cancel() }
  let look: LookId = 'original'
  // Fit and walking: this headset's own mesh corrections and walking stick,
  // read once and saved on every change (no room or account state).
  let fitStorage: Storage | undefined
  try { fitStorage = window.localStorage } catch {}
  const fitStore = new FitStore(fitStorage)
  let fit: XrFit = fitStore.load()
  let fitTarget: FitTarget = 'hands'
  let fitKept = true
  let applyFit: (value: XrFit) => void = () => {}
  function changeFit(next: XrFit) {
    fit = next
    fitKept = fitStore.save(fit)
  }
  // Media station style: a local, per-browser choice (no room or account change).
  const STATION_KEY = 'holodeck.media-station'
  let station: StationStyle = DEFAULT_STATION
  try { const saved = localStorage.getItem(STATION_KEY); if (isStationStyle(saved)) station = saved } catch {}
  let applyStation: (style: StationStyle) => void = () => {}
  const stationSelect = document.querySelector<HTMLSelectElement>('#tool-station')!
  for (const style of STATION_STYLES) stationSelect.add(new Option(stationLabel(style), style))
  function chooseStation(style: StationStyle) {
    station = style
    try { localStorage.setItem(STATION_KEY, style) } catch {}
  }
  const lookSelect = document.querySelector<HTMLSelectElement>('#tool-look')!
  const hand = document.querySelector<HTMLSelectElement>('#tool-hand')!
  const snap = document.querySelector<HTMLButtonElement>('#tool-snap')!
  const size = document.querySelector<HTMLButtonElement>('#tool-size')!
  const placement = document.querySelector<HTMLButtonElement>('#tool-grip-placement')!
  const haptics = document.querySelector<HTMLButtonElement>('#tool-haptics')!
  const walkStick = document.querySelector<HTMLButtonElement>('#tool-walk')!
  const walkSpeed = document.querySelector<HTMLButtonElement>('#tool-walk-speed')!
  let updateXR = () => draw()
  let loadArtCollections: ((signal: AbortSignal) => Promise<ArtCollectionChoice[]>) | undefined
  const artwork = new XrArtCollectionPicker(
    signal => loadArtCollections ? loadArtCollections(signal) : Promise.reject(Error('Artwork unavailable')),
    () => updateXR(),
  )
  function closeArtwork() {
    artwork.clear()
    if (state.page === 'artwork') state.page = 'gallery-menu'
  }
  // The tablet's face is one canvas standing on the page. The headset shows the same
  // canvas on the tablet in your hand, so what is drawn, the tabs and what a press does
  // are the same in both (owner direction 2026-12-23).
  const face = document.querySelector<HTMLCanvasElement>('#tablet-face')!
  face.width = 768; face.height = 512
  const context = face.getContext('2d')!
  let texture: DynamicTexture | undefined
  /** Whether a headset is on: only then is the face sent to the graphics card. */
  let immersed = () => false
  let onPage = false
  /** Whether anybody can see the tablet now, in the hand or on the page. */
  const inUse = () => immersed() ? state.equipped === 'tablet' : onPage
  const shown = () => { if (immersed()) { texture?.update(); frameJob('tablet') } }
  let mic: MicState | null = null
  // Whether a turned tablet still faces its viewer has to be measured again.
  let facingChecked = false

  function drawMic(y: number) {
    if (!mic) return
    const labels: Record<MicState, string> = {
      off: 'Mic off · Join voice on the room panel',
      joining: 'Mic pending · Waiting for permission',
      muted: 'Mic muted · Hold B or Y to talk',
      live: 'Mic live · Let go to mute',
      unavailable: 'Mic unavailable · Check microphone',
    }
    context.fillStyle = mic === 'live' ? '#ffb1a8' : mic === 'unavailable' ? '#ffd287' : '#b5d9f5'
    // Under the page's name there is a narrow line for it, clear of the name and of what stands beside.
    context.font = y < 85 ? 'bold 14px sans-serif' : 'bold 21px sans-serif'
    context.fillText(labels[mic], 32, y, y < 85 ? 258 : 500)
  }
  // What can be pressed on the page as it is drawn now. The library's own list moves, so it is asked for when it is needed.
  let spots: Spot[] = []
  const spot = (x: number, y: number, width: number, height: number, key = [x, y, width].join()) => { spots.push({ x, y, width, height, key }) }
  let lastMediaState = ''
  /** The Media tab: what plays, what can be started, and how the place answers (mediaTablet.ts). */
  let drawnMedia = ''
  let mediaCategory: MediaShelf['id'] | undefined
  let portable: {
    state(): 'none' | 'call' | 'away'; toggle(): void
    pocket(): import('./pocketClip').PocketClipState
    choose(): boolean; playPause(): void; stop(): void
  } | undefined
  const mediaNow = () => mediaView({ browsing: state.page === 'library', category: mediaCategory, ...(library?.shelves() ?? { shelves: [], shuffle: false }), lib: library?.tabletSnapshot(), film: media?.snapshot(), place: effects?.place(), wall: wall?.state() ?? 'none', portable: portable?.state(), pocket: portable?.pocket(), friends: !!friends, guestbook: !!guestbook })
  const mediaSignature = () => { const pin = library?.tabletSnapshot().pin; return JSON.stringify(pin ?? [mediaNow(), library?.pictures.arrived]) }
  let drawnSorter = false
  let lastReturn = false
  /** The page's corner always stands; in a headset the way back takes its place. */
  const corner = () => !!account && !immersed()
  let drawnWall = 'none'
  let lastSkyState = ''
  let libraryCheck = 0
  let lastDesktopState = ''
  let desktopCheck = 0
  function drawDesktopKeys() {
    const controls = desktop?.snapshot()
    lastDesktopState = desktopSignature()
    context.fillStyle = '#102438'
    context.fillRect(0, 0, 768, 512)
    for (const { rect, label, key } of desktopKeyboard(softLayer)) {
      const live = !!controls?.control || key.kind === 'back' || key.kind === 'layer'
      context.fillStyle = !live ? '#293843' : key.kind === 'modifier' && armed.has(key.code) ? '#23796f' : '#28566a'
      context.fillRect(rect.x, rect.y, rect.width, rect.height)
      if (live) spot(rect.x, rect.y, rect.width, rect.height)
      context.fillStyle = '#ffffff'
      context.font = 'bold ' + (label.length > 2 ? 22 : 30) + 'px sans-serif'
      const width = Math.min(rect.width - 8, context.measureText(label).width)
      context.fillText(label, rect.x + (rect.width - width) / 2, rect.y + rect.height / 2 + 10, rect.width - 8)
    }
    context.fillStyle = '#a6c5d8'
    context.font = '22px sans-serif'
    context.fillText(controls?.control ? 'Typing on the PC' : 'No control of the PC', 240, 43, 290)
    context.fillText('Shift, Ctrl and Alt apply to the next key · double tap L3 or R3: away', 32, 496, 704)
    shown()
  }

  type TabletButton = (label: string, x: number, y: number, width: number, height: number, active?: boolean, disabled?: boolean) => void
  let lastSteamState = ''
  let steamCheck = 0
  let lastVaultState = ''
  let vaultCheck = 0
  let lastGalleryState = ''
  let galleryCheck = 0
  function drawVault(button: TabletButton) {
    const view = vault?.snapshot()
    lastVaultState = vaultSignature()
    context.fillStyle = '#a6c5d8'
    context.font = '21px sans-serif'
    context.fillText(view?.status ?? 'Join a private room', 32, 182, 704)
    if (view?.review) {
      context.fillStyle = '#ffffff'
      context.font = 'bold 24px sans-serif'
      context.fillText('Confirm these ' + view.review.length + ' packs', 32, 222, 704)
      context.font = '18px sans-serif'
      view.review.forEach((name, index) => {
        context.fillText((index + 1) + '. ' + name, 32 + Math.floor(index / 5) * 352, 260 + index % 5 * 33, 340)
      })
      const cancel = VAULT_TABLET_BUTTONS['vault-import']
      button('Back to selection', cancel.x, cancel.y, cancel.width, cancel.height, false, view.busy)
      button('Queue selected', VAULT_BACK.x, VAULT_BACK.y, VAULT_BACK.width, VAULT_BACK.height, true, view.busy)
      return
    }
    if (view?.available) {
      if (!view.rows.length) {
        context.fillStyle = '#ffffff'; context.font = '24px sans-serif'
        context.fillText(view.query ? 'No pack names match "' + view.query + '"' : 'Nothing here', 32, 240, 704)
      }
      view.rows.forEach((row, index) => {
        const rect = vaultRowRect(index)
        spot(rect.x, rect.y, rect.width, rect.height)
        context.fillStyle = row.selected ? '#2f6f8f' : '#1d2c38'
        context.fillRect(rect.x, rect.y, rect.width, rect.height)
        context.fillStyle = '#ffffff'; context.font = 'bold 20px sans-serif'
        if (row.selectable) {
          context.strokeStyle = '#bdd3df'
          context.strokeRect(rect.x + 11, rect.y + 12, 17, 17)
          if (row.selected) context.fillRect(rect.x + 15, rect.y + 16, 9, 9)
        }
        context.fillText(row.name, rect.x + 40, rect.y + 27, 367)
        context.fillStyle = row.selected ? '#e6f4ff' : '#a6c5d8'; context.font = '16px sans-serif'
        context.fillText(row.label, rect.x + 420, rect.y + 27, rect.width - 430)
      })
    }
    const at = (action: keyof typeof VAULT_TABLET_BUTTONS, label: string, active = false, disabled = false) => {
      const rect = VAULT_TABLET_BUTTONS[action]
      button(label, rect.x, rect.y, rect.width, rect.height, active, disabled)
    }
    const off = !view?.available
    at('vault-prev', '◀', false, off || view!.pages < 2)
    at('vault-filter', view?.filterLabel ?? 'Not imported', false, off)
    at('vault-search', view?.query ? 'Search: ' + view.query : 'Search…', !!view?.query, off)
    at('vault-next', view && view.pages > 1 ? (view.page + 1) + '/' + view.pages + ' ▶' : '▶', false, off || view!.pages < 2)
    at('vault-refresh', 'Refresh', false, !vault)
    at('vault-import', view?.importLabel ?? 'Import', false, !view?.canImport)
    button('← Assets', VAULT_BACK.x, VAULT_BACK.y, VAULT_BACK.width, VAULT_BACK.height)
  }
  function drawSteam(button: TabletButton) {
    const view = steam?.snapshot()
    lastSteamState = steamSignature()
    context.fillStyle = '#a6c5d8'
    context.font = '21px sans-serif'
    context.fillText(view?.selectedLine && !view.status.startsWith('Asking') && !view.status.startsWith('Starting') ? view.selectedLine : view?.status ?? 'Join a private room', 32, 180, 704)
    if (!view?.available) return
    view.slots.forEach((slot, index) => {
      const rect = steamSlotRect(index)
      spot(rect.x, rect.y, rect.width, rect.height)
      context.fillStyle = slot.selected ? '#65e6cf' : '#28566a'
      context.fillRect(rect.x - 4, rect.y - 4, rect.width + 8, rect.height + 8)
      if (slot.cover) context.drawImage(slot.cover, rect.x, rect.y, rect.width, rect.height)
      else {
        context.fillStyle = '#1b3446'
        context.fillRect(rect.x, rect.y, rect.width, rect.height)
        context.fillStyle = '#ffffff'
        context.font = 'bold 17px sans-serif'
        // The name, word-wrapped, when Steam has no cover picture for it.
        let line = '', y = rect.y + 30
        for (const word of slot.name.split(' ')) {
          if (context.measureText(line + ' ' + word).width > rect.width - 12 && line) { context.fillText(line, rect.x + 6, y, rect.width - 12); line = word; y += 22 }
          else line = line ? line + ' ' + word : word
          if (y > rect.y + rect.height - 30) break
        }
        if (line && y <= rect.y + rect.height - 30) context.fillText(line, rect.x + 6, y, rect.width - 12)
      }
      if (slot.running) {
        context.fillStyle = 'rgba(16, 36, 56, 0.85)'
        context.fillRect(rect.x, rect.y + rect.height - 28, rect.width, 28)
        context.fillStyle = '#65e6cf'
        context.font = 'bold 17px sans-serif'
        context.fillText('▶ Playing', rect.x + 8, rect.y + rect.height - 8, rect.width - 16)
      }
    })
    const at = (action: keyof typeof STEAM_TABLET_BUTTONS, label: string, active = false, disabled = false) => {
      const rect = STEAM_TABLET_BUTTONS[action]
      button(label, rect.x, rect.y, rect.width, rect.height, active, disabled)
    }
    at('steam-prev', '◀', false, view.pages < 2)
    at('steam-sort', view.sortLabel)
    at('steam-search', view.query ? 'Search: ' + view.query : 'Search…', !!view.query)
    at('steam-next', '▶', false, view.pages < 2)
    at('steam-play', view.playLabel, view.playLabel === 'Launch anyway', !view.canPlay)
    at('steam-quit', view.quitLabel, false, !view.canQuit)
    at('steam-keys', 'Game keys: ' + (view.gameKeys ? 'on' : 'off'), view.gameKeys, !view.gameKeys && !view.canGameKeys)
    if (view.gameKeys) {
      context.fillStyle = '#ffd287'
      context.font = '17px sans-serif'
      context.fillText(GAME_KEY_HELP, 32, 404, 704)
    } else if (view.pages > 1) {
      context.fillStyle = '#a6c5d8'
      context.font = '17px sans-serif'
      context.fillText('Page ' + (view.page + 1) + ' of ' + view.pages, 32, 404, 704)
    }
  }

  function draw() {
    // An administrator who left takes the page along.
    if (state.page === 'messages' && !messages?.admin) state.page = 'powers'
    canvas.dataset.xrTabletPage = state.page
    const tabs = tabletTabs(messages?.admin === true)
    if (!wantsStudioGallery()) delete canvas.dataset.standardGallery
    canvas.dataset.tabletTabs = tabs.map(([tab]) => tab).join(',')
    drawnMessages = messagesNow()
    spots = []
    // Before any page that covers the header, or the frame loop would ask for this again every frame.
    drawnGallery = gallery?.inside() === true
    const button = (label: string, x: number, y: number, width: number, height: number, active = false, disabled = false, size = 31) => {
      const margin = size < 31 ? 8 : 20
      tabletSurface(context as unknown as CanvasRenderingContext2D, x, y, width, height,
        disabled ? FRONT.quiet : active ? '#4a392c' : FRONT.panel,
        active ? FRONT.accent : FRONT.border)
      if (!disabled) spot(x, y, width, height)
      context.fillStyle = '#ffffff'
      context.font = `bold ${size}px sans-serif`
      context.fillText(label, x + margin, y + height / 2 + 11, width - 2 * margin)
    }
    if (state.page === 'library-player') {
      const lib = library?.tabletSnapshot(), pin = lib?.pin
      if (pin) {
        drawnMedia = mediaSignature()
        context.fillStyle = '#102438'
        context.fillRect(0, 0, 768, 512)
        context.fillStyle = '#ffffff'
        context.font = 'bold 38px sans-serif'
        context.fillText(pin.title, 32, 61)
        context.font = '32px sans-serif'
        context.fillText('● '.repeat(pin.digits) + '○ '.repeat(Math.max(0, PIN_MIN - pin.digits)), 32, 113)
        PIN_KEYS.forEach((key, i) => button(key === 'clear' ? '⌫' : key === 'submit' ? 'Confirm' : key, ...pinRect(i), false, pin.busy))
        button('Cancel', 572, 401, 164, 75)
        context.fillStyle = '#d3ecfe'
        context.font = '24px sans-serif'
        context.fillText(pin.message || 'PIN stays on this device.', 572, 201, 164)
        shown()
        return
      }
    }
    if (state.page === 'desktop-keys') { drawDesktopKeys(); return }
    tabletBackdrop(context as unknown as CanvasRenderingContext2D)
    if (state.page === 'guestbook') {
      button('← Media', 32, 18, 188, 54)
      context.fillStyle = '#65e6cf'; context.font = 'bold 35px sans-serif'
      context.fillText('GUESTBOOK', 240, 54, 490)
      guestbook?.draw(context, button)
      shown()
      return
    }
    // The gallery's pages have the whole face to themselves, with one way out to the rest of the tablet.
    if (state.page === 'gallery-tablet') {
      lastReturn = canReturn()
      const view = gallery?.controls.view()
      lastGalleryState = gallery?.controls.signature() ?? ''
      button('Gallery menu', GALLERY_EXIT.x, GALLERY_EXIT.y, GALLERY_EXIT.width, GALLERY_EXIT.height)
      if (!gallery?.controls.shelf) drawMic(93)
      if (view) {
        canvas.dataset.galleryTabletPage = view.page
        canvas.dataset.galleryTabletScreen = gallery?.controls.screen ?? 'none'
        drawGalleryTablet(context as unknown as CanvasRenderingContext2D, view)
        for (const { id, x, y, width, height, disabled } of view.buttons) if (!disabled) spot(x, y, width, height, id)
        const folders = gallery?.controls.shelf
        folders?.draw(context as unknown as CanvasRenderingContext2D, mic === 'live', performance.now())
        canvas.dataset.galleryTabletFolders = JSON.stringify(folders?.said() ?? null)
      }
      shown()
      return
    }
    context.fillStyle = FRONT.accent
    context.font = '600 13px system-ui'
    context.fillText('KIND ROBOTS  /  FIELD GUIDE', 32, 25)
    context.fillStyle = FRONT.ink
    context.font = 'bold 33px system-ui'
    context.fillText(tabs.find(([tab]) => tab === tabOf(state.page))?.[1] ?? 'Holodeck', 32, 59, 178)
    lastReturn = canReturn()
    // Beside the page's corner there is room for a shorter one.
    if (lastReturn) { if (corner()) button('← Back', TABLET_RETURN[0], TABLET_RETURN[1], 144, TABLET_RETURN[3], true); else button('← Back to Holodeck', ...TABLET_RETURN, true) }
    const arState = ar?.state() ?? 'unavailable'
    canvas.dataset.tabletAr = arState
    const arDisabled = arState === 'checking' || arState === 'switching' || arState === 'unavailable'
    button(arButtonLabel(arState), AR_BUTTON.x, AR_BUTTON.y, AR_BUTTON.width, AR_BUTTON.height, !arDisabled, arDisabled, 13)
    if (arState === 'to-ar' || arState === 'to-vr') {
      context.fillStyle = FRONT.rose; context.font = '12px system-ui'
      context.fillText('Tap again', AR_BUTTON.x + 4, 81, AR_BUTTON.width)
    }
    const canClearEffects = isActiveAR(arState) && !!ar?.clearEffects
    canvas.dataset.tabletArClear = String(canClearEffects)
    button(canClearEffects ? 'Clear all FX' : 'Desktop', DESKTOP_TABLET_ENTRY.x, DESKTOP_TABLET_ENTRY.y, DESKTOP_TABLET_ENTRY.width, DESKTOP_TABLET_ENTRY.height, !canClearEffects && (state.page === 'desktop' || state.page === 'steam' || state.page === 'steam-search'))
    drawMic(79)
    drawnAccount = accountNow()
    if (account && (!lastReturn || corner())) {
      drawCorner(context as unknown as CanvasRenderingContext2D, !immersed(), account.view().state, state.page === 'account' ? 'account' : state.page === 'sheet' ? sheet : null)
      for (const { action, rect } of cornerSpots(!immersed())) spot(rect.x, rect.y, rect.width, rect.height, 'corner-' + action)
    }
    const wide = tabWidth(tabs.length)
    const surface = context as unknown as CanvasRenderingContext2D
    tabletSurface(surface, 28, 85, 708, 64, FRONT.quiet, FRONT.border, 18)
    const tabButton = (label: string, x: number, active: boolean) => {
      if (active) tabletSurface(surface, x + 2, 91, wide - 4, 52, '#4a392c', FRONT.accent, 12)
      spot(x, 85, wide, 64)
      context.fillStyle = active ? FRONT.accent : FRONT.ink
      context.font = tabs.length > 9 ? '600 14px system-ui' : '600 15px system-ui'
      const lines = label === 'Character Maker' ? ['Character', 'Maker'] : [label]
      lines.forEach((line, i) => {
        const width = Math.min(wide - 6, context.measureText(line).width)
        context.fillText(line, x + (wide - width) / 2, lines.length === 2 ? 111 + 18 * i : 122, wide - 6)
      })
    }
    tabs.forEach(([tab, label], index) => tabButton(tab === 'messages' ? messagesTabLabel(messages!) : label, TAB_X(index, tabs.length), tab === tabOf(state.page)))
    if (messages?.admin && messages.unread && !messages.recording) talk.unread(context as unknown as CanvasRenderingContext2D, messages.unread, TAB_X(tabs.findIndex(([tab]) => tab === 'messages'), tabs.length) + wide - 13, 98)
    if (state.page === 'powers') {
      const view = powers?.view()
      drawnPowers = powersNow()
      if (view) {
        if (inUse()) powerPictures.start(view.cards.map(card => card.id))
        drawPowers(context as unknown as CanvasRenderingContext2D, view, powerTab, powerPictures.get)
        spots.push(...powersSpots(view, powerTab))
      }
    }
    if (state.page === 'places' && places) {
      const pages = placesPage(), page = pages[placesOpen]!
      if (inUse()) placePictures.want(page.places)
      drawnPlaces = placesNow()
      drawPlaces(context as unknown as CanvasRenderingContext2D, page, placesOpen, pages.length, places.here(), placePictures.get)
      spots.push(...placesSpots(page))
      if(catEditor?.available())button('Edit Cat Room',CAT_EDIT_ENTRY.x,CAT_EDIT_ENTRY.y,CAT_EDIT_ENTRY.width,CAT_EDIT_ENTRY.height,false,false,22)
    }
    if(state.page==='cat-edit'&&catEditor?.available())drawCatRoomEditor(context as unknown as CanvasRenderingContext2D,button,catEditor.controller,catEditBack)
    if (state.page === 'account' && account) drawAccount(context as unknown as CanvasRenderingContext2D, account.view(), button)
    if (state.page === 'messages' && messages && faces) {
      if (inUse()) faces.want(messages.view === 'list' ? messages.onPage.map(row => row.partner) : messages.view === 'people' ? messages.peopleOnPage : messages.open ? [messages.open.partner] : [])
      talk.draw(context as unknown as CanvasRenderingContext2D, messages, faces.get, Date.now())
      spots.push(...messagesSpots(messages))
      canvas.dataset.messages = JSON.stringify({ view: messages.view, threads: messages.threads?.length ?? null, open: messages.open?.id ?? null, lines: messages.open?.lines.length ?? 0, shot: messages.shot && [messages.shot.image.width, messages.shot.image.height], recorder: messages.recorder.state, seconds: messages.recorder.seconds, problem: messages.recorder.problem || messages.status })
    }
    if (state.page === 'controls') {
      const now = controlsNow(), view = controlsPages.view(now)
      drawnControls = controlsPages.signature(now)
      drawControls(context as unknown as CanvasRenderingContext2D, view)
      spots.push(...controlsSpots(view))
      canvas.dataset.controlsMap = view.scheme + ' ' + view.place.id
    }
    if (state.page === 'items' && toys) {
      const view = toys.view()
      if (inUse()) itemPictures.start(view.cards.map(card => card.id))
      drawnToys = toysNow()
      drawToys(context as unknown as CanvasRenderingContext2D, view, meshAuthorized || !!studioGallery.scope, itemPictures.get)
      spots.push(...toySpots(view, meshAuthorized || !!studioGallery.scope))
      const { x, y, w, h } = DECK_ENTRY
      const hasTable=!!toys.toggleCardTable
      button('Card decks', x, y, hasTable ? 74 : w, h, false, false, hasTable ? 14 : 20)
      if(hasTable){
        const r=CARD_TABLE_ENTRY, placed=toys.cardTableState==='placed'
        button(placed ? 'Stow table' : 'Card table',r.x,r.y,r.w,r.h,placed,false,14)
        if(toys.cardTableState==='blocked') button('Find a clear spot in VR or desktop',r.x-209,r.y-37,290,31,false,false,14)
      }
      if (alchemyStation?.available() && view.shelves.some(shelf => shelf.id === 'party' && shelf.open)) {
        const r = PORTABLE_LAB_ENTRY
        button(alchemyStation.active() ? 'Stow cauldron' : 'Alchemy cauldron', r.x, r.y, r.width, r.height, alchemyStation.active(), false, 19)
        spots.push({ ...r, key: 'portable-alchemy' })
      }
    }
    if (state.page === 'decks') {
      drawnDecks = decks.signature()
      decks.draw(surface, button)
      spots.push(...decks.cells())
      canvas.dataset.cardsDeck = JSON.stringify([decks.table.deck.id, decks.table.left, decks.table.hand.length, decks.table.table.length])
    } else delete canvas.dataset.cardsDeck
    if (state.page === 'friends' && friends) drawFriends(context as unknown as CanvasRenderingContext2D, friends.view(), button)
    if (state.page === 'desktop') {
      const controls = desktop?.snapshot()
      lastDesktopState = desktopSignature()
      const owner = !!controls?.available && controls.canHost && (controls.connected || !controls.sharing)
      const live = !!controls?.control
      context.fillStyle = '#a6c5d8'
      context.font = '24px sans-serif'
      context.fillText(controls?.status ?? 'Join a private room', 32, 186, 440)
      button('Steam games ▸', STEAM_TABLET_ENTRY.x, STEAM_TABLET_ENTRY.y, STEAM_TABLET_ENTRY.width, STEAM_TABLET_ENTRY.height, false, !steam || !controls?.canHost)
      const at = (action: DesktopTabletAction, label: string, active = false, disabled = false) => {
        const rect = DESKTOP_TABLET_BUTTONS[action]
        button(label, rect.x, rect.y, rect.width, rect.height, active, disabled)
      }
      at('desk-toggle', controls?.running || controls?.connected ? 'Stop desktop' : 'Start desktop', !!controls?.running, !owner)
      at('desk-monitor', monitorLabel(controls?.monitor ?? 0, controls?.monitors ?? 0), false, !owner || !controls?.running || (controls?.monitors ?? 0) < 2)
      at('desk-share', controls?.sharing ? 'Shown to the room' : 'Show to the room', !!controls?.sharing, !owner || !controls?.running)
      at('desk-guests', 'Guests control: ' + (controls?.guestControl ? 'on' : 'off'), !!controls?.guestControl, !owner || !controls?.sharing)
      at('desk-keys', 'Keyboard', false, !live)
      at('desk-scroll-up', 'Scroll ▲', false, !live)
      at('desk-scroll-down', 'Scroll ▼', false, !live)
      at('desk-right-click', 'Right click', false, !live)
      at('desk-escape', 'Esc', false, !live)
      at('desk-enter', 'Enter', false, !live)
    } else if (state.page === 'vault') {
      drawVault(button)
    } else if (state.page === 'vault-search') {
      lastVaultState = vaultSignature()
      const disabled = !vault?.snapshot().available
      context.fillStyle = '#a6c5d8'
      context.font = '23px sans-serif'
      context.fillText(disabled ? 'Text entry unavailable' : vault?.searchDraft() || 'Type part of a pack name', 32, 185, 510)
      button('← Vault', 560, 158, 176, 42)
      MEDIA_SEARCH_ROWS.forEach((row, y) => Array.from(row).forEach((char, x) =>
        button(char, 32 + 71 * x, 210 + 52 * y, 65, 46, false, disabled)))
      button('Space', 32, 422, 168, 50, false, disabled)
      button('Backspace', 208, 422, 168, 50, false, disabled)
      button('Clear', 384, 422, 168, 50, false, disabled)
      button('Search', 560, 422, 176, 50, false, disabled)
    } else if (state.page === 'steam') {
      drawSteam(button)
    } else if (state.page === 'steam-search') {
      lastSteamState = steamSignature()
      const disabled = !steam?.snapshot().available
      context.fillStyle = '#a6c5d8'
      context.font = '23px sans-serif'
      context.fillText(disabled ? 'Text entry unavailable' : steam?.searchDraft() || 'Type part of a game name', 32, 185, 510)
      button('← Games', 560, 158, 176, 42)
      MEDIA_SEARCH_ROWS.forEach((row, y) => Array.from(row).forEach((char, x) =>
        button(char, 32 + 71 * x, 210 + 52 * y, 65, 46, false, disabled)))
      button('Space', 32, 422, 168, 50, false, disabled)
      button('Backspace', 208, 422, 168, 50, false, disabled)
      button('Clear', 384, 422, 168, 50, false, disabled)
      button('Show', 560, 422, 176, 50, false, disabled)
    } else if (state.page === 'gallery-menu') {
      drawnSorter = sorter?.available() === true
      button('Gallery controls', 32, 168, 704, 76, false, !gallery)
      if (artwork.available) button('Artwork collections', 32, 258, 704, 76)
      if (drawnSorter) button('Art Sorter', 32, 348, 704, 76)
      button(drawnGallery ? 'Back to the hub' : 'Enter Infinite Gallery', 32, 438, 704, 58, false, !gallery)
    } else if (state.page === 'library' || state.page === 'library-player') {
      if (state.page === 'library') {
        shelf.draw(context as unknown as CanvasRenderingContext2D, { returning: lastReturn, live: false, screen: wall?.state() ?? 'none' }, performance.now())
        drawnWall = wall?.state() ?? 'none'
        const { surface } = shelf
        canvas.dataset.tabletLibrary = JSON.stringify({ key: surface.source.key, total: surface.source.total, scroll: Math.round(surface.scroll.at), category: mediaCategory ?? null })
      }
      const view = mediaNow(), covers = library?.pictures
      drawnMedia = mediaSignature()
      drawMedia(context as unknown as CanvasRenderingContext2D, view, (tile, width) => covers?.get(tile, width), drawPicture)
      for (const { id, x, y, width, height, disabled } of view.buttons) if (!disabled) spot(x, y, width, height, 'media-' + id)
      canvas.dataset.tabletMedia = JSON.stringify({ keys: Object.fromEntries(view.buttons.filter(b => !b.disabled).map(b => [b.id, [b.x, b.y, b.width, b.height]])), bars: Object.fromEntries(view.bars.map(b => [b.id, Math.round(b.value * 100) / 100])), said: view.texts.map(t => t.text) })
    } else if (state.page === 'fit') {
      button('Hands', 32, 158, 170, 46, fitTarget === 'hands')
      button('Tablet', 212, 158, 170, 46, fitTarget === 'tablet')
      button('Reset', 392, 158, 164, 46)
      button('← Back', 566, 158, 170, 46)
      const names = { pitch: 'Tilt', yaw: 'Turn', roll: 'Twist' } as const
      FIT_AXES.forEach((axis, row) => {
        const y = FIT_ROW_Y(row)
        context.fillStyle = '#ffffff'
        context.font = 'bold 28px sans-serif'
        context.fillText(names[axis] + ' ' + fit[fitTarget][axis] + '°', 32, y + 33, 170)
        FIT_STEPS.forEach((step, index) => button((step > 0 ? '+' : '−') + Math.abs(step) + '°', FIT_STEP_X(index), y, FIT_STEP_WIDTH, 46))
      })
      button(fit.walk === 'off' ? 'Walk: off' : 'Walk: ' + fit.walk + ' stick', 32, 384, 194, 50, fit.walk !== 'off')
      button('Speed: ' + fit.speed, 234, 384, 164, 50, false, fit.walk === 'off')
      button('Size: ' + fit.handSize + '%', 406, 384, 144, 50)
      button('Hands: ' + fit.handLook, 558, 384, 178, 50)
      context.fillStyle = '#a6c5d8'
      context.font = '22px sans-serif'
      context.fillText((fitKept ? 'Saved on this headset as you go' : 'Could not save here; kept until you leave') +
        (fit.walk === 'off' ? ' · both sticks teleport' : ' · ' + (fit.walk === 'left' ? 'right' : 'left') + ' stick teleports and turns'), 32, 468, 704)
    } else if (state.page === 'familiar') {
      const view=familiarPage.current?.view(), buttons=familiarPage.buttons()
      for(const {key,x,y,on,portrait,view:card} of familiarPage.cards()) {
        const spot=buttons.find(b=>b.id==='card-'+key)!
        button('',spot.x,spot.y,spot.w,spot.h,on,spot.disabled)
        context.fillStyle='#1b3041'
        context.fillRect(x+12,y+17,48,48)
        if(portrait)context.putImageData(portrait,x+12,y+17)
        else { context.fillStyle=FRONT.ink;context.font='bold 23px sans-serif';context.fillText(card.name[0]??'',x+27,y+49) }
        context.fillStyle=FRONT.ink;context.font='bold 24px sans-serif'
        context.fillText(card.name,x+74,y+36,260)
        context.fillStyle=card.out?'#9be7c4':'#a6c5d8';context.font='21px sans-serif'
        context.fillText(card.status,x+74,y+64,260)
      }
      if(familiar?.portrait()) canvas.dataset.familiarPortrait='debbie'
      for(const b of buttons)if(!b.id.startsWith('card-'))button(b.label,b.x,b.y,b.w,b.h,!!b.on,b.disabled,b.id==='pose'?23:undefined)
      if(view) {
        context.fillStyle=FRONT.ink;context.font='22px sans-serif'
        if(!view.manual&&view.choose){context.textAlign='center';context.fillText(view.name,384,360,460);context.textAlign='left'}
        context.fillText(view.heightNotice || 'Height: '+Math.round(view.height/.0254)+' in',212,485,view.pose===undefined?340:168)
        context.fillStyle='#a6c5d8';context.font='20px sans-serif'
        let line='', y=412
        for(const word of view.note.split(' ')) {
          if(line&&context.measureText(line+' '+word).width>700&&y<430){context.fillText(line,32,y,704);line=word;y+=25} else line=line?line+' '+word:word
        }
        context.fillText(line,32,y,704)
      }
    } else if (state.page === 'animate') {
      const view = familiar?.view(), available=!!familiar?.canPose()
      context.fillStyle=FRONT.ink;context.font='23px sans-serif'
      context.fillText(!view?.out?'Enable Debbie in Familiar to animate her.':!available?'Debbie needs a loaded model and a clear, tracked floor.':'Approved clips · Debbie stays in place.',32,184,704)
      for(const b of familiar?.animate.buttons(available)??[])button(b.label,b.x,b.y,b.w,b.h,b.on,b.disabled,23)
      context.font='20px sans-serif'
      context.fillText('Other actors need an approved compatible rig and clip.',32,432,704)
    } else if (state.page === 'pose-studio') {
      const view=familiar?.poseStudio.view(familiar.canPose())
      for(const {text,x,y} of view?.labels??[]){context.fillStyle=FRONT.ink;context.font='21px sans-serif';context.fillText(text,x,y,732-x)}
      for(const b of view?.buttons??[])button(b.label,b.x,b.y,b.w,b.h,b.on,b.disabled,22)
    } else if (state.page === 'comfort') {
      button('Controls ▸', 32, 158, 704, 46, true)
      button('Snap turn: ' + state.snapAngle + '°', 32, 212, 344, 50)
      button('Fit and walking ▸', 392, 212, 344, 50)
      button('Tablet: ' + state.tabletSize, 32, 270, 344, 50, state.tabletSize === 'large')
      button('Haptics: ' + (state.haptics ? 'on' : 'off'), 392, 270, 344, 50, state.haptics)
      button('Hand: ' + state.hand, 32, 330, 344, 50)
      button('Grip: ' + state.gripPlacement, 392, 330, 344, 50)
      button('Music effects', 32, 400, 344, 58, false, !effects)
      button('Looks', 392, 400, 344, 58)
      if (ar?.comfort && isActiveAR(ar.state())) button('Room comfort ▸', 32, 462, 704, 42, true)
    } else if (state.page === 'ar-comfort') {
      const room = ar?.comfort?.()
      button('Reduced motion: ' + (room?.reducedMotion ? 'on' : 'off'), 32, 158, 704, 50, !!room?.reducedMotion, !room)
      button('Creatures: ' + Math.round((room?.creatureDensity ?? 1) * 100) + '%', 32, 216, 704, 50, false, !room)
      button('Horror: ' + (room?.horror ?? 'off'), 32, 274, 704, 50, room?.horror !== 'off', !room)
      const gym = ar && isActiveAR(ar.state()) ? ar.gym : undefined
      button('Flashes: ' + (room?.flashes === false ? 'off' : 'on'), 32, 332, gym ? 344 : 704, 50, room?.flashes !== false, !room)
      if (gym) button('Gym preview ›', GYM_ENTRY.x, GYM_ENTRY.y, GYM_ENTRY.width, GYM_ENTRY.height)
      const targets = ar && isActiveAR(ar.state()) ? ar.targets?.() : undefined
      button('← Settings', 32, 400, targets ? 430 : 704, 46)
      if (targets) button('Targets ▸', AR_TARGETS_ENTRY.x, AR_TARGETS_ENTRY.y, AR_TARGETS_ENTRY.width, AR_TARGETS_ENTRY.height, targets.enabled)
      if (ar && isActiveAR(ar.state())) {
        const room = ar.room?.()
        if (room) button(arRoomEntry(room), 32, 455, 210, 47, room.phase === 'on', false, 19)
        const scan = ar.scan?.()
        if (scan) {
          button(scan.label, 250, 455, 264, 47, true, false, 17)
          button('Save Room', 522, 455, 214, 47, scan.canSave, !scan.canSave, 18)
        }
      }
    } else if (state.page === 'ar-gym') {
      const gym = ar && isActiveAR(ar.state()) ? ar.gym?.view() : undefined
      if (gym) {
        for (const spot of gym.buttons) button(spot.label, spot.x, spot.y, spot.width, spot.height, spot.on, spot.disabled, 18)
        drawGymMap(context,gym)
        context.fillStyle='#e0f2ff'; context.font='18px system-ui'; context.textAlign='left'
        context.fillText(gym.subtitle,32,434,700)
        context.fillText(gym.hint,404,467,320)
      } else button('← Room comfort', 32, 450, 344, 44)
    } else if (state.page === 'ar-targets') {
      const targets = ar && isActiveAR(ar.state()) ? ar.targets?.() : undefined
      if (targets) {
        for (const spot of arTargetButtons(targets)) button(spot.label, spot.x, spot.y, spot.width, spot.height, spot.active)
        context.fillStyle = '#a6c5d8'; context.textAlign = 'left'; context.font = '20px system-ui'
        context.fillText('Pick a shape. Look at a clear spot to see your target.', 32, 393, 704)
      } else button('← Room comfort', 32, 438, 704, 48)
    } else if (state.page === 'ar-room') {
      const room = ar && isActiveAR(ar.state()) ? ar.room?.() : undefined
      if (room) {
        for (const spot of arRoomSpots(room)) button(spot.label, spot.x, spot.y, spot.width, spot.height, spot.active, false, spot.small ? 19 : 24)
        context.fillStyle = '#a6c5d8'; context.textAlign = 'left'; context.font = '20px system-ui'
        context.fillText(room.practice?.page ? room.practice.line : room.line, AR_ROOM_LINE.x, AR_ROOM_LINE.y, 704)
      } else button('← Room comfort', 32, 456, 704, 46)
    } else if (state.page === 'asset-transform') {
      context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'
      context.fillText(state.selectedObject || 'Select a room asset', 32, 185, 704)
      button('Rotate left', 32, 220, 344, 72, false, meshBusy || !hasSelectedMesh())
      button('Rotate right', 392, 220, 344, 72, false, meshBusy || !hasSelectedMesh())
      button('Smaller', 32, 315, 344, 72, false, meshBusy || !hasSelectedMesh())
      button('Larger', 392, 315, 344, 72, false, meshBusy || !hasSelectedMesh())
      button('← 3D models', 32, 435, 704, 42)
    } else if (state.page === 'studio-catalog') {
      studioGallery.draw(context as unknown as CanvasRenderingContext2D, button, spot)
      canvas.dataset.standardGallery = JSON.stringify({source:studioGallery.source, status:studioGallery.status,
        count:studioGallery.count, page:studioGallery.page + 1, pages:studioGallery.pages, query:studioGallery.query,
        selected:studioGallery.selected, playing:studioGallery.playing})
    } else if (state.page === 'studio-catalog-search') {
      const disabled = studioGallery.status !== 'ready'
      context.fillStyle = '#a6c5d8'; context.font = '23px sans-serif'
      context.fillText(studioGallery.draft || 'Search name, category or tag', 32, 185, 510)
      button('← Galleries', 560, 158, 176, 42)
      MEDIA_SEARCH_ROWS.forEach((row, y) => Array.from(row).forEach((char, x) =>
        button(char, 32 + 71 * x, 210 + 52 * y, 65, 46, false, disabled)))
      button('Space', 32, 422, 168, 50, false, disabled)
      button('Backspace', 208, 422, 168, 50, false, disabled)
      button('Clear', 384, 422, 168, 50, false, disabled)
      button('Search', 560, 422, 176, 50, false, disabled)
    } else if (state.page === 'assets') {
      const item = meshItems[meshIndex]
      context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'
      context.fillText(meshStatus, 32, 177, 490)
      const g = STUDIO_ENTRY
      button('Browse galleries ▸', g.x, g.y, g.width, g.height, false, !studioGallery.scope, 20)
      context.fillStyle = '#ffffff'; context.font = 'bold 30px sans-serif'
      context.fillText(item ? (meshIndex + 1) + ' / ' + meshItems.length + ' · ' + item.title : 'No asset selected', 32, 208, 704)
      button('Refresh', 32, 220, 160, 56, false, meshBusy)
      button('Model library', 200, 220, 176, 56, false, !library?.shelves().shelves.some(shelf => shelf.id === 'models'))
      button('Unreal vault ▸', VAULT_TABLET_ENTRY.x, VAULT_TABLET_ENTRY.y, VAULT_TABLET_ENTRY.width, VAULT_TABLET_ENTRY.height, false, !vault)
      button('<', 32, 286, 56, 60, false, meshBusy || meshOffset === 0)
      button('>', 680, 286, 56, 60, false, meshBusy || (meshOffset + 2 >= meshItems.length && meshNext === null))
      for (let card = 0; card < 2; card++) {
        const asset = meshItems[meshOffset + card]
        if (asset) button(asset.title, 96 + 296 * card, 286, 280, 60, meshOffset + card === meshIndex, meshBusy)
      }
      button('Download & place', 32, 356, 704, 60, false, meshBusy || !item)
      button('← Items', 32, 435, 224, 42)
      button('Characters ▸', 272, 435, 224, 42, false, !cast)
      if (hasSelectedMesh()) button('Turn or resize ▸', 512, 435, 224, 42)
    } else if (state.page === 'cast') {
      cast?.draw(context, button)
      button('← 3D models', 32, 435, 224, 42)
    } else if (state.page === 'artwork') {
      const art = artwork.snapshot
      context.fillStyle = '#a6c5d8'
      context.font = '24px sans-serif'
      context.fillText(art.status, 32, 177, 704)
      context.fillStyle = '#ffffff'
      context.font = 'bold 32px sans-serif'
      context.fillText(art.candidate ? art.position + ' / ' + art.count + ' · ' + art.candidate : 'No collection selected', 32, 208, 704)
      button('Find collections', 32, 220, 704, 56, false, !art.available || art.busy)
      button('Previous', 32, 286, 344, 60, false, art.busy || art.count < 2)
      button('Next', 392, 286, 344, 60, false, art.busy || art.count < 2)
      button('Select', 32, 356, 344, 60, art.selected, art.busy || !art.count)
      button('Clear', 392, 356, 344, 60, false, art.busy || !art.count)
      button('← Creator settings', 32, 435, 704, 42)
    } else if (state.page === 'looks') {
      context.fillStyle = '#a6c5d8'
      context.font = '28px sans-serif'
      context.fillText('Local visual style · no room changes', 32, 185, 510)
      button('Back to Settings', 560, 155, 176, 42, false, false, 21)
      button(LOOKS.original.label, 32, 200, 344, 85, look === 'original')
      button(LOOKS.vivid.label, 392, 200, 344, 85, look === 'vivid')
      button(LOOKS.cinema.label, 32, 305, 344, 85, look === 'cinema')
      button(LOOKS.monochrome.label, 392, 305, 344, 85, look === 'monochrome')
      context.fillStyle = '#a6c5d8'
      context.font = '25px sans-serif'
      button('Equipment: ' + equipment.current.label, 32, 400, 344, 42)
      button('Station: ' + stationLabel(station), 392, 400, 344, 42)
      button('My avatar ▸', 32, 452, 344, 38, false, !wardrobe)
      button('Sky, music and games ▸', 392, 452, 344, 38, false, !sky)
    } else if (state.page === 'avatar-wardrobe') {
      const view = wardrobe?.current()
      context.fillStyle = '#d8eadc'
      context.font = 'bold 27px sans-serif'
      context.fillText(view?.subject && view.subject !== 'me' ? 'Dressing ' + view.name + ' · remembered on your account'
        : view?.mode === 'account' ? 'Your Kind Robots look' : view?.mode === 'browser' ? 'Your look · this browser only' : 'Connecting…', 32, 189, 704)
      if (view?.appearance) drawAvatarWardrobe(context as unknown as CanvasRenderingContext2D, view.appearance, 74, 202, 180)
      const version = wardrobe?.previewState()
      if (version) button(version.active ? 'Use original model' : version.available ? 'Use Meshy preview' : 'Import GLB in browser', 32, 348, 272, 38, version.active, !version.available)
      button('Next preset', 32, 393, 272, 52, false, !view?.ready)
      ;(['skin', 'hair', 'outfit', 'gloves'] as const).forEach((channel, i) => {
        const x = i % 2 === 0 ? 322 : 536, y = i < 2 ? 212 : 279
        // A sister's own model keeps her own skin.
        button(channel[0]!.toUpperCase() + channel.slice(1), x, y, 196, 55, false, !view?.ready || (channel === 'skin' && view.subject !== 'me'))
        if (view?.appearance) {
          context.fillStyle = view.appearance[channel]
          context.fillRect(x + 153, y + 18, 25, 20)
        }
      })
      context.fillStyle = '#a6c5d8'
      context.font = '20px sans-serif'
      context.fillText(view?.status || (version?.active ? 'Edits affect the original; preview has no lip-sync.' : ''), 322, 333, 410)
      button('Reload', 322, 348, 196, 48, false, !view || view.busy)
      button('Undo edits', 536, 348, 196, 48, false, !view?.canCancel)
      button(view?.subject && view.subject !== 'me' ? 'Save her look' : view?.mode === 'account' ? 'Save to account' : 'Save in this browser', 322, 409, 410, 48, false, !view?.canSave)
      if (view?.subject) {
        const sister = view.subject !== 'me'
        button(sister ? 'Body & makeup ▸' : 'Clothes ▸', 322, 465, 196, 38, false, !view.ready)
        button(sister ? 'Hair: ' + styleName((view.appearance?.head ?? DEFAULT_HEAD_FEATURES).hairstyle) : 'Head & face ▸', 536, 465, 196, 38, false, !view.ready)
      }
      // Signed in, each account makes over the sisters it may see.
      if ((wardrobe?.subjects().length ?? 1) > 1) button('Who: ' + (view?.subject === 'me' ? 'You' : view?.name.split(' ')[0]) + ' ▸', 32, 455, 272, 38, false, !!view?.busy)
    } else if (state.page === 'avatar-head') {
      const view = wardrobe?.current(), head = view?.appearance?.head ?? DEFAULT_HEAD_FEATURES
      context.fillStyle = '#d8eadc'; context.font = 'bold 27px sans-serif'
      context.fillText('Head & face · ' + (view?.name ?? ''), 32, 189, 704)
      if (view?.appearance) {
        context.save(); context.beginPath(); context.rect(32, 202, 254, 227); context.clip()
        context.translate(32, 195)
        drawAvatarGeometry(context as unknown as CanvasRenderingContext2D, view.subject === 'me' ? 'player' : view.subject, view.appearance, .12, 254, true)
        context.restore()
      }
      ;(Object.keys(HEAD_FEATURES) as HeadSlot[]).forEach((slot, i) => {
        button(HEAD_LABELS[slot] + ': ' + head[slot], i % 2 === 0 ? 322 : 536, 212 + Math.floor(i / 2)*55, 196, 48, false, !view?.ready)
      })
      button('← Wardrobe', 32, 455, 224, 48)
      button('Undo', 272, 455, 224, 48, false, !view?.canCancel)
      button('Save look', 512, 455, 224, 48, false, !view?.canSave)
    } else if (state.page === 'avatar-makeover') {
      const view = wardrobe?.current(), now = wardrobe?.makeover(), off = !view?.ready || !now
      context.fillStyle = '#d8eadc'; context.font = 'bold 27px sans-serif'
      context.fillText('Body & makeup · ' + (view?.name ?? ''), 32, 189, 704)
      SHAPE_SLIDERS.forEach((slider, i) => {
        const { x, y } = shapeSpot(i), value = now?.shape[slider] ?? 0
        button('−', x, y, 64, 46, false, off || value <= -SHAPE_LIMIT)
        button('+', x + 280, y, 64, 46, false, off || value >= SHAPE_LIMIT)
        context.fillStyle = '#ffffff'; context.font = '22px sans-serif'
        context.fillText(SHAPE_LABELS[slider] + ' ' + (value > 0 ? '+' : '') + value, x + 78, y + 22, 188)
        context.fillStyle = '#254640'; context.fillRect(x + 78, y + 32, 188, 7)
        context.fillStyle = '#cde6a9'; context.fillRect(x + 78 + (value + SHAPE_LIMIT) / (2 * SHAPE_LIMIT) * 180, y + 29, 8, 13)
      })
      const hair = (view?.appearance?.head ?? DEFAULT_HEAD_FEATURES).hairstyle
      const labels = ['◂', styleName(hair) + ' ▸', 'Makeup: ' + (now?.makeup ?? ''), ...SKIN_EXTRAS.map(extra => extra[0]!.toUpperCase() + extra.slice(1))]
      MAKEOVER_ROW.forEach(({ x, width }, i) => button(labels[i]!, x, 366, width, 52, i > 2 && !!now?.[SKIN_EXTRAS[i - 3]!], off, 21))
      context.fillStyle = '#a6c5d8'; context.font = '20px sans-serif'
      context.fillText(view?.status || '', 32, 442, 704)
      button('← Wardrobe', 32, 455, 224, 48)
      button('Undo', 272, 455, 224, 48, false, !view?.canCancel)
      button('Save look', 512, 455, 224, 48, false, !view?.canSave)
    } else if (state.page === 'avatar-pieces') {
      const view = wardrobe?.current(), pieces = view?.appearance?.pieces ?? DEFAULT_STARTER_PIECES
      const ready = !!view?.ready
      context.fillStyle = '#d8eadc'; context.font = 'bold 27px sans-serif'
      context.fillText('Costume pieces · ' + (view?.name ?? ''), 32, 189, 704)
      ;(['top', 'bottom', 'footwear', 'headwear'] as StarterSlot[]).forEach((slot, i) => {
        const x = i % 2 === 0 ? 32 : 392, y = i < 2 ? 212 : 294
        button(slot + ': ' + pieces[slot], x, y, 344, 66, false, !ready)
      })
      context.fillStyle = '#a6c5d8'; context.font = '20px sans-serif'
      context.fillText(view?.status || '', 32, 398, 704)
      button('← Wardrobe', 32, 435, 224, 48)
      button('Undo', 272, 435, 224, 48, false, !view?.canCancel)
      button('Save look', 512, 435, 224, 48, false, !view?.canSave)
    } else if (state.page === 'sky') {
      const controls = sky?.snapshot()
      lastSkyState = JSON.stringify(controls ?? null)
      const on = controls?.enabled === true
      button('◀', 32, 170, 110, 60, false, !on)
      button('▶', 626, 170, 110, 60, false, !on)
      context.fillStyle = '#ffffff'
      context.font = 'bold 32px sans-serif'
      context.fillText(controls?.label ?? 'Sky unavailable', 162, 211, 444)
      button(controls?.inRoom ? 'Follow the room sky' : 'Follow the hub sky', 32, 244, 344, 60, controls?.following, !on)
      button(on ? 'Effects: on · turn off' : 'Effects: off · turn on', 392, 244, 344, 60, on, !controls)
      button('Reduced effects: ' + (controls?.reduced ?? 'auto'), 32, 318, 344, 60, controls?.reduced === 'on', !on)
      button('Music effects ▸', 392, 318, 344, 60, controls?.reacting, !on || !effects)
      context.fillStyle = '#a6c5d8'
      context.font = '24px sans-serif'
      context.fillText(controls?.status ?? '', 32, 446, 704)
      const game = controls?.game
      button(game?.active ? 'Return to Holodeck' : 'Play Constellation Finder', 32, 384, 344, 42, false, !game?.available)
      button(game?.active ? (game.dome ? 'Full dome: on' : 'Full dome: off') : 'Play in full dome', 392, 384, 344, 42, !!game?.dome, !game?.available)
      button('← Looks', 32, 452, 224, 48)
      button("Make this the room's sky", 272, 452, 464, 48, false, !controls?.canSave)
    } else if (isEffectsPage(state.page) && effects) {
      const view = effects.view(state.page)
      drawnEffects = JSON.stringify(view)
      drawEffectBars(context, view.bars)
      drawGalleryTablet(context as unknown as CanvasRenderingContext2D, view)
      for (const { id, x, y, width, height, disabled } of view.buttons) if (!disabled) spot(x, y, width, height, id)
      for (const { id, x, y, width, height } of view.bars) spot(x, y, width, height, id)
    } else if (state.page === 'media-3d') {
      // 3D and 180°/360° formats (t-030): the file's own info is used
      // unless the viewer picks; the pick is kept per film on this headset.
      const controls = media?.snapshot()
      lastMediaState = JSON.stringify(controls ?? null)
      context.fillStyle = '#a6c5d8'
      context.font = '22px sans-serif'
      context.fillText(controls?.stereoStatus ?? 'Play a video to choose its 3D format', 32, 185, 704)
      button('◀', 32, 200, 164, 65, false, !controls?.['stereo-prev'])
      button(controls?.stereoLabel ?? '2D (off)', 212, 200, 524, 65, !!controls && controls.stereoLabel !== '2D (off)', !controls?.['stereo-next'])
      button(controls?.stereoSwapped ? 'Eyes: swapped' : 'Eyes: normal', 32, 280, 344, 65, controls?.stereoSwapped, !controls?.['stereo-swap'])
      button('Recenter view', 392, 280, 344, 65, false, !controls?.['stereo-recenter'])
      button('Use the file’s own 3D info', 32, 360, 704, 65, false, !controls?.['stereo-auto'])
      button('← Media', 32, 435, 704, 42)
    }
    // On the first page only: the fuller pages have buttons down to the edge.
    if (state.page === 'library-player' && immersed()) {
      context.fillStyle = '#a6c5d8'
      context.font = '18px sans-serif'
      context.fillText('Double tap L3 or R3: open here, away, or to that hand · or grip it across', 32, 507, 704)
    }
    shown()
  }

  /** What changes by itself on the open page. `hand` lets a hand or a pointer move the library along first. */
  function watch(hand: (now: number) => void) {
    if (wantsStudioGallery() && studioGallery.watch(performance.now())) draw()
    if (state.page === 'powers' && performance.now() - powersCheck > 250) {
      powersCheck = performance.now()
      if (drawnPowers !== powersNow()) draw()
    }
    if (state.page === 'places' && performance.now() - placesCheck > 250) {
      placesCheck = performance.now()
      if (drawnPlaces !== placesNow()) draw()
    }
    if (account && performance.now() - accountCheck > 250) {
      accountCheck = performance.now()
      if (drawnAccount !== accountNow() && !COVERED.has(state.page)) draw()
    }
    if (messages && performance.now() - messagesCheck > (state.page === 'messages' ? 100 : 500)) {
      messagesCheck = performance.now()
      if (drawnMessages !== messagesNow()) draw()
    }
    if (state.page === 'controls' && performance.now() - controlsCheck > 250) {
      controlsCheck = performance.now()
      if (drawnControls !== controlsPages.signature(controlsNow())) draw()
    }
    decks.tick(performance.now())
    if (state.page === 'decks' && performance.now() - decksCheck > 250) {
      decksCheck = performance.now()
      if (drawnDecks !== decks.signature()) draw()
    }
    if (state.page === 'items' && performance.now() - toysCheck > 250) {
      toysCheck = performance.now()
      if (drawnToys !== toysNow()) draw()
    }
    if (state.page === 'gallery-menu' && drawnSorter !== (sorter?.available() === true)) draw()
    if (drawnGallery !== (gallery?.inside() === true) && state.page !== 'desktop-keys') draw()
    if (state.page === 'gallery-tablet' && performance.now() - galleryCheck > 250) {
      galleryCheck = performance.now()
      if (lastGalleryState !== (gallery?.controls.signature() ?? '')) draw()
    }
    const folders = state.page === 'gallery-tablet' ? gallery?.controls.shelf : undefined
    if (folders) { const now = performance.now(); hand(now); if (folders.update(now)) draw() }
    if (state.page === 'sky' && lastSkyState !== JSON.stringify(sky?.snapshot() ?? null)) draw()
    if (isEffectsPage(state.page) && performance.now() - effectsCheck > 250) {
      effectsCheck = performance.now()
      if (drawnEffects !== effects?.signature(state.page)) draw()
    }
    if ((state.page === 'vault' || state.page === 'vault-search') && performance.now() - vaultCheck > 250) {
      vaultCheck = performance.now()
      if (lastVaultState !== vaultSignature()) draw()
    }
    if ((state.page === 'steam' || state.page === 'steam-search') && performance.now() - steamCheck > 250) {
      steamCheck = performance.now()
      if (lastSteamState !== steamSignature()) draw()
    }
    if ((state.page === 'desktop' || state.page === 'desktop-keys') && performance.now() - desktopCheck > 250) {
      desktopCheck = performance.now()
      if (lastDesktopState !== desktopSignature()) draw()
    }
    if (lastReturn !== canReturn() && state.page !== 'desktop-keys' &&
        (state.page !== 'library-player' || !library?.tabletSnapshot().pin)) draw()
    if (state.page === 'library') {
      const now = performance.now()
      hand(now)
      if (shelf.update(now) || drawnWall !== (wall?.state() ?? 'none')) draw()
    }
    // Playback: compare a few times a second, not every frame.
    if (state.page === 'library-player' && performance.now() - libraryCheck > 250) {
      libraryCheck = performance.now()
      if (drawnMedia !== mediaSignature()) draw()
    }
    if (state.page === 'media-3d' && lastMediaState !== JSON.stringify(media?.snapshot() ?? null)) draw()
  }

  const spotsNow = () => state.page === 'library' ? [...spots, ...shelf.spots(canReturn(), wall?.state() ?? 'none')] : [...spots, ...(state.page === 'gallery-tablet' && gallery?.controls.shelf?.spots() || [])]

  function openTab(tab: TabletTab) {
    if(state.page==='animate'&&tab!=='animate')familiar?.stopAnimate(true)
    if(state.page==='pose-studio')familiar?.poseStudio.close()
    if(state.page==='cat-edit')catEditBack()
    if (portable?.pocket() === 'choose') portable.choose()
    if (tab === 'avatar-wardrobe') {
      if (!wardrobe) return
      // Always enter the maker on the player's own existing draft, even after editing a sister.
      // Selecting this subject does not cancel or copy either wardrobe.
      state.page = tab
      wardrobe.setSubject('me')
      wardrobe.open()
      return
    }
    state.page = tab
    if(tab==='familiar')familiar?.preparePortrait()
  }
  /** The tab beside this one, from any page but those that are being typed on. */
  function flipTab(by: 1 | -1) {
    if (state.page === 'desktop-keys' || state.page === 'guestbook' || (state.page === 'messages' && messages?.view === 'type') || (state.page === 'library-player' && library?.tabletSnapshot().pin)) return false
    const tabs = tabletTabs(messages?.admin === true).map(([tab]) => tab), at = tabs.indexOf(tabOf(state.page)!)
    openTab(tabs[at < 0 ? by > 0 ? 0 : tabs.length - 1 : (at + by + tabs.length) % tabs.length]!)
    sync()
    return true
  }
  /** The page after or before in a long list, where a page has one. */
  function turnList(by: 1 | -1) {
    const listed = gallery?.controls.view().buttons.find(button => button.id === 'page|' + by && !button.disabled)
    if (state.page === 'places') { if (!scrollPlaces(by * PLACES_SCROLL_STEP)) return false }
    else if (state.page === 'assets') { if (!scrollMeshes(by)) return false }
    else if (state.page === 'studio-catalog') { if (!studioGallery.turn(by)) return false }
    else if (state.page === 'messages' && messages?.scrolls) void messages.press((messages.view === 'thread') === by > 0 ? 'newer' : 'older')
    else if (state.page === 'controls') controlsPages.turn(controlsNow(), by)
    else if (state.page === 'steam' && (steam?.snapshot().pages ?? 0) > 1) steam!.activate(by > 0 ? 'steam-next' : 'steam-prev')
    else if (state.page === 'vault' && (vault?.snapshot().pages ?? 0) > 1) vault!.activate(by > 0 ? 'vault-next' : 'vault-prev')
    else if (state.page === 'gallery-tablet' && listed) gallery!.controls.activate(listed.id)
    else return false
    sync()
    return true
  }

  /** One of the Media tab's keys, or how far along one of its bars. */
  function pressMedia(id: MediaPress, along: number) {
    if (id.startsWith('shelf-')) {
      mediaCategory = id.slice(6) as MediaShelf['id']
      library?.openShelf(mediaCategory); state.page = 'library'
    }
    else if (id === 'browse-library') { mediaCategory = undefined; library?.openLibraryHome(); state.page = 'library' }
    else if (isLibraryTabletAction(id)) { library?.tabletActivate(id); if (id === 'lib-queue') { mediaCategory = 'music'; state.page = 'library' } }
    else if (id === 'shuffle-all') library?.shuffleAll()
    else if (id === 'seek') library?.seekFraction(along)
    else if (id === 'strength') effects?.strength(along)
    else if (id === 'strength-up' || id === 'strength-down') effects?.strength(id === 'strength-up' ? 'up' : 'down')
    else if (id === 'screen') effects?.toggleScreen()
    else if (id === 'wall') wall?.toggle()
    else if (id === 'portable') portable?.toggle()
    else if (id === 'pocket-choose') {
      if (portable?.choose()) { mediaCategory = undefined; library?.openLibraryHome(); state.page = 'library' }
      else if (state.page === 'library') state.page = 'library-player'
    }
    else if (id === 'pocket-toggle') portable?.playPause()
    else if (id === 'pocket-stop') portable?.stop()
    else if (id === 'guestbook') { state.page = id; guestbook?.open(inCity()) }
    else if (id === 'friends' || id === 'media-3d') state.page = id
    else if (id === 'join') media?.activate(media.snapshot().join ? 'join' : 'enable')
    else if (id === 'subtitles' || id === 'slide-interval' || id === 'volume-down' || id === 'volume-up') media?.activate(id)
  }
  /** A press at this point of the face; `felt` is the click in the hand. */
  function pressAt(x: number, y: number, felt: () => void) {
    if (state.page === 'assets' && studioEntryAt(x,y)) {
      if (studioGallery.scope) { state.page = 'studio-catalog'; void studioGallery.load(); sync(); felt() }
      return
    }
    if (state.page === 'studio-catalog' && y >= 150) {
      const next = studioGallery.press(x,y)
      if (next === 'back') state.page = 'assets'
      else if (next === 'search' && studioGallery.status === 'ready') state.page = 'studio-catalog-search'
      sync(); felt(); return
    }
    if (state.page === 'studio-catalog-search' && x >= 560 && y >= 158 && y < 201) {
      state.page = 'studio-catalog'; sync(); felt(); return
    }

    if(state.page==='animate'&&familiar){
      const action=familiar.animate.hit(x,y,familiar.canPose())
      if(action==='pose'){
        familiar.stopAnimate(true);familiar.poseStudio.open();state.page='pose-studio';sync();felt();return
      }
      if(action){familiar.animatePress(action);sync();felt();return}
    }
    if(state.page==='pose-studio'){
      const out=familiar?.poseStudio.press(x,y,familiar.canPose())
      if(out==='exit')state.page='familiar'
      if(out){sync();felt();return}
    }
    if(state.page==='familiar'){
      const id=familiarPage.hit(x,y)
      if(id==='pose'){familiar?.poseStudio.open();state.page='pose-studio'}
      else if(id)familiarPage.press(id)
      if(id){sync();felt();return}
    }
    if (state.page === 'cast' && cast?.press(x, y)) { sync(); felt(); return }
    if (state.page === 'guestbook') {
      if (x >= 32 && x < 220 && y >= 18 && y < 72) { guestbook?.close(); state.page = 'library-player' }
      else guestbook?.press(x, y)
      sync()
      return
    }
    if (state.page === 'desktop-keys') {
      // The keyboard covers the whole tablet face, header included.
      const key = desktopKeyAt(softLayer, x, y)
      if (key?.kind === 'back') { state.page = 'desktop'; armed = new Set() }
      else if (key?.kind === 'layer') softLayer = softLayer === 'letters' ? 'symbols' : 'letters'
      else if (key && desktop?.snapshot().control) {
        const result = softKeyCommands(key, armed, desktop.pointer())
        armed = result.armed
        for (const command of result.commands) desktop.send(command)
        felt()
      }
      sync()
      return
    }
    if (state.page === 'gallery-tablet') {
      const { x: left, y: top, width, height } = GALLERY_EXIT
      if (x >= left && x < left + width && y >= top && y < top + height) state.page = 'gallery-menu'
      else if (gallery?.controls.press(x, y)) felt()
      else {
        const folders = gallery?.controls.shelf, now = performance.now()
        folders?.press(x, y, now)
        if (folders?.release(x, y, now)) felt()
      }
      sync()
      return
    }
    if (state.page === 'library' && y >= 207) {
      const now = performance.now()
      shelf.press(x, y, now)
      const pressed = shelf.release(x, y, now, canReturn())
      if (pressed === 'return') { returnToHolodeck(); state.page = 'library-player' }
      else if (pressed === 'menu') { if (portable?.pocket() === 'choose') portable.choose(); state.page = 'library-player' }
      else if (pressed === 'screen') wall?.toggle()
      if (pressed) felt()
      if (!library?.tabletSnapshot().up && pressed === 'pressed') mediaCategory = undefined
      sync()
      return
    }
    if (state.page === 'library-player' && library?.tabletSnapshot().pin) {
      let key: MaturePinKey | undefined = x >= 572 && x < 736 && y >= 401 && y < 476 ? 'cancel' : undefined
      PIN_KEYS.forEach((value, i) => {
        const [left, top, width, height] = pinRect(i)
        if (x >= left && x < left + width && y >= top && y < top + height) key = value
      })
      if (key) library.tabletActivate(`lib-pin-key-${key}`)
      sync()
      return
    }
    if (ar && arButtonHit(x, y)) { ar.press(); felt(); return }
    if (ar?.clearEffects && isActiveAR(ar.state())) {
      const entry = DESKTOP_TABLET_ENTRY
      if (x >= entry.x && x < entry.x + entry.width && y >= entry.y && y < entry.y + entry.height) {
        ar.clearEffects(); felt(); return
      }
    }
    if (isTabletReturn(x, y) && canReturn() && !(corner() && x >= TABLET_RETURN[0] + 144)) {
      returnToHolodeck()
      state.page = 'library-player'
      sync()
      return
    }
    if (state.page === 'library-player' || state.page === 'library') {
      const pressed = mediaAt(mediaNow(), x, y)
      if (pressed) {
        if (pressed !== 'off') { pressMedia(pressed.id, pressed.along); felt() }
        sync()
        return
      }
    }
    if (state.page === 'friends' && friends) {
      const [left, top, width, height] = FRIENDS_BACK
      if (x >= left && x < left + width && y >= top && y < top + height) { state.page = 'library-player'; sync(); felt(); return }
      if (friends.press(x, y)) { sync(); felt(); return }
    }
    if (state.page === 'controls') {
      const pressed = controlsPages.press(controlsNow(), x, y)
      if (pressed) {
        if (pressed === 'back') state.page = 'comfort'
        // The next key goes to the tablet and to nothing in the picture.
        else if (controlsPages.asks(controlsNow()) && !immersed()) face.focus({ preventScroll: true })
        sync()
        felt()
        return
      }
    }
    if (state.page === 'powers' && powers) {
      const pressed = powerAt(powers.view(), powerTab, x, y)
      if (pressed) {
        if (pressed === 'go') powers.go()
        else if (pressed === 'wing:equip' || pressed === 'wing:range') powers.wings?.(pressed === 'wing:equip' ? 'equip' : 'range')
        else {
          const tab = POWER_TABS.find(tab => pressed === `tab:${tab}`)
          if (tab) powerTab = tab
          else if (!pressed.startsWith('tab:')) powers.choose(pressed as PowerId)
        }
        sync()
        felt()
        return
      }
    }
    if(state.page==='cat-edit'&&catEditor?.available()&&pressCatRoomEditor(catEditor.controller,catEditBack,x,y)){sync();felt();return}
    if(state.page==='places'&&catEditor?.available()&&catEditEntryAt(x,y)){
      state.page='cat-edit';catEditor.controller.show(true);sync();felt();return
    }
    if (state.page === 'places' && places) {
      const pages = placesPage(), pressed = placesAt(pages[placesOpen]!, x, y)
      if (pressed) {
        if ('go' in pressed) places.go(pressed.go)
        else if ('way' in pressed) places.way?.(pressed.way)
        else scrollPlaces(pressed.turn * PLACES_SCROLL_STEP)
        sync()
        felt()
        return
      }
    }
    if (account && (!canReturn() || corner()) && !COVERED.has(state.page)) {
      const pressed = cornerAt(!immersed(), x, y), out = state.page === 'account' ? accountAt(account.view(), x, y) : null
      if (pressed && !immersed()) { account.sheet(pressed); felt(); return }
      if (pressed) state.page = 'account'
      else if (out === 'rejoin') account.rejoin()
      else if (out === 'leave') account.leave()
      else if (out) account.signOut()
      if (pressed || out) { sync(); felt(); return }
    }
    if (state.page === 'messages' && messages?.admin) {
      const pressed = messagesAt(messages, x, y)
      if (pressed) {
        if (pressed !== 'off') { void messages.press(pressed); felt() }
        sync()
        return
      }
    }
    if (isEffectsPage(state.page) && effects) {
      const pressed = effects.press(state.page, x, y)
      if (pressed) {
        if (pressed !== 'stay') { state.page = pressed; if (isEffectsPage(pressed)) effects.opened(pressed) }
        sync()
        felt()
        return
      }
    }
    if (state.page === 'items' && toys) {
      if (alchemyStation?.available() && portableLabEntryAt(x, y) && toys.view().shelves.some(shelf => shelf.id === 'party' && shelf.open)) {
        alchemyStation.toggle(); sync(); felt(); return
      }
      const r=CARD_TABLE_ENTRY
      if(toys.toggleCardTable && x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h){
        toys.toggleCardTable(); sync(); felt(); return
      }
      const entry = DECK_ENTRY
      if (x >= entry.x && x < entry.x + entry.w && y >= entry.y && y < entry.y + entry.h) {
        state.page = 'decks'; sync(); felt(); return
      }
      const pressed = toyAt(toys.view(), meshAuthorized || !!studioGallery.scope, x, y)
      if (pressed) {
        if (pressed === 'models') { state.page = 'assets'; void refreshMeshes() } else if (!immersed() || !toys.inspect?.(pressed)) toys.press(pressed)
        sync()
        felt()
        return
      }
    }
    const gym = ar && isActiveAR(ar.state()) ? ar.gym : undefined
    if (state.page === 'ar-comfort' && gym && inGymRect(GYM_ENTRY,x,y)) {
      state.page = 'ar-gym'; sync(); felt(); return
    }
    if (state.page === 'ar-gym') {
      const chosen = gym?.press(x,y) ?? (y >= 450 && x < 376 ? 'back' : false)
      if (chosen === 'back') state.page = 'ar-comfort'
      else if (chosen === 'find') state.page = 'ar-room'
      if (chosen) { sync(); felt(); return }
    }
    const arTargets = ar && isActiveAR(ar.state()) ? ar.targets?.() : undefined
    if (state.page === 'ar-comfort' && arTargets && arTargetsHit(AR_TARGETS_ENTRY, x, y)) {
      state.page = 'ar-targets'; sync(); felt(); return
    }
    if (state.page === 'ar-targets') {
      const chosen = AR_TARGETS_CONTROLS.find(spot => arTargetsHit(spot.rect, x, y))?.action
      if (chosen === 'back') state.page = 'ar-comfort'
      else if (chosen === 'toggle') arTargets?.toggle()
      else if (chosen) arTargets?.choose(chosen)
      if (chosen) { sync(); felt(); return }
    }
    if (state.page === 'ar-room') {
      const room = ar && isActiveAR(ar.state()) ? ar.room?.() : undefined, press = room ? arRoomAt(room, x, y) : y >= 456 ? { kind: 'back' as const } : null
      if (press?.kind === 'back') state.page = 'ar-comfort'
      else if (press?.kind === 'main') room!.press()
      else if (press?.kind === 'part') room!.flip(press.id)
      else if (press?.kind === 'virtual') room!.practice?.act(press.action)
      // The tabs over it are everybody's.
      if (press) { sync(); felt(); return }
    }
    if (state.page === 'decks' && decks.press(x, y, () => { state.page = 'items' })) { sync(); felt(); return }
    const action = tabletActionAt(state.page, x, y, { sorter: drawnSorter, artwork: artwork.available, mesh: hasSelectedMesh(), admin: messages?.admin, vaultReview: state.page === 'vault' && !!vault?.snapshot().review })
    if (action === 'animate') { openTab('animate'); sync(); felt(); return }
    if (action === 'cat-edit' || action === 'pose-studio' || action === 'ar-targets' || action === 'ar-gym') return
    if (action === 'familiar') { openTab('familiar'); sync();felt();return }
    if (action === 'ar-comfort') {
      if (ar?.comfort && isActiveAR(ar.state())) { state.page = 'ar-comfort'; felt() }
      sync(); return
    }
    if (action === 'ar-scan') {
      if (ar?.scan && isActiveAR(ar.state())) { ar.scan().press(); felt() }
      sync(); return
    }
    if (action === 'ar-save-room') {
      const scan = ar?.scan?.()
      if (ar && isActiveAR(ar.state()) && scan?.canSave) { scan.save(); felt() }
      sync(); return
    }
    if (action === 'ar-room') {
      if (ar?.room && isActiveAR(ar.state())) { state.page = 'ar-room'; felt() }
      sync(); return
    }
    if (action === 'ar-reduced' || action === 'ar-density' || action === 'ar-horror' || action === 'ar-flashes') {
      const room = ar?.comfort?.()
      if (room && ar?.setComfort) {
        if (action === 'ar-reduced') ar.setComfort({ reducedMotion: !room.reducedMotion })
        else if (action === 'ar-density') {
          const steps = [0.25, 0.5, 0.75, 1]
          ar.setComfort({ creatureDensity: steps.find(step => step > room.creatureDensity + 1e-6) ?? steps[0] })
        } else if (action === 'ar-horror') {
          const steps = ['off', 'eerie', 'frightening'] as const
          ar.setComfort({ horror: steps[(steps.indexOf(room.horror) + 1) % steps.length] })
        } else ar.setComfort({ flashes: !room.flashes })
        felt()
      }
      sync(); return
    }
    if (action === 'gallery-tablet') { if (gallery) { gallery.controls.open('home'); state.page = 'gallery-tablet' } }
    else if (action === 'asset-transform') {
      if (meshAuthorized && hasSelectedMesh()) state.page = action
    } else if (isMeshTransformAction(action)) void transformSelectedMesh(action)
    else if (action === 'assets') {
      if (meshAuthorized) { state.page = 'assets'; void refreshMeshes() }
    } else if (action === 'asset-library') { if (library?.shelves().shelves.some(shelf => shelf.id === 'models')) { library.openShelf('models'); state.page = 'library' } }
    else if (action === 'asset-refresh') void refreshMeshes()
    else if (action === 'asset-prev' || action === 'asset-next') {
      scrollMeshes(action === 'asset-prev' ? -1 : 1)
    } else if (action === 'asset-card-0' || action === 'asset-card-1') {
      const index = meshOffset + Number(action.at(-1))
      if (!meshBusy && meshItems[index]) meshIndex = index
    } else if (action === 'asset-place') void placeMesh()
    else if (action === 'artwork') {
      if (artwork.available) state.page = 'artwork'
    } else if (action === 'art-refresh') {
      void artwork.refresh()
    } else if (action === 'art-previous') artwork.browse(-1)
    else if (action === 'art-next') artwork.browse(1)
    else if (action === 'art-select') artwork.select()
    else if (action === 'art-clear') artwork.deselect()
    else if (isMediaSearchAction(action)) {
      if (state.page === 'studio-catalog-search' && studioGallery.status === 'ready') {
        if (action === 'search-submit') { studioGallery.setSearch(studioGallery.draft); state.page = 'studio-catalog' }
        else studioGallery.draft = editMediaSearch(studioGallery.draft, action.slice(7) as MediaSearchKey, 80)
      } else if (state.page === 'vault-search' && vault?.snapshot().available) {
        vault.editSearch(action.slice(7) as MediaSearchKey)
        if (action === 'search-submit') state.page = 'vault'
      } else if (state.page === 'steam-search' && steam?.snapshot().available) {
        steam.editSearch(action.slice(7) as MediaSearchKey)
        if (action === 'search-submit') state.page = 'steam'
      }
    } else if (action === 'avatar-wardrobe') {
      if (tabletTabAt(x, y, messages?.admin) === action) openTab(action)
      else if (wardrobe) { state.page = action; wardrobe.open() }
    } else if (action === 'avatar-pieces' || action === 'avatar-head' || action === 'avatar-makeover') {
      // A sister's clothes are her own; her body, hair and makeup are what can change.
      if (wardrobe && wardrobe.current().subject === 'me') state.page = action
      else if (action === 'avatar-head') wardrobe?.activate('avatar-head-hairstyle')
      else if (wardrobe) state.page = 'avatar-makeover'
    } else if (isAvatarAction(action)) {
      wardrobe?.activate(action)
    } else if (action === 'vault') {
      if (vault && meshAuthorized) { state.page = 'vault'; vault.open() }
    } else if (action === 'cast') {
      if (cast && meshAuthorized) { state.page = 'cast'; void cast.open() }
    } else if (isVaultTabletAction(action)) {
      if (action === 'vault-search') { if (vault?.snapshot().available) state.page = 'vault-search' }
      else vault?.activate(action)
    } else if (action === 'steam') {
      if (steam && desktop?.snapshot().canHost) { state.page = 'steam'; steam.open() }
    } else if (isSteamTabletAction(action)) {
      if (action === 'steam-search') { if (steam?.snapshot().available) state.page = 'steam-search' }
      else steam?.activate(action)
    } else if (isDesktopTabletAction(action)) {
      const controls = desktop?.snapshot()
      if (action === 'desk-toggle' || action === 'desk-monitor' || action === 'desk-share' || action === 'desk-guests') desktop?.activate(action)
      else if (controls?.control && desktop) {
        if (action === 'desk-keys') state.page = 'desktop-keys'
        else {
          const key = action === 'desk-scroll-up' ? { kind: 'wheel', dy: 1 } as const : action === 'desk-scroll-down' ? { kind: 'wheel', dy: -1 } as const
            : action === 'desk-right-click' ? { kind: 'right-click' } as const : { kind: 'key', code: action === 'desk-escape' ? 'Escape' : 'Enter' } as const
          for (const command of softKeyCommands(key, new Set(), desktop.pointer()).commands) desktop.send(command)
        }
      }
    } else if (isLibraryTabletAction(action)) {
      library?.tabletActivate(action)
      if (action === 'lib-queue') { mediaCategory = 'music'; state.page = 'library' }
    } else if (action === 'gallery-menu' || action === 'powers' || action === 'account' || action === 'sheet' || action === 'places' || action === 'items' || action === 'messages' || action === 'guestbook' || action === 'desktop' || action === 'desktop-keys' || action === 'comfort' || action === 'library' || action === 'library-player' || action === 'looks' || action === 'fit' || action === 'media-3d') state.page = action
    else if (action === 'sky') state.page = 'sky'
    else if (isEffectsPage(action)) { if (effects) { state.page = action; effects.opened(action) } }
    else if (isLookId(action)) look = action
    else if (action === 'controls') { controlsPages.open(); state.page = action }
    else if (action === 'equipment-style') equipment.cycle()
    else if (action === 'station-style') chooseStation(nextStationStyle(station))
    else if (isSkyTabletAction(action)) sky?.activate(action)
    else if (isFitTabletAction(action)) {
      const turn = fitTurn(action)
      if (turn) changeFit(turnFit(fit, fitTarget, turn.axis, turn.degrees))
      else if (action === 'fit-hands' || action === 'fit-tablet') fitTarget = action === 'fit-hands' ? 'hands' : 'tablet'
      else if (action === 'fit-reset') changeFit(resetFit(fit, fitTarget))
      else if (action === 'walk-stick') changeFit({ ...fit, walk: nextWalkStick(fit.walk) })
      else if (action === 'hand-size') changeFit({ ...fit, handSize: nextHandSize(fit.handSize) })
        else if (action === 'hand-look') changeFit({ ...fit, handLook: nextHandLook(fit.handLook) })
      else if (fit.walk !== 'off') changeFit({ ...fit, speed: nextWalkSpeed(fit.speed) })
      // A turned tablet re-reports whether it still faces the viewer.
      facingChecked = false
    }
    else if (action === 'snap') state.cycleSnap()
    else if (action === 'tablet-size') state.cycleTabletSize()
    else if (action === 'haptics') state.toggleHaptics()
    else if (action === 'grip-placement') state.cycleGripPlacement()
    else if (action === 'tablet-hand') state.setHand(state.hand === 'left' ? 'right' : 'left')
    else if (action === 'art-sorter') { if (sorter?.available()) sorter.launch() }
    else if (action === 'gallery') gallery?.go()
    else if (action && action !== 'friends' && action !== 'decks' && action !== 'studio-catalog' && action !== 'studio-catalog-search') media?.activate(action)
    sync()
    if (action === 'snap' || action === 'tablet-size' || action === 'haptics' || action === 'tablet-hand' || action === 'grip-placement' || isFitTabletAction(action)) {
      felt()
    }
    // Even a blank part of the tablet consumes the click; never place
    // an object through a private panel into the shared scene.
  }

  function sync() {
    if ((!wantsStudioGallery() || !inUse()) && studioGallery.status !== 'off') {
      studioGallery.close()
      if (wantsStudioGallery()) state.page = 'assets'
    }
    ar?.roomOpen?.(state.page === 'ar-room' && inUse())
    ar?.gym?.open(state.page === 'ar-gym' && isActiveAR(ar.state()) && inUse())
    if ((state.page!=='animate'||!inUse()) && (familiar?.animate.actor||familiar?.animate.mode)) familiar.stopAnimate(true)
    if (state.page !== 'artwork' || !inUse()) {
      if (state.page === 'artwork') closeArtwork()
      else artwork.clear()
    }
    const visual = equipment.current
    equipmentSelect.value = visual.id
    canvas.dataset.equipmentStyle = visual.id
    const worn = wardrobe?.wornGloves()
    updateGloves(worn ? { ...visual.palette, base: worn } : visual.palette)
    canvas.dataset.visualLook = look
    canvas.dataset.xrFitHands = fitLabel(fit.hands)
    canvas.dataset.xrFitTablet = fitLabel(fit.tablet)
    canvas.dataset.xrWalk = fit.walk + '/' + fit.speed
    canvas.dataset.xrHandSize = String(fit.handSize)
    walkStick.textContent = 'Walk stick: ' + fit.walk
    walkSpeed.textContent = 'Walk speed: ' + fit.speed
    walkSpeed.disabled = fit.walk === 'off'
    applyFit(fit)
    stationSelect.value = station
    canvas.dataset.stationStyle = station
    applyStation(station)
    lookSelect.value = look
    applyLook(look)
    hand.value = state.hand
    canvas.dataset.toolHand = state.hand
    canvas.dataset.tabletSize = state.tabletSize
    placement.textContent = 'Grip placement: ' + state.gripPlacement
    canvas.dataset.gripPlacement = state.gripPlacement
    canvas.dataset.toolHaptics = String(state.haptics)
    size.textContent = state.tabletSize === 'large' ? 'Tablet: large' : 'Tablet: regular'
    haptics.textContent = state.haptics ? 'Haptics: on' : 'Haptics: off'
    haptics.setAttribute('aria-pressed', String(state.haptics))
    canvas.dataset.snapAngle = String(state.snapAngle)
    canvas.dataset.toolObjectCount = String(state.objectCount)
    canvas.dataset.toolSelectedObject = state.selectedObject
    snap.textContent = 'Snap turn: ' + state.snapAngle + '°'
    updateXR()
  }
  equipmentSelect.addEventListener('change', () => { equipment.select(equipmentSelect.value); sync() })
  stationSelect.addEventListener('change', () => { if (isStationStyle(stationSelect.value)) chooseStation(stationSelect.value); sync() })
  lookSelect.addEventListener('change', () => {
    if (isLookId(lookSelect.value)) look = lookSelect.value
    sync()
  })
  hand.addEventListener('change', () => {
    state.setHand(hand.value === 'right' ? 'right' : 'left')
    sync()
  })
  snap.addEventListener('click', () => {
    state.cycleSnap()
    sync()
  })
  size.addEventListener('click', () => { state.cycleTabletSize(); sync() })
  placement.addEventListener('click', () => { state.cycleGripPlacement(); sync() })
  haptics.addEventListener('click', () => { state.toggleHaptics(); sync() })
  walkStick.addEventListener('click', () => { changeFit({ ...fit, walk: nextWalkStick(fit.walk) }); sync() })
  walkSpeed.addEventListener('click', () => { changeFit({ ...fit, speed: nextWalkSpeed(fit.speed) }); sync() })
  sync()

  function attach(scene: Scene, xr: WebXRDefaultExperience) {
    const root = new TransformNode('private-tool-tablet', scene)
    root.setEnabled(false)
    const body = createTabletShell(scene, root)
    const screen = MeshBuilder.CreatePlane('tablet-display', {
      width: 0.226, height: 0.156,
    }, scene)
    screen.parent = root
    screen.position.z = TABLET_SCREEN_Z
    const picture = texture = new DynamicTexture('tablet-interface', face, scene, false)
    immersed = () => xr.baseExperience.state !== WebXRState.NOT_IN_XR
    const display = new StandardMaterial('tablet-display-material', scene)
    display.diffuseTexture = picture
    display.emissiveColor = Color3.White()
    display.disableLighting = true
    screen.material = display
    let holder: WebXRInputSource | undefined
    let heldHand: Hand | undefined
    let holdingTurn = false
    const gripRotation = Quaternion.Identity()
    const desiredRotation = Quaternion.Identity()
    const parentInverse = Quaternion.Identity()
    const forward = Vector3.Zero()
    const right = Vector3.Zero()
    const up = Vector3.Zero()
    const screenAxis = Vector3.Zero()
    const planeNormal = new Vector3(0, 0, -1)
    const gripPoint = Vector3.Zero()
    const tabletInverse = Matrix.Identity()
    const tabletFit = Quaternion.Identity()
    root.rotationQuaternion = Quaternion.Identity()

    // The hand pulling the library's pictures along, from trigger down to trigger up.
    let pulling: WebXRInputSource | undefined
    const pullRay = new Ray(Vector3.Zero(), Vector3.Forward(), 5)
    /** Where a controller points on the tablet's screen, in texture pixels. */
    const screenPoint = (controller: WebXRInputSource): Point | undefined => {
      if (controller === holder || !holder || !root.isEnabled()) return undefined
      controller.getWorldPointerRayToRef(pullRay)
      pullRay.length = 5
      const uv = pullRay.intersectsMesh(screen).getTextureCoordinates()
      return uv ? { x: uv.x * 768, y: (1 - uv.y) * 512 } : undefined
    }
    const gripAsset = (controller: WebXRInputSource) => {
      if (state.page !== 'items' || !toys?.grab || state.equipped !== 'tablet') return null
      const at = screenPoint(controller)
      const action = at && toyAt(toys.view(), meshAuthorized, at.x, at.y)
      return action && action !== 'models' && toys.gripItem?.(action) ? action : null
    }
    // ----- worked by hand while it is open (tabletInput.ts) -----
    const shares = { left: new HandShare(), right: new HandShare() }, steps = { left: new Steps(), right: new Steps() }, touches = { left: new Touch(), right: new Touch() }
    const SIDES = ['left', 'right'] as const
    /** The hand that has the tablet, also while the headset has lost sight of it for a moment. */
    const holdingHand = (): Side | null => state.equipped ? heldHand ?? state.hand : null
    const handOf = (side: Side) => xr.input.controllers.find(input => input.inputSource.handedness === side && input.inputSource.targetRayMode === 'tracked-pointer')
    // The highlight: four thin bars round whatever is chosen, over the picture, so that moving it never draws the page anew.
    const bars = MeshBuilder.CreatePlane('tablet-highlight', { size: 1 }, scene), barsAt = new Float32Array(64)
    const glow = new StandardMaterial('tablet-highlight', scene)
    glow.emissiveColor = Color3.FromHexString('#ffd98a'); glow.disableLighting = true
    bars.material = glow; bars.parent = root; bars.position.z = -0.0095
    bars.isPickable = false; bars.alwaysSelectAsActiveMesh = true
    bars.thinInstanceSetBuffer('matrix', barsAt, 16, false)
    bars.setEnabled(false)
    let focus: Spot & { by: 'stick' | 'point' } | undefined, framed = ''
    const barMatrix = Matrix.Identity()
    function frame(rect: Rect | undefined) {
      const key = rect ? [rect.x, rect.y, rect.width, rect.height].map(Math.round).join() : ''
      if (key === framed) return
      framed = key
      bars.setEnabled(!!rect)
      if (!rect) return
      const wide = 0.226 / 768, high = 0.156 / 512, thick = 6
      ;[[rect.x + rect.width / 2, rect.y, rect.width + thick, thick], [rect.x + rect.width / 2, rect.y + rect.height, rect.width + thick, thick],
        [rect.x, rect.y + rect.height / 2, thick, rect.height + thick], [rect.x + rect.width, rect.y + rect.height / 2, thick, rect.height + thick]].forEach(([x, y, width, height], i) => {
        Matrix.ScalingToRef(width! * wide, height! * high, 1, barMatrix)
        barMatrix.setTranslationFromFloats((x! - 384) * wide, (256 - y!) * high, 0)
        barMatrix.copyToArray(barsAt, i * 16)
      })
      bars.thinInstanceBufferUpdated('matrix')
    }
    function choose(next: Spot | undefined, by: 'stick' | 'point') {
      focus = next && { ...next, by }
      canvas.dataset.xrTabletFocus = focus?.key ?? 'none'
    }
    /** The highlight, moved one step by the stick of the hand that holds the tablet. */
    function walkFocus(way: Way | null) {
      const all = spotsNow(), tiles = focus?.key.startsWith('tile-') ? all.filter(spot => spot.key.startsWith('tile-')) : []
      // It begins on the page itself, under the tabs.
      const next = !focus || !way ? all.find(spot => spot.key.startsWith('tile-') ? spot.y >= 66 : spot.y >= 150) ?? all[0] : nextSpot(tiles, focus, way) ?? nextSpot(all, focus, way)
      if (!next) return
      choose(next, 'stick')
      if (next.key.startsWith('tile-')) wallNow()?.reveal(next)
    }
    /** Where the highlight belongs on the page as it is drawn now. */
    function keepFocus() {
      if (!focus) { frame(undefined); return }
      const all = spotsNow(), same = all.find(spot => spot.key === focus!.key) ?? nearestSpot(all, focus)
      if (!same) { choose(undefined, 'stick'); frame(undefined); return }
      if (same.key !== focus.key || same.x !== focus.x || same.y !== focus.y || same.width !== focus.width) choose(same, focus.by)
      // A tile slides under the bar and off the foot of the page.
      const view = same.key.startsWith('tile-') ? viewOf() : undefined, top = Math.max(view?.y ?? same.y, same.y), foot = Math.min(511, view ? view.y + view.height : 511, same.y + same.height)
      frame(foot - top > 8 ? { x: same.x, y: top, width: same.width, height: foot - top } : undefined)
    }
    let fingertips: () => readonly { side: Side; at: Vector3 }[] = () => []
    const tips: Record<Side, Tip | null> = { left: null, right: null }, tipAt = Vector3.Zero(), shellScale = Vector3.Zero()
    function readTips(holds: Side | null) {
      tips.left = tips.right = null
      if (!holder || !root.isEnabled()) return
      let turned = false
      for (const { side, at } of fingertips()) {
        if (side === holds) continue
        if (!turned) { turned = true; root.computeWorldMatrix(true).invertToRef(tabletInverse); shellScale.copyFrom(root.absoluteScaling) }
        Vector3.TransformCoordinatesToRef(at, tabletInverse, tipAt)
        const tip = tips[side] = { x: (tipAt.x / 0.226 + 0.5) * 768, y: (0.5 - tipAt.y / 0.156) * 512, front: (screen.position.z - tipAt.z) * shellScale.x }
        if (Math.abs(tip.front) < 0.3) canvas.dataset.xrTabletFinger = `${side} ${Math.round(tip.x)} ${Math.round(tip.y)} ${Math.round(tip.front * 1000)}`
      }
    }
    const aims: Record<Side, Point | undefined> = { left: undefined, right: undefined }
    /** Every frame, tablet or none: whose each stick and button is now. */
    function share() {
      const holds = holdingHand()
      readTips(holds)
      for (const side of SIDES) {
        const controller = handOf(side), own = padOf(controller?.inputSource), pad = own?.mapping === 'xr-standard' ? own : undefined
        aims[side] = holds && side !== holds && controller ? Touch.near(tips[side]) ? tips[side]! : screenPoint(controller) : undefined
        shares[side].step({ x: pad?.axes[2] ?? 0, y: pad?.axes[3] ?? 0, face: pad?.buttons[4]?.pressed === true, trigger: pad?.buttons[0]?.pressed === true }, side === holds ? 'holds' : aims[side] ? 'points' : 'away')
      }
      if (!holds) for (const side of SIDES) {
        steps[side].step({ x: 0, y: 0 }, 0)
        // Put away from under a finger: what it had hold of is let go.
        if (touches[side].step(null, false)) letWallGo()
      }
    }
    function work(now: number, seconds: number) {
      const holds = holdingHand()
      let pointed: Spot | undefined
      for (const side of SIDES) {
        const mine = shares[side].tablet, pad = handOf(side)?.inputSource.gamepad, felt = () => void pulseToolkitFeedback(state.haptics, pad)
        const way = steps[side].step(mine, now)
        if (side === holds) {
          if (way) walkFocus(way)
          if (mine.face || mine.trigger) {
            if (!focus) walkFocus(null)
            else {
              // The other hand may have scrolled the tile away since: it is shown before it is opened.
              if (focus.key.startsWith('tile-')) { wallNow()?.reveal(focus); keepFocus() }
              pressAt(focus.x + focus.width / 2, focus.y + focus.height / 2, felt); keepFocus()
            }
          }
          continue
        }
        const pictures = wallNow()
        if (pictures && Math.abs(mine.y) > Math.abs(mine.x)) pictures.stick(mine.y, seconds)
        else if (way && (way === 'left' || way === 'right' ? flipTab(way === 'right' ? 1 : -1) : turnList(way === 'down' ? 1 : -1))) { choose(undefined, 'stick'); felt() }
        const at = aims[side]
        if (at && mine.face) pressAt(at.x, at.y, felt)
        touch(side, now, felt, pad?.buttons[1]?.pressed === true)
        // The library lights its tiles itself, as it always has.
        if (at) pointed = spotAt(spots, at) ?? pointed
      }
      if (pointed ? pointed.key !== lastPointed : lastPointed !== '') {
        lastPointed = pointed?.key ?? ''
        if (pointed || focus?.by === 'point') choose(pointed, 'point')
      }
      keepFocus()
    }
    let lastPointed = ''
    /** A finger on the screen, as on a phone. */
    function touch(side: Side, now: number, felt: () => void, closed: boolean) {
      const event = touches[side].step(tips[side], closed), pictures = wallNow()
      if (!event || pulling) return
      if (event.kind === 'down') { felt(); pictures?.press(event.at.x, event.at.y, now); return }
      if (event.kind === 'move') { pictures?.move(event.at.x, event.at.y, now); return }
      if (pictures?.surface.held) {
        if (event.kind === 'up') pictures.release(event.at.x, event.at.y, now, canReturn()); else letWallGo()
        draw()
      } else if (event.kind === 'up' && !touches[side].slid) pressAt(event.at.x, event.at.y, () => {})
    }
    /** Whether this hand is close enough to take the tablet by closing on it. */
    function within(controller: WebXRInputSource) {
      if (!controller.grip || !holder || !root.isEnabled()) return false
      controller.grip.computeWorldMatrix(true)
      root.computeWorldMatrix(true).invertToRef(tabletInverse)
      Vector3.TransformCoordinatesToRef(controller.grip.getAbsolutePosition(), tabletInverse, gripPoint)
      // Near the face/edge of the physical shell, not a ray across the room.
      // Local coordinates keep this aligned with the large comfort preset.
      return nearTablet(gripPoint.x, gripPoint.y, gripPoint.z)
    }
    function hide() {
      root.setEnabled(false)
      root.parent = null
      holder = undefined
      canvas.dataset.xrTool = 'none'
      delete canvas.dataset.xrTabletPage
      delete canvas.dataset.xrTabletHolder
      delete canvas.dataset.xrTabletFacing
      facingChecked = false
      holdingTurn = false
    }
    function stow() {
      if (wantsStudioGallery()) { studioGallery.close(); state.page = 'assets'; delete canvas.dataset.standardGallery }
      familiar?.stopAnimate(true)
      state.stow()
      heldHand = undefined
      closeArtwork()
      hide()
      focus = undefined; lastPointed = ''; frame(undefined)
      delete canvas.dataset.xrTabletFocus; delete canvas.dataset.xrTabletFinger
    }

    updateXR = () => {
      const palette = equipment.current.palette
      body.diffuseColor = Color3.FromHexString(palette.base)
      canvas.dataset.xrEquipmentShell = body.diffuseColor.toHexString().toLowerCase()
      root.scaling.setAll(TABLET_SCALE[state.tabletSize])
      Quaternion.FromArrayToRef(fitQuaternion(fit.tablet), 0, tabletFit)
      if (!holdingTurn) root.position.set(...GRIP_PLACEMENTS[state.gripPlacement])
      canvas.dataset.xrGripOffset = root.position.asArray().join(',')
      if (xr.teleportation) xr.teleportation.rotationAngle = state.snapAngle * Math.PI / 180
      if (!state.equipped) { heldHand = undefined; hide() }
      draw()
    }
    sync()

    const manager = xr.baseExperience.sessionManager
    const frameObserver = manager.onXRFrameObservable.add(frame => {
      share()
      if (xr.baseExperience.state !== WebXRState.IN_XR || !state.equipped) {
        hide()
        return
      }
      const controller = xr.input.controllers.find(input =>
        input.inputSource.handedness === (heldHand ?? state.hand) &&
        input.inputSource.targetRayMode === 'tracked-pointer' &&
        input.grip && input.inputSource.gripSpace,
      )
      if (!controller || !controller.grip || !controller.inputSource.gripSpace) {
        stow()
        return
      }
      let tracked = false
      try {
        tracked = !!frame.getPose(controller.inputSource.gripSpace, manager.referenceSpace)
      } catch {
        // A session can end before its final frame is processed.
      }
      if (!tracked) {
        hide()
        return
      }
      if (holder !== controller) {
        holder = controller
        root.parent = controller.grip
        root.position.set(...GRIP_PLACEMENTS[state.gripPlacement])
      }
      // Keep position attached to the actual controller but orient the display
      // to the viewer, not the controller's often edge-on grip axis.
      controller.grip.computeWorldMatrix(true).decompose(undefined, gripRotation)
      // A bare hand is turned every way and grips nothing: over it, a little toward the eyes, the tablet stays in reach of the other's finger.
      if (controller.inputSource.hand && !holdingTurn) {
        xr.baseExperience.camera.globalPosition.subtractToRef(controller.grip.getAbsolutePosition(), gripPoint).normalize().scaleInPlace(0.05)
        gripPoint.y += GRIP_PLACEMENTS[state.gripPlacement][1]
        controller.grip.getWorldMatrix().invertToRef(tabletInverse)
        Vector3.TransformNormalToRef(gripPoint, tabletInverse, root.position)
      }
      root.computeWorldMatrix(true)
      xr.baseExperience.camera.globalPosition.subtractToRef(root.getAbsolutePosition(), forward)
      if (!holdingTurn && forward.lengthSquared() > 0.001 && Math.abs(forward.normalize().y) < 0.98) {
        Vector3.CrossToRef(Vector3.UpReadOnly, forward, right)
        right.normalize()
        Vector3.CrossToRef(forward, right, up)
        Quaternion.FromLookDirectionLHToRef(forward, up, desiredRotation)
        gripRotation.conjugateToRef(parentInverse)
        parentInverse.multiplyToRef(desiredRotation, root.rotationQuaternion!)
        // This headset's own correction, turned from the viewer-facing pose.
        root.rotationQuaternion!.multiplyInPlace(tabletFit)
        // Report the measured result on placement, not the tracked pose.
        if (!facingChecked) {
          root.computeWorldMatrix(true)
          root.getDirectionToRef(planeNormal, screenAxis)
          canvas.dataset.xrTabletFacing = Vector3.Dot(screenAxis.normalize(), forward) > 0.95 ? 'viewer' : 'tilted'
          facingChecked = true
        }
      }
      root.setEnabled(true)
      canvas.dataset.xrTabletHolder = controller.inputSource.handedness
      canvas.dataset.xrTool = state.equipped
      if (state.equipped !== 'tablet') return
      watch(now => {
        if (pulling) {
          const at = screenPoint(pulling)
          if (at) wallNow()?.move(at.x, at.y, now)
        } else {
          let at: ReturnType<typeof screenPoint>
          for (const input of xr.input.controllers) if (!at && input.inputSource.targetRayMode === 'tracked-pointer') at = screenPoint(input)
          wallNow()?.point(at?.x, at?.y)
        }
      })
      if (pulling && !wallNow()) { pulling = undefined; letWallGo() }
      work(performance.now(), scene.getEngine().getDeltaTime() / 1000)
    })
    const removed = xr.input.onControllerRemovedObservable.add(controller => {
      if (controller === pulling) { pulling = undefined; letWallGo() }
      if (controller === holder || controller.inputSource.handedness === (heldHand ?? state.hand)) stow()
    })
    const stateObserver = xr.baseExperience.onStateChangedObservable.add(value => {
      if (value !== WebXRState.IN_XR) stow()
    })
    const sessionObserver = manager.onXRSessionInit.add(session => {
      const squeeze = (event: XRInputSourceEvent) => {
        const source = event.inputSource
        const hand = source.handedness
        if (xr.baseExperience.state !== WebXRState.IN_XR ||
            (hand !== 'left' && hand !== 'right') ||
            source.targetRayMode !== 'tracked-pointer' || !source.gripSpace) return
        const closing = xr.input.controllers.find(input => input.inputSource === source)
        if (!closing) return
        if (state.equipped && hand === (heldHand ?? state.hand)) {
          holdingTurn = holder === closing && root.isEnabled()
          return
        }
        if (!state.equipped || !closing.grip || !holder || !root.isEnabled()) { takesHold(closing); return }
        try {
          if (!event.frame.getPose(source.gripSpace, manager.referenceSpace)) return
        } catch { return }
        const asset = gripAsset(closing)
        if (asset) { toys?.grab?.(asset, hand); sync(); return }
        if (!within(closing)) { takesHold(closing); return }
        heldHand = hand
        facingChecked = false
        holder = closing
        // Keep the device where it was caught, then let the hand turn it.
        closing.grip.computeWorldMatrix(true)
        root.computeWorldMatrix(true)
        root.setParent(closing.grip)
        holdingTurn = true
        sync()
        void pulseToolkitFeedback(state.haptics, source.gamepad)
      }
      const releaseGrip = (event: XRInputSourceEvent) => {
        if (event.inputSource !== holder?.inputSource || !holdingTurn) return
        holdingTurn = false
        facingChecked = false
        sync()
      }
      session.addEventListener('squeezestart', squeeze)
      session.addEventListener('squeezeend', releaseGrip)
      // The trigger going down takes hold of the pictures; its release is the select below.
      const take = (event: XRInputSourceEvent) => {
        const pictures = wallNow()
        if (!pictures || state.equipped !== 'tablet' || pulling || event.inputSource.targetRayMode !== 'tracked-pointer') return
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
        const at = controller && screenPoint(controller)
        if (!controller || !at) return
        pictures.press(at.x, at.y, performance.now())
        if (pictures.surface.held) pulling = controller
      }
      // A release that never became a select (a lost controller, say) lets go without opening anything.
      const drop = (event: XRInputSourceEvent) => { if (pulling?.inputSource === event.inputSource) { pulling = undefined; letWallGo() } }
      session.addEventListener('selectstart', take)
      session.addEventListener('selectend', drop)
      session.addEventListener('end', () => {
        session.removeEventListener('squeezestart', squeeze)
        session.removeEventListener('squeezeend', releaseGrip)
        session.removeEventListener('selectstart', take)
        session.removeEventListener('selectend', drop)
        stow()
      }, { once: true })
    })
    scene.onDisposeObservable.addOnce(() => {
      manager.onXRFrameObservable.remove(frameObserver)
      manager.onXRSessionInit.remove(sessionObserver)
      xr.input.onControllerRemovedObservable.remove(removed)
      xr.baseExperience.onStateChangedObservable.remove(stateObserver)
      updateXR = draw
      stow()
      delete canvas.dataset.xrGripOffset
      delete canvas.dataset.xrMic
      powerPictures.dispose()
      placePictures.dispose()
      itemPictures.dispose()
      root.dispose()
      texture = undefined; immersed = () => false
      picture.dispose()
      display.dispose()
      body.dispose()
      glow.dispose()
    })

    // Consume tablet hits before room-object placement. The holding
    // controller cannot activate its own tablet by pointing through it.
    return {
      offerInAr(frame: XRFrame, free: (side: Side) => boolean) {
        if (state.equipped) return true
        for (const side of [state.hand, ...SIDES.filter(other => other !== state.hand)]) {
          if (!free(side)) continue
          const controller = handOf(side), source = controller?.inputSource
          if (!controller?.grip || !source?.gripSpace) continue
          try { if (!frame.getPose(source.gripSpace, manager.referenceSpace)) continue } catch { continue }
          heldHand = side
          state.equip('tablet')
          sync()
          return true
        }
        return false
      },
      openWardrobe() {
        if (!wardrobe) return
        state.equip('tablet')
        state.page = 'avatar-wardrobe'
        wardrobe.open()
        sync()
      },
      setMicStatus(state: MicState | null) {
        if (mic === state) return
        mic = state
        canvas.dataset.xrMic = state ?? 'hidden'
        if (root.isEnabled()) draw()
      },
      openDesktopKeyboard() {
        if (!desktop?.snapshot().control ||
            (state.equipped === 'tablet' && state.page === 'desktop-keys')) return
        state.equip('tablet')
        state.page = 'desktop-keys'
        armed.clear()
        softLayer = 'letters'
        sync()
      },
      /** Equip this hand, or stow if it already holds the tablet. */
      press(hand: Hand, tool = state.preferredTool) {
        const controller = xr.input.controllers.find(input => input.inputSource.handedness === hand &&
          input.inputSource.targetRayMode === 'tracked-pointer' && input.grip && input.inputSource.gripSpace)
        if (!controller || xr.baseExperience.state !== WebXRState.IN_XR) return
        if (state.equipped && hand === (heldHand ?? state.hand)) stow()
        else {
          state.equip(tool)
          heldHand = hand
          facingChecked = false
        }
        sync()
        void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad)
      },
      /** Stow from either hand. False when there is nothing to put away. */
      putAway() { if (!state.equipped) return false; this.press(heldHand ?? state.hand); return true },
      /** Whether this controller is the hand holding the tablet right now. */
      holding(controller: WebXRInputSource) { return !!holder && root.isEnabled() && controller === holder },
      /** The hand that has the tablet, or null while it is away. */
      hand: holdingHand,
      /** What this hand's stick, A or X and trigger are doing for the room: at rest while they are the tablet's. */
      yours(side: Side) { return shares[side].yours },
      /** Whether this hand's stick is the tablet's now, and until it comes to rest. */
      hasStick(side: Side) { return shares[side].hasStick },
      /** Whether this hand is at the tablet, where closing it takes the tablet across. */
      within,
      gripAsset,
      /** Where the first fingertips are, a glove's or a bare hand's, each frame. */
      connectFingers(read: typeof fingertips) { fingertips = read },
      /** Whether this ray points at the tablet, so that a trigger is a press on it. */
      owns(ray: Ray) { return !!holder && root.isEnabled() && !!scene.pickWithRay(ray, mesh => mesh === screen)?.hit },
      select(controller: WebXRInputSource, ray: Ray) {
        if (pulling === controller) {
          // The end of a pull may point anywhere, and still belongs to the tablet.
          pulling = undefined
          const at = screenPoint(controller)
          if (wallNow()?.release(at?.x ?? -1, at?.y ?? -1, performance.now(), canReturn()) === 'pressed') void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad)
          draw()
          return true
        }
        if (!holder || !root.isEnabled()) return false
        // The trigger of the hand that has it presses what is highlighted, as it goes down (work, above).
        if (controller === holder) return true
        const hit = scene.pickWithRay(ray, mesh => mesh === screen), side = controller.inputSource.handedness
        if (!hit?.hit) {
          // A finger right at the glass has the trigger too, though the hand points past the edge.
          const tip = side === 'left' || side === 'right' ? tips[side] : null
          if (!tip || !Touch.near(tip)) return false
          pressAt(tip.x, tip.y, () => void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad))
          return true
        }
        const uv = hit.getTextureCoordinates()
        const x = uv ? uv.x * 768 : -1
        const y = uv ? (1 - uv.y) * 512 : -1
        pressAt(x, y, () => void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad))
        return true
      },
    }
  }

  // ----- the tablet standing on the page, beside the picture -----
  let placesPull: { id: number; y: number; moved: boolean } | undefined
  let pagePull: number | undefined, pressed: { id: number; x: number; y: number } | undefined, watching = 0
  const facePoint = (event: MouseEvent) => {
    const box = face.getBoundingClientRect()
    return { x: (event.clientX - box.left) / box.width * 768, y: (event.clientY - box.top) / box.height * 512 }
  }
  const watchPage = () => {
    watching = 0
    if (!onPage) return
    if (!immersed()) watch(() => {})
    // The library is pulled with a finger; everywhere else a finger may scroll the page.
    const touch = wallNow() || state.page === 'places' || state.page === 'assets' ? 'none' : 'pan-y'
    if (face.style.touchAction !== touch) face.style.touchAction = touch
    watching = requestAnimationFrame(watchPage)
  }
  face.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return
    const at = facePoint(event)
    pressed = { id: event.pointerId, ...at }
    if (state.page === 'assets' && at.y >= 286 && at.y < 346) { face.setPointerCapture(event.pointerId); return }
    if (state.page === 'places' && placesPage()[placesOpen]?.catalog && inPlacesCatalog(at)) {
      placesPull = { id: event.pointerId, y: at.y, moved: false }; face.setPointerCapture(event.pointerId); return
    }
    const pictures = wallNow()
    pictures?.press(at.x, at.y, performance.now())
    if (pictures?.surface.held) { pagePull = event.pointerId; face.setPointerCapture(event.pointerId) }
  })
  face.addEventListener('pointermove', event => {
    const pictures = wallNow(), at = facePoint(event)
    if (placesPull?.id === event.pointerId) {
      if (placesPull.moved || Math.abs(at.y - placesPull.y) > 6) {
        placesPull.moved = true
        if (state.page === 'places' && scrollPlaces(placesPull.y - at.y)) draw()
        placesPull.y = at.y
      }
      return
    }
    if (pagePull === event.pointerId) pictures?.move(at.x, at.y, performance.now())
    else if (event.pointerType === 'mouse') pictures?.point(at.x, at.y)
  })
  face.addEventListener('pointerup', event => {
    const from = pressed, at = facePoint(event)
    pressed = undefined
    if (placesPull?.id === event.pointerId) {
      const { moved } = placesPull; placesPull = undefined
      if (moved) return
    }
    if (pagePull === event.pointerId) {
      pagePull = undefined
      wallNow()?.release(at.x, at.y, performance.now(), canReturn())
      draw()
    } else if (from?.id === event.pointerId && Math.hypot(at.x - from.x, at.y - from.y) < 40) pressAt(from.x, from.y, () => {})
  })
  // On the page a real keyboard writes too, from a press on the tablet until a press elsewhere, or while the keys work the tablet (tabletKeys.ts).
  let keysHere = false
  window.addEventListener('pointerdown', event => { keysHere = event.target === face }, true)
  window.addEventListener('keydown', event => {
    if (!(keysHere || document.activeElement === face) || !onPage || immersed() || event.ctrlKey || event.metaKey || event.altKey) return
    if (state.page === 'studio-catalog-search' && studioGallery.status === 'ready') {
      if (event.key === 'Enter') { studioGallery.setSearch(studioGallery.draft); state.page = 'studio-catalog' }
      else if (event.key === 'Escape') state.page = 'studio-catalog'
      else if (event.key === 'Backspace') studioGallery.draft = studioGallery.draft.slice(0,-1)
      else if (event.key.length === 1) studioGallery.draft = (studioGallery.draft + event.key).slice(0,80)
      else return
      event.preventDefault(); event.stopImmediatePropagation(); sync(); return
    }
    if (state.page !== 'messages' || messages?.view !== 'type') return
    if (event.key === 'Enter') void messages.press('send')
    else if (event.key === 'Backspace') void messages.press('delete')
    else if (event.key === 'Escape') void messages.press('back')
    else if (event.key.length === 1) { if (messages.busy) return; messages.shift = false; messages.write(event.key) }
    else return
    event.preventDefault(); event.stopImmediatePropagation()
    draw()
  }, true)
  const letGo = () => { pressed = undefined; placesPull = undefined; if (pagePull !== undefined) { pagePull = undefined; letWallGo() } }
  face.addEventListener('pointercancel', letGo)
  face.addEventListener('blur', () => { if (controlsPages.drop()) sync() })
  face.addEventListener('pointerleave', () => { if (pagePull === undefined) wallNow()?.point() })
  face.addEventListener('wheel', event => {
    if (state.page === 'places') {
      if (scrollPlaces(event.deltaY * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? PLACES_SCROLL_STEP : 1))) { event.preventDefault(); draw() }
      return
    }
    const pictures = wallNow()
    if (!pictures) return
    event.preventDefault()
    pictures.wheel(event.deltaY * (event.deltaMode === 1 ? 32 : 1))
  }, { passive: false })

  return {
    attach,
    isOpen: inUse,
    /** Whether the page has the tablet out, beside the picture. */
    showOnPage(shown: boolean) {
      onPage = shown
      if (!shown) { familiar?.stopAnimate(true); letGo() }
      sync()
      if (shown && !watching) watching = requestAnimationFrame(watchPage)
    },
    connectEquipmentGloves(apply: (palette: EquipmentPalette) => void) { updateGloves = apply; sync() },
    /** Told when a free hand closes, to take hold of something in the room. */
    connectHold(takes: (controller: WebXRInputSource) => void) { takesHold = takes },
    /** This headset's saved fit and walking choice now, and every later change. */
    connectFit(apply: (value: XrFit) => void) { applyFit = apply; sync(); return fit },
    fit: () => fit,
    /** The saved media station style now, and every later change. */
    connectStation(apply: (style: StationStyle) => void) { applyStation = apply; sync(); return station },
    reset() { familiar?.stopAnimate(true);familiar?.poseStudio.close();if(state.page==='cat-edit')catEditBack(); state.stow(); state.page = 'powers'; sync() },
    connectReturn(available: () => boolean, exit: () => void) { canReturn = available; returnToHolodeck = exit; sync() },
    connectGuestbook(controls: GuestbookTablet, city: () => boolean) {
      guestbook = controls; inCity = city
      controls.connect(() => { if (state.page === 'guestbook' && inUse()) updateXR() })
    },
    connectCast(controls: CastTablet) {
      cast = controls
      controls.connect(() => { if (state.page === 'cast' && inUse()) updateXR() })
    },
    connectFriends(controls: Friends) { friends = controls; sync() },
    /** Something about friends has changed. */
    refreshFriends() { if (state.page === 'friends' && inUse()) updateXR() },
    /** The page about friends, on the tablet in the hand or on the page. */
    showFriends() { if (immersed()) state.equip('tablet'); state.page = 'friends'; sync() },
    connectMedia(controls: MediaTabletControls) { media = controls; sync() },
    connectPortable(controls: NonNullable<typeof portable>) { portable = controls; sync() },
    connectMeshes(controls: NonNullable<typeof meshControls>) { meshControls = controls; if (meshRoom) void refreshMeshes() },
    setMeshRoom,
    connectWardrobe(value: AvatarWardrobe) {
      wardrobe = value
      let worn = value.wornGloves()
      value.listen(() => {
        const next = value.wornGloves()
        if (next !== worn) { worn = next; sync() }
        else if ((state.page === 'avatar-wardrobe' || state.page === 'avatar-pieces' || state.page === 'avatar-head' || state.page === 'avatar-makeover') && inUse()) updateXR()
      })
    },
    connectLibrary(controls: LibraryTabletControls) { library = controls; shelf.connect(controls); sync() },
    connectWall(controls: NonNullable<typeof wall>) { wall = controls; sync() },
    connectSky(controls: SkyTabletControls) { sky = controls; sync() },
    connectEffects(controls: EffectsTablet) {
      effects = controls
      controls.onChange = () => { if (isEffectsPage(state.page) && inUse()) updateXR() }
      sync()
    },
    showMedia() { state.page = 'library-player'; sync() },
    showLibrary(reveal = false) { if (reveal && immersed()) state.equip('tablet'); state.page = 'library'; sync() },
    connectDesktop(controls: DesktopTabletControls) { desktop = controls; sync() },
    refreshDesktop() { if ((state.page === 'desktop' || state.page === 'desktop-keys') && inUse()) updateXR() },
    connectSteam(controls: SteamTabletControls) { steam = controls; sync() },
    connectVault(controls: VaultTabletControls) { vault = controls; sync() },
    /** Whether the Steam shelf is open on the tablet now. */
    steamOpen() { return inUse() && (state.page === 'steam' || state.page === 'steam-search') },
    connectStandardGallery(scope: { origin: string; bearer: string } | null) {
      if (!studioGallery.connect(scope)) return
      if (wantsStudioGallery()) state.page = scope ? 'assets' : 'items'
      sync()
    },
    connectResourceDecks(scope: { origin: string; bearer: string } | null) { decks.resourceScope(scope) },
    connectTarot(origin:()=>string) { decks.setTarotOrigin(origin) },
    connectToys(controls: ToyControls) { toys = controls; decks.connect(controls.deck); sync() },
    connectAlchemyStation(controls: NonNullable<typeof alchemyStation>) { alchemyStation = controls; sync() },
    connectPlaces(controls: PlacesControls) { places = controls; placesPage(); sync() },
    connectMessages(value: Messages, pictures: MessageFaces) { messages = value; faces = pictures; sync() },
    /** What somebody can see now: the tablet at all, and its Messages. */
    seen: () => ({ tablet: inUse() && !document.hidden, messages: inUse() && !document.hidden && state.page === 'messages' }),
    /** Where they are and what they play with, for the maps of the controls. */
    connectControls(now: NonNullable<typeof playing>) { playing = now; sync() },
    showControls() { controlsPages.open(); state.page = 'controls'; sync() },
    /** Who is signed in, in the hand. */
    showAccount() { if (immersed()) state.equip('tablet'); state.page = 'account'; sync() },
    /** The tablet on the page, worked by keys or a gamepad (tabletKeys.ts). */
    byKeys: { face, page: () => state.page, wall: viewOf, spots: spotsNow, press: (x: number, y: number) => pressAt(x, y, () => {}), tab: flipTab, list: turnList,
      
      /** Whether a key, a button or a stick is waited for by the page of the controls, and what it was. */
      asks: () => state.page === 'controls' && inUse() && document.activeElement === face ? controlsPages.asks(controlsNow()) : null, take: (device: Device, what: string | null) => { controlsPages.take(controlsNow(), device, what); sync() },
      reveal: (at: Spot) => wallNow()?.reveal(at), scroll: (tilt: number, seconds: number) => wallNow()?.stick(tilt, seconds) },
    refreshFamiliar() { if(state.page==='pose-studio'&&!familiar?.poseStudio.active)state.page='familiar'; if(state.page==='familiar'||state.page==='pose-studio'||state.page==='animate')sync() },
    connectCatEditor(controller:CatRoomEditor,available:()=>boolean) {catEditor={controller,available};sync()},
    refreshCatEditor(){if(!catEditor?.available()&&state.page==='cat-edit')catEditBack();if(state.page==='places'||state.page==='cat-edit')sync()},
    connectFamiliar(debbie: NonNullable<typeof familiar>, cat?: FamiliarControls) { familiar=debbie; familiarPage.connect({debbie,...(cat?{cat}:{})}); sync() },
    connectAr(controls: ArControls) { ar = controls; sync() },
    connectPowers(controls: PowersControls) { powers = controls; sync() },
    connectAccount(controls: AccountControls) { account = controls; sync() },
    /** A sheet of the page's lies on the face, under the tabs, or none does any more. A tab pressed meanwhile stays. */
    cover(which: 'account' | 'more' | null) {
      if (which) { sheet = which; if (state.page !== 'sheet') { underneath = state.page; state.page = 'sheet' } }
      // The account's own page is the headset's; back on the page there is the sheet.
      else if (state.page === 'sheet' || (state.page === 'account' && !immersed())) state.page = underneath ?? 'powers'
      else return
      sync()
    },
    connectSorter(controls: { available(): boolean; launch(): void }) { sorter = controls; sync() },
    connectGallery(controls: { inside(): boolean; go(): void; controls: GalleryTablet }) {
      gallery = controls
      controls.controls.onChange = () => { if (state.page === 'gallery-tablet' && inUse()) updateXR() }
      sync()
    },
    /** A stowed tablet comes up on the gallery's controls while in the gallery; they go back to the first tab on leaving. */
    galleryEntered(inside: boolean) {
      if (!inside && state.page === 'gallery-tablet') { state.page = 'powers'; sync() }
      else if (inside && !state.equipped) { gallery?.controls.open('home'); state.page = 'gallery-tablet'; sync() }
    },
    /** Into a music world, the tablet turns to what plays and how the place answers. It stays there on the way out: what plays goes on, and so do its keys. */
    worldEntered(inside: boolean) {
      if (!inside || !(state.page === 'powers' || state.page === 'places' || (immersed() && !state.equipped))) return
      state.page = 'library-player'
      sync()
    },
    /** Pointed at a screen: its controls, on the tablet, whether or not it was up. */
    showGalleryScreen(id: string) {
      if (!gallery) return
      if (immersed()) state.equip('tablet')
      state.page = 'gallery-tablet'
      gallery.controls.openScreen(id)
      sync()
    },
    /** Whether the gallery's controls are in hand now. */
    galleryOpen() { return inUse() && state.page === 'gallery-tablet' },
    connectArtCollections(load: (signal: AbortSignal) => Promise<ArtCollectionChoice[]>) { loadArtCollections = load },
    setArtRoom(revision: number) { if (artwork.setRoom(revision)) { closeArtwork(); sync() } },
    setObjects(ids: readonly string[]) {
      state.setObjects(ids)
      sync()
    },
    setSelected(id: string) {
      state.setSelected(id)
      sync()
    },
  }
}
