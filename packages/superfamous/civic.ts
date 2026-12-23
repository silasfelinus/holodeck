// What the city says about itself. Every official sign was put up when a council
// renamed the place SLIM CITY; every one has had its E put back since (owner's lore
// note 2026-12-23: "it was originally “Slim City” on the signs, but they've all been
// defaced by now"). How the E is made tells whose street it is.
import type { Panel } from './plan.ts'
import type { Turf } from './turf.ts'

/** How somebody put the E in. The client paints each its own way. */
export type EMark =
  | 'spray' | 'claws' | 'stitched' | 'fishbone' | 'welded' | 'chain' | 'tape' | 'jaw' | 'inkhand' | 'pipes' | 'eel' | 'wet'
  | 'lipstick' | 'bulbs' | 'burnt' | 'fishnet' | 'pins' | 'yarn' | 'neon' | 'tattoo' | 'invoice' | 'candles' | 'hooks' | 'goldleaf'
export type CivicSign = {
  /** The council's own words under the name; a sign without the name is a notice. */
  line: string; mark: EMark; turf: Turf | null
  /** What somebody wrote across it afterwards. */
  reply?: string
}
/**
 * The first eight hang over the four streets, facing the crossing and then facing
 * whoever comes back to it. No two are defaced in the same way.
 */
export const CIVIC: readonly CivicSign[] = [
  { line: 'YOU ARE NOW ENTERING CHIMERA HEIGHTS', mark: 'claws', turf: 'chimera' },
  { line: 'YOU ARE NOW ENTERING REDLINE RIOT', mark: 'lipstick', turf: 'redline' },
  { line: 'YOU ARE NOW ENTERING THE UNDERTOW', mark: 'inkhand', turf: 'undertow' },
  { line: 'YOU ARE NOW ENTERING THE FOUNDRY', mark: 'welded', turf: 'foundry' },
  { line: 'A LEANER PLACE TO LIVE', mark: 'fishbone', turf: 'chimera', reply: 'LEAN ON WHO' },
  { line: 'A LEANER PLACE TO LIVE', mark: 'bulbs', turf: 'redline', reply: 'APPLAUSE' },
  { line: 'A LEANER PLACE TO LIVE', mark: 'pipes', turf: 'undertow', reply: 'WE HEARD THAT' },
  { line: 'A LEANER PLACE TO LIVE', mark: 'chain', turf: 'foundry', reply: 'NOT ON OUR SHIFT' },
  { line: 'LUNGS OF THE CITY. KEEP OFF.', mark: 'stitched', turf: 'chimera' },
  { line: 'NOTHING EXTRA', mark: 'jaw', turf: 'foundry', reply: 'EXTRA' },
  { line: 'YOUR DRAINS HAVE BEEN RATIONALISED', mark: 'eel', turf: 'undertow', reply: 'SO THAT IS WHAT THAT IS' },
  { line: 'JOY PERMITS: ASK FOR FORM 88', mark: 'fishnet', turf: 'redline', reply: 'HA HA HA (UNLICENSED)' },
  { line: 'QUIET PLEASE. RESIDENTS HAVE COMPLAINED.', mark: 'pins', turf: 'needles', reply: 'WHAT?' },
  { line: 'THIS STAIR HAS BEEN SAVED', mark: 'yarn', turf: 'needles', reply: 'CLIMB THE AMP' },
  { line: 'STREETLIGHTS: EVERY OTHER ONE', mark: 'neon', turf: 'needles' },
  { line: 'A SERVICE PARTNERSHIP', mark: 'invoice', turf: 'crown', reply: 'E: 40 MEAT A MONTH' },
  { line: 'PARKING METERS NOW FEED THEMSELVES', mark: 'hooks', turf: 'crown', reply: 'RUN' },
  { line: 'EVERYTHING MUST GO', mark: 'candles', turf: 'crown', reply: 'IT WENT' },
  { line: 'LEAN GOVERNMENT AT WORK', mark: 'tape', turf: 'foundry', reply: 'WHERE' },
  { line: 'WE CUT THE EXTRAS SO YOU ARE NOT ONE', mark: 'spray', turf: null, reply: 'I AM THE EXTRA' },
  { line: 'PLEASE DRIP RESPONSIBLY', mark: 'wet', turf: 'undertow' },
  { line: 'FIREWORKS: SEE FINE', mark: 'burnt', turf: 'redline', reply: 'FINE' },
  { line: 'NO BILLS', mark: 'tattoo', turf: 'needles', reply: 'NO MANAGERS EITHER' },
  { line: 'THE MINT IS NOT A MOUTH', mark: 'goldleaf', turf: 'crown', reply: 'YES IT IS' },
]
export type CivicPanel = Panel & { sign: number }

