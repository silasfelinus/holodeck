// Models the Space Couch's solar system, or one of the places its missions
// happen, in a worker, so the living room keeps its frame rate while it
// happens. Nothing is fetched and nothing is sent.
import { arenaMakers } from '../../../packages/space-couch/arenas.ts'
import { SKY_MAKERS, packed } from '../../../packages/space-couch/sky.ts'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'
import type { ArenaId } from '../../../packages/space-couch/skirmish.ts'

const scope = globalThis as unknown as { onmessage: ((event: { data: { arena: ArenaId | null } }) => void) | null; postMessage(message: { name: string; mesh: PackedMesh } | { done: true }, transfer?: Transferable[]): void }
scope.onmessage = ({ data }) => {
  for (const [name, make] of Object.entries(data.arena ? arenaMakers(data.arena) : SKY_MAKERS)) {
    const mesh = packed(make())
    scope.postMessage({ name, mesh }, Object.values(mesh).map(list => list.buffer as ArrayBuffer))
  }
  scope.postMessage({ done: true })
}
