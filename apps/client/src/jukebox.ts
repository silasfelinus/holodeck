// The jukebox's cabinet: what stands round the music player in a joined room
// (jukeboxLayout.ts has its shape, worldPlayer.ts all that it does).
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { JUKEBOX, JUKEBOX_BUTTON, JUKEBOX_COLORS, JUKEBOX_PARTS } from './jukeboxLayout'
import { drawSign } from './musicDeskDraw'
import type { PlayerCase } from './worldPlayer'

export function jukeboxCase(scene: Scene, root: TransformNode): PlayerCase {
  const materials: StandardMaterial[] = [], meshes: Mesh[] = []
  const material = (name: keyof typeof JUKEBOX_COLORS) => {
    const made = new StandardMaterial('jukebox-' + name, scene)
    made.diffuseColor = Color3.FromHexString(JUKEBOX_COLORS[name])
    made.specularColor = Color3.Black()
    if (name === 'glow') { made.emissiveColor = Color3.FromHexString(JUKEBOX_COLORS.glow); made.disableLighting = true }
    materials.push(made)
    return made
  }
  const made = { body: material('body'), trim: material('trim'), glow: material('glow'), grille: material('grille') }
  const own = (mesh: Mesh, paint: StandardMaterial) => { mesh.material = paint; mesh.parent = root; mesh.isPickable = false; mesh.checkCollisions = false; meshes.push(mesh); return mesh }
  for (const name of Object.keys(made) as (keyof typeof made)[]) {
    const parts = JUKEBOX_PARTS.filter(part => part.material === name).map(part => {
      const [a, b, c] = part.size
      const mesh = part.shape === 'box' ? MeshBuilder.CreateBox('jukebox-part', { width: a, height: b, depth: c }, scene)
        : MeshBuilder.CreateCylinder('jukebox-part', { diameterTop: a, height: b, diameterBottom: c, tessellation: 32 }, scene)
      mesh.position.copyFromFloats(...part.position)
      if (part.rotation) mesh.rotation.copyFromFloats(...part.rotation)
      return mesh
    })
    const merged = Mesh.MergeMeshes(parts, true)
    if (merged) own(merged, made[name]).name = 'jukebox-' + name
  }
  // What each brass button does, cut into its face; one picture for the three.
  const knobs = JUKEBOX.knobs!, cut = new DynamicTexture('jukebox-signs', { width: 128 * knobs.length, height: 128 }, scene, true), ink = cut.getContext() as unknown as CanvasRenderingContext2D
  ink.fillStyle = JUKEBOX_COLORS.trim; ink.fillRect(0, 0, 128 * knobs.length, 128)
  ink.fillStyle = ink.strokeStyle = JUKEBOX_COLORS.body
  knobs.forEach(({ does }, i) => drawSign(ink, does, i * 128 + 64, 64, 46, { running: false, repeat: 'off' }))
  cut.update()
  const signs = material('trim')
  signs.diffuseColor = Color3.White(); signs.diffuseTexture = cut
  const buttons = knobs.map(({ does, at }, i) => {
    const button = own(MeshBuilder.CreateCylinder('jukebox-button-' + does, { diameter: JUKEBOX_BUTTON.radius * 2, height: JUKEBOX_BUTTON.deep, tessellation: 24 }, scene), made.trim)
    button.rotation.x = Math.PI / 2; button.position.copyFromFloats(at[0], at[1], at[2])
    const sign = own(MeshBuilder.CreateDisc('jukebox-sign-' + does, { radius: JUKEBOX_BUTTON.radius * 0.92, tessellation: 24 }, scene), signs)
    sign.setVerticesData('uv', sign.getVerticesData('uv')!.map((uv, k) => k % 2 ? uv : (uv + i) / knobs.length))
    // The cylinder lies on its side: its own up is the way it goes in.
    sign.parent = button; sign.rotation.x = -Math.PI / 2; sign.position.y = -JUKEBOX_BUTTON.deep / 2 - 0.001
    return { does, button, out: at[2] }
  })
  const bright = Color3.FromHexString(JUKEBOX_COLORS.glow)
  return {
    beat(now, running, pressed) {
      // The tubes breathe while a track is running.
      bright.scaleToRef(running ? 0.75 + 0.25 * Math.sin(now / 260) : 0.45, made.glow.emissiveColor)
      for (const { does, button, out } of buttons) button.position.z = out + (pressed === does ? JUKEBOX_BUTTON.in : 0)
    },
    dispose() { cut.dispose(); for (const mesh of meshes) mesh.dispose(); for (const one of materials) one.dispose() },
  }
}
