// Where a theatre screen may hang in the Faerie Frequency (Conductor resonance-worlds t-017):
// one for each seat, and one for whoever stands by the altar. It hangs between the oak's
// boughs like a sheet somebody has put up for the evening; nothing grows before it.
import type { WorldScreens } from '../resonance/screenSettings.ts'
import { SEATS } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** Eyes of somebody who sits there on the page; in a headset they are as high as they are. */
const eyes = (id: string): Vec3 => { const { at } = SEATS.find(s => s.id === id)!; return [at[0], at[1] + 1.12, at[2]] }
export const FAERIE_SCREENS: WorldScreens = {
  frame: 'bioluminescence',
  spots: [
    { id: 'oak', label: 'Before the old oak', at: [0, 4.6, 12.8], eyes: eyes('log'), widest: 10.4, shapes: ['one', 'three', 'round'], ring: { middle: [0, 4.9, 0], radius: 10.4 } },
    { id: 'pool', label: 'Over the pool', at: [-13.4, 3.5, 6.4], eyes: eyes('pool'), widest: 6.4, shapes: ['one'] },
    { id: 'arch', label: 'Over the arch', at: [0, 5.5, -13.6], eyes: eyes('roots'), widest: 9.8, shapes: ['one', 'three'] },
  ],
}
