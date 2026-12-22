// The paintings of Triangle Hero: Nam Edition that hang in the theatre. Kind
// Robots draws them and serves them with its own copy of the game.
export const NAM_PICTURES = 'https://kindrobots.org/kind-band/nam/'
const NAMES = ['title-tall', 'act-1', 'act-2', 'act-3', 'act-4', 'act-5', 'act-6',
  'papers/stars-0', 'papers/stars-1', 'papers/stars-2', 'papers/stars-3', 'papers/stars-4', 'papers/stars-5'] as const
export type NamPicture = typeof NAMES[number]
export const isNamPicture = (name: string): name is NamPicture => (NAMES as readonly string[]).includes(name)
