// What the boards of the farm, the wood, the pond, the curio shop and the observatory say, on one sheet of their own, and the
// two things there that move: the pump's wheel, and the lights that wander.
import { WHEEL } from '../../../packages/superfamous/outskirts.ts'
import type { OutskirtSign } from '../../../packages/superfamous/outskirts.ts'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { BODY, DISPLAY, INK } from './streetArt.ts'
import type { Cell, Ctx } from './streetArt.ts'

export const OUTSKIRTS_SHEET = { width: 1024, height: 3936 } as const
const CELLS: Readonly<Record<OutskirtSign['says'], Cell>> = { farm: [0, 0, 1024, 240], wood: [0, 240, 1024, 240], 'farm-notice': [0, 480, 512, 340], 'wood-notice': [512, 480, 512, 340], hay: [0, 820, 512, 204], spores: [512, 820, 512, 204], pond: [0, 1024, 1024, 240], 'pond-notice': [0, 1264, 512, 340], 'pond-rules': [512, 1264, 512, 204], curio: [0, 2188, 1024, 240], 'curio-notice': [0, 2428, 512, 340], 'curio-rules': [512, 2428, 512, 204], observatory: [0, 2768, 1024, 240], 'observatory-notice': [0, 3008, 512, 340], 'observatory-rules': [512, 3008, 512, 204], sluice: [0, 1608, 1024, 240], 'sluice-notice': [0, 1848, 510, 340], outfall: [0, 3352, 1024, 240], 'outfall-notice': [0, 3594, 510, 340] }
export const outskirtCell = (says: OutskirtSign['says']): Cell => CELLS[says]

