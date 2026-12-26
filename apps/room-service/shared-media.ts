import { randomBytes } from 'node:crypto'
import { SceneError } from '../../packages/scene-protocol/index.ts'
import { MEDIA_CUE_LANES, mediaPosition } from '../../packages/scene-protocol/media.ts'
import type { MediaCommand, MediaSelection, SharedMediaState, MediaCue, MediaCueLane, MediaCues } from '../../packages/scene-protocol/media.ts'
type Version = { version: string; mime: string; size: number }
type Session = { state: SharedMediaState; version: Version; members: Set<string>; invited: Set<string>; membership: Map<string, object>; cues: Map<MediaCueLane, MediaCue>; cueSerial: number }
const fail = (code: SceneError['code'], text: string): never => { throw new SceneError(code, text) }

export class SharedMediaRooms {
  #rooms = new Map<string, Session>()
  get(roomId: string) { return this.#rooms.get(roomId) }
  create(roomId: string, host: string, item: MediaSelection, version: Version, now: number) {
    if (this.#rooms.has(roomId)) fail('conflict', 'A room media session already exists')
    if (this.#rooms.size >= 64) fail('unavailable', 'Room media capacity reached')
    const kind = version.mime.split('/')[0]
    if (kind !== 'audio' && kind !== 'video' && kind !== 'image') return fail('invalid', 'Unsupported shared media')
    const session: Session = {
      state: { type: 'media-state', roomId, sessionId: randomBytes(16).toString('hex'), revision: 1,
        hostPeerId: host, item, kind, playing: false, position: 0, at: now },
      version, members: new Set([host]), invited: new Set(), membership: new Map([[host, {}]]), cues: new Map(), cueSerial: 0,
    }
    this.#rooms.set(roomId, session)
    return session
  }
  require(roomId: string, sessionId: string) {
    const session = this.#rooms.get(roomId)
    if (!session || session.state.sessionId !== sessionId) return fail('not-found', 'Media session ended')
    return session
  }
  remove(roomId: string, session: Session) {
    if (this.#rooms.get(roomId) === session) this.#rooms.delete(roomId)
  }
  join(session: Session, peer: string) {
    if (session.members.size >= 128 && !session.members.has(peer)) fail('unavailable', 'Media session full')
    session.invited.delete(peer)
    if (!session.members.has(peer)) session.membership.set(peer, {})
    session.members.add(peer)
  }
  leave(session: Session, peer: string) {
    session.members.delete(peer)
    session.invited.delete(peer)
    session.membership.delete(peer)
  }
  // Shared slideshow step: a new photo from the same library, freshly
  // authorized by the host (version from the host's own read).
  show(session: Session, peer: string, command: Extract<MediaCommand, { action: 'show' }>, version: Version, now: number) {
    const state = session.state
    if (state.hostPeerId !== peer || !session.members.has(peer)) fail('forbidden', 'Only the media host controls playback')
    if (command.revision !== state.revision) fail('conflict', 'Media revision changed')
    if (state.kind !== 'image' || !version.mime.startsWith('image/')) fail('invalid', 'Only photo sessions change photos')
    if (command.item.libraryId !== state.item.libraryId) fail('forbidden', 'Slideshow photos stay in one library')
    session.state = { ...state, revision: state.revision + 1, at: now, position: 0, item: { ...command.item } }
    session.version = version
  }
  control(session: Session, peer: string, command: Extract<MediaCommand, { type: 'media-control' }>, now: number) {
    const state = session.state
    if (state.hostPeerId !== peer || !session.members.has(peer)) fail('forbidden', 'Only the media host controls playback')
    if (command.revision !== state.revision) fail('conflict', 'Media revision changed')
    if (command.action === 'show') fail('invalid', 'Use show for photo changes')
    if (command.action === 'stop') return false
    if (command.action === 'seek') session.cues.clear()
    if (command.action === 'transfer' && !session.members.has(command.peerId)) fail('forbidden', 'Target has not joined media')
    session.state = { ...state, revision: state.revision + 1, at: now,
      position: command.action === 'seek' ? command.position : mediaPosition(state, now),
      playing: command.action === 'play' ? true : command.action === 'pause' ? false : state.playing,
      hostPeerId: command.action === 'transfer' ? command.peerId : state.hostPeerId }
    return true
  }
  cue(session: Session, peer: string, command: Extract<MediaCommand, { type: 'media-cue' }>, now: number) {
    const state = session.state
    if (state.hostPeerId !== peer || !session.members.has(peer)) fail('forbidden', 'Only the media host directs cues')
    if (command.revision !== state.revision || !state.playing || state.kind === 'image') return false
    // A section change and a rare event may coincide; bound traffic per lane and per room.
    const lane = MEDIA_CUE_LANES[command.name], at = mediaPosition(state, now), previous = session.cues.get(lane)
    if (previous && at - previous.position < (lane === 'section' ? 3 : 8)) return false
    session.cues.set(lane, { name: command.name, position: at, serial: ++session.cueSerial })
    return true
  }
  cues(session: Session): MediaCues {
    return { type: 'media-cues', sessionId: session.state.sessionId, revision: session.state.revision, cues: [...session.cues.values()] }
  }
  clear() { this.#rooms.clear() }
}
