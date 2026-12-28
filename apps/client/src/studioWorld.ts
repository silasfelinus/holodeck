// Reusable, modest shell for worlds authored from Studio recipe data. The
// actual moving figures belong to the ordinary Resonance Rack, not this room.
import { Color3, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { StudioWorld } from '../../../packages/resonance/studioWorld.ts'

export function buildStudioWorld(scene: Scene, world: StudioWorld) {
  const [x, y, z] = world.origin, half = world.size / 2
  const floorLook = new StandardMaterial(world.id + '-floor-paint', scene)
  floorLook.diffuseColor = Color3.FromHexString(world.floor); floorLook.specularColor = Color3.Black()
  const rim = new StandardMaterial(world.id + '-rim-paint', scene)
  rim.diffuseColor = Color3.FromHexString(world.rim); rim.emissiveColor = rim.diffuseColor.scale(.12); rim.specularColor = Color3.Black()
  const floor = MeshBuilder.CreateGround(world.id + '-floor', { width: world.size, height: world.size }, scene)
  floor.position.set(x, y, z); floor.material = floorLook; floor.checkCollisions = true
  const walls = [0, 1, 2, 3].map(i => {
    const side = i % 2 === 0, sign = i < 2 ? -1 : 1
    const wall = MeshBuilder.CreateBox(world.id + '-rim-' + i, { width: side ? world.size : .28, depth: side ? .28 : world.size, height: 1.25 }, scene)
    wall.position.set(x + (side ? 0 : sign * half), y + .625, z + (side ? sign * half : 0))
    wall.material = rim; wall.checkCollisions = true
    return wall
  })
  // Floor tessellation is static and unobtrusive: no competing audio or shader.
  const deck = MeshBuilder.CreateTorus(world.id + '-stage-mark', { diameter: 11, thickness: .055, tessellation: 48 }, scene)
  deck.position.set(x, y + .032, z); deck.material = rim; deck.isPickable = false
  return { floor, dispose() { for (const mesh of [floor, ...walls, deck]) mesh.dispose(); floorLook.dispose(); rim.dispose() } }
}
