// Kind Robots games on a surface in Holodeck (roadmap t-045): the real game
// page runs in a hidden browser on the Holodeck PC, one private context per
// account, and its picture and sound are streamed to a table or a screen.
// Pointer, wheel and keys go back. Nothing about a game is copied here: its
// rules, saves and rewards stay Kind Robots' own. Pure, so both sides check
// messages the same way. A client only ever names a game from this list; no
// address, script or option comes from it.
import { desktopText, parseDesktopCommand } from './desktop.ts'
import type { DesktopButton } from './desktop.ts'

type GamePath = `/play/${string}` | '/play' | '/art'
/**
 * `path` is where the game opens. `within` are the Kind Robots paths that
 * belong to it: leaving them brings the game back to its start.
 */
export const GAMES = {
  'slime-city': { label: 'Slime City', path: '/play/slime-city', within: ['/play/slime-city'] },
  'space-couch': { label: 'Space Couch', path: '/play/game-of-captains', within: ['/play/game-of-captains'] },
  superfamous: { label: 'Superfamous', path: '/play/superfamous', within: ['/play/superfamous'] },
  // The rest of the Play section, each on its own street of the Superfamous city (packages/superfamous/town.ts).
  // The general hall remains available, but physical cabinets open exact source games.
  arcade: { label: 'Kind Robots Arcade', path: '/play/arcade', within: ['/play/arcade', '/play'] },
  // Allowlisted real cabinets from Kind Robots utils/arcade/games.ts ARCADE_GAMES.
  // Do not accept a client-provided URL/slug or include unlisted preview games.
  'arcade-superkate-spectrum': { label: "Superkate's Spectrum", path: '/play/arcade?game=superkate-spectrum', within: ['/play/arcade'] },
  'arcade-butterfly-blaster': { label: "Butterfly Blaster", path: '/play/arcade?game=butterfly-blaster', within: ['/play/arcade'] },
  'arcade-battery-maze': { label: "Battery Maze", path: '/play/arcade?game=battery-maze', within: ['/play/arcade'] },
  'arcade-rescue-rally': { label: "Rescue Rally", path: '/play/arcade?game=rescue-rally', within: ['/play/arcade'] },
  'arcade-sink-suds': { label: "Sink Suds", path: '/play/arcade?game=sink-suds', within: ['/play/arcade'] },
  'arcade-pipe-pals': { label: "Pipe Pals", path: '/play/arcade?game=pipe-pals', within: ['/play/arcade'] },
  'arcade-butterfly-joust': { label: "Butterfly Joust", path: '/play/arcade?game=butterfly-joust', within: ['/play/arcade'] },
  'arcade-kind-pinball': { label: "Kind Pinball", path: '/play/arcade?game=kind-pinball', within: ['/play/arcade'] },
  'arcade-gloom-invaders': { label: "Gloom Invaders", path: '/play/arcade?game=gloom-invaders', within: ['/play/arcade'] },
  'arcade-hedgehog-crossing': { label: "Hedgehog Crossing", path: '/play/arcade?game=hedgehog-crossing', within: ['/play/arcade'] },
  'arcade-ribbon-riders': { label: "Ribbon Riders", path: '/play/arcade?game=ribbon-riders', within: ['/play/arcade'] },
  'arcade-burrow-buddy': { label: "Burrow Buddy", path: '/play/arcade?game=burrow-buddy', within: ['/play/arcade'] },
  'arcade-repair-rampage': { label: "Repair Rampage", path: '/play/arcade?game=repair-rampage', within: ['/play/arcade'] },
  'arcade-kindness-gauntlet': { label: "Kindness Gauntlet", path: '/play/arcade?game=kindness-gauntlet', within: ['/play/arcade'] },
  'arcade-prize-show-panic': { label: "Prize Show Panic", path: '/play/arcade?game=prize-show-panic', within: ['/play/arcade'] },
  'arcade-zuzu-ghost-trail': { label: "Zuzu: Ghost Trail", path: '/play/arcade?game=zuzu-ghost-trail', within: ['/play/arcade'] },
  'arcade-station-sweep': { label: "Station Sweep", path: '/play/arcade?game=station-sweep', within: ['/play/arcade'] },
  'arcade-rain-catcher': { label: "Rain Catcher", path: '/play/arcade?game=rain-catcher', within: ['/play/arcade'] },
  'arcade-brick-bloom': { label: "Brick Bloom", path: '/play/arcade?game=brick-bloom', within: ['/play/arcade'] },
  'arcade-seed-lander': { label: "Seed Lander", path: '/play/arcade?game=seed-lander', within: ['/play/arcade'] },
  'arcade-pixel-hop': { label: "Pixel Hop", path: '/play/arcade?game=pixel-hop', within: ['/play/arcade'] },
  'arcade-glitch-garden': { label: "Glitch Garden", path: '/play/arcade?game=glitch-garden', within: ['/play/arcade'] },
  'arcade-quilt-quest': { label: "Quilt Quest", path: '/play/arcade?game=quilt-quest', within: ['/play/arcade'] },
  'arcade-cocoa-counter': { label: "Cocoa Counter", path: '/play/arcade?game=cocoa-counter', within: ['/play/arcade'] },
  'arcade-seed-burst': { label: "Seed Burst", path: '/play/arcade?game=seed-burst', within: ['/play/arcade'] },
  'arcade-lantern-swarm': { label: "Lantern Swarm", path: '/play/arcade?game=lantern-swarm', within: ['/play/arcade'] },
  'arcade-rover-ramble': { label: "Rover Ramble", path: '/play/arcade?game=rover-ramble', within: ['/play/arcade'] },
  'arcade-cable-crawler': { label: "Cable Crawler", path: '/play/arcade?game=cable-crawler', within: ['/play/arcade'] },
  'arcade-petal-post': { label: "Petal Post", path: '/play/arcade?game=petal-post', within: ['/play/arcade'] },
  'arcade-bumper-bubbles': { label: "Bumper Bubbles", path: '/play/arcade?game=bumper-bubbles', within: ['/play/arcade'] },
  'arcade-crate-stack-shuffle': { label: "Crate Stack Shuffle", path: '/play/arcade?game=crate-stack-shuffle', within: ['/play/arcade'] },
  'arcade-lamp-lighter-run': { label: "Lamp Lighter Run", path: '/play/arcade?game=lamp-lighter-run', within: ['/play/arcade'] },
  'arcade-dune-digger-dash': { label: "Dune Digger Dash", path: '/play/arcade?game=dune-digger-dash', within: ['/play/arcade'] },
  'arcade-zuzu-pinball': { label: "Zuzu: The Last Bell", path: '/play/arcade?game=zuzu-pinball', within: ['/play/arcade'] },
  'prom-of-doom': { label: 'Prom of Doom', path: '/play/comet-city-academy', within: ['/play/comet-city-academy'] },
  'save-the-plumber': { label: 'Save the Plumber', path: '/play/save-the-plumber', within: ['/play/save-the-plumber'] },
  mandarin: { label: 'Mandarin Tutor', path: '/play/mandarin', within: ['/play/mandarin'] },
  'space-princess': { label: 'Space Princess', path: '/play/rainbow-bullet-hell-space-princess', within: ['/play/rainbow-bullet-hell-space-princess'] },
  'hopeful-hues': { label: 'Hopeful Hues', path: '/play/hopeful-hues', within: ['/play/hopeful-hues'] },
  'bhop-ring': { label: 'Bhop Ring', path: '/play/bhop-ring', within: ['/play/bhop-ring'] },
  'bespoke-abode': { label: 'Bespoke Abode', path: '/play/bespoke-abode', within: ['/play/bespoke-abode'] },
  hybridizer: { label: 'Hybridizer', path: '/play/hybridizer', within: ['/play/hybridizer'] },
  'video-studio': { label: 'Video Studio', path: '/play/video-generator', within: ['/play/video-generator', '/play/music-video'] },
  'art-studio': { label: 'Art Studio', path: '/art', within: ['/art'] },
  'sliding-tile-gallery': { label: 'Sliding Tile Gallery', path: '/play/sliding-tile-gallery', within: ['/play/sliding-tile-gallery'] },
  'checkmate-chaos': { label: 'Checkmate Chaos', path: '/play/checkmate-chaos', within: ['/play/checkmate-chaos'] },
  chessweeper: { label: 'Chessweeper', path: '/play/chessweeper', within: ['/play/chessweeper'] },
  'ruler-hooked': { label: 'The Ruler Is Hooked', path: '/play/ruler-hooked', within: ['/play/ruler-hooked'] },
  'downward-mobility': { label: 'Downward Mobility', path: '/play/shifting-desks', within: ['/play/shifting-desks'] },
  aquarium: { label: 'Cthulhuquarium', path: '/play/aquarium', within: ['/play/aquarium'] },
  ecotone: { label: 'Ecotone', path: '/play/ecotone', within: ['/play/ecotone'] },
  'zuzu-showdown': { label: 'Zuzu Showdown', path: '/play/zuzu-showdown', within: ['/play/zuzu-showdown'] },
  tarot: { label: 'Kind Tarot', path: '/play/tarot', within: ['/play/tarot'] },
  'zuzu-ghost-trail': { label: 'Zuzu Ghost Trail', path: '/play/zuzu-ghost-trail', within: ['/play/zuzu-ghost-trail'] },
  'crystal-street': { label: 'Crystal Street', path: '/play/crystal-street', within: ['/play/crystal-street'] },
  monstrique: { label: 'Monstrique', path: '/play/monstrique', within: ['/play/monstrique'] },
  'zuzu-pinball': { label: 'Zuzu Pinball', path: '/play/zuzu-pinball', within: ['/play/zuzu-pinball'] },
  deepheart: { label: 'Deepheart', path: '/play/deepheart', within: ['/play/deepheart'] },
  'zuzu-shifting-lands': { label: 'Zuzu Shifting Lands', path: '/play/zuzu-shifting-lands', within: ['/play/zuzu-shifting-lands'] },
  'memory-dungeon': { label: 'Memory Dungeon', path: '/play/memory', within: ['/play/memory'] },
  'emperor-of-dust': { label: 'Emperor of Dust', path: '/play/emperor-of-dust', within: ['/play/emperor-of-dust'] },
  'zuzu-gamebook': { label: 'Zuzu Gamebook', path: '/play/zuzu-gamebook', within: ['/play/zuzu-gamebook'] },
} as const satisfies Record<string, { label: string; path: GamePath; within: readonly GamePath[] }>
export type GameId = keyof typeof GAMES
export const isGameId = (value: unknown): value is GameId => typeof value === 'string' && Object.hasOwn(GAMES, value)

