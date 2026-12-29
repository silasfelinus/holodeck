// The map of a music world and the face of its guide board (Conductor resonance-worlds t-029): where
// everything on them is, what a press there means, and how it is painted. The same map is on the tablet's
// Places tab. Layout, drawing and hit tests only; guideBoard.ts stands the board in the world.
import { WAY_WORLDS, onMap, otherWorlds } from '../../../packages/resonance/wayfinding.ts'
import type { MapMark, WayId, WayLook, WayWorld } from '../../../packages/resonance/wayfinding.ts'

export type Rect = { x: number; y: number; width: number; height: number }
type Ctx = CanvasRenderingContext2D
export type WayPicture = (id: WayId) => (CanvasImageSource & { width: number; height: number }) | null
/** What there is to say about a world now. */
export type WayNow = {
  /** The place of the screen on the map: the spot that is chosen. */
  screen: { at: readonly [number, number]; on: boolean }
  /** In a private room, where one's own music and films play. */
  joined: boolean
  /** The track that is on, or nothing. */
  playing: string
  film: boolean
}
/** Somebody on the map, and which way they look (0 is north). */
export type You = { x: number; z: number; yaw: number }
export type WayKey = `go-${WayId}` | 'player' | 'screen' | 'choose' | 'join'

export const BOARD = { width: 1536, height: 1024 } as const
const EDGE = 40, GAP = 24
const TILES = WAY_WORLDS.length - 1, TILE = { y: 128, width: (BOARD.width - 2 * EDGE - (TILES - 1) * GAP) / TILES, height: 318 }
export const BOARD_MAP: Rect = { x: EDGE, y: 474, width: 510, height: 510 }
const ROWS = { x: 578, width: BOARD.width - EDGE - 578, y: 474, height: 154 }
export type WaySpot = Rect & { key: WayKey; title: string; line: string }

/** Everything on the board that can be pressed. */
export function boardSpots(world: WayWorld, now: WayNow): WaySpot[] {
  const row = (i: number, key: WayKey, title: string, line: string): WaySpot => ({ x: ROWS.x, y: ROWS.y + i * (ROWS.height + GAP), width: ROWS.width, height: ROWS.height, key, title, line })
  return [
    ...otherWorlds(world.id).map((to, i): WaySpot => ({ x: EDGE + i * (TILE.width + GAP), y: TILE.y, width: TILE.width, height: TILE.height, key: `go-${to.id}`, title: to.name, line: '' })),
    row(0, 'player', 'Take me to the music', world.player.name + ', ' + world.player.where),
    row(1, 'screen', now.screen.on ? 'Close the theatre screen' : 'Open the theatre screen', now.screen.on ? 'It hangs where the map shows it' : 'Films, music videos and slideshows, right here'),
    now.joined ? row(2, 'choose', 'Choose something to watch', 'From your library: it opens the screen by itself')
      : row(2, 'join', 'Sign in for your own library', 'Your music and films play in your private room'),
  ]
}
export const inside = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
/** What a press at this pixel of the board means: on the map, its music player and its screen answer too. */
export function boardAt(world: WayWorld, now: WayNow, x: number, y: number): WayKey | null {
  return boardSpots(world, now).find(spot => inside(spot, x, y))?.key ?? mapAt(world, now, BOARD_MAP, x, y)
}
type Spot = Rect & { key: 'player' | 'screen' }
/** The two places on a map that answer to a press, each as large as a fingertip asks. */
export function mapSpots(world: WayWorld, now: Pick<WayNow, 'screen'>, rect: Rect): Spot[] {
  const size = rect.width, r = size * 0.062
  const at = (x: number, z: number, key: 'player' | 'screen') => { const [u, v] = clamp(onMap(world, x, z, size), size, r); return { x: rect.x + u - r, y: rect.y + v - r, width: r * 2, height: r * 2, key } }
  const spots = [at(world.player.at[0], world.player.at[2], 'player'), at(...now.screen.at, 'screen')]
  // A screen that hangs right over the player steps aside on the map: both have to be found.
  const [player, screen] = spots as [Spot, Spot], dx = screen.x - player.x, dy = screen.y - player.y, apart = Math.hypot(dx, dy)
  if (apart < r * 2.1) { const k = apart < 0.01 ? 0 : r * 2.1 / apart; screen.x = player.x + (k ? dx * k : 0); screen.y = player.y + (k ? dy * k : -r * 2.1) }
  return spots
}
const clamp = ([u, v]: [number, number], size: number, r: number): [number, number] => [Math.max(r + 2, Math.min(size - r - 2, u)), Math.max(r + 2, Math.min(size - r - 2, v))]
export function mapAt(world: WayWorld, now: Pick<WayNow, 'screen'>, rect: Rect, x: number, y: number): 'player' | 'screen' | null {
  return mapSpots(world, now, rect).find(spot => inside(spot, x, y))?.key ?? null
}

