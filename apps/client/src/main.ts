import { FlapCycle, wingLift, wingWorld } from './butterflyWings'
import { ButterflyWingVisual } from './butterflyWingVisual'
import { SoundscapeJet, SoundscapeJump, flightClimb, flightVector, jetClimb, jetNozzle, soundscapePace, soundscapeZone } from './soundscapePowers'
import type { FlightVector } from './soundscapePowers'
import { isModernQuest } from '../../../packages/abyssal/detail.ts'
import { boxWorld } from '../../../packages/toys/world.ts'
import { ToyBox } from './toyBox'
import type { ToyHand } from './toyBox'
import { hearSong } from './toySong'
import { MeshWorld } from './toyWorlds'
import { WalkingCamera } from './walkingCamera'
import { blink, floorUnder, lookByTouch } from './flatCamera'
import { lockDesktopLook } from './desktopLook'
import { HERE, placeGroups } from './placesList'
import { createPlacesPanel } from './placesPanel'
import { MUSIC_WORLDS } from './placesList'
import { CONSTELLATION_GARDEN, studioArrival } from '../../../packages/resonance/studioWorld.ts'
import { buildStudioWorld } from './studioWorld'
import { PlacePictures } from './placePictures'
import { Wayfinder } from './guideBoard'
import { createSidePanels } from './sidePanels'
import { PageLayout } from './pageLayout'
import { breakALegTarget, rememberFlatGameReturn, takeFlatGameReturn } from './flatGame'
import type { AccountState } from './tabletCorner'
import { ARRIVED, Friends, paintArrived } from './friends'
import { GuestDoor } from './guestDoor'
import type { Entry } from './guestDoor'
import { BuiltCast } from './builtCast'
import { CastTablet } from './castTablet'
import { GuestbookTablet } from './guestbookTablet'
import { GuestbookPanel } from './guestbookPanel'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import type { AssetContainer } from '@babylonjs/core'
import { parseBuiltReference } from '../../../packages/scene-protocol/built-character'
import { parseMeshReference } from '../../../packages/scene-protocol/mesh-catalog'
import { AvatarWardrobe } from './avatarWardrobe'
import { wireAvatarWardrobe } from './avatarWardrobeView'
import { CompanionFigures } from './companionFigures'
import { mountSistersDance } from './sistersDance'
import { ResidentDjs } from './residentDjs'
import { CompanionTalk } from './companionTalk'
import { createCompanionTalkCard } from './companionTalkCard'
import { CompanionEars } from './companionEars'
import { CompanionVoice } from './companionVoice'
import { WhisperWords } from './whisperWords'
import { VoiceRecorder } from './voiceRecorder'
import { Messages } from './messages'
import { tabletCamera } from './tabletCamera'
import { MessageFaces } from './messageFaces'
import { COMPANION_DEFAULTS } from '../../../packages/scene-protocol/companion-appearance'
import { createHubWardrobeMirror } from './hubWardrobeMirror'
import { previewTorso, peerRigPose } from './playerBodyPreview'
import { buildRigBody, lookHead, RIG_EYES } from './rigBody'
import type { RigBody } from './rigBody'
import {
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  DynamicTexture,
  MeshBuilder,
  PointLight,
  PointerEventTypes,
  Ray,
  Quaternion,
  Matrix,
  Scene,
  StandardMaterial,
  Vector3,
  WebXRFeatureName,
  WebXRSessionManager,
  WebXRState,
} from '@babylonjs/core'
import type { AbstractMesh, Node } from '@babylonjs/core'
import { chatText } from '../../../packages/scene-protocol/chat'
import type { ChatMessage } from '../../../packages/scene-protocol/chat'
import { RoomConnection, serviceOrigin } from './roomConnection'
import { defaultEndpoint, forgetSession, googleSignInUrl, readReturnedSession, LoginError, loginWithPassword, pickRoom, rememberSession, rememberedSession, roomsForSignIn, sessionRefused, rememberJoin, rememberedRoom, requestKindRobotsSession, SignInError } from './krSignIn'
import type { RoomChoice } from './krSignIn'
import { ManifestationPanel } from './manifestationPanel'
import { AR_LAYER, arIntent, hasPassthrough, isActiveAR, type ArButtonState } from './arControl.ts'
import { ArEffects } from './arEffects.ts'
import { ArPracticeTargets } from './arPracticeTargets.ts'
import { ArVirtualWalls } from './arVirtualWalls.ts'
import { ArGymSetup } from './arGymSetup.ts'
import { ArRoomToys } from './arRoomToys.ts'
import { ArWallMarks } from './arWallMarks.ts'
import { ArToyWorld } from '../../../packages/hidden-worlds/ar-toy-world.ts'
import { ArRoomScan } from './arRoomScan.ts'
import { ArtCollectionPanel } from './artCollectionPanel'
import { MusicPanel } from './musicPanel'
import { MusicPlayer } from './musicPlayer'
import { MediaPlayback } from './mediaPlayback'
import { ownMusic } from './ownMusic'
import { ART_SORTER_DESTINATION, authorizeSorterLaunch } from './artSorterLaunch'
import { SharedMediaPanel } from './sharedMediaPanel'
import { TheatrePictures } from './theatrePictures.ts'
import { GuestMedia } from './guestMedia'
import { GuestPresentation } from './guestPresentation'
import { publicMediaAccount } from './roomAccessNotice'
import type { RoomAccessCheck } from './roomAccessNotice'
import { MatureMedia } from './matureMedia'
import { MediaBrowser } from './mediaBrowser'
import { PosterWall } from './posterWall'
import { jukeboxCase } from './jukebox'
import { JUKEBOX, jukeboxPose } from './jukeboxLayout'
import { WorldPlayer } from './worldPlayer'
import { CinemaScreen } from './cinemaScreen'
import { PocketClip } from './pocketClip'
import { PortableMedia } from './portableMedia'
import { ComicStand } from './comicStand'
import { DesktopClient } from './desktopClient'
import { DesktopScreen } from './desktopScreen'
import type { DesktopPointerSource } from './desktopScreen'
import { monitorLabel } from './desktopLayout'
import { SteamClient } from './steamClient'
import { VaultClient } from './vaultClient'
import { gameKeysHeld, isSteamTabletAction } from './steamLayout'
import { ModelViewer } from './modelViewer'
import { VoicePanel } from './voicePanel'
import { characterGazeTarget, stepCharacterGaze } from './characterGaze'
import { advancePreviewMotion, planPreviewMotion } from './characterPreviewMotion'
import type { PreviewMotion } from './characterPreviewMotion'
import { CubeArena } from './cubeArena'
import { attachControllerHands } from './controllerHands'
import { createToolkit } from './creatorTablet'
import { editMediaSearch, pulseToolkitFeedback } from './toolkitState'
import { QuickMedia, StickTaps, TapHold } from './buttonPresses'
import { GripLatch, SnapTurn, movement } from './tabletInput'
import type { Movement } from './tabletInput'
import { loadBuild } from './buildStamp'
import type { BuildInfo } from './buildStamp'
import { attachXRHelp } from './xrHelpPanel'
import { CARD_SECONDS } from './timedCard'
import { DEFAULT_FIT, fitQuaternion, slideStep, teleportHand, walkStep, WALK_SPEEDS } from './xrFit'
import { reachArms } from './rigReach'
import type { XrFit } from './xrFit'
import { createLocalLooks } from './localLooks'
import { createRoomSky } from './roomSky'
import { createSkyPanel } from './skyPanel'
import { EffectProfiles, skyProfiles } from './effectProfiles'
import { EffectsTablet } from './effectsTablet'
import { createStudioPanel } from './studioPanel'
import { createEffectsPanel } from './effectsPanel'
import { djsFor, worldAt } from '../../../packages/resonance/profiles'
import { SPEED_WORLDS, suggestedStart } from '../../../packages/resonance/worldSpeed.ts'
import type { WorldSpeedResult } from '../../../packages/resonance/worldSpeed.ts'
import { SPEED_SPOTS } from '../../../packages/resonance/speedSpots.ts'
import { DEVICE_STARTS, WORLD_START_KEY, parseWorldStart } from '../../../packages/resonance/worldStart.ts'
import { WorldSpeedTest } from './worldSpeedTest'
import { WorldSpeedCard } from './worldSpeedCard'
import { cardView } from './worldSpeedWords'
import type { CardButton } from './worldSpeedWords'
import { createWorldSpeedPanel } from './worldSpeedPanel'
import { rareCalendar } from './rareCalendar'
import { createRoomResonance } from './roomResonance'
import { Theatre } from './theatre'
import { MUSIC_VIDEO, PlayOn } from '../../../packages/resonance/screens.ts'
import type { PresenceFrame, PlayerPose } from '../../../packages/scene-protocol/presence'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance'
import { boundedCharacterStep } from './characterStepTarget'
import { placeCatalogProp } from './catalogProp'
import { AR_FAMILIAR_PLACE, DebbieFamiliar } from './debbieFamiliar.ts'
import { CatFamiliar } from './catFamiliar.ts'
import { midnight } from './midnight.ts'
import { CatRoomEditor } from './catRoomEditor.ts'
import { CatRoomStarter } from './catRoomStarter.ts'
import { CAT_ARRIVAL } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { LaunchHub } from './launchHub'
import { CubeRoom } from './cubeRoom'
import { WizBattle } from './wizBattle'
import type { WizHand } from './wizBattle'
import { LAB_MOUTH, WizGate } from './wizGate'
import { GameInvite } from './gameInvite'
import { SONG_CARD, Together, paintSong } from './together'
import { INVITE as WIZ_CARD, paintInvite as paintWizCard } from './wizHud'
import { paperMaterial } from './wizShaders'
import { INVITE as HUNT_CARD, paintAsk } from './huntBoard'
import { HuntPaint } from './huntShaders'
import { jobOf } from '../../../packages/finders-keepers/records'
import type { TableCard as WizCard } from '../../../packages/wizbattle/wire'
import type { TableCard as HuntCard } from '../../../packages/finders-keepers/wire'
import { BandRoom } from './bandRoom'
import { GalleryRoom } from './galleryRoom'
import { GameTables } from './gameSurface'
import type { GameHand } from './gameSurface'
import { applyGalleryLighting } from './galleryEnvironment'
import { GalleryMedia } from './galleryMedia'
import { createGalleryPanel } from './galleryPanel'
import { GalleryTablet } from './galleryTablet'
import { SuperfamousCity } from './superfamousCity'
import type { CityHand } from './superfamousCity'
import type { PowerId } from './powersTablet'
import { cityWebInput } from './cityWebInput'
import { PowerButtons, forTouch } from './powerButtons'
import { FindersKeepers, ROOMS } from './huntRoom'
import { HuntDoor } from './huntDoor'
import { LabRoom } from './labRoom'
import { VelvetCrypt } from './velvetCrypt'
import type { LabHand } from './labRoom'
import { labSaves } from './labSaves'
import { PortableCauldron } from './portableCauldron.ts'
import { HomeLab } from './homeLab.ts'
import { MidwifeWard } from './midwifeWard'
import type { WardHand } from './midwifeWard'
import { PrincessBridge } from './princessBridge'
import type { BridgeHand } from './princessBridge'
import type { HuntHand, HuntId } from './huntRoom'
import { ManholeRide } from './manholeRide'
import { HOUSE, cityRound, comesIn, houseLocal, housePoint } from '../../../packages/superfamous/townHouse.ts'
import { placeOf } from '../../../packages/superfamous/town.ts'
import type { TownPlace } from '../../../packages/superfamous/town.ts'
import { CityPictures } from './cityPictures'
import { CitySet } from './citySet'
import { Wasteland } from './wasteland'
import { AbyssalSymphony } from './abyssal'
import { FaerieGlen } from './faerieGlen'
import { NeonClub, neonPlaque } from './neonClub'
import { DreamTheatre } from './dreamTheatre'
import { DOORS as DREAM_DOORS, DREAM } from '../../../packages/dream-theatre/plan.ts'
import { CLUB, CLUB_DOOR, crossesClubDoor } from '../../../packages/neon/club.ts'
import { NEON_COSTUME } from '../../../packages/neon/costumes.ts'
import { BOOTH as CLUB_BOOTH } from '../../../packages/neon/plan.ts'
import { BOOTH as GLEN_BOOTH, GLEN, WOOD_GATE, ground as glenFloor, leaves as leavesGlen } from '../../../packages/faerie/plan.ts'
import { FAERIE_COSTUME } from '../../../packages/faerie/costumes.ts'
import { SunsetBeach } from './sunsetBeach'
import { CrabigailMount, TsunamonaMount, monsterSelection } from './crabigailMount'
import { SunsetGate } from './sunsetGate'
import { BEACH, BEACH_TEAR, BOOTH as BEACH_BOOTH, ground as beachFloor } from '../../../packages/sunset/plan.ts'
import { SUNSET_COSTUME } from '../../../packages/sunset/costumes.ts'
import { OUTFALL } from '../../../packages/superfamous/outfall.ts'
import { AbyssGate } from './abyssGate'
import { SLUICE } from '../../../packages/superfamous/sluice.ts'
import { SEA_COSTUME } from '../../../packages/abyssal/costumes.ts'
import { BOOTH as SEA_BOOTH, GATE as SEA_GATE, ground as seaFloor } from '../../../packages/abyssal/plan.ts'
import type { WasteHand } from './wasteGuns'
import { WasteSet } from './wasteSet'
import { LAB_RIFT, TOWN_RIFT, farFrom, through } from '../../../packages/wasteland/rift.ts'
import { paintTableCard } from './cityArt'
import { HEIGHTS } from '../../../packages/superfamous/plan.ts'
import type { BandTip } from './bandRoom'
import { handPad, padOf } from './handPads.ts'
import { Busy, DeskBody, MOTION_HINTS, handSample, isPointing } from './motionBody'
import type { BodySample, MotionSamples } from '../../../packages/resonance/motion'
import { PlayerHands, registerBareHands } from './playerHands'
import type { HandsHost } from './playerHands'
import { HUB_CLICK_REACH, HUB_PREVIEW_ROUTES, hubDoorNotice } from './launchHubLayout'
import { HUB_SPAWN, HUB_WALK_IN, hubGateReturn } from './launchHubLayout'
import { ABYSS_SPACE, CITY_SPACE, COUCH_DOOR, cityPoint, couchPoint, HUB_LAMP_SPOT, HUB_THRONE_SPOT, HUNT_SPACE, LAB_SPACE, MIDWIFE_SPACE, PRINCESS_SPACE, MEDIA_ENTRY_POSE, MEDIA_MODEL_SPOT, ROOM_ENTRY, SLIME_STAGE, WIZ_RETURN, WIZ_SPACE, couchEntry, couchExit, slimeCityPoint, spaceZone } from './spaceLayout'
import { COUCH_ENTRY_DEPTH, SpaceCouchRoom } from './spaceCouchRoom'
import { paintCouchTv } from './spaceCouchScreens'
import { TV } from '../../../packages/space-couch/room.ts'
import { rideInXR, sitInXR } from './spaceCouchXR'
import { SlimeRoom } from './slimeRoom'
import { actOf, holds, keysOf } from './controls'
import type { PlaceId } from './controls'
import { PadPlay } from './padPlay'
import { bindings } from './rebind'
import { TabletKeys } from './tabletKeys'
import { DrawList } from './drawList'
import type { SpaceZone } from './spaceLayout'
import type { HubDestination } from './launchHubLayout'
import type { Snapshot, Pose, Vec3 } from '../../../packages/scene-protocol/index'

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing interface element: ' + id)
  return node as T
}

const canvas = element<HTMLCanvasElement>('world')
const status = element('status')
const xrStatus = element('xr-status')
const enter = element<HTMLButtonElement>('enter')
const reset = element<HTMLButtonElement>('reset')
const fps = element('fps')

export async function start(onFirstFrame: () => void) {
  const engine = new Engine(canvas, true, {
    alpha: true,
    preserveDrawingBuffer: false,
    stencil: true,
  })
  const scene = new Scene(engine)
  const drawList = new DrawList(scene)
  drawList.attach()
  let build: BuildInfo = { sha: 'unknown', date: '', stale: false, note: 'build unknown' }
  const showBuild = () => {
    const stamp = document.getElementById('build-stamp')
    if (stamp) { stamp.textContent = build.note; stamp.dataset.stale = String(build.stale) }
  }
  void loadBuild().then(info => {
    build = info
    showBuild()
    canvas.dataset.build = info.sha
  })
  scene.clearColor = new Color4(0.045, 0.075, 0.13, 1)
  scene.collisionsEnabled = true
  // Living sky (t-105). The clear colour above stays as the fallback behind it.
  const roomSky = createRoomSky(scene, canvas)
  // Presets, controls and saved profiles for the music effects of whichever world this is (resonance-worlds t-004).
  const effects = skyProfiles(storage(), roomSky, canvas)

  const camera = new WalkingCamera(
    'desktop',
    new Vector3(...HUB_SPAWN.position),
    scene,
  )
  camera.setTarget(new Vector3(...HUB_SPAWN.target))
  camera.speed = 0.22
  camera.minZ = 0.05
  camera.checkCollisions = true
  camera.ellipsoid = new Vector3(0.32, 0.8, 0.32)
  // W A S D walk; the arrows look round, so that a keyboard is enough by itself (padPlay.ts).
  camera.keysUp = [87]
  camera.keysDown = [83]
  camera.keysLeft = [65]
  camera.keysRight = [68]
  camera.attachControl(canvas, true)
  const reserveWebButton = lookByTouch(camera, canvas, speed => { heldMove = speed })
  scene.activeCamera = camera

  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene)
  ambient.intensity = 0.8
  const lamp = new PointLight('portal-light', new Vector3(...HUB_LAMP_SPOT), scene)
  lamp.diffuse = new Color3(0.2, 0.8, 0.75)
  lamp.intensity = 0.8
  // The hall's lamp stays lit beside a joined room; keep its tint out of the Media Room.
  lamp.range = 14

  function material(name: string, hex: string, glow = false) {
    const result = new StandardMaterial(name, scene)
    result.diffuseColor = Color3.FromHexString(hex)
    result.specularColor = new Color3(0.1, 0.1, 0.1)
    if (glow) result.emissiveColor = Color3.FromHexString(hex)
    return result
  }

  // Kind Robots launch hub (owner direction 2026-12-19): the local start room,
  // replacing the First Light Threshold, with one doorway portal per room. The
  // hall and the rooms that are built are one continuous space: it stays in
  // place when a private room is joined, and that room's scene appears inside
  // the Media Room wing.
  const hub = new LaunchHub(scene, destination => { void enterHubDestination(destination) })
  const floors = hub.floors
  const catStarter = new CatRoomStarter(scene)
  const familiarPath = (place: string, from: Vec3, to: Vec3, height: number) => place !== 'superfamous' || city.familiarPathClear(from,to,height)
  const familiar: DebbieFamiliar = new DebbieFamiliar(scene, canvas, floors, () => toolkit.refreshFamiliar(), familiarPath, () => cat.position ? [{ at: cat.position, reach: .2 }] : [])
  // Midnight, or a cat from the owner's private 3D library, for this viewer alone.
  const cat: CatFamiliar = new CatFamiliar({ scene, canvas, floors, changed: () => toolkit.refreshFamiliar(), pathClear: familiarPath, store: storage(), house: midnight(library => !maturity.isMature(library)),
    access: () => sharedMedia.catalogAccess(), allows: library => !maturity.isMature(library),
    others: () => { const debbie = familiar.bubbleContact(); return debbie ? [{ at: debbie.at, reach: .2 }] : [] } })
  // Cube World's studio, in the wing east of the hall.
  const cubeRoom = new CubeRoom(scene, canvas)
  // The Band Stage, in the wing south of the hall (owner direction 2026-12-21).
  let bandHaptic: (side: 'left' | 'right', strength: number) => void = () => {}
  const bandRoom = new BandRoom(scene, canvas, (side, strength) => bandHaptic(side, strength))
  // The Space Couch (owner direction 2026-12-22): its own place, stepped into through the hall's south-east doorway.
  let couchSit: ((eyes: Vec3, yaw: number) => void) | undefined
  let couchPace = () => 1
  const spaceCouch = new SpaceCouchRoom(scene, canvas, {
    sit: (eyes, yaw) => {
      if (immersive) { couchSit?.(eyes, yaw); return }
      stopWalking()
      camera.rotationQuaternion = null
      camera.position.set(...eyes)
      camera.rotation.set(0.1, yaw, 0)
    },
    stand: to => { if (immersive) xrMove?.(new Vector3(...to), 0); else { stopWalking(); camera.position.set(to[0], HUB_SPAWN.position[1], to[2]) } },
    leave: from => carry(couchExit(from)),
    haptic: (strength, ms) => couchHaptic(strength, ms),
    // The real Space Couch, on the TV.
    tv: () => games.add({ name: 'space-couch-tv', game: 'space-couch', width: TV.size[0], paint: paintCouchTv }),
    pace: () => immersive ? couchPace() : comfort.value === 'gentle' ? 0.6 : 1,
    // Credits, minerals and upgrades stay on this device, like the comfort settings.
    notebook: {
      read: () => { try { return localStorage.getItem('holodeck.space-couch.v1') } catch { return null } },
      write: note => { try { localStorage.setItem('holodeck.space-couch.v1', note) } catch { /* a private window keeps it for the visit */ } },
    },
  })
  let couchHaptic: (strength: number, ms: number) => void = () => {}
  floors.push(spaceCouch.floor)
  // First generated Kind Robots prop: the catalogued Mushroom Throne, set
  // beside the tableau. Absent proxy or refused catalog = unchanged room.
  void placeCatalogProp(scene, new Vector3(...HUB_THRONE_SPOT))

  const heading = element('room-title')
  const legend = element('room-mode')
  const joinForm = element<HTMLFormElement>('join-room')
  const token = element<HTMLInputElement>('session-token')
  const endpoint = element<HTMLInputElement>('room-endpoint')
  const room = element<HTMLInputElement>('room-id')
  const leave = element<HTMLButtonElement>('leave-room')
  const comfort = element<HTMLSelectElement>('comfort')
  const objectSelect = element<HTMLSelectElement>('move-object')
  const characterWalk = element<HTMLInputElement>('character-walk')
  const stopWalk = element<HTMLButtonElement>('stop-character-walk')
  const followCharacter = element<HTMLButtonElement>('follow-character')
  const moveStatus = element('move-status')
  const shiftButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-shift]')]
  const chatForm = element<HTMLFormElement>('room-chat')
  const chatInput = element<HTMLInputElement>('chat-text')
  const chatSend = element<HTMLButtonElement>('chat-send')
  const chatLog = element('chat-log')
  const chatStatus = element('chat-status')
  const muted = new Set<number>()
  const mutedSelect = element<HTMLSelectElement>('chat-muted')
  const unmute = element<HTMLButtonElement>('chat-unmute')
  let chatBusy = false
  /** What people in the room are called. A guest is marked as one, since they chose their name themselves. */
  const names = new Map<number, string>()
  const called = (id: number) => names.get(id) ?? 'Member ' + id
  function updateMuted() {
    mutedSelect.replaceChildren(new Option('Muted members', ''), ...[...muted].map(id => new Option(called(id), String(id))))
    mutedSelect.disabled = unmute.disabled = !muted.size
  }
  function receiveChat(message: ChatMessage | null) {
    if (!message) {
      chatLog.replaceChildren()
      chatInput.value = ''
      muted.clear()
      updateMuted()
      return
    }
    if (muted.has(message.senderId)) return
    const row = document.createElement('li')
    row.dataset.senderId = String(message.senderId)
    const author = document.createElement('strong')
    author.textContent = called(message.senderId) + ': '
    const body = document.createElement('span')
    body.textContent = message.text
    const mute = document.createElement('button')
    mute.type = 'button'
    mute.textContent = 'Mute'
    mute.setAttribute('aria-label', 'Mute ' + called(message.senderId))
    mute.addEventListener('click', () => {
      muted.add(message.senderId)
      for (const item of chatLog.querySelectorAll<HTMLElement>('li')) {
        if (item.dataset.senderId === String(message.senderId)) item.remove()
      }
      updateMuted()
    })
    row.append(author, body, mute)
    chatLog.append(row)
    while (chatLog.childElementCount > 60) chatLog.firstElementChild?.remove()
    chatLog.scrollTop = chatLog.scrollHeight
  }
  unmute.addEventListener('click', () => {
    muted.delete(Number(mutedSelect.value))
    updateMuted()
  })
  let selectedId = ''
  let current: Snapshot | null = null
  const toolkit = createToolkit(canvas, id => {
    connection.stopCharacterWalk()
    selectObject(id)
    if (selectedId) moveStatus.textContent = 'Object selected; pick floor to place'
  }, createLocalLooks(scene))
  let exitImmersive: (() => void) | undefined
  let finishXRForSorter: (() => Promise<boolean>) | undefined
  let sharedMode = false
  /** Here by a friend's link, without an account (docs/invites.md). */
  let visiting = false
  let guestDoor!: GuestDoor
  let cubeAuthorized = false
  let cubeCheck = 0
  const meshes: import('@babylonjs/core').AbstractMesh[] = []
  const lights: PointLight[] = []
  const sharedMaterials: StandardMaterial[] = []
  const characterPreviews: {
    id: string; root: import('@babylonjs/core').AbstractMesh
    visual: import('@babylonjs/core').AbstractMesh; head: import('@babylonjs/core').AbstractMesh
    yaw: number; rendered: Vec3; motion: PreviewMotion | null
  }[] = []
  const position = (p: [number, number, number]) => new Vector3(p[0], p[1], -p[2])
  // RH protocol -> LH Babylon: reflect Z and conjugate X/Y rotations.
  const rotation = (q: [number, number, number, number]) =>
    new Quaternion(-q[0], -q[1], q[2], q[3])
  const peerMaterial = material('peer-avatar', '#95baff', true)
  const handMaterial = material('peer-controller', '#ffcc89', true)
  const defaultOutfit = material('peer-default-outfit', '#627d9e')
  type Avatar = {
    torso: import('@babylonjs/core').AbstractMesh
    torsoYaw: number
    head: import('@babylonjs/core').AbstractMesh
    left: import('@babylonjs/core').AbstractMesh
    right: import('@babylonjs/core').AbstractMesh
    target: PlayerPose
    sequence: number
    rig: RigBody | null
    appearanceKey: string
  }
  let avatarStyleUpdates = 0
  const avatars = new Map<string, Avatar>()
  function applyAvatarStyle(avatar: Avatar, id: string, appearance?: PlayerAppearance) {
    const key = JSON.stringify(appearance ?? null)
    if (avatar.appearanceKey === key) return false
    avatar.appearanceKey = key
    avatar.left.material = avatar.right.material = handMaterial
    avatar.rig?.dispose()
    avatar.rig = appearance ? buildRigBody(scene, 'peer-rig-' + id, 'player', appearance) : null
    avatar.head.isVisible = avatar.torso.isVisible = !avatar.rig
    // Retain independently tracked controller markers, painted to match the rig.
    if (avatar.rig) {
      const gloves = avatar.rig.meshes.find(mesh => mesh.name.endsWith('-gloves'))?.material
      if (gloves) avatar.left.material = avatar.right.material = gloves
    }
    return true
  }
  function updatePresence(frame: PresenceFrame | null) {
    const present = new Set(frame?.players.map(p => p.id) ?? [])
    for (const [id, avatar] of avatars) {
      if (!present.has(id)) {
        avatar.head.dispose(); avatar.left.dispose(); avatar.right.dispose(); avatar.torso.dispose()
        avatar.rig?.dispose()
        avatars.delete(id)
      }
    }
    for (const player of frame?.players ?? []) {
      let avatar = avatars.get(player.id)
      if (!avatar) {
        const torso = MeshBuilder.CreateCapsule('peer-torso-' + player.id, { height: 0.63, radius: 0.23, tessellation: 12, subdivisions: 1 }, scene)
        torso.scaling.set(1, 1, 0.68)
        torso.material = defaultOutfit
        torso.isPickable = false; torso.checkCollisions = false
        const head = MeshBuilder.CreateSphere('peer-head-' + player.id, { diameter: 0.36, segments: 10 }, scene)
        const left = MeshBuilder.CreateBox('peer-left-' + player.id, { size: 0.12 }, scene)
        const right = MeshBuilder.CreateBox('peer-right-' + player.id, { size: 0.12 }, scene)
        for (const mesh of [head, left, right]) {
          mesh.isPickable = false
          mesh.rotationQuaternion = Quaternion.Identity()
        }
        head.material = peerMaterial
        head.position.copyFrom(position(player.pose.head.position))
        head.rotationQuaternion!.copyFrom(rotation(player.pose.head.rotation))
        const initialBody = previewTorso(head.position, head.rotationQuaternion!, 0)
        torso.position.set(initialBody.position.x, initialBody.position.y, initialBody.position.z)
        torso.rotation.y = initialBody.yaw
        left.setEnabled(false); right.setEnabled(false)
        avatar = { torso, torsoYaw: initialBody.yaw, head, left, right, target: player.pose, sequence: player.sequence,
          rig: null, appearanceKey: '' }
        applyAvatarStyle(avatar, player.id, player.appearance)
        avatars.set(player.id, avatar)
      } else {
        // Appearance is server-owned and may change while pose sequence is unchanged.
        if (applyAvatarStyle(avatar, player.id, player.appearance)) avatarStyleUpdates++
        if (player.sequence > avatar.sequence) {
          avatar.target = player.pose
          avatar.sequence = player.sequence
        }
      }
    }
    canvas.dataset.remotePlayers = String(avatars.size)
    canvas.dataset.styledPlayers = String([...avatars.values()].filter(avatar => avatar.rig).length)
    canvas.dataset.remoteHats = String([...avatars.values()].filter(avatar =>
      avatar.rig?.meshes.some(mesh => mesh.name.endsWith('-headwear'))).length)
    canvas.dataset.avatarStyleUpdates = String(avatarStyleUpdates)
    canvas.dataset.remoteHands = String([...avatars.values()].reduce((count, avatar) =>
      count + Number(avatar.target.left !== null) + Number(avatar.target.right !== null), 0))
  }
  function interpolatePresence() {
    const alpha = 1 - Math.exp(-Math.min(engine.getDeltaTime(), 100) / 110)
    for (const avatar of avatars.values()) {
      const apply = (mesh: Avatar['head'], pose: Pose | null) => {
        mesh.setEnabled(pose !== null)
        if (!pose) return
        if (Vector3.Distance(mesh.position, position(pose.position)) > 3) mesh.position.copyFrom(position(pose.position))
        else Vector3.LerpToRef(mesh.position, position(pose.position), alpha, mesh.position)
        Quaternion.SlerpToRef(mesh.rotationQuaternion!, rotation(pose.rotation), alpha, mesh.rotationQuaternion!)
      }
      apply(avatar.head, avatar.target.head)
      const body = previewTorso(avatar.head.position, avatar.head.rotationQuaternion!, avatar.torsoYaw)
      avatar.torsoYaw = body.yaw
      avatar.torso.position.set(body.position.x, body.position.y, body.position.z)
      avatar.torso.rotation.y = body.yaw
      if (avatar.rig) {
        const pose = peerRigPose(avatar.head.position, avatar.head.rotationQuaternion!, body.yaw, RIG_EYES)
        avatar.rig.root.position.set(pose.position.x, pose.position.y, pose.position.z)
        avatar.rig.root.rotation.y = body.yaw
        lookHead(avatar.rig, pose.pitch, 0)
      }
      apply(avatar.left, avatar.target.left)
      apply(avatar.right, avatar.target.right)
      // Their rig's arms reach for their tracked hands instead of hanging at its sides.
      if (avatar.rig) reachArms(avatar.rig, { left: peerWrist(avatar.left, true), right: peerWrist(avatar.right, false) })
      // A hunt has one floor for everybody: whoever hunts along is drawn by the hunt, and nobody else belongs in it.
      if (avatar.head.position.z < HUNT_SPACE.north && spaceZone([avatar.head.position.x, avatar.head.position.y, avatar.head.position.z]) === 'finders-keepers') { for (const mesh of [avatar.head, avatar.torso, avatar.left, avatar.right]) mesh.setEnabled(false); avatar.rig?.root.setEnabled(false); continue }
      avatar.torso.setEnabled(true); avatar.rig?.root.setEnabled(true)
    }
  }
  // Where a remote player's glove wrist is: their controller pose, back along
  // the glove as it is turned on a held controller by default.
  const peerFit = { left: Quaternion.FromArray(fitQuaternion(DEFAULT_FIT.hands, true)), right: Quaternion.FromArray(fitQuaternion(DEFAULT_FIT.hands)) }
  const peerWrists = new WeakMap<object, Vector3>()
  function peerWrist(hand: Avatar['left'], left: boolean) {
    if (!hand.isEnabled() || !hand.rotationQuaternion) return null
    const wrist = peerWrists.get(hand) ?? new Vector3()
    peerWrists.set(hand, wrist)
    wrist.set(0, 0, -.045 * DEFAULT_FIT.handSize / 100)
    wrist.applyRotationQuaternionInPlace(left ? peerFit.left : peerFit.right)
    wrist.applyRotationQuaternionInPlace(hand.rotationQuaternion)
    return wrist.addInPlace(hand.position)
  }
  const toPose = (p: Vector3, q: Quaternion): Pose => ({
    position: [p.x, p.y, -p.z],
    rotation: [-q.x, -q.y, q.z, q.w],
  })
  let xrPose: (() => PlayerPose | null) | undefined
  let immersive = false, immersiveAr = false
  let arFamiliarFrame: import('../../../packages/hidden-worlds/familiar-motion.ts').FamiliarPlayer | undefined
  let heldMove = 0
  /** The city, Slime City, is where everybody starts (owner direction 2026-12-22: "This will become the new hub"); `?start=hall` begins in the hall that was, `?start=wasteland` on the far side of the accident, and `?start=abyssal` at the bottom of the sea. */
  const startAt = new URLSearchParams(location.search).get('start'), startInCity = startAt !== 'hall'
  let flatReturn = takeFlatGameReturn()
  window.addEventListener('pageshow', event => { if (event.persisted) takeFlatGameReturn() })
  let resetPending = false
  let resetCount = 0
  function spawn(pose?: Pose) {
    spaceCouch.release()
    heldMove = 0
    camera.detachControl()
    camera.attachControl(canvas, true)
    camera.cameraDirection.set(0, 0, 0)
    camera.cameraRotation.set(0, 0)
    // Babylon 9 keeps inertial velocity separately from cameraDirection.
    camera.movement.resetPanVelocity()
    camera.movement.resetRotationVelocity()
    camera.movement.resetZoomVelocity()
    camera.rotationQuaternion = null
    if (!pose && startAt === 'cat-room') goCatStarter()
    else if (!pose && startAt === 'wasteland') goWasteland()
    else if (!pose && startAt === 'abyssal') goAbyss()
    else if (!pose && startAt === 'faerie') goFaerie()
    else if (!pose && startAt === 'neon') goNeon()
    else if (!pose && startAt === 'sunset') goBeach()
    else if (!pose && startAt === 'dream-theatre') goDream()
    else if (!pose && startAt === CONSTELLATION_GARDEN.id) goGarden()
    else if (!pose && startInCity) goCity()
    else if (!pose) {
      camera.position.set(...HUB_SPAWN.position)
      camera.setTarget(new Vector3(...HUB_SPAWN.target))
    } else {
      camera.position.copyFrom(position(pose.position))
      const matrix = Matrix.Identity()
      rotation(pose.rotation).toRotationMatrix(matrix)
      camera.setTarget(camera.position.add(Vector3.TransformNormal(new Vector3(0, 0, 1), matrix)))
    }
  }
  let characterIdentityCheck = 0
  function selectObject(id: string) {
    const identityCheck = ++characterIdentityCheck
    const previous = selectedId
    selectedId = current?.scene.objects.some(o => o.id === id && o.interaction === 'move') ? id : ''
    const selected = current?.scene.objects.find(o => o.id === selectedId)
    characterWalk.disabled = !(selected?.kind === 'character' && selected.characterId !== null && selected.collision)
    followCharacter.disabled = characterWalk.disabled || !stopWalk.disabled
    if (characterWalk.disabled || previous !== selectedId) characterWalk.checked = false
    objectSelect.value = selectedId
    // A name is requested only for the explicitly selected authorized NPC.
    // Replace the generic label only while the same selection is current.
    for (const option of objectSelect.options) if (option.value) option.text = option.value
    if (selected?.kind === 'character' && selected.characterId !== null) {
      const snapshot = current
      const objectId = selected.id
      void connection.characterIdentity(objectId, selected.characterId).then(name => {
        if (!name || identityCheck !== characterIdentityCheck || current !== snapshot || selectedId !== objectId) return
        const option = Array.from(objectSelect.options).find(o => o.value === objectId)
        if (option) option.text = name + ' (preview)'
      })
    }
    toolkit.setSelected(selectedId)
    for (const button of shiftButtons) button.disabled = !selectedId
    for (const mesh of meshes) {
      if (mesh.material instanceof StandardMaterial) {
        mesh.material.emissiveColor = mesh.name === 'placeholder-' + selectedId
          ? Color3.FromHexString('#43b8a9') : Color3.Black()
      }
    }
  }
  // Each room's look applies while the visitor stands inside it: a joined
  // room's background and ambient light in the Media Room, the studio's in
  // Cube World, the hall's elsewhere.
  let zone: SpaceZone = 'hub'
  canvas.dataset.zone = zone
  function applyEnvironment() {
    reserveWebButton(zone === 'superfamous')
    effects.enter(worldAt(zone))
    // The joined room's sky shows inside the Media Room and eases to the hub's
    // sky at the doorway (t-105); the flat colours below show when the sky is off.
    roomSky.setRoom(zone === 'media-room' ? current : null)
    const environment = zone === 'media-room' ? current?.scene.environment : undefined
    // A gallery environment brings its own panorama and tints this light; everywhere else it is plain.
    roomSky.cover(zone === 'velvet-crypt' || zone === 'constellation-garden' || zone === 'dream-theatre' || zone === 'neon' || zone === 'faerie' || zone === 'sunset' || zone === 'space-couch' || zone === 'superfamous' || zone === 'wizbattle' || zone === 'wasteland' || zone === 'abyssal' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'alchemy-lab' || zone === 'princess-bridge' || (zone === 'infinite-gallery' && galleryRoom.config.environment !== 'void'))
    ambient.diffuse = Color3.White(); ambient.groundColor = Color3.Black()
    if (environment) {
      const bg = Color3.FromHexString(environment.background)
      scene.clearColor = new Color4(bg.r, bg.g, bg.b, 1)
      ambient.intensity = environment.ambient
    } else if (zone === 'cube-world') {
      // The Cubic Broadcasting Network studio's own violet.
      scene.clearColor = new Color4(0.04, 0.025, 0.12, 1)
      ambient.intensity = 1
    } else if (zone === 'wizbattle') {
      // Under the street: the arena is lit by its own paint.
      scene.clearColor = new Color4(0.05, 0.03, 0.08, 1)
      ambient.intensity = 1
    } else if (zone === 'alchemy-lab') {
      // A dark tower, for the moment before its candles are lit.
      scene.clearColor = new Color4(0.06, 0.035, 0.04, 1)
      ambient.intensity = 1
    } else if (zone === 'princess-bridge') {
      // Deep violet, for the moment before the stars are out.
      scene.clearColor = new Color4(0.085, 0.03, 0.26, 1)
      ambient.intensity = 1
    } else if (zone === 'alien-midwife') {
      // A ward with the lights off, for the moment before it is there.
      scene.clearColor = new Color4(0.05, 0.03, 0.08, 1)
      ambient.intensity = 1
    } else if (zone === 'band-stage') {
      // A deep stage blue.
      scene.clearColor = new Color4(0.02, 0.035, 0.1, 1)
      ambient.intensity = 0.9
    } else if (zone === 'superfamous') {
      // The city brings its own night.
      scene.clearColor = new Color4(0.14, 0.06, 0.2, 1)
      ambient.intensity = 0.9
    } else if (zone === 'finders-keepers') {
      // The field has a sky of its own; this is only behind it.
      scene.clearColor = new Color4(1, 0.7, 0.47, 1)
      ambient.intensity = 0.9
    } else if (zone === 'wasteland') {
      // And the desert its own dusk.
      scene.clearColor = new Color4(0.5, 0.17, 0.11, 1)
      ambient.intensity = 0.9
    } else if (zone === 'neon') {
      scene.clearColor = new Color4(.031, .019, .067, 1)
      ambient.diffuse = Color3.FromHexString('#dcceff'); ambient.intensity = .78
    } else if (zone === 'velvet-crypt') {
      // The club's own dark, and what its women stand in: warm from above, and the carpet from below.
      scene.clearColor = new Color4(.05, .02, .08, 1)
      ambient.diffuse = Color3.FromHexString('#ffe6d2'); ambient.groundColor = Color3.FromHexString('#8a4a90'); ambient.intensity = .92
    } else if (zone === 'constellation-garden') {
      scene.clearColor = new Color4(...CONSTELLATION_GARDEN.sky, 1)
      ambient.intensity = .7
    } else if (zone === 'dream-theatre') {
      scene.clearColor = new Color4(.14, .11, .27, 1)
      ambient.diffuse = Color3.FromHexString('#ffe2cf'); ambient.intensity = .85
    } else if (zone === 'faerie') {
      scene.clearColor = new Color4(0.033, 0.056, 0.052, 1)
      ambient.diffuse = Color3.FromHexString('#bfe7cf'); ambient.intensity = .9
    } else if (zone === 'sunset') {
      // Behind the sky, and what the sisters stand in: a very low sun.
      scene.clearColor = new Color4(.62, .16, .34, 1)
      ambient.diffuse = Color3.FromHexString('#ffd9c0'); ambient.groundColor = Color3.FromHexString('#7a3a68'); ambient.intensity = .95
    } else if (zone === 'abyssal') {
      // The sea, as far as anybody can see.
      scene.clearColor = new Color4(0.012, 0.085, 0.17, 1)
      ambient.intensity = 0.9
    } else if (zone === 'infinite-gallery' && applyGalleryLighting(galleryRoom.config.environment, scene, ambient)) {
      // One of the gallery's environments: its light is set.
    } else if (zone === 'infinite-gallery') {
      // The void around the Wall of Wonders: the screens are the light.
      scene.clearColor = new Color4(0.008, 0.01, 0.028, 1)
      ambient.intensity = 0.45
    } else {
      scene.clearColor = new Color4(0.045, 0.075, 0.13, 1)
      ambient.intensity = 0.8
    }
  }
  let manifestationPanel: ManifestationPanel | undefined
  let artCollections: ArtCollectionPanel | undefined
  const placedMeshContainers: AssetContainer[] = []
  async function loadSharedMesh(snapshot: Snapshot, obj: Snapshot['scene']['objects'][number], proxy: import('@babylonjs/core').AbstractMesh) {
    const ref = obj.asset && parseMeshReference(obj.asset)
    if (!ref) return
    try {
      const bytes = await connection.readRoomMesh(obj.id, snapshot.revision)
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('')
      if (current !== snapshot || digest !== ref.sha256) return
      const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb', name: 'room-mesh.glb' })
      if (current !== snapshot || proxy.isDisposed()) { container.dispose(); return }
      const roots = container.meshes.filter(m => !m.parent)
      if (!roots.length) { container.dispose(); return }
      // Normalize the source model around its centre and floor, then apply
      // the room object's authoritative transform through the proxy.
      container.addAllToScene()
      let min = new Vector3(Infinity, Infinity, Infinity)
      let max = new Vector3(-Infinity, -Infinity, -Infinity)
      for (const root of roots) {
        root.computeWorldMatrix(true)
        const bounds = root.getHierarchyBoundingVectors(true)
        min = Vector3.Minimize(min, bounds.min); max = Vector3.Maximize(max, bounds.max)
      }
      const size = max.subtract(min)
      const largest = Math.max(size.x, size.y, size.z)
      if (!Number.isFinite(largest) || largest <= 0) { container.dispose(); return }
      const scale = 1 / largest
      const centre = min.add(max).scale(0.5)
      for (const root of roots) {
        root.scaling.scaleInPlace(scale)
        root.position.scaleInPlace(scale).subtractInPlace(new Vector3(centre.x, min.y, centre.z).scale(scale))
        root.parent = proxy
      }
      for (const mesh of container.meshes) {
        mesh.checkCollisions = false
        mesh.isPickable = true
        mesh.metadata = { roomObjectId: obj.id }
      }
      proxy.visibility = 0
      placedMeshContainers.push(container)
    } catch { /* Fail closed: keep the honest room proxy. */ }
  }
  const builtCast = new BuiltCast(scene, (id, revision) => connection.readRoomMesh(id, revision), () => { canvas.dataset.builtCharacters = String(builtCast.shown) })
  const castTablet = new CastTablet({ list: () => connection.listCharacters(), send: command => connection.cast(command), spot: () => {
    const at = modelSpot(), eye = scene.activeCamera?.globalPosition
    return at && eye && { position: at.asArray() as Vec3, yaw: Math.atan2(eye.x - at.x, eye.z - at.z) }
  } })
  toolkit.connectCast(castTablet)
  function renderShared(snapshot: Snapshot | null) {
    builtCast.show(visiting ? null : snapshot)
    castTablet.room(snapshot)
    // A guest sees the room; its owner's art, layouts and models are not theirs to go through.
    const revision = visiting ? 0 : snapshot?.revision ?? 0
    manifestationPanel?.setRoom(revision)
    artCollections?.setRoom(revision)
    toolkit.setArtRoom(revision)
    toolkit.setMeshRoom(revision, snapshot?.scene.objects.filter(o => o.asset && parseMeshReference(o.asset)).map(o => o.id) ?? [])
    const previous = current
    const priorMeshSelection = previous?.scene.objects.some(o => o.id === selectedId && o.asset && parseMeshReference(o.asset)) ? selectedId : ''
    const oldPreviews = new Map(characterPreviews.map(p => [p.id, p.rendered]))
    const first = current === null
    current = snapshot
    cubeAuthorized = false
    const check = ++cubeCheck
    cubeArena.updateAvailability()
    if (snapshot && !visiting) void connection.authorizeCubeWorld().then(allowed => {
      if (check !== cubeCheck || current !== snapshot) return
      cubeAuthorized = allowed
      cubeArena.updateAvailability()
    })
    toolkit.setObjects(visiting ? [] : snapshot?.scene.objects.filter(o => o.interaction === 'move').map(o => o.id) ?? [])
    objectSelect.replaceChildren(new Option('Choose movable object', ''))
    objectSelect.disabled = true
    selectObject('')
    characterPreviews.length = 0
    canvas.dataset.characterPreviews = '0'
    canvas.dataset.characterMotion = '0'
    for (const container of placedMeshContainers.splice(0)) container.dispose()
    for (const mesh of meshes.splice(0)) mesh.dispose()
    for (const light of lights.splice(0)) light.dispose()
    for (const mat of sharedMaterials.splice(0)) mat.dispose()
    if (!snapshot) {
      toolkit.reset()
      chatInput.disabled = chatSend.disabled = true
      chatStatus.textContent = 'Join a private room to chat'
      // A room that drops, is left or is withheld empties the Media Room. The
      // visitor stays where they stand, in VR or not: the space is still here.
      delete canvas.dataset.roomRevision
      delete canvas.dataset.roomObjects
      heading.textContent = zone === 'cat-room-starter' ? 'Cat Room' : sharedMode ? 'Private room' : 'Slime City'
      legend.textContent = sharedMode ? 'NO AUTHORIZED SCENE' : 'LOCAL DEMO'
      applyEnvironment()
      return
    }
    chatInput.disabled = false
    chatSend.disabled = chatBusy
    const data = snapshot.scene
    heading.textContent = zone === 'cat-room-starter' ? 'Cat Room' : snapshot.name
    legend.textContent = 'SHARED / REV ' + snapshot.revision
    applyEnvironment()
    for (const light of data.lights) {
      const point = new PointLight('shared-light-' + light.id, position(light.position), scene)
      point.diffuse = Color3.FromHexString(light.color)
      point.intensity = light.intensity
      lights.push(point)
    }
    for (const obj of data.objects) {
      if (parseBuiltReference(obj.asset)) continue // builtCast has them
      // Keep a pickable proxy until the exact authorized runtime mesh loads.
      const mesh = obj.kind === 'character'
        ? MeshBuilder.CreateCapsule('placeholder-' + obj.id, { height: 1.6, radius: 0.3 }, scene)
        : MeshBuilder.CreateBox('placeholder-' + obj.id, { size: 0.6 }, scene)
      mesh.position.copyFrom(position(obj.transform.position))
      mesh.rotationQuaternion = rotation(obj.transform.rotation)
      mesh.scaling.set(...obj.transform.scale)
      mesh.checkCollisions = obj.collision
      const mat = material('proxy-' + obj.id, obj.kind === 'character' ? '#83e5dc' : '#d8a871')
      mesh.material = mat
      meshes.push(mesh)
      sharedMaterials.push(mat)
      if (obj.kind === 'prop' && obj.asset) void loadSharedMesh(snapshot, obj, mesh)
      if (obj.kind === 'character') {
        // Generic preview, not the character's real rig or an inferred identity.
        // The invisible authoritative capsule remains enabled, pickable and
        // collidable; the visible capsule and head never participate in physics.
        mesh.visibility = 0
        const visual = MeshBuilder.CreateCapsule('character-preview-body-' + obj.id, { height: 1.6, radius: 0.3 }, scene)
        visual.parent = mesh; visual.isPickable = false; visual.checkCollisions = false
        visual.material = mat
        const motion = planPreviewMotion(previous, snapshot, obj, oldPreviews.get(obj.id))
        const rendered = motion?.from ?? obj.transform.position
        if (motion) visual.position.copyFrom(Vector3.TransformNormal(
          position(rendered).subtract(mesh.position), mesh.computeWorldMatrix(true).clone().invert()))
        const head = MeshBuilder.CreateSphere('character-preview-head-' + obj.id, { diameter: 0.45, segments: 10 }, scene)
        head.parent = visual; head.position.y = 0.72; head.isPickable = false
        head.material = mat
        const eyeMaterial = material('character-preview-eyes-' + obj.id, '#183342')
        sharedMaterials.push(eyeMaterial)
        for (const side of [-1, 1]) {
          const eye = MeshBuilder.CreateSphere('character-preview-eye-' + obj.id + '-' + side, { diameter: 0.065, segments: 6 }, scene)
          eye.parent = head; eye.position.set(side * 0.09, 0.04, 0.205)
          eye.material = eyeMaterial; eye.isPickable = false
        }
        characterPreviews.push({ id: obj.id, root: mesh, visual, head, yaw: 0, rendered, motion })
      }
    }
    canvas.dataset.characterPreviews = String(characterPreviews.length)
    canvas.dataset.characterMotion = String(characterPreviews.filter(p => p.motion).length)
    for (const obj of data.objects) {
      if (obj.interaction === 'move' && !visiting) objectSelect.add(new Option(obj.id, obj.id))
    }
    objectSelect.disabled = objectSelect.options.length === 1
    if (priorMeshSelection) selectObject(priorMeshSelection)
    // Joining from the flat page starts at the room's entrance, inside the
    // Media Room. In the headset nobody is moved: the room fills in around them.
    // Nor is anybody taken out of a hunt or a match, least of all when a line that dropped is back.
    if (first && !immersive) {
      const at = spaceZone([camera.position.x, camera.position.y, camera.position.z])
      if (!flatReturn && !['finders-keepers', 'wizbattle'].includes(at) && (at !== 'cat-room-starter' || visiting)) spawn(data.spawn)
      flatReturn = null
    }
    canvas.dataset.roomRevision = String(snapshot.revision)
    canvas.dataset.roomObjects = String(meshes.length)
    legend.textContent += ' / ' + meshes.length + ' objects'
  }
  const sorter = document.querySelector<HTMLButtonElement>('#art-sorter')!
  let sorterCheck = 0
  async function refreshSorter() {
    const check = ++sorterCheck
    sorter.hidden = true
    sorter.disabled = true
    const allowed = await connection.authorizeArtSorter()
    if (check !== sorterCheck || !allowed) return
    sorter.hidden = false
    sorter.disabled = false
  }
  const maturity = new MatureMedia()
  window.addEventListener('storage', event => { if (!event.key || event.key.startsWith('holodeck:mature-pin:')) maturity.refresh() })
  // The one music player (resonance-worlds t-003): the page, the tablet, the wall and the jukebox all work this one, and it goes along from room to room.
  const player = new MusicPlayer({ elements: [element<HTMLAudioElement>('music-audio'), element<HTMLAudioElement>('music-audio-2')], gate: maturity, store: storage(), grant: (origin, bearer) => new MediaPlayback(origin, () => bearer) })
  maturity.subscribe(() => player.gateChanged())
  window.addEventListener('pointerdown', () => player.wake(), { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') player.wake() })
  window.addEventListener('pagehide', () => player.close())
  const music = new MusicPanel(maturity, player)
  bandRoom.ownTrack = { current: () => player.open, pause: () => player.pause() }
  const sharedMedia = new SharedMediaPanel(command => connection.sendMedia(command), maturity)
  const guestPresentation = new GuestPresentation((handle, signal) => connection.openGuestPresentation(handle, signal))
  const mediaBrowser = new MediaBrowser(sharedMedia, maturity, player)
  const pocketClip = new PocketClip(library => maturity.allows(library))
  window.addEventListener('pagehide', () => pocketClip.stop())
  music.extras = { cover: track => mediaBrowser.trackCover(track), heart: track => mediaBrowser.heart(track) }
  const theatrePictures = new TheatrePictures(() => sharedMedia.catalogAccess())
  bandRoom.picture = name => theatrePictures.get(name)
  const guestMedia = new GuestMedia(() => {
    if (!immersive && !tabletOut()) pageLayout.showTablet(true)
    askWho()
    if (immersive) return
    if (canRejoinRoom() && (roomAccessCheck === 'no-room' || accountState === 'trouble')) rejoinRoom.click()
    else if (!roomChoice.hidden) roomChoice.focus()
    else if (!username.hidden) username.focus()
  })
  // Private 3D playback opens inside the Media Room, right of its entrance.
  mediaBrowser.setModelViewer(new ModelViewer(scene, new Vector3(...MEDIA_MODEL_SPOT)))
  // Owner feedback 2026-12-21: a model opened from the tablet or browser stands
  // on the floor about 1.6 m in front of whoever opened it, wherever they are.
  const modelSpot = () => {
    const viewer = scene.activeCamera
    if (!viewer) return undefined
    const eye = viewer.globalPosition
    const forward = viewer.getDirection(Vector3.Forward())
    forward.y = 0
    if (forward.lengthSquared() < 1e-4) return undefined
    forward.normalize()
    const spot = eye.add(forward.scale(1.6))
    const below = scene.pickWithRay(new Ray(new Vector3(spot.x, eye.y + 0.5, spot.z), new Vector3(0, -1, 0), 8), mesh => floors.includes(mesh as (typeof floors)[number]))
    spot.y = below?.hit && below.pickedPoint ? below.pickedPoint.y : Math.max(0, eye.y - 1.6)
    return spot
  }
  mediaBrowser.setModelSpot(modelSpot)
  const guestModel = new ModelViewer(scene, new Vector3(...MEDIA_MODEL_SPOT))
  guestMedia.setModelPreview({
    open: (id, title, sha256) => { const at = modelSpot(); return at ? guestModel.openPublic(id, title, sha256, at) : Promise.resolve(false) },
    rotate: () => guestModel.turnPublic(),
    close: () => guestModel.close(),
  })
  let mediaBrowserAvailable = false, joining = false
  window.setInterval(() => {
    const available = !!sharedMedia.catalogAccess()
    element<HTMLButtonElement>('media-browser-open').hidden = !available
    if (available !== mediaBrowserAvailable) {
      mediaBrowserAvailable = available; if (available) void worldSpeed?.share(); mediaBrowser.setAvailable(available); guestMedia.setPrivateRoom(available)
      galleryMedia.forgetPools(); galleryMedia.forgetNames(); galleryRoom.refreshMedia(); galleryPanel.accessChanged(); galleryTablet.accessChanged(); city.artChanged()
    }
  }, 500)
  // The Infinite Gallery (t-032): its own destination, reached through its gate in the hub hall, and from the dock and the tablet.
  /** The headset, once VR is ready; how soft the gallery wants the corners of the view, and how they were before it asked. */
  let headset: WebXRSessionManager | undefined
  let headsetEdges: number | undefined
  /** The rate the headset had before the gallery asked for its own. */
  let headsetPace: number | undefined
  /** What this is, and how many frames a second and how many pixels it shows. */
  const display = () => {
    const agent = navigator.userAgent, device: WorldSpeedResult['device'] = /Quest 2/.test(agent) ? 'quest2' : /Quest 3/.test(agent) ? 'quest3' : /OculusBrowser/.test(agent) ? 'headset' : 'desktop', layer = immersive ? headset?.session?.renderState?.baseLayer : undefined
    return { device: immersive && device === 'desktop' ? 'headset' as const : device, immersive, ...(immersive && headset?.currentFrameRate ? { rate: headset.currentFrameRate } : {}),
      pixels: (layer ? [Math.round(layer.framebufferWidth / 2), layer.framebufferHeight] : [engine.getRenderWidth(), engine.getRenderHeight()]) as [number, number], build: build.sha }
  }
  /** Asks the headset for so many frames a second, or gives it back the rate it had. */
  const askPace = (rate: number | null) => {
    const session = immersive ? headset?.session : undefined, ask = rate ?? headsetPace
    if (!session?.updateTargetFrameRate || !ask || session.frameRate === ask || !session.supportedFrameRates?.includes(ask)) return
    headsetPace = rate === null ? undefined : headsetPace ?? session.frameRate
    session.updateTargetFrameRate(ask).catch(() => { /* the headset keeps its own */ })
  }
  const galleryMedia = new GalleryMedia(() => sharedMedia.catalogAccess(), maturity, mediaBrowser)
  const galleryRoom = new GalleryRoom(scene, canvas, galleryMedia, {
    leave: () => leaveGallery(),
    stand: (to, target, floor) => standAt(to, target, floor),
    // The Floating Dreamscape swaps the gallery's floor for a few rings of light; a headset's teleport follows.
    surfaces: (before, after) => {
      for (const mesh of before) { teleportSurfaces?.removeFloorMesh(mesh); const i = floors.indexOf(mesh as (typeof floors)[number]); if (i >= 0) floors.splice(i, 1) }
      for (const mesh of after) { teleportSurfaces?.addFloorMesh(mesh); if (!floors.includes(mesh as (typeof floors)[number])) floors.push(mesh as (typeof floors)[number]) }
    },
    look: () => { if (zone === 'infinite-gallery') applyEnvironment() },
    screen: id => { if (immersive || tabletOut()) toolkit.showGalleryScreen(id); else { galleryPanel.openScreen(id); sidePanels.show('gallery-panel') } },
    eyes: () => eyeHeight(),
    display,
    edges: amount => {
      if (!immersive || !headset?.isFixedFoveationSupported || (amount === null && headsetEdges === undefined)) return
      headsetEdges ??= headset.fixedFoveation ?? 0
      headset.fixedFoveation = amount ?? headsetEdges
    },
    pace: askPace,
  })
  floors.push(galleryRoom.floor)
  camera.onAfterCheckInputsObservable.add(() => { if (!immersive) { galleryRoom.hold(camera.position, false); spaceCouch.hold(camera.position); wasteland.hold(camera.position) } })
  /** The headset's teleport, once VR is ready. */
  let teleportSurfaces: { addFloorMesh(mesh: AbstractMesh): void; removeFloorMesh(mesh: AbstractMesh): void } | undefined
  // Mature-media changes (also every library load elsewhere): the gallery asks again only while someone is in it.
  maturity.subscribe(() => { galleryMedia.forgetPools(); if (galleryRoom.inside) { galleryMedia.clearImages(); galleryRoom.refreshMedia() } })
  // Set once a VR session can start: the same position write a controller teleport makes, keeping the headset's height.
  let xrMove: ((to: Vector3, floor: number) => void) | undefined
  let resetSoundscapeJet: (() => void) | undefined
  function standAt(to: [number, number, number], target: [number, number, number], floor = 0) {
    if (cubeArena.active) return
    resetSoundscapeJet?.()
    spaceCouch.release()
    if (immersive) { xrMove?.(new Vector3(...to), floor); return }
    stopWalking()
    camera.rotationQuaternion = null
    camera.position.set(...to)
    camera.setTarget(new Vector3(...target))
    cityBefore.copyFrom(camera.position)
  }
  function stopWalking() {
    heldMove = 0
    camera.cameraDirection.set(0, 0, 0)
    camera.cameraRotation.set(0, 0)
    camera.movement.resetPanVelocity()
    camera.movement.resetRotationVelocity()
  }
  /** Through a doorway that stands in two places: heading and stride carry on. */
  function carry(to: Vec3) {
    if (immersive) { const eyes = scene.activeCamera!.position; eyes.x = to[0]; eyes.z = to[2] } else camera.position.set(...to)
  }
  /** The same step sideways into a place that is turned the other way round: `turn` radians, with everything in sight turned as much. */
  function carryTurned(to: Vec3, turn: number) {
    const eyes = scene.activeCamera!, from = eyes.position.clone(), about = Quaternion.RotationAxis(Vector3.Up(), turn)
    const move = (at: Vector3) => { const x = at.x - from.x, z = at.z - from.z, c = Math.cos(turn), s = Math.sin(turn); at.x = to[0] + c * x + s * z; at.z = to[2] - s * x + c * z }
    if (!immersive) {
      camera.position.set(...to)
      if (camera.rotationQuaternion) camera.rotationQuaternion = about.multiply(camera.rotationQuaternion); else camera.rotation.y += turn
      camera.cameraDirection.applyRotationQuaternionInPlace(about)
      cityBefore.copyFrom(camera.position)
      return
    }
    // Each eye has its own camera, already set for this frame.
    for (const eye of [eyes, ...eyes.rigCameras] as { position: Vector3; rotationQuaternion?: Quaternion | null }[]) { move(eye.position); if (eye.rotationQuaternion) eye.rotationQuaternion = about.multiply(eye.rotationQuaternion) }
  }
  /** Turns a visitor on the spot to face this way, without moving their eyes. */
  function faceTo(yaw: number) {
    if (!immersive) { camera.rotationQuaternion = null; camera.rotation.set(0, yaw, 0); return }
    const eyes = scene.activeCamera!, ahead = eyes.getForwardRay(1).direction, head = eyes as unknown as { rotationQuaternion: Quaternion }
    head.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), yaw - Math.atan2(ahead.x, ahead.z)).multiply(head.rotationQuaternion)
  }
  /** Someone who came through the hall's gate steps back out of it; from the dock or tablet they return to the hub's start. */
  let throughGate = false
  /** The gallery was opened from somewhere in the city, by the dock or the tablet: that is where leaving it goes. */
  let galleryFromCity = false
  function goGallery(gate = false) { if (zone !== 'infinite-gallery') { throughGate = gate; galleryFromCity = zone === 'superfamous' } const spot = galleryRoom.arrival(); standAt(spot.position, spot.target, spot.floor); canvas.dataset.galleryTravel = String(Number(canvas.dataset.galleryTravel ?? 0) + 1) }
  function leaveGallery() {
    if (cityDoor) { toStreet(cityDoor); return }
    if (galleryFromCity) { goCity(); return }
    const spot = throughGate ? hubGateReturn() : HUB_SPAWN; throughGate = false; standAt(spot.position, spot.target)
  }
  let galleryDepthOpening = false
  let galleryDepthSession: string | undefined
  let galleryDepthPose: Pose | undefined
  const galleryDepth = {
    available(id: string) {
      const selected = galleryRoom.depthSelection(id)
      return !sorter.hidden && !galleryDepthOpening && !sharedMedia.privateNow() &&
        !!selected && sharedMedia.canBrowse() && maturity.allows(selected.item.libraryId)
    },
    async play(id: string) {
      const selected = galleryRoom.depthSelection(id), access = sharedMedia.catalogAccess()
      if (!selected || !access || !galleryDepth.available(id)) return '3D playback is unavailable'
      galleryDepthOpening = true
      const { kind, item, folders, at } = selected
      const stillAllowed = () => {
        const current = sharedMedia.catalogAccess()
        return zone === 'infinite-gallery' && galleryRoom.inside && !sorter.hidden && maturity.allows(item.libraryId) &&
          current?.origin === access.origin && current.bearer === access.bearer
      }
      try {
        if (!await connection.authorizeArtSorter() || !stillAllowed()) return 'A private admin session is required for Live 3D'
        const pool = kind === 'image' && folders.length ? await galleryMedia.items(folders, 'image') : []
        if (!stillAllowed() || !sharedMedia.canBrowse() || sharedMedia.privateNow()) return '3D playback is unavailable'
        const siblings = [...new Set([item.itemId, ...pool.filter(p => p.libraryId === item.libraryId).map(p => p.itemId)])].slice(0, 100)
        const head = scene.activeCamera ?? camera
        const forward = head.getForwardRay(1).direction
        galleryDepthPose = toPose(head.globalPosition, Quaternion.RotationAxis(Vector3.Up(), Math.atan2(forward.x, forward.z)))
        galleryDepthSession = item.libraryId + ':' + item.itemId
        const opened = await sharedMedia.openFromBrowser(item.libraryId, kind, item.itemId, siblings, at)
        if (!opened || !stillAllowed()) {
          if (sharedMedia.showing === galleryDepthSession) sharedMedia.closePrivate()
          galleryDepthSession = undefined; galleryDepthPose = undefined
          return '3D playback is unavailable'
        }
        if (kind === 'video') sharedMedia.activate('play')
        if (!sharedMedia.depthView().available) return 'Live 3D unavailable; playing this selection in 2D'
        // The private projection is the focus. The guide remains available on request.
        if (kind === 'image' && immersive) galleryRoom.putBoardAway()
        void sharedMedia.toggleDepthPhoto()
        return 'Opening this selection on your private 3D screen'
      } catch { return '3D playback is unavailable' }
      finally { galleryDepthOpening = false }
    },
  }
  const galleryPanel = createGalleryPanel(element('gallery-panel'), galleryRoom, galleryMedia, () => goGallery(), leaveGallery, galleryDepth)
  const galleryTablet = new GalleryTablet(galleryRoom, galleryMedia, { go: () => goGallery(), leave: leaveGallery, depth: galleryDepth })
  // Every key of the PIN pad is told too: only what may be shown, or which libraries there are, matters to a wall of folders.
  let foldersMay = ''
  maturity.subscribe(() => { const may = maturity.enabled + ':' + maturity.catalogVersion; if (may !== foldersMay) { foldersMay = may; galleryTablet.mediaChanged(); galleryPanel.mediaChanged() } })
  // The city (t-053), Slime City since 2026-12-23: its own space, through its gate in the hall or from the dock.
  let cityHaptic: (side: 'left' | 'right', strength: number) => void = () => {}
  const citySet = new CitySet()
  const city = new SuperfamousCity(scene, canvas, new CityPictures(), citySet, { leave: () => leaveCity(), face: yaw => faceTo(yaw), enter: place => enterRoom(place), haptic: (side, strength) => cityHaptic(side, strength), admin: () => !sorter.hidden, tablet: () => toolkit.showLibrary() }, storage(), { media: galleryMedia, gallery: () => { const seen = new Set<string>(); return galleryRoom.config.groups.flatMap(g => g.program.kind === 'slideshow' ? g.program.folders : []).filter(f => { const key = f.libraryId + ':' + f.folderId; return !seen.has(key) && !!seen.add(key) }).slice(0, 8) } })
  // Every key of the PIN pad is told here too: only what may be shown, or which libraries there are, matters to the city.
  let artMay = ''
  maturity.subscribe(() => { const may = maturity.enabled + ':' + maturity.catalogVersion; if (may !== artMay) { artMay = may; city.artRechecked() } })
  floors.push(city.floor)
  const CITY_GATE = hubGateReturn('superfamous')
  function goCity() { const spot = city.arrival(); standAt(spot.position, spot.target) }
  // Superpowers: the tablet's first tab, and the same on the page (owner direction 2026-12-23).
  const fingers = matchMedia('(pointer: coarse)')
  const flap = new FlapCycle(), wings = new ButterflyWingVisual(scene)
  let wingsOn = false, easyWings = false, wingStroke = 0, wingLanding = false
  const flapButton = element<HTMLButtonElement>('wing-flap')
  flapButton.addEventListener('click', () => { if (!immersive && wingsReady()) wingStroke = 0.28; canvas.focus({ preventScroll: true }) })
  const powers = { wings: (action: 'equip' | 'range') => {
    if (action === 'range') easyWings = !easyWings
    else if (wingWorld(zone)) wingsOn = !wingsOn
    wingStroke = 0; flap.reset()
  }, view: () => {
    const view = !immersive && fingers.matches ? forTouch(city.powers(false), city.lastPower) : city.powers(immersive)
    const wingView = { available: wingWorld(zone), equipped: wingsOn, easy: easyWings }
    if (!soundscapeZone(zone)) return { ...view, wings: wingView }
    return { ...view, wings: wingView, works: true, how: city.equippedMove === 'speed'
      ? zone === 'abyssal' ? 'Speed boosts swimming. Use the usual swim controls.' : immersive ? 'Speed: push the walking stick to run. A jumps.' : fingers.matches ? 'Speed: walk to run. Tap Jump to hop.' : 'Speed: WASD runs. Space jumps.'
      : city.equippedMove === 'jet'
        ? immersive ? 'Jetpack: squeeze a free hand pointed down.' : fingers.matches ? 'Jetpack: hold Fly, then walk to steer.' : 'Jetpack: hold Space and steer with WASD.'
        : city.equippedMove === 'soar'
          ? immersive ? 'True Flight: squeeze to fly where the free hand points.' : fingers.matches ? 'True Flight: hold Rise and steer by walking. Release to land.' : 'True Flight: Space to rise, C to descend, WASD to steer. Release to hover.'
          : 'Speed, Jetpack and True Flight work here. Other powers are not yet available.' }
  }, choose: (id: PowerId) => city.choosePower(id), go: () => { if (zone !== 'superfamous' && !soundscapeZone(zone)) goCity() } }
  toolkit.connectPowers(powers)
  // Zuzu's wasteland, on the far side of the accident in the city's laboratory (owner direction 2026-12-23).
  const wasteSet = new WasteSet(), wasteland = new Wasteland(scene, canvas, wasteSet, { go: place => { const spot = wasteland.spot(place); standAt(spot.position, spot.target); if (immersive) faceTo(Math.atan2(spot.target[0] - spot.position[0], spot.target[2] - spot.position[2])) }, haptic: (side, strength) => cityHaptic(side, strength) }, storage())
  floors.push(wasteland.floor)
  function goWasteland() { const spot = wasteland.arrival(); standAt(spot.position, spot.target) }
  /** Where their eyes were a frame ago, in the metres of whichever side of the tear they are on. */
  let tornAt: { zone: SpaceZone; at: Vec3 } | null = null
  function crossTheTear(here: Vector3) {
    const inCity = zone === 'superfamous' && !ladder.riding ? city.within(here) : null, at = inCity ?? (zone === 'wasteland' && wasteland.isBuilt ? wasteland.local(here) : null), was = tornAt
    tornAt = at && { zone, at: [...at] }
    if (!at || !was || was.zone !== zone) return
    const step = inCity ? through(LAB_RIFT, TOWN_RIFT, was.at, at) : through(TOWN_RIFT, LAB_RIFT, was.at, at)
    if (!step) return
    const high = immersive ? eyeHeight() : 1.65, to = inCity ? wasteland.point([step.to[0], high, step.to[2]]) : cityPoint([step.to[0], high, step.to[2]])
    if (inCity) { stopRiding(); carryTurned(to, step.turn) } else { city.calm(); carryTurned(to, step.turn) }
    if (immersive) scene.activeCamera!.position.y = to[1]
    tornAt = null
    canvas.dataset.torn = String(Number(canvas.dataset.torn ?? 0) + 1)
  }
  // The Abyssal Symphony, behind the sluice where the drains end (resonance-worlds t-009).
  const abyss = new AbyssalSymphony(scene, canvas, { haptic: (side, strength) => cityHaptic(side, strength), music: mediaBrowser, put: (eyes, look, floor) => { standAt(eyes, look, floor); if (immersive) faceTo(Math.atan2(look[0] - eyes[0], look[2] - eyes[2])) } })
  const sluiceGate = new AbyssGate(scene, 0, SLUICE, city.root)
  floors.push(abyss.floor)
  const backToWood = () => {
    const [x, , z] = WOOD_GATE.at
    const spot = cityPoint([x + 3.5, 1.65, z])
    // With their back to the ring: a few steps backwards and they are in the glen again.
    const look = cityPoint([x + 6, 1.65, z])
    city.prepare(); standAt(spot, look); if (immersive) faceTo(Math.atan2(look[0] - spot[0], look[2] - spot[2]))
  }
  const faerie = new FaerieGlen(scene, canvas, { desk: mediaBrowser.desk, pictures: mediaBrowser.pictures, leave: backToWood, use: id => effects.usePreset(id), preset: () => effects.preset(),
    haptic: (side, strength) => cityHaptic(side, strength), put: (eyes, look) => { standAt(eyes, look, GLEN.floor); if (immersive) faceTo(Math.atan2(look[0] - eyes[0], look[2] - eyes[2])) }, rise: high => { if (!immersive) camera.position.y = high } })
  floors.push(faerie.floor)
  const greenGate = MeshBuilder.CreateTorus('entrance-faerie-frequency', { diameter: 2.8, thickness: .16, tessellation: 28 }, scene)
  greenGate.parent = city.root
  greenGate.position.set(WOOD_GATE.at[0], 1.48, WOOD_GATE.at[2])
  greenGate.rotation.x = Math.PI / 2
  const gatePaint = new StandardMaterial('faerie-gate-jade', scene)
  gatePaint.diffuseColor = Color3.FromHexString('#8fe9aa')
  gatePaint.emissiveColor = Color3.FromHexString('#397a56')
  greenGate.material = gatePaint
  greenGate.isPickable = false
  const faerieSign = MeshBuilder.CreatePlane('faerie-entrance-sign', { width: 3, height: .48 }, scene)
  faerieSign.parent = city.root
  faerieSign.position.set(WOOD_GATE.at[0], 3.23, WOOD_GATE.at[2])
  const plaque = new DynamicTexture('faerie-entrance-lettering', { width: 640, height: 96 }, scene, false)
  const lettering = plaque.getContext() as unknown as CanvasRenderingContext2D
  lettering.fillStyle = '#1b2921'; lettering.fillRect(0, 0, 640, 96)
  lettering.strokeStyle = '#8fe9aa'; lettering.lineWidth = 5; lettering.strokeRect(3, 3, 634, 90)
  lettering.font = 'bold 48px Georgia'; lettering.textAlign = 'center'; lettering.textBaseline = 'middle'
  lettering.fillStyle = '#ffefd3'; lettering.fillText('The Faerie Frequency', 320, 50); plaque.update()
  const plaquePaint = new StandardMaterial('faerie-entrance-paint', scene)
  plaquePaint.disableLighting = true; plaquePaint.backFaceCulling = false
  plaquePaint.emissiveColor = Color3.White(); plaquePaint.emissiveTexture = plaque
  faerieSign.material = plaquePaint; faerieSign.isPickable = false
  let woodWas = Infinity
  function goFaerie() {
    const [x, y, z] = GLEN.arrival
    standAt([GLEN.origin[0] + x, y, GLEN.origin[2] + z], [GLEN.origin[0], 1.65, GLEN.origin[2] + 2], GLEN.floor)
    if (immersive) faceTo(0)
  }
  function crossFaerie(here: Vector3) {
    const local = zone === 'superfamous' && !ladder.riding ? city.within(here) : null
    const now = local ? Math.hypot(local[0] - WOOD_GATE.at[0], local[2] - WOOD_GATE.at[2]) : Infinity
    const last = woodWas; woodWas = now
    if (local && local[1] < 3 && now < 1.22 && last >= 1.22 && last < 3.5) { stopRiding(); goFaerie() }
    // Out by the arch, or off between the trees, which all lead back to the same wood.
    if (zone === 'faerie' && spaceZone([here.x, here.y, here.z]) === 'faerie' && leavesGlen(here.x - GLEN.origin[0], here.z - GLEN.origin[2])) backToWood()
  }
  const backToChimera = () => {
    const [x, , z] = CLUB_DOOR.approach
    const spot = cityPoint([x, 1.65, z])
    const look = cityPoint([x + 4, 1.65, z])
    city.prepare(); standAt(spot, look); if (immersive) faceTo(Math.PI / 2)
  }
  const neon = new NeonClub(scene, mediaBrowser.desk, mediaBrowser.pictures, backToChimera, { haptic: (side, strength) => cityHaptic(side, strength), canvas })
  floors.push(neon.floor)
  const [neonX, , neonZ] = CLUB_DOOR.at
  const neonPaint = new StandardMaterial('chimera-neon-entry', scene)
  neonPaint.disableLighting = true
  neonPaint.emissiveColor = Color3.FromHexString('#ff5cb8')
  const neonDoors = [[0, 1.52, -.94, .19, 3.04, .24], [0, 1.52, .94, .19, 3.04, .24], [0, 3.04, 0, .22, .19, 2.13]] as const
  for (const [x, y, z, width, height, depth] of neonDoors) {
    const post = MeshBuilder.CreateBox('chimera-neon-door', { width, height, depth }, scene)
    post.parent = city.root; post.position.set(neonX + x, y, neonZ + z); post.material = neonPaint; post.isPickable = false
  }
  const neonSign = neonPlaque(scene, city.root, 'NEON NEKO UNDERGROUND', [neonX, 3.37, neonZ], 3.04)
  neonSign.rotation.y = Math.PI / 2; neonSign.isPickable = false
  let clubWas: Vec3 | null = null
  function goNeon() {
    const [x, y, z] = CLUB.arrival
    standAt([x + CLUB.origin[0], y, z + CLUB.origin[2]], [CLUB.origin[0], 1.65, CLUB.origin[2] + 8], 0)
    if (immersive) faceTo(0)
  }
  /** The decks when a ray is on them, then a sister, then what the club has of its own, then a screen; and at nothing else the sky or the glass floor. */
  const pressClub = (ray: Ray, side: 'left' | 'right' | null = null) => (!neon.player.aim(ray) && pressDjs(ray)) || neon.press(ray, side) || theatre.press(ray) || neon.send(ray, side)
  function crossNeon(here: Vector3) {
    const local = zone === 'superfamous' && !ladder.riding ? city.within(here) : null
    if (crossesClubDoor(clubWas, local)) { clubWas = null; stopRiding(); goNeon(); return }
    clubWas = local
    if (local && Math.hypot(local[0] - CLUB_DOOR.at[0], local[2] - CLUB_DOOR.at[2]) < 24) neon.prepare()
    // Over the edge of the roof is the street. Whoever has just gone somewhere else from in here is not over the edge.
    if (zone === 'neon' && spaceZone([here.x, here.y, here.z]) === 'neon' && Math.hypot(here.x - CLUB.origin[0], here.z - CLUB.origin[2]) > 26) backToChimera()
  }
  // The Dream Theatre, a picture palace in the clouds: behind its own front on Fuse Street (resonance-worlds t-021).
  const dream = new DreamTheatre(scene, canvas, {
    put: (eyes, look, floor) => { standAt(eyes, look, floor); if (immersive) faceTo(Math.atan2(look[0] - eyes[0], look[2] - eyes[2])); else stopWalking() },
    leave: () => toStreet(DREAM_FRONT), haptic: (side, strength) => cityHaptic(side, strength), music: { desk: mediaBrowser.desk, pictures: mediaBrowser.pictures },
  })
  floors.push(dream.floor)
  const garden = buildStudioWorld(scene, CONSTELLATION_GARDEN)
  floors.push(garden.floor)
  function goGarden() { const { position, target, floor } = studioArrival(CONSTELLATION_GARDEN); standAt(position, target, floor); if (immersive) faceTo(0) }
  const DREAM_FRONT = placeOf('dream-theatre')!
  function goDream() { const { position, target, floor } = dream.arrival(); dream.arrived(); standAt(position, target, floor); if (immersive) faceTo(0) }
  function goAbyss() { const { position, target, floor } = abyss.arrival(); abyss.arrived(); standAt(position, target, floor); if (immersive) faceTo(Math.atan2(target[0] - position[0], target[2] - position[2])) }
  /** The same for the sluice as for the tear: into the ring of water, and out of the other one. */
  let wetAt: { zone: SpaceZone; at: Vec3 } | null = null
  function crossTheSluice(here: Vector3) {
    const inCity = zone === 'superfamous' && !ladder.riding ? city.within(here) : null, at = inCity ?? (zone === 'abyssal' ? abyss.local(here) : null), was = wetAt
    wetAt = at && { zone, at: [...at] }
    if (!at || !was || was.zone !== zone) return
    const step = inCity ? through(SLUICE, SEA_GATE, was.at, at) : through(SEA_GATE, SLUICE, was.at, at)
    if (!step) return
    const high = immersive ? eyeHeight() : 1.65, to = inCity ? abyss.point([step.to[0], high, step.to[2]]) : cityPoint([step.to[0], high, step.to[2]])
    if (inCity) { stopRiding(); abyss.arrived() } else city.calm()
    carryTurned(to, step.turn)
    if (immersive) scene.activeCamera!.position.y = to[1]
    abyss.sound.through()
    wetAt = null
    canvas.dataset.dived = String(Number(canvas.dataset.dived ?? 0) + 1)
  }
  // Nuclear Sunset, at the other end of the drain where Slag Causeway stops (resonance-worlds t-033).
  const backToCauseway = () => { city.prepare(); toStreet(placeOf('sunset')!) }
  const sunset = new SunsetBeach(scene, canvas, { desk: mediaBrowser.desk, pictures: mediaBrowser.pictures, leave: backToCauseway, use: id => effects.usePreset(id), preset: () => effects.preset(),
    haptic: (side, strength) => cityHaptic(side, strength), put: (eyes, look, floor = BEACH.origin[1]) => { standAt(eyes, look, floor); if (immersive) faceTo(Math.atan2(look[0] - eyes[0], look[2] - eyes[2])) }, rise: high => { if (!immersive) camera.position.y = high },
    down: by => { if (immersive) scene.activeCamera!.position.y -= by }, film: () => { const film = sharedMedia.cinemaFrame() ?? guestPresentation.cinemaFrame() ?? guestMedia.cinemaFrame(); return film ? film.source as CanvasImageSource : null } })
  const crabigailMount = new CrabigailMount(monsterSelection(import.meta.env.VITE_SUNSET_CRABIGAIL_LIBRARY, import.meta.env.VITE_SUNSET_CRABIGAIL_ITEM), grant => sunset.selectPrivateCrabigail(grant))
  const tsunamonaMount = new TsunamonaMount(monsterSelection(import.meta.env.VITE_SUNSET_TSUNAMONA_LIBRARY, import.meta.env.VITE_SUNSET_TSUNAMONA_ITEM), grant => sunset.selectPrivateTsunamona(grant))
  const clearSunsetMounts = () => { crabigailMount.clear(); tsunamonaMount.clear() }
  let sunsetRoomConnected = false
  floors.push(sunset.floor)
  const beachGate = new SunsetGate(scene, 0, OUTFALL, city.root, 2.5)
  function goBeach() { const [x, y, z] = BEACH.arrival; standAt(sunset.point([x, y, z]), sunset.point(BEACH.look), BEACH.origin[1]); if (immersive) faceTo(0) }
  /** Through the drain, either way, still walking. */
  let drainAt: { zone: SpaceZone; at: Vec3 } | null = null
  function crossTheDrain(here: Vector3) {
    const inCity = zone === 'superfamous' && !ladder.riding ? city.within(here) : null, at = inCity ?? (zone === 'sunset' ? sunset.local(here) : null), was = drainAt
    drainAt = at && { zone, at: [...at] }
    if (!at || !was || was.zone !== zone) return
    const step = inCity ? through(OUTFALL, BEACH_TEAR, was.at, at) : through(BEACH_TEAR, OUTFALL, was.at, at)
    if (!step) return
    const high = immersive ? eyeHeight() : 1.65, to = inCity ? sunset.point([Math.max(-1.3, Math.min(1.3, step.to[0])), high, step.to[2]]) : cityPoint([step.to[0], high, step.to[2]])
    if (inCity) stopRiding(); else city.calm()
    carryTurned(to, step.turn)
    if (immersive) scene.activeCamera!.position.y = to[1]
    drainAt = null
    canvas.dataset.drained = String(Number(canvas.dataset.drained ?? 0) + 1)
  }
  camera.onAfterCheckInputsObservable.add(() => { if (!immersive && scene.activeCamera === camera && !cubeArena.active && zone === 'sunset' && spaceZone([camera.position.x, camera.position.y, camera.position.z]) === 'sunset') sunset.keepIn(camera.position) })
  /** A press on the beach: the player and what hangs before everything first, then the sisters, then whatever is there. */
  const pressBeach = (ray: Ray, side: 'left' | 'right' | null = null) => (!sunset.player.aim(ray) && pressDjs(ray)) || sunset.press(ray, side) || theatre.press(ray) || sunset.send(ray, side)
  /** Somebody who flies in at speed walks out. */
  function stopRiding() { city.carriedOff(); if (!immersive) stopWalking() }
  /** The room somebody walked into from the city's street: its own doorway leads them back out there. */
  let cityDoor: TownPlace | null = null
  function enterRoom(place: TownPlace) {
    if (place.door.kind === 'studio') { void launchBreakALeg(place); return }
    if (place.door.kind !== 'room') return
    cityDoor = place
    if (place.door.room === 'infinite-gallery') { goGallery(); return }
    if (place.door.room === 'dream-theatre') { goDream(); return }
    const { position, yaw } = ROOM_ENTRY[place.door.room]
    standAt(position, [position[0] + Math.sin(yaw) * 4, position[1], position[2] + Math.cos(yaw) * 4])
    if (immersive) faceTo(yaw)
  }
  /** Back out on the street they came in from. */
  function toStreet(place: TownPlace) {
    cityDoor = null
    const spot = city.outside(place)
    standAt(spot.position, spot.target)
    if (immersive) faceTo(Math.atan2(spot.target[0] - spot.position[0], spot.target[2] - spot.position[2]))
  }
  // WizBattle's arena, under Cube World: its own space, through the sewer mouth in the studio.
  let wizEdges: number | undefined
  let wizHaptic: (side: 'left' | 'right', strength: number) => void = () => {}, wizStow = () => {}
  const wiz = new WizBattle(scene, canvas, { leave: () => leaveWiz(), haptic: (side, strength) => wizHaptic(side, strength), gentle: () => comfort.value === 'gentle', stow: () => wizStow(), friends: () => friends?.lobby() ?? null, invite: () => friends?.inviteToMatch() })
  wiz.onTurn = yaw => { if (immersive) faceTo(yaw) }
  const downToWiz = () => { const spot = wiz.arrival(); standAt(spot.position, spot.target, spot.floor) }
  const wizGate = new WizGate(scene, downToWiz), labDoor = new WizGate(scene, () => { wiz.intoLab(); downToWiz() }, LAB_MOUTH)
  const wizInvite = new GameInvite<WizCard>(scene, element<HTMLButtonElement>('wiz-invite'), {
    name: 'wiz-invite', words: open => open.host + ' opened a WizBattle match. Join', card: WIZ_CARD, paint: (ctx, open) => paintWizCard(ctx, open.host),
    material: (scene, picture) => { const paint = paperMaterial(scene, 'invite'); paint.setTexture('picture', picture); return paint },
  }, open => { if (cubeArena.active) return; wiz.seek(open.id); downToWiz(); canvas.focus() })
  // Friends (docs/invites.md): the link to this room, who is in it, and word of who has just come by the link.
  let friends: Friends | undefined
  let ways: Wayfinder
  const arrivals = new GameInvite<{ id: string; full: boolean; name: string }>(scene, element<HTMLButtonElement>('friend-here'), {
    name: 'friend-here', words: who => who.name + ' is here', card: ARRIVED, paint: (ctx, who) => paintArrived(ctx, who.name),
    material: (scene, picture) => { const paint = paperMaterial(scene, 'friend-here'); paint.setTexture('picture', picture); return paint }, lower: 0.5,
  }, () => { arrivals.heard(null); if (!immersive) pageLayout.showTablet(true); toolkit.showFriends() })
  // Somebody plays music for the whole room (docs/visiting-together.md): asked once, and in every music player after that.
  const songHere = new GameInvite<{ id: string; full: boolean; by: string }>(scene, element<HTMLButtonElement>('song-here'), {
    name: 'song-here', words: song => song.by + ' plays music for the room. Listen along', card: SONG_CARD, paint: (ctx, song) => paintSong(ctx, song.by),
    material: (scene, picture) => { const paint = paperMaterial(scene, 'song-here'); paint.setTexture('picture', picture); return paint }, lower: 0.25,
  }, () => { if (together.view().action === 'join') together.press() })
  let arrivalTimer = 0
  const arrived = (id: number, name: string) => { arrivals.heard([{ id: String(id), full: false, name }]); clearTimeout(arrivalTimer); arrivalTimer = window.setTimeout(() => arrivals.heard(null), 15_000) }
  function leaveWiz() {
    standAt(WIZ_RETURN.position, WIZ_RETURN.target)
    if (immersive) faceTo(Math.atan2(WIZ_RETURN.target[0] - WIZ_RETURN.position[0], WIZ_RETURN.target[2] - WIZ_RETURN.position[2]))
  }
  // Down there the match says where the eyes are: whatever the camera's own keys and mouse did is put back.
  camera.onAfterCheckInputsObservable.add(() => { if (zone === 'wizbattle' && !immersive && scene.activeCamera === camera && camera.position.z > WIZ_SPACE.south) { stopWalking(); wiz.holdEyes(camera) } })
  function leaveCity() { standAt(CITY_GATE.position, CITY_GATE.target) }
  // Finders Keepers: rooms of its own, through the haystack at Slime City Farm, down the plughole behind the circus, or from the dock.
  let huntHaptic: (side: 'left' | 'right', strength: number) => void = () => {}
  const hunt = new FindersKeepers(scene, canvas, HUNT_SPACE.origin, { leave: () => leaveHunt(), haptic: (side, strength) => huntHaptic(side, strength), store: storage() ?? null, step: (x, z) => { camera.position.x += x; camera.position.z += z } })
  const huntInvite = new GameInvite<HuntCard>(scene, element<HTMLButtonElement>('hunt-invite'), {
    name: 'hunt-invite', words: open => open.host + ' could use a hand in ' + jobOf(open)!.room.name.replace(/\W*$/, '') + '. Join', card: HUNT_CARD, paint: (ctx, open) => paintAsk(ctx, open.host, jobOf(open)!.room.name),
    material: (scene, picture) => new HuntPaint(scene).picture('invite', picture), lower: 0.3,
  }, open => { if (cubeArena.active) return; goHunt(open.room as HuntId); hunt.join(open.id); canvas.focus() })
  /** Where somebody was when they left for it: leaving sets them down there again. */
  let huntFrom: { position: Vec3; target: Vec3 } | null = null
  let skyVisit: { zone: SpaceZone; position: Vec3; target: Vec3; floor: number; dome: boolean; returning: boolean } | null = null
  let gameControllersReady = false
  const canPlaySky = () => gameControllersReady && (!!skyVisit || (zone !== 'finders-keepers' && !cubeArena.active && !games.inPlay && !wiz.inPlay))
  function skyGameVisit(dome: boolean) {
    if (!canPlaySky() || skyVisit) return
    const eyes = scene.activeCamera
    if (!eyes) return
    const at = eyes.position, direction = eyes.getForwardRay(1).direction
    skyVisit = { zone, position: [at.x, at.y, at.z], target: [at.x + 4 * direction.x, at.y + 4 * direction.y, at.z + 4 * direction.z], floor: immersive ? at.y - eyeHeight() : 0, dome, returning: false }
    goHunt('stars', undefined, false, 'Return to Holodeck')
    hunt.setFullDome(dome)
    if (immersive) faceTo(0)
    else { sidePanels.close(); blink(canvas) }
    canvas.focus({ preventScroll: true })
  }
  /** Without a room it is the one they were in last. `back` is where they come out again, when that is not where they stand. */
  function goHunt(room?: HuntId, back?: { position: Vec3; target: Vec3 }, quick = false, backLabel?: string) {
    if (zone === 'finders-keepers') return
    const at = scene.activeCamera?.position, ahead = scene.activeCamera?.getForwardRay(1).direction
    huntFrom = back ?? (at && ahead ? { position: [at.x, at.y, at.z], target: [at.x + ahead.x * 4, at.y + ahead.y * 4, at.z + ahead.z * 4] } : null)
    hunt.enter(room, backLabel ?? (zone === 'superfamous' ? 'Back to the city' : 'Back'), quick)
    const [x, y, z] = HUNT_SPACE.origin
    standAt([x, y + 1.6, z], [x, y + 1.35, z + 4])
  }
  function leaveHunt() {
    if (skyVisit) {
      if (skyVisit.returning) return
      const { position, target, floor } = skyVisit
      skyVisit.returning = true; huntFrom = null
      hunt.setFullDome(false)
      standAt(position, target, floor)
      if (immersive) faceTo(Math.atan2(target[0] - position[0], target[2] - position[2]))
      return
    }
    if (!huntFrom) { goCity(); return }
    const { position, target } = huntFrom; huntFrom = null
    standAt(position, target, zone === 'finders-keepers' && !immersive ? 0 : Math.max(0, position[1] - eyeHeight()))
    if (immersive) faceTo(Math.atan2(target[0] - position[0], target[2] - position[2]))
  }
  // The ways in stand in the city: walk into the haystack or the plughole, or point at the hole, the poster or the button beside it.
  const huntDoors = ([['haystack', 'farm'], ['ducks', 'pond'], ['curios', 'curio'], ['stars', 'observatory']] as const).map(([id, at]) => ({ id, door: new HuntDoor(scene, ROOMS.find(room => room.id === id)!, city.outskirts.find(place => place.id === at)!.entrance, cityPoint) }))
  const throughDoor = (id: HuntId, quick = false) => { const { feet, look } = huntDoors.find(d => d.id === id)!.door.entrance; goHunt(id, { position: cityPoint([feet[0], 1.65, feet[2]]), target: cityPoint(look) }, quick) }
  const huntAim = (ray: Ray) => { for (const { id, door } of huntDoors) { const what = door.aim(ray); if (what) return { id, what } } return null }
  /** True when a ray from here means a way in, and not the city's own business. */
  const pressHunt = (ray: Ray) => { const hit = zone === 'superfamous' && !city.away ? huntAim(ray) : null; if (hit) throughDoor(hit.id, hit.what === 'start'); return !!hit }
  camera.onAfterCheckInputsObservable.add(() => { if (!immersive && scene.activeCamera === camera && !cubeArena.active && zone === 'finders-keepers' && camera.position.z < HUNT_SPACE.north) hunt.keepIn(camera.position) })
  // Alien Midwife: one ward, through its own gate in the hall or from the list of places.
  let wardHaptic: (side: 'left' | 'right', strength: number) => void = () => {}
  const ward = new MidwifeWard(scene, canvas, MIDWIFE_SPACE.origin, { leave: () => leaveWard(), haptic: (side, strength) => wardHaptic(side, strength), store: storage() ?? null })
  const WARD_GATE = hubGateReturn('alien-midwife')
  function goWard() { if (zone === 'alien-midwife') return; ward.enter(); const [x, y, z] = MIDWIFE_SPACE.origin; standAt([x, y + 1.55, z - 0.35], [x, y + 1.4, z + 2]); if (immersive) faceTo(0) }
  function leaveWard() { standAt(WARD_GATE.position, WARD_GATE.target); if (immersive) faceTo(Math.atan2(WARD_GATE.target[0] - WARD_GATE.position[0], WARD_GATE.target[2] - WARD_GATE.position[2])) }
  camera.onAfterCheckInputsObservable.add(() => { if (!immersive && scene.activeCamera === camera && !cubeArena.active && zone === 'alien-midwife' && camera.position.z > MIDWIFE_SPACE.south) { stopWalking(); ward.holdEyes(camera) } })
  // The bridge of Rainbow Bullet Hell Space Princess: a captain's chair, through its own gate in the hall or from the list of places.
  let bridgeHaptic: (side: 'left' | 'right', strength: number) => void = () => {}
  const bridge = new PrincessBridge(scene, canvas, PRINCESS_SPACE.origin, { leave: () => leaveBridge(), haptic: (side, strength) => bridgeHaptic(side, strength), store: storage() ?? null, calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches })
  const BRIDGE_GATE = hubGateReturn('princess-bridge')
  function goBridge() { if (zone === 'princess-bridge') return; bridge.enter(); const [x, y, z] = PRINCESS_SPACE.origin; standAt([x, y + 1.2, z], [x, y + 1.15, z + 2]); if (immersive) faceTo(0) }
  function leaveBridge() { standAt(BRIDGE_GATE.position, BRIDGE_GATE.target); if (immersive) faceTo(Math.atan2(BRIDGE_GATE.target[0] - BRIDGE_GATE.position[0], BRIDGE_GATE.target[2] - BRIDGE_GATE.position[2])) }
  camera.onAfterCheckInputsObservable.add(() => { if (!immersive && scene.activeCamera === camera && !cubeArena.active && zone === 'princess-bridge' && camera.position.z > PRINCESS_SPACE.south) { stopWalking(); bridge.holdEyes(camera) } })
  // Alchemy Lab: a round tower with the cauldron in the middle, through its own gate or from the list of places. It is walked in like any room.
  let labHaptic: (side: 'left' | 'right', strength: number) => void = () => {}, labTook = false
  const labStand = ([x, y, z]: Vec3, yaw: number, down = 0.22) => { const [ox, oy, oz] = LAB_SPACE.origin, at: Vec3 = [ox + x, oy + y + 1.6, oz + z]; standAt(at, [at[0] + Math.sin(yaw), at[1] - down, at[2] + Math.cos(yaw)]); if (immersive) faceTo(yaw) }
  const alchemy = new LabRoom(scene, canvas, LAB_SPACE.origin, { leave: () => leaveLab(), haptic: (side, strength) => labHaptic(side, strength), stand: labStand, worn: () => immersive, store: storage() ?? null, calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches })
  const portableCauldron = new PortableCauldron(scene, canvas, alchemy.keeper, alchemy.sounds)
  // In passthrough the same box brings the whole laboratory into somebody's own room (homeLab.ts); what is drawn of it signs in with the room's other effects.
  let homeEffects: ArEffects | undefined
  const homeLab = portableCauldron.around = new HomeLab(scene, canvas, alchemy.keeper, alchemy.sounds, portableCauldron, { haptic: (side, strength) => labHaptic(side, strength), calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches, quiet: () => player.playing, join: parts => homeEffects?.join(parts) ?? false, part: ids => homeEffects?.part(ids) })
  const portableAlchemyMode = () => immersiveAr ? 'ar' as const : immersive ? 'vr' as const : 'desktop' as const
  toolkit.connectAlchemyStation({
    available: () => (immersiveAr || zone !== 'alchemy-lab') && !!scene.activeCamera,
    active: () => portableCauldron.active,
    toggle: () => { const view = scene.activeCamera; if (view && (immersiveAr || zone !== 'alchemy-lab')) portableCauldron.toggle(view, zone, portableAlchemyMode()) },
  })
  if (alchemy.floor) floors.push(alchemy.floor)
  // The Velvet Crypt, where the women of Monstrique perform to whatever is playing (holodeck t-184).
  const CRYPT_GATE = hubGateReturn('velvet-crypt'), crypt = new VelvetCrypt(scene, canvas, { sisters: () => ({ figures: companionFigures, here: mature() ? ['serendipity', 'sabrina'] : ['serendipity'] }), leave: () => leaveCrypt(), calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches })
  floors.push(crypt.floor)
  function goCrypt() { if (zone === 'velvet-crypt') return; void crypt.prepare(); const { position, target, floor } = crypt.arrival(); standAt(position, target, floor); if (immersive) faceTo(0) }
  function leaveCrypt() { standAt(CRYPT_GATE.position, CRYPT_GATE.target); if (immersive) faceTo(Math.atan2(CRYPT_GATE.target[0] - CRYPT_GATE.position[0], CRYPT_GATE.target[2] - CRYPT_GATE.position[2])) }
  const LAB_GATE = hubGateReturn('alchemy-lab')
  function goLab() { if (zone === 'alchemy-lab') return; alchemy.enter(); alchemy.toPot() }
  function leaveLab() { standAt(LAB_GATE.position, LAB_GATE.target); if (immersive) faceTo(Math.atan2(LAB_GATE.target[0] - LAB_GATE.position[0], LAB_GATE.target[2] - LAB_GATE.position[2])) }
  // On the page a press on a globe, the book or a sign is the room's; anywhere else it looks round or walks, as everywhere.
  scene.onPrePointerObservable.add(info => {
    if (immersive || cubeArena.active || scene.activeCamera !== camera) return
    if (portableCauldron.active && info.type === PointerEventTypes.POINTERDOWN && (info.event as PointerEvent).button === 0) {
      const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, camera)
      if (portableCauldron.pick(ray)) { info.skipOnPointerObservable = true; return }
    }
    if (zone !== 'alchemy-lab') return
    const event = info.event as PointerEvent, kind = info.type === PointerEventTypes.POINTERDOWN ? 'down' : info.type === PointerEventTypes.POINTERUP ? 'up' : 'move'
    if (kind !== 'move' && event.button !== 0) return
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, camera), took = alchemy.pointer(kind, ray.origin, ray.direction, scene.pointerX, scene.pointerY), mouse = camera.inputs.attached.mouse as unknown as { buttons: number[] } | undefined
    if (kind === 'down') { labTook = took; if (mouse && took) mouse.buttons = [] } else if (kind === 'up' && mouse) mouse.buttons = [0, 1, 2]
  }, PointerEventTypes.POINTERDOWN | PointerEventTypes.POINTERUP | PointerEventTypes.POINTERMOVE)
  // On the page the camera's own small step becomes flight: the arrow and letter keys, plus these.
  const cityKeys = new Set<string>(), cityBefore = Vector3.Zero(), AHEAD_ON_PAGE = Vector3.Forward()
  const SPELLS = ['fire', 'stone', 'ice'] as const
  let spellsOn = 0
  const cityWebHeld = cityWebInput(canvas, () =>
    zone === 'superfamous' && !immersive && !cubeArena.active &&
    scene.activeCamera === camera && camera.inputs.attachedToElement && !games.inPlay,
  )
  const motionBlocked = () => cubeArena.active || !!sidePanels.covered || games.inPlay || toys.inPlay || desktopScreen.showing
  const powerPace = () => soundscapePace(zone, city.equippedMove, comfort.value === 'gentle', motionBlocked())
  const flatPowerJump = new SoundscapeJump(), xrPowerJump = new SoundscapeJump()
  const flatPowerJet = new SoundscapeJet(), xrPowerJets = { left: new SoundscapeJet(), right: new SoundscapeJet() }
  const wingsReady = () => wingsOn && wingWorld(zone) && !motionBlocked() && !ladder.riding
  const jetReady = () => !wingsOn && soundscapeZone(zone) && city.equippedMove === 'jet' && !motionBlocked()
  const flightReady = () => !wingsOn && soundscapeZone(zone) && city.equippedMove === 'soar' && !motionBlocked()
  const flatFlight = new SoundscapeJet(), xrFlight = { left: new SoundscapeJet(), right: new SoundscapeJet() }
  let jetThrottle = 0, flightLift: number | null = null
  const powerButtons = new PowerButtons(element('power-move'), element('power-big'), cityKeys, () => {
    if (!fingers.matches || immersive) return null
    if (zone === 'superfamous' && city.isBuilt) return city.buttons
    return jetReady() || flightReady() || (powerPace() > 1 && zone !== 'abyssal') ? { ...city.buttons, move: city.equippedMove, mobilityOnly: true } : null
  }, () => { if (zone === 'superfamous') city.bigPower(); canvas.focus() })
  window.addEventListener('keydown', event => {
    if (event.code !== 'Escape' || event.defaultPrevented || !skyVisit || skyVisit.returning || immersive || document.pointerLockElement) return
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable=true]')) return
    event.preventDefault(); leaveHunt(); sidePanels.close(); blink(canvas); canvas.focus({ preventScroll: true })
  })
  canvas.addEventListener('keydown', event => {
    if (!event.repeat && !immersive && toys.key(event.code)) return
    cityKeys.add(event.code)
    if (event.code === 'Space' && !immersive && wingsReady() && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) { wingStroke = 0.28; event.preventDefault() }
    if (zone === 'wasteland' && (event.code === 'KeyC' || event.code === 'KeyR')) wasteland.key(event.code === 'KeyC' ? 'duck' : 'load', true)
    if (soundscapeZone(zone) && event.code === 'Space') event.preventDefault()
    if (zone !== 'superfamous') return
    if (event.code === 'Space') event.preventDefault()
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    // What each key is for is written once, in the table that the maps on the tablet are drawn from too (controls.ts).
    const act = actOf('city', event.code)
    if (act === 'pick') city.choose(keysOf('city', act).indexOf(event.code) + 1)
    else if (act === 'deck') city.toggleDeck()
    else if (act === 'big') city.bigPower()
    else if (act === 'hover') city.toggleHover()
    else if (act === 'fire') city.spell(SPELLS[keysOf('city', act).indexOf(event.code)]!)
    else if (act === 'next-spell') city.spell(SPELLS[spellsOn = (spellsOn + 1) % SPELLS.length]!)
    else if (act === 'race') city.startRace()
    else if (act === 'next-move' || act === 'next-power') nextPower(act === 'next-move')
  })
  /** The way to move, or the power, after the one that is chosen now. */
  function nextPower(moves: boolean) {
    const cards = city.powers(false).cards.filter(card => (card.slot === 'mobility') === moves && !card.hidden), at = cards.findIndex(card => moves || !canvas.dataset.superfamousAct ? card.picked : card.id === canvas.dataset.superfamousAct)
    const next = cards[(at + 1) % cards.length]
    if (next) city.choosePower(next.id)
  }
  window.addEventListener('keyup', event => { cityKeys.delete(event.code); if (event.code === 'KeyC') wasteland.key('duck', false); if (event.code === 'KeyR') wasteland.key('load', false) })
  window.addEventListener('blur', () => { cityKeys.clear(); wasteland.key('duck', false); wasteland.key('load', false) })
  /** The Space Couch's house in the city: where its door is, how the city lies round the room, and whether the door is open. */
  const HOUSE_DOOR = cityPoint([HOUSE.door[0], HOUSE.floor, HOUSE.door[2]]), COUCH_ROUND = cityRound(COUCH_DOOR.at, COUCH_DOOR.yaw)
  let houseOpen = false
  /** The ladder between the city's alley and Slime City. */
  const ladder = new ManholeRide()
  camera.onAfterCheckInputsObservable.add(() => {
    const cityLine = cityWebHeld()
    if (!ladder.riding && !immersive && scene.activeCamera === camera && !cubeArena.active && city.isInside && camera.position.x > CITY_SPACE.west) {
      if (!heldMove && !play.walking && !holds(cityKeys, 'city', 'walk')) {
        camera.position.x = cityBefore.x
        camera.position.z = cityBefore.z
        camera.cameraDirection.set(0, 0, 0)
        camera.movement.resetPanVelocity()
      }
      city.desktop(camera.position, cityBefore, camera.getDirection(AHEAD_ON_PAGE), { up: holds(cityKeys, 'city', 'up'), down: holds(cityKeys, 'city', 'down'), fast: holds(cityKeys, 'city', 'fast'), line: holds(cityKeys, 'city', 'line') || cityLine }, engine.getDeltaTime() / 1000)
    }
    if (!immersive && scene.activeCamera === camera && !cubeArena.active && abyss.isInside && spaceZone([camera.position.x, camera.position.y, camera.position.z]) === 'abyssal')
      abyss.desktop(camera.position, cityBefore, camera.getDirection(AHEAD_ON_PAGE), { up: holds(cityKeys, 'abyss', 'up'), down: holds(cityKeys, 'abyss', 'down'), fast: holds(cityKeys, 'abyss', 'fast') }, engine.getDeltaTime() / 1000, comfort.value === 'gentle', powerPace() * (flightReady() ? 1.35 : 1), jetThrottle)
    if (!immersive && scene.activeCamera === camera && !cubeArena.active && zone === 'dream-theatre') dream.desktop(camera.position)
    cityBefore.copyFrom(camera.position)
  })
  // Going to a place from the page's Places list or the tablet's Places tab, and the page's tap on the ground (owner direction 2026-12-23).
  const sidePanels = createSidePanels({ covered: by => {
    // A screen selection or other explicit request for a sheet brings the tablet
    // itself out, never an orphaned panel beside the world.
    if (by && !immersive && !tabletOut()) pageLayout.showTablet(true)
    coverTablet()
  } })
  /** The tablet's face makes way for the page that lies on it. In a headset there is no page, so there it never does. */
  function coverTablet() { const by = sidePanels.covered; toolkit.cover(!by || immersive || !tabletOut() ? null : by === 'account-panel' ? 'account' : 'more') }
  /** The city's own place to go on to, once it stands. */
  let wanted: string | null = null
  /** There, and in a headset turned to what they came for. */
  function land(position: Vec3, target: Vec3) {
    standAt(position, target)
    if (immersive) faceTo(Math.atan2(target[0] - position[0], target[2] - position[2]))
  }
  function goCatStarter() {
    const floor = catStarter.prepare()
    if (!floors.includes(floor)) { floors.push(floor); teleportSurfaces?.addFloorMesh(floor) }
    land(CAT_ARRIVAL.position, CAT_ARRIVAL.target)
  }
  const catPlayground = element('cat-playground')
  catPlayground.addEventListener('click', launchCatPlayground)
  const slimeStudio = element('slime-studio')
  slimeStudio.addEventListener('click', () => { void launchBreakALeg() })
  const studioLaunch = element('studio-launch')
  const studioLaunchButton = element<HTMLButtonElement>('studio-launch-open')
  let studioReturn: Parameters<typeof rememberFlatGameReturn>[0] | undefined
  let studioHandoff = false
  function openBreakALeg() {
    if (!studioReturn || immersive || immersiveAr) return
    rememberFlatGameReturn(studioReturn)
    window.location.assign(breakALegTarget(window.location.href).href)
  }
  studioLaunchButton.addEventListener('click', openBreakALeg)
  element('studio-launch-cancel').addEventListener('click', () => {
    studioReturn = undefined
    studioLaunch.hidden = true
    canvas.focus({ preventScroll: true })
  })
  async function launchBreakALeg(door?: TownPlace) {
    if (cubeArena.active || ladder.riding || studioHandoff || !studioLaunch.hidden) return
    if (door) {
      const spot = city.outside(door)
      studioReturn = { at: spot.position, look: spot.target }
    } else {
      const viewer = immersiveAr ? camera : scene.activeCamera ?? camera
      const at = viewer.position, to = at.add(viewer.getForwardRay(2).direction.scale(2))
      studioReturn = { at: [at.x, at.y, at.z], look: [to.x, to.y, to.z] }
    }
    if (!immersive && !immersiveAr) { openBreakALeg(); return }
    studioHandoff = true
    try {
      if (!await finishXRForSorter?.()) {
        studioReturn = undefined
        xrStatus.textContent = 'Break a Leg opens in the browser. Leave immersion and try again.'
        return
      }
      studioLaunch.hidden = false
      studioLaunchButton.focus()
    } finally { studioHandoff = false }
  }
  function launchCatPlayground() {
    if (zone !== 'cat-room-starter' || startAt !== 'cat-room' || cubeArena.active || ladder.riding) return
    if (immersive || immersiveAr) {
      xrStatus.textContent = 'Cat Room Playground is browser play. Open it from the Cat Room in browser mode.'
      return
    }
    const at = camera.position, to = at.add(camera.getForwardRay(2).direction.scale(2))
    rememberFlatGameReturn({ at: [at.x, at.y, at.z], look: [to.x, to.y, to.z] })
    window.location.assign(breakALegTarget(window.location.href, 'cat-room-playground').href)
  }
  function goPlace(id: string) {
    if (id === 'cat-room-playground') { launchCatPlayground(); return }
    if (id === 'break-a-leg') { void launchBreakALeg(); return }
    if (immersiveAr) { xrStatus.textContent = 'Exit AR to travel to another place.'; return }
    if (cubeArena.active || ladder.riding) return
    const place = placeOf(id), from = zone, byStreet = !!cityDoor
    wanted = null; cityDoor = null
    if (!immersive) blink(canvas)
    if (id === 'city') goCity()
    else if (id === 'hall') { if (from === 'superfamous') leaveCity(); else if (from === 'infinite-gallery' && !galleryFromCity && !byStreet) leaveGallery(); else land(HUB_SPAWN.position, HUB_SPAWN.target) }
    else if (id === 'cat-room-starter' && startAt === 'cat-room') goCatStarter()
    else if (id === 'finders-keepers') goHunt()
    else if (id === 'alien-midwife') goWard()
    else if (id === 'princess-bridge') goBridge()
    else if (id === 'alchemy-lab') goLab()
    else if (id === 'velvet-crypt') goCrypt()
    else if (id === 'slime-city') { slimeRoom.prepare(); land(slimeCityPoint([0, 1.65, 1.2]), slimeCityPoint([0, 1.5, 6])) }
    else if (id === 'space-couch') land(couchPoint([0, 1.65, COUCH_ENTRY_DEPTH]), couchPoint([0, 1.4, COUCH_ENTRY_DEPTH + 4]))
    else if (id === 'zuzu-wasteland') goWasteland()
    else if (id === 'abyssal') goAbyss()
    else if (id === 'faerie') goFaerie()
    else if (id === 'neon') goNeon()
    else if (id === 'sunset') goBeach()
    else if (id === CONSTELLATION_GARDEN.id) goGarden()
    // Leaving the gallery leads back to the city or the hall, whichever they came from.
    else if (id === 'infinite-gallery') goGallery()
    else if (place?.door.kind === 'room') enterRoom(place)
    else if (place) { if (from !== 'superfamous') goCity(); wanted = id }
    canvas.dataset.wentTo = id
    sidePanels.close()
    // Somebody who goes somewhere wants to see it.
    if (!immersive) { pageLayout.showScreen(true); canvas.focus({ preventScroll: true }) }
  }
  const placesPanel = createPlacesPanel(goPlace)
  // The same on the tablet, in the hand and on the page (owner direction 2026-12-23: "teleport to any main locale").
  const visitorPlaces = placeGroups(false, startAt === 'cat-room'), adminPlaces = placeGroups(true, startAt === 'cat-room')
  const catVisitorPlaces = placeGroups(false, true, true), catAdminPlaces = placeGroups(true, true, true)
  toolkit.connectPlaces({ groups: () => {
    const admin = !sorter.hidden && !sorter.disabled
    return zone === 'cat-room-starter' && startAt === 'cat-room' && !immersive && !immersiveAr
      ? admin ? catAdminPlaces : catVisitorPlaces
      : admin ? adminPlaces : visitorPlaces
  }, here: () => HERE[zone] ?? zone, go: goPlace, way: what => ways.act(what),
    world: () => { const at = ways?.here(), ahead = scene.activeCamera?.getForwardRay(1).direction; return at && { ...at, you: at.you && { ...at.you, yaw: ahead ? Math.atan2(ahead.x, ahead.z) : 0 } } } })
  const goBack = element<HTMLButtonElement>('go-back')
  goBack.addEventListener('click', () => { if (zone === 'cat-room-starter') goCity(); else if (zone === 'finders-keepers') leaveHunt(); else if (zone === 'alien-midwife') leaveWard(); else if (zone === 'princess-bridge') leaveBridge(); else if (zone === 'alchemy-lab') leaveLab(); else if (zone === 'velvet-crypt') leaveCrypt(); else if (zone === 'infinite-gallery') leaveGallery(); else if (zone === 'neon') backToChimera(); else if (zone === 'sunset') backToCauseway(); else if (zone === 'dream-theatre') toStreet(DREAM_FRONT); if (!immersive) blink(canvas); canvas.focus() })
  const TAP_KEY = 'holodeck-tap-to-go', tapButton = element<HTMLButtonElement>('tap-to-go')
  let tapToGo = storage()?.getItem(TAP_KEY) !== 'off'
  const showTap = () => { tapButton.setAttribute('aria-pressed', String(tapToGo)); tapButton.textContent = 'Tap to go: ' + (tapToGo ? 'on' : 'off') }
  showTap()
  tapButton.addEventListener('click', () => {
    tapToGo = !tapToGo; showTap()
    try { storage()?.setItem(TAP_KEY, tapToGo ? 'on' : 'off') } catch { /* a private window keeps it for the visit */ }
  })
  /** A tap that nothing else answered: if it is at the ground, they go there, still looking the same way. */
  function tapGround(): boolean {
    if (immersive || !tapToGo || cubeArena.active || selectedId || scene.activeCamera !== camera) return false
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, camera)
    if (zone === 'space-couch' ? spaceCouch.seated : zone === 'infinite-gallery' ? galleryRoom.movement !== 'walk' : zone === 'wizbattle' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'princess-bridge' || zone === 'superfamous') return false
    const to = zone === 'wasteland' ? wasteland.groundAt(ray) : zone === 'abyssal' ? abyss.groundAt(ray) : floorUnder(scene, ray, floors)
    if (!to) return false
    stopWalking()
    camera.position.set(to[0], zone === 'wasteland' || zone === 'abyssal' || zone === 'dream-theatre' ? to[1] + 1.65 : camera.position.y, to[2])
    if (zone === 'abyssal') abyss.arrived()
    if (zone === 'dream-theatre') dream.arrived()
    cityBefore.copyFrom(camera.position)
    wentByTap()
    return true
  }
  function wentByTap() { blink(canvas); canvas.dataset.tapsGone = String(Number(canvas.dataset.tapsGone ?? 0) + 1) }
  // ----- keys and gamepads (Conductor holodeck/t-159) -----
  /** Which of the maps in controls.ts holds where they are now. */
  function stands(): PlaceId {
    if (cubeArena.active) return 'cube'
    if (games.hasKeys || (immersive && games.inPlay)) return 'screen'
    if (zone === 'superfamous') return 'city'
    if (zone === 'wizbattle') return 'wizbattle'
    if (zone === 'abyssal') return 'abyss'
    if (zone === 'space-couch' && spaceCouch.seated) return 'couch'
    if (zone === 'finders-keepers') return 'hunt'
    if (zone === 'alien-midwife') return 'ward'
    if (zone === 'princess-bridge') return 'bridge'
    if (zone === 'alchemy-lab') return 'lab'
    if (zone === 'wasteland' && wasteland.armed) return 'guns'
    if (zone === 'band-stage' && bandRoom.nightOn) return 'stage'
    return 'walk'
  }
  /** Whether there is an item from the Assets tab in a hand; its map opens first then. */
  let toyInHand = () => false
  const toolkitKeys = new TabletKeys(toolkit.byKeys, element('tablet-mark'), () => canvas.focus({ preventScroll: true }))
  /** The tablet beside the picture, out and holding the keys. */
  function takeTablet() { if (!tabletOut()) element<HTMLButtonElement>('flat-tablet-toggle').click(); toolkitKeys.take() }
  function showControls() { sidePanels.close(); toolkit.showControls(); takeTablet() }
  // A press on the tablet by mouse or finger leaves the keys with the picture.
  toolkit.byKeys.face.addEventListener('mousedown', event => event.preventDefault())
  const padWay = Vector3.Zero(), padEyes = {
    turn: (yaw: number, tilt: number) => {
      if (camera.rotationQuaternion) { camera.rotation.copyFrom(camera.rotationQuaternion.toEulerAngles()); camera.rotationQuaternion = null as unknown as Quaternion }
      camera.rotation.y += yaw
      camera.rotation.x = Math.max(-1.45, Math.min(1.45, camera.rotation.x + tilt))
    },
    // The same step that the camera's own keys take.
    walk: (side: number, ahead: number) => {
      const speed = camera._computeLocalCameraSpeed()
      for (const [axis, much] of [[Vector3.RightReadOnly, side], [AHEAD_ON_PAGE, ahead]] as const) { camera.getDirectionToRef(axis as Vector3, padWay); camera.cameraDirection.addInPlace(padWay.scaleInPlace(much * speed)) }
    },
  }
  const wardEyes = { turn: (yaw: number, tilt: number) => ward.look(yaw, tilt), walk: () => {} }, bridgeEyes = { turn: (yaw: number, tilt: number) => bridge.look(yaw, tilt), walk: () => {} }
  let typingOnPc = false
  const play = new PadPlay(canvas, toolkit.byKeys.face, element('aim-ring'), {
    place: () => toolkitKeys.on ? 'tablet' : stands(),
    // The ward has eyes of its own, and holds the camera to them.
    eyes: () => zone === 'alien-midwife' ? wardEyes : zone === 'princess-bridge' ? bridgeEyes : scene.activeCamera === camera && !cubeArena.active && !ladder.riding ? padEyes : null,
    act: name => {
      if (name === 'tablet') takeTablet()
      else if (name === 'controls') showControls()
      else if (name === 'leave') { if (games.hasKeys) games.blur(); else if (!goBack.hidden) goBack.click(); else return false }
      else if (name === 'play' || name === 'next') return mediaBrowser.quickAction(name === 'play' ? 'toggle' : 'next')
      else if (name === 'page-on' || name === 'page-back') { if (!mediaBrowser.comicView()) return false; mediaBrowser.comicActivate(name === 'page-on' ? 'next' : 'previous') }
      else return false
      return true
    },
    tablet: toolkitKeys,
    asks: toolkit.byKeys.asks, take: toolkit.byKeys.take, typing: () => typingOnPc,
  })
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-controls]')) button.addEventListener('click', showControls)
  toolkit.connectControls(() => ({ place: toyInHand() ? 'toys' : stands(), used: immersive ? 'motion' : play.used, pad: play.pad?.kind ?? null, stranger: play.stranger, bare: (canvas.dataset.bareHands ?? 'none') !== 'none' }))
  const posterWall = new PosterWall(scene, canvas, mediaBrowser)
  const comicStand = new ComicStand(scene, canvas, action => mediaBrowser.comicActivate(action))
  const comicEyes = () => {
    const eyes = scene.activeCamera
    return eyes ? { head: eyes.globalPosition, ahead: eyes.getDirection(Vector3.Forward()), floor: eyes.globalPosition.y - eyeHeight() } : undefined
  }
  // The music player that stands in a joined room (resonance-worlds t-005); each music world has the same one in a body of its own.
  const jukebox = new WorldPlayer(scene, mediaBrowser.desk, mediaBrowser.pictures, JUKEBOX, 'jukebox', jukeboxCase)
  let jukeboxFor: Pose | 'crypt' | undefined, jukeboxSaid = 0
  function updateJukebox(now: number) {
    // The Velvet Crypt has the same one by the door, for everybody, joined or not.
    const spawn = cubeArena.active ? undefined : zone === 'velvet-crypt' ? 'crypt' : current?.roomId ? current.scene.spawn : undefined
    if (spawn !== jukeboxFor) {
      jukeboxFor = spawn
      if (spawn === 'crypt') jukebox.stand(crypt.jukebox.position, Quaternion.RotationAxis(Vector3.Up(), crypt.jukebox.yaw))
      else if (spawn) { const { position: [x, y, z], rotation: [a, b, c, d] } = jukeboxPose(spawn); jukebox.stand(new Vector3(x, y, -z), new Quaternion(-a, -b, c, d)) }
      else { jukebox.away(); delete canvas.dataset.jukebox }
    }
    if (!spawn) return
    jukebox.update(scene.activeCamera?.globalPosition, now)
    if (now - jukeboxSaid < 200) return
    jukeboxSaid = now
    // For the browser smoke and support: what it shows, and where its keys fall on the page.
    canvas.dataset.jukebox = JSON.stringify({ ...mediaBrowser.deskSnapshot(), ...(immersive ? jukebox.places() : { points: jukebox.points(canvas) }) })
  }
  // Inside 180°/360° video only the hands, tablet, help card and captions stay
  // visible (t-030); the XR session fills in its controllers once it starts.
  let xrOverlayRoots: () => Node[] = () => []
  const handsAndTools = () => {
    const roots: Node[] = xrOverlayRoots()
    for (const name of ['private-tool-tablet', 'xr-help']) { const node = scene.getNodeByName(name); if (node) roots.push(node) }
    return roots
  }
  const cinema = new CinemaScreen(scene, canvas, 'kind-robots-nexus', handsAndTools)
  const portableMedia = new PortableMedia(scene, canvas)
  let pocketFrameReady = false
  toolkit.connectPortable({
    state: () => portableMedia.status,
    toggle: () => {
      const stowing = portableMedia.status === 'away'
      portableMedia.toggle(scene.activeCamera)
      if (stowing) pocketClip.stop()
    },
    pocket: () => pocketClip.state,
    choose: () => {
      const choosing = pocketClip.choose()
      if (choosing) portableMedia.putAway()
      return choosing
    },
    playPause: () => pocketClip.toggle(),
    stop: () => { pocketClip.stop(); portableMedia.putAway() },
  })
  mediaBrowser.pocketSelection = {
    choosing: () => pocketClip.state === 'choose',
    pick: (library, item, title) => { void pocketClip.pick({ library, item, title }); toolkit.showMedia() },
  }
  bandRoom.hands = handsAndTools
  sharedMedia.onRecenter(() => cinema.stereo.recenter())
  cinema.station.setStyle(toolkit.connectStation(style => cinema.station.setStyle(style)))
  toolkit.connectMedia(sharedMedia)
  toolkit.connectReturn(() => sharedMedia.insideCinema || mediaBrowser.modelOpen || guestMedia.modelOpen, () => {
    if (sharedMedia.insideCinema) sharedMedia.returnToRoom()
    else if (guestMedia.modelOpen) guestMedia.closeModel()
    else mediaBrowser.closeModel()
  })
  /** How high this viewer's eyes are above the floor they stand on. */
  let eyeHeight = () => 1.6
  /** Whether the headset is on and showing this. */
  let headsetAwake = () => true
  // The hand whose thumbstick is scrolling the library right now (set each headset frame below).
  let libraryStick: 'left' | 'right' | undefined
  const librarySurface = () => mediaBrowserAvailable ? mediaBrowser : guestMedia
  toolkit.connectLibrary({
    tabletSnapshot: () => {
      const lib = librarySurface().tabletSnapshot()
      const room = !lib.playing && sharedMedia.roomTransport()
      return { ...lib, ...(room ? { title: undefined, detail: undefined, ...room } : {}) }
    },
    tabletActivate: action => {
      if (!librarySurface().tabletSnapshot().playing && sharedMedia.activateRoomTransport(action)) return
      librarySurface().tabletActivate(action)
    },
    seekFraction: fraction => {
      if (!librarySurface().tabletSnapshot().playing && sharedMedia.roomTransport()) sharedMedia.seekRoomFraction(fraction)
      else librarySurface().seekFraction(fraction)
    },
    shelves: () => librarySurface().mediaShelves(), openLibraryHome: () => { if (mediaBrowserAvailable) mediaBrowser.openLibraryHome() }, openShelf: id => { if (mediaBrowserAvailable) mediaBrowser.openCategory(id) }, shuffleAll: () => { if (mediaBrowserAvailable) mediaBrowser.shuffleAll() },
    tiles: () => librarySurface().tiles(),
    get pictures() { return librarySurface().pictures },
  })
  // The wall as your own big screen: called from the tablet to where you stand.
  toolkit.connectWall({ state: () => mediaBrowserAvailable ? posterWall.reach : 'none',
    toggle: () => {
      const eyes = scene.activeCamera
      if (posterWall.reach === 'away') posterWall.putAway()
      else if (eyes) posterWall.call(eyes.globalPosition, eyes.getDirection(Vector3.Forward()), eyes.globalPosition.y - eyeHeight())
    } })
  // Hands and bodies that make light (resonance-worlds t-006): the headset's own, filled in once a session starts, or the page's pointer and three keys.
  const deskBody = new DeskBody(), pointerRay = { from: [0, 0, 0] as Vec3, way: [0, 0, 1] as Vec3 }
  let headsetHands: (() => Pick<BodySample, 'left' | 'right'>) | null = null
  /** Where hands have other work: powers, a game, instruments, a film, the PC. */
  const handsTaken = () => ['superfamous', 'wizbattle', 'finders-keepers', 'alien-midwife', 'alchemy-lab', 'princess-bridge', 'band-stage'].includes(zone) || cubeArena.active || ladder.riding || wasteland.armed || spaceCouch.inPlay || games.inPlay || toys.inPlay || sharedMedia.sounding || desktopScreen.showing
  /** The music worlds' speed test (resonance-worlds t-025), once everything it goes to is here. */
  let worldSpeed: WorldSpeedTest | undefined
  function bodySamples(deltaMs: number): MotionSamples | null {
    const eyes = scene.activeCamera, here = eyes?.position
    if (!eyes || !here || (handsTaken() && !worldSpeed?.running)) return null
    const ahead = eyes.getDirection(AHEAD_ON_PAGE), flies = zone === 'abyssal' || zone === 'infinite-gallery' && galleryRoom.movement !== 'walk'
    const body = { eyes: [here.x, here.y, here.z] as Vec3, yaw: Math.atan2(ahead.x, ahead.z), floor: zone === 'abyssal' ? abyss.flatFloor(here) : flies ? null : Math.round((here.y - hop.high - (immersive ? eyeHeight() : 1.65)) * 10) / 10 }
    const tested = worldSpeed?.body(body.eyes, body.yaw, body.floor)
    if (tested) return { me: tested }
    let me: BodySample
    if (immersive) me = { ...body, left: null, right: null, ...headsetHands?.() }
    else {
      const { origin, direction } = scene.createPickingRay(scene.pointerX, scene.pointerY, null, eyes)
      pointerRay.from = [origin.x, origin.y, origin.z]; pointerRay.way = [direction.x, direction.y, direction.z]
      me = deskBody.step(cityKeys, pointerRay, body, deltaMs)
    }
    const others: { who: string; sample: BodySample; far: number }[] = []
    for (const [who, { head, left, right }] of avatars) {
      const far = Vector3.Distance(head.position, here), q = head.rotationQuaternion
      if (far > 9 || !q || spaceZone([head.position.x, head.position.y, head.position.z]) !== zone) continue
      const hand = (mesh: typeof left) => mesh.isEnabled() ? handSample(mesh.position, AHEAD_ON_PAGE, false, false) : null
      others.push({ who, far, sample: { eyes: [head.position.x, head.position.y, head.position.z], yaw: Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), floor: body.floor, left: hand(left), right: hand(right) } })
    }
    return { me, others: others.sort((a, b) => a.far - b.far), things: immersive ? toys.carried.map(thing => ({ ...thing, beside: body.eyes })) : [] }
  }
  // Theatre screens in the music worlds (resonance-worlds t-020): they show what the film player shows, or the cover of the music.
  const modernQuest = isModernQuest(navigator.userAgent)
  const chooseVideo = () => { if (guestPresentation.join('watch')) return; if (immersive || tabletOut()) toolkit.showLibrary(true); else if (mediaBrowserAvailable) void mediaBrowser.open(); else { toolkit.showLibrary(); takeTablet() } }
  const theatre = new Theatre(scene, canvas, {
    toggle: () => {
      if (guestPresentation.canWatch) { guestPresentation.join('watch'); return }
      if (zone === 'dream-theatre' && !sharedMedia.cinemaShowing && guestMedia.cinemaShowing) guestMedia.tabletActivate('lib-toggle')
      else mediaBrowser.quickAction('toggle')
    },
    library: chooseVideo,
    change: patch => effects.change(patch),
  })
  const theatreAt = (): Vec3 => zone === 'abyssal' ? ABYSS_SPACE.origin : zone === 'faerie' ? GLEN.origin : zone === 'neon' ? [...CLUB.origin] : zone === 'sunset' ? BEACH.origin : zone === 'dream-theatre' ? [...DREAM.origin] : [0, 0, 0]
  const screenHere = () => { const eyes = scene.activeCamera; if (eyes) theatre.bring(effects.world, theatreAt(), eyes.globalPosition, eyes.getDirection(Vector3.Forward())) }
  // Finding one's way in them (resonance-worlds t-029): the guide board by the way in, the mark over the music player, and the screen's own sign and bar.
  const worldPictures = new PlacePictures(512)
  ways = new Wayfinder(scene, canvas, {
    go: goPlace, choose: chooseVideo, here: screenHere, change: patch => effects.change(patch), toggle: () => { if (!guestPresentation.join('listen')) mediaBrowser.quickAction('toggle') }, next: () => mediaBrowser.quickAction('next'),
    join: () => { if (immersive) toolkit.showAccount(); else sidePanels.show('account-panel') },
    toPlayer: (feet, look) => { if (zone === 'abyssal') abyss.arrived(); if (zone === 'dream-theatre') dream.arrived(); standAt([feet[0], feet[1] + (immersive ? eyeHeight() : 1.65), feet[2]], look, feet[1]); if (immersive) faceTo(Math.atan2(look[0] - feet[0], look[2] - feet[2])) },
    picture: id => worldPictures.get(MUSIC_WORLDS.find(place => place.id === id)!), pictures: () => worldPictures.revision,
  })
  /** A press on any of it. Whoever stands at the player's open face presses that, and nothing behind it. */
  const pressWay = (ray: Ray) => !cubeArena.active && !worldSpeed?.running && !({ abyssal: abyss, faerie, neon, sunset, 'dream-theatre': dream } as Record<string, { player: { aim(ray: Ray): boolean } }>)[zone]?.player.aim(ray) && ways.press(ray)
  const playOn = new PlayOn()
  mediaBrowser.followsFilm = seconds => theatre.playsFilm && seconds <= MUSIC_VIDEO && effects.resolved().screenAfter !== 'stop'
  mediaBrowser.filmAfter = (library, ids, ended) => playOn.next(library, ids, ended, effects.resolved().screenAfter)
  // The Resonance Engine (t-105, resonance-worlds t-002): hears the music player, the shared media element and the band, on this client only.
  const resonance = createRoomResonance({ scene, canvas, sky: roomSky, ambient, profiles: effects,
    music: () => player.heard(),
    video: document.querySelector<HTMLVideoElement>('#shared-media-video'),
    roomAnalyser: () => sharedMedia.roomAnalyser(), videoPiece: () => sharedMedia.piece, trims: [hub, cinema.station],
    band: () => bandRoom.isPlaying ? bandRoom.pulseSource() : sunset.sound.pulse(), motion: bodySamples, haptic: (side, strength) => cityHaptic(side, strength), onStage: () => theatre.playsFilm, hush: () => theatre.hush, company: () => together.company(), moves: at => together.moves(at), others: () => together.view().line, test: () => worldSpeed?.heard ?? null })
  const skyPanel = createSkyPanel(roomSky, spec => connection.requestSky(spec), () => resonance.status(), () => effects.followRoom(), {
    state: () => ({ available: canPlaySky(), active: !!skyVisit && !skyVisit.returning, dome: !!skyVisit?.dome && !skyVisit.returning }),
    play: () => skyVisit ? leaveHunt() : skyGameVisit(false),
    dome: () => {
      if (!skyVisit) skyGameVisit(true)
      else if (!skyVisit.returning) { skyVisit.dome = !skyVisit.dome; hunt.setFullDome(skyVisit.dome) }
    },
  })
  toolkit.connectSky(skyPanel)
  const motionHint = () => handsTaken() ? MOTION_HINTS.away : immersive ? MOTION_HINTS.headset : bindings.words(stands(), MOTION_HINTS.desk)
  const effectsTablet = new EffectsTablet(effects, skyPanel)
  effectsTablet.hint = motionHint
  effectsTablet.screenHere = screenHere
  effectsTablet.studioSignals = () => resonance.sound
  effectsTablet.studioAllowed = () => !sorter.hidden && !sorter.disabled
  toolkit.connectEffects(effectsTablet)
  createEffectsPanel(element('effects-panel'), effects, { here: screenHere, library: chooseVideo })
  createStudioPanel(element('effects-panel'), effects, effectsTablet.studioSignals, effectsTablet.studioAllowed, () => {
    element<HTMLDetailsElement>('flat-settings').open = true
  })
  // Virtual PC desktop (t-096): private to the signed-in admin unless they show it to the room.
  const desktop = new DesktopClient()
  const desktopScreen = new DesktopScreen(scene, canvas, desktop, focused => {
    typingOnPc = focused
    if (focused) camera.detachControl()
    else if (!cubeArena.active) camera.attachControl(canvas, true)
  })
  // Kind Robots games on tables and screens (t-045): each room adds its own surface with games.add().
  const games = new GameTables(scene, canvas, focused => {
    if (focused) camera.detachControl()
    else if (!cubeArena.active) camera.attachControl(canvas, true)
  }, url => {
    if (immersive || cubeArena.active || scene.activeCamera !== camera) return
    const at = camera.position, to = at.add(camera.getForwardRay(4).direction.scale(4))
    rememberFlatGameReturn({ at: [at.x, at.y, at.z], look: [to.x, to.y, to.z] })
    window.location.assign(url.href)
  })
  // Slime City, west of the hall (owner direction 2026-12-23): the game on a table over the sewer.
  const slimeRoom = new SlimeRoom(scene, canvas, games, SLIME_STAGE.origin, SLIME_STAGE.yaw)
  // The real board game, laid for visitors on Superfamous's terrace above the smog.
  const boardGame = games.add({ name: 'superfamous-table', game: 'superfamous', width: 1.2, paint: paintTableCard })
  boardGame.root.parent = city.root
  boardGame.root.position.set(HEIGHTS.table[0], HEIGHTS.table[1] + 0.012, HEIGHTS.table[2])
  boardGame.root.rotation.set(Math.PI / 2, HEIGHTS.tableYaw, 0)
  // One screen for all of the town's shop fronts: it waits at whichever is nearest.
  const townGame = games.add({ name: 'town-screen', game: 'arcade', width: 3.4 })
  townGame.root.parent = city.root; townGame.root.setEnabled(false)
  city.town.surface = townGame
  const arcadeCabinet = games.add({ name: 'dune-arcade-cabinet', game: 'arcade-dune-digger-dash', width: .41 })
  arcadeCabinet.root.parent = city.root; arcadeCabinet.root.setEnabled(false)
  city.town.cabinetSurface = arcadeCabinet
  city.town.cabinetOrigin = () => serviceOrigin(endpoint.value || defaultEndpoint(storage(), __HOLODECK_ROOM_SERVICE__, location, __HOLODECK_PUBLIC_HOSTS__))
  // And one for Zuzu's games, at whichever of their places is nearest.
  const wasteGame = games.add({ name: 'wasteland-screen', game: 'zuzu-showdown', width: 3 })
  wasteGame.root.parent = wasteland.root; wasteGame.root.setEnabled(false)
  wasteland.surface = wasteGame
  toolkit.connectDesktop({
    snapshot: () => desktop.snapshot(),
    activate: action => {
      const state = desktop.snapshot()
      if (action === 'desk-toggle') { if (state.running || state.connected) desktop.stop(); else desktop.start() }
      else if (action === 'desk-monitor') desktop.nextMonitor()
      else if (action === 'desk-share') desktop.share(!state.sharing)
      else if (action === 'desk-guests') desktop.guestControl(!state.guestControl)
    },
    send: command => { desktop.input(command) },
    pointer: () => desktop.pointer,
  })
  // Unreal vault: Fab packs on the PC not in Holodeck yet (Objects > Assets > Unreal vault).
  const vault = new VaultClient()
  toolkit.connectVault({
    snapshot: () => vault.snapshot(),
    open: () => { void vault.refresh() },
    activate: action => vault.activate(action),
    editSearch: key => vault.editSearch(key),
    searchDraft: () => vault.searchDraft(),
  })
  canvas.dataset.vaultState = 'idle'
  vault.onChange = () => { const view = vault.snapshot(); canvas.dataset.vaultState = JSON.stringify({ available: view.available, rows: view.rows.length, status: view.status }) }
  // Steam library (t-097): installed games on the PC, played through the desktop.
  const steam = new SteamClient(desktop)
  let steamDraft = ''
  toolkit.connectSteam({
    snapshot: () => steam.snapshot(),
    open: () => { void steam.refresh() },
    activate: action => {
      if (!isSteamTabletAction(action)) return
      if (action === 'steam-prev' || action === 'steam-next') steam.turnPage(action === 'steam-next' ? 1 : -1)
      else if (action === 'steam-sort') steam.nextSort()
      else if (action === 'steam-play') steam.play()
      else if (action === 'steam-quit') void steam.quit()
      else if (action === 'steam-keys') steam.setGameKeys(!steam.gameKeys)
      else if (action.startsWith('steam-slot-')) steam.selectSlot(Number(action.slice(11)))
    },
    editSearch: key => {
      if (key === 'submit') steam.setQuery(steamDraft)
      else steamDraft = editMediaSearch(steamDraft, key, 40)
    },
    searchDraft: () => steamDraft,
  })
  const steamShelfPanel = element('steam-shelf')
  const steamStatus = element('steam-status')
  const steamQuery = element<HTMLInputElement>('steam-query')
  const steamSort = element<HTMLSelectElement>('steam-sort')
  const steamGame = element<HTMLSelectElement>('steam-game')
  const steamPlay = element<HTMLButtonElement>('steam-play')
  const steamQuit = element<HTMLButtonElement>('steam-quit')
  let steamListed = ''
  steam.onChange = () => {
    const view = steam.snapshot()
    steamStatus.textContent = view.status
    steamPlay.textContent = view.playLabel
    steamPlay.disabled = !view.canPlay
    steamQuit.textContent = view.quitLabel
    steamQuit.disabled = !view.canQuit
    const games = steam.shelf().slice(0, 300)
    const listed = JSON.stringify(games.map(game => game.appId))
    if (listed !== steamListed) {
      steamListed = listed
      steamGame.replaceChildren(...games.map(game => new Option(game.name, String(game.appId))))
    }
    steamGame.value = steam.selected === null ? '' : String(steam.selected)
    canvas.dataset.steamState = JSON.stringify({ available: view.available, games: games.length, playLabel: view.playLabel, canPlay: view.canPlay, canQuit: view.canQuit, status: view.status })
  }
  steamQuery.addEventListener('input', () => steam.setQuery(steamQuery.value))
  steamSort.addEventListener('change', () => { while (steam.sort !== steamSort.value) steam.nextSort() })
  steamGame.addEventListener('change', () => steam.select(Number(steamGame.value)))
  steamPlay.addEventListener('click', () => steam.play())
  steamQuit.addEventListener('click', () => void steam.quit())
  element<HTMLButtonElement>('steam-refresh').addEventListener('click', () => void steam.refresh())
  const desktopPanel = element<HTMLDetailsElement>('desktop-panel')
  desktopPanel.addEventListener('toggle', () => { if (desktopPanel.open && !steamShelfPanel.hidden) void steam.refresh() })
  const desktopStatus = element('desktop-status')
  const desktopToggle = element<HTMLButtonElement>('desktop-toggle')
  const desktopMonitor = element<HTMLButtonElement>('desktop-monitor')
  const desktopShare = element<HTMLButtonElement>('desktop-share')
  const desktopGuests = element<HTMLButtonElement>('desktop-guests')
  desktop.onChange = () => {
    const state = desktop.snapshot()
    desktopPanel.hidden = !state.available || (!state.canHost && !state.sharing && !state.running)
    desktopStatus.textContent = state.status + (state.control ? ' Click the picture to use it; click elsewhere to get your keyboard back.' : '')
    const owner = state.canHost && (state.connected || !state.sharing)
    desktopToggle.hidden = desktopMonitor.hidden = desktopShare.hidden = desktopGuests.hidden = !owner
    desktopToggle.textContent = state.running || state.connected ? 'Stop desktop' : 'Start desktop'
    desktopMonitor.textContent = monitorLabel(state.monitor, state.monitors)
    desktopMonitor.disabled = !state.running || state.monitors < 2
    desktopShare.textContent = state.sharing ? 'Stop showing to the room' : 'Show to the room'
    desktopShare.disabled = !state.running
    desktopGuests.textContent = state.guestControl ? 'Guests can control: on' : 'Guests can control: off'
    desktopGuests.disabled = !state.sharing
    canvas.dataset.desktopState = JSON.stringify({ available: state.available, canHost: state.canHost, running: state.running, sharing: state.sharing, control: state.control })
    const showSteam = state.available && state.canHost
    if (showSteam && steamShelfPanel.hidden && desktopPanel.open) void steam.refresh()
    steamShelfPanel.hidden = !showSteam
    if (!state.control && steam.gameKeys) steam.setGameKeys(false)
    toolkit.refreshDesktop()
  }
  desktopToggle.addEventListener('click', () => { const state = desktop.snapshot(); if (state.running || state.connected) desktop.stop(); else desktop.start() })
  desktopMonitor.addEventListener('click', () => desktop.nextMonitor())
  desktopShare.addEventListener('click', () => desktop.share(!desktop.snapshot().sharing))
  desktopGuests.addEventListener('click', () => desktop.guestControl(!desktop.snapshot().guestControl))
  const voice = new VoicePanel(command => connection.sendVoice(command))
  const guestbook = new GuestbookPanel(body => connection.guestbook(body), () => zone === 'superfamous')
  const guestbookTablet = new GuestbookTablet(body => connection.guestbook(body))
  toolkit.connectGuestbook(guestbookTablet, () => zone === 'superfamous')
  let accountState: AccountState = 'out'
  let savedSignIn = false, retryingRoom = false, signInAttempt = 0
  let roomAccessCheck: RoomAccessCheck = 'out'
  const rejoinRoom = element<HTMLButtonElement>('kr-room-rejoin')
  const canRejoinRoom = () => savedSignIn && !visiting && (accountState === 'out' || accountState === 'trouble') &&
    roomAccessCheck !== 'checking' && roomAccessCheck !== 'choose' && !retryingRoom
  const roomRetryLabel = () => roomAccessCheck === 'no-room' || accountState === 'trouble' ? 'Check room access' : 'Rejoin room'
  const showRoomRetry = () => {
    rejoinRoom.hidden = !canRejoinRoom()
    rejoinRoom.textContent = roomRetryLabel()
    const access = publicMediaAccount(roomAccessCheck, canRejoinRoom(), visiting)
    guestMedia.setAccount(access.action, access.line)
  }
  mediaBrowser.roomNotice = () => savedSignIn && !visiting
    ? accountState === 'in' ? 'Waiting for your music library' :
      accountState === 'busy' || retryingRoom ? 'Connecting to your room…' :
      accountState === 'trouble' ? 'Room access ended. Open Account.' : 'Signed in. Rejoin from Account.'
    : 'Join a private room to play music'
  player.roomNotice = mediaBrowser.roomNotice
  function publicResourceScope() {
    try { return { origin: serviceOrigin(endpoint.value.trim()), bearer: '' } }
    catch { return null }
  }
  const connection = new RoomConnection(renderShared, state => {
    sunsetRoomConnected = state === 'connected'
    toolkit.connectResourceDecks(sunsetRoomConnected ? connection.resourceScope(visiting) : state === 'disconnected' || state === 'denied' ? publicResourceScope() : null)
    toolkit.connectStandardGallery(sunsetRoomConnected && !visiting ? connection.resourceScope(false) : null)
    if (!sunsetRoomConnected) clearSunsetMounts()
    guestbookTablet.setAvailable(state === 'connected' && !visiting)
    toys.joined(state === 'connected' && !visiting ? body => connection.toyScores(body) : null)
    guestbook.setAvailable(state === 'connected' && !visiting)
    wardrobe.setMode(visiting ? 'browser' : state === 'connected' ? 'account' : state === 'connecting' || state === 'reconnecting' ? 'connecting' : 'browser')
    voice.setAvailable(state === 'connected' && !visiting)
    if (state !== 'connected' && mediaBrowserAvailable) { mediaBrowserAvailable = false; mediaBrowser.setAvailable(false); guestMedia.setPrivateRoom(false) }
    if (state === 'connected') {
      connection.watchGames(); connection.watchCompany(); together.connected()
      if (!visiting) { void refreshSorter(); connection.watchDesktop(); void connection.companions.refresh().catch(() => {}) }
      // A guest's games open only once they stand in the room.
      else { wiz.link.again(); hunt.link.again() }
    }
    else { sorterCheck++; sorter.hidden = true; sorter.disabled = true; together.gone(state === 'denied' || state === 'disconnected') }
    if (state !== 'connected') { wizInvite.heard(null); huntInvite.heard(null) }
    if (state === 'denied' || state === 'disconnected') { wiz.link.signOut(); hunt.link.signOut(); if (state === 'denied') { music.forget(); player.forget() } else if (joining) music.setAvailable(false); else { music.disconnect(); player.leave() } sharedMedia.disconnect(); desktop.clear(); steam.clear(); vault.clear(); bandRoom.disconnectSongs(); effects.disconnect(); portableCauldron.close(false); alchemy.connect(null); games.client.disconnect() }
    else music.setAvailable(state === 'connected' && !visiting)
    const labels = {
      connecting: 'Connecting to private room',
      connected: 'Shared room · connected',
      reconnecting: connection.waitingForHost ? guestDoor.hostName + ' has gone for a moment · you are back in when they are' : connection.waitingForKindRobots ? 'Kind Robots is not answering · trying again' : 'Reconnecting · scene withheld',
      denied: 'Access denied · sign in again',
      disconnected: sharedMode ? 'Disconnected · join again' : 'Local scene · not connected',
    }
    status.textContent = labels[state]
    accountState = state === 'connected' ? 'in' : state === 'denied' ? 'trouble' : state === 'disconnected' ? 'out' : 'busy'
    showRoomRetry()
    element('connection').hidden = state === 'connected'
    // In: the tablet is its own again. Turned away: its first screen is signing in, as for anybody who is not.
    if (state === 'connected') { toAsk = false; if (sidePanels.covered === 'account-panel') sidePanels.close() }
    else if (state === 'denied') askWho()
    leave.disabled = !sharedMode
    // Their key is no longer good: the link brings them in again, or says that it has ended.
    if (state === 'denied' && visiting) guestDoor.turnedAway()
    if (state !== 'connected') {
      cubeAuthorized = false
      cubeCheck++
      cubeArena.updateAvailability()
    }
  }, frame => { updatePresence(frame); voice.updatePresence(frame) }, message => { moveStatus.textContent = message }, receiveChat, (message, busy) => {
    chatBusy = busy
    chatStatus.textContent = message
    chatSend.disabled = busy || !current
  }, event => sharedMedia.receive(event), code => sharedMedia.error(code),
    event => voice.receive(event), code => voice.error(code), active => {
      stopWalk.disabled = !active
      followCharacter.disabled = active || characterWalk.disabled
    })
  // One song, one world: whoever plays for the room leads everybody who listens along, each with their own copy.
  const together = new Together({ player, send: command => connection.sendSong(command), changed: () => { music.renderNow(); mediaBrowser.musicChanged(); const { offer } = together; songHere.heard(offer ? [offer] : null) } })
  connection.onGuestPresentation = event => guestPresentation.receive(event)
  connection.onSong = event => together.receive(event)
  connection.onSongRefused = () => together.refused()
  music.together = mediaBrowser.together = together
  window.setInterval(() => { const now = together.check(); if (canvas.dataset.together !== now) canvas.dataset.together = now }, 250)
  const wardrobe = new AvatarWardrobe(connection.avatarDraft, () => {
    try { return window.localStorage } catch { return undefined }
  }, connection.companions)
  // Both sisters stand in the hall for everyone. Who can be talked to or
  // dressed is Kind Robots' list: Sabrina only for mature-allowed accounts.
  const figureListeners: ((slug: string) => void)[] = []
  const companionFigures = new CompanionFigures(scene, (slug, kind) => { canvas.dataset[slug + 'Figure'] = kind }, slug => { for (const listener of figureListeners) listener(slug) })
  const { troupe } = mountSistersDance(resonance.rack, companionFigures, canvas)
  // They also have a booth in each of the music worlds (resonance-worlds t-014), and dress for it.
  const residents: { zone: SpaceZone; djs: ResidentDjs }[] = [
    { zone: 'abyssal', djs: new ResidentDjs({ at: new Vector3(...abyss.point(SEA_BOOTH.at)), yaw: SEA_BOOTH.yaw, desk: () => abyss.desk, costume: SEA_COSTUME }, companionFigures, troupe, canvas) },
    { zone: 'faerie', djs: new ResidentDjs({ at: new Vector3(...faerie.point(GLEN_BOOTH.at)), yaw: GLEN_BOOTH.yaw, desk: () => faerie.desk, costume: FAERIE_COSTUME }, companionFigures, troupe, canvas) },
    { zone: 'neon', djs: new ResidentDjs({ at: new Vector3(CLUB.origin[0] + CLUB_BOOTH.at[0], CLUB.origin[1] + CLUB_BOOTH.at[1], CLUB.origin[2] + CLUB_BOOTH.at[2]), yaw: CLUB_BOOTH.yaw, desk: () => neon.desk, costume: NEON_COSTUME }, companionFigures, troupe, canvas) },
    { zone: 'sunset', djs: new ResidentDjs({ at: new Vector3(...sunset.point(BEACH_BOOTH.at)), yaw: BEACH_BOOTH.yaw, desk: () => sunset.desk, costume: SUNSET_COSTUME, comes: 32 }, companionFigures, troupe, canvas) },
  ]
  /** The booth in this world, if it has one, answers a press. */
  const pressDjs = (ray: Ray) => residents.some(at => at.zone === zone && at.djs.press(ray))
  const mature = () => !!connection.companions.companions()?.some(c => c.slug === 'sabrina')
  // How fast the music worlds are here (resonance-worlds t-025): one press takes somebody through all of them, and says what to turn down.
  const speedPlaces: Record<string, { world: { readonly isBuilt: boolean; hold?: number | null; begins?: () => number | undefined }; origin: readonly number[]; rare: () => { director: { running: { age: number } | null; end(): void } } | undefined; show(id: string): void }> = {
    abyssal: { world: abyss, origin: ABYSS_SPACE.origin, rare: () => abyss.wonders?.sea, show: id => abyss.wonders?.show(id as never) },
    faerie: { world: faerie, origin: GLEN.origin, rare: () => faerie.wonders, show: id => faerie.wonders.show(id as never) },
    neon: { world: neon, origin: CLUB.origin, rare: () => neon.wonders, show: id => neon.wonders.show(id as never) },
    sunset: { world: sunset, origin: BEACH.origin, rare: () => sunset.wonders, show: id => sunset.wonders.show(id as never) },
    theatre: { world: dream, origin: DREAM.origin, rare: () => undefined, show() {} },
    [CONSTELLATION_GARDEN.id]: { world: { get isBuilt() { return !garden.floor.isDisposed() } }, origin: CONSTELLATION_GARDEN.origin, rare: () => undefined, show() {} },
  }
  const speedCard = new WorldSpeedCard(scene), aheadNow = () => scene.activeCamera?.getDirection(AHEAD_ON_PAGE) ?? AHEAD_ON_PAGE.clone()
  const onBooth = (id: string) => { const { origin } = speedPlaces[id]!, { feet, look } = SPEED_SPOTS[id]!, at = (p: readonly number[], up = 0): Vec3 => [origin[0]! + p[0]!, origin[1]! + p[1]! + up, origin[2]! + p[2]!]; return { eyes: at(feet, immersive ? eyeHeight() : 1.65), look: at(look), floor: origin[1]! + feet[1] } }
  /** What a device begins with in the music worlds: what its own test held, or that of another of its kind. */
  let worldStart = (() => { try { return parseWorldStart(JSON.parse(storage()?.getItem(WORLD_START_KEY) ?? 'null')) } catch { return null } })() ?? DEVICE_STARTS[display().device] ?? null
  for (const [id, { world }] of Object.entries(speedPlaces)) if ('begins' in world) world.begins = () => immersive ? worldStart?.detail[id] : undefined
  const softCorners = () => worldSpeed!.running ? worldSpeed!.corners : worldStart ? worldStart.corners.includes(effects.world.id) : (zone === 'abyssal' || zone === 'neon') && !modernQuest
  /** The rate the music worlds asked the headset for. */
  let worldPace: number | null = null
  function keepWorldPace() {
    const ask = immersive && !worldSpeed!.running && SPEED_WORLDS.includes(effects.world) ? worldStart?.rate ?? null : null
    if (ask !== worldPace) askPace(worldPace = ask)
  }
  worldSpeed = new WorldSpeedTest({
    meter: galleryRoom.meter,
    refuses: () => cubeArena.active || ladder.riding || ['wizbattle', 'finders-keepers', 'alien-midwife', 'alchemy-lab', 'princess-bridge'].includes(zone) || spaceCouch.inPlay || games.inPlay || bandRoom.isPlaying || sharedMedia.insideCinema || galleryRoom.speed.running ? 'Leave the game, the band or the film first, and then start it again.' : null,
    leave: () => {
      const eyes = scene.activeCamera!.globalPosition.clone(), way = aheadNow(), from = zone, floor = eyes.y - (immersive ? eyeHeight() : 1.65)
      wizStow()
      rareCalendar.testing = true
      return () => { if (from === 'abyssal') abyss.arrived(); if (from === 'dream-theatre') dream.arrived(); standAt([eyes.x, eyes.y, eyes.z], [eyes.x + way.x, eyes.y + way.y, eyes.z + way.z], floor); if (immersive) faceTo(Math.atan2(way.x, way.z)); speedCard.stand(eyes, way, true) }
    },
    place: id => {
      const { eyes, look, floor } = onBooth(id), way = new Vector3(look[0] - eyes[0], look[1] - eyes[1], look[2] - eyes[2])
      if (id === 'abyssal') abyss.arrived()
      if (id === 'theatre') dream.arrived()
      standAt(eyes, look, floor); if (immersive) faceTo(Math.atan2(way.x, way.z))
      speedCard.stand(new Vector3(...eyes), way, false)
    },
    inside: id => effects.world.id === id, built: id => speedPlaces[id]!.world.isBuilt,
    sisters: () => {
      const booth = residents.find(at => at.zone === zone)?.djs, wanted = booth ? djsFor(effects.resolved(), mature()).length : 0, on = Object.values(booth?.residency.residents ?? {}).filter(r => r.place !== 'away')
      return { wanted, there: wanted ? on.filter(r => r.place === 'floor' ? r.walker.arrived : r.working).length : on.length }
    },
    show: (step, settings, detail) => { effects.trial(step?.world ?? null, settings); for (const { world } of Object.values(speedPlaces)) if ('hold' in world) world.hold = detail; if (!step) rareCalendar.testing = false },
    event: id => {
      if (!id) { for (const { rare } of Object.values(speedPlaces)) { const { director } = rare() ?? {}; if (director?.running) director.end() } return }
      const rare = SPEED_SPOTS[id]!.event
      if (!rare) return
      speedPlaces[id]!.show(rare.id)
      const running = speedPlaces[id]!.rare()?.director.running; if (running) running.age = rare.age
    },
    rate: ask => { const session = headset?.session; if (session?.supportedFrameRates?.includes(ask)) session.updateTargetFrameRate?.(ask).catch(() => { /* the headset keeps its own */ }) },
    facing: id => { const { look } = onBooth(id), here = scene.activeCamera!.globalPosition, way = new Vector3(look[0] - here.x, 0, look[2] - here.z).normalize(), ahead = aheadNow(); return way.x * ahead.x + way.z * ahead.z > 0.64 },
    soft: () => effects.settings().soft, reduced: () => { const { visible, reduced } = roomSky.resolved(); return reduced || !visible },
    device: () => { const { device: name, ...rest } = display(); return { ...rest, name, corners: !!headset?.isFixedFoveationSupported, rates: [...headset?.session?.supportedFrameRates ?? []] } },
    access: () => sharedMedia.catalogAccess(),
  })
  effects.onTouched = () => worldSpeed!.stop()
  /** Somebody came by a link that asks for it: the card offers it, and in a headset it begins by itself. */
  let speedOffered = new URLSearchParams(location.search).get('speed-test') === 'music', speedWornAt = 0, speedUsed: WorldSpeedResult | null = null
  function pressSpeedTest(id: CardButton) {
    if (id !== 'use') speedOffered = false
    if (id === 'start' || id === 'again') { if (!speedCard.shown) speedCard.stand(scene.activeCamera!.globalPosition, aheadNow(), false); void worldSpeed!.start() }
    else if (id === 'stop') worldSpeed!.stop()
    else if (id === 'done') worldSpeed!.close()
    else {
      const { result } = worldSpeed!.view, start = result && suggestedStart(result)
      if (!start) return
      worldStart = start; speedUsed = result
      try { storage()?.setItem(WORLD_START_KEY, JSON.stringify(start)) } catch { /* for this visit only */ }
    }
    showSpeedCard()
  }
  const showSpeedPanel = createWorldSpeedPanel(element('effects-panel'), worldSpeed, id => pressSpeedTest(id))
  function showSpeedCard() {
    const view = cardView(worldSpeed!, speedOffered, speedUsed)
    if (view && !speedCard.shown && !worldSpeed!.running) speedCard.stand(scene.activeCamera!.globalPosition, aheadNow(), true)
    speedCard.show(view); showSpeedPanel()
    canvas.dataset.worldSpeed = worldSpeed!.view.step?.id ?? worldSpeed!.view.state
  }
  worldSpeed.onChange = showSpeedCard
  effectsTablet.speedTest = () => pressSpeedTest('start')
  /** True when a ray met the card, whatever was under it. */
  const pressSpeedCard = (ray: Ray) => { const hit = speedCard.press(ray); if (hit && hit !== 'card') pressSpeedTest(hit); return !!hit }
  scene.onPointerObservable.add((info, state) => {
    if (immersive || !speedCard.shown || (info.event as PointerEvent).button !== 0) return
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera)
    // The pick comes before the tap of the same click, and is only kept from everybody else.
    if (info.type === PointerEventTypes.POINTERTAP ? pressSpeedCard(ray) : speedCard.press(ray)) state.skipNextObservers = true
  }, PointerEventTypes.POINTERTAP | PointerEventTypes.POINTERPICK, true)
  // A click on a familiar strokes it, and presses nothing behind it.
  scene.onPointerObservable.add((info, state) => {
    if (immersive || immersiveAr || cubeArena.active || toyClick || (info.event as PointerEvent).button !== 0 || (!familiar.out && !cat.position)) return
    const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera), wall = scene.pick(scene.pointerX, scene.pointerY)?.distance ?? Infinity
    if ([familiar, cat].some(one => one.touch(ray, wall))) state.skipNextObservers = true
  }, PointerEventTypes.POINTERTAP | PointerEventTypes.POINTERPICK, true)
  // Talking with the sisters from inside the room: the card beside them, or
  // a trigger pull on either sister. Speech becomes words on this headset.
  const talkCard = createCompanionTalkCard(scene, action => void companionTalk.press(action))
  const speech = new WhisperWords()
  const companionEars = new CompanionEars(view => companionTalk.earsChanged(view), speech)
  const sisterVoice = new CompanionVoice(slug => companionFigures.speaking(slug), (slug, text, char) => companionFigures.line(slug, text, char))
  const companionTalk = new CompanionTalk({
    chat: connection.companionChat,
    ears: companionEars,
    voice: sisterVoice,
  }, view => {
    talkCard.draw(view)
    canvas.dataset.companionTalk = view.phase
    companionFigures.listening(view.phase === 'listening' || view.phase === 'hearing' ? view.slug : null)
  })
  talkCard.draw(companionTalk.snapshot)
  const showCompanions = () => {
    const list = connection.companions.companions()
    companionFigures.update(list)
    canvas.dataset.companions = companionFigures.present().join(',')
    void companionTalk.setSisters(list !== null, (list ?? []).map(c => c.slug))
  }
  connection.companions.listen(showCompanions)
  showCompanions()
  // The tablet's Messages tab: conversations, voice notes and who answers, for administrators.
  const otherVoice = new CompanionVoice()
  const recorder: VoiceRecorder = new VoiceRecorder(speech, () => messages.changed())
  const messages: Messages = new Messages({
    client: connection.messages, recorder,
    voice: { available: () => otherVoice.available(), stop: () => { otherVoice.stop(); sisterVoice.stop() },
      speak: (text, companion) => companion ? sisterVoice.speak(text, companion) : otherVoice.speak(text, 'serendipity') },
    sisters: () => connection.companions.companions()?.map(({ slug }) => slug) ?? ['serendipity'],
    hush: () => companionEars.cancel(),
    camera: tabletCamera(scene, { mature: () => maturity.enabled, immersed: () => immersive,
      hidden: mesh => { for (let at: Node | null = mesh; at; at = at.parent) if (at.name === 'private-tool-tablet') return true; return false } }),
  })
  let mayShow = maturity.enabled
  maturity.subscribe(() => { if (mayShow !== maturity.enabled) { mayShow = maturity.enabled; messages.recheckPictures(mayShow) } })
  connection.messages.onGone(() => messages.reset())
  toolkit.connectMessages(messages, new MessageFaces(slug => connection.companions.companions()?.find(sister => sister.slug === slug)?.appearance ?? COMPANION_DEFAULTS[slug]))
  window.setInterval(() => {
    const seen = toolkit.seen()
    if (messages.recording && !seen.tablet) messages.putAway()
    messages.tick(seen.messages, seen.tablet)
  }, 500)
  wardrobe.preview = {
    has: slug => companionFigures.hasPreview(slug),
    active: slug => companionFigures.previewing(slug),
    set: (slug, enabled, bytes) => companionFigures.selectPreview(slug, enabled, bytes),
  }
  wireAvatarWardrobe(wardrobe, {
    portrait: (...sitting) => companionFigures.portrait(...sitting),
    listen: listener => { figureListeners.push(listener as (slug: string) => void) },
  })
  // A makeover shows on her in the hall while you choose; only a save is remembered.
  wardrobe.listen(() => companionFigures.tryOn(wardrobe.trying()))
  toolkit.connectWardrobe(wardrobe)
  const dressingMirror = createHubWardrobeMirror(scene, wardrobe)
  /** Out only for the practice game. */
  let tabletLent = false
  /** Somebody who is not in has yet to be asked who they are: the tablet was away. */
  let toAsk = false
  // The tablet beside the picture is the one the headset holds. The bar at the top has what is outside the two and nothing else.
  const pageLayout = new PageLayout({ storage, tablet: out => { toolkit.showOnPage(out); galleryRoom.tuckBoard(!out); coverTablet(); if (out && toAsk && !cubeArena.active) askWho() } })
  function tabletOut() { return pageLayout.tabletOut }
  pageLayout.showTablet(storage()?.getItem('holodeck-tablet') !== 'away')
  wardrobe.open() // Load the saved palette, without opening a dialog or writing it back.
  connection.skyStatus = message => skyPanel.status(message)
  connection.onDesktopShare = notice => desktop.setNotice(notice)
  connection.onWizOpen = tables => wizInvite.heard(tables)
  connection.onHuntOpen = tables => huntInvite.heard(tables)
  const [publicHost] = __HOLODECK_PUBLIC_HOSTS__, friendsOpen = element<HTMLButtonElement>('friends-open')
  friends = new Friends({
    send: command => connection.sendCompany(command), origin: publicHost ? 'https://' + publicHost : location.origin, match: () => wiz.link.table?.id ?? null,
    copy: async text => { await navigator.clipboard.writeText(text) },
    // A headset's own sheet would come up behind the room.
    get share() { return !immersive && navigator.share ? (url: string) => navigator.share({ title: 'Come over to my Holodeck', url }) : null },
    arrived: guest => arrived(guest.id, guest.name),
    changed: () => {
      const view = friends!.view()
      names.clear()
      for (const person of view.people) names.set(person.id, person.name + (person.guest ? ' (guest)' : ''))
      friendsOpen.disabled = view.state === 'away'; friendsOpen.textContent = view.state === 'guest' ? 'Who is here' : 'Invite friends'
      canvas.dataset.company = JSON.stringify({ state: view.state, people: view.people.map(p => p.name), link: !!view.code })
      toolkit.refreshFriends()
    },
  })
  connection.onCompany = company => { friends!.heard(company); if (!company) arrivals.heard(null) }
  connection.onCompanyRefused = () => friends!.refused()
  toolkit.connectFriends(friends)
  friendsOpen.addEventListener('click', () => { pageLayout.showTablet(true); toolkit.showFriends() })
  manifestationPanel = new ManifestationPanel(connection)
  artCollections = new ArtCollectionPanel(connection)
  toolkit.connectArtCollections(signal => connection.listArtCollections(signal))
  toolkit.connectMeshes({ list: (before, signal) => connection.listMeshes(before, signal), place: choice => connection.placeMesh(choice), transform: (id, action) => connection.transformMesh(id, action) })
  window.addEventListener('pagehide', () => toolkit.setArtRoom(0), { once: true })
  const sorterAvailable = () => !sorter.disabled && !sorter.hidden && !cubeArena.active
  async function launchSorter() {
    if (!sorterAvailable()) return
    const check = ++sorterCheck
    sorter.disabled = true
    const result = await authorizeSorterLaunch({
      authorize: () => connection.authorizeArtSorter(),
      exitXR: () => finishXRForSorter?.() ?? Promise.resolve(true),
      current: () => check === sorterCheck && !cubeArena.active,
      disconnect: () => connection.disconnect(),
      navigate: () => window.location.assign(ART_SORTER_DESTINATION),
    })
    if (check !== sorterCheck) return
    if (result === 'denied') sorter.hidden = true
    else if (result !== 'launched') {
      sorter.disabled = false
      if (result === 'xr-exit-failed') status.textContent = 'Could not leave VR; Art Sorter not opened'
      else if (result === 'failed') status.textContent = 'Art Sorter unavailable'
    }
  }
  sorter.addEventListener('click', () => { void launchSorter() })
  toolkit.connectSorter({ available: sorterAvailable, launch: () => { void launchSorter() } })
  toolkit.connectGallery({ inside: () => zone === 'infinite-gallery', go: () => { if (zone === 'infinite-gallery') leaveGallery(); else goGallery() }, controls: galleryTablet })
  chatForm.addEventListener('submit', event => {
    event.preventDefault()
    try {
      if (connection.sendChat(chatText(chatInput.value))) chatInput.value = ''
      else chatStatus.textContent = 'Room busy or disconnected; try again'
    } catch { chatStatus.textContent = 'Enter a message of 1–500 characters' }
  })
  stopWalk.addEventListener('click', () => connection.stopCharacterWalk())
  function beginCharacterFollow() {
    if (!current || followCharacter.disabled || !selectedId) return
    const localPlayer = (): Vec3 | null => {
      if (immersive) return xrPose?.()?.head.position ?? null
      if (scene.activeCamera !== camera) return null
      return [camera.position.x, camera.position.y, -camera.position.z]
    }
    if (!connection.requestCharacterFollow(current, selectedId, localPlayer)) {
      moveStatus.textContent = 'Follow unavailable; try again after the current action'
    }
  }
  followCharacter.addEventListener('click', beginCharacterFollow)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) connection.stopCharacterWalk()
  })
  window.addEventListener('pagehide', () => connection.stopCharacterWalk())
  objectSelect.addEventListener('change', () => {
    connection.stopCharacterWalk()
    selectObject(objectSelect.value)
  })
  function updateCharacterWalkMode() {
    moveStatus.textContent = characterWalk.checked
      ? 'Walk mode: arrows step once; floor pick walks toward a destination'
      : 'Placement mode: arrows or floor pick move the selected object'
  }
  characterWalk.addEventListener('change', updateCharacterWalkMode)
  for (const button of shiftButtons) {
    button.addEventListener('click', () => {
      const obj = current?.scene.objects.find(o => o.id === selectedId)
      if (!obj) return
      const [dx, dz] = button.dataset.shift!.split(',').map(Number)
      const [x, y, z] = obj.transform.position
      requestSelectedPlacement(obj, [x + dx!, y, z + dz!])
    })
  }
  function requestSelectedPlacement(object: Snapshot['scene']['objects'][number], target: Vec3) {
    if (!characterWalk.checked || characterWalk.disabled) {
      connection.requestMove(object.id, target)
      return
    }
    const step = boundedCharacterStep(object.transform.position, target)
    if (!step) {
      moveStatus.textContent = 'Choose a different floor position to walk toward'
      return
    }
    connection.requestMove(object.id, step, 'character-step')
  }
  // Desktop and native XR trigger input share exactly one placement path.
  // Only the authoritative room server commits a destination.
  function handlePlacementPick(hit: import('@babylonjs/core').PickingInfo | null | undefined) {
    if (!current || !hit?.hit || !hit.pickedMesh) return
    const obj = current.scene.objects.find(o => (hit.pickedMesh?.name === 'placeholder-' + o.id || hit.pickedMesh?.metadata?.roomObjectId === o.id) &&
      o.interaction === 'move')
    if (obj) {
      connection.stopCharacterWalk()
      selectObject(obj.id)
      moveStatus.textContent = 'Object selected; pick floor to place'
      return
    }
    const chosen = current.scene.objects.find(o => o.id === selectedId)
    if (chosen && floors.includes(hit.pickedMesh as (typeof floors)[number]) && hit.pickedPoint) {
      const snap = (n: number) => Math.round(n * 4) / 4
      const target: Vec3 = [snap(hit.pickedPoint.x), chosen.transform.position[1], snap(-hit.pickedPoint.z)]
      if (characterWalk.checked && !characterWalk.disabled) {
        connection.requestCharacterWalk(current, chosen.id, target)
      } else requestSelectedPlacement(chosen, target)
    }
  }
  const cubeArena = new CubeArena(engine, () => !immersive && (!sharedMode || (current !== null && cubeAuthorized)), active => {
    heldMove = 0
    camera.cameraDirection.set(0, 0, 0)
    canvas.dataset.destination = active ? 'cube-world' : current ? 'shared-room' : 'launch-hub'
    joinForm.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button').forEach(node => {
      if (node !== leave) node.disabled = active
    })
    if (active) { pageLayout.showScreen(true); tabletLent ||= !tabletOut(); pageLayout.showTablet(true); connection.stopCharacterWalk(); camera.detachControl() }
    else {
      camera.attachControl(canvas, true)
      // It came out for the game's own buttons, and goes away again with them.
      if (tabletLent) { tabletLent = false; if (!sidePanels.covered) pageLayout.showTablet(false) }
    }
    if (active) { enter.disabled = true; reset.disabled = true }
    else { enter.disabled = !xrAvailable; reset.disabled = false }
    heading.textContent = active ? 'Cube World · Cubic Broadcasting Network' : current?.name ?? (sharedMode ? 'Private room' : 'Slime City')
  }, connection.sprintTransport())
  gameControllersReady = true
  let xrAvailable = false
  // The flat practice game: from the tablet's list in, and by its own button on its panel out.
  element<HTMLButtonElement>('cube-practice').addEventListener('click', () => element<HTMLButtonElement>('cube-enter').click())
  // The items of the tablet's Assets tab (toyBox.ts): on the page the pointer shoots while there is one in the hand.
  const toys = new ToyBox(scene, canvas, storage(), matchMedia('(prefers-reduced-motion: reduce)').matches, () => wizStow()), toyRooms = new MeshWorld(scene, mesh => floors.includes(mesh as (typeof floors)[number])), cityToys = boxWorld(city.solids, CITY_SPACE.origin)
  toolkit.connectToys(toys)
  toolkit.connectTarot(() => serviceOrigin(endpoint.value || defaultEndpoint(storage(), __HOLODECK_ROOM_SERVICE__, location, __HOLODECK_PUBLIC_HOSTS__)))
  toys.song = hearSong(resonance.rack, resonance.colors)
  toyInHand = () => toys.holds('left') || toys.holds('right')
  /** From an armed press until the next one: that click is the item's, and nothing behind it answers. */
  let toyClick = false
  /** What an item can bounce off here, or null where a place has toys of its own. */
  function toyWorld(here: Vector3, floor: number) {
    if (cubeArena.active || ladder.riding || zone === 'wizbattle' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'alchemy-lab' || zone === 'princess-bridge' || (zone === 'wasteland' && wasteland.armed) || (zone === 'space-couch' && spaceCouch.inPlay)) return null
    if (zone === 'superfamous') return city.within(here) ? cityToys : null
    toyRooms.look(here, floor, performance.now() / 1000)
    return toyRooms
  }
  /** Off a trampoline in a room, where nobody has any weight otherwise: how high they are, and how fast they still go up. */
  const hop = { up: 0, high: 0, zone: zone as SpaceZone }
  resetSoundscapeJet = () => {
    flatPowerJet.reset(); xrPowerJets.left.reset(); xrPowerJets.right.reset()
    flatFlight.reset(); xrFlight.left.reset(); xrFlight.right.reset()
    jetThrottle = 0; flightLift = null
    wingStroke = 0; flap.reset(); wingsOn = wingLanding = false
    if (soundscapeZone(zone)) hop.high = hop.up = 0
  }
  function hopOn(eyes: { position: Vector3 }, seconds: number) {
    // Sent somewhere else in the middle of one: they stand where they were put.
    if (hop.zone !== zone) { hop.zone = zone; hop.high = hop.up = wingStroke = 0; flap.reset(); wingsOn = wingLanding = false }
    const flying = zone !== 'abyssal' && flightReady() && flightLift !== null
    const flapping = wingsReady() && wingStroke > 0
    if (!hop.high && hop.up <= 0 && !flapping && !(flying && flightLift! > 0) && !(zone !== 'abyssal' && jetReady() && jetThrottle > 0)) return
    const dt = Math.min(0.05, seconds), over: Vec3 = [eyes.position.x, eyes.position.y, eyes.position.z]
    hop.up -= 9 * dt
    if (flapping) { wingLanding = true; hop.up = wingLift(hop.high, comfort.value === 'gentle') }
    else if (wingLanding) hop.up = Math.max(-1.35, hop.up)
    if (zone !== 'abyssal' && jetReady() && jetThrottle > 0) hop.up = jetClimb(hop.high, comfort.value === 'gentle', jetThrottle)
    if (flying) hop.up = flightClimb(hop.high, comfort.value === 'gentle', flightLift!)
    let step = Math.max(-hop.high, hop.up * dt)
    if (step > 0 && toyRooms.trace(over, [over[0], over[1] + step + 0.2, over[2]], 0.1)) step = hop.up = 0
    hop.high += step; eyes.position.y += step
    if (hop.high <= 1e-4) { hop.high = hop.up = 0; wingLanding = false }
  }
  const toyWay = Vector3.Forward(), toyRight = Vector3.Right(), TO_RIGHT = Vector3.Right()
  const arToyWorld = new ArToyWorld()
  let arToyTracked = false
  function updateToys(here: Vector3 | undefined, seconds: number) {
    const eyes = scene.activeCamera
    if (!here || !eyes || (immersiveAr && !arToyTracked)) return
    eyes.getDirectionToRef(AHEAD_ON_PAGE, toyWay); eyes.getDirectionToRef(TO_RIGHT, toyRight)
    if (immersiveAr || zone === 'superfamous') { hop.high = hop.up = 0; hop.zone = zone } else hopOn(eyes, seconds)
    wingStroke = Math.max(0, wingStroke - Math.min(0.05, seconds))
    wings.update(wingsOn && wingWorld(zone), here, Math.atan2(toyWay.x, toyWay.z), wingStroke / 0.28, comfort.value === 'gentle')
    flapButton.hidden = immersive || !wingsOn || !wingWorld(zone)
    canvas.dataset.wings = wingsOn && wingWorld(zone) ? 'equipped' : 'off'
    canvas.dataset.wingHeight = hop.high.toFixed(3)
    const inCity = zone === 'superfamous', height = immersive ? eyeHeight() : 1.65
    const trackedFloor = immersiveAr ? arToyWorld.floor : undefined
    const floor = trackedFloor ?? (inCity ? 0 : Math.round((here.y - hop.high - height) * 10) / 10)
    const tall = trackedFloor === undefined ? height : here.y - trackedFloor
    const world = immersiveAr
      ? trackedFloor === undefined ? { trace: () => null, under: () => floor } : arToyWorld
      : toyWorld(here, floor)
    if (!immersive) { const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, eyes); toys.pointer = { from: ray.origin, way: ray.direction }; reserveWebButton(inCity, toys.waves) }
    toys.update(seconds, { eyes: here, way: toyWay, right: toyRight, tall, floor, world, camera: eyes, immersive, ar: immersiveAr, dancing: !!effects.world.screens, rare: effects.settings().rare, placeKey: zone,
      bubbleNeighbors: () => {
        const debbie = familiar.bubbleContact()
        const herePlayers = immersiveAr ? [] : [...avatars.values()].flatMap(avatar => [
          { at: avatar.head.position.asArray() as Vec3, reach: 0.2 },
          { at: avatar.torso.position.asArray() as Vec3, reach: 0.26 },
        ])
        return debbie ? [debbie, ...herePlayers] : herePlayers
      },
      rising: inCity ? city.rising : hop.up, grounded: inCity ? city.onFeet : !hop.high && hop.up <= 0,
      // The roofs are in the city; a room is for a hop.
      jump: (up, x, z) => { if (immersiveAr) return; if (inCity) city.launch(up, x, z); else hop.up = Math.min(8.4, up) } })
  }
  scene.onPointerObservable.add(info => {
    if (info.type === PointerEventTypes.POINTERDOWN) toyClick = !immersive && !cubeArena.active && toys.armed && (info.event as PointerEvent).button === 0
    toys.firing = toyClick && info.type === PointerEventTypes.POINTERDOWN
  }, PointerEventTypes.POINTERDOWN | PointerEventTypes.POINTERUP)
  for (const over of ['pointerup', 'pointercancel', 'blur'] as const) window.addEventListener(over, () => { toys.firing = false })
  // Stone and ice work for as long as the page's button is held.
  scene.onPointerObservable.add(info => {
    if (toyClick || (info.event as PointerEvent).button !== 0) return
    if (info.type === PointerEventTypes.POINTERUP) city.release()
    else if (!immersive && !cubeArena.active && zone === 'superfamous') { const hit = scene.pick(scene.pointerX, scene.pointerY), ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera); if (!games.owns(hit?.pickedMesh) && !huntAim(ray)) city.press(ray, hit) }
  }, PointerEventTypes.POINTERDOWN | PointerEventTypes.POINTERUP)
  // A click there may be at nothing at all: the sky is where most fire goes.
  scene.onPointerObservable.add(info => {
    if (toyClick || immersive || cubeArena.active || zone !== 'superfamous' || (info.event as PointerEvent).button !== 0) return
    const hit = scene.pick(scene.pointerX, scene.pointerY)
    if (pressHunt(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) return
    if (!games.owns(hit?.pickedMesh) && city.pick(hit, scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera), tapToGo && !play.middle) === 'gone') wentByTap()
  }, PointerEventTypes.POINTERTAP)
  scene.onPointerObservable.add(info => {
    if (!immersive && !cubeArena.active && zone === 'finders-keepers' && (info.event as PointerEvent).button === 0) hunt.tap(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))
    if (toyClick || immersive || cubeArena.active || (zone !== 'wasteland' && zone !== 'abyssal' && zone !== 'faerie' && zone !== 'sunset' && zone !== 'dream-theatre') || (info.event as PointerEvent).button !== 0) return
    if (zone !== 'wasteland' && pressWay(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) return
    // Most of what there is to press there hangs in the air, over no floor.
    if (zone === 'dream-theatre') { const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera); if (!games.owns(scene.pick(scene.pointerX, scene.pointerY)?.pickedMesh) && !dream.press(ray, false, null, theatre.far(ray)) && !theatre.press(ray) && !dream.send(ray)) tapGround(); return }
    if (zone === 'sunset') { if (!pressBeach(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) tapGround(); return }
    if (zone === 'faerie') {
      const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera)
      if ((faerie.player.aim(ray) || !pressDjs(ray)) && !faerie.press(ray) && !theatre.press(ray) && !((info.event as PointerEvent).shiftKey ? faerie.plant(ray) : faerie.send(ray))) tapGround()
      return
    }
    if (zone === 'abyssal') {
      const ray = scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera)
        if ((abyss.player.aim(ray) || !pressDjs(ray)) && !abyss.press(ray) && !theatre.press(ray)) {
        if ((info.event as PointerEvent).shiftKey) abyss.pointSchool(ray); else if (!abyss.send(ray)) tapGround()
      }
      return
    }
    if (!games.owns(scene.pick(scene.pointerX, scene.pointerY)?.pickedMesh) && !wasteland.press(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) tapGround()
  }, PointerEventTypes.POINTERTAP)
  // The wheel scrolls the poster wall under the mouse.
  scene.onPointerObservable.add(info => {
    if (immersive || cubeArena.active) return
    const event = info.event as WheelEvent
    if (posterWall.wheel(scene.pick(scene.pointerX, scene.pointerY), event.deltaY * (event.deltaMode === 1 ? 32 : 1.4)) || [jukebox, abyss.player, faerie.player, neon.player, sunset.player, dream.player].some(player => player.wheel(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera), event.deltaY, performance.now()))) event.preventDefault()
  }, PointerEventTypes.POINTERWHEEL)
  scene.onPointerObservable.add(info => {
    // In the headset the trigger's own ray has already pressed it (select, below). Babylon's click comes as well when a pinch
    // turns into a pull, and when a hand or controller that ever pressed anything is put away: neither is a press.
    if (immersive || (info.event as PointerEvent).pointerType === 'xr') return
    if (toyClick || cubeArena.active || zone === 'wizbattle' || zone === 'alien-midwife' || zone === 'princess-bridge' || (zone === 'alchemy-lab' && labTook) || games.owns(info.pickInfo?.pickedMesh) || comicStand.pick(info.pickInfo) || desktopScreen.pick(info.pickInfo) || posterWall.pick(info.pickInfo) || jukebox.press(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera), info.pickInfo)) return
    // A desktop click that only focuses the canvas from across the hall must not open a door.
    if (zone === 'hub' && dressingMirror.pick(info.pickInfo, camera.position, HUB_CLICK_REACH)) {
      element<HTMLButtonElement>('wardrobe-open').click()
      return
    }
    if (zone === 'hub' && talkCard.pick(info.pickInfo, camera.position, HUB_CLICK_REACH)) return
    if (zone === 'hub' && hub.pick(info.pickInfo, HUB_CLICK_REACH)) return
    if (zone === 'cube-world' && (cubeRoom.pick(info.pickInfo) || wizGate.pick(info.pickInfo, scene.activeCamera?.position ?? camera.position) || labDoor.pick(info.pickInfo, scene.activeCamera?.position ?? camera.position))) return
    if (zone === 'infinite-gallery' && galleryRoom.pick(info.pickInfo)) return
    if (zone === 'space-couch' && spaceCouch.pick(info.pickInfo)) return
    if (zone === 'superfamous' || zone === 'finders-keepers') return
    if (zone === 'band-stage' && bandRoom.pick(info.pickInfo)) return
    if (zone === 'neon' && pressWay(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) return
    if (zone === 'velvet-crypt' && !immersive && crypt.press(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) return
    if (zone === 'neon' && !immersive && pressClub(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))) return
    if (zone !== 'wasteland' && zone !== 'abyssal' && zone !== 'faerie' && zone !== 'sunset' && zone !== 'dream-theatre' && !tapGround()) handlePlacementPick(info.pickInfo)
  }, PointerEventTypes.POINTERPICK)
  function joinRoom(service: string, roomId: string, bearer: string) {
    if (cubeArena.active) return
    sunsetRoomConnected = false
    clearSunsetMounts()
    if (guestDoor?.visiting) guestDoor.leave()
    visiting = false
    sharedMode = true
    cubeArena.updateAvailability()
    // From one room straight into another: the music goes along.
    joining = true
    try {
      connection.connect(service, roomId, bearer)
      joining = false
      music.connect(service, bearer)
      bandRoom.connectSongs(serviceOrigin(service), bearer)
      effects.connect(serviceOrigin(service), bearer)
      portableCauldron.close(false)
      alchemy.connect(labSaves(serviceOrigin(service), bearer))
      games.client.connect(serviceOrigin(service), bearer)
      wiz.link.signIn(serviceOrigin(service), roomId, bearer)
      hunt.link.signIn(serviceOrigin(service), roomId, bearer)
      sharedMedia.configure(service, bearer)
      desktop.configure(serviceOrigin(service), roomId, bearer)
      steam.configure(serviceOrigin(service), roomId, bearer)
      vault.configure(serviceOrigin(service), roomId, bearer)
      rememberJoin(storage(), service, roomId)
    } catch {
      joining = sharedMode = false
      cubeArena.updateAvailability()
      connection.disconnect()
      status.textContent = 'Check the trusted service origin, room ID and session token'
    }
  }
  /** In as a guest: the room, the chat and the games, and nothing that belongs to an account. */
  function visitAsGuest(entry: Entry) {
    if (cubeArena.active) return
    sunsetRoomConnected = false
    clearSunsetMounts()
    const service = endpoint.value.trim()
    visiting = sharedMode = true
    cubeArena.updateAvailability()
    connection.connect(service, entry.roomId, entry.key)
    wiz.link.signIn(serviceOrigin(service), entry.roomId, entry.key)
    hunt.link.signIn(serviceOrigin(service), entry.roomId, entry.key)
    showRoomRetry()
    signInStatus.textContent = 'You are ' + entry.name + ', a guest of ' + entry.host + '.'
    if (entry.match) { wiz.seek(entry.match); downToWiz() }
    canvas.focus()
  }
  joinForm.addEventListener('submit', event => {
    event.preventDefault()
    const bearer = token.value.trim()
    token.value = ''
    joinRoom(endpoint.value.trim(), room.value.trim(), bearer)
  })
  // No pasted credentials: the room service address and last room are
  // remembered here; the session comes from kindrobots.org on each visit.
  function storage() { try { return window.localStorage } catch { return undefined } }
  const signIn = element<HTMLButtonElement>('kr-sign-in')
  const signInStatus = element('kr-sign-in-status')
  const roomChoice = element<HTMLSelectElement>('room-choice')
  const joinOther = element<HTMLDetailsElement>('join-other')
  endpoint.value ||= defaultEndpoint(storage(), __HOLODECK_ROOM_SERVICE__, location, __HOLODECK_PUBLIC_HOSTS__)
  room.value ||= rememberedRoom(storage()) ?? ''
  let chooserBearer = '', roomName = ''
  function clearRoomPicker() {
    chooserBearer = ''
    roomChoice.hidden = true
    roomChoice.replaceChildren()
  }
  /** Signing in is the tablet's first screen for anybody who is not in. One that is away stays away, and asks when it comes out. */
  function askWho() { toAsk = !tabletOut() || immersive; if (!toAsk) sidePanels.show('account-panel') }
  element<HTMLButtonElement>('look-round').addEventListener('click', () => { sidePanels.close(); canvas.focus({ preventScroll: true }) })
  const signOut = element<HTMLButtonElement>('kr-sign-out')
  toolkit.connectFamiliar(familiar, cat)
  const catEditor=new CatRoomEditor(scene,()=>window.localStorage,()=>{
    const p=scene.activeCamera?.globalPosition??camera.position;return [p.x,p.y,p.z]
  },(status,count)=>{
    canvas.dataset.catEditStatus=status;canvas.dataset.catEditCount=String(count)
    toolkit.refreshCatEditor()
  },walls=>catStarter.setWalls(walls),()=>immersive)
  toolkit.connectCatEditor(catEditor,()=>zone==='cat-room-starter'&&!immersiveAr)
  if(startAt==='cat-room')catEditor.start()
  toolkit.connectAccount({
    view: () => ({
      state: accountState === 'out' && !signOut.hidden ? (roomAccessCheck === 'checking' ? 'busy' : 'ready') : accountState,
      line: (accountState === 'out' && !signOut.hidden ? signInStatus.textContent : status.textContent) ?? '',
      room: accountState === 'in' ? roomName : '', canLeave: sharedMode && !canRejoinRoom(),
      canSignOut: !signOut.hidden, canRejoin: canRejoinRoom(), retryLabel: roomRetryLabel(),
    }),
    sheet: which => sidePanels.toggle(which === 'account' ? 'account-panel' : 'more-panel'),
    leave: () => leave.click(), rejoin: () => rejoinRoom.click(), signOut: () => signOut.click(),
  })
  function offerRooms(rooms: readonly RoomChoice[]) {
    roomChoice.replaceChildren(new Option('Choose a room', ''), ...rooms.map(r => new Option(r.name + ' · ' + r.role, r.roomId)))
    roomChoice.hidden = false
    askWho()
  }
  roomChoice.addEventListener('change', () => {
    const chosen = roomChoice.value
    if (!chosen || !chooserBearer) return
    room.value = chosen; roomName = roomChoice.selectedOptions[0]?.textContent?.split(' · ')[0] ?? ''
    const bearer = chooserBearer
    clearRoomPicker()
    roomAccessCheck = 'verified'
    showRoomRetry()
    signInStatus.textContent = 'Signed in. Joining ' + roomName + '.'
    joinRoom(endpoint.value.trim(), chosen, bearer)
  })
  const loginForm = element<HTMLFormElement>('kr-login')
  const username = element<HTMLInputElement>('kr-username')
  const password = element<HTMLInputElement>('kr-password')
  const loginSubmit = element<HTMLButtonElement>('kr-login-submit')
  function showSignedIn(signedIn: boolean) {
    username.hidden = password.hidden = loginSubmit.hidden = signedIn
    element<HTMLButtonElement>('kr-google').hidden = signedIn
    signOut.hidden = !signedIn
    savedSignIn = signedIn
    showRoomRetry()
  }
  // One path for every way in: list this account's rooms, join the remembered
  // or only one, else offer a choice. A remembered session the room service
  // refuses is forgotten, so the box asks again instead of failing quietly.
  async function enterWith(bearer: string, remembered: boolean) {
    const attempt = ++signInAttempt
    clearRoomPicker()
    roomAccessCheck = 'checking'
    showRoomRetry()
    const service = endpoint.value.trim()
    if (!service) {
      joinOther.open = true
      signInStatus.textContent = 'Enter the trusted room service address once under Other ways to join; it is remembered.'
      roomAccessCheck = 'unavailable'
      showRoomRetry()
      return
    }
    try {
      const rooms = await roomsForSignIn(service, bearer)
      if (attempt !== signInAttempt) return
      rememberSession(storage(), bearer)
      const pick = pickRoom(rooms, room.value.trim() || rememberedRoom(storage()))
      roomAccessCheck = pick ? 'verified' : rooms.length ? 'choose' : 'no-room'
      showSignedIn(true)
      if (pick) {
        room.value = pick.roomId; roomName = pick.name
        signInStatus.textContent = 'Signed in. Joining ' + pick.name + '…'
        joinRoom(service, pick.roomId, bearer)
      } else if (rooms.length) {
        chooserBearer = bearer
        offerRooms(rooms)
        signInStatus.textContent = 'Signed in. Choose a room.'
      } else {
        signInStatus.textContent = publicMediaAccount('no-room', true, false).line
        askWho()
      }
    } catch (error) {
      if (attempt !== signInAttempt) return
      if (sessionRefused(error)) {
        forgetSession(storage())
        roomAccessCheck = 'out'
        showSignedIn(false)
        askWho()
        signInStatus.textContent = remembered ? 'Your saved sign-in has ended. Sign in again.'
          : 'This Kind Robots account has no Holodeck access. Ask an admin to add it.'
      } else {
        roomAccessCheck = 'unavailable'
        showRoomRetry()
        signInStatus.textContent = 'Could not reach the room service. Check its address.'
      }
    }
  }
  loginForm.addEventListener('submit', async event => {
    event.preventDefault()
    if (cubeArena.active || loginSubmit.disabled) return
    loginSubmit.disabled = true
    signInStatus.textContent = 'Signing in…'
    const secret = password.value
    password.value = ''
    try {
      const bearer = await loginWithPassword(username.value, secret)
      await enterWith(bearer, false)
    } catch (error) {
      const reason = error instanceof LoginError ? error.reason : 'unavailable'
      signInStatus.textContent = reason === 'credentials' ? 'That username and password did not match a Kind Robots account.'
        : reason === 'busy' ? 'Too many tries. Wait a minute, then sign in again.'
        : 'Kind Robots could not be reached. Try again in a moment.'
    } finally { loginSubmit.disabled = false }
  })
  rejoinRoom.addEventListener('click', async () => {
    if (!canRejoinRoom() || cubeArena.active) return
    const bearer = rememberedSession(storage())
    if (!bearer) { clearRoomPicker(); roomAccessCheck = 'out'; showSignedIn(false); askWho(); return }
    retryingRoom = true
    showRoomRetry()
    signInStatus.textContent = 'Checking room access…'
    try { await enterWith(bearer, true) }
    finally { retryingRoom = false; showRoomRetry() }
  })
  signOut.addEventListener('click', () => {
    familiar.clear(); cat.clear()
    signInAttempt++
    clearRoomPicker()
    roomAccessCheck = 'out'
    forgetSession(storage())
    showSignedIn(false)
    if (sharedMode) leave.click()
    music.forget(); player.forget()
    signInStatus.textContent = 'Signed out on this device.'
  })
  signIn.addEventListener('click', async () => {
    if (cubeArena.active || signIn.disabled) return
    signIn.disabled = true
    signInStatus.textContent = 'Waiting for kindrobots.org…'
    try {
      await enterWith(await requestKindRobotsSession(), false)
    } catch (error) {
      const reason = error instanceof SignInError ? error.reason : ''
      signInStatus.textContent = reason === 'blocked' ? 'The browser blocked the sign-in window. Allow popups for this page.'
        : reason === 'denied' ? 'That window is for admin accounts; use the username and password box instead.'
        : reason === 'closed' ? 'Sign-in window closed.'
        : reason === 'timeout' ? 'Sign-in timed out.'
        : 'Could not reach the room service. Check its address.'
    } finally { signIn.disabled = false }
  })
  function tabStorage() { try { return window.sessionStorage } catch { return undefined } }
  element<HTMLButtonElement>('kr-google').addEventListener('click', () => {
    if (cubeArena.active) return
    signInStatus.textContent = 'Opening Google sign-in…'
    window.location.assign(googleSignInUrl(tabStorage(), location.origin))
  })
  // Back from Kind Robots with a session: take it out of the address bar at
  // once, then sign in and remember it like the password box does.
  const returned = location.hash.includes('kr-session=') ? readReturnedSession(location.hash, tabStorage()) : null
  if (location.hash.includes('kr-session=')) history.replaceState(null, '', location.pathname + location.search)
  if (returned) rememberSession(storage(), returned)
  // A device that signed in before goes straight back to its room.
  // Whoever comes by a friend's link is asked in first.
  const saved = rememberedSession(storage())
  // Signed out: the tablet's first screen asks who they are.
  const backIn = () => { if (saved) { showSignedIn(true); signInStatus.textContent = 'Signing you back in…'; void enterWith(saved, true) } else askWho() }
  guestDoor = new GuestDoor({ service: () => endpoint.value.trim(), enter: visitAsGuest, declined: () => { if (!sharedMode) backIn() } })
  if (returned) guestDoor.leave()
  toolkit.connectResourceDecks(publicResourceScope())
  if (!guestDoor.begin()) backIn()
  const codeForm = element<HTMLFormElement>('invite-code'), codeText = element<HTMLInputElement>('invite-code-text')
  codeForm.addEventListener('submit', event => {
    event.preventDefault()
    if (cubeArena.active) return
    if (guestDoor.typed(codeText.value)) codeText.value = ''
    else signInStatus.textContent = 'An invite code is eight letters and numbers, like ABCD-EFGH.'
  })
  endpoint.addEventListener('change', () => {
    if (!chooserBearer || !endpoint.value.trim()) return
    const bearer = chooserBearer
    void roomsForSignIn(endpoint.value.trim(), bearer).then(rooms => {
      const pick = pickRoom(rooms, rememberedRoom(storage()))
      if (pick) { chooserBearer = ''; room.value = pick.roomId; joinRoom(endpoint.value.trim(), pick.roomId, bearer) }
      else offerRooms(rooms)
    }, () => { signInStatus.textContent = 'Could not reach the room service. Check its address.' })
  })
  leave.addEventListener('click', () => {
    cubeAuthorized = false
    cubeArena.updateAvailability()
    sharedMode = false
    if (visiting) guestDoor.leave()
    connection.disconnect()
    visiting = false
    cubeArena.updateAvailability()
    signInStatus.textContent = 'You left the room.'
  })
  comfort.addEventListener('change', () => {
    camera.speed = comfort.value === 'gentle' ? 0.12 : 0.22
  })
  reset.disabled = false
  reset.addEventListener('click', () => {
    if (sharedMode && !current) return
    // Reset on the next render boundary, after any previous movement update.
    heldMove = 0
    resetPending = true
    canvas.focus()
  })
  // Touch-accessible held movement uses the same collision-aware camera input.
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
    const stop = () => {
      heldMove = 0
      camera.cameraDirection.set(0, 0, 0)
    }
    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || scene.activeCamera !== camera) return
      button.setPointerCapture(event.pointerId)
      heldMove = button.dataset.move === 'forward' ? 1 : -1
    })
    for (const name of ['pointerup', 'pointercancel'] as const) button.addEventListener(name, event => {
      stop()
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId)
    })
    button.addEventListener('lostpointercapture', stop)
    window.addEventListener('blur', stop)
    window.addEventListener('pagehide', stop)
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-turn]')) {
    button.addEventListener('click', () => {
      if (scene.activeCamera === camera) camera.rotation.y += Number(button.dataset.turn) * Math.PI / 6
    })
  }
  // Launch hub portals. A doorway never closes this page or ends the VR session
  // (owner direction 2026-12-19): a room that is not here yet says so in the
  // doorway. Nothing here changes room access or credentials.
  const hubStatus = element('hub-status')
  function showDoorNotice(destination: HubDestination) {
    const detail = hubDoorNotice(destination, immersive)
    if (!detail) return false
    hub.showNotice(destination.id, destination.label, detail)
    hubStatus.replaceChildren(destination.label + ': ' + detail)
    const route = HUB_PREVIEW_ROUTES[destination.id]
    if (route && !immersive) {
      // The flat authoring preview stays one deliberate click away, in its own tab.
      const link = document.createElement('a')
      link.href = '?preview=' + encodeURIComponent(route)
      link.target = '_blank'
      link.rel = 'noopener'
      link.textContent = 'Open its flat preview in a new tab'
      hubStatus.append(' ', link)
    }
    return true
  }
  function enterHubDestination(destination: HubDestination) {
    if (cubeArena.active) return
    canvas.dataset.hubDestination = destination.id
    if (destination.mode === 'room') {
      // Walk into the same room in either mode. The public lobby never requests a token.
      if (mediaBrowserAvailable) return
      // The media room's VR entry belongs to the room-access work; a listener
      // that handles this event calls preventDefault() and takes over.
      const handled = !window.dispatchEvent(new CustomEvent('holodeck:enter-room', {
        cancelable: true, detail: { destination: destination.id },
      }))
      if (handled) return
      if (immersive) toolkit.showLibrary()
      else guestMedia.open()
      hubStatus.textContent = mediaBrowserAvailable ? 'Media Room: your shared libraries' :
        publicMediaAccount(roomAccessCheck, canRejoinRoom(), visiting).line || 'Media Room: browse public shelves or sign in for family playback'
      return
    }
    if (destination.mode === 'gallery') { goGallery(true); return }
    if (destination.mode === 'portal') { const at = scene.activeCamera?.position; if (at) carry(couchEntry([at.x, HUB_SPAWN.position[1], at.z], COUCH_ENTRY_DEPTH)); return }
    if (destination.mode === 'city') { goCity(); return }
    if (destination.mode === 'ward') { goWard(); return }
    if (destination.mode === 'lab') { goLab(); return }
    if (destination.mode === 'bridge') { goBridge(); return }
    if (destination.mode === 'crypt') { goCrypt(); return }
    // Cube World's doorway stands open onto its studio: walking in is entering.
    if (HUB_WALK_IN.has(destination.id)) return
    showDoorNotice(destination)
  }
  // A private room that connects moves nobody; without one, the start is the middle of the city.
  if (flatReturn) {
    const returning = spaceZone(flatReturn.at)
    if (startAt === 'cat-room' && (returning === 'cat-room-starter' || catEditor.contains(flatReturn.at[0], flatReturn.at[2]))) goCatStarter()
    else if (returning === 'slime-city') slimeRoom.prepare()
    standAt(flatReturn.at, flatReturn.look)
  }
  else if (startInCity && !sharedMode) spawn()
  // A link straight to a hunt, as from a card on Kind Robots; leaving it comes out at its door in the city.
  const visit = ({ 'finders-keepers': 'haystack', 'what-the-duck': 'ducks', 'curio-shop': 'curios', 'constellation-prize': 'stars' } as Record<string, HuntId | undefined>)[new URLSearchParams(location.search).get('visit') ?? '']
  if (!flatReturn && !sharedMode && visit) throughDoor(visit)
  if (!flatReturn && !sharedMode && new URLSearchParams(location.search).get('visit') === 'alien-midwife') goWard()
  if (!flatReturn && !sharedMode && new URLSearchParams(location.search).get('visit') === 'alchemy-lab') goLab()
  if (!flatReturn && !sharedMode && new URLSearchParams(location.search).get('visit') === 'princess-bridge') goBridge()
  if (!flatReturn && !sharedMode && new URLSearchParams(location.search).get('visit') === 'velvet-crypt') goCrypt()
  canvas.addEventListener('pointerdown', () => canvas.focus())
  const updateDesktopLook = lockDesktopLook(canvas, button =>
    !immersive && !cubeArena.active && !wiz.inPlay && !games.inPlay && scene.activeCamera === camera &&
    camera.inputs.attachedToElement && (button !== 0 || !toys.armed) && !(button === 0 && zone === 'alchemy-lab' && labTook) && (button !== 2 || zone !== 'superfamous'),
  )
  let renderedFrames = 0, opened = false
  engine.runRenderLoop(() => {
    updateDesktopLook()
    const frameStarted = performance.now()
    galleryRoom.meter.begin()
    steam.tick()
    play.step(engine.getDeltaTime() / 1000, immersive || document.hidden)
    toolkitKeys.update(!immersive && (play.used === 'keys' || play.used === 'pad'))
    if (cubeArena.active) { portableCauldron.close(false); familiar.update(undefined,false,0); cat.update(undefined,false,0); voice.updateListener(null); cubeArena.render(engine.getDeltaTime()); return }
    portableCauldron.update(engine.getDeltaTime() / 1000, zone, portableAlchemyMode(), !document.hidden && (!immersive || headset?.session?.visibilityState === 'visible'))
    if (immersiveAr && scene.activeCamera && scene.activeCamera !== camera) {
      familiar.update(arFamiliarFrame,false,engine.getDeltaTime())
      cat.update(arFamiliarFrame,true,engine.getDeltaTime())
      // No world portals, collisions that move the viewer, recenter operations, or avatar pose uploads in AR.
      updateToys(scene.activeCamera.position, engine.getDeltaTime() / 1000)
      for (const root of [...handsAndTools(), ...meshes, ...placedMeshContainers.flatMap(container => container.rootNodes)]) {
        if ('layerMask' in root) (root as AbstractMesh).layerMask |= AR_LAYER
        for (const mesh of root.getChildMeshes()) mesh.layerMask |= AR_LAYER
      }
      for (const root of ['toys', 'toy-fx']) for (const mesh of scene.getTransformNodeByName(root)?.getChildMeshes() ?? []) mesh.layerMask |= AR_LAYER
      for (const name of ['toy-plate', 'party-bits', 'party-paint', 'party-trails']) {
        const mesh = scene.getMeshByName(name); if (mesh) mesh.layerMask |= AR_LAYER
      }
      scene.autoClear = true
      scene.clearColor.set(0, 0, 0, 0)
      scene.activeCamera.layerMask = AR_LAYER
      for (const eye of scene.activeCamera.rigCameras) eye.layerMask = AR_LAYER
      scene.render()
      galleryRoom.rendered(frameStarted, headset?.currentTimestamp)
      return
    }
    if (resetPending) {
      resetPending = false
      if (scene.activeCamera === camera && (!sharedMode || current)) {
        spawn(current?.scene.spawn)
        canvas.dataset.resetCount = String(++resetCount)
      }
    }
    const pace = powerPace()
    if (!immersive) {
      const free = scene.activeCamera === camera && !!camera.inputs.attachedToElement && !document.hidden && document.hasFocus()
      jetThrottle = flatPowerJet.step(zone, jetReady() && scene.activeCamera === camera && !!camera.inputs.attachedToElement && !document.hidden, cityKeys.has('Space'), 1)
      const up = holds(cityKeys, 'city', 'up'), down = holds(cityKeys, 'city', 'down')
      if (!free) wingStroke = 0
      const flight = flightReady() && free
      const directed = flatFlight.step(zone, flight, up || down, 1)
      flightLift = flight ? directed ? Number(up) - Number(down) : fingers.matches && !up ? -0.7 : 0 : null
    }
    camera.speed = (comfort.value === 'gentle' ? 0.12 : 0.22) * (zone === 'abyssal' ? 1 : flightReady() && flightLift !== null && hop.high > 0 ? (comfort.value === 'gentle' ? 1.15 : 1.55) : pace)
    if (flatPowerJump.step(zone, !immersive && zone !== 'abyssal' && !wingsOn && pace > 1 && scene.activeCamera === camera && !!camera.inputs.attachedToElement, cityKeys.has('Space')) && hop.zone === zone && !hop.high && hop.up <= 0) hop.up = 3.2
    if (heldMove && scene.activeCamera === camera) {
      camera.cameraDirection.addInPlace(camera.getDirection(Vector3.Forward()).scale(heldMove * camera.speed * Math.min(engine.getDeltaTime(), 50) / 80))
    }
    interpolatePresence()
    // Visual easing never changes the collision/pick root or outgoing pose.
    let moving = 0
    for (const preview of characterPreviews) {
      if (!preview.motion) continue
      const sample = advancePreviewMotion(preview.motion, engine.getDeltaTime())
      preview.rendered = sample.position
      preview.visual.position.copyFrom(Vector3.TransformNormal(
        position(sample.position).subtract(preview.root.position), preview.root.computeWorldMatrix(true).clone().invert()))
      if (sample.active) moving++
      else { preview.motion = null; preview.visual.position.setAll(0) }
    }
    canvas.dataset.characterMotion = String(moving)
    // Local preview only; never write viewer gaze into room state.
    const viewer = scene.activeCamera?.globalPosition
    if (viewer) for (const preview of characterPreviews) {
      const inverse = preview.visual.computeWorldMatrix(true).clone().invert()
      const local = Vector3.TransformCoordinates(viewer, inverse)
      const distance = Vector3.Distance(viewer, preview.visual.getAbsolutePosition())
      preview.yaw = stepCharacterGaze(preview.yaw, characterGazeTarget(local.x, local.z, distance), engine.getDeltaTime())
      preview.head.rotation.y = preview.yaw
    }
    const viewerFrame = sharedMedia.cinemaFrame()
    const cinemaFrame = viewerFrame ?? guestPresentation.cinemaFrame() ?? guestMedia.cinemaFrame()
    const portableViewer = !visiting && !cubeArena.active && current ? sharedMedia.portableViewerScope() : undefined
    const pocketScope = !visiting && !cubeArena.active && current ? current.roomId + ':' + zone : undefined
    pocketClip.updateAccess(pocketScope, sharedMedia.catalogAccess())
    const clipFrame = pocketClip.frame
    const portableWasOpen = portableMedia.status === 'away'
    portableMedia.update(clipFrame ?? viewerFrame, clipFrame ? pocketScope + ':clip' :
      pocketScope && portableViewer !== undefined ? pocketScope + ':' + portableViewer : undefined,
      scene.activeCamera, immersive, performance.now())
    if (clipFrame && !pocketFrameReady) portableMedia.toggle(scene.activeCamera)
    else if (clipFrame && portableWasOpen && portableMedia.status !== 'away') pocketClip.stop()
    pocketFrameReady = !!clipFrame
    if (pocketClip.state === 'unavailable' || pocketClip.state === 'select') delete canvas.dataset.pocketClip
    else canvas.dataset.pocketClip = pocketClip.state
    comicStand.update(cubeArena.active ? undefined : mediaBrowser.comicView(), comicEyes)
    // The Media Room keeps its screen station, switched off, before a room is joined.
    const galleryProjection = zone === 'infinite-gallery' && galleryDepthSession &&
      sharedMedia.cinemaShowing === galleryDepthSession ? galleryDepthPose : undefined
    cinema.update(galleryProjection || !theatre.draws(cinemaFrame) ? cinemaFrame : undefined,
      galleryProjection ?? current?.scene.spawn ?? MEDIA_ENTRY_POSE,
      galleryProjection ? 'gallery-private-depth' : current?.roomId ?? 'media-room-idle',
      performance.now(), galleryProjection ? undefined : theatre.stage,
      zone === 'dream-theatre' && !galleryProjection ? theatre.stereoMirror : undefined)
    hub.setMediaJoined(!!current || !!cinemaFrame)
    // The desktop picture takes the screen while it runs; the poster wall steps aside as it does for a film.
    desktopScreen.update(cubeArena.active ? undefined : current?.scene.spawn, current?.roomId)
    posterWall.update(cubeArena.active ? undefined : current?.scene.spawn, current?.roomId, !!cinemaFrame || desktopScreen.showing, performance.now())
    updateJukebox(performance.now())
    // The camera's own position: its derived world position reads as the
    // origin, which is inside the Media Room, until a first frame has rendered.
    const here = scene.activeCamera?.position
    if (here && (zone === 'superfamous' ? !city.away && city.isBuilt : zone === 'slime-city') || ladder.riding) {
      const was = ladder.riding
      ladder.update(here!, immersive ? eyeHeight() : 1.65, zone === 'superfamous' ? 'city' : 'room', engine.getDeltaTime() / 1000, !immersive)
      if (ladder.riding !== was) canvas.dataset.ladder = ladder.riding ? zone === 'superfamous' ? 'down' : 'up' : 'off'
      if (ladder.riding) { if (!immersive) stopWalking(); if (zone === 'superfamous') city.carriedOff() }
    } else ladder.update(camera.position, 0, null, 0, false)
    if (city.toManhole < 25) slimeRoom.prepare()
    // The Space Couch's house on Splice Avenue: its living room is the room itself, and the city stands round that.
    const street = here && zone === 'superfamous' && !ladder.riding ? city.within(here) : null
    if (street && here && houseOpen && comesIn([street[0], street[1] - (immersive ? eyeHeight() : 1.65), street[2]])) {
      const local = houseLocal(street)
      // The page's eyes can cover metres in one long frame, and the furniture only stands in their way once they are in.
      if (!immersive) local[2] = Math.min(local[2], HOUSE.enter + 0.8)
      const to = couchPoint(local)
      spaceCouch.inCity(true)
      carryTurned([to[0], here.y, to[2]], COUCH_ROUND.turn)
    } else if (here && zone === 'space-couch' && spaceZone([here.x, here.y, here.z]) === 'space-couch') { // and not reset, or sent somewhere else from the dock or the tablet
      const out = spaceCouch.outToStreet(here)
      if (out) { const at = cityPoint(housePoint(out)); carryTurned([at[0], here.y, at[2]], -COUCH_ROUND.turn) }
    }
    if (here && !cubeArena.active) { crossTheTear(here); crossTheSluice(here); crossFaerie(here); crossNeon(here); crossTheDrain(here) }
    let nextZone = here ? spaceZone([here.x, here.y, here.z]) : zone
    if(here&&startAt==='cat-room'){
      if(catEditor.contains(here.x,here.z))nextZone='cat-room-starter'
      else if(nextZone==='cat-room-starter')nextZone='hub'
    }
    // The doorway of a room entered from the city's street is that street's, not the hall's.
    if (nextZone === 'hub' && cityDoor && cityDoor.door.kind === 'room' && cityDoor.door.room === zone) { toStreet(cityDoor); if (here) nextZone = spaceZone([here.x, here.y, here.z]) }
    // Down to WizBattle and back up is still the same visit to Cube World.
    if (nextZone !== zone) {
      const enteringSky = nextZone === 'finders-keepers' && !!skyVisit && !skyVisit.returning
      const leavingSky = zone === 'finders-keepers' && !!skyVisit
      if (!enteringSky) {
        const from = leavingSky ? skyVisit!.zone : zone
        if (from === 'infinite-gallery' && nextZone !== 'infinite-gallery' && galleryDepthSession) {
          if (sharedMedia.showing === galleryDepthSession) sharedMedia.closePrivate()
          galleryDepthSession = undefined; galleryDepthPose = undefined
        }
        if (cityDoor && nextZone !== 'superfamous' && nextZone !== 'wizbattle' && !(cityDoor.door.kind === 'room' && cityDoor.door.room === nextZone)) cityDoor = null
        if (leavingSky) { skyVisit = null; huntFrom = null; hunt.setFullDome(false) }
      }
      guestMedia.closeModel()
      const wasCatStarter = zone === 'cat-room-starter'
      zone = nextZone; canvas.dataset.zone = zone
      toolkit.refreshCatEditor()
      if (zone === 'cat-room-starter') heading.textContent = 'Cat Room'
      else if (wasCatStarter) heading.textContent = current?.name ?? (sharedMode ? 'Private room' : 'Slime City')
      applyEnvironment(); toolkit.galleryEntered(zone === 'infinite-gallery'); toolkit.worldEntered(!effectsTablet.inRooms)
    }
    catPlayground.hidden = zone !== 'cat-room-starter' || startAt !== 'cat-room' || immersive || immersiveAr
    slimeStudio.hidden = zone !== 'slime-city' || immersive || immersiveAr
    const canFollow = here && !document.hidden && !visiting && !games.inPlay && !wiz.inPlay &&
      (zone === 'cat-room-starter' || zone === 'hub' || zone === 'media-room' || zone === 'cube-world' || zone === 'band-stage' || zone === 'slime-city' || (zone === 'superfamous' && city.isBuilt && !city.away && !city.inPlay))
    const familiarAhead = scene.activeCamera?.getForwardRay(1).direction
    const familiarFrame = canFollow && familiarAhead ? {place:zone,position:[here.x,here.y-(immersive?eyeHeight():1.65),here.z] as Vec3,
      yaw:Math.atan2(familiarAhead.x,familiarAhead.z)} : undefined
    familiar.update(familiarFrame, zone === 'cat-room-starter' && startAt === 'cat-room', engine.getDeltaTime())
    cat.update(familiarFrame, false, engine.getDeltaTime())
    builtCast.update(engine.getDeltaTime())
    hub.update(here, true, engine.getDeltaTime())
    cubeRoom.update(zone === 'cube-world', engine.getDeltaTime())
    // The arena is built while somebody is still in the studio.
    if (zone === 'cube-world') wiz.prepare()
    for (const mouth of [wizGate, labDoor]) mouth.update(zone === 'cube-world', here, engine.getDeltaTime())
    // Every pixel of the arena is painted by sums, so in a headset the corners of the eye get fewer of them.
    const spare = immersive && (zone === 'wizbattle' || softCorners()) && !!headset?.isFixedFoveationSupported
    if (spare !== (wizEdges !== undefined) && headset) { if (spare) { wizEdges = headset.fixedFoveation ?? 0; headset.fixedFoveation = 1 } else { if (immersive) headset.fixedFoveation = wizEdges!; wizEdges = undefined } }
    if (zone === 'wizbattle' && !immersive) wiz.desktop(Math.min(engine.getDeltaTime(), 100) / 1000)
    wiz.update(zone === 'wizbattle', scene.activeCamera, engine.getDeltaTime(), immersive, eyeHeight())
    wizInvite.update(here, scene.activeCamera?.getForwardRay(1).direction, immersive, zone === 'wizbattle' || cubeArena.active || hunt.takesPart)
    arrivals.update(here, scene.activeCamera?.getForwardRay(1).direction, immersive, ((zone === 'wizbattle' || zone === 'alien-midwife' || zone === 'princess-bridge') && immersive) || cubeArena.active || hunt.takesPart)
    songHere.update(here, scene.activeCamera?.getForwardRay(1).direction, immersive, ((zone === 'wizbattle' || zone === 'alien-midwife' || zone === 'princess-bridge') && immersive) || cubeArena.active || hunt.takesPart)
    huntInvite.update(here, scene.activeCamera?.getForwardRay(1).direction, immersive, zone === 'wizbattle' || cubeArena.active || hunt.takesPart)
    bandRoom.update(zone === 'band-stage', zone === 'hub')
    if (zone === 'space-couch' && city.isBuilt) spaceCouch.inCity(spaceCouch.byStreet)
    spaceCouch.update(zone === 'space-couch', here, engine.getDeltaTime())
    const couchBelow = zone === 'space-couch' ? spaceCouch.below : null
    if (couchBelow === null) city.backdrop(null)
    houseOpen = spaceCouch.showFromStreet(street && zone === 'superfamous' && Math.hypot(street[0] - HOUSE.door[0], street[2] - HOUSE.door[2]) < HOUSE.near ? HOUSE_DOOR : null, HOUSE.yaw)
    city.openHouse(houseOpen)
    if (canvas.dataset.house !== String(houseOpen)) canvas.dataset.house = String(houseOpen)
    slimeRoom.update(here, engine.getDeltaTime())
    drawList.hide(slimeRoom.sealed ? slimeRoom.beyond : null)
    boardGame.active = zone === 'superfamous' && !!here && !city.away && Vector3.DistanceSquared(here, boardGame.mesh.getAbsolutePosition()) < 9
    games.update(engine.getDeltaTime(), immersive)
    keepWorldPace()
    galleryRoom.update(zone === 'infinite-gallery', here, engine.getFps(), engine.getDeltaTime(), immersive)
    galleryRoom.outline((toolkit.galleryOpen() ? galleryTablet.screen : null) ?? (immersive ? null : galleryPanel.screen()))
    // Its first pieces are made while someone takes the last steps to its gate.
    const toCity = zone === 'hub' && here ? Math.hypot(here.x - CITY_GATE.position[0], here.z - CITY_GATE.position[2]) : Infinity
    if (toCity < 7) citySet.start(city.plan)
    if (toCity < 2.2) city.prepare()
    city.artRests(comicStand.readFrom(here))
    city.update(zone === 'superfamous', here, scene.activeCamera?.getForwardRay(1).direction, scene.activeCamera, engine.getDeltaTime(), immersive, !opened, toolkit.isOpen())
    // The far side is made while somebody is on their way to the tear, so that it stands when they step through.
    const lab = zone === 'superfamous' && here ? city.within(here) : null, toTear = lab ? farFrom(LAB_RIFT, lab) : Infinity
    if (toTear < 45) wasteland.approach(engine.getDeltaTime())
    if (toTear < 90) city.seeDesert(wasteland.views.waste)
    if (zone === 'wasteland' && here && farFrom(TOWN_RIFT, wasteland.local(here)) < 16) city.prepare()
    wasteland.update(zone === 'wasteland', here, scene.activeCamera?.getForwardRay(1).direction, engine.getDeltaTime(), immersive, !opened)
    // And the sea, while somebody is on their way to the sluice.
    const toSea = lab ? farFrom(SLUICE, lab) : Infinity
    if (toSea < 45) abyss.approach(engine.getDeltaTime())
    if (toSea < 200) sluiceGate.update(performance.now() / 1000, lab)
    if (zone === 'abyssal' && here && farFrom(SEA_GATE, abyss.local(here)) < 16) city.prepare()
    // The glen as well, for whoever comes near the ring of jade in Overflow Wood; and the wood again for whoever is by the arch.
    if (here && zone === 'superfamous' && !ladder.riding) { const at = city.within(here); if (at && Math.hypot(at[0] - WOOD_GATE.at[0], at[2] - WOOD_GATE.at[2]) < 40) faerie.approach(engine.getDeltaTime()) }
    if (zone === 'faerie' && here && faerie.local(here)[2] < -2) city.prepare()
    // And the beach, for whoever comes down Slag Causeway.
    const toDrain = lab ? farFrom(OUTFALL, lab) : Infinity
    if (toDrain < 45) sunset.approach(engine.getDeltaTime())
    if (toDrain < 200) beachGate.update(performance.now() / 1000, lab)
    if (zone === 'sunset' && here && farFrom(BEACH_TEAR, sunset.local(here)) < 14) city.prepare()
    const song = player.view().track
    theatre.update({ world: effects.world, origin: theatreAt(), settings: effects.resolved(), frame: cinemaFrame, film: sharedMedia.cinemaShowing ?? guestPresentation.showing ?? guestMedia.cinemaShowing, paused: cinemaFrame?.source instanceof HTMLVideoElement && cinemaFrame.source.paused, joined: !!current,
      music: song ? { key: song.library + ':' + song.id, title: song.title, detail: [song.artist, song.album].filter(Boolean).join(' · '), cover: () => mediaBrowser.trackCover(song) } : null,
      ground: zone === 'abyssal' ? seaFloor : zone === 'faerie' ? glenFloor : zone === 'sunset' ? beachFloor : undefined, deltaMs: engine.getDeltaTime() })
    theatre.listen(resonance.rack)
    if (effects.world.screens) worldPictures.want(MUSIC_WORLDS)
    ways.update({ zone, world: effects.world, settings: effects.resolved(), screen: theatre.big, eyes: here, joined: !!current, playing: song?.title ?? '', film: theatre.playsFilm, now: performance.now(),
      paused: cinemaFrame?.source instanceof HTMLVideoElement && cinemaFrame.source.paused, ground: zone === 'abyssal' ? seaFloor : zone === 'faerie' ? glenFloor : zone === 'sunset' ? beachFloor : undefined })
    if (!immersive && effects.world.screens) ways.aim(fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))
    if (zone === 'abyssal') abyss.show(theatre.lamp)
    if (zone === 'neon') neon.show(theatre.lamp)
    if (zone === 'faerie') faerie.show(theatre.lamp)
    if (zone === 'sunset') sunset.show(theatre.lamp)
    // The rare events of a world come to everybody there at once.
    if (abyss.wonders) together.shares('abyssal', abyss.wonders.sea.director)
    together.shares('faerie', faerie.wonders.director); together.shares('neon', neon.wonders.director); together.shares('sunset', sunset.wonders.director)
    together.update(zone === 'abyssal' || zone === 'faerie' || zone === 'neon' || zone === 'sunset' || zone === 'dream-theatre' ? zone : null)
    if (!immersive && zone === 'neon') neon.aim(fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera))
    neon.update(zone === 'neon', resonance.rack, here, engine.getDeltaTime(), scene.activeCamera?.getForwardRay(1).direction, { worn: immersive, modern: modernQuest, hz: immersive ? headset?.currentFrameRate ?? 72 : 60 })
    // The theatre is made while somebody walks up to its front.
    if (lab && Math.hypot(lab[0] - DREAM_FRONT.at[0], lab[2] - DREAM_FRONT.at[1]) < 34) dream.prepare()
    if (zone === 'dream-theatre' && here) {
      const at = dream.local(here)
      if (Math.hypot(at[0] - DREAM_DOORS.at[0], at[2] - DREAM_DOORS.at[2]) < 2.4) city.prepare()
      dream.show(theatre.lamp, theatre.playsFilm)
      if (!immersive) { const ray = fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera); dream.aim(ray, ray ? theatre.far(ray) : Infinity) }
    }
    dream.update(zone === 'dream-theatre', resonance.rack, here, engine.getDeltaTime(), 1000 / (immersive ? headset?.currentFrameRate ?? 72 : 60))
    abyss.listen(resonance.rack, zone === 'abyssal'); faerie.listen(resonance.rack, zone === 'faerie'); sunset.listen(resonance.rack, zone === 'sunset')
    // Whoever leaves a booth changes first: there is one of each of them.
    for (const on of [false, true]) for (const at of residents) if ((at.zone === zone) === on) at.djs.listen(resonance.rack, on, mature)
    for (const at of residents) if (at.zone === zone) at.djs.update(here, engine.getDeltaTime())
    if (!immersive && zone === 'faerie') { const ray = fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera); if (!faerie.aim(ray) && ray) theatre.hits(ray) }
    faerie.update(zone === 'faerie', here, scene.activeCamera?.getForwardRay(1).direction, engine.getDeltaTime(), immersive, !opened, modernQuest, immersive ? headset?.currentFrameRate : undefined)
    if (!immersive && zone === 'sunset') { const ray = fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera); if (!sunset.aim(ray) && ray) theatre.hits(ray) }
    sunset.update(zone === 'sunset', here, scene.activeCamera?.getForwardRay(1).direction, engine.getDeltaTime(), immersive, !opened, modernQuest, immersive ? headset?.currentFrameRate : undefined)
    const privateSunset = zone === 'sunset' && sunsetRoomConnected && !visiting
    const monsterAccess = privateSunset ? sharedMedia.catalogAccess() : undefined
    crabigailMount.update(privateSunset, monsterAccess)
    tsunamonaMount.update(privateSunset, monsterAccess)
    if (!immersive && zone === 'abyssal') {
      const ray = fingers.matches ? null : scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera)
      abyss.aim(ray)
    }
    abyss.update(zone === 'abyssal', here, scene.activeCamera?.getForwardRay(1).direction, engine.getDeltaTime(), immersive, !opened, modernQuest, immersive ? headset?.currentFrameRate : undefined)
    // The sisters stand in this light, and under the coral moon there is less of it.
    if (zone === 'abyssal') { const night = abyss.wonders?.sea.now.night ?? 0; ambient.diffuse.set(1 - 0.62 * night, 1 - 0.52 * night, 1 - 0.25 * night) }
    if (zone === 'faerie') { const dim = faerie.wonders.now.dim; ambient.diffuse.set(0.86 - 0.30 * dim, 0.94 - 0.30 * dim, 0.96 - 0.22 * dim) }
    if (couchBelow !== null) city.backdrop({ ...COUCH_ROUND, below: couchBelow }, engine.getDeltaTime())
    const local = here && zone === 'superfamous' && !ladder.riding ? city.within(here) : null
    const steps: Vec3 | null = local && [local[0], local[1] - (immersive ? eyeHeight() : 1.65), local[2]], through = huntDoors.find(({ id, door }) => door.update(steps, () => { hunt.prepare(); return hunt.won(id) }))
    if (through) throughDoor(through.id)
    hunt.wear(immersive)
    hunt.update(zone === 'finders-keepers' && !cubeArena.active, here, scene.activeCamera?.getForwardRay(1).direction, engine.getDeltaTime() / 1000, !document.hidden && (!immersive || headsetAwake()))
    if (!immersive && zone === 'finders-keepers') hunt.pointer(scene.createPickingRay(scene.pointerX, scene.pointerY, null, scene.activeCamera), holds(cityKeys, 'hunt', 'turn-it'), engine.getDeltaTime() / 1000)
    if (zone === 'hub' && here && Math.hypot(here.x - WARD_GATE.position[0], here.z - WARD_GATE.position[2]) < 3.4) void ward.prepare()
    ward.update(zone === 'alien-midwife' && !cubeArena.active, scene.activeCamera, Math.min(engine.getDeltaTime(), 100) / 1000, immersive, !document.hidden && (!immersive || headsetAwake()))
    if (zone === 'hub' && here && Math.hypot(here.x - BRIDGE_GATE.position[0], here.z - BRIDGE_GATE.position[2]) < 3.4) bridge.prepare()
    bridge.update(zone === 'princess-bridge' && !cubeArena.active, scene.activeCamera, Math.min(engine.getDeltaTime(), 100) / 1000, immersive, !document.hidden && (!immersive || headsetAwake()))
    if (zone === 'hub' && here && Math.hypot(here.x - LAB_GATE.position[0], here.z - LAB_GATE.position[2]) < 3.4) void alchemy.prepare()
    alchemy.update(zone === 'alchemy-lab' && !cubeArena.active && !immersiveAr, scene.activeCamera, Math.min(engine.getDeltaTime(), 100) / 1000, immersive, !document.hidden && (!immersive || headsetAwake()))
    if (zone === 'hub' && here && Math.hypot(here.x - CRYPT_GATE.position[0], here.z - CRYPT_GATE.position[2]) < 3.4) void crypt.prepare()
    if (zone === 'velvet-crypt' && here && crypt.crossed(here)) leaveCrypt()
    crypt.update(zone === 'velvet-crypt' && !cubeArena.active && !immersiveAr, resonance.rack, here, engine.getDeltaTime())
    // A place in the city that somebody asked for while they were elsewhere: once they stand in it.
    if (wanted !== null && zone === 'superfamous' && !ladder.riding && here && city.within(here)) { const id = wanted; wanted = null; city.goTo(id) }
    placesPanel.here(zone)
    // A tab that was pressed under a sheet, by any hand, puts the sheet away.
    if (sidePanels.covered && !immersive && tabletOut() && toolkit.byKeys.page() !== 'sheet') sidePanels.close()
    const way = zone === 'finders-keepers' ? '← Leave the hunt' : zone === 'alien-midwife' ? '← Leave the ward' : zone === 'princess-bridge' ? '← Leave the bridge' : zone === 'alchemy-lab' ? '← Leave the laboratory' : zone === 'velvet-crypt' ? '← Leave the club' : zone === 'infinite-gallery' ? '← Leave the gallery' : ''
    powerButtons.update()
    const wayBack = zone === 'cat-room-starter' ? 'Back to Slime City' : zone === 'finders-keepers' && skyVisit ? 'Return to Holodeck' : zone === 'neon' ? 'Back to Chimera Heights' : zone === 'sunset' ? 'Back to Slag Causeway' : zone === 'dream-theatre' ? 'Back to Fuse Street' : way
    if (goBack.textContent !== wayBack) { goBack.textContent = wayBack; goBack.hidden = !wayBack }
    updateToys(here, engine.getDeltaTime() / 1000)
    resonance.update(engine.getDeltaTime())
    roomSky.update(engine.getDeltaTime(), engine.getFps(), immersive)
    scene.render()
    // The listener's music makes way for a film, a book or the band, and lies lower under a voice.
    player.hold('screen', sharedMedia.sounding)
    player.hold('band', bandRoom.isPlaying)
    player.duck(!!current && voice.speechActive(), performance.now())
    ownMusic.playing = player.playing
    worldSpeed!.frame(galleryRoom.rendered(frameStarted, immersive ? headset?.currentTimestamp : undefined))
    if (speedOffered) {
      if (!speedCard.shown && opened) showSpeedCard()
      // A few seconds to put the headset right, and to read what it is about to do.
      speedWornAt = immersive ? speedWornAt || performance.now() : 0
      if (speedWornAt && performance.now() - speedWornAt > 5000) pressSpeedTest('start')
    }
    if (current) {
      const tracked = xrPose?.()
      const pose: PlayerPose = tracked ?? {
        mode: 'desktop',
        head: toPose(camera.position, camera.rotationQuaternion ?? Quaternion.FromEulerVector(camera.rotation)),
        left: null, right: null,
      }
      voice.updateListener(pose.head)
      const stage = scene.activeCamera ? theatre.speaker(scene.activeCamera.globalPosition) : undefined
      sharedMedia.updateSpatial(pose.head, current.scene.spawn, stage && [stage.x, stage.y, -stage.z])
      sharedMedia.updateMix(voice.speechActive())
      // A match keeps its own people where they are: nobody's everyday body stands about in the arena, or runs through somebody else's match.
      if (zone !== 'wizbattle') connection.sendPose(pose)
    } else { voice.updateListener(null); sharedMedia.updateSpatial(null, null); sharedMedia.updateMix(false) }
    canvas.dataset.cameraX = camera.position.x.toFixed(3)
    canvas.dataset.cameraZ = camera.position.z.toFixed(3)
    canvas.dataset.cameraY = camera.position.y.toFixed(3)
    canvas.dataset.cameraYaw = camera.rotation.y.toFixed(4)
    canvas.dataset.cameraPitch = camera.rotation.x.toFixed(4)
    // The card over the page goes once there is something behind it: the hall at once, the city when it stands (or it has had long enough).
    if (!opened && ((zone !== 'superfamous' || city.isBuilt) && (zone !== 'wasteland' || wasteland.isBuilt) && (zone !== 'abyssal' || abyss.isBuilt) && (zone !== 'faerie' || faerie.isBuilt) && (zone !== 'neon' || neon.isBuilt) && (zone !== 'sunset' || sunset.isBuilt) || performance.now() > 25000)) { opened = true; onFirstFrame() }
    if (renderedFrames < 10) {
      canvas.dataset.renderedFrames = String(++renderedFrames)
    }
  })
  // A picture that is put away has no size, and keeps the one it had.
  const resize = () => { if (canvas.clientWidth && canvas.clientHeight) engine.resize() }
  window.addEventListener('resize', resize)
  // The fitted console can resize its canvas when a drawer opens or the
  // tablet stows, without any browser resize event. Keep picking in sync.
  // Nothing yet: with the tablet put away the page has already given the picture another shape than the engine began with.
  let canvasWidth = 0
  let canvasHeight = 0
  const canvasResize = new ResizeObserver(() => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height || (width === canvasWidth && height === canvasHeight)) return
    canvasWidth = width
    canvasHeight = height
    resize()
  })
  canvasResize.observe(canvas)
  const counter = window.setInterval(() => {
    fps.textContent = Math.round(engine.getFps()) + ' fps'
    canvas.dataset.cameraZ = camera.position.z.toFixed(3)
  }, 1000)
  status.textContent = 'Local scene · not connected'
  window.addEventListener('pagehide', () => {
    window.clearInterval(counter)
    window.removeEventListener('resize', resize)
    canvasResize.disconnect()
    connection.disconnect()
    cubeArena.dispose()
    cubeRoom.dispose()
    wizGate.dispose(); labDoor.dispose()
    wizInvite.dispose()
    huntInvite.dispose()
    clearTimeout(arrivalTimer); arrivals.dispose(); songHere.dispose()
    wiz.dispose()
    bandRoom.dispose()
    spaceCouch.dispose()
    galleryRoom.dispose()
    slimeRoom.dispose()
    city.dispose()
    abyss.dispose()
    dream.dispose()
    garden.dispose()
    faerie.dispose()
    sunset.dispose(); beachGate.dispose()
    sluiceGate.dispose()
    hunt.dispose()
    ward.dispose()
    bridge.dispose()
    homeLab.dispose(); portableCauldron.dispose()
    alchemy.dispose()
    crypt.dispose()
    for (const { door } of huntDoors) door.dispose()
    games.dispose()
    cinema.dispose()
    comicStand.dispose()
    pocketClip.stop()
    portableMedia.dispose()
    desktop.clear()
    steam.clear()
    vault.clear()
    desktopScreen.dispose()
    posterWall.dispose()
    jukebox.dispose()
    toys.dispose()
    resonance.dispose()
    roomSky.dispose()
    engine.dispose()
  }, { once: true })

  const startMode = element('start-mode')
  const startAR = element<HTMLButtonElement>('start-mode-ar')
  const startVR = element<HTMLButtonElement>('start-mode-vr')
  const browserAR = element<HTMLButtonElement>('browser-ar')
  if (!window.isSecureContext) {
    xrStatus.textContent = 'VR needs a trusted HTTPS address; desktop is available.'; enter.hidden = true
    return
  }
  try {
    let arState: ArButtonState = 'checking'
    const noAr = () => { xrStatus.textContent = 'AR passthrough is not available on this device.' }
    toolkit.connectAr({ state: () => arState, press: noAr })
    const [supported, arSupported] = await Promise.all([
      WebXRSessionManager.IsSessionSupportedAsync('immersive-vr').catch(() => false),
      WebXRSessionManager.IsSessionSupportedAsync('immersive-ar').catch(() => false),
    ])
    arState = arSupported ? 'ready' : 'unavailable'
    toolkit.connectAr({ state: () => arState, press: noAr })
    if (!supported && !arSupported) {
      xrStatus.textContent = 'No VR on this device; desktop is available.'; enter.hidden = true
      return
    }
    // Thumbstick walking (owner direction 2026-12-20): the chosen stick walks
    // and the other hand keeps teleport and snap turn, so the two never fight
    // over one stick. With walking off, both sticks teleport as before.
    let walking: Pick<XrFit, 'walk' | 'speed'> = toolkit.fit()
    const standardPad = (source: XRInputSource | undefined) => { const pad = padOf(source); return pad?.mapping === 'xr-standard' ? pad : undefined }
    const teleportSide = teleportHand(walking.walk)
    // A bare hand is met as a controller is: its teleport, its turns, its press.
    registerBareHands()
    const xr = await scene.createDefaultXRExperienceAsync({
      floorMeshes: floors,
      disableDefaultUI: true,
      disableHandTracking: true,
      inputOptions: {
        disableOnlineControllerRepository: true,
        doNotLoadControllerMeshes: true,
      },
      ...(teleportSide ? { teleportationOptions: { forceHandedness: teleportSide } } : {}),
    })
    canvas.dataset.xrTeleportHand = teleportSide ?? 'both'
    teleportSurfaces = xr.teleportation
    headset = xr.baseExperience.sessionManager
    let clearBeforeAr: Color4 | undefined
    const nativeMask = xr.baseExperience.camera.layerMask
    xr.baseExperience.onInitialXRPoseSetObservable.add(xrCamera => {
      if (!immersiveAr) return
      // Keep the current virtual zone as the local origin, without claiming physical registration.
      xrCamera.setTransformationFromNonVRCamera(camera, false)
      xrCamera.position.y = camera.position.y - 1.65
      xrCamera.layerMask = AR_LAYER
      for (const eye of xrCamera.rigCameras) eye.layerMask = AR_LAYER
    })
    const arMarks = new ArWallMarks(scene, canvas)
    const arEffects = homeEffects = new ArEffects(toys, matchMedia('(prefers-reduced-motion: reduce)').matches, arMarks)
    toys.onArRayImpact = (at, normal) => arMarks.show(arToyWorld.markLines(at, normal))
    const arRoom = new ArRoomToys(scene, canvas, () => toolkit.connectAr(arControl))
    const arGym = new ArGymSetup(() => arRoom.gymInventory(), summary => {
      if (summary) canvas.dataset.arGymPreview = summary
      else delete canvas.dataset.arGymPreview
    })
    const virtualWalls = new ArVirtualWalls(scene, canvas, () => toolkit.connectAr(arControl))
    const arTargets = new ArPracticeTargets(scene, canvas)
    toys.connectPractice(arTargets)
    const capturePanel = element('room-capture-export')
    const captureStatus = element('room-capture-status')
    let roomCapture: string | undefined
    function discardCapture() {
      roomCapture = undefined
      capturePanel.hidden = true
      captureStatus.textContent = ''
    }
    element('room-capture-discard').addEventListener('click', discardCapture)
    element('kr-sign-out').addEventListener('click', discardCapture)
    window.addEventListener('pagehide', discardCapture)
    element('room-capture-download').addEventListener('click', () => {
      if (!roomCapture || immersiveAr) return
      const url = URL.createObjectURL(new Blob([roomCapture], { type: 'application/json' }))
      const download = document.createElement('a')
      download.href = url
      download.download = 'holodeck-room-capture.json'
      download.hidden = true
      document.body.append(download)
      download.click()
      download.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      discardCapture()
    })
    const arRoomScan = new ArRoomScan(scene, canvas, () => toolkit.connectAr(arControl), ({json, coverage}) => {
      roomCapture = json
      const p=coverage.planesSaved, m=coverage.meshesSaved
      captureStatus.textContent = p + (p === 1 ? ' outline' : ' outlines') + ', ' + m + (m === 1 ? ' mesh' : ' meshes') +
        ' ready. Observed span X/Y/Z: ' + coverage.observedSizeM.map(n=>n.toFixed(2)).join(' × ') + ' m. ' +
        (coverage.truncated ? 'Partial geometry. ' : '') + 'The play boundary was not used. Nothing uploaded.'
      xrStatus.textContent = 'Room captured. Exit AR to download your geometry file.'
    })
    function leaveArPresentation() {
      if (!immersiveAr) return
      arTargets.stop()
      arRoom.clear()
      arGym.open(false)
      virtualWalls.clear(true)
      arRoomScan.clear()
      portableCauldron.close(false)
      arToyTracked = false
      arToyWorld.track(undefined)
      delete canvas.dataset.arToyContact
      if (roomCapture) capturePanel.hidden = false
      arEffects.stop()
      offerArTablet = false
      immersiveAr = false
      arFamiliarFrame = undefined
      familiar.setAr(false)
      toolkit.refreshCatEditor()
      if (clearBeforeAr) scene.clearColor.copyFrom(clearBeforeAr)
      clearBeforeAr = undefined
      const xrCamera = xr.baseExperience.camera
      xrCamera.layerMask = nativeMask
      for (const eye of xrCamera.rigCameras) eye.layerMask = nativeMask
      delete canvas.dataset.xrPresentation
    }
    const arControl = {
      state: () => arState, press: () => { void pressAr() },
      clearEffects: () => {
        if (!immersiveAr || !isActiveAR(arState)) return
        arEffects.clear()
        portableCauldron.close(false)
        arTargets.stop()
        virtualWalls.clear()
        arRoomScan.clear()
        xrStatus.textContent = 'AR toy effects cleared. Held and placed toys stay in the room.'
      },
      targets: () => ({
        enabled: arTargets.rules.enabled, style: arTargets.rules.style,
        toggle: () => { if (immersiveAr && isActiveAR(arState)) arTargets.toggle() },
        choose: (style: Parameters<typeof arTargets.choose>[0]) => { if (immersiveAr && isActiveAR(arState)) arTargets.choose(style) },
      }),
      room: () => ({...arRoom.control(),practice:virtualWalls.control()}), roomOpen: (open: boolean) => arRoom.open(open),
      scan: () => arRoomScan.control(),
      gym: arGym,
      comfort: () => arEffects.settings(),
      setComfort: (value: Parameters<typeof arEffects.setSettings>[0]) => { arEffects.setSettings(value) },
    }
    const handoff = element('xr-handoff')
    const handoffDetail = element('xr-handoff-detail')
    const handoffPrimary = element<HTMLButtonElement>('xr-handoff-primary')
    const handoffCancel = element<HTMLButtonElement>('xr-handoff-cancel')
    const showAr = (next: ArButtonState, message?: string) => {
      arState = next
      if (message) xrStatus.textContent = message
      toolkit.connectAr(arControl)
      if (next === 'switching') {
        handoffPrimary.disabled = handoffCancel.disabled = true
        return
      }
      handoffPrimary.disabled = handoffCancel.disabled = false
      handoff.hidden = next !== 'to-ar' && next !== 'to-vr' && next !== 'failed'
      if (!handoff.hidden) {
        handoffPrimary.textContent = next === 'to-vr' ? 'Enter VR' : next === 'failed' ? 'Retry AR' : 'Enter AR'
        handoffDetail.textContent = next === 'to-vr'
          ? 'AR has ended. Press Enter VR to return to your Holodeck room.'
          : next === 'failed'
            ? 'Passthrough did not start. You are still in the browser. Retry or stay here.'
            : 'VR has ended. Press Enter AR here to open immersive passthrough and get your tablet back.'
        handoffPrimary.focus({ preventScroll: true })
      }
    }
    handoffPrimary.addEventListener('click', () => { void pressAr() })
    handoffCancel.addEventListener('click', () => {
      startMode.hidden = true
      showAr('ready', 'Staying in the browser. You can enter AR here or from the tablet.')
      if (supported) enter.focus({ preventScroll: true })
      else element('flat-tablet-toggle').focus({ preventScroll: true })
    })
    let offerArTablet = false
    const activeAr = () => supported ? 'active' : 'active-ar-only'
    const arHelp = () => supported
      ? 'AR passthrough. Press VR on the tablet to switch back.'
      : 'AR passthrough. Press AR again on the tablet to leave.'
    async function enterVr() {
      player.prepare()
      await xr.baseExperience.enterXRAsync(
        'immersive-vr', 'local-floor', xr.renderTarget,
        { optionalFeatures: ['hand-tracking', 'bounded-floor'] },
      )
    }
    async function pressAr(explicitAR = false) {
      if (!arSupported) { noAr(); return }
      const helper = xr.baseExperience
      const active = helper.state === WebXRState.IN_XR
      const operation = arIntent(arSupported, arState === 'switching' || (!active && helper.state !== WebXRState.NOT_IN_XR),
        active ? immersiveAr ? 'ar' : 'vr' : 'none', !explicitAR && arState === 'to-vr' ? 'vr' : undefined)
      if (operation === 'wait') return
      if (operation !== 'end-ar' && (cubeArena.active || ladder.riding)) {
        xrStatus.textContent = 'Leave the current activity before switching modes.'
        return
      }
      showAr('switching')
      try {
        if (operation === 'end-vr' || operation === 'end-ar') {
          await helper.exitXRAsync()
          if (!tabletOut()) pageLayout.showTablet(true)
          if (operation === 'end-vr') showAr('to-ar', 'VR ended. Press Enter AR in the browser to start passthrough.')
          else if (supported) showAr('to-vr', 'AR ended. Press Enter VR in the browser to return to your Holodeck room.')
          else showAr('ready', 'AR ended. You are back in Holodeck.')
          return
        }
        if (operation === 'enter-vr') {
          await enterVr()
          showAr('in-vr')
          return
        }
        player.prepare()
        stopWalking()
        clearBeforeAr = scene.clearColor.clone()
        immersiveAr = true
        familiar.setAr(true)
        toolkit.refreshCatEditor()
        arEffects.start()
        // Geometry is optional; camera images, depth and persistent anchors are not requested.
        await helper.enterXRAsync('immersive-ar', 'local-floor', xr.renderTarget, { optionalFeatures: ['hand-tracking', 'plane-detection', 'mesh-detection'] })
        if (!hasPassthrough(headset?.session?.environmentBlendMode)) {
          await helper.exitXRAsync()
          throw new Error('Passthrough unavailable')
        }
        arRoom.enable()
        offerArTablet = true
        showAr(activeAr(), arHelp())
        // From the laboratory into your own room: it comes along.
        if (zone === 'alchemy-lab' && !portableCauldron.active && scene.activeCamera) portableCauldron.toggle(scene.activeCamera, zone, 'ar')
      } catch {
        const stillImmersive = Number(helper.state) === WebXRState.IN_XR
        if (!stillImmersive && Number(helper.state) === WebXRState.NOT_IN_XR) leaveArPresentation()
        const retry = operation === 'enter-vr' ? 'to-vr' : 'failed'
        showAr(stillImmersive ? immersiveAr ? activeAr() : 'in-vr' : retry,
          operation === 'enter-vr' ? 'VR could not start. Tap Enter VR to retry; desktop remains available.'
            : 'AR could not switch modes. Try again or use normal VR.')
      }
    }
    toolkit.connectAr(arControl)
    // A move to another height waits for the next tracked frame, where the headset's own height can be read.
    let floorPending: number | undefined
    // A headset only tells it inside a frame, and a press on the page comes between two: then the last one told stands.
    let tall = 0
    xr.baseExperience.sessionManager.onXRFrameObservable.add(() => galleryRoom.meter.open(), -1, true)
    xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { tall = xr.baseExperience.camera.realWorldHeight })
    eyeHeight = () => immersive && tall > 0 ? tall : 1.6
    const gloves = attachControllerHands(scene, xr, canvas)
    const playerHands = new PlayerHands(scene, canvas, gloves)
    xrOverlayRoots = () => [...playerHands.meshes, ...xr.input.controllers.flatMap(controller => [controller.grip, controller.pointer].filter((node): node is NonNullable<typeof node> => !!node))]
    toolkit.connectEquipmentGloves(palette => playerHands.setPalette(palette))
    // Your reflection's arms reach for your own hands.
    dressingMirror.reachFor(() => playerHands.wrists())
    let teleportsWith: Movement['teleport'] = teleportSide ?? 'both'
    /** As the walking choice has it, until a session says otherwise (below). */
    let teleportNow: () => Movement['teleport'] = () => movement(walking.walk, null).teleport
    toolkit.connectFit(value => {
      gloves.setFit(value.hands)
      gloves.setSize(value.handSize)
      playerHands.setLook(value.handLook)
      walking = value
      setTeleport(teleportNow())
    })
    let recognizing = 0
    /**
     * Which sticks teleport and snap turn. Babylon fixes the hand when the feature is made and turns with
     * a stick whatever else it is told, so another answer means taking it off its controllers and putting it
     * on the right ones, which also ends an aim that was under way. `rule` is whose stick it is while nothing
     * has borrowed it, as a wall that is pointed at does; that is what the canvas tells.
     */
    function setTeleport(side: Movement['teleport'], inside = immersive, rule = movement(walking.walk, null).teleport) {
      const feature = xr.teleportation as unknown as { _options?: { forceHandedness?: XRHandedness }; attached?: boolean } | undefined
      if (immersiveAr) side = null
      if (!feature?._options) return
      if (canvas.dataset.xrTeleportHand !== (rule ?? 'none')) canvas.dataset.xrTeleportHand = rule ?? 'none'
      if (teleportsWith === side && (!inside || feature.attached === !!side)) return
      // A controller that is still being recognized would be given its turns afterwards all the same, and nothing takes them back.
      if (feature.attached && xr.input.controllers.some(({ inputSource, motionController }) => inputSource.gamepad && !inputSource.hand && !motionController) && (recognizing ||= performance.now() + 6000) > performance.now()) return
      recognizing = 0
      teleportsWith = side
      try {
        const features = xr.baseExperience.featuresManager
        if (feature.attached) features.detachFeature(WebXRFeatureName.TELEPORTATION)
        feature._options.forceHandedness = side === 'both' || !side ? undefined : side
        if (side && inside) features.attachFeature(WebXRFeatureName.TELEPORTATION)
      } catch { /* the choice still applies the next time Holodeck opens */ }
    }
    // Heard before anybody else's: the trigger and the grip of a hand with an item in it are the item's, unless it is at the tablet.
    xr.baseExperience.sessionManager.onXRSessionInit.add(session => {
      const toyPress = (event: XRInputSourceEvent) => {
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource), side = event.inputSource.handedness
        if (!controller || !(toys.holds(side) || (event.type === 'squeezestart' ? toys.reaches(side) : toys.pinches(side)))) return
        const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
        controller.getWorldPointerRayToRef(ray)
        if (event.type === 'squeezestart' ? !toolTablet.within(controller) && !toolTablet.gripAsset(controller) : !toolTablet.owns(ray)) event.stopImmediatePropagation()
      }
      for (const kind of ['selectstart', 'select', 'selectend', 'squeezestart'] as const) session.addEventListener(kind, toyPress)
    })
    const toolTablet = toolkit.attach(scene, xr)
    xr.baseExperience.sessionManager.onXRFrameObservable.add(frame => {
      if (!offerArTablet || !immersiveAr || !immersive || headset?.session?.visibilityState !== 'visible') return
      if (toolTablet.hand() || toolTablet.offerInAr(frame, side => !toys.holds(side))) offerArTablet = false
    })
    // For everybody else a hand with an item in it is as full as the one with the tablet.
    const tablet: typeof toolTablet = { ...toolTablet,
      holding: controller => toys.holds(controller.inputSource.handedness) || toolTablet.holding(controller),
      yours: side => toys.holds(side) ? { ...toolTablet.yours(side), trigger: false, face: false } : toolTablet.yours(side),
    }
    wizStow = () => { if (immersive) tablet.putAway() }
    // Two clicks of a stick are the tablet, in that hand or away again; nothing else on a controller opens it. One
    // click of the left stick, once no second has followed, asks for help; a game may take one as it goes down.
    let clicked = { left: false, right: false }, helpAsked = false, cityBigTap = false
    const help = attachXRHelp(scene, xr, canvas, () => helpAsked, () => ({ powers: zone === 'superfamous', build: build.note + (build.date ? ' · ' + build.date.slice(0, 16).replace('T', ' ') : ''),
      stale: build.stale, room: current ? current.name ?? 'Private room' : null, walk: walking.walk, sea: zone === 'abyssal' }), {
      here: () => zone === 'infinite-gallery', near: head => galleryRoom.boardNear(head), call: (head, ahead) => galleryRoom.callBoard(head, ahead),
      hide: () => galleryRoom.putBoardAway(), stay: () => galleryRoom.keepBoard(CARD_SECONDS.arriving),
    }, () => sharedMedia.presentingDepthPhoto, toolkit.isOpen)
    const AHEAD = Vector3.Forward()
    const heading = Vector3.Zero()
    const walkRay = new Ray(Vector3.Zero(), Vector3.Forward(), 1)
    const isFloor = (mesh: AbstractMesh) => floors.includes(mesh as (typeof floors)[number])
    const isSolid = (mesh: AbstractMesh) => mesh.checkCollisions && mesh.isEnabled() && !isFloor(mesh)
    // A step is refused when a wall or solid object is within arm's reach of
    // it at shin or chest height, or when it would leave the floor.
    function walkBlocked(from: Vector3, dx: number, dz: number) {
      const length = Math.hypot(dx, dz)
      for (const height of [0.35, 1.1]) {
        walkRay.origin.set(from.x, height, from.z)
        walkRay.direction.set(dx / length, 0, dz / length)
        walkRay.length = length + 0.3
        if (scene.pickWithRay(walkRay, isSolid, true)?.hit) return true
      }
      walkRay.origin.set(from.x + dx, 1.1, from.z + dz)
      walkRay.direction.set(0, -1, 0)
      walkRay.length = 2
      return !scene.pickWithRay(walkRay, isFloor, true)?.hit
    }
    xr.baseExperience.sessionManager.onXRSessionInit.add(session => {
      const manager = xr.baseExperience.sessionManager
      if (immersiveAr) setTeleport(null, true)
      // Whose sticks move you: as chosen, or the free hand's alone while the other has the tablet (tabletInput.ts).
      let moves: Movement = movement(walking.walk, null)
      const movesFrame = manager.onXRFrameObservable.add(() => { moves = movement(walking.walk, tablet.hand()) })
      // The hands, for the items in them: they lie where the controllers are, as the wasteland's guns do.
      const toyRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20), toyPads = new Set<AbstractMesh>()
      // Babylon can fall back to a viewer space with estimated height. Do not use it for room contact.
      let physicalFloor: XRReferenceSpace | undefined
      if (immersiveAr) void session.requestReferenceSpace('local-floor').then(space => {
        physicalFloor = space
        space.addEventListener('reset', () => {
          arFamiliarFrame = undefined
          familiar.update(undefined,false,0); cat.update(undefined,true,0)
          arToyTracked = false
          arToyWorld.track(undefined)
          arTargets.lost()
          arRoom.invalidate()
          virtualWalls.invalidate()
          arMarks.track(undefined, 0, 1)
          homeLab.reset()
        })
      }).catch(() => {})
      const visibilityFx = () => {
        if (immersiveAr && session.visibilityState !== 'visible') {
          arFamiliarFrame = undefined
          arToyTracked = false; arToyWorld.track(undefined)
          canvas.dataset.arToyContact = 'tracking-lost'
          arTargets.lost()
          arEffects.track(.25, false); arRoom.invalidate(); virtualWalls.invalidate(); arMarks.track(undefined, 0, 1); arRoomScan.invalidate()
        }
      }
      if (immersiveAr) session.addEventListener('visibilitychange', visibilityFx)
      const toyFrame = manager.onXRFrameObservable.add(frame => {
        if (immersiveAr) {
          const head = xr.baseExperience.camera, ref = manager.referenceSpace, scale = manager.worldScalingFactor
          let tracked = false, floor: number | undefined
          try {
            const view = session.visibilityState === 'visible' && ref && frame.getViewerPose(ref)
            tracked = !!view && !view.emulatedPosition
            const floorView = tracked && physicalFloor && frame.getViewerPose(physicalFloor)
            if (floorView && !floorView.emulatedPosition) {
              // The active reference may be translated into the virtual room. Keep its offset.
              const ground = head.position.y - floorView.transform.position.y * scale
              if (Number.isFinite(ground)) floor = ground
            }
          } catch { /* late frame or lost reference */ }
          arFamiliarFrame = undefined
          if (floor !== undefined) {
            const ahead = head.getForwardRay(1).direction
            if (Math.hypot(ahead.x,ahead.z) > .01) arFamiliarFrame = {
              place: AR_FAMILIAR_PLACE, position: [head.position.x, floor, head.position.z],
              yaw: Math.atan2(ahead.x,ahead.z),
            }
          }
          arToyTracked = tracked
          arEffects.track(engine.getDeltaTime() / 1000, tracked, [head.position.x, 0, head.position.z])
          arRoom.frame(frame, ref ?? undefined, head, (floor ?? 0) / scale, scale, tracked)
          if (arGym.invalidateChanged()) toolkit.connectAr(arControl)
          const forward = head.getForwardRay(1).direction
          virtualWalls.frame(tracked?ref??undefined:undefined,[head.position.x,head.position.y,head.position.z],[forward.x,forward.y,forward.z],floor,scale,
            arRoom.faces.some(face=>Math.abs(face.normal[1])<.05))
          arToyWorld.track(floor, arRoom.faces, scale, !scene.useRightHandedSystem,virtualWalls.faces)
          arMarks.track(arToyWorld.known ? arToyWorld.state : undefined, engine.getDeltaTime() / 1000, scale)
          const contact = !tracked ? 'tracking-lost' : arToyWorld.floor === undefined ? 'no-local-floor' : arToyWorld.virtualWalls ? 'floor-and-virtual-walls' : arToyWorld.known ? 'floor-and-room' : 'floor-only'
          if (canvas.dataset.arToyContact !== contact) canvas.dataset.arToyContact = contact
          // If a confirmed room cannot be transformed (for example no local-floor pose),
          // withhold targets rather than guessing that its far side is clear.
          if (!tracked || (arRoom.faces.length > 0 && !arToyWorld.known)) arTargets.lost()
          else if (arTargets.rules.enabled) {
            const at = head.position, forward = head.getForwardRay(1).direction
            arTargets.frame({ eyes: [at.x, at.y, at.z], ahead: [forward.x, forward.y, forward.z], floor, wall: arToyWorld.hasWall }, arToyWorld)
          }
          arRoomScan.frame(frame, ref, scale, tracked)
          homeLab.read(frame, ref, scale, tracked, floor, engine.getDeltaTime() / 1000)
        }
        const hands: ToyHand[] = []
        const poseHands: import('./poseHandlesXR.ts').PoseHandXR[] = []
        const poseVR=!immersiveAr&&immersive&&!cubeArena.active
        const poseRef=poseVR&&familiar.wantsPoseHands()?manager.referenceSpace:undefined
        if (immersive && !cubeArena.active && session.visibilityState === 'visible') for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness, pad = padOf(controller.inputSource), shown = controller.motionController?.rootMesh
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(toyRay)
          toyRay.length = 20
          const { trigger, face } = toolTablet.yours(side), holds = toys.holds(side)
          controller.pointer.computeWorldMatrix(true)
          controller.grip?.computeWorldMatrix(true)
          hands.push({ side, at: (controller.grip ?? controller.pointer).absolutePosition, turn: controller.pointer.absoluteRotationQuaternion, gripTurn: controller.grip?.absoluteRotationQuaternion, way: toyRay.direction.clone(), closed: pad?.buttons[1]?.pressed === true, trigger: trigger && !toolTablet.owns(toyRay), face, tablet: toolTablet.holding(controller) })
          if(poseRef&&!controller.inputSource.hand){
            try {
              const tracked=frame.getPose(controller.inputSource.gripSpace??controller.inputSource.targetRaySpace,poseRef)
              if(tracked&&!tracked.emulatedPosition)poseHands.push({
                side,at:hands.at(-1)!.at,turn:hands.at(-1)!.turn,ray:toyRay.clone(),
                closed:pad?.buttons[1]?.pressed===true,blocked:holds||toolTablet.holding(controller)||toolTablet.owns(toyRay),
              })
            }catch{ /* tracking or reference lost this frame */ }
          }
          if (shown && holds && !toyPads.has(shown)) { shown.setEnabled(false); toyPads.add(shown) } else if (shown && !holds && toyPads.delete(shown)) shown.setEnabled(true)
        }
        const posed=familiar.poseHands(poseVR,poseHands)
        if(posed){const hand=hands.find(hand=>hand.side===posed);if(hand)hand.closed=false}
        toys.headset(hands)
        familiar.hands = cat.hands = hands.map(hand => hand.at)
      })
      /** The walking stick now. The one that also turns goes only forward and back. */
      const walkStick = () => { const { x, y } = moves.walk ? tablet.yours(moves.walk) : { x: 0, y: 0 }; return { x: moves.turns ? 0 : x, y } }
      const snap = new SnapTurn()
      /** With the tablet out the walking stick turns too. */
      function turnToo() {
        if (immersiveAr) return
        const way = snap.step(moves.turns && moves.walk ? tablet.yours(moves.walk) : { x: 0, y: 0 })
        if (!way) return
        xr.baseExperience.camera.getDirectionToRef(AHEAD, heading)
        faceTo(Math.atan2(heading.x, heading.z) + way * (xr.teleportation?.rotationAngle ?? Math.PI / 6))
      }
      // A hold on an upper face button is the microphone, not a tablet press or a power.
      const upper = { left: new TapHold(), right: new TapHold() }, taps = { left: new StickTaps(), right: new StickTaps() }
      const voiceFrame = manager.onXRFrameObservable.add(() => {
        const now = performance.now(), heard = voice.microphoneState(), talks = heard === 'muted' || heard === 'live'
        let talk: boolean | null = null
        const awake = immersive && session.visibilityState === 'visible'
        const source = (side: 'left' | 'right') => Array.from(session.inputSources).find(input => input.handedness === side && input.targetRayMode === 'tracked-pointer')
        const leftInput = source('left'), rightInput = source('right')
        const left = leftInput?.hand ? undefined : standardPad(leftInput)
        const right = rightInput?.hand ? undefined : standardPad(rightInput)
        const l3 = awake ? left?.buttons[3]?.pressed ?? null : null, r3 = awake ? right?.buttons[3]?.pressed ?? null : null
        const click = { left: taps.left.step(l3, now), right: taps.right.step(r3, now) }
        clicked = { left: click.left.first, right: click.right.first }; helpAsked = click.left.single
        for (const side of ['left', 'right'] as const) if (click[side].twice) tablet.press(side, 'tablet')
        const by = l3 !== null || r3 !== null ? 'sticks' : 'wrist'
        if (canvas.dataset.xrTabletBy !== by) canvas.dataset.xrTabletBy = by
        cityBigTap = false
        for (const side of ['left', 'right'] as const) {
          const input = side === 'left' ? leftInput : rightInput, pad = padOf(input), button = pad?.mapping === 'xr-standard' ? pad.buttons[5] : undefined
          const ready = awake && !!button
          const tongue = side === 'right' && zone === 'wizbattle' && wiz.licks && !tablet.hand()
          const cityBig = side === 'right' && zone === 'superfamous' && !!right
          const gesture = upper[side].step(ready && !tongue ? button.pressed : null, now, talks || cityBig)
          if (gesture.tap && input?.hand) tablet.press(side)
          else if (gesture.tap && side === 'left') help.hint()
          if (cityBig && gesture.tap && !tablet.hand() && !gameHands.right) cityBigTap = true
          if (ready && (input!.hand || input!.profiles.some(profile => profile.startsWith('oculus-touch') || profile.startsWith('meta-quest-touch')))) talk = !!talk || gesture.held
        }
        voice.updateXRVoice(immersive, talk)
        tablet.setMicStatus(immersive && !!current && session.visibilityState === 'visible' ? voice.microphoneState() : null)
      })
      const floorFrame = manager.onXRFrameObservable.add(() => {
        if (floorPending === undefined) return
        const height = xr.baseExperience.camera.realWorldHeight
        if (height > 0) { xr.baseExperience.camera.position.y = floorPending + height; floorPending = undefined }
      })
      // Superfamous: the grip moves, the trigger casts, the walking stick walks, A jumps, X opens the power menu, and B taps the big power.
      const cityRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const cityX = new TapHold(), cityGrips = { left: new GripLatch(), right: new GripLatch() }
      const cityFrame = manager.onXRFrameObservable.add(() => {
        if (immersiveAr || !immersive || cubeArena.active || session.visibilityState !== 'visible' || zone !== 'superfamous') { cityX.step(null, 0); for (const grip of [cityGrips.left, cityGrips.right]) grip.step(false, false, false); return }
        if (floorPending !== undefined || ladder.riding) return
        const head = xr.baseExperience.camera, hands: CityHand[] = []
        // Just sent home, before the zone is worked out again: the city would hold them at its edge.
        if (spaceZone([head.position.x, head.position.y, head.position.z]) !== 'superfamous') return
        const buttons = { a: false, deck: false, big: false, tablet: tablet.hand() }, tips = playerHands.fingertips()
        let leftX: boolean | null = null
        for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness, pad = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(cityRay)
          cityRay.length = 20
          const holds = tablet.holding(controller), aims = !!gameHands[side] || !!city.aimsAt(cityRay) || !!huntAim(cityRay)
          // What a grip took hold of it keeps, whatever comes in front of that hand since: opening the tablet lets nobody fall.
          const squeeze = cityGrips[side].step(pad?.buttons[1]?.pressed === true, holds || tablet.within(controller), aims)
          hands.push({ side, at: (controller.grip ?? controller.pointer).absolutePosition, point: cityRay.direction.clone(), trigger: tablet.yours(side).trigger, squeeze, busy: holds || aims || !!tablet.owns(cityRay), up: controller.pointer.getDirection(Vector3.UpReadOnly), tip: tips.find(tip => tip.side === side)?.at ?? null })
          if (side === 'right') buttons.a = tablet.yours(side).face
          else leftX = pad?.buttons[4] ? tablet.yours(side).face : null
        }
        const played = steam.gameKeys || (moves.walk && gameHands[moves.walk])
        const stick = played ? { x: 0, y: 0 } : city.sidesteps && moves.walk ? tablet.yours(moves.walk) : walkStick()
        if (!played && !city.sidesteps) turnToo()
        // With the tablet in the right hand X stands in for A, up where there is something to let go of.
        if (buttons.tablet === 'right' && city.hangs) { buttons.a = leftX === true; leftX = null }
        buttons.deck = cityX.step(leftX, performance.now(), false).tap
        buttons.big = cityBigTap
        head.getDirectionToRef(AHEAD, heading)
        city.headset(head.position, heading, head.realWorldHeight || 1.65, hands, stick, buttons, WALK_SPEEDS[walking.speed], engine.getDeltaTime() / 1000, comfort.value === 'gentle')
      })
      // WizBattle: either trigger shoots from its own hand, the walking stick runs, the other one turns, A jumps, a grip dashes, X plants, and B is the tongue of whoever has grown one.
      const wizRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const wizFrame = manager.onXRFrameObservable.add(() => {
        if (immersiveAr || !immersive || cubeArena.active || session.visibilityState !== 'visible' || zone !== 'wizbattle' || floorPending !== undefined) return
        const head = xr.baseExperience.camera, hands: WizHand[] = [], pad = { walk: { x: 0, y: 0 }, turn: { x: 0, y: 0 }, jump: false, deploy: false, tongue: false, swap: false }
        if (head.position.z < WIZ_SPACE.south) return
        const runs = walking.walk === 'right' ? 'right' : 'left', holds = tablet.hand()
        for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness, buttons = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(wizRay)
          wizRay.length = 20
          hands.push({ side, at: (controller.grip ?? controller.pointer).absolutePosition, point: wizRay.direction.clone(), trigger: tablet.yours(side).trigger, squeeze: buttons?.buttons[1]?.pressed === true, busy: tablet.holding(controller) || !!tablet.owns(wizRay) })
          if (buttons?.mapping !== 'xr-standard') continue
          const yours = tablet.yours(side)
          // With the tablet out the free hand both runs and turns.
          if (holds) { if (side !== holds) { pad.walk = { x: 0, y: yours.y }; pad.turn = { x: Math.abs(yours.x) > Math.abs(yours.y) ? yours.x : 0, y: 0 } } }
          else if (side === runs) pad.walk = yours; else pad.turn = yours
          if (side === 'right') { pad.jump = yours.face; pad.tongue = !holds && buttons.buttons[5]?.pressed === true } else pad.deploy = yours.face
          if (clicked[side] && side !== runs && !holds) pad.swap = true
        }
        head.getDirectionToRef(AHEAD, heading)
        wiz.headset(head.position, heading, hands, pad, turn => faceTo(Math.atan2(heading.x, heading.z) + turn), Math.min(engine.getDeltaTime(), 100) / 1000)
      })
      // The wasteland's guns: they lie where the controllers are, and fire as the trigger goes down.
      const wasteRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20), hiddenPads = new Set<AbstractMesh>()
      const wasteFrame = manager.onXRFrameObservable.add(() => {
        const armed = !immersiveAr && immersive && !cubeArena.active && session.visibilityState === 'visible' && zone === 'wasteland' && wasteland.armed, hands: WasteHand[] = []
        if (armed) for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(wasteRay)
          wasteRay.length = 20
          const busy = tablet.holding(controller) || !!tablet.owns(wasteRay) || !!gameHands[side], pad = controller.motionController?.rootMesh
          controller.pointer.computeWorldMatrix(true)
          hands.push({ side, at: (controller.grip ?? controller.pointer).absolutePosition, turn: controller.pointer.absoluteRotationQuaternion, way: wasteRay.direction.clone(), from: wasteRay.origin.clone(), trigger: tablet.yours(side).trigger, busy })
          if (pad && !busy && !hiddenPads.has(pad)) { pad.setEnabled(false); hiddenPads.add(pad) } else if (pad && busy && hiddenPads.delete(pad)) pad.setEnabled(true)
        } else if (hiddenPads.size) { for (const pad of hiddenPads) pad.setEnabled(true); hiddenPads.clear() }
        wasteland.holdHands(hands)
      })
      const jetRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const walkFrame = manager.onXRFrameObservable.add(frame => {
        jetThrottle = 0
        if (immersiveAr) { jetThrottle = 0; flightLift = null; return }
        const free = immersive && session.visibilityState === 'visible' && floorPending === undefined && !steam.gameKeys
        if (free && wingsReady() && !tablet.hand()) {
          const hands: Partial<Record<'left' | 'right', DOMPointReadOnly>> = {}
          for (const controller of xr.input.controllers) {
            const source = controller.inputSource, side = source.handedness
            if ((side !== 'left' && side !== 'right') || source.targetRayMode !== 'tracked-pointer' || !source.gripSpace ||
                gameHands[side] || toys.holds(side) || toys.reaches(side) || tablet.holding(controller) || tablet.within(controller) ||
                source.gamepad?.buttons.slice(0, 2).some(button => button.pressed)) continue
            hands[side] = frame.getPose(source.gripSpace, manager.referenceSpace)?.transform.position
          }
          const person = frame.getViewerPose(manager.referenceSpace)?.transform.position
          if (!person || !hands.left || !hands.right) wingStroke = 0
          if (flap.step(performance.now(), person, hands.left, hands.right, easyWings)) wingStroke = 0.28
        } else { flap.reset(); wingStroke = 0 }
        const activeJet = free && jetReady(), activeFlight = free && flightReady()
        const aim: FlightVector[] = []
        const present = new Set<'left' | 'right'>()
        if (activeJet || activeFlight) for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness, buttons = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer' || !buttons?.buttons[1]) continue
          const grip = buttons.buttons[1].pressed
          present.add(side)
          let nozzle = 0
          let free = !gameHands[side] && !toys.holds(side) && !toys.reaches(side) && !tablet.holding(controller) && !tablet.within(controller)
          if (grip && free) {
            controller.getWorldPointerRayToRef(jetRay)
            jetRay.length = 20
            free = !tablet.owns(jetRay)
            nozzle = jetNozzle(jetRay.direction.y, !free)
          }
          if (activeJet) jetThrottle = Math.max(jetThrottle, xrPowerJets[side].step(zone, free, grip, nozzle))
          if (xrFlight[side].step(zone, activeFlight && free, grip, 1)) aim.push([jetRay.direction.x, jetRay.direction.y, jetRay.direction.z])
        }
        for (const side of ['left', 'right'] as const) {
          if (!activeJet || !present.has(side)) xrPowerJets[side].reset()
          if (!activeFlight || !present.has(side)) xrFlight[side].reset()
        }
        const airborne = flightVector(aim)
        flightLift = activeFlight ? airborne?.[1] ?? 0 : null
        const pace = powerPace()
        const powerJumpReady = immersive && !wingsOn && zone !== 'abyssal' && pace > 1 && session.visibilityState === 'visible' && floorPending === undefined && !tablet.hand() && !steam.gameKeys && !!moves.walk && !gameHands.right
        if (xrPowerJump.step(zone, powerJumpReady, tablet.yours('right').face) && hop.zone === zone && !hop.high && hop.up <= 0) hop.up = 2.8
        if (zone === 'superfamous' || zone === 'wizbattle' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'princess-bridge' || ladder.riding) return
        if (!immersive || cubeArena.active || session.visibilityState !== 'visible' || (!moves.walk && !airborne) || steam.gameKeys || spaceCouch.holdsSticks || (!!moves.walk && libraryStick === moves.walk)) return
        // An instrument in the hand plays with that hand's stick.
        if (moves.turns && moves.walk === 'right' && zone === 'band-stage' && bandRoom.leadActive) return
        turnToo()
        const stick = walkStick(), head = xr.baseExperience.camera
        head.getDirectionToRef(AHEAD, heading)
        // The Floating Dreamscape has no floor to walk on: the stick flies if that is switched on, and otherwise does nothing.
        const movement = zone === 'infinite-gallery' ? galleryRoom.movement : 'walk'
        if (movement === 'still') return
        // Just sent somewhere else, before the zone is worked out again: the sea would hold them at its edge.
        if (zone === 'abyssal') { if (floorPending === undefined && spaceZone([head.position.x, head.position.y, head.position.z]) === 'abyssal') abyss.headset(head.position, airborne ? new Vector3(...airborne) : heading, head.realWorldHeight || 1.65, airborne ? { x: 0, y: -1 } : stick, Math.max(tablet.yours('right').face ? 1 : 0, jetThrottle * 1.35), WALK_SPEEDS[walking.speed] * (activeFlight ? 1.35 : pace), engine.getDeltaTime() / 1000, comfort.value === 'gentle'); return }
        if (movement === 'fly') { galleryRoom.fly(head.position, stick, heading, WALK_SPEEDS[walking.speed], engine.getDeltaTime() / 1000); return }
        const seconds = engine.getDeltaTime() / 1000
        const flightStep = WALK_SPEEDS[walking.speed] * (comfort.value === 'gentle' ? 1.1 : 1.5) * Math.min(0.05, seconds)
        const step = airborne ? { x: airborne[0] * flightStep, z: airborne[2] * flightStep } : walkStep(stick, [heading.x, heading.z],
          WALK_SPEEDS[walking.speed] * pace, seconds)
        if (!step.x && !step.z) return
        // The Infinite Museum knows its own floors, ramps, stairs and walls.
        if (zone === 'infinite-gallery' && galleryRoom.inMuseum) { galleryRoom.stroll(head.position, step); return }
        // The same position write a teleport makes, a little every frame; height is the headset's own.
        const move = slideStep(step, (dx, dz) => walkBlocked(head.position, dx, dz))
        head.position.x += move.x
        head.position.z += move.z
      })
      // In the sea and in the glen a hand touches what it comes to, and a ray lights up what it could press.
      const seaRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const seaFrame = manager.onXRFrameObservable.add(() => {
        if (immersiveAr || !immersive || cubeArena.active || session.visibilityState !== 'visible') return
        const points = (at: (ray: Ray) => boolean) => xr.input.controllers.some(controller => { if (controller.inputSource.targetRayMode !== 'tracked-pointer' || tablet.holding(controller)) return false; controller.getWorldPointerRayToRef(seaRay); return !tablet.owns(seaRay) && at(seaRay) })
        if (effects.world.screens && !points(ray => ways.aim(ray))) ways.aim(null)
        if (zone === 'dream-theatre') { dream.touch(playerHands.fingertips().filter(tip => tip.side !== tablet.hand())); if (!points(ray => dream.aim(ray, theatre.far(ray)))) dream.aim(null); return }
        if (zone === 'neon') { neon.touch(playerHands.fingertips().filter(tip => tip.side !== tablet.hand())); if (!points(ray => neon.aim(ray))) neon.aim(null); return }
        if (zone !== 'abyssal' && zone !== 'faerie' && zone !== 'sunset') return
        const world = zone === 'abyssal' ? abyss : zone === 'sunset' ? sunset : faerie, tips = playerHands.fingertips().filter(tip => tip.side !== tablet.hand())
        if (zone === 'abyssal') abyss.touch(tips, xr.baseExperience.camera.position); else world.touch(tips, xr.baseExperience.camera.position)
        const aims = points(ray => world.aim(ray))
        if (!aims) world.aim(null)
      })
      // Left X: play/pause, and twice for the next photo, track or +15 s, for private media only.
      const quick = new QuickMedia()
      const mediaFrame = manager.onXRFrameObservable.add(() => {
        const left = Array.from(session.inputSources).find(source =>
          source.handedness === 'left' && source.targetRayMode === 'tracked-pointer' &&
          source.profiles.some(profile => profile.startsWith('oculus-touch') || profile.startsWith('meta-quest-touch')))
        const pad = left?.gamepad?.mapping === 'xr-standard' ? left.gamepad : undefined
        // X is the city's own while someone is in it.
        const action = quick.step(!!pad && tablet.yours('left').face,
          immersive && !cubeArena.active && session.visibilityState === 'visible' && zone !== 'superfamous' && zone !== 'wizbattle' && zone !== 'alien-midwife' && zone !== 'princess-bridge', performance.now())
        if (action && mediaBrowser.quickAction(action)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', pad)
      })
      // Virtual PC desktop: a controller pointing at the picture is the PC's pointer.
      // Trigger is the left button; A on the right controller is the right button.
      const desktopRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const desktopFrame = manager.onXRFrameObservable.add(() => {
        if (!immersive || cubeArena.active || session.visibilityState !== 'visible' || !desktopScreen.showing) { desktop.cancelEditFocus(); desktopScreen.xrPoint([]); return }
        const sources: DesktopPointerSource[] = []
        for (const side of ['right', 'left'] as const) {
          const controller = xr.input.controllers.find(input => input.inputSource.handedness === side && input.inputSource.targetRayMode === 'tracked-pointer')
          if (!controller || tablet.holding(controller)) continue
          const pad = standardPad(controller.inputSource)
          const ray = sources.length ? new Ray(Vector3.Zero(), Vector3.Forward(), 20) : desktopRay
          controller.getWorldPointerRayToRef(ray)
          ray.length = 20
          sources.push({ ray, trigger: pad?.buttons[0]?.pressed === true, secondary: side === 'right' && !steam.gameKeys && tablet.yours(side).face })
        }
        desktopScreen.xrPoint(sources, () => {
          if (immersive && !cubeArena.active && session.visibilityState === 'visible' && desktopScreen.showing)
            tablet.openDesktopKeyboard()
        })
      })
      // Game tables and screens: the hands on them, by ray or by touch.
      let gameHands: ReturnType<GameTables['xrFrame']> = {}
      const gameFrame = manager.onXRFrameObservable.add(() => {
        const hands: GameHand[] = []
        if (immersive && !cubeArena.active && session.visibilityState === 'visible') for (const controller of xr.input.controllers) {
          const side = controller.inputSource.handedness
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer' || tablet.holding(controller)) continue
          const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
          controller.getWorldPointerRayToRef(ray)
          ray.length = 20
          const pad = standardPad(controller.inputSource)
          hands.push({ side, ray, trigger: pad?.buttons[0]?.pressed === true, tip: controller.pointer.absolutePosition })
        }
        const held = scene.getNodeByName('private-tool-tablet')
        gameHands = games.xrFrame(hands, mesh => !!held && mesh.isEnabled() && mesh.isDescendantOf(held))
      })
      // Steam game keys: the sticks and a few buttons become keys on the PC,
      // and teleport and walking step aside until they are switched off.
      let keysOn = false, leadPlays = false
      const gameKeysFrame = manager.onXRFrameObservable.add(() => {
        const on = immersive && !cubeArena.active && session.visibilityState === 'visible' && steam.gameKeys && desktopScreen.showing
        if (on !== keysOn) { keysOn = on; canvas.dataset.steamGameKeys = on ? 'on' : 'off' }
        if (!on) { steam.releaseKeys(); return }
        const pad = (side: 'left' | 'right') => {
          const source = Array.from(session.inputSources).find(input => input.handedness === side && input.targetRayMode === 'tracked-pointer')
          return standardPad(source)
        }
        const left = pad('left'), right = pad('right')
        steam.holdKeys(gameKeysHeld({
          left: { x: tablet.yours('left').x, y: tablet.yours('left').y, stick: left?.buttons[3]?.pressed === true },
          right: { x: tablet.yours('right').x, y: tablet.yours('right').y, stick: right?.buttons[3]?.pressed === true, a: tablet.yours('right').face },
        }))
      })
      // The library's pictures, on the tablet or the wall: the hand that points
      // at them pulls them with its trigger and scrolls with its thumbstick,
      // which stops teleporting and walking for as long as it points there.
      const libraryRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const nearestIsWall = { left: false, right: false, at: 0 }
      let stickKept = 0
      const libraryFrame = manager.onXRFrameObservable.add(() => {
        const active = immersive && !cubeArena.active && session.visibilityState === 'visible'
        const now = performance.now(), seconds = engine.getDeltaTime() / 1000
        // Whether something stands in front of the wall is asked a few times a second.
        const ask = now - nearestIsWall.at > 200
        if (ask) nearestIsWall.at = now
        let stick: 'left' | 'right' | undefined, atPlayer = false
        const padOf = (side: 'left' | 'right') => xr.input.controllers.find(controller => controller.inputSource.handedness === side)?.inputSource.gamepad
        for (const player of [neon.player, dream.player]) for (const side of player.touch(active && player.standing ? playerHands.fingertips().filter(tip => tip.side !== tablet.hand()).map(tip => ({ ...tip, closed: padOf(tip.side)?.buttons[1]?.pressed === true })) : []))
          void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', padOf(side))
        for (const side of jukebox.touch(active && jukebox.standing ? playerHands.fingertips().filter(tip => tip.side !== tablet.hand()).map(tip => ({ ...tip, closed: padOf(tip.side)?.buttons[1]?.pressed === true })) : []))
          void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', padOf(side))
        for (const controller of active ? xr.input.controllers : []) {
          const side = controller.inputSource.handedness
          if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer' || tablet.holding(controller)) continue
          // The tablet in front of it has the stick to itself (creatorTablet.ts).
          if (tablet.hasStick(side)) continue
          const tilt = tablet.yours(side).y
          controller.getWorldPointerRayToRef(libraryRay)
          libraryRay.length = 20
          if (comicStand.holding(side)) {
            stick = side
            if (comicStand.follow(side, libraryRay, controller.grip?.absolutePosition, tilt, seconds, comicEyes())) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', controller.inputSource.gamepad)
            continue
          }
          if (comicStand.under(libraryRay)) {
            stick = side
            if (comicStand.stick(side, tablet.yours(side).x)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', controller.inputSource.gamepad)
            continue
          }
          const table = gameHands[side]
          if (table) { stick = side; table.stick(tilt, seconds); continue }
          if (posterWall.follow(controller, libraryRay, () => {
            if (ask) nearestIsWall[side] = posterWall.owns(scene.pickWithRay(libraryRay))
            return nearestIsWall[side]
          })) { stick = side; posterWall.surface.stick(tilt, seconds); continue }
          if (jukebox.aim(libraryRay)) { atPlayer = true; if (jukebox.stick(side, libraryRay, tablet.yours(side).x, now)) stick = side }
          else if (dream.player.stick(side, libraryRay, tablet.yours(side).x, now) || neon.player.stick(side, libraryRay, tablet.yours(side).x, now) || abyss.player.stick(side, libraryRay, tablet.yours(side).x, now) || sunset.player.stick(side, libraryRay, tablet.yours(side).x, now) || faerie.player.stick(side, libraryRay, tablet.yours(side).x, now)) stick = side
        }
        if (immersive && !atPlayer) jukebox.aim(null)
        // Held a moment longer, so the end of a scroll is not the start of a teleport.
        if (stick) { libraryStick = stick; stickKept = now + 350 }
        else if (now > stickKept) libraryStick = undefined
        // On the Space Couch the sticks fly it, and in WizBattle they run and turn. A hunt is walked on foot.
        setTeleport(teleportNow(), immersive, movement(walking.walk, tablet.hand()).teleport)
      })
      teleportNow = () => {
        if (libraryStick || keysOn || leadPlays || spaceCouch.holdsSticks || zone === 'wizbattle' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'princess-bridge') return null
        // Never a stick that is still pushed over from working the tablet.
        const { teleport } = movement(walking.walk, tablet.hand()), sides = (['left', 'right'] as const).filter(side => (teleport === 'both' || teleport === side) && !tablet.hasStick(side))
        return sides.length === 2 ? 'both' : sides[0] ?? null
      }
      const wallTake = (event: XRInputSourceEvent) => {
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
        if (!immersive || !controller || event.inputSource.targetRayMode !== 'tracked-pointer' || tablet.holding(controller)) return
        const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
        controller.getWorldPointerRayToRef(ray)
        ray.length = 20
        if (posterWall.owns(scene.pickWithRay(ray))) posterWall.take(controller, ray)
      }
      const wallDrop = (event: XRInputSourceEvent) => { const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource); if (controller) posterWall.letGo(controller) }
      // A closing hand takes hold of an open comic: an edge turns its page, the middle carries it.
      toolkit.connectHold(controller => {
        const side = controller.inputSource.handedness
        if (!immersive || cubeArena.active || (side !== 'left' && side !== 'right')) return
        // In the city a closing hand moves its owner.
        if (zone === 'superfamous' || zone === 'wizbattle' || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'alchemy-lab' || zone === 'princess-bridge') return
        if (portableMedia.grab(controller)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', controller.inputSource.gamepad); return }
        const took = comicStand.grab(side, controller.grip?.absolutePosition, () => {
          const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
          controller.getWorldPointerRayToRef(ray)
          ray.length = 20
          return scene.pickWithRay(ray)
        })
        if (took) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', controller.inputSource.gamepad)
      })
      const comicRelease = (event: XRInputSourceEvent) => {
        const side = event.inputSource.handedness
        if ((side === 'left' || side === 'right') && comicStand.release(side)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad)
      }
      const comicDrop = () => { comicStand.drop(); portableMedia.putAway(); pocketClip.stop() }
      const portableRelease = (event: XRInputSourceEvent) => {
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
        if (controller) {
          const wasOpen = portableMedia.status === 'away'
          portableMedia.release(controller)
          if (wasOpen && portableMedia.status !== 'away') pocketClip.stop()
        }
      }
      const portableRemoved = xr.input.onControllerRemovedObservable.add(controller => {
        const wasOpen = portableMedia.status === 'away'
        portableMedia.release(controller)
        if (wasOpen && portableMedia.status !== 'away') pocketClip.stop()
      })
      session.addEventListener('squeezeend', portableRelease)
      session.addEventListener('squeezeend', comicRelease)
      session.addEventListener('visibilitychange', comicDrop)
      session.addEventListener('inputsourceschange', comicDrop)
      session.addEventListener('selectstart', wallTake)
      session.addEventListener('selectend', wallDrop)
      const resetVoice = () => {
        voice.updateXRVoice(immersive, null)
        connection.stopCharacterWalk()
      }
      session.addEventListener('visibilitychange', resetVoice)
      session.addEventListener('inputsourceschange', resetVoice)
      const select = (event: XRInputSourceEvent) => {
        if (!immersive) return
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
        if (!controller || event.inputSource.targetRayMode !== 'tracked-pointer') return
        // A bare hand that pulled the air to walk, or shut, pressed nothing.
        if (playerHands.spent(event.inputSource)) return
        // The end of a pull along the wall may point anywhere.
        if (posterWall.release(controller)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
        controller.getWorldPointerRayToRef(ray)
        ray.length = 20
        if (immersiveAr) { if (!tablet.select(controller, ray)) portableCauldron.pick(ray); return }
        if (!tablet.owns(ray) && pressSpeedCard(ray)) return
        if (tablet.select(controller, ray) || portableCauldron.pick(ray) || wizInvite.pickRay(ray) || huntInvite.pickRay(ray) || arrivals.pickRay(ray) || songHere.pickRay(ray) || zone === 'wizbattle' || zone === 'alien-midwife' || zone === 'alchemy-lab' || zone === 'princess-bridge') return
        const worldHit = scene.pickWithRay(ray)
        // Pressed as it went down, by the frame above.
        if (games.owns(worldHit?.pickedMesh)) return
        if (comicStand.pick(worldHit)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        if (zone === 'hub' && dressingMirror.pick(worldHit, ray.origin, HUB_CLICK_REACH)) {
          tablet.openWardrobe()
          return
        }
        if (zone === 'hub' && talkCard.pick(worldHit)) return
        if (desktopScreen.pick(worldHit)) return
        if (current) {
          const hit = scene.pickWithRay(ray)
          if (posterWall.pick(hit)) return
          if (jukebox.press(ray, hit)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        }
        // Doorways answer from inside the hall only: a ray from another room never reaches through its walls.
        if (zone === 'hub' && hub.pickRay(ray)) return
        if (zone === 'cube-world' && (cubeRoom.pickRay(ray) || wizGate.pick(worldHit, ray.origin) || labDoor.pick(worldHit, ray.origin))) return
        if (zone === 'infinite-gallery' && galleryRoom.pickRay(ray)) return
        if (zone === 'space-couch' && spaceCouch.pickRay(ray)) return
        if (zone === 'superfamous') { if (!pressHunt(ray)) city.pickRay(ray); return }
        if (zone === 'finders-keepers') return
        if (pressWay(ray)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        if (zone === 'dream-theatre') { const side = event.inputSource.handedness, hand = side === 'left' || side === 'right' ? side : null; if (dream.press(ray, true, hand, theatre.far(ray)) || theatre.press(ray) || dream.send(ray, hand)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        if (zone === 'faerie') {
          const side = event.inputSource.handedness
          const hand = side === 'left' || side === 'right' ? side : null
          if ((faerie.player.aim(ray) || !pressDjs(ray)) && !faerie.press(ray, hand)) {
            if (theatre.press(ray)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad)
            else if (!faerie.send(ray, hand)) faerie.plant(ray, hand)
          }
          return
        }
        if (zone === 'sunset') { const side = event.inputSource.handedness; pressBeach(ray, side === 'left' || side === 'right' ? side : null); return }
        if (zone === 'velvet-crypt' && crypt.press(ray)) { void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        if (zone === 'neon') { const side = event.inputSource.handedness; if (pressClub(ray, side === 'left' || side === 'right' ? side : null)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad); return }
        if (zone === 'wasteland') { wasteland.pickRay(ray); return }
        if (zone === 'abyssal') {
          const side = event.inputSource.handedness
          if ((abyss.player.aim(ray) || !pressDjs(ray)) && !abyss.press(ray, side === 'left' || side === 'right' ? side : null)) {
            if (theatre.press(ray)) void pulseToolkitFeedback(canvas.dataset.toolHaptics === 'true', event.inputSource.gamepad)
            else if (!abyss.send(ray, side === 'left' || side === 'right' ? side : null)) abyss.pointSchool(ray)
          }
          return
        }
        // Played on the trigger press (selectstart), not on its release.
        if (zone === 'band-stage' && bandRoom.hitsRay(ray)) return
        if (!current) return
        handlePlacementPick(scene.pickWithRay(ray, mesh => floors.includes(mesh as (typeof floors)[number]) || meshes.includes(mesh)))
      }
      session.addEventListener('select', select)
      // The Band Stage plays the moment the trigger goes down, and a held key lets go with it.
      const bandPress = (event: XRInputSourceEvent) => {
        if (!immersive || zone !== 'band-stage' || event.inputSource.targetRayMode !== 'tracked-pointer') return
        const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
        const side = event.inputSource.handedness
        if (!controller || (side !== 'left' && side !== 'right') || tablet.holding(controller)) return
        const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
        controller.getWorldPointerRayToRef(ray)
        ray.length = 20
        bandRoom.pressRay(ray, side)
      }
      const bandRelease = (event: XRInputSourceEvent) => {
        const side = event.inputSource.handedness
        if (side === 'left' || side === 'right') bandRoom.release(side)
      }
      wizHaptic = toys.buzz = (side, strength) => bandHaptic(side, strength)
      cityHaptic = (side, strength) => { if (!worldSpeed?.running) bandHaptic(side, strength) }
      session.addEventListener('selectstart', bandPress)
      session.addEventListener('selectend', bandRelease)
      bandHaptic = (side, strength) => {
        if (canvas.dataset.toolHaptics !== 'true') return
        const source = Array.from(session.inputSources).find(input => input.handedness === side)
        const actuator = (source?.gamepad as { hapticActuators?: readonly { pulse?: (strength: number, ms: number) => Promise<boolean> }[] } | undefined)?.hapticActuators?.[0]
        try { void actuator?.pulse?.(Math.min(1, strength), 18) } catch { /* no rumble on this controller */ }
      }
      // Finders Keepers: hands take hold of things, and the floor is the real one, laid out over the headset's own boundary when it tells.
      huntHaptic = (side, strength) => bandHaptic(side, strength)
      headsetAwake = () => session.visibilityState === 'visible'
      const huntRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      let bounded: (XRReferenceSpace & { boundsGeometry?: readonly DOMPointReadOnly[] }) | null = null
      // Play-space bounds are for the VR hunt, not the passthrough room survey.
      if (!immersiveAr) void session.requestReferenceSpace('bounded-floor').then(space => { bounded = space as typeof bounded }, () => { /* there is none; the middle is wherever they say it is */ })
      const eyesNow = xr.baseExperience.camera
      hunt.player = {
        move: (turn, about, step) => {
          const c = Math.cos(turn), s = Math.sin(turn), dx = eyesNow.position.x - about[0], dz = eyesNow.position.z - about[2]
          eyesNow.position.x = about[0] + dx * c + dz * s + step[0]
          eyesNow.position.z = about[2] - dx * s + dz * c + step[2]
          eyesNow.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), turn).multiply(eyesNow.rotationQuaternion)
        },
        ground: () => {
          const corners = bounded?.boundsGeometry, pose = corners && corners.length > 2 ? manager.currentFrame?.getPose(bounded!, manager.referenceSpace) : null
          if (!corners || !pose) return null
          const m = pose.transform.matrix
          // WebXR looks along -z and Babylon along z.
          return corners.map(p => [m[0]! * p.x + m[8]! * p.z + m[12]!, -(m[2]! * p.x + m[10]! * p.z + m[14]!)] as const)
        },
      }
      const huntFrame = manager.onXRFrameObservable.add(() => {
        if (immersiveAr || !immersive || cubeArena.active || zone !== 'finders-keepers' || session.visibilityState !== 'visible') return
        const hands: HuntHand[] = []
        let stick = 0, tip = 0
        for (const controller of xr.input.controllers) {
          const { handedness: side, targetRayMode } = controller.inputSource, pad = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(huntRay); huntRay.length = 20
          const node = controller.grip ?? controller.pointer, bare = trackedHands.fingers.find(f => f.side === side)
          const at = node.absolutePosition.add(huntRay.direction.scale(0.05))
          hands.push({ side, at, turn: node.absoluteRotationQuaternion.clone(), origin: huntRay.origin.clone(), ahead: huntRay.direction.clone(), tip: bare ? bare.end.clone() : at.add(huntRay.direction.scale(0.05)), grip: pad?.buttons[1]?.pressed === true, trigger: pad?.buttons[0]?.pressed === true, busy: tablet.holding(controller) || !!tablet.owns(huntRay) })
          // The right stick turns, and the left one while the right hand has the tablet.
          if (side === (tablet.hand() === 'right' ? 'left' : 'right')) { const own = tablet.yours(side); stick = own.x; tip = own.y }
        }
        hunt.headset(hands, stick, engine.getDeltaTime() / 1000, tip)
      })
      // Alien Midwife: both hands work, the walking stick takes a step and the other one turns.
      wardHaptic = (side, strength) => bandHaptic(side, strength)
      ward.player = hunt.player
      const wardRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      let ownHands = false
      const wardFrame = manager.onXRFrameObservable.add(() => {
        const here = !immersiveAr && immersive && !cubeArena.active && zone === 'alien-midwife' && session.visibilityState === 'visible'
        if (here !== ownHands) { ownHands = here; playerHands.setAway(here) }
        if (!here) { if (!xr.pointerSelection.displayLaserPointer) xr.pointerSelection.displayLaserPointer = xr.pointerSelection.displaySelectionMesh = true; return }
        const hands: WardHand[] = [], walk = { x: 0, y: 0 }
        // With the tablet in one hand, the other one's stick does both.
        const moves = movement(walking.walk, tablet.hand())
        let turn = 0, reading = false
        for (const controller of xr.input.controllers) {
          const { handedness: side, targetRayMode } = controller.inputSource, pad = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(wardRay); wardRay.length = 20
          const busy = tablet.holding(controller) || !!tablet.owns(wardRay), node = controller.grip ?? controller.pointer, pinch = pad?.buttons[0]?.pressed === true
          reading ||= busy
          hands.push({ side, at: node.absolutePosition.add(wardRay.direction.scale(0.03)), ahead: wardRay.direction.clone(), up: controller.pointer.getDirection(Vector3.Up()), grip: pad?.buttons[1]?.pressed === true, trigger: pinch, busy })
          const stick = tablet.yours(side)
          if (side !== moves.walk) turn ||= stick.x
          else { walk.y = stick.y; if (moves.turns) turn = stick.x; else walk.x = stick.x }
        }
        // A pointer's line is for reading the tablet by; the gloves do the rest.
        if (xr.pointerSelection.displayLaserPointer !== reading) xr.pointerSelection.displayLaserPointer = xr.pointerSelection.displaySelectionMesh = reading
        ward.headset(hands, walk, turn, engine.getDeltaTime() / 1000, eyesNow.position, eyesNow.getForwardRay(1).direction)
      })
      // The bridge: a hand points the guns, its trigger fires and its grip saves up; the lower face button is the shield.
      bridgeHaptic = (side, strength) => bandHaptic(side, strength)
      const bridgeRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const bridgeFrame = manager.onXRFrameObservable.add(() => {
        if (immersiveAr || !immersive || cubeArena.active || zone !== 'princess-bridge' || session.visibilityState !== 'visible') return
        const hands: BridgeHand[] = []
        for (const controller of xr.input.controllers) {
          const { handedness: side, targetRayMode } = controller.inputSource, pad = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(bridgeRay); bridgeRay.length = 20
          hands.push({ side, from: bridgeRay.origin.clone(), ahead: bridgeRay.direction.clone(), grip: pad?.buttons[1]?.pressed === true, trigger: pad?.buttons[0]?.pressed === true, shield: tablet.yours(side).face, busy: tablet.holding(controller) || !!tablet.owns(bridgeRay) })
        }
        bridge.headset(hands)
      })
      // Alchemy Lab: both hands take hold of globes and point; walking, turning and teleporting stay what they are.
      labHaptic = (side, strength) => bandHaptic(side, strength)
      const labRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const labFrame = manager.onXRFrameObservable.add(() => {
        if (!immersive || cubeArena.active || (immersiveAr ? !homeLab.ready : zone !== 'alchemy-lab') || session.visibilityState !== 'visible') return
        const hands: LabHand[] = []
        for (const controller of xr.input.controllers) {
          const { handedness: side, targetRayMode } = controller.inputSource, pad = padOf(controller.inputSource)
          if ((side !== 'left' && side !== 'right') || targetRayMode !== 'tracked-pointer') continue
          controller.getWorldPointerRayToRef(labRay); labRay.length = 20
          const node = controller.grip ?? controller.pointer
          hands.push({ side, at: node.absolutePosition.add(labRay.direction.scale(0.04)), from: labRay.origin.clone(), ahead: labRay.direction.clone(), up: controller.pointer.getDirection(Vector3.Up()), grip: pad?.buttons[1]?.pressed === true, trigger: pad?.buttons[0]?.pressed === true, busy: tablet.holding(controller) || !!tablet.owns(labRay) || immersiveAr && !!toys.holds(side) })
        }
        if (immersiveAr) homeLab.headset(hands); else alchemy.headset(hands)
      })
      rideInXR(spaceCouch, xr, session, () => immersive && !cubeArena.active && zone === 'space-couch', controller => tablet.holding(controller), side => libraryStick === side || tablet.hasStick(side))
      couchHaptic = (strength, ms) => { if (canvas.dataset.toolHaptics === 'true') for (const source of session.inputSources) try { void (source.gamepad as { hapticActuators?: readonly { pulse?: (strength: number, ms: number) => Promise<boolean> }[] } | undefined)?.hapticActuators?.[0]?.pulse?.(Math.min(1, strength), ms) } catch { /* no rumble on this controller */ } }
      // Controller tips strike drum pads, touch keys and swipe the ukulele; a lead instrument in hand takes the right stick.
      // The Band Stage's real-kit instruments (bandRig.ts): lining up moves the
      // player so the drawn ones lie over the real ones. The tracking space of
      // that moment is kept, so walking off and coming back is one press.
      const camera = xr.baseExperience.camera
      let bandSpot: { station: string; space?: XRReferenceSpace; settle: number } | null = null
      bandRoom.player = {
        move: (station, turn, about, step) => {
          const c = Math.cos(turn), s = Math.sin(turn), dx = camera.position.x - about[0], dz = camera.position.z - about[2]
          camera.position.x = about[0] + dx * c + dz * s + step[0]
          camera.position.z = about[2] - dx * s + dz * c + step[2]
          camera.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), turn).multiply(camera.rotationQuaternion)
          bandSpot = { station, settle: 3 }
          canvas.dataset.bandSpot = station
        },
        canReturn: station => bandSpot?.station === station && !!bandSpot.space && bandSpot.space !== manager.referenceSpace,
        comeBack: () => { if (bandSpot?.space) manager.referenceSpace = bandSpot.space },
      }
      const bandRecentred = () => { if (!bandSpot) return; bandSpot = null; canvas.dataset.bandSpot = 'none'; bandRoom.recentred() }
      const huntRecentred = () => { hunt.recentred(); ward.recentred(); bridge.recentred() }
      // The headset hands over its tracking space a moment after the session starts.
      let tracking: XRReferenceSpace | undefined
      const trackedHands = playerHands.tracked
      // The first finger's end touches the tablet, however the hand is drawn.
      tablet.connectFingers(() => playerHands.fingertips())
      // What a pinch of a bare hand is, where it points as it closes. Where the triggers cast and shoot, the
      // hand that walks is all stick and the other all trigger; on a thing that is itself pulled, the hand
      // pulls that; and anywhere else a pinch presses, until the hand moves and becomes the stick.
      const pinchRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
      const handsHost: HandsHost = {
        holds: source => xr.input.controllers.some(controller => controller.inputSource === source && tablet.holding(controller)),
        use: source => {
          const controller = xr.input.controllers.find(input => input.inputSource === source), side = source.handedness
          if (!controller || (side !== 'left' && side !== 'right')) return { press: true, pull: false }
          controller.getWorldPointerRayToRef(pinchRay)
          pinchRay.length = 20
          if (tablet.owns(pinchRay) || toys.holds(side) || zone === 'finders-keepers' || zone === 'alien-midwife' || zone === 'alchemy-lab' || zone === 'princess-bridge' || (zone === 'wasteland' && wasteland.armed)) return { press: true, pull: false }
          if (zone === 'superfamous' || zone === 'wizbattle') return { press: side !== moves.walk, pull: side === moves.walk }
          const pulls = !!gameHands[side] || comicStand.holding(side) || comicStand.under(pinchRay) || (zone === 'band-stage' && bandRoom.hitsRay(pinchRay))
          const hit = pulls ? null : scene.pickWithRay(pinchRay)
          return { press: true, pull: !pulls && !desktopScreen.pick(hit) && !posterWall.owns(hit) }
        },
      }
      // For motion.ts: each hand, whether it points, and whether it is at something: the tablet, an item, a comic, a table, a pull.
      const motionRay = new Ray(Vector3.Zero(), Vector3.Forward(), 20), motionBusy = new Busy()
      headsetHands = () => {
        const found: Pick<BodySample, 'left' | 'right'> = { left: null, right: null }
        if (session.visibilityState !== 'visible') return found
        const tips = playerHands.fingertips(), slab = tablet.hand() ? scene.getTransformNodeByName('private-tool-tablet') : null, now = performance.now()
        for (const controller of xr.input.controllers) {
          const source = controller.inputSource, side = source.handedness, bare = side === 'none' ? undefined : trackedHands.hands.get(side)
          if ((side !== 'left' && side !== 'right') || source.targetRayMode !== 'tracked-pointer' || (source.hand && !bare?.seen)) continue
          controller.getWorldPointerRayToRef(motionRay); motionRay.length = 20
          const pad = padOf(source), at = tips.find(tip => tip.side === side)?.at ?? controller.pointer.absolutePosition
          const busy = tablet.holding(controller) || !!tablet.owns(motionRay) || (!!slab && Vector3.Distance(slab.absolutePosition, at) < 0.4) || libraryStick === side || comicStand.holding(side) || !!gameHands[side] || (!!source.hand && handPad(source).pinch > 0.8)
          found[side] = handSample(at, motionRay.direction, source.hand ? isPointing(bare!.joints) : pad?.buttons[1]?.pressed === true && !pad.buttons[0]?.pressed, motionBusy.step(side, busy, now))
        }
        return found
      }
      let bandKickHeld = false
      let bandAway = false
      let bandPutDownHeld = false
      const bandFrame = manager.onXRFrameObservable.add(() => {
        const inStage = !immersiveAr && immersive && zone === 'band-stage' && session.visibilityState === 'visible'
        if (inStage) {
          const tips: BandTip[] = []
          for (const controller of xr.input.controllers) {
            const side = controller.inputSource.handedness
            if ((side !== 'left' && side !== 'right') || controller.inputSource.targetRayMode !== 'tracked-pointer' || tablet.holding(controller)) continue
            tips.push({ side, position: controller.pointer.absolutePosition, rotation: controller.pointer.absoluteRotationQuaternion })
          }
          bandRoom.touch(tips, trackedHands.fingers)
        }
        playerHands.away = !immersiveAr && (ownHands || zone === 'superfamous' && city.ownHands)
        playerHands.update(session, xr, inStage, handsHost)
        if (tracking !== manager.baseReferenceSpace) {
          tracking?.removeEventListener?.('reset', bandRecentred); tracking?.removeEventListener?.('reset', huntRecentred)
          tracking = manager.baseReferenceSpace
          tracking?.addEventListener?.('reset', bandRecentred); tracking?.addEventListener?.('reset', huntRecentred)
        }
        if (bandSpot && bandSpot.settle > 0 && --bandSpot.settle === 0) bandSpot.space = manager.referenceSpace
        const away = !!bandSpot?.space && bandSpot.space !== manager.referenceSpace
        if (away !== bandAway) { bandAway = away; bandRoom.placed() }
        const lead = inStage && bandRoom.leadActive
        // The held sax or accordion rides on the right controller.
        const rightController = xr.input.controllers.find(input => input.inputSource.handedness === 'right' && input.inputSource.targetRayMode === 'tracked-pointer')
        bandRoom.holdIn(lead ? rightController?.grip ?? rightController?.pointer ?? null : null)
        leadPlays = lead
        const right = Array.from(session.inputSources).find(input => input.handedness === 'right' && input.targetRayMode === 'tracked-pointer')
        const pad = standardPad(right)
        const { x, y, face: a } = tablet.yours('right')
        // A is the kick drum, which no hand can reach, until an instrument in hand needs it.
        if (inStage && !lead && a && !bandKickHeld && !desktopScreen.showing) bandRoom.kick()
        bandKickHeld = a
        if (!lead) { bandPutDownHeld = a; return }
        bandRoom.leadInput({ x, y, trigger: tablet.hand() === 'right' || (pad?.buttons[0]?.pressed && !tablet.yours('right').trigger) ? 0 : pad?.buttons[0]?.value ?? 0, putDown: a && !bandPutDownHeld })
        bandPutDownHeld = a
      })
      session.addEventListener('end', () => {
        familiar.poseHands(false,[])
        familiar.hands = cat.hands = []
        session.removeEventListener('visibilitychange', visibilityFx)
        manager.onXRFrameObservable.remove(voiceFrame); headsetHands = null
        clicked = { left: false, right: false }; helpAsked = cityBigTap = false
        manager.onXRFrameObservable.remove(floorFrame)
        floorPending = undefined
        manager.onXRFrameObservable.remove(walkFrame)
        manager.onXRFrameObservable.remove(wasteFrame); wasteland.holdHands([])
        manager.onXRFrameObservable.remove(seaFrame)
        manager.onXRFrameObservable.remove(cityFrame)
        manager.onXRFrameObservable.remove(wizFrame)
        cityHaptic = toys.buzz = () => {}
        manager.onXRFrameObservable.remove(libraryFrame)
        session.removeEventListener('selectstart', wallTake)
        session.removeEventListener('selectend', wallDrop)
        posterWall.letGo()
        session.removeEventListener('squeezeend', comicRelease)
        session.removeEventListener('squeezeend', portableRelease)
        xr.input.onControllerRemovedObservable.remove(portableRemoved)
        portableMedia.putAway(); pocketClip.stop()
        session.removeEventListener('visibilitychange', comicDrop)
        session.removeEventListener('inputsourceschange', comicDrop)
        toolkit.connectHold(() => {})
        comicStand.drop()
        libraryStick = undefined
        manager.onXRFrameObservable.remove(movesFrame)
        manager.onXRFrameObservable.remove(toyFrame); toys.leave(immersiveAr || arState === 'switching')
        tablet.connectFingers(() => [])
        teleportNow = () => movement(walking.walk, null).teleport
        setTeleport(teleportNow(), false)
        manager.onXRFrameObservable.remove(mediaFrame)
        manager.onXRFrameObservable.remove(desktopFrame)
        manager.onXRFrameObservable.remove(gameKeysFrame)
        manager.onXRFrameObservable.remove(gameFrame)
        games.blur()
        manager.onXRFrameObservable.remove(bandFrame)
        session.removeEventListener('selectstart', bandPress)
        session.removeEventListener('selectend', bandRelease)
        bandRoom.release('left'); bandRoom.release('right')
        bandRoom.leadInput({ x: 0, y: 0, trigger: 0, putDown: true })
        bandHaptic = () => {}
        tracking?.removeEventListener?.('reset', bandRecentred); tracking?.removeEventListener?.('reset', huntRecentred)
        manager.onXRFrameObservable.remove(huntFrame); manager.onXRFrameObservable.remove(wardFrame); manager.onXRFrameObservable.remove(bridgeFrame); bridge.headset([]); bridgeHaptic = () => {}; manager.onXRFrameObservable.remove(labFrame); alchemy.headset([]); labHaptic = () => {}; hunt.player = ward.player = null; wardHaptic = () => {}; playerHands.setAway(false); huntHaptic = () => {}; headsetAwake = () => true
        bandRoom.player = { move: () => {}, canReturn: () => false, comeBack: () => {} }
        bandRoom.placed()
        delete canvas.dataset.bandSpot
        playerHands.clear()
        steam.releaseKeys()
        desktopScreen.xrPoint([])
        session.removeEventListener('visibilitychange', resetVoice)
        session.removeEventListener('inputsourceschange', resetVoice)
        session.removeEventListener('select', select)
        voice.updateXRVoice(false, null)
        connection.stopCharacterWalk()
        tablet.setMicStatus(null)
      }, { once: true })
    })
    xrPose = () => {
      if (xr.baseExperience.state !== WebXRState.IN_XR) return null
      const head = xr.baseExperience.camera
      const result: PlayerPose = {
        mode: 'xr',
        head: toPose(head.position, head.rotationQuaternion ?? Quaternion.Identity()),
        left: null, right: null,
      }
      for (const controller of xr.input.controllers) {
        const side = controller.inputSource.handedness
        if (side !== 'left' && side !== 'right') continue
        const node = controller.grip ?? controller.pointer
        node.computeWorldMatrix(true)
        const q = Quaternion.Identity()
        const p = Vector3.Zero()
        node.getWorldMatrix().decompose(undefined, q, p)
        result[side] = toPose(p, q)
      }
      return result
    }
    couchSit = (eyes, yaw) => { floorPending = undefined; sitInXR(xr, eyes, yaw) }
    couchPace = () => ({ slow: 0.55, normal: 1, fast: 1.3 })[walking.speed]
    exitImmersive = () => {
      if (xr.baseExperience.state === WebXRState.IN_XR) void xr.baseExperience.exitXRAsync().catch(() => {})
    }
    xrMove = (to, floor) => {
      if (immersiveAr) return
      if (xr.baseExperience.state !== WebXRState.IN_XR) return
      xr.baseExperience.camera.position.x = to.x
      xr.baseExperience.camera.position.z = to.z
      floorPending = floor
    }
    finishXRForSorter = async () => {
      if (xr.baseExperience.state === WebXRState.NOT_IN_XR) return true
      if (xr.baseExperience.state !== WebXRState.IN_XR) return false
      try { await xr.baseExperience.exitXRAsync() } catch { return false }
      return Number(xr.baseExperience.state) === WebXRState.NOT_IN_XR
    }
    xrStatus.textContent = 'Immersive VR available · controller teleport / snap turn'
    xrAvailable = supported
    enter.hidden = !supported
    enter.disabled = !supported || cubeArena.active
    startAR.hidden = browserAR.hidden = !arSupported
    startVR.hidden = !supported
    // These listeners share the original user gesture. No delayed or automatic session requests.
    startAR.addEventListener('click', () => { void pressAr(true) })
    startVR.addEventListener('click', () => enter.click())
    browserAR.addEventListener('click', () => { void pressAr(true) })
    let xrFrames = 0
    scene.onAfterRenderObservable.add(() => {
      if (xr.baseExperience.state !== WebXRState.IN_XR) return
      if (xrFrames < 10) {
        canvas.dataset.xrFrames = String(++xrFrames)
        // A headset put on in the laboratory: within reach of the pot, not back where a screen looks from.
        if (xrFrames === 3 && zone === 'alchemy-lab') alchemy.toPot()
        if (xrFrames === 3 && zone === 'princess-bridge') bridge.recentred()
      }
      canvas.dataset.xrPoseX = xr.baseExperience.camera.position.x.toFixed(3)
      canvas.dataset.xrPoseY = xr.baseExperience.camera.position.y.toFixed(3)
      canvas.dataset.xrPoseZ = xr.baseExperience.camera.position.z.toFixed(3)
    })
    xr.baseExperience.onStateChangedObservable.add((state) => {
      if (immersive && state !== WebXRState.IN_XR && (wingsOn || wingLanding)) {
        wingsOn = wingLanding = false; wingStroke = hop.high = hop.up = 0; flap.reset()
      }
      immersive = state === WebXRState.IN_XR
      if (state === WebXRState.NOT_IN_XR) {
        // The session's end listeners still need the previous mode for toy cleanup.
        queueMicrotask(() => {
          leaveArPresentation()
          if (arState !== 'switching') showAr(arSupported ? 'ready' : 'unavailable')
        })
      }
      if (immersive) {
        startMode.hidden = true
        canvas.dataset.xrPresentation = immersiveAr ? 'ar' : 'vr'
        if (arState !== 'switching' && arSupported) showAr(immersiveAr ? activeAr() : 'in-vr')
      }
      else if (!immersiveAr) delete canvas.dataset.xrPresentation
      coverTablet()
      if (!immersive && toAsk) askWho()
      // Every session has corners and a rate of its own: ask again for the gallery's.
      headsetEdges = headsetPace = undefined
      if (immersive) galleryRoom.edgesAgain()
      voice.updateXRVoice(immersive, null)
      if (!immersive) tablet.setMicStatus(null)
      cubeArena.updateAvailability()
      if (state === WebXRState.ENTERING_XR || state === WebXRState.NOT_IN_XR) selectObject('')
      if (state === WebXRState.ENTERING_XR) {
        xrFrames = 0
        canvas.dataset.xrFrames = '0'
      }
      enter.disabled =
        state === WebXRState.ENTERING_XR || state === WebXRState.EXITING_XR
      reset.disabled = state !== WebXRState.NOT_IN_XR
      enter.textContent = state === WebXRState.IN_XR ? (immersiveAr ? 'Exit AR' : 'Exit VR') : 'Enter VR'
      enter.hidden = !supported && state === WebXRState.NOT_IN_XR
      browserAR.hidden = !arSupported || state !== WebXRState.NOT_IN_XR
      if (state === WebXRState.IN_XR && immersiveAr) {
        xrStatus.textContent = arHelp()
      } else if (state === WebXRState.IN_XR) {
        xrStatus.textContent = 'Tablet: double tap L3 or R3, for that hand · grip: take the tablet across, turn or move a comic · trigger: select · X: play/pause, twice for next · hold B or Y to talk after joining voice · ' +
          (walking.walk === 'off' ? 'thumbstick: teleport / turn' : walking.walk + ' stick: walk · other stick: teleport / turn')
      } else if (state === WebXRState.NOT_IN_XR) {
        xrStatus.textContent = 'Immersive VR available · controller teleport'
      }
    })
    enter.addEventListener('click', async () => {
      if (cubeArena.active || arState === 'switching') return
      if (immersiveAr) { await pressAr(); return }
      if (!supported) return
      enter.disabled = true
      try {
        if (xr.baseExperience.state === WebXRState.IN_XR) {
          await xr.baseExperience.exitXRAsync()
        } else {
          await enterVr()
        }
      } catch {
        xrStatus.textContent = 'VR session failed; desktop remains available.'
      } finally {
        enter.disabled = false
      }
    })
  } catch {
    xrStatus.textContent = 'VR initialization failed; desktop remains available.'
  }
}