/** Every game page is laid out and streamed at this size, 16:10. */
export const GAME_PICTURE = { width: 1280, height: 800, fps: 30 } as const

/** Whether a Kind Robots path is still part of a game (its own page, or a page under it). */
export function gameOwnsPath(game: GameId, path: string): boolean {
  return GAMES[game].within.some(own => path === own || path.startsWith(own + '/') || path.startsWith(own + '-'))
}

/** A physical arcade cabinet stays on its own query-selected game, including SPA navigation. */
export function gameOwnsLocation(game: GameId, pathname: string, search: string): boolean {
  if (!game.startsWith('arcade-')) return gameOwnsPath(game, pathname)
  const selected = new URLSearchParams(search).getAll('game')
  return pathname === '/play/arcade' && selected.length === 1 && selected[0] === game.slice('arcade-'.length)
}

/** Pictures this device can decode, best first. H.264 has a hardware decoder on Quest; VP8 is the fallback. */
export type GameCodec = 'h264' | 'vp8'
export const GAME_CODECS: Record<GameCodec, string> = { h264: 'avc1.42E020', vp8: 'vp8' }

/** KeyboardEvent.code -> [key, shifted key, Windows virtual key]. Keys a page can use, none that drive a browser. */
export const GAME_KEYS: Readonly<Record<string, readonly [string, string, number]>> = (() => {
  const keys: Record<string, readonly [string, string, number]> = {
    Enter: ['\r', '\r', 13], Escape: ['Escape', 'Escape', 27], Backspace: ['Backspace', 'Backspace', 8], Tab: ['Tab', 'Tab', 9], Delete: ['Delete', 'Delete', 46],
    ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowRight: ['ArrowRight', 'ArrowRight', 39], ArrowDown: ['ArrowDown', 'ArrowDown', 40],
    Home: ['Home', 'Home', 36], End: ['End', 'End', 35], PageUp: ['PageUp', 'PageUp', 33], PageDown: ['PageDown', 'PageDown', 34],
    ShiftLeft: ['Shift', 'Shift', 16], ShiftRight: ['Shift', 'Shift', 16], Space: [' ', ' ', 32],
    Minus: ['-', '_', 189], Equal: ['=', '+', 187], BracketLeft: ['[', '{', 219], BracketRight: [']', '}', 221], Backslash: ['\\', '|', 220],
    Semicolon: [';', ':', 186], Quote: ["'", '"', 222], Backquote: ['`', '~', 192], Comma: [',', '<', 188], Period: ['.', '>', 190], Slash: ['/', '?', 191],
  }
  for (let i = 0; i < 26; i++) { const letter = String.fromCharCode(97 + i); keys['Key' + letter.toUpperCase()] = [letter, letter.toUpperCase(), 65 + i] }
  for (let i = 0; i < 10; i++) keys['Digit' + i] = [String(i), ')!@#$%^&*('[i]!, 48 + i]
  return Object.freeze(keys)
})()