// ----- painting -----
export function fitted(c: Ctx, words: string, most: number) { let t = words; while (t.length > 1 && c.measureText(t).width > most) t = t.slice(0, -2).trimEnd() + '…'; return t }
/** A picture over the whole of a frame. */
export function coverWith(c: Ctx, art: CanvasImageSource & { width: number; height: number }, { x, y, width, height }: Rect, high = 0.45) {
  const scale = Math.max(width / art.width, height / art.height), w = width / scale, h = height / scale
  c.drawImage(art, (art.width - w) / 2, (art.height - h) * high, w, h, x, y, width, height)
}
function sign(c: Ctx, kind: MapMark['sign'], x: number, y: number, r: number) {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round'
  if (kind === 'seat') { c.fillStyle = 'rgba(20,14,30,0.75)'; c.beginPath(); c.arc(0, 0, r * 0.42, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r * 0.22, 0, 7); c.fill() }
  else if (kind === 'door') { c.fillStyle = 'rgba(20,14,30,0.85)'; c.beginPath(); c.moveTo(-r * 0.5, r * 0.6); c.lineTo(-r * 0.5, -r * 0.1); c.arc(0, -r * 0.1, r * 0.5, Math.PI, 0); c.lineTo(r * 0.5, r * 0.6); c.closePath(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.14; c.stroke() }
  else if (kind === 'sisters') { c.fillStyle = '#ff7fc0'; c.strokeStyle = 'rgba(20,14,30,0.85)'; c.lineWidth = r * 0.12; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.34, 0, r * 0.36, 0, 7); c.fill(); c.stroke() } }
  else { c.fillStyle = '#fff'; c.strokeStyle = 'rgba(20,14,30,0.85)'; c.lineWidth = r * 0.12; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? 0.2 : 0.5; c.lineTo(Math.sin(a) * r * k, -Math.cos(a) * r * k) } c.closePath(); c.fill(); c.stroke() }
  c.restore()
}
function halo(c: Ctx, words: string, x: number, y: number) { c.strokeStyle = 'rgba(14,10,24,0.85)'; c.lineJoin = 'round'; c.strokeText(words, x, y); c.fillText(words, x, y) }
/** The music player's own mark: a note in a bright disc. */
export function note(c: Ctx, x: number, y: number, r: number, tone: string, ink: string) {
  c.save(); c.translate(x, y); c.fillStyle = tone; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.strokeStyle = 'rgba(14,10,24,0.9)'; c.lineWidth = r * 0.13; c.stroke()
  c.fillStyle = c.strokeStyle = ink; c.lineWidth = r * 0.15; c.lineCap = 'round'; c.beginPath(); c.moveTo(-r * 0.2, r * 0.36); c.lineTo(-r * 0.2, -r * 0.46); c.lineTo(r * 0.42, -r * 0.6); c.lineTo(r * 0.42, r * 0.22); c.stroke()
  for (const [px, py] of [[-0.37, 0.38], [0.25, 0.24]] as const) { c.beginPath(); c.ellipse(px * r, py * r, r * 0.21, r * 0.16, -0.3, 0, 7); c.fill() }
  c.restore()
}
/** A screen's: a picture with a triangle to play it, filled when it is open. */
export function screenSign(c: Ctx, x: number, y: number, r: number, on: boolean) {
  c.save(); c.translate(x, y); c.lineJoin = 'round'; c.fillStyle = on ? '#fff' : 'rgba(18,12,30,0.88)'; c.strokeStyle = on ? 'rgba(14,10,24,0.9)' : '#fff'; c.lineWidth = r * 0.14
  c.beginPath(); c.rect(-r * 0.95, -r * 0.62, r * 1.9, r * 1.24); c.fill(); c.stroke()
  c.fillStyle = on ? '#c2316b' : '#fff'; c.beginPath(); c.moveTo(-r * 0.22, -r * 0.34); c.lineTo(r * 0.38, 0); c.lineTo(-r * 0.22, r * 0.34); c.closePath(); c.fill(); c.restore()
}
/** The map: north is up. `you`: somebody on it, or the board they read. */
export function drawMap(c: Ctx, world: WayWorld, rect: Rect, now: Pick<WayNow, 'screen'>, you: You | null, words = true) {
  const { map, look } = world, size = rect.width, k = size / map.half / 2, at = (p: readonly [number, number]) => { const [x, y] = onMap(world, p[0], p[1], size); return [rect.x + x, rect.y + y] as const }
  c.save(); c.beginPath(); c.roundRect(rect.x, rect.y, size, rect.height, size * 0.035); c.clip()
  c.fillStyle = map.ground; c.fillRect(rect.x, rect.y, size, rect.height)
  for (const shape of map.shapes) {
    c.fillStyle = c.strokeStyle = shape.tone; c.lineCap = 'butt'; c.lineJoin = 'round'
    if (shape.kind === 'line') { c.lineWidth = Math.max(1.5, shape.wide * k); c.beginPath(); for (const p of shape.points) c.lineTo(...at(p)); c.stroke(); continue }
    const [x, y] = at(shape.at); c.save(); c.translate(x, y); c.beginPath()
    if (shape.kind === 'disc') c.arc(0, 0, shape.r * k, 0, 7); else { c.rotate(shape.yaw ?? 0); c.rect(-shape.half[0] * k, -shape.half[1] * k, shape.half[0] * 2 * k, shape.half[1] * 2 * k) }
    c.fill(); if (shape.edge) { c.strokeStyle = shape.edge; c.lineWidth = Math.max(2, size * 0.006); c.stroke() } c.restore()
  }
  const r = size * 0.062, [player, screen] = mapSpots(world, now, rect) as [Spot, Spot], middle = (s: Rect) => [s.x + s.width / 2, s.y + s.height / 2] as const
  const [px, py] = middle(player), [sx, sy] = middle(screen)
  c.font = `600 ${Math.round(size * 0.042)}px ${look.font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = size * 0.012
  for (const mark of map.marks) {
    const [x, y] = at(mark.at)
    // The two that matter most are never covered.
    if (Math.hypot(x - px, y - py) < r * 1.4 || Math.hypot(x - sx, y - sy) < r * 1.4) continue
    sign(c, mark.sign, x, y, r * 0.72)
    if (words && mark.label) { c.fillStyle = '#fff'; c.lineWidth = size * 0.012; const wide = c.measureText(mark.label).width / 2 + 4; halo(c, mark.label, Math.max(rect.x + wide, Math.min(rect.x + size - wide, x)), y + r * 0.72 + size * 0.026) }
  }
  screenSign(c, sx, sy, r * 0.86, now.screen.on)
  if (you) {
    const [x, y] = at([you.x, you.z]), u = Math.max(rect.x + r, Math.min(rect.x + size - r, x)), v = Math.max(rect.y + r, Math.min(rect.y + size - r, y))
    c.save(); c.translate(u, v); c.rotate(you.yaw); c.fillStyle = '#ffe14d'; c.strokeStyle = 'rgba(14,10,24,0.95)'; c.lineWidth = r * 0.16; c.lineJoin = 'round'
    c.beginPath(); c.moveTo(0, -r * 0.85); c.lineTo(r * 0.58, r * 0.6); c.lineTo(0, r * 0.28); c.lineTo(-r * 0.58, r * 0.6); c.closePath(); c.stroke(); c.fill(); c.restore()
    if (words) { c.fillStyle = '#ffe14d'; c.lineWidth = size * 0.012; const wide = c.measureText('You').width / 2 + 4; halo(c, 'You', Math.max(rect.x + wide, Math.min(rect.x + size - wide, u)), v + r * 1.05) }
  }
  note(c, px, py, r, look.lit, look.litText)
  c.font = `700 ${Math.round(size * 0.05)}px ${look.font}`; c.fillStyle = look.lit; c.lineWidth = size * 0.014
  if (words) halo(c, 'Music', px, py + r + size * 0.034)
  c.restore()
  c.strokeStyle = look.rim; c.lineWidth = Math.max(2, size * 0.008); c.beginPath(); c.roundRect(rect.x, rect.y, size, rect.height, size * 0.035); c.stroke()
}
/** One of the other worlds: its picture and its name. */
export function drawWorldTile(c: Ctx, to: WayWorld, rect: Rect, picture: ReturnType<WayPicture>, rim: string, name = 34) {
  const { x, y, width, height } = rect, bar = Math.round(name * 1.75)
  c.save(); c.beginPath(); c.roundRect(x, y, width, height, 18); c.clip()
  if (picture) coverWith(c, picture, rect)
  else { const g = c.createLinearGradient(x, y, x + width * 0.4, y + height); g.addColorStop(0, to.look.lit); g.addColorStop(0.5, to.look.ground[0]); g.addColorStop(1, to.look.ground[1]); c.fillStyle = g; c.fillRect(x, y, width, height) }
  c.fillStyle = 'rgba(10,7,18,0.8)'; c.fillRect(x, y + height - bar, width, bar)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${name}px ${to.look.font}`; c.fillStyle = '#fff'; c.fillText(fitted(c, to.name, width - 24), x + width / 2, y + height - bar / 2 + 1); c.restore()
  c.strokeStyle = rim; c.lineWidth = 4; c.beginPath(); c.roundRect(x, y, width, height, 18); c.stroke()
}
const button = (c: Ctx, look: WayLook, { x, y, width, height, title, line }: WaySpot, lit: boolean, draw: (x: number, y: number, r: number) => void) => {
  c.fillStyle = lit ? look.lit : look.key; c.beginPath(); c.roundRect(x, y, width, height, 22); c.fill(); c.strokeStyle = look.rim; c.lineWidth = 3; c.stroke()
  draw(x + 82, y + height / 2, 46)
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = lit ? look.litText : look.title; c.font = `700 48px ${look.font}`; c.fillText(fitted(c, title, width - 190), x + 158, y + 72)
  c.fillStyle = lit ? look.litText : look.text; c.font = '400 31px system-ui, sans-serif'; c.fillText(fitted(c, line, width - 190), x + 158, y + 118)
}
/** The whole board. */
export function drawBoard(c: Ctx, world: WayWorld, now: WayNow, picture: WayPicture) {
  const { look } = world, { width: W, height: H } = BOARD, back = c.createLinearGradient(0, 0, 0, H)
  back.addColorStop(0, look.ground[0]); back.addColorStop(1, look.ground[1]); c.fillStyle = back; c.fillRect(0, 0, W, H)
  c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = look.title; c.font = `700 62px ${look.font}`; c.fillText(world.name, EDGE + 6, 86)
  c.textAlign = 'right'; c.fillStyle = look.soft; c.font = '400 32px system-ui, sans-serif'
  c.fillText(now.playing ? fitted(c, '♪ ' + now.playing, 640) : 'Press a picture to go there', W - EDGE - 6, 82)
  for (const spot of boardSpots(world, now)) {
    if (spot.key.startsWith('go-')) { const to = otherWorlds(world.id).find(w => 'go-' + w.id === spot.key)!; drawWorldTile(c, to, spot, picture(to.id), look.rim, 28); continue }
    button(c, look, spot, spot.key === 'screen' && now.screen.on, (x, y, r) => {
      if (spot.key === 'player') note(c, x, y, r, look.lit, look.litText)
      else if (spot.key === 'screen') screenSign(c, x, y, r, now.screen.on)
      else { c.fillStyle = look.title; for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) c.fillRect(x + dx * 28 - 11, y + dy * 28 - 11, 22, 22) }
    })
  }
  drawMap(c, world, BOARD_MAP, now, { x: world.board.at[0], z: world.board.at[2], yaw: world.board.yaw })
}
/** When this changes the board is painted again. */
export const boardSigned = (now: WayNow, pictures: number) => [now.screen.at, now.screen.on, now.joined, now.playing, pictures].join('|')

