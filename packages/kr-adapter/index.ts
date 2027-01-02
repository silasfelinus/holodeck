import { parseStudioGallery, type StudioGallery, type StudioGallerySource } from '../scene-protocol/studio-gallery.ts'
import { projectResourceCards, type ResourceCard, type ResourceKind } from '../toys/resource-decks.ts'
import { createHash } from 'node:crypto'
import { MAX_BUILT_BYTES, parseBuiltReference, sentCharacters } from '../scene-protocol/built-character.ts'
import type { BuiltCharacter } from '../scene-protocol/built-character.ts'
import { meshChoicesFromPublicCatalog, parseMeshReference, MAX_MESH_BYTES } from '../scene-protocol/mesh-catalog.ts'
import type { MeshChoice } from '../scene-protocol/mesh-catalog.ts'
import { ART_COLLECTION_PATH, readArtCollections } from './art-collections.ts'
import type { ArtCollectionChoice } from './art-collections.ts'
import type { AssetRef, Reference } from '../scene-protocol/index.ts'
import { parseAccountAppearance, parseAvatarAccount, parseAvatarUpdate } from '../scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../scene-protocol/player-appearance.ts'
import { parseCompanionAccount, parseCompanionList } from '../scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../scene-protocol/companion-appearance.ts'
import { parseWalkAnswer, parseWalkAnswerInput, parseWalkReport, parseWalkStage, parseWalkStageInput, parseWalkState, parseWalkTotal, WALKTHROUGH_ID } from '../scene-protocol/walkthrough.ts'
import { PROGRESS_LIMIT_BYTES, readProgress } from '../alchemy-lab/rules/progress.ts'
import type { LabProgress } from '../alchemy-lab/rules/progress.ts'
import type { WalkAnswer, WalkAnswerInput, WalkReport, WalkStage, WalkStageInput, WalkState } from '../scene-protocol/walkthrough.ts'
import { companionTurnFromJob, parseCompanionAsk, parseCompanionChatStatus } from '../scene-protocol/companion-chat.ts'
import type { CompanionAsk, CompanionChatStatus, CompanionTurn } from '../scene-protocol/companion-chat.ts'
import { openThreadFrom, parseMessagesCommand, peopleFrom, pictureFrom, respondersFrom, threadsFrom } from '../scene-protocol/messages.ts'
import type { MessagesCommand, MessagesReplies } from '../scene-protocol/messages.ts'

export type Principal = { id: number; admin: boolean }
export class AvatarAccountError extends Error {
  readonly code: 'forbidden' | 'conflict' | 'invalid' | 'unavailable'
  constructor(code: AvatarAccountError['code']) {
    super('Avatar account ' + code)
    this.code = code
  }
}
/**
 * Kind Robots gave no usable answer: a timeout, a network or proxy error, a
 * server error. Never a refusal, and never a yes: callers must not grant
 * anything on it, but may keep what an earlier answer granted for a while.
 */
