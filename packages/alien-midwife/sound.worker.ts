// Makes the ward's sounds away from the page. Nothing is fetched and nothing is sent.
import { Shelf, serve } from '../organic-orchestra/shelf.ts'
import type { Take } from '../organic-orchestra/recipe.ts'
import { BOOKS } from './sound.ts'

const scope = globalThis as unknown as { onmessage: ((e: { data: { wanted: string[]; rate: number } }) => void) | null; postMessage(message: Take, transfer: Transferable[]): void }
scope.onmessage = ({ data }) => serve(new Shelf(BOOKS, { rate: data.rate }), data.wanted, (take, buffer) => scope.postMessage(take, [buffer]))
