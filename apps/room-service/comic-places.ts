// The comic reading routes: the series someone is reading and what they have
// read, where they are in one comic, turning a page, and taking a series off
// the list or putting it back. The pages themselves go
// through the same private playback grants as everything else.
import type { PrivateMediaCatalog } from '../../packages/media-catalog/index.ts'
import { MediaAccessError } from '../../packages/media-catalog/delivery.ts'
import { parsePageChange } from '../../packages/media-catalog/comic-places.ts'
import type { ComicPlaces } from '../../packages/media-catalog/comic-places.ts'

const LIST = /^\/media\/comics(\?mature=1)?$/
const ONE = /^\/media\/comics\/([a-z][a-z0-9-]{0,63})\/([0-9a-f]{64})\/place$/
const VOLUME = /^\/media\/comics\/volumes\/([0-9a-f]{64})$/
export const isComicPlaceRequest = (url: string) => LIST.test(url) || ONE.test(url) || VOLUME.test(url)

/** The answer, or undefined when the method does not fit the address. */
export async function handleComicPlaceRequest(catalog: PrivateMediaCatalog, places: ComicPlaces, request: { method?: string; url: string; bearer: string; actorId: number; body(): Promise<unknown> }) {
  const { method, url, bearer, actorId } = request, list = LIST.exec(url)
  if (list) {
    if (method !== 'GET') return undefined
    const { reading, hidden, ...held } = await places.list(actorId, await catalog.comics(bearer, actorId, !!list[1]))
    return { actorId, ...held, reading: reading.map(({ comic, later, ...row }) => ({ ...row, libraryId: comic.libraryId, item: comic.item, later: later.map(({ item }) => ({ id: item.id, name: item.name, comic: item.comic })) })),
      hidden: hidden.map(({ comic, volume }) => ({ volume, libraryId: comic.libraryId, item: comic.item })) }
  }
  const volume = VOLUME.exec(url)?.[1]
  if (volume) {
    if (method !== 'POST') return undefined
    const change = await request.body() as { shown?: unknown }
    if (!change || typeof change !== 'object' || typeof change.shown !== 'boolean' || Object.keys(change).length !== 1) throw Error('Invalid page')
    if (!(await catalog.comics(bearer, actorId, true)).some(comic => comic.volume === volume)) throw new MediaAccessError()
    await places.shelve(actorId, volume, change.shown)
    return { actorId }
  }
  const [, library, item] = ONE.exec(url)!
  if (method === 'GET') return { actorId, ...await places.view(actorId, await catalog.comic(bearer, library!, item!)) }
  if (method !== 'POST') return undefined
  const change = parsePageChange(await request.body())
  // Read after the body, so access taken away meanwhile saves nothing.
  return { actorId, ...await places.save(actorId, await catalog.comic(bearer, library!, item!), change) }
}