export class NoAnswerError extends Error {
  constructor() { super('Kind Robots did not answer') }
}
export const noAnswer = (error: unknown): error is NoAnswerError => error instanceof NoAnswerError
// The answers that mean no. A 404 counts only as Kind Robots' own JSON, since a
// proxy whose Kind Robots container is restarting says 404 in plain text. A 400
// is not one: these are fixed, valid reads, and Kind Robots reports some
// database faults as 400.
function refused(response: Response) {
  return response.status === 401 || response.status === 403 ||
    (response.status === 404 && /\bjson\b/.test(response.headers.get('content-type') ?? ''))
}
/** Both access checks reject with NoAnswerError when Kind Robots gave no answer. */
export interface IdentityAdapter {
  studioGallery?(bearer: string, source: StudioGallerySource): Promise<StudioGallery>
  resourceCards?(bearer: string, ownerId: number | null, kind: ResourceKind): Promise<ResourceCard[]>
  identify(bearer: string): Promise<Principal | null>
  authorize(bearer: string, ref: Reference): Promise<boolean>
  characterName?(bearer: string, characterId: number): Promise<string | null>
  /** What this account is called at Kind Robots, for the others in a game; never an address. */
  playerName?(bearer: string): Promise<string | null>
  meshCatalog?(bearer: string): Promise<MeshChoice[]>
  meshCatalogPage?(bearer: string, before: number | null): Promise<{ items: MeshChoice[]; next: number | null }>
  meshChoice?(bearer: string, id: number): Promise<MeshChoice | undefined>
  meshBytes?(ref: { id: string; revision: number }): Promise<Uint8Array>
  artCollections?(bearer: string): Promise<ArtCollectionChoice[]>
  playerAppearance?(bearer: string): Promise<PlayerAppearance | null>
  avatarAccount?(bearer: string): Promise<AvatarAccount>
  saveAvatarAccount?(bearer: string, update: AvatarUpdate): Promise<AvatarAccount>
  /** The sisters' shared looks this account may see; Kind Robots leaves Sabrina out unless mature is allowed. */
  companionAvatars?(bearer: string): Promise<CompanionAccount[]>
  /**
   * Kind Robots' own decision that this account may be shown mature content:
   * signed in, not a child account, and opted in there. False when unsure.
   */
  showsMature?(bearer: string): Promise<boolean>
  /** Owner-only: dress one sister. */
  saveCompanionAvatar?(bearer: string, slug: CompanionSlug, update: AvatarUpdate): Promise<CompanionAccount>
  /** Owner-only: the Serendipity test walkthrough's saved answers and current step. */
  walkthrough?(bearer: string): Promise<WalkState>
  /** Owner-only: record one answer. Kind Robots appends; nothing is overwritten. */
  saveWalkthroughAnswer?(bearer: string, answer: WalkAnswerInput): Promise<WalkAnswer>
  /** Owner-only: the step the owner is on, for the Serendipity page to follow, or a clear. */
  setWalkthroughStage?(bearer: string, stage: WalkStageInput): Promise<WalkStage | null>
  /** Owner-only, on the owner's own press: Kind Robots files the results as one issue for the agents. */
  sendWalkthroughReport?(bearer: string, total: number): Promise<WalkReport>
  /** Which sisters have a verified local model to answer this family or admin account. */
  companionChatStatus?(bearer: string): Promise<CompanionChatStatus>
  /** One turn to Serendipity (standard) or Sabrina (mature); Kind Robots refuses mature for anyone it would not show it to. */
  askCompanion?(bearer: string, ask: CompanionAsk): Promise<CompanionTurn>
  /** The reply to one of this account's own turns. */
  companionReply?(bearer: string, jobId: number): Promise<CompanionTurn>
  /** One request of the tablet's Messages tab: this account's own conversations, voice notes and who answers them. */
  messages?(bearer: string, command: MessagesCommand): Promise<MessagesReplies[keyof MessagesReplies]>
  /** This account's own Alchemy Lab shelves: what a device has found goes in, everything the account holds comes back. */
  labProgress?(bearer: string, found: LabProgress | null): Promise<LabProgress>
  /** The characters this account made in Animator Studio and sent to Holodeck. */
  builtCharacters?(bearer: string): Promise<BuiltCharacter[]>
  /** One of them as it stands in a room, for any household account; null once its maker took it out. */
  builtCharacter?(bearer: string, ref: AssetRef): Promise<Uint8Array | null>
  /** First active, non-mature Kind Robots location a new room may be anchored to. */
  defaultLocation?(bearer: string): Promise<number | null>
}