export type GameCommand =
  | { type: 'home' }
  /** Lost a picture: send a whole one. */
  | { type: 'refresh' }
  | { type: 'dialog'; accept: boolean }
  | { type: 'move'; x: number; y: number }
  | { type: 'button'; button: DesktopButton; down: boolean; x: number; y: number }
  | { type: 'wheel'; dx: number; dy: number }
  | { type: 'key'; code: string; down: boolean }
  | { type: 'text'; text: string }

function fields(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key))) throw new Error('Invalid game message')
  return value as Record<string, unknown>
}
const flag = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw new Error('Invalid game flag')
  return value
}

export function parseGameCommand(value: unknown): GameCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'home' || type === 'refresh') { fields(value, ['type']); return { type } }
  if (type === 'dialog') return { type, accept: flag(fields(value, ['type', 'accept']).accept) }
  if (type === 'key') {
    const command = fields(value, ['type', 'code', 'down'])
    if (typeof command.code !== 'string' || !Object.hasOwn(GAME_KEYS, command.code)) throw new Error('Invalid game key')
    return { type, code: command.code, down: flag(command.down) }
  }
  if (type === 'text') return { type, text: desktopText(fields(value, ['type', 'text']).text) }
  // Pointer and wheel mean what they mean for the PC desktop: fractions of the picture, whole scroll notches.
  if (type === 'move' || type === 'button' || type === 'wheel') return parseDesktopCommand(value) as GameCommand
  throw new Error('Invalid game message')
}

