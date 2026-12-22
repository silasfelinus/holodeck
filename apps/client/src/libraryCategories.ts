// The front page: each category with the libraries that belong to it, in one
// fixed order. Only libraries the viewer may see right now are passed in, so
// Mature has no tile, no name and no picture until it is switched on.
import { CATEGORIES } from '../../../packages/media-catalog/category.ts'
import type { CategoryId } from '../../../packages/media-catalog/category.ts'

export type CategoryShelf<L> = { id: CategoryId; label: string; libraries: L[] }
export function categoriesOf<L extends { label: string; category: CategoryId }>(libraries: readonly L[]): CategoryShelf<L>[] {
  return CATEGORIES.flatMap(({ id, label }) => {
    const own = libraries.filter(library => library.category === id)
    // One library on its own goes by its own name.
    return own.length ? [{ id, label: own.length === 1 ? own[0]!.label : label, libraries: own }] : []
  })
}

/** A category's own full-page picture, once one has been made; until then its tile shows a cover from inside. */
export function categoryPicture(_id: CategoryId): string | undefined { return undefined }