// Reuse the current Kind Robots human JWT, never a server/agent API key.
// Only fixed catalog routes are reachable; a manifest cannot supply a URL.
export function kindRobotsAdapter(base: string, request: typeof fetch = fetch): IdentityAdapter {
  const origin = new URL(base)
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Kind Robots origin must be an HTTPS origin')
  }
  // An access check: null is Kind Robots' no, NoAnswerError is silence.
  async function check(path: string, bearer: string) {
    let body: any
    try {
      const response = await request(new URL(path, origin), {
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json' },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (refused(response)) return null
      if (!response.ok) throw new NoAnswerError()
      body = await response.json()
    } catch { throw new NoAnswerError() }
    return body?.success === true && body.data && typeof body.data === 'object'
      ? body.data : null
  }
  async function get(path: string, bearer: string) {
    try { return await check(path, bearer) } catch { return null }
  }
  async function resourceJson(reply: Response): Promise<{ success?: unknown; data?: unknown }> {
    const limit = 4_000_000
    if (!reply.body || Number(reply.headers.get('content-length')) > limit) throw new NoAnswerError()
    const reader = reply.body.getReader(), decoder = new TextDecoder()
    let bytes = 0, json = ''
    try {
      for (;;) {
        const result = await reader.read()
        if (result.done) return JSON.parse(json + decoder.decode())
        if ((bytes += result.value.byteLength) > limit) throw new NoAnswerError()
        json += decoder.decode(result.value, { stream: true })
      }
    } finally { await reader.cancel().catch(() => {}) }
  }
  async function studioGallery(bearer: string, source: StudioGallerySource): Promise<StudioGallery> {
    if (!bearer) throw new AvatarAccountError('forbidden')
    try {
      const path = source === 'quaternius' ? '/api/animator-studio/animation-catalog' :
        '/api/animator-studio/model-catalog?source=' + source
      const reply = await request(new URL(path, origin), {
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + bearer },
        credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(18_000),
      })
      if (reply.status === 401 || reply.status === 403) throw new AvatarAccountError('forbidden')
      if (!reply.ok) throw new NoAnswerError()
      const body = await resourceJson(reply)
      if (body.success !== true) throw new NoAnswerError()
      return parseStudioGallery(source, body.data)
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new NoAnswerError()
    }
  }
  async function resourceCards(bearer: string, ownerId: number | null, kind: ResourceKind): Promise<ResourceCard[]> {
    const collected = new Map<string, ResourceCard>()
    const size = 1000
    const max = 4096
    for (let skip = 0; skip < max; skip += size) {
      const path = kind === 'character' ? '/api/characters' : '/api/facets/catalog?includeMature=false&take=' + size + '&skip=' + skip
      try {
        const reply = await request(new URL(path, origin), {
          headers: { Accept: 'application/json', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
          credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
        })
        if (!reply.ok) throw new NoAnswerError()
        const response = await resourceJson(reply)
        const rows = response?.data
        if (!Array.isArray(rows) || rows.length > (kind === 'character' ? max : size)) throw new NoAnswerError()
        for (const card of projectResourceCards(response, kind, ownerId)) collected.set(card.id, card)
        if (collected.size > max) throw new NoAnswerError()
        if (kind === 'character' || rows.length < size) return [...collected.values()]
      } catch { throw new NoAnswerError() }
    }
    // Do not quietly call a capped catalog "All Facets".
    throw new NoAnswerError()
  }
  async function account(bearer: string, update?: AvatarUpdate): Promise<AvatarAccount> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3)
      throw new AvatarAccountError('forbidden')
    let validated: AvatarUpdate | undefined
    if (update !== undefined) {
      try { validated = parseAvatarUpdate(update) }
      catch { throw new AvatarAccountError('invalid') }
    }
    try {
      const response = await request(new URL('/api/users/me/holodeck-avatar', origin), {
        method: validated ? 'PUT' : 'GET',
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json',
          ...(validated ? { 'Content-Type': 'application/json' } : {}) },
        ...(validated ? { body: JSON.stringify(validated) } : {}),
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (response.status === 401 || response.status === 403) throw new AvatarAccountError('forbidden')
      if (response.status === 409) throw new AvatarAccountError('conflict')
      if (response.status === 400) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const body = await response.json()
      if (body?.success !== true) throw new AvatarAccountError('unavailable')
      const receipt = parseAvatarAccount(body.data)
      if (validated && (receipt.revision !== validated.baseRevision + 1 ||
          (validated.appearance !== null && JSON.stringify(receipt.appearance) !== JSON.stringify(validated.appearance))))
        throw new AvatarAccountError('unavailable')
      return receipt
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new AvatarAccountError('unavailable')
    }
  }
  async function runtimeResponse(ref: { id: string; revision: number }) {
    const mesh = parseMeshReference(ref)
    if (!mesh) throw Error('Invalid mesh reference')
    const response = await request(new URL('/api/art/meshes/' + mesh.id + '/runtime', origin), {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    }).catch(() => { throw new NoAnswerError() })
    if (!response.ok && !refused(response)) {
      await response.body?.cancel()
      throw new NoAnswerError()
    }
    if (!response.ok || response.headers.get('etag') !== '"' + mesh.sha256 + '"' ||
        response.headers.get('content-type')?.split(';')[0] !== 'model/gltf-binary') {
      await response.body?.cancel()
      throw Error('Mesh unavailable')
    }
    return { response, mesh }
  }
  // Companion looks reuse the account transport's error mapping. Only two
  // fixed routes; the slug is checked against the fixed list first.
  async function companions(bearer: string, slug?: CompanionSlug, update?: AvatarUpdate): Promise<unknown> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3)
      throw new AvatarAccountError('forbidden')
    let validated: AvatarUpdate | undefined
    if (update !== undefined) {
      try { validated = parseAvatarUpdate(update) }
      catch { throw new AvatarAccountError('invalid') }
    }
    try {
      const path = validated && slug ? '/api/holodeck/companion-avatars/' + slug : '/api/holodeck/companion-avatars'
      const response = await request(new URL(path, origin), {
        method: validated ? 'PUT' : 'GET',
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json',
          ...(validated ? { 'Content-Type': 'application/json' } : {}) },
        ...(validated ? { body: JSON.stringify(validated) } : {}),
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (response.status === 401 || response.status === 403 || response.status === 404) throw new AvatarAccountError('forbidden')
      if (response.status === 409) throw new AvatarAccountError('conflict')
      if (response.status === 400) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const body = await response.json()
      if (body?.success !== true) throw new AvatarAccountError('unavailable')
      if (!validated) return parseCompanionList(body.data)
      const receipt = parseCompanionAccount(body.data)
      if (receipt.slug !== slug || receipt.revision !== validated.baseRevision + 1 ||
          (validated.appearance !== null && JSON.stringify(receipt.appearance) !== JSON.stringify(validated.appearance)))
        throw new AvatarAccountError('unavailable')
      return receipt
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new AvatarAccountError('unavailable')
    }
  }
  // The test walkthrough: four fixed routes, the same error mapping as the
  // account transport. Every body is validated before it leaves and every
  // receipt before it is believed.
  async function walk<T>(bearer: string, method: 'GET' | 'POST' | 'PUT', path: string, body: object | undefined, read: (data: unknown) => T): Promise<T> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3)
      throw new AvatarAccountError('forbidden')
    try {
      const response = await request(new URL('/api/holodeck/walkthrough' + path, origin), {
        method,
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(path === '/report' ? 20000 : 8000),
      })
      if (response.status === 401 || response.status === 403) throw new AvatarAccountError('forbidden')
      if (response.status === 400) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const receipt = await response.json()
      if (receipt?.success !== true) throw new AvatarAccountError('unavailable')
      return read(receipt.data)
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new AvatarAccountError('unavailable')
    }
  }
  // Talking with the sisters: Kind Robots' own Serendipity chat route, the
  // same one its Serendipity page uses. One fixed path; the body and every
  // receipt are validated, and a busy or missing model is reported, not retried.
  async function companionChat(bearer: string, init: { jobId?: number; ask?: CompanionAsk }): Promise<unknown> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3)
      throw new AvatarAccountError('forbidden')
    const url = new URL('/api/serendipity/chat', origin)
    if (init.jobId !== undefined) url.searchParams.set('jobId', String(init.jobId))
    try {
      const response = await request(url, {
        method: init.ask ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json',
          ...(init.ask ? { 'Content-Type': 'application/json' } : {}) },
        ...(init.ask ? { body: JSON.stringify(init.ask) } : {}),
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      })
      if (response.status === 401 || response.status === 403 || response.status === 404) throw new AvatarAccountError('forbidden')
      if (response.status === 409 || response.status === 429) throw new AvatarAccountError('conflict')
      if (response.status === 400) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const body = await response.json()
      if (body?.success !== true || !body.data || typeof body.data !== 'object') throw new AvatarAccountError('unavailable')
      return body.data
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new AvatarAccountError('unavailable')
    }
  }
  // The tablet's Messages tab: Kind Robots' own text conversations. Fixed paths, words and a screenshot he chose to send, never retried.
  async function texts(bearer: string, method: 'GET' | 'POST' | 'PATCH', path: string, body?: object): Promise<any> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) throw new AvatarAccountError('forbidden')
    try {
      const response = await request(new URL(path, origin), {
        method, headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000),
      })
      if (response.status === 401 || response.status === 403) throw new AvatarAccountError('forbidden')
      if (response.status === 409 || response.status === 429) throw new AvatarAccountError('conflict')
      // A chat that is not there; but a page not found means that Kind Robots has no Messages yet.
      if (response.status === 400 || (response.status === 404 && /\bjson\b/.test(response.headers.get('content-type') ?? ''))) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const answer = await response.json()
      if (answer?.success !== true || !answer.data || typeof answer.data !== 'object') throw new AvatarAccountError('unavailable')
      return answer.data
    } catch (error) { throw error instanceof AvatarAccountError ? error : new AvatarAccountError('unavailable') }
  }
  const read = <T>(parse: () => T): T => { try { return parse() } catch { throw new AvatarAccountError('unavailable') } }
  const threadId = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? { threadId: value } : read<never>(() => { throw Error('No thread') })
  async function messages(bearer: string, input: MessagesCommand): Promise<MessagesReplies[keyof MessagesReplies]> {
    const command = checked(() => parseMessagesCommand(input)), threads = '/api/chat-threads'
    switch (command.action) {
      case 'status': return { admin: true }
      case 'list': { const data = await texts(bearer, 'GET', threads); return read(() => threadsFrom(data)) }
      case 'responders': { const data = await texts(bearer, 'GET', threads + '/responders'); return read(() => respondersFrom(data)) }
      case 'open': { const data = await texts(bearer, 'GET', `${threads}/${command.threadId}`); return read(() => openThreadFrom(data)) }
      case 'retry': await texts(bearer, 'POST', `${threads}/${command.threadId}/retry`, {}); return { threadId: command.threadId }
      case 'send': await texts(bearer, 'POST', `${threads}/${command.threadId}/messages`, { content: command.text, requestId: command.requestId, ...(command.picture && { picture: command.picture }) }); return { threadId: command.threadId }
      case 'picture': { const data = await texts(bearer, 'GET', `${threads}/${command.threadId}/pictures/${command.messageId}`); return read(() => pictureFrom(data)) }
      case 'respond': await texts(bearer, 'PATCH', `${threads}/${command.threadId}/responder`, { responder: command.model }); return { threadId: command.threadId }
      case 'note': return threadId((await texts(bearer, 'POST', '/api/holodeck/voice-notes', { companion: command.companion, content: command.text, requestId: command.requestId, ...(command.picture && { picture: command.picture }) })).threadId)
      case 'start': return threadId((await texts(bearer, 'POST', threads, { partnerKind: command.kind, partnerId: command.id })).threadId)
      case 'people': {
        const data = await texts(bearer, 'GET', `${threads}/partners?${new URLSearchParams({ source: command.source, page: String(command.page), ...(command.query ? { q: command.query } : {}) })}`)
        return read(() => peopleFrom(data, command.source))
      }
    }
  }
  async function whole(response: Response, most: number): Promise<Buffer> {
    const reader = response.body?.getReader()
    if (!reader) throw Error('Nothing came')
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) return Buffer.concat(chunks, total)
        total += value.byteLength
        if (total > most) throw Error('Too large')
        chunks.push(value)
      }
    } finally { await reader.cancel() }
  }
  const checked = <T>(parse: () => T): T => {
    try { return parse() } catch { throw new AvatarAccountError('invalid') }
  }
  return {
    async meshCatalog() {
      const response = await request(new URL('/api/art/meshes', origin), {
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw Error('Mesh catalogue unavailable')
      return meshChoicesFromPublicCatalog(await response.json())
    },
    async meshCatalogPage(bearer, before) {
      const url = new URL('/api/art/meshes/runtime-catalog', origin)
      if (before !== null) url.searchParams.set('before', String(before))
      const response = await request(url, { headers: { authorization: 'Bearer ' + bearer }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (response.status === 404 && before === null) return { items: await this.meshCatalog!(bearer), next: null }
      if (!response.ok) throw Error('Mesh catalogue unavailable')
      const body = await response.json()
      const next = body.next
      if (next !== null && (!Number.isSafeInteger(next) || next < 1 || next > 2147483647 || (before !== null && next >= before))) throw Error('Invalid catalog position')
      return { items: meshChoicesFromPublicCatalog(body), next }
    },
    async meshChoice(bearer, id) {
      const url = new URL('/api/art/meshes/runtime-catalog', origin)
      url.searchParams.set('id', String(id))
      const response = await request(url, { headers: { authorization: 'Bearer ' + bearer }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (response.status === 404) return (await this.meshCatalog!(bearer)).find(item => item.id === id)
      if (!response.ok) throw Error('Mesh unavailable')
      return meshChoicesFromPublicCatalog(await response.json()).find(item => item.id === id)
    },
    async meshBytes(ref) {
      const { response, mesh } = await runtimeResponse(ref)
      const bytes = await whole(response, MAX_MESH_BYTES)
      if (createHash('sha256').update(bytes).digest('hex') !== mesh.sha256) throw Error('Mesh digest mismatch')
      return bytes
    },
    async builtCharacters(bearer) {
      const data = await texts(bearer, 'GET', '/api/animator-characters')
      return read(() => sentCharacters(data))
    },
    async builtCharacter(bearer, ref) {
      const built = parseBuiltReference(ref)
      if (!built) return null
      const response = await request(new URL(`/api/holodeck/characters/${built.owner}-${built.id}`, origin), {
        headers: { Authorization: 'Bearer ' + bearer }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'model/gltf-binary') {
        await response.body?.cancel()
        if (refused(response)) return null
        throw new NoAnswerError()
      }
      const bytes = await whole(response, MAX_BUILT_BYTES)
      if (response.headers.get('etag') !== '"' + createHash('sha256').update(bytes).digest('hex') + '"') throw Error('Character digest mismatch')
      return bytes
    },
    // One fixed route. Kind Robots puts the two records together; the same save twice changes nothing.
    async labProgress(bearer, found) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) throw new AvatarAccountError('forbidden')
      const body = found && JSON.stringify({ progress: found })
      if (body && Buffer.byteLength(body) > PROGRESS_LIMIT_BYTES) throw new AvatarAccountError('invalid')
      try {
        const response = await request(new URL('/api/alchemy-lab/progress', origin), {
          method: body ? 'POST' : 'GET',
          headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body } : {}), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000),
        })
        if (response.status === 401 || response.status === 403) throw new AvatarAccountError('forbidden')
        if (response.status === 400 || response.status === 413) throw new AvatarAccountError('invalid')
        if (!response.ok) throw new AvatarAccountError('unavailable')
        const receipt = await response.json()
        // An account that has never played has no record, or an empty one; anything else unknown is not one.
        if (receipt?.success !== true || !receipt.data || typeof receipt.data !== 'object' || (receipt.data.progress && receipt.data.progress.version !== 1)) throw new AvatarAccountError('unavailable')
        return readProgress(receipt.data.progress)
      } catch (error) {
        if (error instanceof AvatarAccountError) throw error
        throw new AvatarAccountError('unavailable')
      }
    },
    walkthrough: bearer => walk(bearer, 'GET', '', undefined, parseWalkState),
    async saveWalkthroughAnswer(bearer, input) {
      const answer = checked(() => parseWalkAnswerInput(input))
      const saved = await walk(bearer, 'POST', '/answers', answer, parseWalkAnswer)
      if (saved.stepId !== answer.stepId || saved.verdict !== answer.verdict) throw new AvatarAccountError('unavailable')
      return saved
    },
    async setWalkthroughStage(bearer, input) {
      const stage = checked(() => parseWalkStageInput(input))
      const saved = await walk(bearer, 'PUT', '/stage', stage, parseWalkStage)
      if ((saved?.stepId ?? null) !== stage.stepId) throw new AvatarAccountError('unavailable')
      return saved
    },
    sendWalkthroughReport: (bearer, total) =>
      walk(bearer, 'POST', '/report', { walkthrough: WALKTHROUGH_ID, total: checked(() => parseWalkTotal(total)) }, parseWalkReport),
    async companionChatStatus(bearer) {
      const data = await companionChat(bearer, {}) as { models?: Record<string, unknown> }
      const models = data.models && typeof data.models === 'object' ? data.models : {}
      return parseCompanionChatStatus({ standard: typeof models.standard === 'string' && models.standard.length > 0,
        mature: typeof models.mature === 'string' && models.mature.length > 0 })
    },
    async askCompanion(bearer, input) {
      const ask = checked(() => parseCompanionAsk(input))
      const data = await companionChat(bearer, { ask }) as { job?: unknown }
      try { return companionTurnFromJob(data.job) } catch { throw new AvatarAccountError('unavailable') }
    },
    async companionReply(bearer, jobId) {
      if (!Number.isSafeInteger(jobId) || jobId < 1) throw new AvatarAccountError('invalid')
      const data = await companionChat(bearer, { jobId }) as { job?: unknown }
      let turn: CompanionTurn
      try { turn = companionTurnFromJob(data.job) } catch { throw new AvatarAccountError('unavailable') }
      if (turn.jobId !== jobId) throw new AvatarAccountError('unavailable')
      return turn
    },
    messages,
    companionAvatars: bearer => companions(bearer) as Promise<CompanionAccount[]>,
    // Kind Robots applies its one mature rule (viewerShowsMature) when it
    // lists the sisters: Sabrina is in the list exactly when the account may
    // be shown mature content. That list is the only place the decision is
    // exposed to a human session today, so it is read from there.
    async showsMature(bearer) {
      try { return (await companions(bearer) as CompanionAccount[]).some(row => row.slug === 'sabrina') }
      catch { return false }
    },
    saveCompanionAvatar: (bearer, slug, update) => companions(bearer, slug, update) as Promise<CompanionAccount>,
    async artCollections(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) throw Error('Artwork catalog unavailable')
      const response = await request(new URL(ART_COLLECTION_PATH, origin), {
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json' },
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      return readArtCollections(response)
    },
    resourceCards,
    studioGallery,
    avatarAccount: bearer => account(bearer),
    saveAvatarAccount: (bearer, update) => account(bearer, update),
    async identify(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const user = await check('/api/users/me', bearer)
      if (!user || user.authKind !== 'jwt' || user.isServerKey !== false ||
          user.isActive !== true || !Number.isSafeInteger(user.id) || user.id < 1 ||
          !Array.isArray(user.roles)) return null
      const admin = user.isAdmin === true && user.roles.includes('ADMIN')
      if (!admin && !user.roles.includes('FAMILY')) return null
      return { id: user.id, admin }
    },
    async defaultLocation(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const rows = await get('/api/dreams?dreamType=LOCATION&take=50', bearer)
      const row = (Array.isArray(rows) ? rows : []).find(row => row && Number.isSafeInteger(row.id) && row.id > 0 &&
        row.dreamType === 'LOCATION' && row.isActive === true && row.isMature === false)
      return row ? row.id : null
    },
    async playerAppearance(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const receipt = await get('/api/users/me/holodeck-avatar', bearer)
      try { return parseAccountAppearance(receipt) } catch { return null }
    },
    async playerName(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const user = await get('/api/users/me', bearer), name = typeof user?.username === 'string' ? user.username.split('@')[0]!.trim().slice(0, 20) : ''
      return name && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? name : null
    },
    async characterName(bearer, characterId) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3 ||
          !Number.isSafeInteger(characterId) || characterId < 1) return null
      const row = await get('/api/characters/' + characterId, bearer)
      if (row?.id !== characterId || row.isActive !== true || row.isMature !== false ||
          typeof row.name !== 'string') return null
      const name = row.name.trim()
      return name.length > 0 && name.length <= 100 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? name : null
    },
    async authorize(bearer, ref) {
      if (ref.kind === 'asset') {
        // Its maker may take a character out at any time. That must empty one spot, never close the room,
        // so the room's scene may always name one, and only `builtCharacter` decides who is shown it.
        if (parseBuiltReference(ref)) return true
        try {
          const { response } = await runtimeResponse(ref)
          await response.body?.cancel()
          return true
        } catch (error) { if (noAnswer(error)) throw error; return false }
      }
      if (!Number.isSafeInteger(ref.id) || ref.id < 1) return false
      const path = ref.kind === 'location'
        ? '/api/dreams/' + ref.id : '/api/characters/' + ref.id
      const row = await check(path, bearer)
      return row?.id === ref.id && row.isActive === true && row.isMature === false &&
        (ref.kind !== 'location' || row.dreamType === 'LOCATION')
    },
  }
}

