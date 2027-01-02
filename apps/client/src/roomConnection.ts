import { parseBuiltCharacters } from '../../../packages/scene-protocol/built-character'
import type { BuiltCharacter, CastCommand } from '../../../packages/scene-protocol/built-character'
import { parseMeshChoices, MAX_MESH_BYTES } from '../../../packages/scene-protocol/mesh-catalog'
import type { MeshChoice, MeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog'
import { parseArtCollectionChoices } from './artCollectionState'
import type { ArtCollectionChoice } from './artCollectionState'
import { parseManifestation } from '../../../packages/scene-protocol/manifestation'
import type { Manifestation } from '../../../packages/scene-protocol/manifestation'
import { parseSnapshot, roomIdentifier } from '../../../packages/scene-protocol/index'
import { chatText, parseChatMessage, parseChatAck } from '../../../packages/scene-protocol/chat'
import type { ChatMessage } from '../../../packages/scene-protocol/chat'
import { parseMediaCommand, parseMediaEvent } from '../../../packages/scene-protocol/media'
import { parseVoiceCommand, parseVoiceEvent } from '../../../packages/scene-protocol/voice'
import type { VoiceCommand, VoiceEvent } from '../../../packages/scene-protocol/voice'
import type { MediaCommand, MediaEvent } from '../../../packages/scene-protocol/media'
import { parseGuestPresentation, type GuestPresentationEvent } from './guestPresentation'
import { parseSongEvent } from '../../../packages/scene-protocol/together'
import type { SongCommand, SongEvent } from '../../../packages/scene-protocol/together'
import { parsePresenceFrame } from '../../../packages/scene-protocol/presence'
import { parseDesktopShare } from '../../../packages/scene-protocol/desktop'
import type { DesktopShareNotice } from '../../../packages/scene-protocol/desktop'
import type { TableCard as WizCard } from '../../../packages/wizbattle/wire'
import type { TableCard as HuntCard } from '../../../packages/finders-keepers/wire'
import { parseCompany } from '../../../packages/scene-protocol/guests'
import type { Company, CompanyCommand } from '../../../packages/scene-protocol/guests'
import type { PlayerPose, PresenceFrame } from '../../../packages/scene-protocol/presence'
import type { Snapshot, Vec3 } from '../../../packages/scene-protocol/index'
import type { SkySpec } from '../../../packages/scene-protocol/sky'
import { MAX_WALK_STEPS, nextWalkStep, nextFollowStep } from './characterStepTarget'
import { AvatarAccountClient } from './avatarAccountClient'
import { AvatarDraft } from './avatarDraft'
import { CompanionRoster } from './companionRoster'
import { CompanionChatClient } from './companionChatClient'
import { MessagesClient } from './messagesClient'

export type ManifestationChoice = { id: string; revision: number; styleKit: { id: string; revision: number } }
import type { SprintTransport } from '../../../packages/cube-world/sprintReceipt'

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'denied' | 'disconnected'

export function serviceOrigin(value: string): string {
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Use a trusted HTTPS room service origin')
  }
  return url.origin
}

/** How long to wait before asking a busy room service again. */
const BUSY_RETRY_MS = 200

