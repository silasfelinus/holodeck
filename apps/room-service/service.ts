import { isStudioGallerySource } from '../../packages/scene-protocol/studio-gallery.ts'
import { PUBLIC_TAROT_PATH, publicTarotDecks } from '../../packages/toys/tarot-decks.ts'
import type { DepthMovieConverter } from './depth-movie-local.ts'
import type { DepthPhotoConverter } from './depth-photo.ts'
import { Guestbooks, guestbookPlace } from './guestbook.ts'
import { ToyBoards } from './toyScores.ts'
import type { PhotoPreviewCache } from '../../packages/media-catalog/photo-previews.ts'
import { MAX_CAST, builtReference, parseBuiltReference, parseCastCommand, spotRotation } from '../../packages/scene-protocol/built-character.ts'
import { meshReference, parseMeshReference, editMeshTransform, isMeshTransformAction } from '../../packages/scene-protocol/mesh-catalog.ts'
import { MediaAccessError } from '../../packages/media-catalog/delivery.ts'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { HIGH_DIVE_ASSET_PREFIX, highDiveAssetId } from '../../packages/hidden-worlds/high-dive-assets.ts'
import type { highDiveAssets } from './high-dive-assets.ts'
import { createServer as httpServer } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { SceneStore } from '../../packages/scene-protocol/store.ts'
import { roomIdentifier, SceneError, parseRevision } from '../../packages/scene-protocol/index.ts'
import { parseChatSend } from '../../packages/scene-protocol/chat.ts'
import { parseVoiceCommand, MAX_VOICE_PEERS } from '../../packages/scene-protocol/voice.ts'
import type { VoiceCommand } from '../../packages/scene-protocol/voice.ts'
import { parsePoseUpdate } from '../../packages/scene-protocol/presence.ts'
import { InteractionLeases, moveTarget } from '../../packages/scene-protocol/interactions.ts'
import { characterStep } from '../../packages/scene-protocol/character-navigation.ts'
import { roomRole } from '../../packages/scene-protocol/index.ts'
import { parseSky } from '../../packages/scene-protocol/sky.ts'
import type { PlayerPose } from '../../packages/scene-protocol/presence.ts'
import { parsePlayerAppearance, parseAvatarAccount, parseAvatarUpdate } from '../../packages/scene-protocol/player-appearance.ts'
import type { PlayerAppearance } from '../../packages/scene-protocol/player-appearance.ts'
import type { Snapshot } from '../../packages/scene-protocol/index.ts'
import type { IdentityAdapter, Principal } from '../../packages/kr-adapter/index.ts'
import { AvatarAccountError, noAnswer } from '../../packages/kr-adapter/index.ts'
import { parseCompanionAccount, parseCompanionList, parseCompanionSave } from '../../packages/scene-protocol/companion-appearance.ts'
import { readProgress } from '../../packages/alchemy-lab/rules/progress.ts'
import { parseWalkAnswer, parseWalkAnswerInput, parseWalkReport, parseWalkStage, parseWalkStageInput, parseWalkState, parseWalkTotal } from '../../packages/scene-protocol/walkthrough.ts'
import { parseMessagesCommand, parseMessagesReply } from '../../packages/scene-protocol/messages.ts'
import { parseCompanionChatCommand, parseCompanionChatStatus, parseCompanionTurn } from '../../packages/scene-protocol/companion-chat.ts'
import type { PrivateMediaCatalog } from '../../packages/media-catalog/index.ts'
import { handleMediaRequest, isPictureRequest, isSheetRequest } from './media.ts'
import { handlePlexRequest, isPlexPicture } from './plex.ts'
import type { PlexSync } from '../../packages/media-catalog/plex-sync.ts'
import type { GalleryFolder } from '../../packages/gallery-core/catalog.ts'
import { GalleryFolderSetStore, FolderSetConflict, parseFolderSetUpdate } from '../../packages/gallery-core/foldersets.ts'
import { GalleryConfigStore, GalleryConflict, parseGalleryUpdate } from '../../packages/gallery-core/configs.ts'
import type { GalleryItemRef } from '../../packages/gallery-core/screens.ts'
import { SpeedResultStore } from '../../packages/gallery-core/speedStore.ts'
import { parseSpeedResult } from '../../packages/gallery-core/speedTest.ts'
import { WORLD_SPEED_FOLDER, parseWorldSpeed } from '../../packages/resonance/worldSpeed.ts'
import { PlaylistStore, PlaylistConflict, parsePlaylistUpdate } from '../../packages/media-catalog/playlists.ts'
import { MediaFavoriteStore, FavoritesFull, parseFavoriteChange } from '../../packages/media-catalog/media-favorites.ts'
import { BookPlaces } from '../../packages/media-catalog/book-places.ts'
import { ComicError } from '../../packages/media-catalog/comics.ts'
import { MediaIndexingError } from '../../packages/media-catalog/snapshot.ts'
import { handleBookRequest, isBookRequest } from './books.ts'
import { ComicPlaces } from '../../packages/media-catalog/comic-places.ts'
import { handleComicPlaceRequest, isComicPlaceRequest } from './comic-places.ts'
import { MusicPreferenceStore, PreferenceConflict, parsePreferenceUpdate } from '../../packages/media-catalog/music-preferences.ts'
import { BandSongStore, SongConflict, SongShelfFull, parseSongUpdate } from '../../packages/band/song-store.ts'
import { BandRigStore, parseSavedRig } from '../../packages/band/rig-store.ts'
import { GearRelay } from '../../packages/band/gear-relay.ts'
import type { RelayMember } from '../../packages/band/gear-relay.ts'
import type { SavedRigFile } from '../../packages/band/rig-store.ts'
import { EffectProfileStore, ProfileConflict } from '../../packages/resonance/profile-store.ts'
import { parseProfileUpdate } from '../../packages/resonance/profiles.ts'
import type { ProfileUpdate } from '../../packages/resonance/profiles.ts'
import { PlaybackSessions } from './playback.ts'
import type { SharedPlaybackScope } from './playback.ts'
import type { AudioConverter } from './audio-fallback.ts'
import type { StreamConverter } from './video-stream.ts'
import { SharedMediaRooms } from './shared-media.ts'
import { parseMediaCommand } from '../../packages/scene-protocol/media.ts'
import type { MediaCommand } from '../../packages/scene-protocol/media.ts'
import { SprintRuns } from './sprint-runs.ts'
import { SprintBests } from './sprint-bests.ts'
import { SprintLeaderboard } from './sprint-leaderboard.ts'
import { DesktopHub, DesktopRefusal } from './desktop.ts'
import type { DesktopConnection, DesktopHost } from './desktop.ts'
import { isDesktopInput, parseDesktopCommand } from '../../packages/scene-protocol/desktop.ts'
import type { DesktopShareNotice } from '../../packages/scene-protocol/desktop.ts'
import { GameHub } from './games.ts'
import { Songs } from './songs.ts'
import type { Song } from './songs.ts'
import { parseSongCommand } from '../../packages/scene-protocol/together.ts'
import type { SongMay, SongRef, SongTrack } from '../../packages/scene-protocol/together.ts'
import { WizHall } from './wiz-hall.ts'
import { WizRewardOutbox, type WizRoundReward } from './wiz-rewards.ts'
import { RULES } from '../../packages/wizbattle/wire.ts'
import { HuntHall } from './hunt-hall.ts'
import type { HuntDetail } from './hunt-hall.ts'
import { HUNT_RULES } from '../../packages/finders-keepers/wire.ts'
import { GameRecords } from './game-records.ts'
import { LiveSockets } from './live-games.ts'
import type { LiveDoor } from './live-games.ts'
import type { GameConnection } from './games.ts'
import type { GameHost } from './game-browser.ts'
import { GuestDesk, guestLook } from './guests.ts'
import type { Guest } from './guests.ts'
import { guestName, parseCompanyCommand } from '../../packages/scene-protocol/guests.ts'
import type { Company, RoomPerson } from '../../packages/scene-protocol/guests.ts'
import { parseGameCommand, parseGameRequest } from '../../packages/scene-protocol/games.ts'
import type { GameEvent, GameRequest } from '../../packages/scene-protocol/games.ts'
import type { SteamShelf } from './steam.ts'
import type { VaultShelf } from './vault.ts'
import { parseVaultBatchQueueRequest, parseVaultQueueRequest } from '../../packages/scene-protocol/vault.ts'
import { parseSteamCoverRequest, parseSteamLaunchRequest, parseSteamQuitRequest } from '../../packages/scene-protocol/steam.ts'

import { CabinetUnavailable, parseCabinetPart } from './arcade-cabinet.ts'
import type { arcadeCabinetHost, publicArcadeCabinetHost } from './arcade-cabinet.ts'
import { parseCabinetVisual } from '../../packages/scene-protocol/arcade-bank.ts'

const LIMIT = 1024 * 1024
type Options = {
  highDiveAssets?: ReturnType<typeof highDiveAssets>
  root: string
  origins: string[]
  // Pages that may read private media and nothing else here: Kind Robots' own
  // site, for Serendipity's Media tab. Every request still needs that viewer's
  // sign-in and library grant; rooms, account and desktop stay closed to them.
  mediaOrigins?: readonly string[]
  identity: IdentityAdapter
  cabinet?: ReturnType<typeof arcadeCabinetHost>
  tarotReader?: () => Promise<unknown>
  publicCabinet?: ReturnType<typeof publicArcadeCabinetHost>
  tls?: { key: Buffer; cert: Buffer }
  ticketMs?: number
  sessionMs?: number
  heartbeatMs?: number
  avatarRefreshMs?: number
  media?: PrivateMediaCatalog
  /** Places, Watchlist and shelves from each linked person's own Plex (t-137). */
  plex?: PlexSync
  photoPreviews?: PhotoPreviewCache
  /** Who someone is, for media reads alone (kr-adapter/brief-identity.ts). */
  mediaIdentity?: IdentityAdapter
  audioConverter?: AudioConverter
  // Full-length film conversion (HOLODECK_VIDEO_FFMPEG); private viewing only.
  depthPhotoConverter?: DepthPhotoConverter
  depthMovieConverter?: DepthMovieConverter
  videoStreamer?: StreamConverter
  cubeWorldRoomIds?: readonly string[]
  sprintNow?: () => number
  wizRewards?: (reward: WizRoundReward) => Promise<boolean>
  // Who may watch the room an admin gets on first sign-in (from the media config).
  defaultRoomViewers?: readonly number[]
  // Virtual PC desktop (t-096): capture and input on this machine, and the
  // trusted origins it may be opened from (a subset of `origins`; a public
  // reverse-proxy name is left out, so the desktop stays on the tailnet).
  desktop?: DesktopHost
  desktopOrigins?: readonly string[]
  // How long the desktop owner may be missing from their room before it ends.
  desktopGraceMs?: number
  // How long guests may stay once the owner whose link they came by has gone (docs/invites.md).
  hostGraceMs?: number
  // Kind Robots games on a table or a screen (t-045): a hidden browser on this machine.
  games?: GameHost
  // Steam library (t-097): games installed on this host, played through the desktop.
  steam?: SteamShelf
  // Unreal vault (tablet list of packs not in Holodeck yet): admin-only host metadata.
  vault?: VaultShelf
}
/** A game people play together that the rest of the room can hear of. */
type LiveWatch = 'wiz' | 'hunt'
type PrivatePreview = { baseRoomRevision: number; id: string; revision: number; instanceId: string }
type Session = { preview?: PrivatePreview; /** A friend who came by a link: no account, and nothing here but what is opened to guests by name. */ guest?: Guest; name?: string; actor: Principal; bearer: string; roomId: string; until: number; appearance?: PlayerAppearance; appearanceCheckedAt?: number }
type Peer = { origin: string; desktopWatch?: boolean; /** Games whose open matches this page wants to hear of. */ gameWatch?: Set<LiveWatch>; /** Whether it wants to hear who is here, and what it was last told. */ company?: string; /** Of the room's owner. */ owner?: boolean; /** What it was last told about whose music can be heard along with, for a page that asked. */ songOpen?: string; /** Its song messages in the last ten seconds. */ songRate?: { from: number; count: number }; mediaBehind?: boolean; id: string; lastPose?: { sequence: number; revision: number; at: number; pose: PlayerPose }; subscribed: boolean; lastPoseAt: number; lastChatAt: number; socket: WebSocket; session?: Session; alive: boolean; revision: number; busy: boolean; checking: boolean; closed: boolean }
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }

function exact(value: unknown, keys: string[]): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) {
    fail('invalid', 'Invalid command')
  }
  return value as Record<string, any>
}
/** An empty lit room for the media screen, owned by the admin who signed in. */
export function defaultRoomDraft(roomId: string, locationId: number, ownerId: number, viewers: readonly number[]) {
  return { schemaVersion: 1, roomId, locationId, name: 'Holodeck Media', access: { ownerId, editors: [], viewers: [...viewers] },
    scene: { spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] }, environment: { background: '#1a1424', ambient: 0.7 },
      lights: [{ id: 'lamp', position: [0, 3, 1], color: '#ffe9c4', intensity: 1 }], objects: [] } }
}
function respond(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(data))
}
async function readBody(req: IncomingMessage) {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > LIMIT) { req.destroy(); fail('invalid', 'Request too large') }
    chunks.push(Buffer.from(chunk))
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { fail('invalid', 'Invalid JSON') }
}
function bearerOf(req: IncomingMessage) {
  const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization ?? '')
  if (!match || match[1]!.length > 8192) fail('forbidden', 'Authentication required')
  return match[1]!
}
function publicCode(error: unknown) {
  return error instanceof SceneError ? error.code : 'unavailable'
}
function httpStatus(error: unknown) {
  return ({ invalid: 400, forbidden: 403, conflict: 409, 'not-found': 404,
    corrupt: 503, unavailable: 503 })[publicCode(error)]
}

function exactOrigin(value: string) {
  const url = new URL(value)
  if (value !== url.origin || (url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))) {
    throw new Error('Expected exact HTTPS or loopback origins')
  }
  return value
}
/** The library listing, file and playback routes; not shared rooms, playlists or saved gallery setups. */
const mediaOnlyPath = /^\/media\/(libraries([/?]|$)|playback\/)/

