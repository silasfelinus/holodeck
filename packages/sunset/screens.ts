// Where a theatre screen may hang on this beach (Conductor resonance-worlds t-033): over the
// breakers, where the sun would be; against the cliff, as at a drive-in; and over the band.
import type { WorldScreens } from '../resonance/screenSettings.ts'
import { RESORT_CINEMA, SEATS } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** Eyes of somebody who sits there on the page; in a headset they are as high as they are. */
const eyes = (id: string): Vec3 => { const { at, up = 0 } = SEATS.find(s => s.id === id)!; return [at[0], up + 1.12, at[2]] }
export const SUNSET_SCREENS: WorldScreens = {
  frame: 'psychedelia',
  spots: [
    { id: 'sea', label: 'Over the breakers', at: [-8, 5.6, 26], eyes: [-4.5, 1.65, 4], widest: 13, shapes: ['one', 'three', 'round'], ring: { middle: [-4.5, 6.3, 4], radius: 10.8 } },
    { id: 'cliff', label: 'Drive-in on the cliff', at: [15.5, 6.6, -14.9], eyes: eyes('bingo'), widest: 9.6, shapes: ['one'] },
    { id: 'band', label: 'Over the band', at: [-19.2, 5.2, 7.6], eyes: [-6.5, 1.65, 2.4], widest: 8, shapes: ['one'] },
    { id: 'last-resort', label: 'Last Resort cinema', at: RESORT_CINEMA, eyes: [-27, 1.12, 13.1], widest: 4.3, shapes: ['one'] },
  ],
}
