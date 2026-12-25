// The seashell console's own way of being the music player (Conductor resonance-worlds
// t-009, on t-005's worldPlayerBody.ts): its three crystals are back, play and on, the cover
// lies in the hollow of the shell, and the rest rises out of it as a sheet of lit water.
//
// The body's front looks toward -z and the model's toward +z; the console is turned half
// round in the hall, so the two meet. Pure, unit tested.
import type { PlayerBody } from './worldPlayerBody.ts'

/** How much larger than its file the console stands. */
export const CONSOLE_SCALE = 1.05
/** The crystals and the hollow as the file has them: x to the right of somebody facing it, z toward them. */
export const CONSOLE_FILE = { knobs: { previous: [-0.14729, 0.82328, 0.32572], toggle: [0, 0.78627, 0.36859], next: [0.14729, 0.82218, 0.32389] }, art: [0, 0.91207, 0.10029], /** How far the hollow leans back. */ lean: 1.02 } as const
const placed = ([x, y, z]: readonly [number, number, number], out = 0) => [x * CONSOLE_SCALE, y * CONSOLE_SCALE + Math.sin(CONSOLE_FILE.lean) * out, -z * CONSOLE_SCALE - Math.cos(CONSOLE_FILE.lean) * out] as const
export const SHELL: PlayerBody = {
  // Over the open shell, a little below the eyes of whoever stands at it, and leaning toward them.
  face: { at: [0, 1.9, -0.22], width: 0.86, lean: -0.05, opens: 3.2, lowers: 0.42, look: {
    ground: ['rgba(8, 62, 88, 0.80)', 'rgba(14, 22, 70, 0.88)'], clear: true, rim: '#8ff4ec', corner: 34, title: '#eafffb', text: '#bfe9ee', soft: '#8fc0d4',
    key: 'rgba(60, 140, 170, 0.45)', off: 'rgba(30, 60, 100, 0.35)', lit: '#7df3e6', mark: '#eafffb', litMark: '#05263a', bar: '#ff9fd4', barBack: 'rgba(120, 180, 220, 0.35)',
    font: 'system-ui, sans-serif', titleFont: 'Georgia, serif' } },
  knobs: (['previous', 'toggle', 'next'] as const).map(does => ({ does, at: placed(CONSOLE_FILE.knobs[does]), radius: 0.074 })),
  cover: { at: placed(CONSOLE_FILE.art, 0.02), radius: 0.112, lean: CONSOLE_FILE.lean },
}
