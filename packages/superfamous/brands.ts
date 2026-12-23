// Who trades in the hub city and what its screens say. Every shop and product is
// invented; the people behind some of them are Slime City's own cards.
import type { Turf } from './turf.ts'

export type Shop = { name: string; line: string; turf: Turf }
export const SHOPS: readonly Shop[] = [
  { name: 'NINE LIVES CLINIC', line: 'Limp in. Walk out.', turf: 'chimera' },
  { name: 'NO PATENT PENDING', line: 'Genes altered and let out', turf: 'chimera' },
  { name: 'THE CARDBOARD PENTHOUSE', line: 'Luxury living, some assembly', turf: 'chimera' },
  { name: 'SPARE PARTS & SONS', line: 'Two hearts for one', turf: 'chimera' },
  { name: 'DR. QUACK', line: 'Second opinions first', turf: 'chimera' },
  { name: 'CLONE & GROOM', line: 'You, but tidier', turf: 'chimera' },
  { name: 'THE SCRATCHING POST', line: 'News, mail, furniture', turf: 'chimera' },
  { name: 'VAT NINE AQUARIA', line: 'He was like that when we got him', turf: 'chimera' },
  { name: 'CHROME JAW DENTAL', line: 'Open wider', turf: 'foundry' },
  { name: 'SLAG & SANDWICH', line: 'Union made. Union eaten.', turf: 'foundry' },
  { name: 'HEAT LAMP HOTEL', line: 'Cold blood welcome', turf: 'foundry' },
  { name: 'EDIBLE KEVLAR', line: 'Part of a bulletproof breakfast', turf: 'foundry' },
  { name: 'DUCT TAPE TAILORS', line: 'Holds until Thursday', turf: 'foundry' },
  { name: 'COLD CLUTCH NURSERY', line: 'Eggs sat on, day and night', turf: 'foundry' },
  { name: 'SIX YEARS OVERTIME', line: 'A bar. Clock in.', turf: 'foundry' },
  { name: 'SCALE & POLISH', line: 'Moults by appointment', turf: 'foundry' },
  { name: 'WE SAW YOU OPTICAL', line: 'We know what you read', turf: 'undertow' },
  { name: 'THE SEWER SOMMELIER', line: 'Reserve drainwater by the glass', turf: 'undertow' },
  { name: 'DRIP DRY CLEANERS', line: 'Stains noted', turf: 'undertow' },
  { name: 'LOST AND FOUND OUT', line: 'It was here. So were you.', turf: 'undertow' },
  { name: 'EEL MAIL', line: 'Delivered, lightly fried', turf: 'undertow' },
  { name: 'THE THIRD GRATE', line: 'Mind it. It bites.', turf: 'undertow' },
  { name: 'RUBBER SUIT & TIE', line: 'Formal wear for the damp', turf: 'undertow' },
  { name: 'EARS TO LET', line: 'Quiet rooms, thin walls', turf: 'undertow' },
  { name: 'FISHNET & FUSE', line: 'Tear here', turf: 'redline' },
  { name: 'HOLD MY SEQUINS', line: 'Cloakroom. No refunds.', turf: 'redline' },
  { name: 'THE SHORT FUSE', line: 'Cocktails, lit', turf: 'redline' },
  { name: 'THE EYEBROW BAR', line: 'Pencilled on while you wait', turf: 'redline' },
  { name: 'GLITTER BY THE TON', line: 'You will never be rid of it', turf: 'redline' },
  { name: 'CANNONBALL TRAVEL', line: 'One way', turf: 'redline' },
  { name: 'LAST CALL INSURANCE', line: 'We burn every copy', turf: 'redline' },
  { name: 'THE TRAPDOOR', line: 'Drinks on the floor below', turf: 'redline' },
  { name: 'SAFETY PIN HOTEL', line: 'Rooms by the inch', turf: 'needles' },
  { name: 'SMALL WINGS BIG AMPS', line: 'Repairs and regrets', turf: 'needles' },
  { name: 'BLOOD TYPE RECORDS', line: 'B negative. B louder.', turf: 'needles' },
  { name: 'THE ROOFTOP DENTIST', line: 'Look at the moon', turf: 'needles' },
  { name: 'STITCHYARD KNITS', line: 'For statues, bridges and you', turf: 'needles' },
  { name: 'INK & DRINK', line: 'One leads to the other', turf: 'needles' },
  { name: 'MOSH PIT MENDERS', line: 'Elbows a speciality', turf: 'needles' },
  { name: 'EARPLUG EMPORIUM', line: 'WHAT?', turf: 'needles' },
  { name: 'MEAT EXCHANGE LOANS', line: 'We accept most hands', turf: 'crown' },
  { name: 'HALO OUTLET', line: 'Slightly used. Some still glow.', turf: 'crown' },
  { name: 'THE FINE PRINT', line: 'Magnifiers extra', turf: 'crown' },
  { name: 'GOING GOING GONE', line: 'Everything must go. You too.', turf: 'crown' },
  { name: 'GOLDEN PARACHUTES', line: 'Landing sold separately', turf: 'crown' },
  { name: 'TITHE & TESTED', line: 'Relics with receipts', turf: 'crown' },
  { name: 'EMBALM & CALM', line: 'Look rested', turf: 'crown' },
  { name: 'THE HUNGRY THING', line: 'A tasting menu. It tastes you.', turf: 'crown' },
]

