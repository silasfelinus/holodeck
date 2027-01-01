// What the crew says over the flight: a line each, in the voices of Kind Robots' cast and comms
// bibles. They are words on the desk, so nothing in them is needed by ear alone.
import type { CrewId } from './plan.ts'
export type LineId = 'welcome' | 'begin' | 'aim' | 'first' | 'charge' | 'help' | 'station' | 'missed' | 'boss' | 'second' | 'pod' | 'third' | 'low' | 'downed' | 'again' | 'won'
export type Line = { who: CrewId; text: string }
export const SAYS: Record<LineId, Line> = {
  welcome: { who: 'lilt', text: 'Captain on the bridge. Point at Launch when you are ready. Your crew is behind you.' },
  begin: { who: 'azure', text: 'Pinkwake Estuary, Captain. I have the rail. You have the guns.' },
  aim: { who: 'lilt', text: 'Those pickets are collared, not wicked. Point and hold fire. The collar breaks, the fish does not.' },
  first: { who: 'maribel', text: 'Look at them go! One free. I am keeping count.' },
  charge: { who: 'vivi', text: 'Hold charge, let it build, let it go. Big finish. Trust me.' },
  help: { who: 'maribel', text: 'Distress call, left side! That station is locked in a collar.' },
  station: { who: 'maribel', text: 'Station is loose! They are all right. They are singing.' },
  missed: { who: 'solenne', text: 'We will come back for that station. Eyes ahead, Captain.' },
  boss: { who: 'solenne', text: 'Pearl Seahorse. Very large, very hypnotized. Break its shell of charge and watch for the glow.' },
  second: { who: 'azure', text: 'There is a pearl pod in the coil, and somebody is in it. Aim for the pink.' },
  pod: { who: 'vivi', text: 'Pod is free! Tell me your names, darlings, I write everybody down.' },
  third: { who: 'solenne', text: 'The gold collar, on its neck. That is what hurts it. Everything on the collar.' },
  low: { who: 'solenne', text: 'One heart left. Shield when it glows, and breathe.' },
  downed: { who: 'lilt', text: 'We are adrift and everybody is fine. Shall we go again from the last buoy?' },
  again: { who: 'azure', text: 'Back on the rail. I moved nothing. It was not the map.' },
  won: { who: 'maribel', text: 'It is looking at us. It is really looking at us. Hello, beautiful.' },
}