export function createRoomService(options: Options) {
  const origins = new Set(options.origins.map(exactOrigin))
  const mediaOrigins = new Set((options.mediaOrigins ?? []).map(exactOrigin))
  if (!origins.size) throw new Error('At least one trusted origin is required')
  const cubeWorldRooms = new Set((options.cubeWorldRoomIds ?? []).map(roomIdentifier))
  const ticketMs = options.ticketMs ?? 60_000
  const sessionMs = options.sessionMs ?? 5 * 60_000
  const heartbeatMs = options.heartbeatMs ?? 15_000
  const avatarRefreshMs = options.avatarRefreshMs ?? 30_000
  if (![ticketMs, sessionMs, heartbeatMs, avatarRefreshMs].every(x => Number.isSafeInteger(x) && x > 0)) {
    throw new Error('Invalid time limits')
  }
  const tickets = new Map<string, Session>()
  const peers = new Set<Peer>()
  const voiceMembers = new Set<Peer>()
  const voiceRates = new Map<Peer, { since: number; count: number }>()
  const leases = new InteractionLeases()
  const sharedMedia = new SharedMediaRooms()
  const sprintRuns = new SprintRuns(options.sprintNow)
  const sprintBests = new SprintBests(options.root)
  const sprintLeaderboard = new SprintLeaderboard(options.root)
  const roomQueues = new Map<string, Promise<unknown>>()
  let closing = false
  let requests = 0
  let mediaRequests = 0, pictureRequests = 0, sheetRequests = 0
  let previewRequests = 0, plexRequests = 0
  let warmingRequests = 0
  let playbackControls = 0
  const appearanceRequests = new Set<Peer>()
  // Friends by a link (docs/invites.md). When each room's owner was last seen to go, by room.
  const desk = new GuestDesk(options.root), hostGraceMs = options.hostGraceMs ?? 120_000
  const hostLeft = new Map<string, number>()
  let guestRequests = 0
  let avatarAccountRequests = 0, messageRequests = 0, resourceCardRequests = 0, studioGalleryRequests = 0
  let tarotRequest: Promise<unknown> | undefined
  let publicCabinetRequests = 0
  let highDiveRequests = 0
  const playback = options.media ? new PlaybackSessions(options.media, options.mediaIdentity ?? options.identity, () => Date.now(), sharedPlaybackScope, options.audioConverter, options.videoStreamer, options.photoPreviews, options.depthPhotoConverter, options.depthMovieConverter) : undefined
  const playlists = options.media ? new PlaylistStore(options.root) : undefined
  const musicPreferences = options.media ? new MusicPreferenceStore(options.root) : undefined
  const mediaFavorites = options.media ? new MediaFavoriteStore(options.root) : undefined
  const bookPlaces = options.media ? new BookPlaces(options.root, options.media) : undefined
  let bookRequests = 0
  const comicPlaces = options.media ? new ComicPlaces(options.root, options.media) : undefined
  let comicRequests = 0
  // Band Stage songs (t-111), per account, whether or not private media is set up.
  const guestbooks = new Guestbooks(options.root), toyBoards = new ToyBoards(options.root)
  const bandSongs = new BandSongStore(options.root)
  const bandRigs = new BandRigStore(options.root)
  const effectProfiles = new EffectProfileStore(options.root)
  const worldSpeedTests = new SpeedResultStore(options.root, WORLD_SPEED_FOLDER, parseWorldSpeed)
  // Real drums and keys playing the Band Stage: notes pass between one account's own pages and are not kept.
  const gearRelay = new GearRelay()
  const gearSockets = new Map<WebSocket, { bearer: string; actorId: number; alive: boolean }>()
  const galleryFolderSets = options.media ? new GalleryFolderSetStore(options.root) : undefined
  const galleryConfigs = options.media ? new GalleryConfigStore(options.root) : undefined
  const gallerySpeedTests = options.media ? new SpeedResultStore(options.root) : undefined
  // Virtual PC desktop. Its own tickets and sockets: video never rides the room socket.
  type DesktopSession = { actor: Principal; bearer: string; roomId: string; role: 'owner' | 'viewer'; until: number }
  type DesktopSocket = { socket: WebSocket; alive: boolean; checking: boolean; session?: DesktopSession; conn?: DesktopConnection }
  const desktopOrigins = new Set((options.desktopOrigins ?? []).filter(value => origins.has(value)))
  const desktopGraceMs = options.desktopGraceMs ?? 45_000
  const desktopTickets = new Map<string, DesktopSession>()
  const desktopSockets = new Set<DesktopSocket>()
  let desktopOwnerMissing = 0
  const desktop = options.desktop && desktopOrigins.size
    ? new DesktopHub(options.desktop, roomId => { for (const peer of roomPeers(roomId)) if (peer.desktopWatch) send(peer, desktopNotice(peer)) },
      () => options.steam?.forgetLaunch())
    : undefined
  // Steam rides the desktop: same origins, same admin, and nothing without it.
  const steam = desktop ? options.steam : undefined
  let steamRequests = 0
  let vaultRequests = 0
  // Kind Robots games (t-045): their own tickets and sockets, like the desktop's, for any account that may sign in here.
  type GameSeat = { actorId: number; bearer: string; request: GameRequest; until: number }
  type GameSocket = { socket: WebSocket; alive: boolean; checking: boolean; refused?: number; seat?: GameSeat; conn?: GameConnection }
  const games = options.games ? new GameHub(options.games) : undefined
  const gameTickets = new Map<string, GameSeat>()
  const gameSockets = new Set<GameSocket>()
  let gameRequests = 0
  // Games among people, each run here on sockets of its own (live-games.ts) and open only to members of the room it was opened in.
  const wizHall = new WizHall(), huntHall = new HuntHall(new GameRecords<HuntDetail>(options.root, 'finders-keepers'))
  const wizRewards = options.wizRewards ? new WizRewardOutbox(options.root, options.wizRewards) : undefined
  const wizRewardWrites = new Set<Promise<void>>()
  const flushWizRewards = () => { if (!closing) void wizRewards?.flush().catch(() => console.warn('WizBattle reward outbox unavailable')) }
  const wizRewardTimer = wizRewards ? setInterval(flushWizRewards, 30_000).unref() : undefined
  if (wizRewards) {
    wizHall.onRoundReward = reward => {
      const writing = wizRewards.queue(reward).then(flushWizRewards).catch(() => console.warn('WizBattle reward could not be queued'))
      wizRewardWrites.add(writing)
      void writing.finally(() => { wizRewardWrites.delete(writing) })
    }
    flushWizRewards()
  }
  const liveDoor: LiveDoor = {
    welcome: req => !closing && !!req.headers.origin && origins.has(req.headers.origin), silent: noAnswer,
    async admit(bearer, room) {
      const guest = desk.guest(bearer)
      if (guest) {
        const check = async () => { if (!mayStay(guest)) fail('forbidden', 'The visit is over') }
        if (roomIdentifier(room) !== guest.roomId) fail('forbidden', 'Another room')
        await check()
        // `may` is about accounts. A guest is none: no board shows them the household's names, and nothing is earned for them.
        return { roomId: guest.roomId, actorId: guest.id, name: guest.name, may: () => false, check }
      }
      const roomId = roomIdentifier(room), actor = await authenticate(bearer), session: Session = { actor, bearer, roomId, until: Date.now() + sessionMs }
      let { access } = await store(session).read(roomId, actor.id)
      const name = await options.identity.playerName?.(bearer).catch(() => null) ?? null
      return { roomId, actorId: actor.id, name, may: account => !!roomRole(access, account), async check() { const checkedAt = Date.now(), db = await refresh(session); access = (await db.read(roomId, session.actor.id)).access; session.until = checkedAt + sessionMs } }
    },
  }
  const liveGames = [
    new LiveSockets({ path: '/wizbattle/live', hall: wizHall, rules: RULES, newcomer: 'Contestant', every: 8, most: 32 }, liveDoor),
    new LiveSockets({ path: '/finders-keepers/live', hall: huntHall, rules: HUNT_RULES, newcomer: 'Colleague', every: 16, most: 32 }, liveDoor),
  ]
  const liveOpen = { wiz: roomId => wizHall.cards(roomId), hunt: roomId => huntHall.cards(roomId) } satisfies Record<LiveWatch, (roomId: string) => unknown[]>
  const spreadWord = (game: LiveWatch) => (roomId: string, tables: unknown[]) => { for (const peer of roomPeers(roomId)) if (peer.gameWatch?.has(game)) send(peer, { type: game + '-open', roomId, tables }) }
  wizHall.onChange = spreadWord('wiz'); huntHall.onChange = spreadWord('hunt')
  function desktopNotice(peer: Peer): DesktopShareNotice {
    const roomId = peer.session!.roomId
    const available = !!desktop && desktopOrigins.has(peer.origin)
    return { type: 'desktop-share', roomId, available, canHost: available && peer.session!.actor.admin,
      sharing: available && desktop!.sharedWith(roomId) }
  }
  function desktopDrop(record: DesktopSocket, reason: 'denied' | 'owner-left') {
    if (record.conn) {
      if (record.conn.role === 'owner' && reason === 'owner-left') desktop?.endOwner('owner-left')
      else { desktop?.leave(record.conn); record.conn.send({ type: 'desktop-ended', reason }) }
    }
    record.conn = undefined
    record.socket.close(1008, 'Desktop session ended')
  }

  function store(session: Session) {
    return new SceneStore(options.root, (actor, ref) =>
      actor === session.actor.id ? options.identity.authorize(session.bearer, ref) : Promise.resolve(false))
  }
  async function authenticate(bearer: string) {
    const actor = await options.identity.identify(bearer)
    if (!actor) fail('forbidden', 'Authentication required')
    return actor!
  }
  async function refresh(session: Session) {
    // Whatever asks here acts for an account. A guest has none, so all of it is closed to them.
    if (session.guest) fail('forbidden', 'Not for guests')
    if (Date.now() >= session.until) fail('forbidden', 'Session expired')
    const actor = await authenticate(session.bearer)
    if (actor.id !== session.actor.id) fail('forbidden', 'Identity changed')
    session.actor = actor
    return store(session)
  }
  async function readAppearance(bearer: string): Promise<PlayerAppearance | undefined> {
    try {
      const value = await options.identity.playerAppearance?.(bearer)
      return value ? parsePlayerAppearance(value) : undefined
    } catch { return undefined }
  }
  // Profile lookup starts only after a successful room authorization check.
  // It never holds the room mutation queue or grants access. Limit concurrency
  // and cadence; late responses cannot change a replaced or closed session.
  function maybeRefreshAppearance(peer: Peer, session: Session) {
    const now = Date.now()
    if (!options.identity.playerAppearance || !peer.subscribed || peer.closed ||
        peer.session !== session || session.until <= now || appearanceRequests.has(peer) ||
        appearanceRequests.size >= 4 || now - (session.appearanceCheckedAt ?? 0) < avatarRefreshMs) return
    session.appearanceCheckedAt = now
    appearanceRequests.add(peer)
    void readAppearance(session.bearer).then(appearance => {
      if (!closing && !peer.closed && peer.session === session && session.until > Date.now())
        session.appearance = appearance
    }).finally(() => appearanceRequests.delete(peer))
  }
  // Preview tickets are pinned to a single immutable saved layout and native
  // room revision. Never convert them into native room membership.
  async function previewFrame(session: Session, db: SceneStore) {
    const selected = session.preview!
    const current = await db.read(session.roomId, session.actor.id)
    if (current.revision !== selected.baseRoomRevision) fail('conflict', 'Preview room revision changed')
    const record = await db.readManifestation(session.roomId, session.actor.id, selected.id, selected.revision)
    if ((await db.read(session.roomId, session.actor.id)).revision !== current.revision) fail('conflict', 'Preview room revision changed')
    await refresh(session)
    return { type: 'manifestation-preview-snapshot', instanceId: selected.instanceId,
      roomRevision: current.revision, manifestation: record.manifestation }
  }
  function serialize<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const previous = roomQueues.get(roomId) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(fn)
    roomQueues.set(roomId, next)
    void next.finally(() => {
      if (roomQueues.get(roomId) === next) roomQueues.delete(roomId)
    }).catch(() => {})
    return next
  }
  function send(peer: Peer, message: unknown) {
    if (peer.closed || peer.socket.readyState !== WebSocket.OPEN) return
    if (peer.socket.bufferedAmount > LIMIT * 2) { peer.socket.terminate(); return }
    peer.socket.send(JSON.stringify(message))
  }
  /** Somebody's page has gone, or is about to: called while it still has its session. */
  function parting(peer: Peer) {
    const roomId = peer.session?.roomId
    if (!roomId || peer.session!.preview) return
    if (peer.owner) hostLeft.set(roomId, Date.now())
    if (peer.session!.guest) desk.seen(peer.session!.guest)
    setImmediate(() => tellCompany(roomId))
  }
  function drop(peer: Peer) {
    parting(peer)
    voiceLeave(peer)
    voiceRates.delete(peer)
    mediaDisconnect(peer)
    songLeave(peer)
    leases.removeHolder(peer.id)
    peer.closed = true
    peer.session = undefined
    peers.delete(peer)
    peer.socket.close(1008, 'Session ended')
  }
  function snapshot(peer: Peer, value: Snapshot, type: 'snapshot' | 'revision', force = false) {
    if (!force && value.revision <= peer.revision) return
    if (peer.revision !== value.revision) peer.lastPose = undefined
    peer.revision = value.revision
    send(peer, { type, snapshot: value })
  }
  async function distribute(roomId: string) {
    // Never forward the editor's authorized snapshot to another user blindly.
    await Promise.all(roomPeers(roomId).map(async peer => {
      try {
        const session = peer.session!
        if (session.guest) { const scene = await guestScene(roomId); if (scene) snapshot(peer, scene, 'revision'); return }
        const db = await refresh(session)
        const latest = await db.read(roomId, session.actor.id)
        snapshot(peer, latest, 'revision')
      } catch (error) {
        // Without an answer from Kind Robots the new scene is not sent; the
        // next heartbeat that passes brings it. A refusal drops the peer.
        if (!noAnswer(error)) drop(peer)
      }
    }))
  }
  type MediaRoom = NonNullable<ReturnType<SharedMediaRooms['get']>>
  function roomPeers(roomId: string) {
    return [...peers].filter(peer => !peer.closed && peer.session?.roomId === roomId && !peer.session.preview)
  }
  // --- Friends who came by a link (docs/invites.md) ---------------------------------
  const ownersIn = (roomId: string) => roomPeers(roomId).filter(peer => peer.owner && !peer.session!.guest)
  /** Guests are company for the owner: they are let in while the owner is here, and for a moment after a line has dropped. */
  const hostHere = (roomId: string) => ownersIn(roomId).length > 0 || Date.now() - (hostLeft.get(roomId) ?? -Infinity) < hostGraceMs
  const mayStay = (guest: Guest) => desk.knows(guest) && hostHere(guest.roomId)
  /** The room as a guest sees it, read with the sign-in of its owner: without the list of who else may come here. */
  async function guestScene(roomId: string): Promise<Snapshot | undefined> {
    for (const { session } of ownersIn(roomId)) {
      try {
        const scene = await (await refresh(session!)).read(roomId, session!.actor.id)
        if (scene.access.ownerId === session!.actor.id) return { ...scene, access: { ownerId: scene.access.ownerId, editors: [], viewers: [] } }
      } catch { /* another of the owner's pages, or none for now */ }
    }
    return undefined
  }
  /** Who is in the room, to every page that asked, whenever that is not what it was told last. */
  function tellCompany(roomId: string) {
    const here = roomPeers(roomId), asked = here.filter(peer => peer.company !== undefined)
    if (closing || !asked.length) return
    const people = new Map<number, RoomPerson>()
    for (const { session } of here) people.set(session!.actor.id, { id: session!.actor.id, name: nameOf(session!), guest: !!session!.guest })
    const tell = (peer: Peer, invite?: Company['invite']) => {
      if (peer.closed || peer.session?.roomId !== roomId) return
      const message: Company = { type: 'company', roomId, people: [...people.values()], ...peer.owner ? { invite: invite ?? null } : {} }, text = JSON.stringify(message)
      if (peer.company !== text) { peer.company = text; send(peer, message) }
    }
    for (const peer of asked) if (!peer.owner) tell(peer)
    const owner = asked.find(peer => peer.owner)
    if (owner) void desk.link(roomId, owner.session!.actor.id).then(link => { for (const peer of asked) if (peer.owner) tell(peer, link && { code: link.code, until: link.until }) }, () => { /* told with the next change */ })
  }
  /** What the owner does about guests. */
  async function companyCommand(peer: Peer, session: Session, current: Snapshot, message: unknown) {
    const { roomId } = session
    let command: ReturnType<typeof parseCompanyCommand>
    try { command = parseCompanyCommand(message) } catch { return fail('invalid', 'Invalid company command') }
    if (roomRole(current.access, session.actor.id) !== 'owner') fail('forbidden', 'Only the room owner invites')
    peer.owner = true
    if (command.type === 'invite-make') await desk.make(roomId, session.actor.id, session.name ?? 'A friend')
    else if (command.type === 'invite-end') await desk.end(roomId)
    else {
      await desk.remove(roomId, command.id)
      for (const other of roomPeers(roomId)) if (other.session!.guest && !desk.knows(other.session!.guest)) drop(other)
      for (const game of liveGames) game.recheck()
    }
    tellCompany(roomId)
  }
  /** Everything a guest's page may ask of the room; the rest is refused. Where they are and what is open to play do not come this way. */
  async function guestCommand(peer: Peer, session: Session, message: any) {
    if (!mayStay(session.guest!)) { drop(peer); return }
    if (message?.type === 'chat-send') { await say(peer, session, message); return }
    if (message?.type !== 'sync') fail('forbidden', 'Not for guests')
    exact(message, ['type'])
    const scene = await guestScene(session.roomId)
    if (scene) snapshot(peer, scene, 'snapshot', true)
  }
  /** Whether somebody may still be told what is said in the room. */
  async function listens(session: Session) {
    if (session.guest) { if (!mayStay(session.guest)) fail('forbidden', 'The visit is over'); return }
    await (await refresh(session)).read(session.roomId, session.actor.id)
  }
  async function say(peer: Peer, session: Session, message: unknown) {
    let command: ReturnType<typeof parseChatSend>
    try { command = parseChatSend(message) } catch { return fail('invalid', 'Invalid chat message') }
    const now = Date.now()
    if (now - peer.lastChatAt < 1000) fail('conflict', 'Chat rate limit')
    peer.lastChatAt = now
    const frame = { type: 'chat', roomId: session.roomId, id: randomBytes(16).toString('hex'),
      senderId: session.actor.id, peerId: peer.id, sentAt: now, text: command.text }
    // Revalidate every recipient before sending private text. No disk,
    // public Chat API, history replay, or client-chosen routing.
    await Promise.all(roomPeers(session.roomId).filter(p => p !== peer).map(async recipient => {
      try {
        const membership = recipient.session!
        await listens(membership)
        if (recipient.session === membership) send(recipient, frame)
      } catch { drop(recipient) }
    }))
    if (peer.session === session) {
      send(peer, frame)
      send(peer, { type: 'chat-ack', nonce: command.nonce })
    }
  }
  /** `/rooms/guest`: whose link this is, and in by it. No account, so a code is all there is to go by. */
  async function guestDoor(body: any): Promise<{ status: number; data: unknown }> {
    const command = body?.action === 'enter' ? exact(body, ['action', 'code', 'name', 'page']) : exact(body, ['action', 'code'])
    if (command.action !== 'look' && command.action !== 'enter') fail('invalid', 'Unknown guest action')
    const link = await desk.find(command.code)
    if (link === 'busy') return { status: 503, data: { error: 'busy' } }
    if (!link) return { status: 404, data: { error: 'not-found' } }
    const here = hostHere(link.roomId), at = { host: link.name, here }
    if (command.action === 'look') return { status: 200, data: at }
    const name = guestName(command.name)
    if (!name || typeof command.page !== 'string' || !/^[a-zA-Z0-9-]{16,64}$/.test(command.page)) return fail('invalid', 'Invalid guest')
    if (!here) return { status: 200, data: at }
    const guest = desk.enter(link, name, command.page)
    return guest ? { status: 200, data: { ...at, roomId: guest.roomId, key: guest.key, name: guest.name } } : { status: 409, data: { error: 'full' } }
  }
  function voicePeers(roomId: string) {
    return roomPeers(roomId).filter(peer => voiceMembers.has(peer) &&
      peer.session!.until > Date.now() && peer.socket.readyState === WebSocket.OPEN)
  }
  function voiceLeave(peer: Peer) {
    const wasMember = voiceMembers.delete(peer)
    if (peer.closed || !peer.session) voiceRates.delete(peer)
    const roomId = peer.session?.roomId
    if (!wasMember || !roomId) return
    // Departure only reveals the already-known identity of an opted-in peer.
    for (const recipient of voicePeers(roomId)) send(recipient, { type: 'voice-left', roomId, peerId: peer.id })
  }
  async function voiceAuthorized(peer: Peer, roomId: string) {
    const session = peer.session
    if (!session || peer.closed || session.roomId !== roomId || !voiceMembers.has(peer)) return false
    try {
      const db = await refresh(session)
      await db.read(roomId, session.actor.id)
      return peer.session === session && !peer.closed && voiceMembers.has(peer)
    } catch (error) {
      if (noAnswer(error)) throw error
      drop(peer)
      return false
    }
  }
  async function voiceCommand(peer: Peer, session: Session, command: VoiceCommand) {
    const roomId = session.roomId
    if (command.type === 'voice-leave') {
      voiceLeave(peer)
      send(peer, { type: 'voice-left', roomId, peerId: peer.id })
      return
    }
    const now = Date.now()
    let rate = voiceRates.get(peer)
    if (!rate || now - rate.since >= 10_000) {
      rate = { since: now, count: 0 }
      voiceRates.set(peer, rate)
    }
    if (++rate.count > 16) return fail('conflict', 'Voice rate limit')
    if (command.type === 'voice-join') {
      if (!voiceMembers.has(peer) && voicePeers(roomId).length >= MAX_VOICE_PEERS)
        return fail('conflict', 'Voice room full')
      if (peer.closed || peer.session !== session) return
      const joined = voiceMembers.has(peer)
      voiceMembers.add(peer)
      const members: Peer[] = []
      try {
        for (const member of voicePeers(roomId)) {
          if (await voiceAuthorized(member, roomId)) members.push(member)
        }
      } catch (error) {
        // No roster is sent without an answer for everyone on it.
        if (!joined) voiceMembers.delete(peer)
        throw error
      }
      const live = members.filter(member => !member.closed && voiceMembers.has(member))
      for (const member of live) send(member, { type: 'voice-roster', roomId, self: member.id,
        peers: live.filter(other => other !== member).map(other => other.id) })
      return
    }
    if (!voiceMembers.has(peer)) return fail('forbidden', 'Opt in to room voice first')
    const recipient = voicePeers(roomId).find(other => other.id === command.to && other !== peer)
    if (!recipient || !await voiceAuthorized(recipient, roomId) || !voiceMembers.has(peer) || peer.closed)
      return fail('forbidden', 'Voice recipient unavailable')
    // One deterministic offerer per pair; no unsolicited offers across rooms.
    if ((command.signal.kind === 'offer' && peer.id >= recipient.id) ||
        (command.signal.kind === 'answer' && peer.id <= recipient.id))
      return fail('invalid', 'Invalid voice negotiation direction')
    send(recipient, { type: 'voice-signal', roomId, from: peer.id, signal: command.signal })
  }
  type PresentationChannel = 'watch' | 'listen'
  type Presentation = { stamp: object | string; source: { libraryId: string; itemId: string }; kind: 'audio' | 'image' | 'video'; host: Peer; revision: number; playing: boolean; position: number; at: number }
  type GuestOffer = { handle: string; stamp: Presentation['stamp']; hostId: string; revision: number }
  const guestOffers = new WeakMap<Peer, Partial<Record<PresentationChannel, GuestOffer>>>()
  const presentationChannels = ['watch', 'listen'] as const
  function presentation(roomId: string, channel: PresentationChannel): Presentation | undefined {
    const media = channel === 'watch' ? sharedMedia.get(roomId) : undefined
    const song = channel === 'listen' ? songs.of(roomId) : undefined
    const state = media?.state ?? song
    if (!state || !options.media?.allowsRoomPresentation(state.item.libraryId)) return
    const host = roomPeers(roomId).find(peer => peer.id === (media?.state.hostPeerId ?? song?.host))
    if (!host || !host.session || host.session.guest || host.session.until <= Date.now()) return
    return { stamp: media?.version ?? song!.id + ':' + song!.turn, source: state.item, kind: media?.state.kind ?? 'audio',
      host, revision: state.revision, playing: state.playing, position: state.position, at: state.at }
  }
  function publishGuestPresentation(peer: Peer) {
    const session = peer.session
    if (!session?.guest || peer.closed || !mayStay(session.guest)) return
    const offers = guestOffers.get(peer) ?? {}
    guestOffers.set(peer, offers)
    for (const channel of presentationChannels) {
      const current = presentation(session.roomId, channel), old = offers[channel]
      if (!current) {
        if (old) { delete offers[channel]; send(peer, { type: 'guest-presentation', channel, state: null }) }
        continue
      }
      if (old && old.stamp === current.stamp && old.hostId === current.host.id && old.revision === current.revision) continue
      const handle = old?.stamp === current.stamp && old.hostId === current.host.id ? old.handle : randomBytes(16).toString('hex')
      offers[channel] = { handle, stamp: current.stamp, hostId: current.host.id, revision: current.revision }
      const { kind, revision, playing } = current, at = Date.now()
      const position = Math.min(86400, current.position + (playing ? Math.max(0, at - current.at) / 1000 : 0))
      send(peer, { type: 'guest-presentation', channel, state: { handle, kind, revision, playing, position, at } })
    }
  }
  function publishGuestRoom(roomId: string) {
    for (const peer of roomPeers(roomId)) if (peer.session?.guest) publishGuestPresentation(peer)
  }
  async function guestPlaybackScope(handle: string, bearer: string, origin: string) {
    const guest = desk.guest(bearer)
    if (!guest || !mayStay(guest)) return
    for (const peer of roomPeers(guest.roomId)) {
      const session = peer.session, offers = guestOffers.get(peer)
      if (peer.origin !== origin || session?.bearer !== bearer || session.guest !== guest || !offers) continue
      for (const channel of presentationChannels) {
        const offered = offers[channel], current = presentation(guest.roomId, channel)
        if (!offered || offered.handle !== handle || !current || current.host.id !== offered.hostId || current.stamp !== offered.stamp) continue
        const hostSession = current.host.session!
        const valid = () => {
          const latest = presentation(guest.roomId, channel)
          return !peer.closed && peer.session === session && session.until > Date.now() && mayStay(guest) &&
            current.host.session === hostSession && latest?.host === current.host && latest.stamp === current.stamp &&
            guestOffers.get(peer)?.[channel]?.handle === handle
        }
        const authorize = async () => {
          if (!valid()) return false
          try {
            const db = await refresh(hostSession)
            const role = roomRole((await db.read(guest.roomId, hostSession.actor.id)).access, hostSession.actor.id)
            return valid() && (role === 'owner' || role === 'editor')
          } catch { return false }
        }
        if (!await authorize()) return
        const source = await options.media!.readRange(hostSession.bearer, current.source.libraryId, current.source.itemId, 'bytes=0-0', hostSession.actor.id)
        if (!valid() || source.mime.split('/')[0] !== current.kind) return
        if (channel === 'watch' && sharedMedia.get(guest.roomId)?.version.version !== source.version) return
        return { ...current.source, version: source.version, valid, authorize,
          recipient: peer.id + ':' + channel, sourceBearer: hostSession.bearer, sourceActorId: hostSession.actor.id }
      }
    }
  }
  function mediaEnd(roomId: string, media: MediaRoom) {
    sharedMedia.remove(roomId, media)
    publishGuestRoom(roomId)
    for (const peer of roomPeers(roomId)) {
      if (media.members.has(peer.id) || media.invited.has(peer.id)) send(peer, { type: 'media-ended', sessionId: media.state.sessionId })
    }
  }
  function mediaDisconnect(peer: Peer) {
    const roomId = peer.session?.roomId
    if (!roomId || peer.session?.preview) return
    const media = sharedMedia.get(roomId)
    if (!media) return
    if (media.state.hostPeerId === peer.id) mediaEnd(roomId, media)
    else sharedMedia.leave(media, peer.id)
  }
  async function mediaAuthorized(peer: Peer, media: MediaRoom, host = false) {
    const session = peer.session
    if (!session || peer.closed || session.roomId !== media.state.roomId || !options.media)
      return false
    try {
      const db = await refresh(session)
      const snapshot = await db.read(session.roomId, session.actor.id)
      const role = roomRole(snapshot.access, session.actor.id)
      if (host && role !== 'owner' && role !== 'editor') return false
      const item = media.state.item
      if (!options.media.allowsRoomPresentation(item.libraryId)) return false
      const result = await options.media.readRange(session.bearer, item.libraryId, item.itemId,
        'bytes=0-0', session.actor.id)
      return peer.session === session && !peer.closed && result.version === media.version.version &&
        result.mime === media.version.mime && result.size === media.version.size &&
        sharedMedia.get(session.roomId) === media
    } catch (error) {
      // No answer is not a refusal: callers grant nothing on it, and end nothing.
      if (noAnswer(error)) throw error
      return false
    }
  }
  async function sharedPlaybackScope(sessionId: string, peerId: string, actorId: number,
      bearer: string): Promise<SharedPlaybackScope | undefined> {
    const peer = [...peers].find(row => row.id === peerId && !row.closed)
    const session = peer?.session
    if (!peer || !session || session.actor.id !== actorId || session.bearer !== bearer) return
    const media = sharedMedia.get(session.roomId)
    if (!media || media.state.sessionId !== sessionId || !media.members.has(peerId)) return
    const membership = media.membership.get(peerId)
    if (!membership) return
    // A grant covers only the photo or video shown when it was issued: a
    // slideshow step ends every grant for the previous photo.
    const { libraryId, itemId } = media.state.item
    const version = media.version.version
    const valid = () => !peer.closed && peer.session === session && session.until > Date.now() &&
      sharedMedia.get(session.roomId) === media && media.members.has(peerId) &&
      media.membership.get(peerId) === membership &&
      media.state.sessionId === sessionId && media.state.item.libraryId === libraryId &&
      media.state.item.itemId === itemId && media.version.version === version
    const authorize = async () => valid() && await mediaAuthorized(peer, media) && valid()
    if (!await authorize()) return
    return { ...media.state.item, version: media.version.version, valid, authorize }
  }
  async function mediaHost(roomId: string, media: MediaRoom) {
    const host = roomPeers(roomId).find(p => p.id === media.state.hostPeerId)
    if (host && await mediaAuthorized(host, media, true)) return true
    mediaEnd(roomId, media)
    return false
  }
  const unanswered = (error: unknown): undefined => { if (!noAnswer(error)) throw error; return undefined }
  async function mediaInvitation(peer: Peer, media: MediaRoom) {
    if (await mediaAuthorized(peer, media).catch(unanswered) && !media.members.has(peer.id)) {
      media.invited.add(peer.id)
      send(peer, { type: 'media-invite', sessionId: media.state.sessionId })
    }
  }
  async function mediaPublish(roomId: string, media: MediaRoom) {
    // Serialized room changes; revalidate each opted-in recipient before every
    // state delivery. Invitations intentionally contain no item metadata.
    if (await mediaHost(roomId, media).catch(unanswered) === false) return
    for (const peer of roomPeers(roomId)) {
      if (!media.members.has(peer.id)) continue
      const allowed = await mediaAuthorized(peer, media).catch(unanswered)
      // Not sent without an answer; the next heartbeat that passes catches up.
      peer.mediaBehind = allowed === undefined
      if (allowed) send(peer, media.state)
      else if (allowed === false) {
        sharedMedia.leave(media, peer.id)
        send(peer, { type: 'media-ended', sessionId: media.state.sessionId })
        if (peer.id === media.state.hostPeerId) { mediaEnd(roomId, media); return }
      }
    }
    publishGuestRoom(roomId)
  }
  // --- One person's music for the room (docs/visiting-together.md) --------------------
  const songs = new Songs()
  /** The last question under way for somebody; an earlier one's answer is thrown away. */
  const songAsked = new WeakMap<Peer, object>()
  const nameOf = ({ guest, name, actor }: Session) => guest?.name ?? name ?? 'Member ' + actor.id
  /** What somebody may open of these, by their own sign-in and as the library names it. Undefined while Kind Robots does not answer. */
  async function songTracks({ bearer, actor, guest }: Session, refs: readonly SongRef[]): Promise<SongTrack[] | undefined> {
    if (guest || !options.media) return []
    const found: SongTrack[] = [], words = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 300) : undefined
    try {
      await options.media.authorizedPlaylistTracks(bearer, actor.id,
        refs.filter(ref => options.media!.allowsRoomPresentation(ref.libraryId)), (ref, item) => {
        const { title, artist, album } = (item.metadata ?? {}) as Record<string, unknown>
        found.push({ libraryId: ref.libraryId, itemId: ref.itemId, name: item.name.slice(0, 1000), ...words(title) && { title: words(title) }, ...words(artist) && { artist: words(artist) }, ...words(album) && { album: words(album) } })
      })
      return found
    } catch (error) { return noAnswer(error) ? undefined : [] }
  }
  const songPeer = (song: Song, id: string) => roomPeers(song.roomId).find(peer => peer.id === id)
  function tellSong(song: Song) {
    for (const id of song.listeners.keys()) { const peer = songPeer(song, id); if (peer && !songAsked.has(peer)) send(peer, songs.view(song, id, Date.now())) }
  }
  /** Ask what a listener may open, and tell them. Whoever could open it already is told of a change at once and not only then. */
  async function songAsk(song: Song, peer: Peer, quiet = false) {
    const session = peer.session, listener = song.listeners.get(peer.id), asked = {}
    if (!session || !listener) return
    songAsked.set(peer, asked)
    const heard = songs.hears(song, peer.id), tracks = await songTracks(session, song.next ? [song.item, song.next] : [song.item])
    if (songAsked.get(peer) !== asked) return
    songAsked.delete(peer)
    if (peer.closed || peer.session !== session || songs.of(song.roomId) !== song || song.listeners.get(peer.id) !== listener) return
    if (tracks) songs.opened(song, peer.id, tracks)
    // Somebody who hears it now, or no longer, can change who draws the lots.
    if (songs.hears(song, peer.id) !== heard) tellSong(song)
    else if (!quiet) send(peer, songs.view(song, peer.id, Date.now()))
  }
  /** Whether there is music to listen along to, to a page that asked, when that is news. */
  async function songOpen(peer: Peer) {
    const session = peer.session
    if (!session || peer.songOpen === undefined) return
    const { roomId } = session, held = songs.of(roomId), turn = held?.turn
    const song = held && options.media?.allowsRoomPresentation(held.item.libraryId) ? held : undefined
    let may: SongMay = 'account'
    if (song && !session.guest) may = songs.hears(song, peer.id) || (await songTracks(session, [song.item]))?.length ? 'yes' : 'track'
    if (peer.closed || peer.session !== session || songs.of(roomId) !== held || held?.turn !== turn) return
    const message = { type: 'song-open', roomId, open: song ? { id: song.id, by: song.by, mine: song.host === peer.id, may } : null }, text = JSON.stringify(message)
    if (peer.songOpen !== text) { peer.songOpen = text; send(peer, message) }
  }
  const songOpens = (roomId: string) => { publishGuestRoom(roomId); for (const peer of roomPeers(roomId)) void songOpen(peer) }
  function songLeave(peer: Peer) {
    const roomId = peer.session?.roomId, song = roomId ? songs.of(roomId) : undefined
    if (!song?.listeners.has(peer.id)) return
    const others = [...song.listeners.keys()]
    songAsked.delete(peer)
    if (!songs.leave(song, peer.id)) { tellSong(song); return }
    for (const id of others) if (id !== peer.id) { const other = songPeer(song, id); if (other) send(other, { type: 'song-left' }) }
    songOpens(song.roomId)
  }
  /** Beside the room's own commands, which wait for one another and for Kind Robots: this has to be quick. The heartbeat asks who may still be here, and every track is asked for by itself. */
  function songCommand(peer: Peer, session: Session, message: unknown) {
    const now = Date.now(), rate = peer.songRate && now - peer.songRate.from < 10_000 ? peer.songRate : peer.songRate = { from: now, count: 0 }
    if (closing || now >= session.until || ++rate.count > 100) return
    const command = parseSongCommand(message), { roomId } = session, song = songs.of(roomId), { type } = command
    if (type === 'song-clock') { send(peer, { type, nonce: command.nonce, at: now }); return }
    if (type === 'song-watch') { if (peer.songOpen === undefined) { peer.songOpen = ''; void songOpen(peer) } return }
    // Music is for accounts: a guest hears of it, and that is all.
    if (session.guest || !options.media) return fail('forbidden', 'Music needs an account')
    if (command.type === 'song-share' || command.type === 'song-set') {
      if (!options.media.allowsRoomPresentation(command.item.libraryId)) {
        // A host can switch to private playback without handing the new source
        // or its metadata to anyone, including other logins of the same owner.
        if (song?.host === peer.id) songLeave(peer)
        return fail('forbidden', 'This source cannot be presented to the room')
      }
      if (command.next && !options.media.allowsRoomPresentation(command.next.libraryId)) command.next = null
    }
    if (type === 'song-share') {
      const before = song?.turn, shared = songs.share(roomId, peer.id, nameOf(session), command, now)
      if (!shared) return fail('conflict', 'Somebody else is playing for the room')
      if (shared !== song || shared.turn !== before) songOpens(roomId)
      else publishGuestRoom(roomId)
      for (const id of shared.listeners.keys()) { const other = songPeer(shared, id); if (other) void songAsk(shared, other) }
      return
    }
    if (type === 'song-leave') { songLeave(peer); return }
    if (!song) { send(peer, { type: 'song-left' }); return }
    if (type === 'song-join') {
      if (!songs.join(song, peer.id, command.world, now)) return fail('unavailable', 'Too many listeners')
      void songAsk(song, peer).then(() => tellSong(song))
      return
    }
    if (!song.listeners.has(peer.id)) { send(peer, { type: 'song-left' }); return }
    if (type === 'song-set') {
      if (song.host !== peer.id) return fail('forbidden', 'It is not your music')
      const { turn } = song, asks = songs.set(song, command, now)
      if (song.turn !== turn) songOpens(roomId)
      else publishGuestRoom(roomId)
      for (const id of song.listeners.keys()) {
        const other = songPeer(song, id)
        if (!other) continue
        if (!songAsked.has(other) && songs.hears(song, id)) send(other, songs.view(song, id, now))
        if (asks) void songAsk(song, other)
      }
    } else if (type === 'song-world') { if (songs.travel(song, peer.id, command.world, now)) tellSong(song) }
    else if (type === 'song-move') { if (songs.section(song, peer.id, command.turn, command.at, now)) tellSong(song) }
    else if (type === 'song-wonder') { if (songs.wonder(song, peer.id, command, now)) tellSong(song) }
    else {
      const world = song.listeners.get(peer.id)!.world, keeper = songs.hears(song, peer.id) ? songs.keeper(song, world) : null, other = keeper && songPeer(song, keeper)
      if (other) send(other, { type: 'song-call' })
    }
  }
  async function mediaCommand(peer: Peer, session: Session, current: Snapshot, cmd: MediaCommand) {
    if (!options.media) return fail('unavailable', 'Shared media disabled')
    const roomId = session.roomId
    if (cmd.type === 'media-clock') {
      send(peer, { type: 'media-clock', nonce: cmd.nonce, at: Date.now() })
      return
    }
    if (cmd.type === 'media-create') {
      const role = roomRole(current.access, session.actor.id)
      if (role !== 'owner' && role !== 'editor') return fail('forbidden', 'Media host must be a room editor')
      if (sharedMedia.get(roomId)) return fail('conflict', 'A room media session already exists')
      if (!options.media.allowsRoomPresentation(cmd.item.libraryId)) return fail('forbidden', 'Media unavailable')
      let result
      try { result = await options.media.readRange(session.bearer, cmd.item.libraryId, cmd.item.itemId,
        'bytes=0-0', session.actor.id) }
      catch { return fail('forbidden', 'Media unavailable') }
      if (peer.closed || peer.session !== session) return
      const media = sharedMedia.create(roomId, peer.id, cmd.item,
        { version: result.version, mime: result.mime, size: result.size }, Date.now())
      await mediaPublish(roomId, media)
      for (const recipient of roomPeers(roomId)) {
        if (recipient !== peer) await mediaInvitation(recipient, media)
      }
      return
    }
    const media = sharedMedia.require(roomId, cmd.sessionId)
    if (!await mediaHost(roomId, media)) return fail('not-found', 'Media host unavailable')
    if (cmd.type === 'media-leave') {
      if (media.state.hostPeerId === peer.id) mediaEnd(roomId, media)
      else {
        sharedMedia.leave(media, peer.id)
        send(peer, { type: 'media-ended', sessionId: media.state.sessionId })
      }
      return
    }
    if (!await mediaAuthorized(peer, media)) {
      sharedMedia.leave(media, peer.id)
      send(peer, { type: 'media-ended', sessionId: media.state.sessionId })
      return fail('forbidden', 'Media unavailable')
    }
    if (cmd.type === 'media-join') {
      sharedMedia.join(media, peer.id)
      send(peer, media.state)
      return
    }
    if (!media.members.has(peer.id)) return fail('forbidden', 'Opt in to room media first')
    if (cmd.type === 'media-sync') {
      send(peer, media.state)
      // Only the current host gets a bounded, freshly authorized transfer
      // roster, and only on explicit sync. No directory/path/credential data.
      if (media.state.hostPeerId === peer.id) {
        const candidates = []
        for (const target of roomPeers(roomId)) {
          if (target === peer || !media.members.has(target.id)) continue
          if (await mediaAuthorized(target, media, true) && target.session &&
              media.members.has(target.id) && !target.closed) {
            candidates.push({ peerId: target.id, userId: target.session.actor.id })
          }
        }
        if (sharedMedia.get(roomId) === media && media.state.hostPeerId === peer.id &&
            await mediaAuthorized(peer, media, true)) {
          send(peer, { type: 'media-transfer-options', roomId, sessionId: media.state.sessionId,
            revision: media.state.revision, options: candidates.filter(candidate =>
              media.members.has(candidate.peerId)).slice(0, 127) })
        }
      }
      return
    }
    if (cmd.type !== 'media-control') return fail('invalid', 'Invalid media command')
    if (media.state.hostPeerId !== peer.id) return fail('forbidden', 'Only the media host controls playback')
    if (cmd.action === 'transfer') {
      const target = roomPeers(roomId).find(p => p.id === cmd.peerId)
      if (!target || !media.members.has(target.id) || !await mediaAuthorized(target, media, true))
        return fail('forbidden', 'Transfer requires an authorized opted-in editor')
    }
    if (cmd.action === 'show') {
      if (media.state.kind !== 'image') return fail('invalid', 'Only photo sessions change photos')
      if (!options.media.allowsRoomPresentation(cmd.item.libraryId)) return fail('forbidden', 'Media unavailable')
      let result
      try { result = await options.media.readRange(session.bearer, cmd.item.libraryId, cmd.item.itemId,
        'bytes=0-0', session.actor.id) }
      catch { return fail('forbidden', 'Media unavailable') }
      if (peer.closed || peer.session !== session || sharedMedia.get(roomId) !== media) return
      sharedMedia.show(media, peer.id, cmd, { version: result.version, mime: result.mime, size: result.size }, Date.now())
      // Revalidates every member against the new photo; anyone without access
      // to it leaves the session rather than keeping the previous photo.
      await mediaPublish(roomId, media)
      return
    }
    if (!sharedMedia.control(media, peer.id, cmd, Date.now())) mediaEnd(roomId, media)
    else await mediaPublish(roomId, media)
  }
  function expireTickets() {
    for (const [token, s] of tickets) if (s.until <= Date.now()) tickets.delete(token)
    for (const [token, s] of desktopTickets) if (s.until <= Date.now()) desktopTickets.delete(token)
    for (const [token, s] of gameTickets) if (s.until <= Date.now()) gameTickets.delete(token)
  }
  async function handler(req: IncomingMessage, res: ServerResponse) {
    const url = req.url ?? ''
    const origin = req.headers.origin
    if (req.method === 'GET' && url === '/health') {
      respond(res, closing ? 503 : 200, { ok: !closing, protocol: 1 })
      return
    }
    const visualPrefix = '/games/arcade-cabinet/visual/'
    if (url.startsWith(visualPrefix) && !closing) {
      const part = parseCabinetVisual(url.slice(visualPrefix.length))
      if (!part || !options.publicCabinet) { respond(res, 404, { error: 'unavailable' }); return }
      if (origin && !origins.has(origin)) { respond(res, 403, { error: 'forbidden' }); return }
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      if (req.method !== 'GET') { respond(res, 405, { error: 'invalid' }); return }
      if (publicCabinetRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      publicCabinetRequests++
      try {
        const { bytes, contentType } = await options.publicCabinet(part)
        res.writeHead(200, {
          'Cache-Control': 'public, max-age=600', 'Content-Type': contentType,
          'Content-Length': bytes.byteLength, 'X-Content-Type-Options': 'nosniff',
        })
        res.end(bytes)
      } catch (error) {
        if (!res.destroyed && !res.headersSent)
          respond(res, error instanceof CabinetUnavailable ? error.status : 502, { error: 'unavailable' })
      } finally { publicCabinetRequests-- }
      return
    }
    if (!origin || !(origins.has(origin) || (options.media && mediaOrigins.has(origin) && mediaOnlyPath.test(url)))) {
      respond(res, 403, { error: 'forbidden' }); return
    }
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    if (url === PUBLIC_TAROT_PATH && !closing) {
      res.setHeader('Cache-Control', 'private, no-store')
      if (req.method !== 'GET') { respond(res, 405, { error: 'invalid' }); return }
      if (!options.tarotReader) { respond(res, 404, { error: 'unavailable' }); return }
      try {
        tarotRequest ??= options.tarotReader().finally(() => { tarotRequest=undefined })
        respond(res, 200, { decks: publicTarotDecks(await tarotRequest) })
      } catch { respond(res, 503, { error: 'unavailable' }) }
      return
    }
    if (options.media && url.startsWith('/media/')) res.setHeader('Access-Control-Allow-Credentials', 'true')
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', options.media ? 'GET, HEAD, POST, OPTIONS' : 'POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', options.media ? 'Authorization, Content-Type, Range' : 'Authorization, Content-Type')
      // Asked once in ten minutes, not before every picture and page.
      res.setHeader('Access-Control-Max-Age', '600')
      res.writeHead(204); res.end(); return
    }
    if (url.startsWith(HIGH_DIVE_ASSET_PREFIX) && !closing) {
      const id = highDiveAssetId(url.slice(HIGH_DIVE_ASSET_PREFIX.length))
      if (!id || !options.highDiveAssets) { respond(res, 404, { error: 'unavailable' }); return }
      if (req.method !== 'GET') { respond(res, 405, { error: 'invalid' }); return }
      if (highDiveRequests >= 12) { respond(res, 503, { error: 'busy' }); return }
      highDiveRequests++
      try {
        try {
          const actor = await authenticate(bearerOf(req))
          if (!actor.admin) fail('forbidden', 'Admin required')
        } catch (error) { respond(res, httpStatus(error), { error: publicCode(error) }); return }
        const { bytes, contentType } = await options.highDiveAssets(id)
        res.writeHead(200, {
          'Cache-Control': 'private, no-store', 'Content-Type': contentType, 'Content-Length': bytes.byteLength,
          'Cross-Origin-Resource-Policy': 'same-site', 'X-Content-Type-Options': 'nosniff',
        })
        res.end(bytes)
      } catch {
        if (!res.destroyed && !res.headersSent) respond(res, 404, { error: 'unavailable' })
        else if (!res.destroyed) res.destroy()
      } finally { highDiveRequests-- }
      return
    }
    if (url === '/games/arcade-cabinet' && !closing) {
      res.setHeader('Cache-Control', 'private, no-store')
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (!options.cabinet) { respond(res, 404, { error: 'unavailable' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        const body = exact(await readBody(req), ['part'])
        const part = parseCabinetPart(body.part)
        if (!part) fail('invalid', 'Invalid cabinet part')
        const { bytes, contentType } = await options.cabinet(bearer, part!)
        res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': bytes.byteLength, 'X-Content-Type-Options': 'nosniff' })
        res.end(bytes)
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof CabinetUnavailable) respond(res, error.status, { error: 'unavailable' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    // Account-only operations; no room ownership, peer ID or avatar revision
    // from presence can select another account. Kind Robots retains CAS authority.
    if (url === '/account/studio-gallery' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (studioGalleryRequests >= 2) { respond(res, 503, { error: 'busy' }); return }
      studioGalleryRequests++
      try {
        const bearer = bearerOf(req), actor = await authenticate(bearer)
        if (!actor.admin) fail('forbidden', 'Administrator required')
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        const { source } = exact(await readBody(req), ['source'])
        if (!isStudioGallerySource(source)) return fail('invalid', 'Unknown standard gallery')
        if (!options.identity.studioGallery) return fail('unavailable', 'Standard gallery unavailable')
        respond(res, 200, { actorId: actor.id, source, gallery: await options.identity.studioGallery(bearer, source) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, error instanceof AvatarAccountError && error.code === 'forbidden' ? 403 : httpStatus(error), {
          error: error instanceof AvatarAccountError && error.code === 'forbidden' ? 'forbidden' : publicCode(error),
        })
        else if (!res.destroyed) res.destroy()
      } finally { studioGalleryRequests-- }
      return
    }
    if (url === '/account/resource-cards' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (resourceCardRequests >= 2) { respond(res, 503, { error: 'busy' }); return }
      resourceCardRequests++
      try {
        // No authorization means public catalog. A malformed or expired token
        // is not silently downgraded, and callers cannot select a viewer ID.
        const bearer = req.headers.authorization === undefined ? '' : bearerOf(req)
        const actor = bearer ? await authenticate(bearer) : null
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        const body = exact(await readBody(req), ['kind'])
        const kind = body.kind
        if (kind !== 'character' && kind !== 'facet') return fail('invalid', 'Unknown resource kind')
        if (!options.identity.resourceCards) return fail('unavailable', 'Resource catalog unavailable')
        respond(res, 200, { actorId: actor?.id ?? null, cards: await options.identity.resourceCards(bearer, actor?.id ?? null, kind) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { resourceCardRequests-- }
      return
    }
    if (url === '/account/avatar' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        let account
        if (body?.action === 'load') {
          exact(body, ['action'])
          if (!options.identity.avatarAccount) fail('unavailable', 'Avatar account unavailable')
          account = await options.identity.avatarAccount!(bearer)
        } else if (body?.action === 'save') {
          const command = exact(body, ['action', 'update'])
          let update: ReturnType<typeof parseAvatarUpdate>
          try { update = parseAvatarUpdate(command.update) }
          catch { return fail('invalid', 'Invalid avatar update') }
          if (!options.identity.saveAvatarAccount) fail('unavailable', 'Avatar account unavailable')
          account = await options.identity.saveAvatarAccount!(bearer, update)
        } else return fail('invalid', 'Unknown avatar action')
        respond(res, 200, parseAvatarAccount(account))
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, ({ forbidden: 403, conflict: 409, invalid: 400, unavailable: 503 })[error.code], { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    // The sisters' shared looks (owner dresses them; Kind Robots decides who
    // sees Sabrina). Same caller, limits and error mapping as /account/avatar.
    if (url === '/account/companions' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (body?.action === 'load') {
          exact(body, ['action'])
          if (!options.identity.companionAvatars) fail('unavailable', 'Companion looks unavailable')
          respond(res, 200, { companions: parseCompanionList(await options.identity.companionAvatars!(bearer)) })
        } else if (body?.action === 'save') {
          const command = exact(body, ['action', 'slug', 'update'])
          let save: ReturnType<typeof parseCompanionSave>
          try { save = parseCompanionSave({ slug: command.slug, update: command.update }) }
          catch { return fail('invalid', 'Invalid companion update') }
          if (!options.identity.saveCompanionAvatar) fail('unavailable', 'Companion looks unavailable')
          const saved = parseCompanionAccount(await options.identity.saveCompanionAvatar!(bearer, save.slug, save.update))
          if (saved.slug !== save.slug) fail('unavailable', 'Companion receipt mismatch')
          respond(res, 200, saved)
        } else return fail('invalid', 'Unknown companion action')
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, ({ forbidden: 403, conflict: 409, invalid: 400, unavailable: 503 })[error.code], { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    // The owner's Serendipity test walkthrough: saved answers, the step they
    // are on, and (on their own press) the results issue. Kind Robots decides
    // who the owner is and keeps the answers; this only relays validated data.
    if (url === '/account/walkthrough' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        const identity = options.identity
        if (!identity.walkthrough || !identity.saveWalkthroughAnswer || !identity.setWalkthroughStage || !identity.sendWalkthroughReport)
          throw new AvatarAccountError('unavailable')
        if (body?.action === 'load') {
          exact(body, ['action'])
          respond(res, 200, parseWalkState(await identity.walkthrough(bearer)))
        } else if (body?.action === 'answer') {
          const command = exact(body, ['action', 'answer'])
          let answer: ReturnType<typeof parseWalkAnswerInput>
          try { answer = parseWalkAnswerInput(command.answer) }
          catch { return fail('invalid', 'Invalid walkthrough answer') }
          respond(res, 200, parseWalkAnswer(await identity.saveWalkthroughAnswer(bearer, answer)))
        } else if (body?.action === 'stage') {
          const command = exact(body, ['action', 'stage'])
          let stage: ReturnType<typeof parseWalkStageInput>
          try { stage = parseWalkStageInput(command.stage) }
          catch { return fail('invalid', 'Invalid walkthrough step') }
          respond(res, 200, { stage: parseWalkStage(await identity.setWalkthroughStage(bearer, stage)) })
        } else if (body?.action === 'report') {
          const command = exact(body, ['action', 'total'])
          let total: number
          try { total = parseWalkTotal(command.total) }
          catch { return fail('invalid', 'Invalid walkthrough total') }
          respond(res, 200, parseWalkReport(await identity.sendWalkthroughReport(bearer, total)))
        } else return fail('invalid', 'Unknown walkthrough action')
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, ({ forbidden: 403, conflict: 409, invalid: 400, unavailable: 503 })[error.code], { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    // Talking with the sisters: one turn at a time to Kind Robots' own
    // Serendipity chat, which decides who may talk and who may talk with
    // Sabrina. Words only; the headset turned speech into text itself.
    // Alchemy Lab (docs/alchemy-lab.md): { action: 'load' } or { action: 'save', progress }. The caller's own shelves
    // and nobody else's; Kind Robots merges, so a page never has to ask which copy is newer.
    if (url === '/account/alchemy-lab' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req), actor = await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (!options.identity.labProgress) throw new AvatarAccountError('unavailable')
        if (body?.action === 'load') exact(body, ['action'])
        else { exact(body, ['action', 'progress']); if (body.action !== 'save' || body.progress?.version !== 1) fail('invalid', 'Invalid laboratory save') }
        respond(res, 200, { actorId: actor.id, progress: await options.identity.labProgress!(bearer, body.action === 'save' ? readProgress(body.progress) : null) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, error.code === 'forbidden' ? 403 : error.code === 'invalid' ? 400 : 503, { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    if (url === '/account/companion-chat' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (avatarAccountRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      avatarAccountRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('invalid', 'Expected JSON')
        let command: ReturnType<typeof parseCompanionChatCommand>
        try { command = parseCompanionChatCommand(await readBody(req)) }
        catch { return fail('invalid', 'Invalid companion chat') }
        const identity = options.identity
        if (!identity.companionChatStatus || !identity.askCompanion || !identity.companionReply)
          throw new AvatarAccountError('unavailable')
        if (command.action === 'status') respond(res, 200, parseCompanionChatStatus(await identity.companionChatStatus(bearer)))
        else if (command.action === 'ask') respond(res, 200, parseCompanionTurn(await identity.askCompanion(bearer, command.ask)))
        else {
          const turn = parseCompanionTurn(await identity.companionReply(bearer, command.jobId))
          if (turn.jobId !== command.jobId) throw new AvatarAccountError('unavailable')
          respond(res, 200, turn)
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, ({ forbidden: 403, conflict: 409, invalid: 400, unavailable: 503 })[error.code], { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { avatarAccountRequests-- }
      return
    }
    // The tablet's Messages tab, for administrators: their own text conversations
    // and voice notes on Kind Robots, with a screenshot when they sent one; a
    // recording never comes here, and nothing is kept.
    if (url === '/account/messages' && !closing) {
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (messageRequests >= 6) { respond(res, 503, { error: 'busy' }); return }
      messageRequests++
      try {
        const bearer = bearerOf(req), actor = await authenticate(bearer)
        if (!actor.admin) return fail('forbidden', 'Admin required')
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        let command: ReturnType<typeof parseMessagesCommand>
        try { command = parseMessagesCommand(await readBody(req)) }
        catch { return fail('invalid', 'Invalid message') }
        if (!options.identity.messages) throw new AvatarAccountError('unavailable')
        respond(res, 200, parseMessagesReply(command.action, await options.identity.messages(bearer, command)))
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof AvatarAccountError) respond(res, ({ forbidden: 403, conflict: 409, invalid: 400, unavailable: 503 })[error.code], { error: error.code })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { messageRequests-- }
      return
    }
    const guestPresentation = /^\/media\/presentation\/([0-9a-f]{32})$/.exec(url)
    if (guestPresentation && playback && !closing) {
      if (!options.tls || !origins.has(origin)) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try { await playback.guest(req, res, origin, bearerOf(req), guestPresentation[1]!, guestPlaybackScope) }
      catch { if (!res.destroyed && !res.headersSent) respond(res, 403, { error: 'forbidden' }) }
      finally { playbackControls-- }
      return
    }
    if (playback && !closing && (url.startsWith('/media/playback/') || url.startsWith('/media/shared/') ||
        /^\/media\/libraries\/[a-z][a-z0-9-]{0,63}\/items\/[0-9a-f]{64}\/(playback|playback-compatible|playback-converted|playback-converted-webm)$/.test(url))) {
      // Browser-native streams require the trusted HTTPS service. Plain
      // loopback remains usable for the bearer-authenticated metadata API.
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      const control = req.method === 'POST'
      // A converted film is one long response for the whole viewing; the
      // converter limits those itself, so they do not hold a media slot.
      const converted = !control && /^\/media\/playback\/[0-9a-f]{32}\/stream\?/.test(url)
      const interactivePhoto = !control && /^\/media\/playback\/[0-9a-f]{32}\/preview$/.test(url)
      if (!converted && (control ? playbackControls >= 4 : interactivePhoto ? previewRequests >= 2 : mediaRequests >= 4)) {
        respond(res, 503, { error: 'busy' }); return
      }
      if (control) playbackControls++
      else if (interactivePhoto) previewRequests++
      else if (!converted) mediaRequests++
      try {
        await playback.handle(req, res, origin, control ? bearerOf(req) : undefined)
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally {
        if (control) playbackControls--
        else if (interactivePhoto) previewRequests--
        else if (!converted) mediaRequests--
      }
      return
    }
    if (url === '/media/gallery-foldersets' && options.media && galleryFolderSets && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        const authorize = async (folders: readonly GalleryFolder[]) => {
          try {
            for (const folder of folders) await options.media!.browse(bearer, folder.libraryId, { kind: 'image', folderId: folder.folderId, recursive: folder.recursive, limit: 1 })
            return (await authenticate(bearer)).id === actor.id
          } catch (error) { if (error instanceof MediaAccessError) return false; throw error }
        }
        if (req.method === 'GET') {
          respond(res, 200, { actorId: actor.id, ...await galleryFolderSets.load(actor.id, authorize) })
        } else {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
          let update: ReturnType<typeof parseFolderSetUpdate>
          const body = await readBody(req)
          try { update = parseFolderSetUpdate(body) } catch { fail('invalid', 'Invalid gallery foldersets') }
          respond(res, 200, { actorId: actor.id, ...await galleryFolderSets.save(actor.id, update!, authorize) })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof FolderSetConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (url === '/games/ticket' && !closing) {
      // A seat at a Kind Robots game (t-045), for the signed-in account alone; the ticket opens one /games/play socket.
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (!games) { respond(res, 404, { error: 'not-found' }); return }
      if (gameRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      gameRequests++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        let request: GameRequest
        try { request = parseGameRequest(body) } catch { fail('invalid', 'Invalid game request') }
        expireTickets()
        if (gameTickets.size >= 64) { respond(res, 503, { error: 'busy' }); return }
        const ticket = randomBytes(32).toString('base64url'), until = Date.now() + ticketMs
        gameTickets.set(ticket, { actorId: actor.id, bearer, request: request!, until })
        respond(res, 200, { ticket, expiresAt: until })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { gameRequests-- }
      return
    }
    if (url === '/band/songs' && !closing) {
      // POST only, as the account routes: { action: 'load' }, or a save or delete with the revision it was based on.
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (body?.action === 'load') {
          exact(body, ['action'])
          respond(res, 200, { actorId: actor.id, ...await bandSongs.load(actor.id) })
        } else {
          let update: ReturnType<typeof parseSongUpdate>
          try { update = parseSongUpdate(body) } catch { fail('invalid', 'Invalid song') }
          respond(res, 200, { actorId: actor.id, ...await bandSongs.change(actor.id, update!) })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof SongConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof SongShelfFull) respond(res, 409, { error: 'full' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (url === '/account/effect-profiles' && !closing) {
      // The account's music-effect settings: { action: 'load' } or { action: 'save', baseRevision, current, saved }.
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (body?.action === 'load') {
          exact(body, ['action'])
          respond(res, 200, { actorId: actor.id, ...await effectProfiles.load(actor.id) })
        } else {
          exact(body, ['action', 'baseRevision', 'current', 'saved'])
          if (body.action !== 'save') fail('invalid', 'Invalid action')
          let update: ProfileUpdate
          try { update = parseProfileUpdate(body) } catch { fail('invalid', 'Invalid effect profiles') }
          respond(res, 200, { actorId: actor.id, ...await effectProfiles.save(actor.id, update!) })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof ProfileConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (url === '/account/world-speed-tests' && !closing) {
      // The music worlds' speed tests (resonance-worlds t-025), made in the headset and read at the desk: { action: 'load' } or { action: 'save', result }.
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (body?.action === 'load') {
          exact(body, ['action'])
          respond(res, 200, { results: await worldSpeedTests.load(actor.id) })
        } else {
          exact(body, ['action', 'result'])
          if (body.action !== 'save') fail('invalid', 'Invalid action')
          let result: ReturnType<typeof parseWorldSpeed>
          try { result = parseWorldSpeed(body.result) } catch { fail('invalid', 'Invalid speed test') }
          respond(res, 200, { results: await worldSpeedTests.save(actor.id, result!) })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (url === '/band/rig' && !closing) {
      // The layout of the account's own instruments on the Band Stage: { action: 'load' } or { action: 'save', saved }.
      if (req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const body = await readBody(req)
        if (body?.action === 'load') {
          exact(body, ['action'])
          respond(res, 200, { actorId: actor.id, saved: await bandRigs.load(actor.id) })
        } else {
          exact(body, ['action', 'saved'])
          if (body.action !== 'save') fail('invalid', 'Invalid action')
          let saved: SavedRigFile
          try { saved = parseSavedRig(body.saved) } catch { fail('invalid', 'Invalid rig') }
          await bandRigs.save(actor.id, saved!)
          respond(res, 200, { actorId: actor.id, saved: saved! })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    // Infinite Gallery named configurations (t-032): same pattern as foldersets.
    if (url === '/media/gallery-configs' && options.media && galleryConfigs && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        const authorize = async (folders: readonly GalleryFolder[], items: readonly GalleryItemRef[]) => {
          try {
            for (const folder of folders) await options.media!.browse(bearer, folder.libraryId, { folderId: folder.folderId, recursive: folder.recursive, limit: 1 })
            for (const item of items) await options.media!.readRange(bearer, item.libraryId, item.itemId, 'bytes=0-0', actor.id)
            return (await authenticate(bearer)).id === actor.id
          } catch (error) { if (error instanceof MediaAccessError) return false; throw error }
        }
        if (req.method === 'GET') {
          respond(res, 200, { actorId: actor.id, ...await galleryConfigs.load(actor.id, authorize) })
        } else {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
          let update: ReturnType<typeof parseGalleryUpdate>
          const body = await readBody(req)
          try { update = parseGalleryUpdate(body) } catch { fail('invalid', 'Invalid gallery configurations') }
          respond(res, 200, { actorId: actor.id, ...await galleryConfigs.save(actor.id, update!, authorize) })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof GalleryConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    // Infinite Gallery speed tests (t-032 Phase 5): made in the headset, read at the desk. GET lists them, POST adds one.
    if (url === '/media/gallery-speed-tests' && options.media && gallerySpeedTests && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.method === 'POST') {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
          let result: ReturnType<typeof parseSpeedResult>
          const body = await readBody(req)
          try { result = parseSpeedResult(body) } catch { fail('invalid', 'Invalid speed test') }
          respond(res, 200, { results: await gallerySpeedTests.save(actor.id, result!) })
        } else respond(res, 200, { results: await gallerySpeedTests.load(actor.id) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if ((url === '/media/favorites' || url === '/media/favorites?mature=1') && options.media && mediaFavorites && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        const includeMature = url.endsWith('?mature=1')
        const visible = (refs: Parameters<PrivateMediaCatalog['authorizedFavorites']>[2]) =>
          options.media!.authorizedFavorites(bearer, actor.id, refs, includeMature)
        let refs
        if (req.method === 'POST') {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
            fail('invalid', 'Expected JSON')
          const body = await readBody(req)
          let change: ReturnType<typeof parseFavoriteChange>
          try { change = parseFavoriteChange(body) } catch { fail('invalid', 'Invalid favorite') }
          refs = await mediaFavorites.change(actor.id, change!, async ref => (await visible([ref])).length === 1)
        } else refs = await mediaFavorites.load(actor.id)
        respond(res, 200, { actorId: actor.id, items: await visible(refs) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof FavoritesFull) respond(res, 409, { error: 'full' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (options.media && comicPlaces && !closing && isComicPlaceRequest(url)) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (comicRequests >= 8) { respond(res, 503, { error: 'busy' }); return }
      comicRequests++
      try {
        const bearer = bearerOf(req), actor = await authenticate(bearer)
        const answer = await handleComicPlaceRequest(options.media, comicPlaces, { method: req.method, url, bearer, actorId: actor.id, body: async () => {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
          return readBody(req)
        } }).catch(error => { if ((error as Error)?.message === 'Invalid page') fail('invalid', 'Invalid page'); throw error })
        if (answer) respond(res, 200, answer); else respond(res, 405, { error: 'invalid' })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { comicRequests-- }
      return
    }
    // Plex (t-137). Without it the answer is that nobody is linked.
    if ((url === '/media/plex' || url.startsWith('/media/plex/')) && options.media && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      const picture = isPlexPicture(url)
      if (picture ? pictureRequests >= 24 : plexRequests >= 8) { respond(res, 503, { error: 'busy' }); return }
      if (picture) pictureRequests++; else plexRequests++
      try {
        const bearer = bearerOf(req)
        await authenticate(bearer)
        const body = req.method === 'POST' && req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() === 'application/json' ? await readBody(req) : undefined
        await handlePlexRequest(options.plex, req, res, bearer, body)
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { if (picture) pictureRequests--; else plexRequests-- }
      return
    }
    if (options.media && bookPlaces && !closing && isBookRequest(url)) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (bookRequests >= 8) { respond(res, 503, { error: 'busy' }); return }
      bookRequests++
      try {
        const bearer = bearerOf(req), actor = await authenticate(bearer)
        const answer = await handleBookRequest(options.media, bookPlaces, { method: req.method, url, bearer, actorId: actor.id, body: async () => {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
          return readBody(req)
        } }).catch(error => { if ((error as Error)?.message === 'Invalid place') fail('invalid', 'Invalid place'); throw error })
        if (answer) respond(res, 200, answer); else respond(res, 405, { error: 'invalid' })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof ComicError) respond(res, 403, { error: 'book', reason: error.reason })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else if (error instanceof MediaIndexingError) respond(res, 503, { error: 'indexing' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { bookRequests-- }
      return
    }
    if (url === '/media/preferences' && musicPreferences && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const actor = await authenticate(bearerOf(req))
        if (req.method === 'GET') {
          respond(res, 200, { actorId: actor.id, ...await musicPreferences.load(actor.id) })
        } else {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
            fail('invalid', 'Expected JSON')
          const body = await readBody(req)
          let update: ReturnType<typeof parsePreferenceUpdate>
          try { update = parsePreferenceUpdate(body) } catch { fail('invalid', 'Invalid preferences') }
          const saved = await musicPreferences.save(actor.id, update!)
          respond(res, 200, { actorId: actor.id, ...saved })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof PreferenceConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (url === '/media/playlists' && options.media && playlists && !closing) {
      if (!options.tls) { respond(res, 403, { error: 'forbidden' }); return }
      if (req.method !== 'GET' && req.method !== 'POST') { respond(res, 405, { error: 'invalid' }); return }
      if (playbackControls >= 4) { respond(res, 503, { error: 'busy' }); return }
      playbackControls++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        const labels: { libraryId: string; itemId: string; name: string; metadata?: unknown }[] = []
        let hasHiddenTracks = false
        const authorize = async (refs: Parameters<PrivateMediaCatalog['authorizedPlaylistTracks']>[2]) => {
          const allowed = await options.media!.authorizedPlaylistTracks(bearer, actor.id, refs, (ref, item) => {
            labels.push({ ...ref, name: item.name, metadata: item.metadata })
          })
          hasHiddenTracks = allowed.length !== refs.length
          return allowed
        }
        if (req.method === 'GET') {
          const saved = await playlists.load(actor.id, authorize)
          respond(res, 200, { actorId: actor.id, ...saved, labels, hasHiddenTracks })
        } else {
          if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
            fail('invalid', 'Expected JSON')
          let update: ReturnType<typeof parsePlaylistUpdate>
          const body = await readBody(req)
          try { update = parsePlaylistUpdate(body) } catch { fail('invalid', 'Invalid playlists') }
          const saved = await playlists.save(actor.id, update!, authorize)
          respond(res, 200, { actorId: actor.id, ...saved, labels, hasHiddenTracks })
        }
      } catch (error) {
        if (!res.destroyed && !res.headersSent) {
          if (error instanceof PlaylistConflict) respond(res, 409, { error: 'conflict' })
          else if (error instanceof MediaAccessError) respond(res, 403, { error: 'forbidden' })
          else respond(res, httpStatus(error), { error: publicCode(error) })
        } else if (!res.destroyed) res.destroy()
      } finally { playbackControls-- }
      return
    }
    if (req.method === 'POST' && /^\/media\/libraries\/[a-z][a-z0-9-]{0,63}\/items\/[0-9a-f]{64}\/preview-warm$/.test(url) && options.media && !closing) {
      if (warmingRequests >= 1) { respond(res, 503, { error: 'busy' }); return }
      warmingRequests++
      try { await handleMediaRequest(options.media, req, res, bearerOf(req), options.photoPreviews) }
      catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { warmingRequests-- }
      return
    }
    if (req.method === 'GET' && url.startsWith('/media/') && options.media && !closing) {
      const picture = isPictureRequest(url), sheet = isSheetRequest(url)
      if (sheet ? sheetRequests >= 12 : picture ? pictureRequests >= 24 : mediaRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
      if (sheet) sheetRequests++; else if (picture) pictureRequests++; else mediaRequests++
      try {
        await handleMediaRequest(options.media, req, res, bearerOf(req), options.photoPreviews)
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
        else if (!res.destroyed) res.destroy()
      } finally { if (sheet) sheetRequests--; else if (picture) pictureRequests--; else mediaRequests-- }
      return
    }
    // A ticket request during shutdown is transient, not a missing room.
    // Clients treat 404 as a definitive denial and discard their session.
    if (closing) { respond(res, 503, { error: 'busy' }); return }
    if (req.method !== 'POST') { respond(res, 404, { error: 'not-found' }); return }
    // Join picker: the signed-in account's rooms, so nobody types a room UUID.
    if (url === '/rooms/list') {
      if (requests >= 32) { respond(res, 503, { error: 'busy' }); return }
      requests++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        exact(await readBody(req), [])
        const session = { bearer, actor, roomId: '', until: Date.now() + ticketMs }
        respond(res, 200, { rooms: await store(session).listRooms(actor.id) })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
      } finally { requests-- }
      return
    }
    // First sign-in: an admin with no room of their own gets one, so nobody
    // runs a separate setup command or pastes a token to create it.
    if (url === '/rooms/ensure') {
      if (requests >= 32) { respond(res, 503, { error: 'busy' }); return }
      requests++
      try {
        const bearer = bearerOf(req)
        const actor = await authenticate(bearer)
        if (!actor.admin) fail('forbidden', 'Admin creation required')
        exact(await readBody(req), [])
        const session = { bearer, actor, roomId: '', until: Date.now() + sessionMs }
        const result = await serialize('ensure:' + actor.id, async () => {
          const owned = (await store(session).listRooms(actor.id)).find(room => room.role === 'owner')
          if (owned) return { status: 200, room: owned }
          const locationId = await options.identity.defaultLocation?.(bearer)
          if (!locationId) return fail('not-found', 'No Kind Robots location to anchor a room to')
          const roomId = randomUUID()
          session.roomId = roomId
          const viewers = [...new Set(options.defaultRoomViewers ?? [])].filter(id => Number.isSafeInteger(id) && id > 0 && id !== actor.id)
          const created = await serialize(roomId, () => store(session).create(defaultRoomDraft(roomId, locationId, actor.id, viewers), actor.id))
          return { status: 201, room: { roomId: created.roomId, name: created.name, role: 'owner' as const } }
        })
        respond(res, result.status, { room: result.room })
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
      } finally { requests-- }
      return
    }
    if (url === '/rooms/guest') {
      if (guestRequests >= 8) { respond(res, 503, { error: 'busy' }); return }
      guestRequests++
      try {
        if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') fail('invalid', 'Expected JSON')
        const { status, data } = await guestDoor(await readBody(req))
        respond(res, status, data)
      } catch (error) {
        if (!res.destroyed && !res.headersSent) respond(res, httpStatus(error), { error: publicCode(error) })
      } finally { guestRequests-- }
      return
    }
    const match = /^\/rooms\/([0-9a-f-]+)\/(ticket|art-sorter|cube-world|sprint-start|sprint-submit|sprint-best|sprint-cancel|sprint-leaderboard|sprint-withdraw|manifestation-read|manifestation-publish|manifestation-list|manifestation-preview|manifestation-ticket|art-collections|mesh-catalog|mesh-place|mesh-transform|mesh-model|cast|character-identity|desktop-ticket|steam-library|steam-status|steam-cover|steam-launch|steam-quit|vault-list|vault-queue|vault-queue-batch|guestbook|toy-scores)$/.exec(url)
    if (url !== '/rooms' && !match) { respond(res, 404, { error: 'not-found' }); return }
    if (requests >= 32) { respond(res, 503, { error: 'busy' }); return }
    requests++
    try {
      const bearer = bearerOf(req)
      const guest = desk.guest(bearer)
      if (guest) {
        // Two things of all these are for guests: coming in, and the models that stand in the room.
        if (!match || (match[2] !== 'ticket' && match[2] !== 'mesh-model') || roomIdentifier(match[1]) !== guest.roomId) fail('forbidden', 'Not for guests')
        const body = await readBody(req)
        if (!mayStay(guest)) { respond(res, 503, { error: 'busy', waitingFor: 'host' }); return }
        desk.seen(guest)
        if (match![2] === 'mesh-model') {
          const cmd = exact(body, ['baseRoomRevision', 'objectId']), scene = await serialize(guest.roomId, () => guestScene(guest.roomId))
          if (scene?.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          const ref = scene!.scene.objects.find(o => o.id === cmd.objectId)?.asset
          if (!ref || !parseMeshReference(ref) || !options.identity.meshBytes) return fail('not-found', 'Mesh unavailable')
          const bytes = await options.identity.meshBytes(ref)
          res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': bytes.byteLength, 'Cache-Control': 'no-store' })
          res.end(bytes)
          return
        }
        exact(body, [])
        expireTickets()
        if (tickets.size >= 512) { respond(res, 503, { error: 'busy' }); return }
        const ticket = randomBytes(32).toString('base64url'), until = Date.now() + ticketMs
        tickets.set(ticket, { guest, name: guest.name, bearer, roomId: guest.roomId, actor: { id: guest.id, admin: false }, until, appearance: guestLook(guest.id) })
        respond(res, 200, { ticket, expiresAt: until })
        return
      }
      const actor = await authenticate(bearer)
      if (url === '/rooms') {
        if (!actor.admin) fail('forbidden', 'Admin creation required')
        const draft = await readBody(req)
        const roomId = roomIdentifier(draft?.roomId)
        const session = { bearer, actor, roomId, until: Date.now() + sessionMs }
        const created = await serialize(roomId, () => store(session).create(draft, actor.id))
        respond(res, 201, { snapshot: created })
        return
      }
      const roomId = roomIdentifier(match![1])
      const body = await readBody(req)
      const session: Session = { bearer, actor, roomId, until: Date.now() + ticketMs }
      if (match![2] === 'guestbook') {
        if (!options.tls || req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('forbidden', 'Secure JSON required')
        const result = await serialize(roomId, async () => {
          const fresh = await authenticate(bearer)
          if (fresh.id !== actor.id) fail('forbidden', 'Identity changed')
          const snapshot = await store(session).read(roomId, actor.id)
          const owner = snapshot.access.ownerId === actor.id
          const place = guestbookPlace(body?.place)
          if (body?.action === 'read') {
            exact(body, body.before === undefined ? ['place', 'action'] : ['place', 'action', 'before'])
            const page = await guestbooks.page(roomId, place, body.before)
            return { ...page, entries: page.entries.map(entry => ({ ...entry, canRemove: owner || entry.author === actor.id })) }
          }
          if (body?.action === 'sign') {
            exact(body, ['place', 'action', 'text'])
            return { entry: await guestbooks.sign(roomId, place, actor.id, body.text) }
          }
          if (body?.action === 'remove') {
            exact(body, ['place', 'action', 'id'])
            await guestbooks.remove(roomId, place, actor.id, owner, body.id)
            return { removed: true }
          }
          return fail('invalid', 'Unknown guestbook action')
        })
        respond(res, 200, result)
        return
      }
      if (match![2] === 'toy-scores') {
        if (!options.tls || req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
          fail('forbidden', 'Secure JSON required')
        const result = await serialize(roomId, async () => {
          const fresh = await authenticate(bearer)
          if (fresh.id !== actor.id) fail('forbidden', 'Identity changed')
          await store(session).read(roomId, actor.id)
          if (body?.action === 'read') { exact(body, ['action']); return { boards: await toyBoards.read(roomId) } }
          if (body?.action === 'add') { exact(body, ['action', 'item', 'run', 'row']); return { boards: await toyBoards.add(roomId, actor.id, body.item, body.run, body.row) } }
          return fail('invalid', 'Unknown scores action')
        })
        respond(res, 200, result)
        return
      }
      if (match![2].startsWith('steam-')) {
        // Steam library: only from the desktop's own addresses, only for a
        // freshly confirmed Kind Robots admin who is a member of this room.
        // Starting or closing a game also needs that admin to hold the desktop
        // and be showing it, so the game is on the room's screen, not hidden.
        if (!steam || !desktopOrigins.has(origin)) fail('not-found', 'Steam is not switched on at this PC')
        const fresh = await authenticate(bearer)
        if (fresh.id !== actor.id || !actor.admin || !fresh.admin) fail('forbidden', 'Admin required')
        await store(session).read(roomId, actor.id)
        if (steamRequests >= 8) { respond(res, 503, { error: 'busy' }); return }
        steamRequests++
        try {
          const kind = match![2]
          if (kind === 'steam-library' || kind === 'steam-status') {
            exact(body, [])
            respond(res, 200, kind === 'steam-library' ? await steam!.library() : await steam!.status())
          } else if (kind === 'steam-cover') {
            const { appId } = (() => { try { return parseSteamCoverRequest(body) } catch { return fail('invalid', 'Invalid game') } })()
            const path = await steam!.cover(appId)
            const picture = path ? await readFile(path).catch(() => undefined) : undefined
            if (!picture || picture.length > 4 * 1024 * 1024 || picture[0] !== 0xff || picture[1] !== 0xd8) fail('not-found', 'No cover')
            res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' })
            res.end(picture)
          } else {
            if (!desktop!.capturingFor(actor.id)) {
              if (kind === 'steam-launch') { respond(res, 409, { launched: false, reason: 'no-desktop', running: null, gpu: null }); return }
              fail('conflict', 'Start the desktop first')
            }
            if (kind === 'steam-launch') {
              const request = (() => { try { return parseSteamLaunchRequest(body) } catch { return fail('invalid', 'Invalid game') } })()
              const outcome = await steam!.launch(request.appId, request.override)
              respond(res, outcome.launched ? 200 : 409, outcome)
            } else {
              const request = (() => { try { return parseSteamQuitRequest(body) } catch { return fail('invalid', 'Invalid quit') } })()
              respond(res, 200, await steam!.quit(request.force))
            }
          }
        } finally { steamRequests-- }
        return
      }
      if (match![2] === 'vault-list' || match![2] === 'vault-queue' || match![2] === 'vault-queue-batch') {
        // Unreal vault: licensed private material, so only a freshly confirmed
        // Kind Robots admin who is a member of this room sees or queues it.
        if (!options.vault) fail('not-found', 'The Unreal vault is not switched on at this PC')
        const fresh = await authenticate(bearer)
        if (fresh.id !== actor.id || !actor.admin || !fresh.admin) fail('forbidden', 'Admin required')
        await store(session).read(roomId, actor.id)
        if (vaultRequests >= 4) { respond(res, 503, { error: 'busy' }); return }
        vaultRequests++
        try {
          if (match![2] === 'vault-list') {
            const { fresh: again } = exact(body, ['fresh'])
            if (typeof again !== 'boolean') fail('invalid', 'Invalid vault request')
            respond(res, 200, await options.vault!.list(again))
          } else if (match![2] === 'vault-queue-batch') {
            const { packIds } = (() => { try { return parseVaultBatchQueueRequest(body) } catch { return fail('invalid', 'Invalid pack selection') } })()
            try { respond(res, 200, await options.vault!.queueBatch(packIds)) }
            catch (error) { if ((error as { code?: string }).code === 'not-eligible') fail('conflict', 'Selection cannot be queued'); throw error }
          } else {
            const { packId } = (() => { try { return parseVaultQueueRequest(body) } catch { return fail('invalid', 'Invalid pack') } })()
            try { respond(res, 200, await options.vault!.queue(packId)) }
            catch (error) { if ((error as { code?: string }).code === 'not-eligible') fail('conflict', 'Pack cannot be queued'); throw error }
          }
        } catch (error) {
          if (error instanceof SceneError) throw error
          console.warn('Vault request failed:', error instanceof Error ? error.message : error)
          fail('unavailable', 'Vault unavailable')
        } finally { vaultRequests-- }
        return
      }
      if (match![2] === 'character-identity') {
        const cmd = exact(body, ['baseRoomRevision', 'objectId'])
        if (typeof cmd.objectId !== 'string') fail('invalid', 'Invalid character object')
        const binding = await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          const object = current.scene.objects.find(o => o.id === cmd.objectId)
          if (!object || object.kind !== 'character' || object.characterId === null)
            return fail('not-found', 'Character unavailable')
          return { roomRevision: current.revision, objectId: object.id, characterId: object.characterId }
        })
        if (!options.identity.characterName) fail('unavailable', 'Character identity unavailable')
        const name = await options.identity.characterName!(bearer, binding.characterId)
        if (!name) fail('not-found', 'Character identity unavailable')
        await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (current.revision !== binding.roomRevision) fail('conflict', 'Room revision changed')
        })
        // No biography, prompt, voice, media or account details leave this endpoint.
        respond(res, 200, { ...binding, name })
        return
      }
      if (match![2] === 'mesh-catalog') {
        const paged = !!body && typeof body === 'object' && Object.hasOwn(body, 'before')
        const cmd = exact(body, paged ? ['baseRoomRevision', 'before'] : ['baseRoomRevision'])
        if (paged && cmd.before !== null && (!Number.isSafeInteger(cmd.before) || cmd.before < 1 || cmd.before > 2147483647)) fail('invalid', 'Invalid catalog position')
        const check = async () => serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (!session.actor.admin || roomRole(current.access, actor.id) === 'viewer') fail('forbidden', 'Admin editor required')
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          return current.revision
        })
        const revision = await check()
        if (!options.identity.meshCatalog) fail('unavailable', 'Mesh catalog unavailable')
        const page = paged && options.identity.meshCatalogPage
          ? await options.identity.meshCatalogPage(bearer, cmd.before)
          : { items: await options.identity.meshCatalog!(bearer), next: null }
        await check()
        respond(res, 200, paged ? { roomRevision: revision, ...page } : { roomRevision: revision, items: page.items })
        return
      }
      if (match![2] === 'mesh-place') {
        const cmd = exact(body, ['baseRoomRevision', 'id', 'sha256'])
        if (!actor.admin || !options.identity.meshCatalog) fail('forbidden', 'Admin catalog required')
        if (!Number.isSafeInteger(cmd.id) || cmd.id < 1 || cmd.id > 2147483647 || typeof cmd.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(cmd.sha256)) fail('invalid', 'Invalid mesh reference')
        await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (!session.actor.admin || roomRole(current.access, actor.id) === 'viewer') fail('forbidden', 'Admin editor required')
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
        })
        const choice = options.identity.meshChoice
          ? await options.identity.meshChoice(bearer, cmd.id)
          : (await options.identity.meshCatalog!(bearer)).find(item => item.id === cmd.id)
        if (!choice || choice.sha256 !== cmd.sha256) return fail('not-found', 'Mesh unavailable')
        const ref = meshReference(choice)
        const objectId = 'prop-' + randomUUID()
        await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (!session.actor.admin || roomRole(current.access, actor.id) === 'viewer') fail('forbidden', 'Admin editor required')
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          const [x, y, z] = current.scene.spawn.position
          await db.commit(roomId, { baseRevision: current.revision, name: current.name, access: current.access,
            scene: { ...current.scene, objects: [...current.scene.objects, { id: objectId, kind: 'prop',
              asset: ref, characterId: null, collision: false, interaction: 'move',
              transform: { position: [x, Math.max(-1000, y - 1.5), Math.min(1000, z + 2)], rotation: [0, 0, 0, 1], scale: [1, 1, 1] } }] } }, actor.id)
          leases.invalidate(roomId)
          await distribute(roomId)
        })
        respond(res, 200, { objectId })
        return
      }
      if (match![2] === 'mesh-transform') {
        const cmd = exact(body, ['baseRoomRevision', 'objectId', 'action'])
        const action = cmd.action
        if (!isMeshTransformAction(action)) return fail('invalid', 'Unknown mesh transform')
        await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (!session.actor.admin || roomRole(current.access, actor.id) === 'viewer') fail('forbidden', 'Admin editor required')
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          const object = current.scene.objects.find(o => o.id === cmd.objectId)
          if (!object?.asset || !parseMeshReference(object.asset) || object.interaction !== 'move')
            return fail('not-found', 'Movable catalog mesh unavailable')
          const objects = current.scene.objects.map(o => o.id === object.id ? { ...o, transform: editMeshTransform(o.transform, action) } : o)
          await db.commit(roomId, { baseRevision: current.revision, name: current.name, access: current.access,
            scene: { ...current.scene, objects } }, actor.id)
          leases.invalidate(roomId)
          await distribute(roomId)
        })
        respond(res, 200, { objectId: cmd.objectId })
        return
      }
      // Characters made in Animator Studio, standing in this room for everybody in the household.
      if (match![2] === 'cast') {
        const { baseRoomRevision, ...asked } = body ?? {}
        let command: ReturnType<typeof parseCastCommand>
        try { command = parseCastCommand(asked) } catch { return fail('invalid', 'Unknown character request') }
        const open = async () => {
          const db = await refresh(session), current = await db.read(roomId, actor.id)
          if (!session.actor.admin || roomRole(current.access, actor.id) === 'viewer') fail('forbidden', 'Admin editor required')
          if (current.revision !== baseRoomRevision) fail('conflict', 'Room revision changed')
          return { db, current }
        }
        await serialize(roomId, open)
        const mine = command.action === 'list' || command.action === 'place' ? await options.identity.builtCharacters?.(bearer) ?? [] : []
        if (command.action === 'list') { respond(res, 200, { roomRevision: baseRoomRevision, characters: mine }); return }
        if (command.action === 'place' && !mine.some(({ id }) => id === command.id)) return fail('not-found', 'Character unavailable')
        const objectId = command.action === 'place' ? 'built-' + randomUUID() : command.objectId
        await serialize(roomId, async () => {
          const { db, current } = await open()
          let objects = current.scene.objects
          const standing = objects.find(o => o.id === objectId && parseBuiltReference(o.asset))
          if (command.action === 'place') {
            if (objects.filter(o => parseBuiltReference(o.asset)).length >= MAX_CAST) fail('invalid', 'This room holds as many characters as a headset can draw')
            objects = [...objects, { id: objectId, kind: 'prop', asset: builtReference(actor.id, command.id), characterId: null, collision: false, interaction: 'move',
              transform: { position: command.spot.position, rotation: spotRotation(command.spot.yaw), scale: [1, 1, 1] } }]
          } else if (!standing) fail('not-found', 'Character is not here')
          else if (command.action === 'remove') objects = objects.filter(o => o !== standing)
          else objects = objects.map(o => o === standing ? { ...o, transform: { ...o.transform, position: command.spot.position, rotation: spotRotation(command.spot.yaw) } } : o)
          await db.commit(roomId, { baseRevision: current.revision, name: current.name, access: current.access, scene: { ...current.scene, objects } }, actor.id)
          leases.invalidate(roomId)
          await distribute(roomId)
        })
        respond(res, 200, { objectId })
        return
      }
      if (match![2] === 'mesh-model') {
        const cmd = exact(body, ['baseRoomRevision', 'objectId'])
        const find = async () => serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          const ref = current.scene.objects.find(o => o.id === cmd.objectId)?.asset
          if (!ref || !(parseMeshReference(ref) || parseBuiltReference(ref))) return fail('not-found', 'Mesh unavailable')
          return ref
        })
        const ref = await find()
        const bytes = parseBuiltReference(ref) ? await options.identity.builtCharacter?.(bearer, ref) : await options.identity.meshBytes?.(ref)
        if (!bytes) return fail('not-found', 'Mesh unavailable')
        await find()
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': bytes.byteLength, 'Cache-Control': 'no-store' })
        res.end(bytes)
        return
      }
      if (match![2] === 'art-collections') {
        const cmd = exact(body, ['baseRoomRevision'])
        const revision = await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          if (current.revision !== cmd.baseRoomRevision) fail('conflict', 'Room revision changed')
          return current.revision
        })
        if (!options.identity.artCollections) fail('unavailable', 'Artwork catalog unavailable')
        // Do not hold the room mutation queue during the upstream catalog call.
        const items = await options.identity.artCollections!(bearer)
        await serialize(roomId, async () => {
          const db = await refresh(session)
          if ((await db.read(roomId, actor.id)).revision !== revision) fail('conflict', 'Room revision changed')
        })
        respond(res, 200, { roomRevision: revision, items })
        return
      }
      if (match![2] === 'manifestation-ticket') {
        const cmd = exact(body, ['baseRoomRevision', 'id', 'revision'])
        await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, session.actor.id)
          if (cmd.baseRoomRevision !== current.revision) fail('conflict', 'Room revision changed')
          const record = await db.readManifestation(roomId, session.actor.id, cmd.id, cmd.revision)
          session.preview = { baseRoomRevision: current.revision, id: record.manifestation.id,
            revision: record.manifestation.revision, instanceId: randomBytes(16).toString('hex') }
          await previewFrame(session, db)
        })
        session.until = Date.now() + ticketMs
        expireTickets()
        if (tickets.size >= 512) { respond(res, 503, { error: 'busy' }); return }
        const ticket = randomBytes(32).toString('base64url')
        tickets.set(ticket, session)
        respond(res, 200, { ticket, expiresAt: session.until })
        return
      }
      if (match![2] === 'manifestation-list' || match![2] === 'manifestation-preview') {
        const listing = match![2] === 'manifestation-list'
        const cmd = exact(body, listing ? [] : ['baseRoomRevision', 'id', 'revision'])
        const result = await serialize(roomId, async () => {
          const db = await refresh(session)
          if (listing) {
            const inventory = await db.listManifestations(roomId, session.actor.id)
            await refresh(session)
            return inventory
          }
          const current = await db.read(roomId, session.actor.id)
          if (cmd.baseRoomRevision !== current.revision) fail('conflict', 'Room revision changed')
          const record = await db.readManifestation(roomId, session.actor.id, cmd.id, cmd.revision)
          if ((await db.read(roomId, session.actor.id)).revision !== current.revision) fail('conflict', 'Room revision changed')
          await refresh(session)
          return { roomRevision: current.revision, manifestation: record.manifestation }
        })
        respond(res, 200, result)
        return
      }
      if (match![2] === 'manifestation-read' || match![2] === 'manifestation-publish') {
        const publish = match![2] === 'manifestation-publish'
        const cmd = exact(body, publish ? ['baseRoomRevision', 'manifestation'] : ['id', 'revision'])
        const record = await serialize(roomId, async () => {
          const db = await refresh(session)
          return publish
            ? db.publishManifestation(roomId, session.actor.id, cmd.baseRoomRevision, cmd.manifestation)
            : db.readManifestation(roomId, session.actor.id, cmd.id, cmd.revision)
        })
        respond(res, publish ? 201 : 200, { record })
        return
      }
      if (['sprint-start','sprint-submit','sprint-best','sprint-cancel','sprint-leaderboard','sprint-withdraw'].includes(match![2]!)) {
        if (!cubeWorldRooms.has(roomId)) fail('forbidden', 'Cube World destination not configured')
        const start = match![2] === 'sprint-start'
        const result = await serialize(roomId, async () => {
          const db = await refresh(session)
          const current = await db.read(roomId, actor.id)
          const scope = { userId: actor.id, roomId, revision: current.revision }
          if (start) {
            const ranked = body && typeof body === 'object' && Object.hasOwn(body,'ranked')
            if (ranked) {
              const cmd=exact(body,['seconds','difficulty','stance','partition','ranked'])
              if(cmd.ranked!==true)fail('invalid','Explicit ranked consent required')
              const request={seconds:cmd.seconds,difficulty:cmd.difficulty,stance:cmd.stance,partition:cmd.partition}
              const bestScope=sprintRuns.bestScope(scope,request)
              return sprintRuns.start(scope,request,await sprintLeaderboard.epoch(bestScope,current.revision))
            }
            return sprintRuns.start(scope, body)
          }
          if(match![2]==='sprint-cancel')return sprintRuns.cancel(scope,body)
          if(match![2]==='sprint-leaderboard'||match![2]==='sprint-withdraw'){
            const bestScope=sprintRuns.bestScope(scope,body)
            return match![2]==='sprint-withdraw'
              ? sprintLeaderboard.withdraw(bestScope,current.revision,current.access)
              : {rows:await sprintLeaderboard.list(bestScope,current.revision,current.access)}
          }
          if (match![2] === 'sprint-best') {
            const best = await sprintBests.read(sprintRuns.bestScope(scope, body))
            return { personalBest: best?.result ?? null }
          }
          const accepted = sprintRuns.submit(scope, body)
          const best = await sprintBests.record(sprintRuns.acceptedScope(scope, accepted.runId), accepted.runId, accepted.result)
          // Never acknowledge a persistent best before exclusive publication.
          const rankEpoch=sprintRuns.rankingEpoch(scope,accepted.runId)
          const ranked=rankEpoch!==undefined && await sprintLeaderboard.publish(sprintRuns.acceptedScope(scope,accepted.runId),current.revision,current.access,accepted.runId,accepted.result,true,rankEpoch)
          return { ...accepted, personalBest: best.result, ranked }
        })
        respond(res, start ? 201 : 200, result)
        return
      }
      exact(body, [])
      const current = await store(session).read(roomId, actor.id)
      if (match![2] === 'cube-world') {
        if (!cubeWorldRooms.has(roomId)) fail('forbidden', 'Cube World destination not configured')
        respond(res, 200, { destination: 'cube-world', roomId, revision: current.revision })
        return
      }
      if (match![2] === 'art-sorter') {
        // Never return artwork, archive identifiers, credentials or an arbitrary URL.
        // A fresh human Admin check is required even for an existing room owner.
        const fresh = await authenticate(bearer)
        if (!actor.admin || !fresh.admin || fresh.id !== actor.id) fail('forbidden', 'Admin Art Sorter required')
        respond(res, 200, { destination: 'art-sorter' })
        return
      }
      if (match![2] === 'desktop-ticket') {
        // Virtual PC desktop: room access was just verified above. Control is
        // for a freshly confirmed Kind Robots admin; anyone else in the room
        // may only watch, and only while the owner is sharing with this room.
        if (!desktop || !desktopOrigins.has(origin)) fail('forbidden', 'Desktop unavailable from this address')
        const fresh = await authenticate(bearer)
        if (fresh.id !== actor.id) fail('forbidden', 'Identity changed')
        const role = actor.admin && fresh.admin && !desktop!.heldByOther(actor.id) ? 'owner' as const : 'viewer' as const
        if (role === 'viewer' && !desktop!.sharedWith(roomId)) fail(fresh.admin ? 'conflict' : 'forbidden', 'Desktop not shared with this room')
        expireTickets()
        if (desktopTickets.size >= 64) { respond(res, 503, { error: 'busy' }); return }
        const ticket = randomBytes(32).toString('base64url')
        const until = Date.now() + ticketMs
        desktopTickets.set(ticket, { actor: fresh, bearer, roomId, role, until })
        respond(res, 200, { ticket, role, expiresAt: until })
        return
      }
      // Read only the authenticated account after room access has been verified.
      // A missing/failed profile never blocks joining or leaks private fields.
      const [appearance, name] = await Promise.all([readAppearance(bearer), options.identity.playerName?.(bearer).catch(() => null)])
      session.appearance = appearance; session.name = name ?? undefined
      session.appearanceCheckedAt = Date.now()
      session.until = Date.now() + ticketMs
      expireTickets()
      if (tickets.size >= 512) { respond(res, 503, { error: 'busy' }); return }
      const ticket = randomBytes(32).toString('base64url')
      tickets.set(ticket, session)
      respond(res, 200, { ticket, expiresAt: session.until })
    } catch (error) {
      if (!res.destroyed) respond(res, httpStatus(error), { error: publicCode(error),
        ...(noAnswer(error) ? { waitingFor: 'kind-robots' } : {}) })
    } finally { requests-- }
  }
  const server = options.tls ? httpsServer(options.tls, handler) : httpServer(handler)
  server.requestTimeout = 20_000
  server.headersTimeout = 10_000
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMIT, perMessageDeflate: false })
  // Desktop sockets carry small JSON commands in and video out.
  const dwss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false })
  const gwss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false })
  const pwss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  server.on('upgrade', (req, socket, head) => {
    if (!closing && games && req.url === '/games/play' && req.headers.origin && origins.has(req.headers.origin) && gameSockets.size < 16) {
      req.socket.setNoDelay(true)
      pwss.handleUpgrade(req, socket, head, ws => pwss.emit('connection', ws, req))
      return
    }
    if (liveGames.some(game => game.upgrade(req, socket, head))) return
    if (!closing && req.url === '/band/live' && req.headers.origin && origins.has(req.headers.origin) && gwss.clients.size < 32) {
      // Notes are small and must not wait to be sent together.
      req.socket.setNoDelay(true)
      gwss.handleUpgrade(req, socket, head, ws => gwss.emit('connection', ws, req))
      return
    }
    if (!closing && desktop && req.url === '/desktop' && req.headers.origin && desktopOrigins.has(req.headers.origin) && desktopSockets.size < 32) {
      dwss.handleUpgrade(req, socket, head, ws => dwss.emit('connection', ws, req))
      return
    }
    if (closing || req.url !== '/socket' || !req.headers.origin ||
        !origins.has(req.headers.origin) || peers.size >= 128) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req))
  })
  dwss.on('connection', (socket: WebSocket) => {
    const record: DesktopSocket = { socket, alive: true, checking: false }
    desktopSockets.add(record)
    let joining = false
    const joinTimeout = setTimeout(() => { if (!record.conn) socket.close(1008, 'Ticket required') }, 5000)
    const tell = (message: unknown) => {
      if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 8 * LIMIT) socket.send(JSON.stringify(message))
    }
    socket.on('pong', () => { record.alive = true })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(joinTimeout)
      desktopSockets.delete(record)
      if (record.conn) desktop!.leave(record.conn)
      record.conn = undefined
    })
    socket.on('message', async (raw, binary) => {
      if (binary || (raw as Buffer).length > 4096) { socket.close(1008, 'Invalid'); return }
      let message: unknown
      try { message = JSON.parse(raw.toString()) } catch { socket.close(1008, 'Invalid'); return }
      if (!record.conn) {
        if (joining) return
        joining = true
        try {
          const join = exact(message, ['type', 'ticket'])
          if (join.type !== 'desktop-join' || typeof join.ticket !== 'string') fail('forbidden', 'Ticket required')
          const session = desktopTickets.get(join.ticket)
          desktopTickets.delete(join.ticket) // single use
          if (!session || session.until <= Date.now()) fail('forbidden', 'Ticket expired or consumed')
          const admitted = session!
          const actor = await authenticate(admitted.bearer)
          if (actor.id !== admitted.actor.id || (admitted.role === 'owner' && !actor.admin)) fail('forbidden', 'Desktop access changed')
          await store({ ...admitted, until: Date.now() + sessionMs }).read(admitted.roomId, actor.id)
          if (socket.readyState !== WebSocket.OPEN) return
          const conn: DesktopConnection = { id: randomBytes(16).toString('hex'), actorId: actor.id, roomId: admitted.roomId, role: admitted.role,
            send: tell, buffered: () => socket.bufferedAmount, close: () => socket.close(1000, 'Desktop ended'),
            sendFrame: frame => { if (socket.readyState === WebSocket.OPEN) socket.send(frame, { binary: true }) } }
          record.conn = conn
          record.session = admitted
          try { await desktop!.admit(conn) }
          catch (error) { if (record.conn === conn) record.conn = undefined; throw error }
          clearTimeout(joinTimeout)
        } catch (error) {
          tell({ type: 'desktop-error', code: error instanceof DesktopRefusal ? error.code : publicCode(error) === 'unavailable' ? 'unavailable' : 'forbidden' })
          socket.close(1008, 'Desktop refused')
        }
        return
      }
      try {
        const command = parseDesktopCommand(message)
        try { desktop!.command(record.conn, command) }
        catch (error) {
          if (!(error instanceof DesktopRefusal)) throw error
          // An input flood ends the connection; other refusals are reported.
          if (error.code === 'conflict' && isDesktopInput(command)) socket.close(1008, 'Too much input')
          else tell({ type: 'desktop-error', code: error.code })
        }
      } catch { tell({ type: 'desktop-error', code: 'invalid' }) }
    })
  })
  // The first message is { type: 'game-join', ticket }; after that, only game commands, or { type: 'game-leave' } to close the page now.
  pwss.on('connection', (socket: WebSocket) => {
    const record: GameSocket = { socket, alive: true, checking: false }
    gameSockets.add(record)
    const joinTimeout = setTimeout(() => { if (!record.conn) socket.close(1008, 'Ticket required') }, 5000)
    socket.on('pong', () => { record.alive = true })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { clearTimeout(joinTimeout); gameSockets.delete(record); if (record.conn) games!.leave(record.conn); record.conn = undefined })
    socket.on('message', (raw, binary) => {
      if (binary) { socket.close(1008, 'Invalid'); return }
      let message: any
      try { message = JSON.parse(raw.toString()) } catch { socket.close(1008, 'Invalid'); return }
      if (!record.conn) {
        const seat = message?.type === 'game-join' && typeof message.ticket === 'string' ? gameTickets.get(message.ticket) : undefined
        if (seat) gameTickets.delete(message.ticket) // single use
        if (!seat || seat.until <= Date.now()) { socket.close(1008, 'Ticket expired or consumed'); return }
        clearTimeout(joinTimeout)
        record.seat = seat
        const conn: GameConnection = record.conn = { id: randomBytes(16).toString('hex'), actorId: seat.actorId,
          send: (event: GameEvent) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event)) },
          sendFrame: frame => { if (socket.readyState === WebSocket.OPEN) socket.send(frame, { binary: true }) },
          buffered: () => socket.bufferedAmount, close: () => socket.close(1000, 'Game ended') }
        games!.admit(conn, seat.bearer, seat.request.game, seat.request.codecs)
        return
      }
      if (message?.type === 'game-leave') { games!.end(record.conn); socket.close(1000, 'Game ended'); return }
      let command
      try { command = parseGameCommand(message) } catch { return }
      if (!games!.command(record.conn, command)) socket.close(1008, 'Not playing')
    })
  })
  // The first message signs in: { type: 'join', role: 'gear' | 'stage', bearer }. 4403 says the sign-in is no good.
  gwss.on('connection', (socket: WebSocket) => {
    let member: RelayMember | undefined, joining = false
    const joinTimeout = setTimeout(() => { if (!member) socket.close(1008, 'Join required') }, 8000)
    socket.on('pong', () => { const seat = gearSockets.get(socket); if (seat) seat.alive = true })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { clearTimeout(joinTimeout); gearSockets.delete(socket); if (member) gearRelay.leave(member) })
    socket.on('message', async (raw, binary) => {
      if (binary) { socket.close(1008, 'Invalid'); return }
      try {
        if (member) { gearRelay.receive(member, raw.toString()); return }
        if (joining) throw Error('Not joined')
        joining = true
        const join = exact(JSON.parse(raw.toString()), ['type', 'role', 'bearer'])
        if (join.type !== 'join' || (join.role !== 'gear' && join.role !== 'stage') || typeof join.bearer !== 'string') throw Error('Invalid join')
        let actor: Principal
        try { actor = await authenticate(join.bearer) }
        catch (error) { socket.close(noAnswer(error) ? 1013 : 4403, 'Sign in again'); return }
        if (socket.readyState !== WebSocket.OPEN) return
        const joined: RelayMember = { actorId: actor.id, role: join.role, send: text => { if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < LIMIT) socket.send(text) } }
        if (!gearRelay.join(joined)) { socket.close(1013, 'Too many pages'); return }
        member = joined
        clearTimeout(joinTimeout)
        gearSockets.set(socket, { bearer: join.bearer, actorId: actor.id, alive: true })
      } catch { socket.close(1008, 'Invalid') }
    })
  })
  const gearHeartbeat = setInterval(() => {
    for (const [socket, seat] of gearSockets) {
      if (!seat.alive) { socket.terminate(); continue }
      seat.alive = false
      socket.ping()
      // A sign-in that has been withdrawn stops here; no answer from Kind Robots is not a withdrawal.
      void authenticate(seat.bearer).then(actor => { if (actor.id !== seat.actorId) socket.close(4403, 'Sign in again') }, error => { if (!noAnswer(error)) socket.close(4403, 'Sign in again') })
    }
  }, 30_000)
  gearHeartbeat.unref()
  wss.on('connection', (socket: WebSocket, req: IncomingMessage) => {
    const peer: Peer = { origin: req.headers.origin ?? '', id: randomBytes(16).toString('hex'), subscribed: false, lastPoseAt: 0, lastChatAt: 0, socket, alive: true, revision: 0, busy: false, checking: false, closed: false }
    peers.add(peer)
    const joinTimeout = setTimeout(() => { if (!peer.session) drop(peer) }, 5000)
    socket.on('pong', () => { peer.alive = true })
    socket.on('error', () => drop(peer))
    socket.on('close', () => { parting(peer); voiceLeave(peer); voiceRates.delete(peer); mediaDisconnect(peer); songLeave(peer); leases.removeHolder(peer.id); clearTimeout(joinTimeout); peer.closed = true; peer.session = undefined; peers.delete(peer) })
    socket.on('message', async (raw, binary) => {
      // One outstanding command per socket prevents unbounded queues.
      if (peer.closed || binary) { drop(peer); return }
      // Tracking is latest-value traffic, not a durable room command. It may
      // be dropped while auth or a revision update is in flight.
      if (raw.length <= 4096 && peer.session) {
        let tracking: unknown
        try { tracking = JSON.parse(raw.toString()) } catch { /* command parser below */ }
        if (tracking && typeof tracking === 'object' && (tracking as { type?: string }).type === 'pose') {
          const now = Date.now()
          if (peer.session.preview || peer.busy || peer.checking || now >= peer.session.until || now - peer.lastPoseAt < 75) return
          try {
            const update = parsePoseUpdate(tracking)
            if (update.revision !== peer.revision || update.sequence <= (peer.lastPose?.sequence ?? 0)) return
            peer.lastPoseAt = now
            peer.subscribed = true
            peer.lastPose = { sequence: update.sequence, revision: update.revision, at: now, pose: update.pose }
          } catch { /* malformed tracking is never broadcast */ }
          return
        }
        const watch = tracking && typeof tracking === 'object' ? (tracking as { type?: string }).type : undefined
        // Listening together (docs/visiting-together.md).
        if (typeof watch === 'string' && watch.startsWith('song-') && !peer.session.preview) {
          try { songCommand(peer, peer.session, tracking) } catch (error) { send(peer, { type: 'error', scope: 'song', code: error instanceof SceneError ? error.code : 'invalid' }) }
          return
        }
        // Opt in to word of who is here.
        if (watch === 'company-watch' && !peer.session.preview) {
          if (peer.company === undefined) { peer.company = ''; tellCompany(peer.session.roomId) }
          return
        }
        // Opt in to word of the matches and hunts opened in this room. It changes nothing, so it need not wait for a command under way.
        if ((watch === 'wiz-watch' || watch === 'hunt-watch') && !peer.session.preview) {
          const game = watch === 'wiz-watch' ? 'wiz' : 'hunt', { roomId } = peer.session
          if (!peer.gameWatch?.has(game)) { (peer.gameWatch ??= new Set()).add(game); send(peer, { type: game + '-open', roomId, tables: liveOpen[game](roomId) }) }
          return
        }
      }
      if (peer.busy) {
        let scope: string | undefined
        try { const type = JSON.parse(raw.toString())?.type; if (type === 'chat-send') scope = 'chat'; else if (typeof type === 'string' && type.startsWith('media-')) scope = 'media'; else if (typeof type === 'string' && type.startsWith('voice-')) scope = 'voice' } catch { /* invalid command */ }
        send(peer, { type: 'error', code: 'busy', ...(scope ? { scope } : {}) })
        return
      }
      peer.busy = true
      let interactionCommand = false
      let chatCommand = false
      let sharedMediaCommand = false
      let privateVoiceCommand = false
      let skyCommand = false
      let companyAsk = false
      try {
        const message = JSON.parse(raw.toString())
        if (!peer.session) {
          const join = exact(message, ['type', 'ticket'])
          if (join.type !== 'join' || typeof join.ticket !== 'string') fail('forbidden', 'Ticket required')
          const session = tickets.get(join.ticket)
          tickets.delete(join.ticket) // single use, including denied or failed joins
          if (!session || session.until <= Date.now()) fail('forbidden', 'Ticket expired or consumed')
          const active = session!
          active.until = Date.now() + sessionMs
          await serialize(active.roomId, async () => {
            if (active.guest) {
              const scene = mayStay(active.guest) ? await guestScene(active.roomId) : undefined
              if (!scene) return fail('unavailable', 'The host is away')
              if (peer.closed) return
              peer.session = active
              clearTimeout(joinTimeout)
              snapshot(peer, scene, 'snapshot', true)
              publishGuestPresentation(peer)
              tellCompany(active.roomId)
              return
            }
            const db = await refresh(active)
            if (active.preview) {
              const frame = await previewFrame(active, db)
              if (peer.closed) return
              peer.session = active
              clearTimeout(joinTimeout)
              send(peer, frame)
              return
            }
            const current = await db.read(active.roomId, active.actor.id)
            if (peer.closed) return
            peer.session = active
            peer.owner = roomRole(current.access, active.actor.id) === 'owner'
            clearTimeout(joinTimeout)
            snapshot(peer, current, 'snapshot', true)
            tellCompany(active.roomId)
            if (options.media) {
              const role = roomRole(current.access, active.actor.id)
              send(peer, { type: 'media-self', roomId: active.roomId, peerId: peer.id,
                canHost: role === 'owner' || role === 'editor' })
            }
            const media = sharedMedia.get(active.roomId)
            if (media && await mediaHost(active.roomId, media)) await mediaInvitation(peer, media)
          })
          return
        }
        const session = peer.session
        await serialize(session.roomId, async () => {
          if (peer.closed) return
          // The heartbeat renews a session on every passed access check, so this
          // one went five minutes without any. Close it for a fresh ticket like
          // the heartbeat does, never answer with "forbidden", which the client
          // must read as access withdrawn.
          if (session.until <= Date.now()) { drop(peer); return }
          const sort = () => {
            interactionCommand = ['hold', 'move', 'release', 'character-step'].includes(message?.type)
            chatCommand = message?.type === 'chat-send'
            sharedMediaCommand = typeof message?.type === 'string' && message.type.startsWith('media-')
            privateVoiceCommand = typeof message?.type === 'string' && message.type.startsWith('voice-')
            skyCommand = message?.type === 'sky'
            companyAsk = ['invite-make', 'invite-end', 'guest-out'].includes(message?.type)
          }
          if (session.guest) { sort(); await guestCommand(peer, session, message); return }
          const db = await refresh(session)
          if (session.preview) {
            // Only explicit read-only resync is supported. No pose, chat,
            // voice, media, lease, scene edit or gameplay command can enter
            // the native room's routing/authority paths.
            if (message?.type !== 'sync') fail('forbidden', 'Private preview is read-only')
            exact(message, ['type'])
            try { send(peer, await previewFrame(session, db)) } catch { drop(peer) }
            return
          }
          // A revoked membership or reference must not be allowed to mutate.
          const current = await db.read(session.roomId, session.actor.id)
          sort()
          if (companyAsk) await companyCommand(peer, session, current, message)
          else if (privateVoiceCommand) {
            let command: VoiceCommand
            try { command = parseVoiceCommand(message) } catch { return fail('invalid', 'Invalid voice command') }
            await voiceCommand(peer, session, command)
          } else if (sharedMediaCommand) {
            await mediaCommand(peer, session, current, parseMediaCommand(message))
          } else if (chatCommand) {
            await say(peer, session, message)
          } else if (message?.type === 'desktop-watch') {
            // Opt in to notices about the virtual PC desktop for this room.
            exact(message, ['type'])
            peer.desktopWatch = true
            send(peer, desktopNotice(peer))
          } else if (message?.type === 'sync') {
            exact(message, ['type'])
            snapshot(peer, await db.read(session.roomId, session.actor.id), 'snapshot', true)
          } else if (message?.type === 'commit') {
            const cmd = exact(message, ['type', 'edit'])
            const edit = parseRevision(cmd.edit)
            if (!session.actor.admin && edit.scene.objects.some(o => o.asset && parseMeshReference(o.asset) &&
                !current.scene.objects.some(old => old.id === o.id && old.asset?.id === o.asset?.id && old.asset?.revision === o.asset?.revision)))
              fail('forbidden', 'Admin catalog placement required')
            await db.commit(session.roomId, edit, session.actor.id)
            leases.invalidate(session.roomId)
            await distribute(session.roomId)
          } else if (message?.type === 'restore') {
            const cmd = exact(message, ['type', 'revision', 'baseRevision'])
            await db.restore(session.roomId, cmd.revision, cmd.baseRevision, session.actor.id)
            leases.invalidate(session.roomId)
            await distribute(session.roomId)
          } else if (message?.type === 'sky') {
            // The room's default sky (t-105): one allowlisted environment field, owner only.
            // Only the look is stored; each client derives motion and pulses for itself.
            const cmd = exact(message, ['type', 'baseRevision', 'sky'])
            if (roomRole(current.access, session.actor.id) !== 'owner') fail('forbidden', 'Only the room owner sets the sky')
            if (cmd.baseRevision !== current.revision) fail('conflict', 'Revision changed')
            let sky: ReturnType<typeof parseSky>
            try { sky = parseSky(cmd.sky) } catch { return fail('invalid', 'Invalid sky') }
            if (!sky) fail('invalid', 'Unsupported sky version')
            await db.commit(session.roomId, { baseRevision: current.revision, name: current.name, access: current.access,
              scene: { ...current.scene, environment: { background: current.scene.environment.background,
                ambient: current.scene.environment.ambient, sky } } }, session.actor.id)
            leases.invalidate(session.roomId)
            await distribute(session.roomId)
          } else if (message?.type === 'hold') {
            const cmd = exact(message, ['type', 'objectId', 'baseRevision'])
            const role = roomRole(current.access, session.actor.id)
            const object = current.scene.objects.find(o => o.id === cmd.objectId)
            if ((role !== 'owner' && role !== 'editor') || object?.interaction !== 'move') fail('forbidden', 'Movable editor object required')
            if (cmd.baseRevision !== current.revision) fail('conflict', 'Revision changed')
            const until = leases.claim(session.roomId, object!.id, peer.id, current.revision, Date.now())
            send(peer, { type: 'held', objectId: object!.id, revision: current.revision, until })
          } else if (message?.type === 'release') {
            const cmd = exact(message, ['type', 'objectId'])
            if (typeof cmd.objectId !== 'string') fail('invalid', 'Invalid object')
            leases.release(session.roomId, cmd.objectId, peer.id)
            send(peer, { type: 'released', objectId: cmd.objectId })
          } else if (message?.type === 'move' || message?.type === 'character-step') {
            const cmd = exact(message, ['type', 'objectId', 'baseRevision', 'position'])
            if (cmd.baseRevision !== current.revision) fail('conflict', 'Revision changed')
            const target = cmd.type === 'character-step'
              ? characterStep(current, session.actor.id, cmd.objectId, cmd.position)
              : { ...moveTarget(current, session.actor.id, cmd.objectId, cmd.position), rotation: undefined }
            leases.require(session.roomId, target.object.id, peer.id, current.revision, Date.now())
            const objects = current.scene.objects.map(o => o.id === target.object.id
              ? { ...o, transform: { ...o.transform, position: target.position, rotation: target.rotation ?? o.transform.rotation } } : o)
            await db.commit(session.roomId, { baseRevision: current.revision, name: current.name,
              access: current.access, scene: { ...current.scene, objects } }, session.actor.id)
            leases.invalidate(session.roomId)
            await distribute(session.roomId)
          } else fail('invalid', 'Unknown command')
        })
      } catch (error) {
        if (!peer.session) drop(peer)
        else send(peer, { type: 'error', code: error instanceof SyntaxError ? 'invalid' : publicCode(error),
          ...(interactionCommand ? { scope: 'interaction' } : chatCommand ? { scope: 'chat' } : sharedMediaCommand ? { scope: 'media' } : privateVoiceCommand ? { scope: 'voice' } : skyCommand ? { scope: 'sky' } : companyAsk ? { scope: 'company' } : {}) })
      } finally { peer.busy = false }
    })
  })
  // Full, bounded latest-value roster avoids replaying packet backlogs. Only
  // authorized sockets that opted into pose sharing receive ephemeral data.
  const presence = setInterval(() => {
    const now = Date.now()
    const rooms = new Map<string, Peer[]>()
    for (const peer of peers) {
      if (!peer.session || peer.session.preview || peer.closed || !peer.subscribed || peer.session.until <= now || peer.busy || peer.checking) continue
      // Never broadcast a roster during a serialized room mutation/revalidation.
      if (roomQueues.has(peer.session.roomId)) continue
      const list = rooms.get(peer.session.roomId) ?? []
      list.push(peer)
      rooms.set(peer.session.roomId, list)
    }
    for (const list of rooms.values()) {
      for (const peer of list) {
        if (peer.socket.bufferedAmount > 64 * 1024) continue
        const players = list.filter(p => p !== peer && p.revision === peer.revision && p.lastPose &&
          p.lastPose.revision === peer.revision && now - p.lastPose.at <= 3000)
          .map(p => ({ id: p.id, sequence: p.lastPose!.sequence, pose: p.lastPose!.pose,
            ...(p.session?.appearance ? { appearance: p.session.appearance } : {}) }))
        send(peer, { type: 'presence', revision: peer.revision, self: peer.id, players })
      }
    }
  }, 100)
  presence.unref()
  const heartbeat = setInterval(() => {
    expireTickets()
    sprintRuns.prune()
    leases.prune(Date.now())
    for (const peer of peers) {
      if (peer.socket.readyState !== WebSocket.OPEN) continue
      if (!peer.alive) { peer.socket.terminate(); continue }
      peer.alive = false
      peer.socket.ping()
      if (!peer.session || peer.busy || peer.checking) continue
      const session = peer.session
      if (session.guest) {
        if (!mayStay(session.guest)) { drop(peer); continue }
        desk.seen(session.guest); session.until = Date.now() + sessionMs
        // A change that did not reach them when it was made.
        if (roomPeers(session.roomId).some(other => other.revision > peer.revision)) void serialize(session.roomId, async () => { const scene = await guestScene(session.roomId); if (scene && peer.session === session) snapshot(peer, scene, 'revision') }).catch(() => {})
        continue
      }
      peer.checking = true
      void serialize(session.roomId, async () => {
        try {
          // Each passed check of the account, its role and this room's access
          // renews the session, so a connected player is never dropped for
          // staying. A refused check still drops the peer at once (below).
          const checkedAt = Date.now()
          const db = await refresh(session)
          if (session.preview) { await previewFrame(session, db); session.until = checkedAt + sessionMs; return }
          const current = await db.read(session.roomId, session.actor.id)
          session.until = checkedAt + sessionMs
          peer.owner = roomRole(current.access, session.actor.id) === 'owner'
          snapshot(peer, current, 'revision')
          maybeRefreshAppearance(peer, session)
          const song = songs.of(session.roomId)
          if (song?.listeners.has(peer.id) && !songAsked.has(peer)) void songAsk(song, peer, true)
          const media = sharedMedia.get(session.roomId)
          if (media && media.members.has(peer.id)) {
            if (await mediaAuthorized(peer, media, media.state.hostPeerId === peer.id)) {
              if (peer.mediaBehind) { peer.mediaBehind = false; send(peer, media.state) }
            } else if (media.state.hostPeerId === peer.id) mediaEnd(session.roomId, media)
            else { sharedMedia.leave(media, peer.id); send(peer, { type: 'media-ended', sessionId: media.state.sessionId }) }
          }
        } catch (error) {
          // A refusal ends the visit at once. When Kind Robots gave no answer
          // the peer stays, unrenewed, until the session limit since its last
          // passed check; then the check above fails as expired. Meanwhile
          // every command is still checked, and refused while unanswered.
          if (!noAnswer(error)) drop(peer)
        }
      }).finally(() => { peer.checking = false })
    }
    // Desktop sessions are re-checked like room sessions: the account must
    // still be signed in, still an admin (to control) and still in the room.
    for (const record of desktopSockets) {
      if (record.socket.readyState !== WebSocket.OPEN) continue
      if (!record.alive) { record.socket.terminate(); continue }
      record.alive = false
      record.socket.ping()
      const session = record.session, conn = record.conn
      if (!session || !conn || record.checking) continue
      record.checking = true
      void (async () => {
        try {
          const actor = await authenticate(session.bearer)
          if (actor.id !== session.actor.id || (session.role === 'owner' && !actor.admin)) fail('forbidden', 'Desktop access changed')
          await store({ ...session, until: Date.now() + sessionMs }).read(session.roomId, actor.id)
        } catch { if (record.conn === conn) desktopDrop(record, 'denied') }
      })().finally(() => { record.checking = false })
    }
    // Players are re-checked too. No answer from Kind Robots is not a no: the game goes on for a while.
    for (const record of gameSockets) {
      if (record.socket.readyState !== WebSocket.OPEN) continue
      if (!record.alive) { record.socket.terminate(); continue }
      record.alive = false
      record.socket.ping()
      const seat = record.seat
      if (!seat || !record.conn || record.checking) continue
      record.checking = true
      void authenticate(seat.bearer).then(actor => {
        record.refused = undefined
        if (actor.id !== seat.actorId) games!.deny(seat.actorId)
      }, error => {
        if (!noAnswer(error) || Date.now() - (record.refused ??= Date.now()) > sessionMs) games!.deny(seat.actorId)
      }).finally(() => { record.checking = false })
    }
    for (const game of liveGames) game.beat(Math.max(10_000, heartbeatMs * 1.5))
    // The owner's desktop does not outlive their visit to the room.
    const owner = desktop?.ownerSession()
    if (!owner || roomPeers(owner.roomId).some(peer => peer.session!.actor.id === owner.actorId)) desktopOwnerMissing = 0
    else {
      desktopOwnerMissing ||= Date.now()
      if (Date.now() - desktopOwnerMissing >= desktopGraceMs) { desktopOwnerMissing = 0; desktop!.endOwner('owner-left') }
    }
  }, heartbeatMs)
  heartbeat.unref()
  return {
    server,
    async listen(port = 8787, host = '127.0.0.1') {
      if (!options.tls && !['127.0.0.1', '::1'].includes(host)) throw new Error('TLS required outside loopback')
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, host, () => { server.off('error', reject); resolve() })
      })
      return server.address()
    },
    async close() {
      closing = true
      if (wizRewardTimer) clearInterval(wizRewardTimer)
      desktop?.shutdown()
      desktopTickets.clear()
      games?.shutdown()
      gameTickets.clear()
      for (const record of gameSockets) record.socket.terminate()
      for (const game of liveGames) game.shutdown()
      await Promise.allSettled([...wizRewardWrites])
      for (const record of desktopSockets) record.socket.terminate()
      playback?.close(); bookPlaces?.close(); comicPlaces?.close()
      options.plex?.close()
      sharedMedia.clear(); songs.clear()
      sprintRuns.clear()
      voiceMembers.clear()
      voiceRates.clear()
      clearInterval(heartbeat)
      clearInterval(gearHeartbeat)
      for (const socket of gwss.clients) socket.terminate()
      await new Promise<void>(resolve => gwss.close(() => resolve()))
      clearInterval(presence)
      tickets.clear()
      for (const peer of peers) { peer.session = undefined; peer.socket.terminate() }
      await new Promise<void>(resolve => wss.close(() => resolve()))
      await new Promise<void>(resolve => dwss.close(() => resolve()))
      await new Promise<void>(resolve => pwss.close(() => resolve()))
      for (const game of liveGames) await game.closed()
      await new Promise<void>(resolve => server.close(() => resolve()))
    },
  }
}

