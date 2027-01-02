// How the toys and the horde are drawn: flat paint in three steps with a pen line round
// it, lit from over the shoulder of whoever looks, so that a face is never in its own
// shadow whatever room it is in. Every copy of one shape is one draw, and its line
// another, however many there are. The shapes are in packages/toys/shapes.ts.
import { Material, Mesh, ShaderMaterial, VertexBuffer } from '@babylonjs/core'
import type { BaseTexture, Matrix, Scene, TransformNode, Vector3 } from '@babylonjs/core'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js'
import { shape } from '../../../packages/toys/shapes.ts'
import type { Lump } from '../../../packages/toys/clay.ts'
import type { Shape } from '../../../packages/toys/shapes.ts'

/** Each copy has its own `tone`: a tint, and how much it flashes just now. */
const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 tone;
#ifdef SKIN
attribute vec2 uv; varying vec2 vUv;
#endif
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform float line;
varying vec3 vAt; varying vec3 vN; varying vec4 vPaint; varying float vFlash;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  // Squashed flat, a side still faces sideways.
  mat3 turn = mat3(finalWorld); vec3 size = vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));
  vec3 n = normalize(turn * (normal / max(size, vec3(1e-6))));
  vec4 clip = viewProjection * at;
  at.xyz += n * line * clamp(clip.w * 0.0026, 0.0011, 0.03);
  vAt = at.xyz; vN = n; vPaint = vec4(color.rgb * tone.rgb, color.a); vFlash = tone.a;
#ifdef SKIN
  vUv = uv;
#endif
  gl_Position = viewProjection * at;
}`
const FRAGMENT = /* glsl */ `
precision highp float;
#ifdef SKIN
varying vec2 vUv; uniform sampler2D skin;
#endif
varying vec3 vAt; varying vec3 vN; varying vec4 vPaint; varying float vFlash;
uniform vec3 eye; uniform float line;
void main() {
  vec3 ink = vec3(0.078, 0.040, 0.118);
  if (line > 0.5) { gl_FragColor = vec4(mix(ink, vec3(1.0), step(0.5, vFlash)), 1.0); return; }
  vec3 n = normalize(vN), v = normalize(eye - vAt), l = normalize(v * 0.75 + vec3(-0.32, 0.95, -0.12) + cross(vec3(0.0, 1.0, 0.0), v) * 0.35);
  float lit = dot(n, l), shiny = step(0.25, vPaint.a) * (1.0 - step(0.75, vPaint.a)), glow = step(0.75, vPaint.a);
  vec3 paint = vPaint.rgb;
#ifdef SKIN
  paint *= pow(texture2D(skin, vUv).rgb, vec3(READS));
#endif
  vec3 c = paint * mix(mix(vec3(0.50, 0.44, 0.60), vec3(0.78, 0.74, 0.84), step(-0.05, lit)), vec3(1.06, 1.03, 1.0), step(0.38, lit));
  float spot = dot(n, normalize(l + v));
  c = mix(c, vec3(1.0, 0.98, 0.92), step(0.962, spot) * shiny + step(0.988, spot) * (1.0 - shiny) * 0.35);
  float rim = 1.0 - dot(n, v); c += vec3(0.09, 0.20, 0.22) * step(0.74, rim) * step(-0.3, lit);
  c = mix(c, paint * 1.25, glow);
  gl_FragColor = vec4(mix(c, vec3(1.0, 0.96, 0.86), clamp(vFlash, 0.0, 1.0)), 1.0);
}`

export class ToyPaint {
  readonly paint: ShaderMaterial
  readonly ink: ShaderMaterial
  /** Of models that bring a picture to wear. */
  private readonly skins: ShaderMaterial[] = []
  private readonly make: (name: string, line: number, skin?: BaseTexture) => ShaderMaterial
  constructor(scene: Scene) {
    const make = this.make = (name: string, line: number, skin?: BaseTexture) => {
      const m = new ShaderMaterial('toy-' + name, scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'normal', 'color', 'tone', ...skin ? ['uv'] : []], uniforms: ['world', 'viewProjection', 'eye', 'line'], ...skin && { samplers: ['skin'], defines: ['#define SKIN', /* A card that reads pictures as light gives darker numbers than were painted. */ '#define READS ' + (skin.gammaSpace ? '0.9' : '0.42')] } })
      m.setFloat('line', line)
      if (skin) m.setTexture('skin', skin)
      return m
    }
    this.paint = make('paint', 0); this.ink = make('ink', 1)
    // The line is the inside of a slightly bigger one.
    this.ink.sideOrientation = this.ink.sideOrientation === Material.ClockWiseSideOrientation ? Material.CounterClockWiseSideOrientation : Material.ClockWiseSideOrientation
  }
  /** The same paint, over a picture. */
  skin(picture: BaseTexture): ShaderMaterial { const one = this.make('skin', 0, picture); this.skins.push(one); return one }
  look(eye: Vector3) { for (const one of [this.paint, this.ink, ...this.skins]) one.setVector3('eye', eye) }
  dispose() { this.paint.dispose(); this.ink.dispose(); for (const one of this.skins) one.dispose(false, true) }
}
/** A model's own points, and what it wears. */
export type Worn = { lump: Lump; uvs?: number[]; skin?: ShaderMaterial }
/** All the copies of one shape: said anew each frame, between `begin` and `end`. */
export class Crowd {
  private readonly meshes: Mesh[]
  private readonly matrices: Float32Array
  private readonly tones: Float32Array
  private count = 0
  /** `worn`: a model in place of the shape of that name, with the picture it wears if it has one. */
  constructor(scene: Scene, root: TransformNode, paint: ToyPaint, name: Shape, private readonly most: number, inked = true, worn?: Worn) {
    const { positions, normals, colors, indices } = worn?.lump ?? shape(name)
    this.matrices = new Float32Array(16 * most); this.tones = new Float32Array(4 * most)
    this.meshes = [worn?.skin ?? paint.paint, ...inked ? [paint.ink] : []].map((material, i) => {
      const mesh = new Mesh('toy-' + name + (i ? '-ink' : ''), scene)
      mesh.setVerticesData(VertexBuffer.PositionKind, positions); mesh.setVerticesData(VertexBuffer.NormalKind, normals); mesh.setVerticesData(VertexBuffer.ColorKind, colors, false, 4); mesh.setIndices(indices)
      if (worn?.uvs) mesh.setVerticesData(VertexBuffer.UVKind, worn.uvs)
      mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false); mesh.thinInstanceSetBuffer('tone', this.tones, 4, false)
      mesh.thinInstanceCount = 0; mesh.material = material; mesh.parent = root; mesh.isPickable = false; mesh.hasVertexAlpha = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false)
      return mesh
    })
  }
  begin() { this.count = 0 }
  add(at: Matrix, r = 1, g = 1, b = 1, flash = 0) {
    if (this.count >= this.most) return
    at.copyToArray(this.matrices, this.count * 16); const o = this.count++ * 4
    this.tones[o] = r; this.tones[o + 1] = g; this.tones[o + 2] = b; this.tones[o + 3] = flash
  }
  end() {
    for (const mesh of this.meshes) {
      mesh.thinInstanceCount = this.count
      if (mesh.isEnabled(false) !== this.count > 0) mesh.setEnabled(this.count > 0)
      if (this.count) { mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('tone') }
    }
  }
  dispose() { for (const mesh of this.meshes) mesh.dispose(false, false) }
}