// ----- under a screen that is open -----
export type StripKey = 'choose' | 'toggle' | 'next' | 'smaller' | 'larger' | 'place' | 'here' | 'close'
export const STRIP = { width: 1440, height: 150 } as const
export function stripSpots(paused: boolean): (Rect & { key: StripKey; label: string })[] {
  const keys: [StripKey, string, number][] = [['choose', 'Choose', 2.1], ['toggle', paused ? 'Play' : 'Pause', 1.5], ['next', 'Next', 1.35], ['smaller', '−', 0.8], ['larger', '+', 0.8], ['place', 'Move', 1.4], ['here', 'Before me', 2.1], ['close', 'Close', 1.5]]
  const all = keys.reduce((sum, [, , w]) => sum + w, 0), free = STRIP.width - 16 - 10 * (keys.length - 1)
  let x = 8
  return keys.map(([key, label, w]) => { const width = free * w / all, spot = { key, label, x, y: 14, width, height: STRIP.height - 28 }; x += width + 10; return spot })
}
export function drawStrip(c: Ctx, look: WayLook, paused: boolean) {
  c.clearRect(0, 0, STRIP.width, STRIP.height); c.fillStyle = look.ground[1]; c.beginPath(); c.roundRect(0, 0, STRIP.width, STRIP.height, 34); c.fill(); c.strokeStyle = look.rim; c.lineWidth = 5; c.stroke()
  c.textAlign = 'center'; c.textBaseline = 'middle'
  for (const { key, label, x, y, width, height } of stripSpots(paused)) {
    c.fillStyle = key === 'choose' ? look.lit : look.key; c.beginPath(); c.roundRect(x, y, width, height, 24); c.fill()
    c.fillStyle = key === 'choose' ? look.litText : look.title; c.font = `700 ${label.length < 2 ? 76 : 46}px ${look.font}`; c.fillText(label, x + width / 2, y + height / 2 + 2)
  }
}
/** The sign in the middle of where a screen would hang, while it is shut. */
export const SHUT = { width: 1024, height: 200 } as const
export function drawShut(c: Ctx, look: WayLook) {
  const { width: W, height: H } = SHUT
  c.clearRect(0, 0, W, H); c.fillStyle = look.ground[1]; c.globalAlpha = 0.86; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, (H - 8) / 2); c.fill(); c.globalAlpha = 1; c.strokeStyle = look.mark; c.lineWidth = 6; c.stroke()
  screenSign(c, 130, H / 2, 58, false); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = look.title; c.font = `700 72px ${look.font}`; c.fillText('Open the theatre screen', 226, H / 2 + 4, W - 280)
}
/** Over the music player, to be seen from anywhere. */
export const SIGN = { width: 512, height: 512 } as const
export function drawSign(c: Ctx, look: WayLook) {
  c.clearRect(0, 0, 512, 512); const glow = c.createRadialGradient(256, 200, 60, 256, 200, 230); glow.addColorStop(0, look.mark); glow.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = 0.4; c.fillStyle = glow; c.fillRect(0, 0, 512, 440); c.globalAlpha = 1
  note(c, 256, 196, 118, look.lit, look.litText); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 104px ${look.font}`; c.fillStyle = look.title; c.lineWidth = 18; halo(c, 'Music', 256, 408)
}
