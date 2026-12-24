// Every location, in the order the Department lists them.
import { DUCKS } from './ducks.ts'
import { HAYSTACK } from './haystack.ts'

export const ROOMS = [HAYSTACK, DUCKS] as const
export type HuntId = typeof ROOMS[number]['id']
