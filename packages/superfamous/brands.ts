// Who trades in the Superfamous city and what its screens say. Every shop and
// product is invented; the stars are the board game's own cast.

/** What a shop sells: things for cats, for heroes, for villains, or fame itself. */
export type Trade = 'cat' | 'hero' | 'villain' | 'fame'
export type Shop = { name: string; line: string; trade: Trade }

export const SHOPS: readonly Shop[] = [
  { name: 'MEOWTROPOLIS', line: 'Everything a cat ignores', trade: 'cat' },
  { name: 'CLAW & ORDER', line: 'Attorneys at paw', trade: 'cat' },
  { name: 'PURRFECT DISGUISE', line: 'He will never know it is you', trade: 'cat' },
  { name: 'THE CARDBOARD BOX', line: 'Luxury living for cats', trade: 'cat' },
  { name: 'KNEAD BAKERY', line: 'Hand made. Paw approved.', trade: 'cat' },
  { name: 'CAT BURGLAR SUPPLY', line: 'Quiet shoes. No questions.', trade: 'cat' },
  { name: 'WHISKER WAX', line: 'Groom like a legend', trade: 'cat' },
  { name: 'HISS & MAKE UP', line: 'Cosmetics and apologies', trade: 'cat' },
  { name: 'CATNIP CELLAR', line: 'Vintage. Potent. Legal.', trade: 'cat' },
  { name: 'THE LITTER ARTS', line: 'Books to sit on', trade: 'cat' },
  { name: 'NINE LIVES GYM', line: 'Eight of them are leg day', trade: 'cat' },
  { name: 'FELINE FINE SPA', line: 'Please do not lick the staff', trade: 'cat' },
  { name: 'PAWN SHOP', line: 'Spelled correctly', trade: 'cat' },
  { name: 'FUR REAL TOYS', line: 'Red dots now in stock', trade: 'cat' },
  { name: 'SIR POUNCE TAILORS', line: 'Capes from two pounds', trade: 'cat' },
  { name: 'MEW NOODLES', line: 'Open until you knock it over', trade: 'cat' },
  { name: 'CAPE DIEM', line: 'Seize the drape', trade: 'hero' },
  { name: 'SPANDEX EXPRESS', line: 'It fits. That is the problem.', trade: 'hero' },
  { name: 'ALTER EGO OPTICAL', line: 'Glasses nobody sees through', trade: 'hero' },
  { name: 'SIDEKICK RENTALS', line: 'Weekends and school nights', trade: 'hero' },
  { name: 'PLOT ARMOR', line: 'As worn in every sequel', trade: 'hero' },
  { name: 'THE UTILITY BELT', line: 'More pouches than sense', trade: 'hero' },
  { name: 'BOOTS OF JUSTICE', line: 'Heel turns repaired', trade: 'hero' },
  { name: 'GRAPPLE & HOOK', line: 'Getting you off the ground', trade: 'hero' },
  { name: 'SECRET LAUNDRY', line: 'We never saw the costume', trade: 'hero' },
  { name: 'CATCHPHRASE CO.', line: 'Say it like you mean it', trade: 'hero' },
  { name: 'LANDING POSE CLINIC', line: 'Ask about your knees', trade: 'hero' },
  { name: 'MASK FORCE', line: 'Half faces half price', trade: 'hero' },
  { name: 'SAFE HOUSE REALTY', line: 'Two exits guaranteed', trade: 'hero' },
  { name: 'ORIGIN STORIES', line: 'Tragic pasts, fairly priced', trade: 'hero' },
  { name: 'HENCHMART', line: 'Goons in bulk', trade: 'villain' },
  { name: 'LAIR & GARDEN', line: 'Volcanoes twenty percent off', trade: 'villain' },
  { name: 'MONOLOGUE MICS', line: 'Let them hear every word', trade: 'villain' },
  { name: 'TRAPDOOR WORLD', line: 'Please stand just there', trade: 'villain' },
  { name: 'DOOMSDAY BAKERY', line: 'One bite left on the clock', trade: 'villain' },
  { name: 'CACKLE COACH', line: 'From giggle to thunder', trade: 'villain' },
  { name: 'THE BIG RED BUTTON', line: 'Buttons. Red. Big.', trade: 'villain' },
  { name: 'SHARK TANK DEPOT', line: 'Lasers sold separately', trade: 'villain' },
  { name: 'EVIL TWIN STUDIO', line: 'Same day goatees', trade: 'villain' },
  { name: 'SWIVEL CHAIRS', line: 'Turn around slowly', trade: 'villain' },
  { name: 'RANSOM STATIONERY', line: 'Letters cut by hand', trade: 'villain' },
  { name: 'HENCH & LUNCH', line: 'Minions eat free', trade: 'villain' },
  { name: 'THE SELFIE BANK', line: 'Your face is your deposit', trade: 'fame' },
  { name: 'HEADSHOTS WHILE-U-POSE', line: 'Better side only', trade: 'fame' },
  { name: 'AUTOGRAPH REPAIR', line: 'Legible in a day', trade: 'fame' },
  { name: 'RED CARPET CLEANERS', line: 'We have seen things', trade: 'fame' },
  { name: 'ENTOURAGE AGENCY', line: 'Friends by the hour', trade: 'fame' },
  { name: 'HALL OF FAME', line: 'Apply within. Loudly.', trade: 'fame' },
]

