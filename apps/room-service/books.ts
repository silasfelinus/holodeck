// The audiobook routes: one book with its chapters and the listener's place,
// the books they are in the middle of, and saving that place. The sound itself
// goes through the same private playback grants as everything else.
import type { PrivateMediaCatalog, CatalogBook } from '../../packages/media-catalog/index.ts'
import { parsePlaceChange } from '../../packages/media-catalog/book-places.ts'
import type { BookPlaces } from '../../packages/media-catalog/book-places.ts'

const LIST = /^\/media\/books(\?mature=1)?$/
const ONE = /^\/media\/books\/([a-z][a-z0-9-]{0,63})\/([0-9a-f]{64})(\/place)?$/
export const isBookRequest = (url: string) => LIST.test(url) || ONE.test(url)

const row = (book: CatalogBook) => ({ libraryId: book.libraryId, item: book.item })

/** The answer to a book request, or undefined when the method does not fit the address. */
export async function handleBookRequest(catalog: PrivateMediaCatalog, places: BookPlaces, request: { method?: string; url: string; bearer: string; actorId: number; body(): Promise<unknown> }) {
  const { method, url, bearer, actorId } = request
  const list = LIST.exec(url)
  if (list) {
    if (method !== 'GET') return undefined
    const held = await places.list(actorId, await catalog.books(bearer, actorId, !!list[1]))
    return { actorId, sync: held.sync, synced: held.synced, places: held.places.map(({ book, place }) => ({ ...row(book), place })) }
  }
  const [, library, item, save] = ONE.exec(url)!
  if (method !== (save ? 'POST' : 'GET')) return undefined
  if (save) {
    const change = parsePlaceChange(await request.body())
    // Read after the body, so access taken away meanwhile saves nothing.
    return { actorId, ...await places.save(actorId, await catalog.book(bearer, library!, item!), change) }
  }
  const book = await catalog.book(bearer, library!, item!), view = await places.view(actorId, book)
  await catalog.checkBook(bearer, library!, book.parts[view.place && !view.place.finished ? view.place.part : 0]!.id)
  return { actorId, ...row(book), parts: book.parts, chapters: book.chapters, ...view }
}