/** What a page asks for when it takes a table: which game, and what it can decode. */
export type GameRequest = { game: GameId; codecs: GameCodec[] }
export function parseGameRequest(value: unknown): GameRequest {
  const request = fields(value, ['game', 'codecs'])
  if (!isGameId(request.game)) throw new Error('Unknown game')
  const codecs = request.codecs
  if (!Array.isArray(codecs) || !codecs.length || codecs.length > 2 || new Set(codecs).size !== codecs.length ||
      codecs.some(codec => codec !== 'h264' && codec !== 'vp8')) throw new Error('Invalid game codecs')
  return { game: request.game, codecs: codecs as GameCodec[] }
}

export type GamePhase = 'opening' | 'playing' | 'failed'
export type GameEvent =
  | { type: 'game-state'; phase: GamePhase }
  | { type: 'game-video'; codec: string; width: number; height: number }
  | { type: 'game-audio'; sampleRate: number; channels: number }
  /** The page asks something with a browser dialog, which the picture cannot show; null when it is answered. */
  | { type: 'game-dialog'; message: string | null; choice: boolean }
  | { type: 'game-ended'; reason: 'replaced' | 'denied' | 'host-stopped' | 'busy' | 'unavailable' }
const ENDED = ['replaced', 'denied', 'host-stopped', 'busy', 'unavailable']
const whole = (value: unknown, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error('Invalid game number')
  return value
}

