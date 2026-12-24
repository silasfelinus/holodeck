// Where a theatre screen may hang in the Abyssal Symphony (Conductor resonance-worlds t-020):
// one for each seat, with nothing that stands between them, and room round it for what swims.
// Three beside one another hang wherever there is room; the ones all round hang inside the
// ring of pillars, over the heads of whoever sits on the steps.
import type { WorldScreens } from '../resonance/screenSettings.ts'
import { SEATS, under } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** Eyes of somebody who sits there on the page; in a headset they are as high as they are. */
const eyes = (id: string): Vec3 => { const { at } = SEATS.find(s => s.id === id)!; return [at[0], under(at[0], at[2], at[1] + 0.3) + 1.3, at[2]] }
export const ABYSS_SCREENS: WorldScreens = {
  frame: 'oceanic-dream',
  spots: [
    { id: 'hall', label: 'In the hall', at: [0, 5.9, 9.5], eyes: eyes('steps'), widest: 10.4, shapes: ['one', 'three', 'round'], ring: { middle: [0, 5.6, 0], radius: 9.3 } },
    { id: 'edge', label: 'Over the deep', at: [0.6, 7.6, 49], eyes: eyes('edge'), widest: 21, shapes: ['one', 'three'] },
    { id: 'temple', label: 'By the temple', at: [-15.6, 11.2, 5.3], eyes: eyes('temple'), widest: 9.4, shapes: ['one'] },
  ],
}