const SLIME = '#b4ec1e'
function fit(c: Ctx, text: string, x: number, y: number, size: number, wide: number, color: string, face = DISPLAY, weight = 900) {
  c.font = `${weight} ${size}px ${face}`; const long = c.measureText(text).width
  if (long > wide) c.font = `${weight} ${Math.floor(size * wide / long)}px ${face}`
  c.fillStyle = color; c.fillText(text, x, y)
}
/** Specks and scratches, the same ones every time. */
function worn(c: Ctx, [x, y, w, h]: Cell, color: string, seed: number) {
  const lose = (n: number) => { const s = Math.sin(n * 127.1 + seed) * 43758.5453; return s - Math.floor(s) }
  c.fillStyle = color; for (let i = 0; i < w / 7; i++) c.fillRect(x + lose(i) * w, y + lose(i + 0.5) * h, 1 + lose(i + 0.2) * 7, 1 + lose(i + 0.7) * 3)
}
function notice(c: Ctx, cell: Cell, lines: readonly [string, string, string]) {
  const [x, y, w, h] = cell, m = x + w / 2
  c.fillStyle = '#f2e4c4'; c.fillRect(x, y, w, h); c.strokeStyle = '#2f5a4a'; c.lineWidth = 8; c.strokeRect(x + 12, y + 12, w - 24, h - 24)
  c.fillStyle = '#2f5a4a'; c.fillRect(x + 12, y + 12, w - 24, 62); fit(c, 'DEPARTMENT OF MISPLACED THINGS', m, y + 45, 34, w - 60, '#f2e4c4')
  fit(c, lines[0], m, y + 122, 62, w - 60, INK); fit(c, lines[1], m, y + 184, 33, w - 56, INK, BODY, 700); fit(c, lines[2], m, y + 226, 33, w - 56, INK, BODY, 700)
  fit(c, 'If found, please put this notice back.', m, y + 294, 25, w - 60, '#5a6a5a', BODY, 600)
  c.save(); c.translate(x + w - 86, y + 268); c.rotate(-0.24); c.strokeStyle = '#c0304a'; c.lineWidth = 5; c.strokeRect(-62, -22, 124, 44); fit(c, 'PENDING', 0, 2, 28, 108, '#c0304a'); c.restore()
  worn(c, cell, '#c8b48a', x + 3)
}
export function paintOutskirts(c: Ctx) {
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  // The council's own board. Somebody has seen to the name, as everywhere.
  { const [x, y, w, h] = CELLS.farm; c.fillStyle = '#f6f2df'; c.fillRect(x, y, w, h); c.fillStyle = '#2f6a4a'; c.fillRect(x, y + 172, w, 68)
    c.textAlign = 'left'; c.font = `900 132px ${DISPLAY}`; c.fillStyle = '#2f6a4a'; const slim = c.measureText('SLIM').width, rest = c.measureText('CITY FARM').width, gap = 74, k = Math.min(1, 940 / (slim + gap + rest)), from = 512 - (slim + gap + rest) * k / 2
    c.save(); c.translate(from, y + 92); c.scale(k, 1); c.fillText('SLIM', 0, 0); c.fillText('CITY FARM', slim + gap, 0); c.translate(slim + gap / 2, 4); c.rotate(0.12); c.textAlign = 'center'; c.font = `900 178px ${DISPLAY}`; c.strokeStyle = INK; c.lineWidth = 16; c.strokeText('E', 0, 0); c.fillStyle = SLIME; c.fillText('E', 0, 0); for (const [dx, long] of [[-26, 40], [2, 20], [27, 52]] as const) { c.fillRect(dx - 5, 56, 10, long); c.beginPath(); c.arc(dx, 56 + long, 8, 0, 7); c.fill() } c.restore()
    c.textAlign = 'center'; fit(c, 'NOTHING EXTRA. EXCEPT THE HAY', 512, y + 208, 46, 900, '#f6f2df'); worn(c, CELLS.farm, '#b8b49a', 1) }
  { const [x, y, w, h] = CELLS.wood; c.fillStyle = '#26402f'; c.fillRect(x, y, w, h); c.strokeStyle = '#4fe0b0'; c.lineWidth = 10; c.strokeRect(x + 12, y + 12, w - 24, h - 24)
    c.strokeStyle = INK; c.lineWidth = 18; c.font = `900 128px ${DISPLAY}`; c.strokeText('OVERFLOW WOOD', 512, y + 98, 920); c.fillStyle = '#c8ffe0'; c.fillText('OVERFLOW WOOD', 512, y + 98, 920); fit(c, 'Not a park. Please do not lick anything', 512, y + 188, 44, 880, '#ffd060', BODY, 700); worn(c, CELLS.wood, '#16281e', 2) }
  notice(c, CELLS['farm-notice'], ['ONE ITEM, MISSING', 'Believed to be in this haystack.', 'Staff wanted. Walk in.'])
  notice(c, CELLS['wood-notice'], ['LOG CLOSED', 'Something small has been mislaid inside.', 'An entrance will be fitted.'])
  notice(c, CELLS['pond-notice'], ['DUCKS, SEVERAL HUNDRED', 'One of them is not like the others.', 'Staff wanted. Mind the plug.'])
  notice(c, CELLS['curio-notice'], ['SHOP, NOT OURS', 'Stock is said to be in several dimensions.', 'Staff wanted. Do not make eye contact.'])
  { const [x, y, w, h] = CELLS.curio; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#3a2350'; c.fillRect(x, y, w, h); c.strokeStyle = '#ffc93c'; c.lineWidth = 9; c.strokeRect(x + 12, y + 12, w - 24, h - 24)
    // It looks back, a letter at a time.
    c.strokeStyle = INK; c.lineWidth = 22; c.font = `900 148px ${DISPLAY}`; const word = 'CURIOSITIES', wide = c.measureText(word).width, k = Math.min(1, 930 / wide); c.save(); c.translate(x + 512, y + 84); c.scale(k, 1); c.strokeText(word, 0, 0); c.fillStyle = '#ffd670'; c.fillText(word, 0, 0)
    { const from = -wide / 2 + c.measureText('CURI').width, o = c.measureText('O').width; for (const [r, color] of [[62, INK], [52, '#fff4e2'], [30, '#9be04a'], [15, INK]] as const) { c.fillStyle = color; c.beginPath(); c.ellipse(from + o / 2 + (r < 40 ? 6 : 0), 2 + (r < 40 ? 8 : 0), Math.min(r, o * 0.6 * r / 62), r * 0.96, 0, 0, 7); c.fill() } }
    c.restore(); fit(c, '& QUESTIONABLE DECISIONS', x + 512, y + 178, 58, 900, '#ff9ad0'); fit(c, 'Est. next Thursday', x + 512, y + 217, 24, 900, '#d8c8ff', BODY, 700); worn(c, CELLS.curio, '#241438', 11); c.restore() }
  notice(c, CELLS['observatory-notice'], ['SKY, MISFILED', 'Several constellations are not themselves.', 'Staff wanted. Bring a neck.'])
  { const [x, y, w, h] = CELLS.observatory; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#17153f'; c.fillRect(x, y, w, h); for (let i = 0; i < 70; i++) { c.fillStyle = i % 4 ? '#cfd8ff88' : '#ffd65acc'; c.beginPath(); c.arc(x + i * 211 % w, y + i * 97 % h, 1.5 + i % 4, 0, 7); c.fill() } c.strokeStyle = '#ffd65a'; c.lineWidth = 9; c.strokeRect(x + 12, y + 12, w - 24, h - 24)
    c.strokeStyle = INK; c.lineWidth = 24; c.font = `900 124px ${DISPLAY}`; c.strokeText('CONSTELLATION PRIZE', x + 512, y + 100, 940); c.fillStyle = '#ffe08a'; c.fillText('CONSTELLATION PRIZE', x + 512, y + 100, 940); fit(c, 'Nightly. If cloudy, please imagine', x + 512, y + 197, 42, 880, '#a8c0ff', BODY, 800); worn(c, CELLS.observatory, '#0c0a28', 13); c.restore() }
  { const [x, y, w, h] = CELLS['observatory-rules']; c.fillStyle = '#fff1cf'; c.fillRect(x, y, w, h); c.strokeStyle = '#3f4f9a'; c.lineWidth = 9; c.strokeRect(x + 10, y + 10, w - 20, h - 20); fit(c, 'DO NOT WAVE AT IT.', x + w / 2, y + 50, 46, w - 56, '#3f4f9a'); fit(c, 'IT WAVES BACK.', x + w / 2, y + 100, 46, w - 56, INK); fit(c, 'The other end of the telescope is occupied', x + w / 2, y + 150, 26, w - 60, INK, BODY, 700); worn(c, CELLS['observatory-rules'], '#c8b48a', 14) }
  { const [x, y, w, h] = CELLS['curio-rules']; c.fillStyle = '#fff1cf'; c.fillRect(x, y, w, h); c.strokeStyle = '#5b3a7c'; c.lineWidth = 9; c.strokeRect(x + 10, y + 10, w - 20, h - 20); fit(c, 'YOU BREAK IT,', x + w / 2, y + 50, 46, w - 56, '#5b3a7c'); fit(c, 'YOU BECOME IT.', x + w / 2, y + 100, 46, w - 56, INK); fit(c, 'Please do not feed, wind or apologize to anything', x + w / 2, y + 152, 24, w - 60, INK, BODY, 700); worn(c, CELLS['curio-rules'], '#c8b48a', 12) }
  { const [x, y, w, h] = CELLS.pond; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#2f9f98'; c.fillRect(x, y, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = i % 3 ? '#8ae6ff66' : '#ffffff77'; c.beginPath(); c.arc(x + i * 173 % w, y + i * 61 % h, 6 + i % 5 * 5, 0, 7); c.fill() }
    c.strokeStyle = INK; c.lineWidth = 24; c.font = `900 138px ${DISPLAY}`; c.save(); c.translate(512, y + 96); c.rotate(-0.02); c.strokeText('WHAT THE DUCK?!', 0, 0, 960); c.fillStyle = '#ffd42e'; c.fillText('WHAT THE DUCK?!', 0, 0, 960); c.restore()
    fit(c, 'Mostly rubber. Bath time is approximately Thursday', 512, y + 204, 40, 900, '#fff6e8', BODY, 800); worn(c, CELLS.pond, '#1f6a68', 7); c.restore() }
  { const [x, y, w, h] = CELLS['pond-rules']; c.fillStyle = '#fff1cf'; c.fillRect(x, y, w, h); c.strokeStyle = '#d8402f'; c.lineWidth = 9; c.strokeRect(x + 10, y + 10, w - 20, h - 20); fit(c, 'NO RUNNING. NO DIVING.', x + w / 2, y + 50, 44, w - 56, '#d8402f'); fit(c, 'NO LICENSE, NO QUACKING.', x + w / 2, y + 100, 44, w - 56, INK); fit(c, 'Ducks must be squeezed by staff only', x + w / 2, y + 150, 26, w - 60, INK, BODY, 700); worn(c, CELLS['pond-rules'], '#d8b88a', 8) }
  { const [x, y, w, h] = CELLS.sluice; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const deep = c.createLinearGradient(0, y, 0, y + h); deep.addColorStop(0, '#0f6a7a'); deep.addColorStop(1, '#0a1c44'); c.fillStyle = deep; c.fillRect(x, y, w, h)
    for (let i = 0; i < 7; i++) { c.strokeStyle = i % 2 ? '#8ae6ff33' : '#c9a2ff33'; c.lineWidth = 7; c.beginPath(); for (let k = 0; k <= 32; k++) c.lineTo(x + k * 32, y + 26 + i * 34 + Math.sin(k * 0.55 + i * 1.3) * 12); c.stroke() }
    c.strokeStyle = INK; c.lineWidth = 20; c.font = `900 118px ${DISPLAY}`; c.strokeText('ABYSSAL SYMPHONY', 512, y + 100, 960); c.fillStyle = '#d8fff8'; c.fillText('ABYSSAL SYMPHONY', 512, y + 100, 960); fit(c, 'Tonight and every night. Breathing is included', 512, y + 196, 42, 880, '#ffb0dc', BODY, 800); worn(c, CELLS.sluice, '#0a2a44', 9); c.restore() }
  { const [x, y, w, h] = CELLS['sluice-notice'], m = x + w / 2; c.fillStyle = '#dff4ee'; c.fillRect(x, y, w, h); c.strokeStyle = '#1f6a88'; c.lineWidth = 8; c.strokeRect(x + 12, y + 12, w - 24, h - 24); c.fillStyle = '#1f6a88'; c.fillRect(x + 12, y + 12, w - 24, 58); fit(c, 'DEPARTMENT OF DRAINS', m, y + 43, 36, w - 60, '#dff4ee')
    fit(c, 'THIS IS THE SEA', m, y + 116, 56, w - 60, INK); for (const [i, line] of ['We have written to it.', 'Until it replies, please keep to the left', 'and leave wet things where they live.'].entries()) fit(c, line, m, y + 172 + i * 40, 30, w - 60, INK, BODY, 700); fit(c, 'Seats at the bottom. Bring an album.', m, y + 304, 27, w - 60, '#c0304a', BODY, 800); worn(c, CELLS['sluice-notice'], '#a8ccc4', 10) }
  { const [x, y, w, h] = CELLS.outfall; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const dusk = c.createLinearGradient(0, y, 0, y + h); dusk.addColorStop(0, '#5a1a70'); dusk.addColorStop(0.55, '#ff3f7a'); dusk.addColorStop(1, '#ffb52e'); c.fillStyle = dusk; c.fillRect(x, y, w, h); for (let i = 0; i < 13; i++) { c.fillStyle = '#ffe07a30'; c.beginPath(); c.moveTo(512, y + h + 30); c.arc(512, y + h + 30, 640, -Math.PI + i * 0.25, -Math.PI + i * 0.25 + 0.12); c.fill() }
    c.strokeStyle = INK; c.lineWidth = 22; c.font = `900 138px ${DISPLAY}`; c.strokeText('NUCLEAR SUNSET', 512, y + 100, 960); c.fillStyle = '#fff1cf'; c.fillText('NUCLEAR SUNSET', 512, y + 100, 960); fit(c, 'Surf. Sand. Half-lives. Straight on through the drain', 512, y + 200, 41, 900, INK, BODY, 800); worn(c, CELLS.outfall, '#7a2050', 15); c.restore() }
  { const [x, y, w, h] = CELLS['outfall-notice'], m = x + w / 2; c.fillStyle = '#fff1cf'; c.fillRect(x, y, w, h); c.strokeStyle = '#1f7a80'; c.lineWidth = 8; c.strokeRect(x + 12, y + 12, w - 24, h - 24); c.fillStyle = '#1f7a80'; c.fillRect(x + 12, y + 12, w - 24, 58); fit(c, 'DEPARTMENT OF DRAINS', m, y + 43, 36, w - 60, '#fff1cf')
    fit(c, 'THERE IS NO BEACH', m, y + 116, 56, w - 60, INK); for (const [i, line] of ['We have checked. If you find a beach,', 'please do not tell anybody about it,', 'and shake out your towel before you return.'].entries()) fit(c, line, m, y + 172 + i * 40, 29, w - 60, INK, BODY, 700); fit(c, 'Bingo at all hours. Which there is none of.', m, y + 304, 25, w - 60, '#d8324f', BODY, 800); worn(c, CELLS['outfall-notice'], '#d8b88a', 16) }
  { const [x, y, w, h] = CELLS.hay; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#ffc832'; c.fillRect(x, y, w, h); c.fillStyle = '#ff7a1a'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(x + 120, y + h); c.arc(x + 120, y + h, 520, -Math.PI + i * 0.36, -Math.PI + i * 0.36 + 0.17); c.fill() }
    c.strokeStyle = INK; c.lineWidth = 16; c.font = `900 124px ${DISPLAY}`; c.strokeText('HAY', x + w / 2, y + 78); c.fillStyle = '#ffffff'; c.fillText('HAY', x + w / 2, y + 78); c.fillStyle = INK; c.fillRect(x, y + 146, w, 58); fit(c, 'You will think of something', x + w / 2, y + 176, 34, w - 40, '#ffc832', BODY, 700); worn(c, CELLS.hay, '#c8862a', 5); c.restore() }
  { const [x, y, w, h] = CELLS.spores; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#5a2a8a'; c.fillRect(x, y, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = i % 3 ? '#ff8ac866' : '#6ff0ff88'; c.beginPath(); c.arc(x + i * 137 % w, y + i * 71 % h, 4 + i % 5 * 3, 0, 7); c.fill() }
    c.strokeStyle = INK; c.lineWidth = 12; c.font = `900 72px ${DISPLAY}`; c.strokeText('SPORES!', x + w / 2, y + 62, w - 50); c.fillStyle = '#fff6e8'; c.fillText('SPORES!', x + w / 2, y + 62, w - 50); fit(c, 'You are already helping', x + w / 2, y + 126, 40, w - 50, '#ffd060', BODY, 800); fit(c, 'A message from the mushrooms', x + w / 2, y + 172, 25, w - 50, '#d8a0ff', BODY, 600); c.restore() }
}

