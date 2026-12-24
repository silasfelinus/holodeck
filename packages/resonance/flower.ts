// The song's flower as a flat ring of light (Conductor resonance-worlds
// t-007): twelve petals, one for each note, C ahead (+z) and on round like a
// clock. Its outline is the song's own; the petals of the notes sounding now
// are the bright, wide ones, so it can be read without telling the colours apart.
import { PITCHES } from './pitch.ts'
import { songOutline } from './worldColor.ts'
import type { WorldColor } from './worldColor.ts'

/** Corners of each petal's band. */
const STEPS = 8
export const FLOWER_SEGMENTS = PITCHES * STEPS
export const FLOWER_TRIANGLES = FLOWER_SEGMENTS * 2

export type FlowerMesh = { positions: Float32Array; colors: Float32Array; indices: number[] }
/** Two rows of corners, inner and outer, once round and closed. */
export function flowerMesh(): FlowerMesh {
  const corners = (FLOWER_SEGMENTS + 1) * 2, indices: number[] = []
  for (let i = 0; i < FLOWER_SEGMENTS; i++) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  return { positions: new Float32Array(corners * 3), colors: new Float32Array(corners * 4), indices }
}
/** Draws the flower as it is now, 1 across from the middle to its longest petal's tip. */
export function drawFlower(mesh: FlowerMesh, color: Pick<WorldColor, 'look' | 'notes' | 'note' | 'mix' | 'amount'>) {
  const { positions, colors } = mesh, { mix, amount } = color
  const notes = Array.from({ length: PITCHES }, (_, pitch) => color.note(pitch))
  for (let i = 0; i <= FLOWER_SEGMENTS; i++) {
    // Half a petal back, so that a petal's own corners share its colour.
    const at = i / STEPS - 0.5, angle = at * Math.PI / 6
    const pitch = Math.floor(at + 0.5) % PITCHES, rgb = notes[pitch]!, level = color.notes[pitch]!
    const lobe = Math.max(0, Math.cos((at - Math.round(at)) * Math.PI)) ** 0.8
    const far = songOutline(color.look, at * 30), near = far - 0.035 - 0.12 * level * lobe * amount
    const light = 1 - 0.65 * amount + 0.65 * amount * level * (0.4 + 0.6 * lobe)
    for (const [row, reach] of [[0, near], [1, far]] as const) {
      const corner = i * 2 + row
      positions[corner * 3] = Math.sin(angle) * reach; positions[corner * 3 + 1] = 0; positions[corner * 3 + 2] = Math.cos(angle) * reach
      for (let c = 0; c < 3; c++) colors[corner * 4 + c] = mix[c]! + (rgb[c]! - mix[c]!) * amount
      colors[corner * 4 + 3] = light
    }
  }
}