/** Short words for the blade signs that hang off the corners. */
export const BLADES: readonly { word: string; turf: Turf }[] = [
  { word: 'CLINIC', turf: 'chimera' }, { word: 'CLAWS', turf: 'chimera' }, { word: 'VATS', turf: 'chimera' },
  { word: 'SCRAP', turf: 'foundry' }, { word: 'UNION', turf: 'foundry' }, { word: 'CHROME', turf: 'foundry' },
  { word: 'PSST', turf: 'undertow' }, { word: 'EELS', turf: 'undertow' }, { word: 'DRAINS', turf: 'undertow' },
  { word: 'KABOOM', turf: 'redline' }, { word: 'GLITZ', turf: 'redline' }, { word: 'ENCORE', turf: 'redline' },
  { word: 'LOUD', turf: 'needles' }, { word: 'INK', turf: 'needles' },
  { word: 'MEAT', turf: 'crown' }, { word: 'LOANS', turf: 'crown' },
]

/** Slime City's own pictures on the billboards, and what they are used to sell. `scene` is its name on Kind Robots. */
export type StarAd = { scene: string; star: string; brand: string; line: string; color: string }
export const STAR_ADS: readonly StarAd[] = [
  { scene: '01-radioactive-gutter', star: 'TO LET', brand: 'RIVERSIDE LIVING', line: 'It was not a river when we bought it', color: '#d5ff22' },
  { scene: '02-gene-riot-laboratory', star: 'CHIMERA HEIGHTS', brand: 'THE LABS ARE CLOSED', line: 'The doors are open. Nobody is sorry.', color: '#4ff0e0' },
  { scene: '03-last-laugh-carnival', star: 'TONIGHT', brand: 'FUN IS NOW A CRIME', line: 'Two shows. One exit.', color: '#ffd23f' },
  { scene: '04-jade-dragon-palace', star: 'FROM 9', brand: 'DINE WITH DRAGONS', line: 'They have already ordered', color: '#5fe08a' },
  { scene: '05-biological-menagerie', star: 'ADOPT', brand: 'EVERYONE NEEDS SOMEBODY', line: 'These ones have several', color: '#ff8fd0' },
  { scene: '06-bloodfairy-ballroom', star: 'NEEDLE ALLEY', brand: 'SMALL WINGS. BIG AMPS.', line: 'Your windows have been warned', color: '#ff4fd0' },
  { scene: '07-ironjaw-thunderdome', star: 'THE GRAND PIT', brand: 'IT IS NOT HUNGRY', line: 'It is stretching', color: '#ff8a2a' },
  { scene: '08-meat-exchange', star: 'CROWN MARKET', brand: 'EVERYBODY IS WORTH SOMETHING', line: 'By the pound', color: '#ffc04a' },
  { scene: '09-drowned-kingdom', star: 'THE UNDERTOW', brand: 'COME DOWN AND BREATHE', line: 'Whichever way you still can', color: '#5fe0e6' },
  { scene: '10-anarkiss-uprising', star: 'EVERY NIGHT', brand: 'THE CITY IS WATCHING', line: 'Give it something to look at', color: '#ff3b6a' },
]

