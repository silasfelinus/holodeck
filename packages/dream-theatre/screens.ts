// Where the screens of the Dream Theatre hang (Conductor resonance-worlds t-021): over the
// stage, on the sky for whoever lies on the cushions, and out over the clouds by the rail.
// Data alone, because profiles.ts holds it.
import type { WorldScreens } from '../resonance/screenSettings.ts'
import { eyesIn, seatOf } from './plan.ts'

export const DREAM_SCREENS: WorldScreens = {
  frame: 'cloud-kingdom', fixedSpot: 'stage',
  spots: [
    { id: 'stage', label: 'Over the stage', at: [0, 5.9, 16.4], eyes: eyesIn(seatOf('sofa')!), widest: 14, shapes: ['one', 'three', 'round'], ring: { middle: [0, 5.7, 0], radius: 9 } },
    { id: 'sky', label: 'On the sky', at: [0, 12.2, 9.2], eyes: eyesIn(seatOf('cushions')!), widest: 14, shapes: ['one'] },
    { id: 'clouds', label: 'Over the clouds', at: [28, 6.6, -4.6], eyes: eyesIn(seatOf('rail')!), widest: 17, shapes: ['one'] },
  ],
}