export class RoomConnection {
  private socket?: WebSocket
  private desktopTold?: WebSocket
  private timer?: number
  private abort?: AbortController
  private generation = 0
  private failures = 0
  /** The room service is up, but Kind Robots is not answering it, so it cannot let anyone in. */
  waitingForKindRobots = false
  /** For a guest: whoever invited them is not in the room, and it is closed until they are. */
  waitingForHost = false
  private revision = 0
  private sequence = 0
  private lastPoseAt = 0
  private pending?: { objectId: string; revision: number; position: Vec3; command: 'move' | 'character-step'; phase: 'hold' | 'move'; timer: number }
  private walk?: { objectId: string; target: Vec3 | (() => Vec3 | null); remaining: number; timer?: number }
  private pendingChat?: { nonce: string; timer: number }
  private credentials?: { origin: string; room: string; bearer: string }
  // The avatar editor can share this private transport without receiving JWTs.
  // A room revision does not invalidate an account operation; a socket or
  // identity replacement does, including reconnect with the same token.
  private accountScope() {
    const credentials = this.credentials, socket = this.socket, generation = this.generation
    if (!credentials || !socket || !this.revision || socket.readyState !== WebSocket.OPEN) return null
    return { origin: credentials.origin, bearer: credentials.bearer,
      current: () => this.credentials === credentials && this.socket === socket &&
        this.generation === generation && this.revision > 0 && socket.readyState === WebSocket.OPEN }
  }
  resourceScope(publicOnly: boolean) {
    const scope = this.accountScope()
    return scope ? { origin: scope.origin, bearer: publicOnly ? '' : scope.bearer } : null
  }
  readonly avatarAccount = new AvatarAccountClient(() => this.accountScope())
  /** Serendipity and Sabrina's saved looks, over the same private transport. */
  readonly companions = new CompanionRoster(() => this.accountScope())
  readonly avatarDraft = new AvatarDraft(this.avatarAccount)
  /** Talking with the sisters, one turn at a time, over the same private transport. */
  readonly companionChat = new CompanionChatClient(() => this.accountScope())
  /** An administrator's own conversations and voice notes, over the same private transport. */
  readonly messages = new MessagesClient(() => this.accountScope())
  /** Virtual PC desktop: whether it is available, hostable and shared in this room (null when the room is gone). */
  onDesktopShare: (notice: DesktopShareNotice | null) => void = () => {}
  /**
   * Ask the room service to keep this page told about the virtual PC desktop.
   * Once told, this socket stays told: asking again on every scene revision
   * kept it busy, and the player's next move could be answered "try again".
   */
  watchDesktop() {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) return false
    if (this.desktopTold === ws) return true
    ws.send(JSON.stringify({ type: 'desktop-watch' }))
    return true
  }
  /** What is open in this room to play together (null when the room is gone), once asked for. */
  onWizOpen: (tables: WizCard[] | null) => void = () => {}
  onHuntOpen: (tables: HuntCard[] | null) => void = () => {}
  private gamesTold?: WebSocket
  /** Who is in the room, and for its owner the link that friends come by (null when the room is gone). */
  onCompany: (company: Company | null) => void = () => {}
  onCompanyRefused: () => void = () => {}
  private companyTold?: WebSocket
  /** Music somebody plays for the whole room (together.ts). */
  onGuestPresentation: (event: GuestPresentationEvent | null) => void = () => {}
  async openGuestPresentation(handle: string, signal: AbortSignal) {
    const source = this.credentials
    if (!source || !this.revision || !/^[0-9a-f]{32}$/.test(handle)) throw Error('Unavailable')
    const reply = await fetch(source.origin + '/media/presentation/' + handle, { method: 'POST',
      headers: { Authorization: 'Bearer ' + source.bearer }, credentials: 'include', cache: 'no-store', redirect: 'error', signal })
    if (!reply.ok || this.credentials !== source) throw Error('Unavailable')
    const { path, expiresAt } = await reply.json()
    if (typeof path !== 'string' || !/^\/media\/playback\/[0-9a-f]{32}$/.test(path) || !Number.isFinite(expiresAt))
      throw Error('Invalid guest grant')
    return { url: source.origin + path, expiresAt }
  }
  onSong: (event: SongEvent) => void = () => {}
  onSongRefused: () => void = () => {}
  sendSong(command: SongCommand): boolean {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) return false
    ws.send(JSON.stringify(command))
    return true
  }
  watchCompany() {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || this.companyTold === ws) return
    this.companyTold = ws
    ws.send(JSON.stringify({ type: 'company-watch' }))
  }
  sendCompany(command: CompanyCommand): boolean {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(command))
    return true
  }
  watchGames() {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) return false
    if (this.gamesTold === ws) return true
    this.gamesTold = ws
    for (const type of ['wiz-watch', 'hunt-watch']) ws.send(JSON.stringify({ type }))
    return true
  }
  constructor(private readonly update: (snapshot: Snapshot | null) => void,
    private readonly state: (status: ConnectionState) => void,
    private readonly presence: (frame: PresenceFrame | null) => void = () => {},
    private readonly interaction: (message: string) => void = () => {},
    private readonly chat: (message: ChatMessage | null) => void = () => {},
    private readonly chatState: (message: string, busy: boolean) => void = () => {},
    private readonly media: (message: MediaEvent | null) => void = () => {},
    private readonly mediaError: (code: string) => void = () => {},
    private readonly voice: (event: VoiceEvent | null) => void = () => {},
    private readonly voiceError: (code: string) => void = () => {},
    private readonly walkState: (active: boolean) => void = () => {}) {}

  private async roomReadRequest(path: 'manifestation-list' | 'manifestation-preview' | 'art-collections' | 'mesh-catalog' | 'guestbook' | 'toy-scores', body: object, signal?: AbortSignal): Promise<unknown> {
    const credentials = this.credentials
    const socket = this.socket
    const generation = this.generation
    const revision = this.revision
    if (!credentials || !revision || !socket || socket.readyState !== WebSocket.OPEN) throw new Error('Room disconnected')
    const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error('Room read refused')
    const data = await response.json()
    if (signal?.aborted || generation !== this.generation || socket !== this.socket || socket.readyState !== WebSocket.OPEN ||
      this.revision !== revision || (path !== 'guestbook' && path !== 'toy-scores' && data?.roomRevision !== revision)) throw new Error('Room changed')
    return data
  }

  /** The room's own boards for the items of the Assets tab. */
  async toyScores(body: object): Promise<unknown> { return this.roomReadRequest('toy-scores', body) }
  async guestbook(body: object): Promise<unknown> {
    return this.roomReadRequest('guestbook', body)
  }

  async listMeshes(before: number | null, signal?: AbortSignal): Promise<{ items: MeshChoice[]; next: number | null }> {
    const data = await this.roomReadRequest('mesh-catalog', { baseRoomRevision: this.revision, before }, signal) as { items?: unknown; next?: unknown }
    const next = data.next ?? null
    if (next !== null && (typeof next !== 'number' || !Number.isSafeInteger(next) || next < 1 || next > 2147483647 || (before !== null && next >= before))) throw Error('Invalid catalog position')
    return { items: parseMeshChoices(data.items), next }
  }
  async placeMesh(choice: MeshChoice) {
    const result = await this.meshRequest('mesh-place', { id: choice.id, sha256: choice.sha256 })
    const data = await result.json()
    if (typeof data.objectId !== 'string' || !/^prop-[0-9a-f-]{36}$/.test(data.objectId)) throw Error('Invalid placement receipt')
    return data.objectId as string
  }
  async transformMesh(objectId: string, action: MeshTransformAction) {
    await this.meshRequest('mesh-transform', { objectId, action })
  }
  /** The signed-in maker's own characters that can stand here. */
  async listCharacters(): Promise<BuiltCharacter[]> {
    const data = await (await this.meshRequest('cast', { action: 'list' })).json() as { characters?: unknown }
    return parseBuiltCharacters(data.characters)
  }
  async cast(command: Exclude<CastCommand, { action: 'list' }>) {
    await this.meshRequest('cast', command)
  }
  async readRoomMesh(objectId: string, revision: number) {
    const response = await this.meshRequest('mesh-model', { objectId }, revision)
    const size = Number(response.headers.get('content-length'))
    if (!Number.isSafeInteger(size) || size < 1 || size > MAX_MESH_BYTES) throw Error('Invalid mesh size')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength !== size || this.revision !== revision) throw Error('Mesh changed')
    return bytes
  }
  private async meshRequest(path: 'mesh-model' | 'mesh-place' | 'mesh-transform' | 'cast', body: object, revision = this.revision) {
    const credentials = this.credentials, generation = this.generation, socket = this.socket
    if (!credentials || !revision || revision !== this.revision || socket?.readyState !== WebSocket.OPEN) throw Error('Room disconnected')
    const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, baseRoomRevision: revision }), credentials: 'omit', redirect: 'error',
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    })
    if (!response.ok || generation !== this.generation || socket !== this.socket) throw Error('Mesh request refused')
    return response
  }

  async listArtCollections(signal?: AbortSignal): Promise<ArtCollectionChoice[]> {
    const data = await this.roomReadRequest('art-collections', { baseRoomRevision: this.revision }, signal) as { items?: unknown }
    return parseArtCollectionChoices(data.items)
  }

  async listManifestations(): Promise<ManifestationChoice[]> {
    const data = await this.roomReadRequest('manifestation-list', {}) as { items?: unknown }
    if (!Array.isArray(data.items) || data.items.length > 64) throw new Error('Invalid manifestation list')
    const identifier = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v)
    const rev = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
    const items = data.items.map(item => {
      if (!item || !identifier(item.id) || !rev(item.revision) || !identifier(item.styleKit?.id) ||
          !rev(item.styleKit?.revision)) throw new Error('Invalid manifestation choice')
      return { id: item.id, revision: item.revision, styleKit: { id: item.styleKit.id, revision: item.styleKit.revision } }
    })
    if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Duplicate manifestation')
    return items
  }

  async previewManifestation(choice: ManifestationChoice): Promise<Manifestation> {
    const room = this.credentials?.room
    const data = await this.roomReadRequest('manifestation-preview',
      { baseRoomRevision: this.revision, id: choice.id, revision: choice.revision }) as { manifestation?: unknown }
    const m = parseManifestation(data.manifestation)
    if (m.roomId !== room || m.id !== choice.id || m.revision !== choice.revision ||
        m.styleKit.id !== choice.styleKit.id || m.styleKit.revision !== choice.styleKit.revision) throw new Error('Manifestation mismatch')
    return m
  }

  // A private, read-only preview connection never replaces the native room
  // socket, broadcasts a pose or obtains media/game/interaction authority.
  async openManifestationPreview(choice: ManifestationChoice, signal: AbortSignal,
      onLost: () => void): Promise<{ manifestation: Manifestation; instanceId: string }> {
    const credentials = this.credentials, native = this.socket
    const generation = this.generation, revision = this.revision
    const current = () => !signal.aborted && !!credentials && !!revision &&
      this.generation === generation && this.socket === native &&
      native?.readyState === WebSocket.OPEN && this.revision === revision
    if (!current() || !credentials || !native) throw Error('Room disconnected')
    const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/manifestation-ticket', {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseRoomRevision: revision, id: choice.id, revision: choice.revision }),
      credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    })
    if (!response.ok || !current()) throw Error('Preview admission refused')
    const data = await response.json()
    if (!current() || typeof data?.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.ticket))
      throw Error('Invalid preview ticket')
    const endpoint = new URL('/socket', credentials.origin)
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(endpoint)
      let settled = false, closed = false
      const timer = window.setTimeout(() => close(), 15000)
      function close() {
        if (closed) return
        closed = true
        window.clearTimeout(timer)
        signal.removeEventListener('abort', close)
        native!.removeEventListener('close', close)
        ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null
        ws.close()
        if (!settled) reject(Error('Preview unavailable'))
        else if (!signal.aborted) onLost()
      }
      signal.addEventListener('abort', close, { once: true })
      native.addEventListener('close', close, { once: true })
      ws.onopen = () => {
        if (!current()) { close(); return }
        ws.send(JSON.stringify({ type: 'join', ticket: data.ticket }))
      }
      ws.onerror = ws.onclose = close
      ws.onmessage = event => {
        try {
          if (!current() || settled || typeof event.data !== 'string' || event.data.length > 1024 * 1024) throw Error('Invalid preview frame')
          const frame = JSON.parse(event.data)
          if (frame.type !== 'manifestation-preview-snapshot' || frame.roomRevision !== revision ||
              typeof frame.instanceId !== 'string' || !/^[0-9a-f]{32}$/.test(frame.instanceId) ||
              Object.keys(frame).length !== 4) throw Error('Invalid preview scope')
          const m = parseManifestation(frame.manifestation)
          if (m.roomId !== credentials.room || m.id !== choice.id || m.revision !== choice.revision ||
              m.styleKit.id !== choice.styleKit.id || m.styleKit.revision !== choice.styleKit.revision)
            throw Error('Manifestation mismatch')
          settled = true
          window.clearTimeout(timer)
          resolve({ manifestation: m, instanceId: frame.instanceId })
        } catch { close() }
      }
      if (!current()) close()
    })
  }

  sprintTransport(): SprintTransport {
    const available = () => !!this.credentials && this.revision > 0 && this.socket?.readyState === WebSocket.OPEN
    const request = async (route: 'sprint-start' | 'sprint-submit' | 'sprint-cancel' | 'sprint-leaderboard' | 'sprint-withdraw', payload: unknown) => {
      const credentials = this.credentials, socket = this.socket, generation = this.generation, revision = this.revision
      if (!available() || !credentials || !socket) throw Error('Room not connected')
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/' + route, {
        method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok || generation !== this.generation || socket !== this.socket ||
          revision !== this.revision || socket.readyState !== WebSocket.OPEN) throw Error('Sprint request unavailable')
      const body: unknown = await response.json()
      if (generation !== this.generation || socket !== this.socket || revision !== this.revision ||
          socket.readyState !== WebSocket.OPEN) throw Error('Sprint scope changed')
      return body
    }
    return { available, start: payload => request('sprint-start', payload), submit: payload => request('sprint-submit', payload), cancel: runId => request('sprint-cancel',{runId}), leaderboard: payload => request('sprint-leaderboard',payload), withdraw: payload => request('sprint-withdraw',payload) }
  }

  async characterIdentity(objectId: string, characterId: number): Promise<string | null> {
    const credentials = this.credentials, socket = this.socket, generation = this.generation, revision = this.revision
    if (!credentials || !revision || !socket || socket.readyState !== WebSocket.OPEN) return null
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/character-identity', {
        method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseRoomRevision: revision, objectId }), credentials: 'omit',
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return null
      const data = await response.json()
      if (this.generation !== generation || this.socket !== socket || socket.readyState !== WebSocket.OPEN ||
          this.revision !== revision || data?.roomRevision !== revision || data.objectId !== objectId ||
          data.characterId !== characterId || Object.keys(data).length !== 4 || typeof data.name !== 'string' ||
          !data.name.trim() || data.name.length > 100 ||
          /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(data.name)) return null
      return data.name
    } catch { return null }
  }

  async authorizeCubeWorld(): Promise<boolean> {
    const credentials = this.credentials
    const socket = this.socket
    const generation = this.generation
    const revision = this.revision
    if (!credentials || !revision || !socket || socket.readyState !== WebSocket.OPEN) return false
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/cube-world', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return false
      const body = await response.json()
      return generation === this.generation && socket === this.socket &&
        socket.readyState === WebSocket.OPEN && this.revision === revision &&
        body?.destination === 'cube-world' && body.roomId === credentials.room &&
        body.revision === revision && Object.keys(body).length === 3
    } catch { return false }
  }

  async authorizeArtSorter(): Promise<boolean> {
    const credentials = this.credentials
    const socket = this.socket
    const generation = this.generation
    if (!credentials || !this.revision || !socket || socket.readyState !== WebSocket.OPEN) return false
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/art-sorter', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return false
      const body = await response.json()
      return generation === this.generation && socket === this.socket &&
        socket.readyState === WebSocket.OPEN && this.revision > 0 &&
        body?.destination === 'art-sorter' && Object.keys(body).length === 1
    } catch { return false }
  }

  sendVoice(command: VoiceCommand): boolean {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) return false
    ws.send(JSON.stringify(parseVoiceCommand(command)))
    return true
  }

  sendMedia(command: MediaCommand): boolean {
    const ws = this.socket
    if (!this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) return false
    ws.send(JSON.stringify(parseMediaCommand(command)))
    return true
  }

  private finishChat(message: string) {
    if (!this.pendingChat) return
    window.clearTimeout(this.pendingChat.timer)
    this.pendingChat = undefined
    this.chatState(message, false)
  }

  sendChat(text: string): boolean {
    const ws = this.socket
    if (this.pendingChat || this.pending || this.walk || !this.revision || !ws || ws.readyState !== WebSocket.OPEN ||
        ws.bufferedAmount > 64 * 1024) return false
    const nonce = crypto.randomUUID().replaceAll('-', '')
    const content = chatText(text)
    this.pendingChat = { nonce, timer: window.setTimeout(() => this.finishChat('Delivery unknown; not retried'), 15000) }
    this.chatState('Sending…', true)
    ws.send(JSON.stringify({ type: 'chat-send', nonce, text: content }))
    return true
  }

  private finishMove(message: string, confirmed?: Snapshot) {
    if (!this.pending) return
    window.clearTimeout(this.pending.timer)
    this.pending = undefined
    if (this.walk) {
      const walk = this.walk
      if (!confirmed) { this.stopCharacterWalk(message); return }
      walk.timer = window.setTimeout(() => {
        if (this.walk !== walk) return
        walk.timer = undefined
        this.advanceWalk(confirmed)
      }, 350)
      this.interaction(typeof walk.target === 'function' ? 'Following you…' : 'Walking toward selected destination…')
      return
    }
    this.interaction(message)
  }

  stopCharacterWalk(message = 'Walk stopped; a submitted step may still complete') {
    const walk = this.walk
    if (!walk) return
    this.walk = undefined
    window.clearTimeout(walk.timer)
    this.walkState(false)
    if (this.pending?.phase === 'hold') {
      const pending = this.pending
      window.clearTimeout(pending.timer)
      this.pending = undefined
      const ws = this.socket
      if (ws?.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'release', objectId: pending.objectId }))
    }
    this.interaction(message)
  }

  requestCharacterWalk(snapshot: Snapshot, objectId: string, target: Vec3) {
    return this.startCharacterWalk(snapshot, objectId, [...target])
  }

  requestCharacterFollow(snapshot: Snapshot, objectId: string, localPlayer: () => Vec3 | null) {
    return this.startCharacterWalk(snapshot, objectId, localPlayer)
  }

  private startCharacterWalk(snapshot: Snapshot, objectId: string, target: Vec3 | (() => Vec3 | null)) {
    if (this.walk || this.pending || this.pendingChat || !this.revision ||
        snapshot.revision !== this.revision || snapshot.roomId !== this.credentials?.room ||
        this.socket?.readyState !== WebSocket.OPEN || document.hidden) return false
    this.walk = { objectId, target, remaining: MAX_WALK_STEPS }
    this.walkState(true)
    this.advanceWalk(snapshot)
    return true
  }

  private advanceWalk(snapshot: Snapshot) {
    const walk = this.walk
    if (!walk) return
    if (snapshot.revision !== this.revision || snapshot.roomId !== this.credentials?.room || document.hidden) {
      this.stopCharacterWalk('Walk stopped because the room or visibility changed')
      return
    }
    const following = typeof walk.target === 'function'
    const next = typeof walk.target === 'function'
      ? nextFollowStep(snapshot, walk.objectId, walk.target(), walk.remaining)
      : nextWalkStep(snapshot, walk.objectId, walk.target, walk.remaining)
    if (next.kind !== 'step') {
      this.stopCharacterWalk(next.kind === 'arrived' ? (following ? 'Character is nearby' : 'Walk destination reached') :
        next.kind === 'limit' ? (following ? 'Follow step limit reached; select the character again' :
          'Walk step limit reached; choose another destination') : 'Walk target unavailable')
      return
    }
    walk.remaining--
    if (!this.beginMove(walk.objectId, next.position, 'character-step'))
      this.stopCharacterWalk('Walk interrupted; select the character again')
  }

  /** What became of a request to change the room's sky, in words for the person who asked. */
  skyStatus: (message: string) => void = () => {}
  private skyTimer?: number
  /** Ask the room service to make `sky` the room's default sky. The service refuses anyone but the room owner. */
  requestSky(sky: SkySpec) {
    const ws = this.socket
    window.clearTimeout(this.skyTimer)
    if (this.pending || !this.revision || !ws || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 64 * 1024) {
      this.skyStatus('Room busy or not connected; try again')
      return false
    }
    const revision = this.revision
    ws.send(JSON.stringify({ type: 'sky', baseRevision: revision, sky }))
    this.skyStatus('Saving the room sky…')
    // A room service from before this command answers with an unscoped error; do not wait forever.
    this.skyTimer = window.setTimeout(() => {
      if (this.revision === revision) this.skyStatus('Room sky not saved. The room service may need a restart.')
    }, 6000)
    return true
  }

  requestMove(objectId: string, position: Vec3, command: 'move' | 'character-step' = 'move') {
    if (this.walk) return false
    return this.beginMove(objectId, position, command)
  }

  private beginMove(objectId: string, position: Vec3, command: 'move' | 'character-step') {
    const ws = this.socket
    if (this.pending || this.pendingChat || !this.revision || !ws || ws.readyState !== WebSocket.OPEN ||
        ws.bufferedAmount > 64 * 1024) return false
    this.pending = { objectId, position, command, revision: this.revision, phase: 'hold',
      timer: window.setTimeout(() => this.finishMove('Move timed out; check the current scene'), 7000) }
    this.interaction('Acquiring object lease…')
    this.sendPending(ws, this.pending)
    return true
  }
  /** The part of a move that is waiting for its answer: the hold first, then the move. */
  private sendPending(ws: WebSocket, { phase, command, objectId, revision, position }: NonNullable<RoomConnection['pending']>) {
    ws.send(JSON.stringify(phase === 'hold' ? { type: 'hold', objectId, baseRevision: revision }
      : { type: command, objectId, baseRevision: revision, position }))
  }

  sendPose(pose: PlayerPose) {
    const now = performance.now()
    if (!this.revision || !this.socket || this.socket.readyState !== WebSocket.OPEN ||
        this.socket.bufferedAmount > 64 * 1024 || now - this.lastPoseAt < 100) return
    this.lastPoseAt = now
    this.socket.send(JSON.stringify({ type: 'pose', revision: this.revision, sequence: ++this.sequence, pose }))
  }

  connect(endpoint: string, room: string, bearer: string) {
    const origin = serviceOrigin(endpoint)
    roomIdentifier(room)
    if (!bearer || bearer.length > 8192 || /\s/.test(bearer)) throw new Error('A human session token is required')
    this.disconnect()
    this.credentials = { origin, room, bearer }
    this.failures = 0
    this.waitingForKindRobots = this.waitingForHost = false
    void this.open(this.generation)
  }

  disconnect() {
    this.avatarDraft.clear()
    this.avatarAccount.invalidate()
    this.companions.invalidate()
    this.companionChat.invalidate()
    this.messages.signedOut()
    this.finishChat('Chat disconnected')
    this.chat(null)
    this.onCompany(null)
    this.media(null)
    this.onGuestPresentation(null)
    this.voice(null)
    this.stopCharacterWalk('Walk cancelled by disconnect')
    this.finishMove('Move cancelled by disconnect')
    window.clearTimeout(this.skyTimer)
    this.generation++
    this.credentials = undefined
    this.abort?.abort()
    window.clearTimeout(this.timer)
    if (this.socket) {
      this.socket.onmessage = null
      this.socket.onerror = null
      this.socket.close()
    }
    this.socket = undefined
    this.revision = 0
    this.sequence = 0
    this.presence(null)
    this.update(null)
    this.state('disconnected')
  }

  private retry(generation: number) {
    if (generation !== this.generation || !this.credentials) return
    this.avatarDraft.clear()
    this.avatarAccount.invalidate()
    this.companions.invalidate()
    this.companionChat.invalidate()
    this.messages.invalidate()
    this.finishChat('Chat interrupted; not retried')
    this.chat(null)
    this.onCompany(null)
    this.media(null)
    this.onGuestPresentation(null)
    this.voice(null)
    this.stopCharacterWalk('Walk interrupted; reconnecting')
    this.finishMove('Move interrupted; reconnecting')
    this.presence(null)
    this.update(null)
    this.revision = 0
    this.sequence = 0
    // While only Kind Robots is missing, keep asking every eight seconds:
    // the player should come back without taking the headset off.
    if (this.waitingForKindRobots || this.waitingForHost) this.failures = Math.min(this.failures + 1, 5)
    else if (++this.failures > 5) {
      this.disconnect()
      return
    }
    this.state('reconnecting')
    this.timer = window.setTimeout(() => void this.open(generation),
      Math.min(8000, 500 * 2 ** (this.failures - 1)))
  }

  private deny() {
    this.disconnect()
    this.state('denied')
  }

  private async open(generation: number) {
    const credentials = this.credentials
    if (!credentials || generation !== this.generation) return
    this.state(this.failures ? 'reconnecting' : 'connecting')
    const controller = new AbortController()
    this.abort = controller
    let timeout = window.setTimeout(() => controller.abort(), 15000)
    this.waitingForKindRobots = this.waitingForHost = false
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/ticket', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: controller.signal,
      })
      if (generation !== this.generation) return
      if ([401, 403, 404].includes(response.status)) { this.deny(); return }
      if (response.status === 503) {
        const reason = await response.json().catch(() => null)
        if (generation !== this.generation) return
        this.waitingForKindRobots = reason?.waitingFor === 'kind-robots'
        this.waitingForHost = reason?.waitingFor === 'host'
      }
      if (!response.ok) throw new Error('Room service unavailable')
      const body = await response.json()
      if (generation !== this.generation) return
      if (typeof body.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.ticket)) {
        throw new Error('Invalid room ticket')
      }
      const endpoint = new URL('/socket', credentials.origin)
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(endpoint)
      this.socket = ws
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => ws.close(), 15000)
      ws.onopen = () => {
        if (generation === this.generation) ws.send(JSON.stringify({ type: 'join', ticket: body.ticket }))
        else ws.close()
      }
      ws.onmessage = event => {
        if (generation !== this.generation || this.socket !== ws) return
        try {
          if (typeof event.data !== 'string' || event.data.length > 1024 * 1024) throw new Error('Invalid payload')
          const data = JSON.parse(event.data)
          if (data.type === 'chat') {
            const message = parseChatMessage(data)
            if (!this.revision || message.roomId !== credentials.room) throw new Error('Cross-room chat')
            this.chat(message)
            return
          }
          if (data.type === 'chat-ack') {
            const nonce = parseChatAck(data)
            if (this.pendingChat?.nonce === nonce) this.finishChat('Delivered to room')
            return
          }
          if (data.type === 'error') {
            if (data.scope === 'company') { this.onCompanyRefused(); return }
            if (data.scope === 'song') { this.onSongRefused(); return }
            if (data.scope === 'voice') { this.voiceError(String(data.code)); return }
            if (data.scope === 'media') { this.mediaError(String(data.code)); return }
            if (data.scope === 'sky') {
              window.clearTimeout(this.skyTimer)
              this.skyStatus(data.code === 'forbidden' ? 'Only the room owner can set the room sky'
                : data.code === 'conflict' ? 'The room changed; try again' : 'Room sky not saved; try again')
              return
            }
            if (data.scope === 'chat') {
              this.finishChat(data.code === 'conflict' ? 'Chat rate limit; try again shortly' : 'Chat rejected; try again')
              return
            }
            // The service takes one command at a time from each of us, and is still telling the others about the last
            // one: ask again shortly, for as long as the move itself may take. Giving up here ended a walk after one step.
            if (data.code === 'busy' && !data.scope && this.pending) {
              const pending = this.pending
              window.setTimeout(() => { if (this.pending === pending && this.socket === ws && ws.readyState === WebSocket.OPEN) this.sendPending(ws, pending) }, BUSY_RETRY_MS)
              return
            }
            if (data.code === 'forbidden' && data.scope !== 'interaction') this.deny()
            else this.finishMove(data.code === 'forbidden' ? 'Move denied' :
              data.code === 'conflict' ? 'Move rejected: object occupied, held or revision changed' :
                'Move rejected; try again')
            return
          }
          if (typeof data.type === 'string' && data.type.startsWith('voice-')) {
            const frame = parseVoiceEvent(data)
            if (!this.revision || frame.roomId !== credentials.room) throw Error('Invalid room voice')
            this.voice(frame)
            return
          }
          if (typeof data.type === 'string' && data.type.startsWith('song-')) {
            const event = parseSongEvent(data)
            if (!this.revision || ('roomId' in event && event.roomId !== credentials.room)) throw Error('Invalid room music')
            this.onSong(event)
            return
          }
          if (data.type === 'guest-presentation') {
            if (!this.revision) throw Error('Unavailable')
            this.onGuestPresentation(parseGuestPresentation(data))
            return
          }
          if (typeof data.type === 'string' && data.type.startsWith('media-')) {
            const frame = parseMediaEvent(data)
            if (!this.revision || ('roomId' in frame && frame.roomId !== credentials.room)) throw Error('Invalid room media')
            this.media(frame)
            return
          }
          if (data.type === 'held') {
            const pending = this.pending
            if (!pending || pending.phase !== 'hold' || data.objectId !== pending.objectId ||
                data.revision !== pending.revision || pending.revision !== this.revision ||
                !Number.isFinite(data.until)) return
            pending.phase = 'move'
            this.interaction(pending.command === 'character-step' ? 'Applying authorized character step…' : 'Applying authorized move…')
            this.sendPending(ws, pending)
            return
          }
          if (data.type === 'released') return
          if (data.type === 'desktop-share') {
            const notice = parseDesktopShare(data)
            if (!this.revision || notice.roomId !== credentials.room) throw new Error('Cross-room desktop notice')
            this.desktopTold = ws
            this.onDesktopShare(notice)
            return
          }
          if (data.type === 'wiz-open' || data.type === 'hunt-open') {
            if (!this.revision || data.roomId !== credentials.room || !Array.isArray(data.tables)) throw new Error('Cross-room game notice')
            if (data.type === 'wiz-open') this.onWizOpen(data.tables); else this.onHuntOpen(data.tables)
            return
          }
          if (data.type === 'company') {
            const company = parseCompany(data)
            if (!this.revision || company.roomId !== credentials.room) throw new Error('Cross-room company')
            this.onCompany(company)
            return
          }
          if (data.type === 'presence') {
            const frame = parsePresenceFrame(data)
            if (this.revision && frame.revision === this.revision) this.presence(frame)
            return
          }
          if (data.type !== 'snapshot' && data.type !== 'revision') throw new Error('Invalid message')
          const snapshot = parseSnapshot(data.snapshot)
          if (snapshot.roomId !== credentials.room) throw new Error('Cross-room message')
          if (!this.revision && data.type !== 'snapshot') throw new Error('Initial snapshot required')
          if (snapshot.revision <= this.revision) return
          this.presence(null)
          this.revision = snapshot.revision
          this.update(snapshot)
          if (this.pending && snapshot.revision > this.pending.revision) {
            const pending = this.pending
            const moved = snapshot.scene.objects.find(object => object.id === pending.objectId)
            const confirmed = pending.phase === 'move' && snapshot.parentRevision === pending.revision &&
              snapshot.revision === pending.revision + 1 && moved?.transform.position.every(
                (value, index) => value === pending.position[index])
            this.finishMove(confirmed ? 'Move confirmed' : 'Scene changed; select the object again', confirmed ? snapshot : undefined)
          } else if (this.walk) {
            this.stopCharacterWalk('Walk stopped because the room changed')
          }
          this.failures = 0
          this.state('connected')
          window.clearTimeout(timeout)
        } catch { this.deny() }
      }
      ws.onclose = () => {
        window.clearTimeout(timeout)
        if (generation !== this.generation || this.socket !== ws) return
        this.socket = undefined
        this.retry(generation)
      }
      ws.onerror = () => ws.close()
    } catch {
      if (generation === this.generation) this.retry(generation)
    } finally {
      if (!this.socket) window.clearTimeout(timeout)
    }
  }
}