const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
/** The wheel, its hub at the middle, turning about z. */
export function wheelParts(): Part[] {
  const r = WHEEL.radius, parts: Part[] = [p('ball', [0, -0.35, 0.1], [0.7, 0.7, 0.7], '#dba63a', 'plate'), p('ring', [0, -0.07, 0], [r * 1.72, 0.14, 0], '#a5532e', 'plain', { tip: Math.PI / 2 })]
  // One blade has been a bone for as long as anybody remembers.
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; parts.push(p('box', [Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62 - r * 0.36, 0], [i === 4 ? 0.26 : 0.62, r * 0.72, 0.08], i === 4 ? '#f2e4c4' : i % 2 ? '#8a83a6' : '#b02a3c', 'plain', { roll: -a, yaw: 0 })) }
  return parts
}
/** A dozen small lights round nothing in particular. */
export function wispParts(radius: number, color: string): Part[] {
  return Array.from({ length: 12 }, (_, i) => { const a = i * 2.4, r = radius * (0.35 + 0.65 * ((i * 7 % 12) / 12)), s = 0.09 + i % 3 * 0.04; return p('ball', [Math.sin(a) * r, (i * 5 % 12) / 12 * 3 - 1.5, Math.cos(a) * r], [s, s, s], color, 'glow') })
}
