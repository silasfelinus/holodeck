import { DEFAULT_STARTER_PIECES, type StarterSlot } from '../../../packages/scene-protocol/starter-costume.ts'
import { PIN_KEYS, PIN_MIN, pinRect, type MaturePinKey } from './matureMedia'
import { isMeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog'
import type { MeshChoice, MeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog'
import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import { drawAvatarGeometry } from './avatarGeometryPreview.ts'
import { HEAD_LABELS, isAvatarAction, type AvatarWardrobe } from './avatarWardrobe'
import { drawAvatarWardrobe } from './avatarWardrobeView'
import { scrubFraction, TABLET_TIMELINE, timeLabel } from './mediaTransport'
import { DESKTOP_TABLET_BUTTONS, DESKTOP_TABLET_ENTRY, desktopKeyAt, desktopKeyboard, isDesktopTabletAction, monitorLabel, softKeyCommands } from './desktopLayout'
import type { DesktopTabletAction, SoftLayer, SoftModifier } from './desktopLayout'
import { STEAM_TABLET_BUTTONS, STEAM_TABLET_ENTRY, GAME_KEY_HELP, isSteamTabletAction, steamSlotRect } from './steamLayout'
import type { SteamTabletControls, VaultTabletControls } from './toolkitState'
import { GALLERY_EXIT, GALLERY_HEADER, drawGalleryTablet } from './galleryTabletView'
import type { GalleryTablet } from './galleryTablet'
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
import type { Ray, Scene, WebXRDefaultExperience, WebXRInputSource } from '@babylonjs/core'
import { characterCandidateLabel, characterActionEnabled, isCharacterTabletAction, Toolkit, tabletActionAt, isMusicTabletAction, TABLET_SCALE, GRIP_PLACEMENTS, pulseToolkitFeedback, TABLET_RETURN, isTabletReturn, MEDIA_SEARCH_ROWS, isMediaSearchAction, isLibraryTabletAction, TABLET_TABS, TAB_X, TAB_WIDTH, LIBRARY_REMOVE, LIBRARY_MODEL } from './toolkitState'
import type { Hand, DesktopTabletControls, CharacterTabletControls, MediaTabletControls, MusicTabletControls, MediaSearchKey, LibraryTabletControls, SkyTabletControls } from './toolkitState'
import { isSkyTabletAction, isFitTabletAction, fitTurn, FIT_ROW_Y, FIT_STEP_X, FIT_STEP_WIDTH } from './toolkitState'
import { FIT_AXES, FIT_STEPS, FitStore, fitLabel, fitQuaternion, nextHandSize, nextWalkSpeed, nextWalkStick, resetFit, turnFit } from './xrFit'
import type { FitTarget, XrFit } from './xrFit'
import { LOOKS, isLookId } from './visualLooks'
import type { LookId } from './visualLooks'
import { EquipmentPaletteChoice } from './equipmentPalette'
import type { EquipmentPalette } from './equipmentPalette'
import { XrArtCollectionPicker } from './xrArtCollectionPicker'
import { DEFAULT_STATION, STATION_STYLES, isStationStyle, nextStationStyle, stationLabel } from './mediaStationLayout'
import type { StationStyle } from './mediaStationLayout'
import type { ArtCollectionChoice } from './artCollectionState'
import type { MicState } from './micState'

// The same state and comfort control are available in desktop and XR.
// Private tool visuals are never serialized into the room snapshot.
export function createToolkit(canvas: HTMLCanvasElement, selectObject: (id: string) => void,
    applyLook: (id: LookId) => void) {
  const state = new Toolkit()
  const equipment = new EquipmentPaletteChoice()
  const equipmentSelect = document.querySelector<HTMLSelectElement>('#tool-equipment')!
  for (const choice of equipment.choices) equipmentSelect.add(new Option(choice.label, choice.id))
  let updateGloves: (palette: EquipmentPalette) => void = () => {}
  let characters: CharacterTabletControls | undefined
  let media: MediaTabletControls | undefined
  let music: MusicTabletControls | undefined
  let library: LibraryTabletControls | undefined
  let canReturn = () => false
  let returnToHolodeck = () => {}
  let meshControls: { list(signal: AbortSignal): Promise<MeshChoice[]>; place(choice: MeshChoice): Promise<string>; transform(objectId: string, action: MeshTransformAction): Promise<void> } | undefined
  let meshRoom = 0, meshIndex = 0, meshAuthorized = false, meshBusy = false
  let meshItems: MeshChoice[] = []
  let meshStatus = 'Approved runtime meshes'
  let meshAbort: AbortController | undefined
  let roomMeshes = new Set<string>()
  const hasSelectedMesh = () => roomMeshes.has(state.selectedObject)
  function setMeshRoom(revision: number, ids: readonly string[] = []) {
    roomMeshes = new Set(ids)
    if (revision === meshRoom) return
    meshRoom = revision
    meshAbort?.abort()
    meshAuthorized = false; meshBusy = false; meshItems = []; meshIndex = 0
    if (!revision) { if (state.page === 'assets' || state.page === 'asset-transform' || state.page === 'vault' || state.page === 'vault-search') state.page = 'objects'; updateXR(); return }
    void refreshMeshes()
  }
  async function refreshMeshes() {
    if (!meshRoom || !meshControls) return
    meshAbort?.abort()
    const request = new AbortController()
    meshAbort = request; meshBusy = true; meshStatus = 'Loading approved assets'; updateXR()
    try {
      const items = await meshControls.list(request.signal)
      if (request.signal.aborted) return
      meshAuthorized = true; meshItems = items; meshIndex = 0
      meshStatus = items.length ? 'Reviewed headset-ready models' : 'No approved runtime meshes yet'
    } catch {
      if (request.signal.aborted) return
      meshAuthorized = false; meshItems = []; meshStatus = 'Asset catalogue unavailable'
      if (state.page === 'assets' || state.page === 'vault' || state.page === 'vault-search') state.page = 'objects'
    } finally { if (!request.signal.aborted) { meshBusy = false; updateXR() } }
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
      state.page = 'objects'
      selectObject(id)
    } catch { if (meshRoom === revision) meshStatus = 'Placement refused; refresh assets' }
    finally { if (meshRoom === revision) meshBusy = false; updateXR() }
  }
  let wardrobe: AvatarWardrobe | undefined
  let sky: SkyTabletControls | undefined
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
  let sorter: { available(): boolean; launch(): void } | undefined
  // The Infinite Gallery (t-032): there and back, and its own pages of controls.
  let gallery: { inside(): boolean; go(): void; controls: GalleryTablet } | undefined
  let drawnGallery = false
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
  let updateXR = () => {}
  let loadArtCollections: ((signal: AbortSignal) => Promise<ArtCollectionChoice[]>) | undefined
  const artwork = new XrArtCollectionPicker(
    signal => loadArtCollections ? loadArtCollections(signal) : Promise.reject(Error('Artwork unavailable')),
    () => updateXR(),
  )
  function closeArtwork() {
    artwork.clear()
    if (state.page === 'artwork') state.page = 'comfort'
  }
  function sync() {
    if (state.page !== 'artwork' || state.equipped !== 'tablet') {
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
    const shell = MeshBuilder.CreateBox('tablet-shell', {
      width: 0.24, height: 0.17, depth: 0.014,
    }, scene)
    shell.parent = root
    shell.isPickable = false
    const body = new StandardMaterial('tablet-body', scene)
    body.diffuseColor = Color3.FromHexString('#263c58')
    shell.material = body
    const screen = MeshBuilder.CreatePlane('tablet-display', {
      width: 0.226, height: 0.156,
    }, scene)
    screen.parent = root
    screen.position.z = -0.008
    const texture = new DynamicTexture('tablet-interface', { width: 768, height: 512 }, scene, false)
    const display = new StandardMaterial('tablet-display-material', scene)
    display.diffuseTexture = texture
    display.emissiveColor = Color3.White()
    display.disableLighting = true
    screen.material = display
    const context = texture.getContext()
    let holder: WebXRInputSource | undefined
    let heldHand: Hand | undefined
    let mic: MicState | null = null
    const gripRotation = Quaternion.Identity()
    const desiredRotation = Quaternion.Identity()
    const parentInverse = Quaternion.Identity()
    const forward = Vector3.Zero()
    const right = Vector3.Zero()
    const up = Vector3.Zero()
    const screenAxis = Vector3.Zero()
    const planeNormal = new Vector3(0, 0, -1)
    let facingChecked = false
    const gripPoint = Vector3.Zero()
    const tabletInverse = Matrix.Identity()
    const tabletFit = Quaternion.Identity()
    root.rotationQuaternion = Quaternion.Identity()

    function drawMic(y: number) {
      if (!mic) return
      const labels: Record<MicState, string> = {
        off: 'Mic off · Join voice on the room panel',
        joining: 'Mic pending · Waiting for permission',
        muted: 'Mic muted · Hold right B to talk',
        live: 'Mic live · Release B to mute',
        unavailable: 'Mic unavailable · Check microphone',
      }
      context.fillStyle = mic === 'live' ? '#ffb1a8' : mic === 'unavailable' ? '#ffd287' : '#b5d9f5'
      context.font = 'bold 21px sans-serif'
      context.fillText(labels[mic], 32, y, 500)
    }
    let lastMediaState = ''
    let drawnHosting = false
    let drawnSorter = false
    let lastMusicState = ''
    let lastLibraryState = ''
    // Library pictures (photo thumbnails, posters, 3D model pictures) as loaded
    // images; a finished load redraws the page once. A few dozen at most.
    const libraryPictures = new Map<string, HTMLImageElement | 'failed'>()
    const libraryPicture = (url: string | undefined) => {
      if (!url) return undefined
      const known = libraryPictures.get(url)
      if (known) return known === 'failed' ? undefined : known.complete && known.naturalWidth ? known : undefined
      if (libraryPictures.size > 60) libraryPictures.delete(libraryPictures.keys().next().value!)
      const image = new Image()
      image.decoding = 'async'
      image.onload = () => { lastLibraryState = '' }
      image.onerror = () => { libraryPictures.set(url, 'failed') }
      image.src = url
      libraryPictures.set(url, image)
      return undefined
    }
    const fitPicture = (image: HTMLImageElement, x: number, y: number, size: number) => {
      const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight)
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale
      context.drawImage(image, x + (size - w) / 2, y + (size - h) / 2, w, h)
    }
    let lastReturn = false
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
        context.fillStyle = '#ffffff'
        context.font = 'bold ' + (label.length > 2 ? 22 : 30) + 'px sans-serif'
        const width = Math.min(rect.width - 8, context.measureText(label).width)
        context.fillText(label, rect.x + (rect.width - width) / 2, rect.y + rect.height / 2 + 10, rect.width - 8)
      }
      context.fillStyle = '#a6c5d8'
      context.font = '22px sans-serif'
      context.fillText(controls?.control ? 'Typing on the PC' : 'No control of the PC', 240, 43, 290)
      context.fillText('Shift, Ctrl and Alt apply to the next key · squeeze grip to stow', 32, 496, 704)
      texture.update()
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
      if (view?.available) {
        if (!view.rows.length) {
          context.fillStyle = '#ffffff'; context.font = '24px sans-serif'
          context.fillText(view.query ? 'No pack names match "' + view.query + '"' : 'Nothing here', 32, 240, 704)
        }
        view.rows.forEach((row, index) => {
          const rect = vaultRowRect(index)
          context.fillStyle = row.selected ? '#2f6f8f' : '#1d2c38'
          context.fillRect(rect.x, rect.y, rect.width, rect.height)
          context.fillStyle = '#ffffff'; context.font = 'bold 20px sans-serif'
          context.fillText(row.name, rect.x + 10, rect.y + 27, 400)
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
      canvas.dataset.xrTabletPage = state.page
      // Before any page that covers the header, or the frame loop would ask for this again every frame.
      drawnGallery = gallery?.inside() === true
      const button = (label: string, x: number, y: number, width: number, height: number, active = false, disabled = false) => {
        context.fillStyle = disabled ? '#293843' : active ? '#23796f' : '#28566a'
        context.fillRect(x, y, width, height)
        context.fillStyle = '#ffffff'
        context.font = 'bold 31px sans-serif'
        context.fillText(label, x + 20, y + height / 2 + 11, width - 40)
      }
      if (state.page === 'library-player') {
        const lib = library?.tabletSnapshot(), pin = lib?.pin
        if (pin) {
          lastLibraryState = JSON.stringify(lib)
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
          texture.update()
          return
        }
      }
      if (state.page === 'desktop-keys') { drawDesktopKeys(); return }
      context.fillStyle = '#102438'
      context.fillRect(0, 0, 768, 512)
      // The gallery's pages have the whole face to themselves, with one way out to the rest of the tablet.
      if (state.page === 'gallery-tablet') {
        lastReturn = canReturn()
        const view = gallery?.controls.view()
        lastGalleryState = gallery?.controls.signature() ?? ''
        button('Main tablet ▸', GALLERY_EXIT.x, GALLERY_EXIT.y, GALLERY_EXIT.width, GALLERY_EXIT.height)
        drawMic(93)
        if (view) {
          canvas.dataset.galleryTabletPage = view.page
          canvas.dataset.galleryTabletScreen = gallery?.controls.screen ?? 'none'
          drawGalleryTablet(context as unknown as CanvasRenderingContext2D, view)
        }
        texture.update()
        return
      }
      if (drawnGallery) button('Gallery ▸', GALLERY_HEADER.x, GALLERY_HEADER.y, GALLERY_HEADER.width, GALLERY_HEADER.height)
      else {
        context.fillStyle = '#65e6cf'
        context.font = 'bold 40px sans-serif'
        context.fillText('HOLODECK', 32, 58, 245)
      }
      lastReturn = canReturn()
      if (lastReturn) button('← Back to Holodeck', ...TABLET_RETURN, true)
      button('Desktop', DESKTOP_TABLET_ENTRY.x, DESKTOP_TABLET_ENTRY.y, DESKTOP_TABLET_ENTRY.width, DESKTOP_TABLET_ENTRY.height, state.page === 'desktop' || state.page === 'steam' || state.page === 'steam-search')
      drawMic(79)
      const mediaPage = state.page === 'media' || state.page === 'music' || state.page === 'media-host' || state.page === 'music-browse' || state.page === 'music-folders' || state.page === 'media-search' || state.page === 'music-playlists' || state.page === 'music-search' || state.page === 'music-name' || state.page === 'music-settings' || state.page === 'media-mix' || state.page === 'media-cinema' || state.page === 'media-slideshow' || state.page === 'media-3d'
      TABLET_TABS.forEach(([tab, label], index) => button(label, TAB_X(index), 85, TAB_WIDTH, 64, tab === 'library-player' ? mediaPage || state.page === tab : state.page === tab || (tab === 'comfort' && state.page === 'fit') || (tab === 'looks' && (state.page === 'sky' || state.page === 'sky-pulse'))))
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
      } else if (state.page === 'library') {
        const lib = library?.tabletSnapshot()
        lastLibraryState = JSON.stringify(lib ?? null)
        button('◀', 32, 158, 150, 50, false, !lib?.available || !lib.libraries)
        button('▶', 586, 158, 150, 50, false, !lib?.available || !lib.libraries)
        context.fillStyle = '#ffffff'
        context.font = 'bold 28px sans-serif'
        const heading = lib?.library ?? 'Join a private room'
        button(lib?.playing ? 'Now playing ▸' : 'Playback', 196, 160, 180, 42, false, !lib?.available)
        button('Style ▸', 392, 160, 180, 42)
        context.font = '21px sans-serif'
        context.fillText(heading, 32, 231, 250)
        context.fillStyle = '#a6c5d8'
        context.font = '21px sans-serif'
        context.fillText(lib?.path || lib?.status || '', 294, 231, 442)
        const glyph = { folder: '▸', image: '▢', video: '▶', audio: '♪', model: '◆' } as const
        const model = lib?.model
        if (model) {
          // A chosen 3D model: its picture, what it is, and where to put it.
          const { picture: box, back, place, remove } = LIBRARY_MODEL
          context.fillStyle = '#1c3a4a'
          context.fillRect(box.x, box.y, box.size, box.size)
          const image = libraryPicture(model.picture)
          if (image) fitPicture(image, box.x, box.y, box.size)
          else {
            context.fillStyle = '#a6c5d8'
            context.font = '21px sans-serif'
            context.fillText(model.drawing ? 'Drawing picture…' : model.picture ? 'Loading picture…' : 'No picture yet', box.x + 14, box.y + box.size / 2 + 7, box.size - 28)
          }
          context.fillStyle = '#ffffff'
          context.font = 'bold 27px sans-serif'
          context.fillText(model.label, 252, 276, 484)
          context.fillStyle = '#a6c5d8'
          context.font = '21px sans-serif'
          model.lines.forEach((line, index) => context.fillText(line, 252, 312 + index * 30, 484))
          context.fillStyle = '#ffd287'
          context.fillText(model.status || (model.shown ? 'In front of you. Only you can see it.' : 'Only you will see it.'), 252, 312 + model.lines.length * 30 + 12, 484)
          context.font = '25px sans-serif'
          button('Back', back.x, back.y, back.width, back.height)
          button(model.shown ? 'Move in front of me' : 'Place in front of me', place.x, place.y, place.width, place.height, true)
          button('Remove', remove.x, remove.y, remove.width, remove.height, false, !model.shown)
        }
        ;(model ? [] : lib?.rows ?? []).forEach((row, index) => {
          const y = 244 + index * 42
          context.fillStyle = row.kind === 'folder' ? '#24485b' : '#28566a'
          context.fillRect(32, y, 704, 38)
          context.fillStyle = '#ffffff'
          context.font = 'bold 25px sans-serif'
          const thumb = libraryPicture(row.picture)
          if (thumb) fitPicture(thumb, 36, y + 2, 34)
          context.fillText((thumb ? '' : glyph[row.kind] + '  ') + row.label, thumb ? 80 : 46, y + 28, (lib?.removable ? 470 : 540) - (thumb ? 34 : 0))
          context.fillStyle = '#a6c5d8'
          context.font = '19px sans-serif'
          const edge = lib?.removable ? LIBRARY_REMOVE.x - 10 : 726
          context.fillText(row.detail, edge - Math.min(140, context.measureText(row.detail).width), y + 26, 140)
          if (lib?.removable) {
            context.fillStyle = '#1c3a4a'
            context.fillRect(LIBRARY_REMOVE.x, y, LIBRARY_REMOVE.width, 38)
            context.fillStyle = '#ffd287'
            context.font = 'bold 24px sans-serif'
            context.fillText('×', LIBRARY_REMOVE.x + 21, y + 28)
          }
        })
        if (lib?.available && !lib.rows.length && !model) {
          context.fillStyle = '#a6c5d8'
          context.font = '23px sans-serif'
          context.fillText(lib.status || 'Nothing here yet', 32, 290, 704)
        }
        context.font = '25px sans-serif'
        if (!model) {
          button(lib?.top ? 'All libraries' : 'Up', 32, 456, 164, 44, false, !lib?.up)
          button('◀ Page', 212, 456, 164, 44, false, !lib || lib.page < 1)
          button('Page ▶', 392, 456, 164, 44, false, !lib || lib.page >= lib.pages - 1)
          button('Stop', 572, 456, 164, 44, false, !lib?.playing)
        }
      } else if (state.page === 'library-player') {
        const lib = library?.tabletSnapshot()
        const playing = lib?.transport
        lastLibraryState = JSON.stringify(lib ?? null)
        context.fillStyle = '#ffffff'
        context.font = 'bold 30px sans-serif'
        if (lib?.matureAvailable) {
          button(lib.matureEnabled ? 'Mature: on' : 'Mature: off', 32, 155, 344, 44, lib.matureEnabled)
          button(lib.pinLocked ? 'Remove PIN' : 'Set PIN', 392, 155, 344, 44)
        }
        context.font = 'bold 30px sans-serif'
        const video = playing?.kind === 'video'
        button('3D ▸', 572, 206, 164, 42, false, !video)
        context.fillText(lib?.playing || 'Nothing playing', 32, 234, 528)
        if (playing?.duration) {
          const { x, y, width, height } = TABLET_TIMELINE
          const fill = Math.min(1, playing.position / playing.duration) * width
          context.fillStyle = '#193949'; context.fillRect(x, y + height / 2 - 5, width, 10)
          context.fillStyle = '#83e5dc'; context.fillRect(x, y + height / 2 - 5, fill, 10)
          context.beginPath(); context.arc(x + fill, y + height / 2, 12, 0, Math.PI * 2); context.fill()
          context.font = '22px sans-serif'
          context.fillText(timeLabel(playing.position) + ' / ' + timeLabel(playing.duration), x, y - 2, width)
        }
        button(playing?.kind === 'video' ? '−15 seconds' : 'Previous', 32, 324, 224, 60, false, !playing?.previous)
        button(playing?.running ? 'Pause' : 'Play', 272, 324, 224, 60, false, !playing?.toggle)
        button(playing?.kind === 'video' ? '+15 seconds' : 'Next', 512, 324, 224, 60, false, !playing?.next)
        button('Room media ▸', 32, 404, 224, 56)
        button(lib?.shuffleLabel ?? 'Shuffle play', 272, 404, 224, 56, false, !lib?.shuffle)
        button(lib?.room && !lib.roomHost ? 'Leave viewing' : 'Stop', 512, 404, 224, 56, false, !lib?.playing)
        if (lib?.shuffleMatureAvailable) button(lib.shuffleMature ? 'Source: mature' : 'Source: music only', 32, 468, 344, 40, lib.shuffleMature)
        button(lib?.shuffleContinuous ? 'Auto-next: on' : 'Auto-next: off', 392, 468, 344, 40, lib?.shuffleContinuous, !lib?.available)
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
        button(fit.walk === 'off' ? 'Walk: off' : 'Walk: ' + fit.walk + ' stick', 32, 384, 230, 50, fit.walk !== 'off')
        button('Speed: ' + fit.speed, 272, 384, 230, 50, false, fit.walk === 'off')
        button('Hand size: ' + fit.handSize + '%', 512, 384, 224, 50)
        context.fillStyle = '#a6c5d8'
        context.font = '22px sans-serif'
        context.fillText((fitKept ? 'Saved on this headset as you go' : 'Could not save here; kept until you leave') +
          (fit.walk === 'off' ? ' · both sticks teleport' : ' · ' + (fit.walk === 'left' ? 'right' : 'left') + ' stick teleports and turns'), 32, 468, 704)
      } else if (state.page === 'comfort') {
        button('Snap turn: ' + state.snapAngle + '°', 32, 180, 344, 76)
        button('Fit and walking ▸', 392, 180, 344, 76)
        button('Tablet: ' + state.tabletSize, 32, 270, 344, 50, state.tabletSize === 'large')
        button('Haptics: ' + (state.haptics ? 'on' : 'off'), 392, 270, 344, 50, state.haptics)
        button('Hand: ' + state.hand, 32, 330, 344, 50)
        button('Grip: ' + state.gripPlacement, 392, 330, 344, 50)
        drawnSorter = sorter?.available() === true
        if (drawnSorter) button('Art Sorter ↗', 32, 400, artwork.available ? 344 : 704, 50)
        if (artwork.available) button('Artwork collections', drawnSorter ? 392 : 32, 400, drawnSorter ? 344 : 704, 50)
        button(drawnGallery ? 'Back to the hub' : 'Infinite Gallery ▸', 32, 458, 704, 46, drawnGallery)
      } else if (state.page === 'asset-transform') {
        context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'
        context.fillText(state.selectedObject || 'Select a room asset', 32, 185, 704)
        button('Rotate left', 32, 220, 344, 72, false, meshBusy || !hasSelectedMesh())
        button('Rotate right', 392, 220, 344, 72, false, meshBusy || !hasSelectedMesh())
        button('Smaller', 32, 315, 344, 72, false, meshBusy || !hasSelectedMesh())
        button('Larger', 392, 315, 344, 72, false, meshBusy || !hasSelectedMesh())
        button('← Objects', 32, 435, 704, 42)
      } else if (state.page === 'assets') {
        const item = meshItems[meshIndex]
        context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'
        context.fillText(meshStatus, 32, 177, 704)
        context.fillStyle = '#ffffff'; context.font = 'bold 30px sans-serif'
        context.fillText(item ? (meshIndex + 1) + ' / ' + meshItems.length + ' · ' + item.title : 'No asset selected', 32, 208, 704)
        button('Refresh assets', 32, 220, 344, 56, false, meshBusy)
        button('Unreal vault ▸', VAULT_TABLET_ENTRY.x, VAULT_TABLET_ENTRY.y, VAULT_TABLET_ENTRY.width, VAULT_TABLET_ENTRY.height, false, !vault)
        button('Previous', 32, 286, 344, 60, false, meshBusy || meshItems.length < 2)
        button('Next', 392, 286, 344, 60, false, meshBusy || meshItems.length < 2)
        button('Download & place', 32, 356, 704, 60, false, meshBusy || !item)
        button('← Objects', 32, 435, 704, 42)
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
        context.fillText('Local visual style · no room changes', 32, 185, 704)
        button(LOOKS.original.label, 32, 200, 344, 85, look === 'original')
        button(LOOKS.vivid.label, 392, 200, 344, 85, look === 'vivid')
        button(LOOKS.cinema.label, 32, 305, 344, 85, look === 'cinema')
        button(LOOKS.monochrome.label, 392, 305, 344, 85, look === 'monochrome')
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        button('Equipment: ' + equipment.current.label, 32, 400, 344, 42)
        button('Station: ' + stationLabel(station), 392, 400, 344, 42)
        button('My avatar ▸', 32, 452, 344, 38, false, !wardrobe)
        button('Sky and music ▸', 392, 452, 344, 38, false, !sky)
      } else if (state.page === 'avatar-wardrobe') {
        const view = wardrobe?.current()
        context.fillStyle = '#d8eadc'
        context.font = 'bold 27px sans-serif'
        context.fillText(view?.subject && view.subject !== 'me' ? 'Dressing ' + view.name + ' · everyone sees her saved look'
          : view?.mode === 'account' ? 'Your Kind Robots look' : view?.mode === 'browser' ? 'Your look · this browser only' : 'Connecting…', 32, 189, 704)
        if (view?.appearance) drawAvatarWardrobe(context as unknown as CanvasRenderingContext2D, view.appearance, 74, 202, 180)
        button('Next preset', 32, 393, 272, 52, false, !view?.ready)
        ;(['skin', 'hair', 'outfit', 'gloves'] as const).forEach((channel, i) => {
          const x = i % 2 === 0 ? 322 : 536, y = i < 2 ? 212 : 279
          button(channel[0]!.toUpperCase() + channel.slice(1), x, y, 196, 55, false, !view?.ready)
          if (view?.appearance) {
            context.fillStyle = view.appearance[channel]
            context.fillRect(x + 153, y + 18, 25, 20)
          }
        })
        context.fillStyle = '#a6c5d8'
        context.font = '20px sans-serif'
        context.fillText(view?.status || '', 322, 333, 410)
        button('Reload', 322, 348, 196, 48, false, !view || view.busy)
        button('Undo edits', 536, 348, 196, 48, false, !view?.canCancel)
        button(view?.subject && view.subject !== 'me' ? 'Save her look' : view?.mode === 'account' ? 'Save to account' : 'Save in this browser', 322, 409, 410, 48, false, !view?.canSave)
        if (view?.subject) {
          button('Clothes ▸', 322, 465, 196, 38, false, !view.ready)
          button('Head & face ▸', 536, 465, 196, 38, false, !view.ready)
        }
        // Only the owner, signed in, can switch to dressing Serendipity or Sabrina.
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
        button('Pulse with sound ▸', 392, 318, 344, 60, controls?.reacting, !on)
        context.fillStyle = '#a6c5d8'
        context.font = '24px sans-serif'
        context.fillText(controls?.status ?? '', 32, 424, 704)
        button('← Looks', 32, 452, 224, 48)
        button("Make this the room's sky", 272, 452, 464, 48, false, !controls?.canSave)
      } else if (state.page === 'sky-pulse') {
        const controls = sky?.snapshot()
        lastSkyState = JSON.stringify(controls ?? null)
        const on = controls?.enabled === true
        const mode = controls?.pulse === 'room' ? 'room setting (' + (controls.reacting ? 'on' : 'off') + ')' : controls?.pulse ?? 'off'
        button('Pulse with sound: ' + mode, 32, 170, 704, 60, controls?.reacting, !on)
        button('Weaker', 32, 244, 224, 60, false, !controls?.reacting)
        button('Stronger', 512, 244, 224, 60, false, !controls?.reacting)
        button('Music: ' + (controls?.followMusic ? 'follows' : 'ignored'), 32, 318, 344, 60, controls?.followMusic, !on)
        button('Films: ' + (controls?.followVideo ? 'follows' : 'ignored'), 392, 318, 344, 60, controls?.followVideo, !on)
        button('Earlier', 32, 392, 224, 48, false, !controls?.reacting)
        button('Later', 512, 392, 224, 48, false, !controls?.reacting)
        context.fillStyle = '#ffffff'
        context.font = 'bold 28px sans-serif'
        context.fillText('Strength: ' + (controls?.strength ?? ''), 272, 284, 224)
        context.fillText('Beat ' + (controls && controls.offsetMs > 0 ? '+' : '') + (controls?.offsetMs ?? 0) + ' ms', 272, 426, 224)
        context.fillStyle = '#a6c5d8'
        context.font = '22px sans-serif'
        context.fillText(controls?.listening ?? '', 272, 482, 464)
        button('← Sky', 32, 452, 224, 48)
      } else if (state.page === 'media') {
        const controls = media?.snapshot()
        lastMediaState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '26px sans-serif'
        context.fillText(controls?.status ?? 'Join a private room', 32, 185, 704)
        button('Join invitation', 32, 200, 344, 65, false, !controls?.join)
        button('Leave / end', 392, 200, 344, 65, false, !controls?.leave)
        button('Room play', 32, 280, 344, 65, false, !controls?.play)
        button('Room pause', 392, 280, 344, 65, false, !controls?.pause)
        button('Enable playback', 32, 360, 344, 65, false, !controls?.enable)
        button(controls?.muted ? 'Unmute' : 'Mute', 392, 360, 344, 65, false, !controls?.mute)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        button('Music', 32, 435, 164, 42)
        button('Room mix', 212, 435, 164, 42)
        button('Cinema', 392, 435, 164, 42)
        button('Browse / host', 572, 435, 164, 42)
      } else if (state.page === 'media-cinema') {
        const controls = media?.snapshot()
        lastMediaState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText('Local cinema · authorized room media', 32, 185, 704)
        button(controls?.cinema ? 'Hide cinema screen' : 'Show cinema screen', 32, 200, 344, 65, controls?.cinema, !controls?.['cinema-toggle'])
        button('Subtitles: ' + (controls?.subtitleLabel ?? 'Off'), 392, 200, 344, 65, (controls?.subtitleLabel ?? 'Off') !== 'Off', !controls?.subtitles)
        button('Fit: ' + (controls?.cinemaFit ?? 'contain'), 32, 280, 344, 65, false, !controls?.['cinema-fit'])
        button('Zoom: ' + (controls?.cinemaZoom ?? 1) + '×', 392, 280, 344, 65, false, !controls?.['cinema-zoom'])
        button('−15s', 32, 360, 344, 65, false, !controls?.['host-back'])
        button('+15s', 392, 360, 344, 65, false, !controls?.['host-forward'])
        button('← Shared media', 32, 435, 224, 42)
        button('Photo slideshow', 272, 435, 224, 42)
        button('3D video ▸', 512, 435, 224, 42, !!controls && controls.stereoLabel !== '2D (off)')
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
        button('← Cinema', 32, 435, 704, 42)
      } else if (state.page === 'media-slideshow') {
        const controls = media?.snapshot()
        lastMediaState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText(controls?.slideStatus ?? 'Choose private photos', 32, 185, 704)
        button('Previous photo', 32, 200, 344, 65, false, !controls?.['slide-previous'])
        button('Next photo', 392, 200, 344, 65, false, !controls?.['slide-next'])
        button(controls?.slideRunning ? 'Pause slideshow' : 'Start slideshow', 32, 280, 344, 65, controls?.slideRunning, !controls?.['slide-auto'])
        button('Interval: ' + (controls?.slideSeconds ?? 10) + 's', 392, 280, 344, 65, false, !controls?.['slide-interval'])
        button('← Cinema', 32, 435, 704, 42)
      } else if (state.page === 'media-mix') {
        const controls = media?.snapshot()
        lastMediaState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText('Room volume: ' + Math.round((controls?.volume ?? 0) * 100) + '%', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.ducked ? 'Voice active · room audio reduced' : 'Local room audio only', 32, 195, 704)
        button('Volume −10%', 32, 200, 344, 65, false, !controls?.['room-volume-down'])
        button('Volume +10%', 392, 200, 344, 65, false, !controls?.['room-volume-up'])
        button('Voice ducking: ' + (controls?.ducking ? 'on' : 'off'), 32, 280, 344, 65, controls?.ducking, !controls?.['room-duck'])
        button(controls?.muted ? 'Unmute' : 'Mute', 392, 280, 344, 65, false, !controls?.mute)
        button('Spatial: ' + (controls?.spatial ? 'on' : 'off') + ' · ' + (controls?.spatialStatus ?? ''), 32, 360, 704, 65, controls?.spatial, !controls?.['room-spatial'])
        button('← Shared media', 32, 435, 704, 42)
      } else if (state.page === 'media-search' || state.page === 'music-search' || state.page === 'music-name') {
        const controls = media?.snapshot()
        const personal = music?.snapshot()
        const isName = state.page === 'music-name'
        const isMusic = state.page !== 'media-search'
        if (isMusic) lastMusicState = JSON.stringify(personal ?? null)
        else lastMediaState = JSON.stringify(controls ?? null)
        const disabled = isMusic ? !(isName ? personal?.['playlist-name'] : personal?.['music-search-start']) : !controls?.['host-search']
        context.fillStyle = '#a6c5d8'
        context.font = '23px sans-serif'
        context.fillText(disabled ? 'Text entry unavailable' : (isMusic ? isName ? personal?.nameDraft : personal?.searchDraft : controls?.searchDraft) || (isName ? 'Name your playlist' : 'Type a media name'), 32, 185, 510)
        button('← Browse', 560, 158, 176, 42)
        MEDIA_SEARCH_ROWS.forEach((row, y) => Array.from(row).forEach((char, x) =>
          button(char, 32 + 71 * x, 210 + 52 * y, 65, 46, false, disabled)))
        button('Space', 32, 422, 168, 50, false, disabled)
        button('Backspace', 208, 422, 168, 50, false, disabled)
        button('Clear', 384, 422, 168, 50, false, disabled)
        button(isName ? 'Save' : 'Search', 560, 422, 176, 50, false, disabled || (isName && !personal?.nameDraft.trim()))
      } else if (state.page === 'media-host') {
        const controls = media?.snapshot()
        lastMediaState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText(controls?.selection || 'Select an authorized item', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.status ?? 'Join a private room', 32, 195, 704)
        drawnHosting = controls?.hosting === true
        if (drawnHosting) {
          button('Refresh eligible hosts', 32, 200, 344, 54, false, !controls?.['host-refresh'])
          button('Next eligible member', 392, 200, 344, 54, false, !controls?.['host-target-next'])
          button('Transfer to selected member', 32, 260, 704, 54, false, !controls?.['host-transfer'])
          context.fillStyle = '#a6c5d8'
          context.font = '26px sans-serif'
          context.fillText(controls?.target || 'Choose an eligible member', 32, 355, 704)
        } else {
          button(controls?.library || 'Library', 32, 200, 344, 54, false, !controls?.['host-library'])
          button(controls?.kind || 'Media type', 392, 200, 344, 54, false, !controls?.['host-kind'])
          button('Previous item', 32, 260, 344, 54, false, !controls?.['host-previous'])
          button('Next item', 392, 260, 344, 54, false, !controls?.['host-next'])
          button('Host selected', 32, 320, 224, 54, false, !controls?.['host-create'])
          button('View privately', 272, 320, 224, 54, false, !controls?.['private-view'])
          button('More items', 512, 320, 224, 54, false, !controls?.['host-more'])
        }
        if (drawnHosting) {
          button('Room −15s', 32, 380, 344, 54, false, !controls?.['host-back'])
          button('Room +15s', 392, 380, 344, 54, false, !controls?.['host-forward'])
        } else button('Search media', 32, 380, 704, 54, false, !controls?.['host-search'])
        button('← Shared media', 32, 442, 704, 35)
      } else if (state.page === 'music') {
        const controls = music?.snapshot()
        lastMusicState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '26px sans-serif'
        context.fillText(controls?.title ?? 'Private music unavailable', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.status ?? 'Join a private room', 32, 195, 704)
        button('Previous', 32, 200, 344, 65, false, !controls?.['music-previous'])
        button('Next', 392, 200, 344, 65, false, !controls?.['music-next'])
        button(controls?.compatibleRetry ? 'Try compatible audio' : controls?.paused === false ? 'Pause' : 'Play', 32, 280, 344, 65, false, !controls?.['music-play'])
        button(controls?.muted ? 'Unmute' : 'Mute', 392, 280, 344, 65, false, !controls?.['music-mute'])
        button('Back 15s', 32, 360, 344, 65, false, !controls?.['music-back'])
        button('Forward 15s', 392, 360, 344, 65, false, !controls?.['music-forward'])
        button('← Shared media', 32, 435, 224, 42)
        button('Settings', 272, 435, 224, 42)
        button('Browse music', 512, 435, 224, 42)
      } else if (state.page === 'music-settings') {
        const controls = music?.snapshot()
        lastMusicState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText('Volume: ' + Math.round((controls?.volume ?? 0) * 100) + '%', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.preferenceStatus || 'Join a private room', 32, 195, 704)
        button('Volume −10%', 32, 200, 344, 65, false, !controls?.['music-volume-down'])
        button('Volume +10%', 392, 200, 344, 65, false, !controls?.['music-volume-up'])
        button('Shuffle: ' + (controls?.shuffled ? 'on' : 'off'), 32, 280, 344, 65, controls?.shuffled, !controls?.['music-shuffle'])
        button('Repeat: ' + (controls?.repeat ?? 'off'), 392, 280, 344, 65, false, !controls?.['music-repeat'])
        button('Load account settings', 32, 360, 344, 65, false, !controls?.['music-settings-load'])
        button('Save account settings', 392, 360, 344, 65, false, !controls?.['music-settings-save'])
        button('← Player', 32, 435, 344, 42)
        button(controls?.muted ? 'Unmute' : 'Mute', 392, 435, 344, 42, controls?.muted, !controls?.['music-mute'])
      } else if (state.page === 'music-playlists') {
        const controls = music?.snapshot()
        lastMusicState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '25px sans-serif'
        context.fillText(controls?.playlist || 'Saved playlists', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.playlistStatus || 'Join a private room', 32, 195, 704)
        button('Next playlist', 32, 200, 344, 65, false, !controls?.['playlist-next'])
        button('Refresh', 392, 200, 344, 65, false, !controls?.['playlist-refresh'])
        button('Load queue', 32, 280, 344, 65, false, !controls?.['playlist-load'])
        button('Replace selected', 392, 280, 344, 65, false, !controls?.['playlist-replace'])
        button('Name & save queue (' + (controls?.queueCount ?? 0) + ')', 32, 360, 704, 65, false, !controls?.['playlist-name'])
        button('← Tracks', 32, 435, 704, 42)
      } else if (state.page === 'music-browse' || state.page === 'music-folders') {
        const controls = music?.snapshot()
        lastMusicState = JSON.stringify(controls ?? null)
        context.fillStyle = '#a6c5d8'
        context.font = '26px sans-serif'
        context.fillText(state.page === 'music-browse' ? controls?.track || 'No tracks' : controls?.folder || 'All folders', 32, 173, 704)
        context.font = '20px sans-serif'
        context.fillText(controls?.status ?? 'Join a private room', 32, 195, 704)
        if (state.page === 'music-browse') {
          button('Previous track', 32, 200, 344, 65, false, !controls?.['music-track-prev'])
          button('Next track', 392, 200, 344, 65, false, !controls?.['music-track-next'])
          button('Queue (' + (controls?.queueCount ?? 0) + ')', 32, 280, 344, 65, false, !controls?.['music-queue-track'])
          button('Play selected', 392, 280, 344, 65, false, !controls?.['music-start-track'])
          button('More tracks', 32, 360, 344, 65, false, !controls?.['music-more-tracks'])
          button('Libraries / groups', 392, 360, 344, 65)
          button('← Player', 32, 435, 224, 42)
          button('Search', 272, 435, 224, 42, false, !controls?.['music-search-start'])
          button('Playlists', 512, 435, 224, 42)
        } else {
          button(controls?.library || 'Library', 32, 200, 344, 65, false, !controls?.['music-library'])
          const grouping = controls?.grouping ?? 'folder'
          const groupLabel = grouping === 'album' ? 'album' : grouping === 'artist' ? 'artist' : 'folder'
          button('Next ' + groupLabel, 392, 200, 344, 65, false, !controls?.['music-folder'])
          button('Open folder', 32, 280, 344, 65, false, !controls?.['music-open-folder'])
          button('Up a folder', 392, 280, 344, 65, false, !controls?.['music-up-folder'])
          button('More ' + groupLabel + 's', 32, 360, 344, 65, false, !controls?.['music-more-folders'])
          button('Browse: ' + groupLabel + 's', 392, 360, 344, 65, false, !controls?.['music-grouping'])
          button('← Tracks', 32, 435, 704, 42)
        }
      } else {
        context.fillStyle = '#a6c5d8'
        context.font = '28px sans-serif'
        const controls = characters?.snapshot()
        context.fillText(controls?.status || (state.candidate ? 'Object ' + state.candidateNumber + ' / ' + state.objectCount : 'No movable objects in this room'), 32, 193, meshAuthorized ? 465 : 704)
        if (meshAuthorized) button('Assets', 510, 155, 226, 50)
        context.fillStyle = '#ffffff'
        context.font = 'bold 40px sans-serif'
        context.fillText(characterCandidateLabel(state.candidate, state.selectedObject, controls), 32, 248, 704)
        button('Previous', 32, 275, 344, 68)
        button('Next', 392, 275, 344, 68)
        button('Select', 32, 356, 344, 68, !!state.candidate && state.candidate === state.selectedObject)
        button('Clear', 392, 356, 344, 68)
        if (meshAuthorized && hasSelectedMesh()) button('Transform asset', 32, 435, 704, 42)
        else {
        button(controls?.walking ? 'Walk: on' : 'Walk: off', 32, 435, 224, 42, !!controls?.walking, !characterActionEnabled('character-walk', controls))
        button('Follow me', 272, 435, 224, 42, false, !characterActionEnabled('character-follow', controls))
        button('Stop', 512, 435, 224, 42, false, !characterActionEnabled('character-stop', controls))
        }
      }
      context.fillStyle = '#a6c5d8'
      context.font = '25px sans-serif'
      context.fillText('Same grip: stow · Other grip near tablet: pass', 32, 505, 704)
      texture.update()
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
    }
    function stow() {
      state.stow()
      heldHand = undefined
      closeArtwork()
      hide()
    }

    updateXR = () => {
      const palette = equipment.current.palette
      body.diffuseColor = Color3.FromHexString(palette.base)
      canvas.dataset.xrEquipmentShell = body.diffuseColor.toHexString().toLowerCase()
      root.scaling.setAll(TABLET_SCALE[state.tabletSize])
      Quaternion.FromArrayToRef(fitQuaternion(fit.tablet), 0, tabletFit)
      root.position.set(...GRIP_PLACEMENTS[state.gripPlacement])
      canvas.dataset.xrGripOffset = root.position.asArray().join(',')
      if (xr.teleportation) xr.teleportation.rotationAngle = state.snapAngle * Math.PI / 180
      if (!state.equipped) { heldHand = undefined; hide() }
      draw()
    }
    sync()

    const manager = xr.baseExperience.sessionManager
    const frameObserver = manager.onXRFrameObservable.add(frame => {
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
      root.computeWorldMatrix(true)
      xr.baseExperience.camera.globalPosition.subtractToRef(root.getAbsolutePosition(), forward)
      if (forward.lengthSquared() > 0.001 && Math.abs(forward.normalize().y) < 0.98) {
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
      if (state.page === 'comfort' && drawnSorter !== (sorter?.available() === true)) draw()
      if (drawnGallery !== (gallery?.inside() === true) && state.page !== 'desktop-keys') draw()
      if (state.page === 'gallery-tablet' && performance.now() - galleryCheck > 250) {
        galleryCheck = performance.now()
        if (lastGalleryState !== (gallery?.controls.signature() ?? '')) draw()
      }
      if ((state.page === 'sky' || state.page === 'sky-pulse') && lastSkyState !== JSON.stringify(sky?.snapshot() ?? null)) draw()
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
      // The library listing can be long; compare it a few times a second, not every frame.
      if ((state.page === 'library' || state.page === 'library-player') && performance.now() - libraryCheck > 250) {
        libraryCheck = performance.now()
        if (lastLibraryState !== JSON.stringify(library?.tabletSnapshot() ?? null)) draw()
      }
      if ((state.page === 'media' || state.page === 'media-host' || state.page === 'media-search' || state.page === 'media-mix' || state.page === 'media-cinema' || state.page === 'media-slideshow' || state.page === 'media-3d') && lastMediaState !== JSON.stringify(media?.snapshot() ?? null)) draw()
      if ((state.page === 'music' || state.page === 'music-browse' || state.page === 'music-folders' || state.page === 'music-playlists' || state.page === 'music-search' || state.page === 'music-name' || state.page === 'music-settings') &&
          lastMusicState !== JSON.stringify(music?.snapshot() ?? null)) draw()
    })
    const removed = xr.input.onControllerRemovedObservable.add(controller => {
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
        if (!state.equipped) {
          if (hand !== state.hand) return
          state.grip()
        } else if (hand === (heldHand ?? state.hand)) {
          stow()
        } else {
          const other = xr.input.controllers.find(input => input.inputSource === source)
          if (!other?.grip || !holder || !root.isEnabled()) return
          try {
            if (!event.frame.getPose(source.gripSpace, manager.referenceSpace)) return
          } catch { return }
          other.grip.computeWorldMatrix(true)
          root.computeWorldMatrix(true).invertToRef(tabletInverse)
          Vector3.TransformCoordinatesToRef(other.grip.getAbsolutePosition(), tabletInverse, gripPoint)
          // Near the face/edge of the physical shell, not a ray across the room.
          // Local coordinates keep this aligned with the large comfort preset.
          if (Math.abs(gripPoint.x) > 0.19 || Math.abs(gripPoint.y) > 0.16 ||
              Math.abs(gripPoint.z) > 0.09) return
          heldHand = hand
          facingChecked = false
          holder = other
          root.parent = other.grip
        }
        sync()
        void pulseToolkitFeedback(state.haptics, source.gamepad)
      }
      session.addEventListener('squeezestart', squeeze)
      session.addEventListener('end', () => {
        session.removeEventListener('squeezestart', squeeze)
        stow()
      }, { once: true })
    })
    scene.onDisposeObservable.addOnce(() => {
      manager.onXRFrameObservable.remove(frameObserver)
      manager.onXRSessionInit.remove(sessionObserver)
      xr.input.onControllerRemovedObservable.remove(removed)
      xr.baseExperience.onStateChangedObservable.remove(stateObserver)
      updateXR = () => {}
      stow()
      delete canvas.dataset.xrGripOffset
      delete canvas.dataset.xrMic
      root.dispose()
      texture.dispose()
      display.dispose()
      body.dispose()
    })

    // Consume tablet hits before room-object placement. The holding
    // controller cannot activate its own tablet by pointing through it.
    return {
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
      /** Whether this controller is the hand holding the tablet right now. */
      holding(controller: WebXRInputSource) { return !!holder && root.isEnabled() && controller === holder },
      select(controller: WebXRInputSource, ray: Ray) {
        if (!holder || !root.isEnabled() || controller === holder) return false
        const hit = scene.pickWithRay(ray, mesh => mesh === screen)
        if (!hit?.hit) return false
        const uv = hit.getTextureCoordinates()
        const x = uv ? uv.x * 768 : -1
        const y = uv ? (1 - uv.y) * 512 : -1
        if (state.page === 'desktop-keys') {
          // The keyboard covers the whole tablet face, header included.
          const key = desktopKeyAt(softLayer, x, y)
          if (key?.kind === 'back') { state.page = 'desktop'; armed = new Set() }
          else if (key?.kind === 'layer') softLayer = softLayer === 'letters' ? 'symbols' : 'letters'
          else if (key && desktop?.snapshot().control) {
            const result = softKeyCommands(key, armed, desktop.pointer())
            armed = result.armed
            for (const command of result.commands) desktop.send(command)
            void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad)
          }
          sync()
          return true
        }
        if (state.page === 'gallery-tablet') {
          const { x: left, y: top, width, height } = GALLERY_EXIT
          if (x >= left && x < left + width && y >= top && y < top + height) state.page = 'library-player'
          else if (gallery?.controls.press(x, y)) void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad)
          sync()
          return true
        }
        if (gallery?.inside() && x >= GALLERY_HEADER.x && x < GALLERY_HEADER.x + GALLERY_HEADER.width && y >= GALLERY_HEADER.y && y < GALLERY_HEADER.y + GALLERY_HEADER.height &&
            !(state.page === 'library-player' && library?.tabletSnapshot().pin)) {
          gallery.controls.open('home')
          state.page = 'gallery-tablet'
          sync()
          return true
        }
        if (state.page === 'library-player' && library?.tabletSnapshot().pin) {
          let key: MaturePinKey | undefined = x >= 572 && x < 736 && y >= 401 && y < 476 ? 'cancel' : undefined
          PIN_KEYS.forEach((value, i) => {
            const [left, top, width, height] = pinRect(i)
            if (x >= left && x < left + width && y >= top && y < top + height) key = value
          })
          if (key) library.tabletActivate(`lib-pin-key-${key}`)
          sync()
          return true
        }
        if (isTabletReturn(x, y) && canReturn()) {
          returnToHolodeck()
          state.page = 'library-player'
          sync()
          return true
        }
        if (state.page === 'library-player') {
          const fraction = scrubFraction(x, y, TABLET_TIMELINE)
          if (fraction !== undefined) { library?.seekFraction(fraction); sync(); return true }
        }
        const action = uv ? tabletActionAt(state.page, uv.x * 768, (1 - uv.y) * 512, drawnHosting, drawnSorter, artwork.available, meshAuthorized, hasSelectedMesh(), state.page === 'library' && library?.tabletSnapshot().removable === true, state.page === 'library' && !!library?.tabletSnapshot().model) : null
        if (action === 'asset-transform') {
          if (meshAuthorized && hasSelectedMesh()) state.page = action
        } else if (isMeshTransformAction(action)) void transformSelectedMesh(action)
        else if (action === 'assets') {
          if (meshAuthorized) { state.page = 'assets'; void refreshMeshes() }
        } else if (action === 'asset-refresh') void refreshMeshes()
        else if (action === 'asset-prev' || action === 'asset-next') {
          if (!meshBusy && meshItems.length) meshIndex = (meshIndex + meshItems.length + (action === 'asset-prev' ? -1 : 1)) % meshItems.length
        } else if (action === 'asset-place') void placeMesh()
        else if (action === 'artwork') {
          if (artwork.available) state.page = 'artwork'
        } else if (action === 'art-refresh') {
          void artwork.refresh()
        } else if (action === 'art-previous') artwork.browse(-1)
        else if (action === 'art-next') artwork.browse(1)
        else if (action === 'art-select') artwork.select()
        else if (action === 'art-clear') artwork.deselect()
        else if (action === 'media-search') {
          if (media?.snapshot()['host-search']) { media.activate('host-search'); state.page = action }
        } else if (action === 'music-search' || action === 'music-name') {
          const start = action === 'music-search' ? 'music-search-start' : 'playlist-name'
          if (music?.snapshot()[start]) { music.activate(start); state.page = action }
        } else if (isMediaSearchAction(action)) {
          if (state.page === 'music-search' || state.page === 'music-name') {
            const mode = state.page === 'music-name' ? 'name' : 'search'
            if (music?.snapshot()[mode === 'name' ? 'playlist-name' : 'music-search-start'] &&
                !(mode === 'name' && action === 'search-submit' && !music.snapshot().nameDraft.trim())) {
              music.editText(mode, action.slice(7) as MediaSearchKey)
              if (action === 'search-submit') state.page = mode === 'name' ? 'music-playlists' : 'music-browse'
            }
          } else if (state.page === 'media-search' && media?.snapshot()['host-search']) {
            media.editSearch(action.slice(7) as MediaSearchKey)
            if (action === 'search-submit') state.page = 'media-host'
          } else if (state.page === 'vault-search' && vault?.snapshot().available) {
            vault.editSearch(action.slice(7) as MediaSearchKey)
            if (action === 'search-submit') state.page = 'vault'
          } else if (state.page === 'steam-search' && steam?.snapshot().available) {
            steam.editSearch(action.slice(7) as MediaSearchKey)
            if (action === 'search-submit') state.page = 'steam'
          }
        } else if (action === 'avatar-wardrobe') {
          if (wardrobe) { state.page = action; wardrobe.open() }
        } else if (action === 'avatar-pieces' || action === 'avatar-head') {
          if (wardrobe) state.page = action
        } else if (isAvatarAction(action)) {
          wardrobe?.activate(action)
        } else if (action === 'vault') {
          if (vault && meshAuthorized) { state.page = 'vault'; vault.open() }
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
        } else if (action === 'desktop' || action === 'desktop-keys' || action === 'comfort' || action === 'objects' || action === 'media' || action === 'library' || action === 'library-player' || action === 'looks' || action === 'fit' || action === 'sky' || action === 'sky-pulse' || action === 'music' || action === 'media-host' || action === 'music-browse' || action === 'music-folders' || action === 'music-playlists' || action === 'music-settings' || action === 'media-mix' || action === 'media-cinema' || action === 'media-slideshow' || action === 'media-3d') state.page = action
        else if (isLookId(action)) look = action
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
          else if (fit.walk !== 'off') changeFit({ ...fit, speed: nextWalkSpeed(fit.speed) })
          // A turned tablet re-reports whether it still faces the viewer.
          facingChecked = false
        }
        else if (action === 'snap') state.cycleSnap()
        else if (action === 'tablet-size') state.cycleTabletSize()
        else if (action === 'haptics') state.toggleHaptics()
        else if (action === 'grip-placement') state.cycleGripPlacement()
        else if (action === 'tablet-hand') state.setHand(state.hand === 'left' ? 'right' : 'left')
        else if (action === 'previous') state.browse(-1)
        else if (action === 'next') state.browse(1)
        else if (action === 'choose') { if (state.candidate) selectObject(state.candidate) }
        else if (action === 'clear') selectObject('')
        else if (isCharacterTabletAction(action)) {
          if (characterActionEnabled(action, characters?.snapshot())) characters?.activate(action)
        }
        else if (action === 'art-sorter') { if (sorter?.available()) sorter.launch() }
        else if (action === 'gallery') gallery?.go()
        else if (isMusicTabletAction(action)) music?.activate(action)
        else if (action) media?.activate(action)
        sync()
        if (action === 'snap' || action === 'tablet-size' || action === 'haptics' || action === 'tablet-hand' || action === 'grip-placement' || isFitTabletAction(action)) {
          void pulseToolkitFeedback(state.haptics, controller.inputSource.gamepad)
        }
        // Even a blank part of the tablet consumes the click; never place
        // an object through a private panel into the shared scene.
        return true
      },
    }
  }

  return {
    attach,
    connectEquipmentGloves(apply: (palette: EquipmentPalette) => void) { updateGloves = apply; sync() },
    /** This headset's saved fit and walking choice now, and every later change. */
    connectFit(apply: (value: XrFit) => void) { applyFit = apply; sync(); return fit },
    fit: () => fit,
    /** The saved media station style now, and every later change. */
    connectStation(apply: (style: StationStyle) => void) { applyStation = apply; sync(); return station },
    reset() { state.stow(); state.page = 'library-player'; sync() },
    connectReturn(available: () => boolean, exit: () => void) { canReturn = available; returnToHolodeck = exit; sync() },
    connectCharacters(controls: CharacterTabletControls) { characters = controls; updateXR() },
    refreshCharacters() { if (state.page === 'objects' && state.equipped === 'tablet') updateXR() },
    connectMedia(controls: MediaTabletControls) { media = controls; sync() },
    connectMusic(controls: MusicTabletControls) { music = controls; sync() },
    connectMeshes(controls: NonNullable<typeof meshControls>) { meshControls = controls; if (meshRoom) void refreshMeshes() },
    setMeshRoom,
    connectWardrobe(value: AvatarWardrobe) {
      wardrobe = value
      let worn = value.wornGloves()
      value.listen(() => {
        const next = value.wornGloves()
        if (next !== worn) { worn = next; sync() }
        else if ((state.page === 'avatar-wardrobe' || state.page === 'avatar-pieces' || state.page === 'avatar-head') && state.equipped === 'tablet') updateXR()
      })
    },
    connectLibrary(controls: LibraryTabletControls) { library = controls; sync() },
    connectSky(controls: SkyTabletControls) { sky = controls; sync() },
    showLibrary() { state.page = 'library'; sync() },
    connectDesktop(controls: DesktopTabletControls) { desktop = controls; sync() },
    refreshDesktop() { if ((state.page === 'desktop' || state.page === 'desktop-keys') && state.equipped === 'tablet') updateXR() },
    connectSteam(controls: SteamTabletControls) { steam = controls; sync() },
    connectVault(controls: VaultTabletControls) { vault = controls; sync() },
    /** Whether the Steam shelf is open on the tablet now. */
    steamOpen() { return state.equipped === 'tablet' && (state.page === 'steam' || state.page === 'steam-search') },
    connectSorter(controls: { available(): boolean; launch(): void }) { sorter = controls; sync() },
    connectGallery(controls: { inside(): boolean; go(): void; controls: GalleryTablet }) {
      gallery = controls
      controls.controls.onChange = () => { if (state.page === 'gallery-tablet' && state.equipped === 'tablet') updateXR() }
      sync()
    },
    /** A stowed tablet comes up on the gallery's controls while in the gallery; they go back to Playback on leaving. */
    galleryEntered(inside: boolean) {
      if (!inside && state.page === 'gallery-tablet') { state.page = 'library-player'; sync() }
      else if (inside && !state.equipped) { gallery?.controls.open('home'); state.page = 'gallery-tablet' }
    },
    /** Pointed at a screen: its controls, on the tablet, whether or not it was up. */
    showGalleryScreen(id: string) {
      if (!gallery) return
      state.equip('tablet')
      state.page = 'gallery-tablet'
      gallery.controls.openScreen(id)
      sync()
    },
    /** Whether the gallery's controls are in hand now. */
    galleryOpen() { return state.equipped === 'tablet' && state.page === 'gallery-tablet' },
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