export function parseGameEvent(value: unknown): GameEvent {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'game-state') {
    const { phase } = fields(value, ['type', 'phase'])
    if (phase !== 'opening' && phase !== 'playing' && phase !== 'failed') throw new Error('Invalid game phase')
    return { type, phase }
  }
  if (type === 'game-video') {
    const { codec, width, height } = fields(value, ['type', 'codec', 'width', 'height'])
    if (typeof codec !== 'string' || !/^(avc1\.[0-9a-fA-F]{6}|vp8)$/.test(codec)) throw new Error('Invalid game codec')
    return { type, codec, width: whole(width, 16, 4096), height: whole(height, 16, 4096) }
  }
  if (type === 'game-audio') {
    const { sampleRate, channels } = fields(value, ['type', 'sampleRate', 'channels'])
    return { type, sampleRate: whole(sampleRate, 8000, 96000), channels: whole(channels, 1, 2) }
  }
  if (type === 'game-dialog') {
    const { message, choice } = fields(value, ['type', 'message', 'choice'])
    if (message !== null && (typeof message !== 'string' || message.length > 400)) throw new Error('Invalid game dialog')
    return { type, message, choice: flag(choice) }
  }
  if (type === 'game-ended') {
    const { reason } = fields(value, ['type', 'reason'])
    if (!ENDED.includes(reason as string)) throw new Error('Invalid game end')
    return { type, reason: reason as Extract<GameEvent, { type: 'game-ended' }>['reason'] }
  }
  throw new Error('Invalid game event')
}

// Pictures and sound are binary: one byte (bit 0: key picture, bit 1: sound),
// a 32-bit millisecond timestamp, then one encoded picture or packet.
const HEADER = 5
export const MAX_GAME_FRAME = 4 * 1024 * 1024
export type GameFrame = { kind: 'video' | 'audio'; key: boolean; timestamp: number; data: Uint8Array }
export function encodeGameFrame({ kind, key, timestamp, data }: GameFrame): Uint8Array {
  const frame = new Uint8Array(HEADER + data.length)
  frame[0] = (key ? 1 : 0) | (kind === 'audio' ? 2 : 0)
  new DataView(frame.buffer).setUint32(1, Math.floor(timestamp) >>> 0)
  frame.set(data, HEADER)
  return frame
}
export function decodeGameFrame(buffer: ArrayBuffer): GameFrame {
  if (buffer.byteLength <= HEADER || buffer.byteLength > MAX_GAME_FRAME + HEADER) throw new Error('Invalid game frame')
  const view = new DataView(buffer), flags = view.getUint8(0)
  if (flags > 3) throw new Error('Invalid game frame')
  return { kind: flags & 2 ? 'audio' : 'video', key: (flags & 1) === 1, timestamp: view.getUint32(1), data: new Uint8Array(buffer, HEADER) }
}