/** Ads with no picture behind them, drawn in code: `art` picks the drawing. */
export type AdArt = 'lips' | 'bees' | 'cereal' | 'hands' | 'teeth' | 'glass' | 'halo' | 'gold' | 'eye' | 'fuse' | 'heart' | 'lift' | 'needle' | 'jar' | 'umbrella' | 'slug' | 'smile' | 'letter'
export type Ad = { art: AdArt; brand: string; line: string; colors: readonly [string, string, string] }
export const ADS: readonly Ad[] = [
  { art: 'letter', brand: 'SLIM CITY', line: 'NOTHING EXTRA', colors: ['#e8f0d8', '#2f6a5a', '#d5ff22'] },
  { art: 'gold', brand: 'GLEAM', line: 'PAINT IT GOLD. IT IS STILL SEWAGE. IT IS GOLD SEWAGE.', colors: ['#ffc83a', '#3a1414', '#fff4d0'] },
  { art: 'lips', brand: 'LAST KISS', line: 'STAYS ON WHEN YOU DO NOT', colors: ['#ff2f7a', '#2a0a2a', '#ffd0e0'] },
  { art: 'glass', brand: 'RESERVE DRAINWATER', line: 'NOTES OF RUST, REGRET AND A LANDLORD IN TEARS', colors: ['#3fae8a', '#0a2a2e', '#eaffd0'] },
  { art: 'bees', brand: 'BAG OF VERY ANGRY BEES', line: 'HOME SECURITY. PARTY FAVOUR. APOLOGY.', colors: ['#ffc83a', '#2a1a08', '#fff4c0'] },
  { art: 'cereal', brand: 'EDIBLE KEVLAR', line: 'PART OF A BULLETPROOF BREAKFAST', colors: ['#ff7a2a', '#1d2a4a', '#fff0c0'] },
  { art: 'hands', brand: 'EASY LOANS', line: 'SIGN IN YOUR OWN HAND. OR SOMEONE ELSE\'S.', colors: ['#c02a3a', '#2a0a14', '#ffd86a'] },
  { art: 'teeth', brand: 'SECONDHAND SMILES', line: 'ONE CAREFUL OWNER, SOME BITING', colors: ['#5a4ad0', '#140a2e', '#fff6e0'] },
  { art: 'halo', brand: 'HALO OUTLET', line: 'NOT ALLOWED BACK UP. PRICED TO CLEAR.', colors: ['#ffe48a', '#4a2a7a', '#ffffff'] },
  { art: 'eye', brand: 'NEIGHBOURHOOD WATCH', line: 'IT DOES NOT BLINK. WE HAVE ASKED.', colors: ['#d5ff22', '#170f1e', '#ff3b5c'] },
  { art: 'fuse', brand: 'CANDLES?', line: 'ALMOST CERTAINLY CANDLES', colors: ['#ff3b3b', '#2a0a1e', '#ffd23f'] },
  { art: 'heart', brand: 'SPARE HEART', line: 'KEEP ONE FOR WORK', colors: ['#ff4a6a', '#3a0a24', '#ffe0d0'] },
  { art: 'lift', brand: 'SUPERFAMOUS', line: 'YOU ARE NOT ON THE LIST. THIS IS THE LIST: ( )', colors: ['#fff4d0', '#3a7ae0', '#ffc83a'] },
  { art: 'needle', brand: 'THE ROOFTOP DENTIST', line: 'OPEN WIDE AND LOOK AT THE MOON', colors: ['#5a6ae0', '#12143a', '#fff6d0'] },
  { art: 'jar', brand: 'MOTHER\'S OWN BRAIN', line: 'NOW IN A HANDY JAR. HI, MUM.', colors: ['#ff8fb0', '#2a4a3a', '#d8ffd0'] },
  { art: 'umbrella', brand: 'ACID DRIZZLE', line: 'TODAY: YES', colors: ['#8fd03a', '#1a2a4a', '#f6ffd0'] },
  { art: 'slug', brand: 'SLUG FOR MAYOR', line: 'HE WILL EAT YOUR DEBT', colors: ['#8fd03a', '#3a1a4a', '#fff6c0'] },
  { art: 'smile', brand: 'YOU LOOK TIRED', line: 'THAT IS THE BUILDING. THE BUILDING IS LOOKING AT YOU.', colors: ['#ff5fb0', '#1d1440', '#d5ff22'] },
]

/** What runs round the corners in lights: KSLM's news, 66.6, The Ooze. */
export const TICKER: readonly string[] = [
  'KSLM 66.6 THE OOZE', 'COUNCIL EXTENDS CURFEW ON JOY', 'THE PIT IS NOT HUNGRY, OFFICIALS SAY FROM INSIDE THE PIT', 'WEATHER: ACID DRIZZLE, THEN MORE OF IT',
  'LIZARDS STILL ON STRIKE, STILL RIGHT', 'PARKING METERS: DO NOT MAKE EYE CONTACT', 'MISSING E FOUND ON EVERY SIGN IN TOWN', 'WE WISH HER SHOE WELL', 'SUPERFAMOUS ASKS CITY TO PLEASE SMELL QUIETER',
]

/** What a screen says for a moment after something goes into it. */
export const OUCH: readonly string[] = [
  'OW. THAT WAS RENTED.', 'THE AD FEELS THAT', 'ADDED TO YOUR BILL', 'DO THE OTHER ONE TOO', 'SPONSORED BY REGRET', 'STILL BETTER THAN THE AD',
]