/** Short words for the blade signs that hang off the corners. */
export const BLADES: readonly { word: string; trade: Trade }[] = [
  { word: 'CATS', trade: 'cat' }, { word: 'MEOW', trade: 'cat' }, { word: 'PURR', trade: 'cat' }, { word: 'PAWS', trade: 'cat' },
  { word: 'CAPES', trade: 'hero' }, { word: 'MASKS', trade: 'hero' }, { word: 'BOOTS', trade: 'hero' }, { word: 'HERO', trade: 'hero' },
  { word: 'LAIRS', trade: 'villain' }, { word: 'DOOM', trade: 'villain' }, { word: 'GOONS', trade: 'villain' }, { word: 'EVIL', trade: 'villain' },
  { word: 'FAME', trade: 'fame' }, { word: 'STARS', trade: 'fame' }, { word: 'LOOK', trade: 'fame' }, { word: 'ME ME', trade: 'fame' },
]

/** The game's cast as the city sees them: who is on the billboard, and what they are selling. `signature` names the hero's picture. */
export type StarAd = { signature: string; star: string; brand: string; line: string; color: string }
export const STAR_ADS: readonly StarAd[] = [
  { signature: 'alien-fire', star: 'DAYSTAR', brand: 'GLOWE', line: 'She woke up like this. There is a star in her chest.', color: '#ffb545' },
  { signature: 'mutant-birthright', star: 'THE GUARDIAN', brand: 'HALO HAIR', line: 'Two centuries of good angles', color: '#e9dcff' },
  { signature: 'mutant-fire', star: 'ASHBORN', brand: 'PHOENIX MATTRESS', line: 'Rise. Eventually.', color: '#ff6a3d' },
  { signature: 'tech-social', star: 'WITNESS', brand: 'LENSFLARE', line: 'Live. From your bad side.', color: '#ff4f9a' },
  { signature: 'mutant-discipline', star: 'LOTUS GUARD', brand: 'FOUR-SLEEVE SHIRTS', line: 'At last.', color: '#7de05a' },
  { signature: 'mutant-social', star: 'COMMON GROUND', brand: 'EAU DE TRUST', line: 'You already like it', color: '#f2c14e' },
  { signature: 'accident-air', star: 'SKYLINE', brand: 'TETHER+', line: 'Sleep where you left yourself', color: '#5fe0e6' },
  { signature: 'tech-fire', star: 'TORCHLIGHT', brand: 'WELD DONE GRILLS', line: 'Medium rare is for cowards', color: '#ff8a3d' },
  { signature: 'magic-social', star: 'CURTAIN CALL', brand: 'ME: THE MUSICAL', line: 'Held over by popular demand. His.', color: '#ff3d5a' },
  { signature: 'tech-water', star: 'LIFELINE', brand: 'DRY SHAMPOO', line: 'For the very wet', color: '#3fc4ff' },
  { signature: 'psychic-social', star: 'THE CONFIDANTE', brand: 'GOSSIP DAILY', line: 'She knows what you did', color: '#c77dff' },
  { signature: 'tech-birthright', star: 'STERLING', brand: 'INHERITANCE', line: 'A fragrance you did not earn', color: '#b9c7de' },
  { signature: 'accident-social', star: 'CHORUS', brand: 'FEELINGS FM', line: 'Now with all of them', color: '#b98cff' },
  { signature: 'tech-discipline', star: 'HURDLER', brand: 'NO EXCUSES SHOES', line: 'One size fits titanium', color: '#ff5a3d' },
  { signature: 'mutant-air', star: 'KESTREL', brand: 'ROOFTOP REALTY', line: 'Location. Location. Altitude.', color: '#ffd23f' },
  { signature: 'magic-fire', star: 'LANTERNWITCH', brand: 'WICKED CANDLES', line: 'Do not speak to the salamander', color: '#ffae3d' },
]

