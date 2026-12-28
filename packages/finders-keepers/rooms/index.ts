// Every location, in the order the Department lists them.
import { CURIOS } from './curios.ts'
import { DUCKS } from './ducks.ts'
import { HAYSTACK } from './haystack.ts'
import { STARS } from './stars.ts'

export const ROOMS = [HAYSTACK, DUCKS, CURIOS, STARS] as const
export type HuntId = typeof ROOMS[number]['id']
