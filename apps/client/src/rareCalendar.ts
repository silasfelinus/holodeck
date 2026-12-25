// The one calendar of rare events on this device (Conductor resonance-worlds t-023): every
// music world's director asks it, and it is kept between visits.
import { RareCalendar } from '../../../packages/resonance/rareCalendar.ts'

const storage = () => { try { return window.localStorage } catch { return undefined } }
export const rareCalendar = new RareCalendar(storage())