/** Ads with no star in them, drawn in code: `art` picks the drawing. */
export type AdArt = 'cat-hero' | 'cat-boss' | 'cola' | 'laser' | 'box' | 'button' | 'chair' | 'volcano' | 'mic' | 'cape' | 'glasses' | 'shield' | 'mirror' | 'frame' | 'stars' | 'wanted' | 'shark' | 'booth'
export type Ad = { art: AdArt; brand: string; line: string; colors: readonly [string, string, string] }
export const ADS: readonly Ad[] = [
  { art: 'cat-hero', brand: 'CAPTAIN WHISKERS', line: 'IN CINEMAS WHENEVER HE FEELS LIKE IT', colors: ['#ff4f9a', '#3a1070', '#ffd23f'] },
  { art: 'cola', brand: 'CATNIP COLA', line: 'STARE AT NOTHING. LOUDLY.', colors: ['#19c37d', '#053b2a', '#f6ffe0'] },
  { art: 'button', brand: 'THE BIG RED BUTTON', line: 'GO ON.', colors: ['#ff2b3d', '#1a0a12', '#ffe9a8'] },
  { art: 'cat-boss', brand: 'PURRSONAL ASSISTANT', line: 'HE WILL NOT BE TAKING NOTES', colors: ['#7b3dff', '#12062e', '#5fe0e6'] },
  { art: 'cape', brand: 'CAPE DIEM', line: 'NOW WITH EXTRA BILLOW', colors: ['#3f8cff', '#0b1c50', '#ffd23f'] },
  { art: 'volcano', brand: 'LAIR & GARDEN', line: 'VOLCANOES 20% OFF', colors: ['#ff6a2b', '#2a0b2e', '#b7ff5a'] },
  { art: 'frame', brand: 'YOUR FACE HERE', line: 'NO REALLY. HAVE YOU TRIED BEING FAMOUS?', colors: ['#ffd23f', '#5a1060', '#ffffff'] },
  { art: 'laser', brand: 'RED DOT', line: 'HE WILL NEVER CATCH IT', colors: ['#ff3b5c', '#0a1030', '#5fe0e6'] },
  { art: 'shield', brand: 'PLOT ARMOR', line: 'BECAUSE THERE IS A SEQUEL', colors: ['#f2c14e', '#23124a', '#ff6a3d'] },
  { art: 'mic', brand: 'MONOLOGUE MICS', line: '"AND NOTHING CAN STOP ME, BECAUSE..."', colors: ['#7de05a', '#0c2416', '#d8b8ff'] },
  { art: 'glasses', brand: 'ALTER EGO OPTICAL', line: 'WHO WAS THAT? NOBODY.', colors: ['#5fe0e6', '#102a4a', '#ffffff'] },
  { art: 'box', brand: 'THE CARDBOARD BOX', line: 'FITS. SITS. $4,000 A MONTH.', colors: ['#ffb066', '#4a2410', '#ffffff'] },
  { art: 'chair', brand: 'SWIVEL CHAIRS', line: 'I HAVE BEEN EXPECTING YOU TO BUY ONE', colors: ['#b04cff', '#120818', '#ff4f9a'] },
  { art: 'mirror', brand: 'RENOWN+', line: 'MORE FOLLOWERS THAN A CULT', colors: ['#ff4fd8', '#220a4a', '#ffe9a8'] },
  { art: 'wanted', brand: 'WANTED', line: 'ATTENTION. PLEASE. ANY KIND.', colors: ['#e8c890', '#3a2414', '#a82020'] },
  { art: 'shark', brand: 'SHARK TANK DEPOT', line: 'LASERS SOLD SEPARATELY', colors: ['#3fc4ff', '#06263e', '#ff4f5a'] },
  { art: 'booth', brand: 'PHONE BOOTH', line: 'CHANGE FAST. NOW WITH A LOCK.', colors: ['#ff4040', '#101a3a', '#fff2b0'] },
  { art: 'stars', brand: 'SUPERFAMOUS', line: 'WITH GREAT POWER COMES GREAT PUBLICITY', colors: ['#ffd23f', '#3a1070', '#ff4f9a'] },
]

/** What runs round the corners in lights. */
export const TICKER: readonly string[] = [
  'BREAKING: LOCAL HERO SEEN BEING SEEN',
  'WEATHER: DRAMATIC, WITH A CHANCE OF CAPES',
  'POLL: 9 IN 10 VILLAINS PREFER THE LEFT PROFILE',
  'TRAFFIC: STOPPED TO WATCH A CAT',
  'CORRECTION: DR. FROG IS A REAL DOCTOR',
  'TONIGHT: EVERYONE, AS THEMSELVES',
  'LOST: ONE SIDEKICK, ANSWERS TO "WAIT HERE"',
  'STOCKS: CAPES UP, HUMILITY DOWN',
]

/** What a screen says for a moment after a fireball goes into it. */
export const OUCH: readonly string[] = [
  'OW. I AM SPONSORED.', 'THAT AD COST MONEY', 'NEW HERO SPOTTED?', 'DO THAT AGAIN, SLOWER', 'ANY PRESS IS GOOD PRESS', 'HOT TAKE!',
]
