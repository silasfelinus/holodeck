// Models the Space Couch's solar system in a worker, so the living room keeps
// its frame rate while it happens. Nothing is fetched and nothing is sent.
import { SKY_MAKERS, packed } from '../../../packages/space-couch/sky.ts'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'

const scope = globalThis as unknown as { postMessage(message: { name: string; mesh: PackedMesh } | { done: true }, transfer?: Transferable[]): void }
for (const [name, make] of Object.entries(SKY_MAKERS)) {
  const mesh = packed(make())
  scope.postMessage({ name, mesh }, Object.values(mesh).map(list => list.buffer as ArrayBuffer))
}
scope.postMessage({ done: true })