/** Bills pasted at the height of a hand, all over town. The client paints them. */
export type Bill = { head: string; body: string; foot: string; art: BillArt; colors: readonly [string, string, string]; turf: Turf | null }
export type BillArt = 'eye' | 'mouth' | 'lungs' | 'tower' | 'cannon' | 'bee' | 'slug' | 'hand' | 'cat' | 'lizard' | 'wing' | 'ear' | 'cleaver' | 'bus' | 'halo' | 'tooth' | 'heart' | 'letter' | 'form' | 'star'
export const BILLS: readonly Bill[] = [
  { head: 'E', body: 'IS FOR EVERYTHING THEY CUT', foot: 'BRING PAINT', art: 'letter', colors: ['#d5ff22', '#170f1e', '#ff299e'], turf: null },
  { head: 'LOOK UP', body: 'WE DO NOT LOOK DOWN', foot: 'SUPERFAMOUS. NO VACANCIES.', art: 'star', colors: ['#fff4d0', '#3a6ad0', '#ffc83a'], turf: null },
  { head: 'THE BEAUTIFUL CATASTROPHE', body: 'TONIGHT. UNINSURED.', foot: 'BRING EYEBROWS', art: 'cannon', colors: ['#ff2f5a', '#ffd23f', '#2a0a1e'], turf: 'redline' },
  { head: 'QUEEN PIN', body: '& THE BLOODFAIRIES', foot: 'ON A ROOF NEAR YOU', art: 'wing', colors: ['#5a1a8a', '#ff4fd0', '#f6e6ff'], turf: 'needles' },
  { head: 'STRIKE', body: 'NOBODY CROSSES', foot: 'SOUP AT NOON', art: 'lizard', colors: ['#ff8a2a', '#1d2a3a', '#fff0d0'], turf: 'foundry' },
  { head: 'WE BUY TUESDAYS', body: 'ONE ORDINARY TUESDAY = 30 MEAT', foot: 'MEAT EXCHANGE', art: 'cleaver', colors: ['#5a1420', '#ffd86a', '#fff0d0'], turf: 'crown' },
  { head: 'BAG OF BEES', body: 'VERY ANGRY. VERY REASONABLE.', foot: 'NO RETURNS. THEY WILL NOT GO BACK IN.', art: 'bee', colors: ['#ffc83a', '#170f1e', '#ff5a2a'], turf: null },
  { head: 'EVERY DRAIN', body: 'IS AN EAR', foot: 'UNDERTOW. WE HEARD YOU READ THIS.', art: 'ear', colors: ['#103a5a', '#5fe0e6', '#f0fbff'], turf: 'undertow' },
  { head: 'BREATHE IN', body: 'SOMEBODY IS PAYING FOR IT', foot: 'FRIENDS OF THE LUNGS', art: 'lungs', colors: ['#ff8fb0', '#5a1030', '#fff0e8'], turf: 'chimera' },
  { head: 'WANTED', body: 'CALICO NINE. ALIVE. AGAIN.', foot: 'EIGHT REWARDS ALREADY PAID', art: 'cat', colors: ['#f0d8a0', '#4a2a14', '#c02a3a'], turf: 'chimera' },
  { head: 'SLUG FOR MAYOR', body: 'HE WILL EAT YOUR DEBT', foot: 'HE ATE THE LAST MAYOR', art: 'slug', colors: ['#8fd03a', '#1a3a1e', '#fff6c0'], turf: null },
  { head: 'NUMBER NOTHING', body: 'THE NIGHT BUS THAT DOES NOT EXIST', foot: 'NOBODY RIDES ALONE', art: 'bus', colors: ['#1d1440', '#d5ff22', '#ff5fb0'], turf: null },
  { head: 'SPLICE RESIDENCES', body: 'TWO TOWERS. ONE NERVOUS SYSTEM.', foot: 'FROM 4,000,000 MEAT', art: 'tower', colors: ['#2a1a5a', '#4ff0e0', '#ff8fd0'], turf: 'chimera' },
  { head: 'SMILE', body: 'IT IS MANDATORY AFTER SIX', foot: 'DEPT. OF STREETS AND UNPLEASANTNESS', art: 'mouth', colors: ['#fff0d0', '#c02a3a', '#170f1e'], turf: null },
  { head: 'OPEN WIDE', body: 'AND LOOK AT THE MOON', foot: 'THE ROOFTOP DENTIST. CLIMB UP.', art: 'tooth', colors: ['#2a2a6a', '#fff6e0', '#d5ff22'], turf: 'needles' },
  { head: 'HALOS', body: 'SLIGHTLY USED. SOME STILL GLOW.', foot: 'THE RACCOON IS FREE', art: 'halo', colors: ['#ffe9a0', '#7a3a8a', '#ffffff'], turf: 'crown' },
  { head: 'LOST', body: 'ONE HEART. STILL WARM.', foot: 'IF FOUND, KEEP IT BUSY', art: 'heart', colors: ['#f6e6d0', '#c01f3a', '#2a0a1e'], turf: 'chimera' },
  { head: 'LAUGHING?', body: 'SHOW THIS OFFICER YOUR FORM 88', foot: 'JOY BEGINS AGAIN IN SPRING', art: 'form', colors: ['#e8e0d0', '#2a3a6a', '#c02a3a'], turf: 'redline' },
  { head: 'WE SEE YOU', body: 'READING THIS', foot: 'AND THE OTHER THING', art: 'eye', colors: ['#d5ff22', '#170f1e', '#ff3b5c'], turf: 'undertow' },
  { head: 'HANDS WANTED', body: 'ANY CONDITION', foot: 'APPLY IN PIECES. SPARE PARTS & SONS.', art: 'hand', colors: ['#4a93a0', '#170f1e', '#ffd0b0'], turf: 'chimera' },
]
export type BillPanel = Panel & { bill: number }
