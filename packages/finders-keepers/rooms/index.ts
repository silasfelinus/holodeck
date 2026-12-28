// Every location, in the order the Department lists them.
import { CURIOS } from './curios.ts'
import { DUCKS } from './ducks.ts'
import { HAYSTACK } from './haystack.ts'

export const ROOMS = [HAYSTACK, DUCKS, CURIOS] as const
export type HuntId = typeof ROOMS[number]['id']
