// Every card that is out is one draw (Conductor holodeck/t-205): a thin slab with round corners
// that can bend, its face and its back read off the deck's one sheet (cardArt.ts). The deck
// itself is the same slab, as thick as it has cards.
import { DynamicTexture, Mesh, ShaderMaterial, Texture, Vector3, VertexBuffer } from '@babylonjs/core'
import type { Matrix, Scene } from '@babylonjs/core'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js'
import { CARD } from '../../../packages/toys/cards.ts'
import type { Deck } from '../../../packages/toys/decks.ts'
import { AR_LAYER } from './arControl'
import { paintSheet, planSheet } from './cardArt'
import type { Sheet } from './cardArt'

/** `look`: which face, how far it is bent, and how much it glows. A card's own x is right, y is up and its face looks along -z. */
const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 look;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 sheet;
varying vec3 vAt; varying vec3 vN; varying vec2 vUv; varying vec2 vEdge; varying float vGlow;
void main() {
  #include<instancesVertex>
  vec3 p = position; vec3 n = normal;
  // Bent the long way, its two ends toward whoever looks at the face. In shares of its height.
  float thick = length(finalWorld[2].xyz), high = length(finalWorld[1].xyz);
  p.z -= look.y * p.y * p.y * high / max(thick, 1e-6);
  n.y += n.z * look.y * p.y * 2.0;
  vec4 at = finalWorld * vec4(p, 1.0);
  vAt = at.xyz;
  vN = normalize(finalWorld[0].xyz) * n.x + finalWorld[1].xyz / max(high, 1e-6) * n.y + finalWorld[2].xyz / max(thick, 1e-6) * n.z;
  float face = step(normal.z, -0.5), back = step(0.5, normal.z), cell = mix(sheet.z, look.x, face);
  float row = floor((cell + 0.01) / sheet.x), column = floor(cell + 0.01 - row * sheet.x);
  // Seen from behind, left is right.
  vec2 on = vec2(mix(0.5 - position.x, 0.5 + position.x, face), 0.5 - position.y) * 0.992 + 0.004;
  vUv = vec2((column + on.x) / sheet.x, 1.0 - (row + on.y) / sheet.y);
  vEdge = vec2(1.0 - max(face, back), position.z * thick / CARD_THICK);
  vGlow = look.z;
  gl_Position = viewProjection * at;
}`.replace('CARD_THICK', CARD.thick.toFixed(6))
const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vAt; varying vec3 vN; varying vec2 vUv; varying vec2 vEdge; varying float vGlow;
uniform sampler2D faces; uniform vec3 eye;
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vAt), l = normalize(v * 0.6 + vec3(-0.3, 1.0, -0.15));
  vec3 paint = texture2D(faces, vUv).rgb;
  // The side of a deck is its cards, one line each.
  vec3 side = mix(vec3(0.93, 0.89, 0.80), vec3(0.62, 0.56, 0.48), step(0.62, fract(vEdge.y + 0.5)));
  vec3 c = mix(paint, side, step(0.5, vEdge.x));
  float lit = clamp(dot(n, l), 0.0, 1.0);
  c *= mix(0.74, 1.04, smoothstep(0.0, 0.9, lit));
  // Linen and varnish: a sheen that runs over it as it turns.
  float sheen = pow(clamp(dot(n, normalize(l + v)), 0.0, 1.0), 42.0);
  c += vec3(1.0, 0.97, 0.90) * sheen * 0.13 * (1.0 - vEdge.x);
  c = mix(c, vec3(1.0, 0.90, 0.55), clamp(vGlow, 0.0, 1.0) * 0.45);
  gl_FragColor = vec4(c, 1.0);
}`

/** One card as a mesh: 1 wide, 1 high, 1 thick, the round of its corners right for a card's own shape. */
export function slab(steps = 5, middle = 6) {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], round = 0.0046, rx = round / CARD.w, ry = round / CARD.h
  // From its foot to its top: how wide it is at each height.
  const rows: [number, number][] = []
  for (let i = 0; i <= steps; i++) { const a = i / steps * Math.PI / 2; rows.push([0.5 - rx + Math.sin(a) * rx, -0.5 + ry - Math.cos(a) * ry]) }
  for (let i = 1; i < middle; i++) rows.push([0.5, -0.5 + ry + i / middle * (1 - 2 * ry)])
  for (let i = steps; i >= 0; i--) { const a = i / steps * Math.PI / 2; rows.push([0.5 - rx + Math.sin(a) * rx, 0.5 - ry + Math.cos(a) * ry]) }
  for (const z of [-0.5, 0.5]) {
    const from = positions.length / 3
    for (const [x, y] of rows) { positions.push(-x, y, z, x, y, z); normals.push(0, 0, Math.sign(z), 0, 0, Math.sign(z)) }
    for (let i = 0; i < rows.length - 1; i++) { const a = from + i * 2; if (z < 0) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  const ring = [...rows.map(([x, y]) => [x, y] as const), ...rows.slice().reverse().map(([x, y]) => [-x, y] as const)], from = positions.length / 3
  ring.forEach(([x, y], i) => {
    const a = ring[(i + ring.length - 1) % ring.length]!, b = ring[(i + 1) % ring.length]!, dx = (b[0] - a[0]) * CARD.w, dy = (b[1] - a[1]) * CARD.h, l = Math.hypot(dx, dy) || 1
    positions.push(x, y, -0.5, x, y, 0.5); normals.push(dy / l, -dx / l, 0, dy / l, -dx / l, 0)
  })
  for (let i = 0; i < ring.length; i++) { const a = from + i * 2, b = from + (i + 1) % ring.length * 2; indices.push(a, b, a + 1, b, b + 1, a + 1) }
  return { positions, normals, indices }
}

export const MOST_DRAWN = 300
export class CardMesh {
  readonly mesh: Mesh
  sheet: Sheet
  private readonly material: ShaderMaterial
  private texture: DynamicTexture
  private readonly matrices = new Float32Array(16 * MOST_DRAWN)
  private readonly looks = new Float32Array(4 * MOST_DRAWN)
  count = 0
  constructor(private readonly scene: Scene, deck: Deck) {
    const { positions, normals, indices } = slab(), mesh = this.mesh = new Mesh('toy-cards', scene)
    this.material = new ShaderMaterial('toy-cards', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'normal', 'look'], uniforms: ['world', 'viewProjection', 'eye', 'sheet'], samplers: ['faces'] })
    this.material.backFaceCulling = false
    mesh.setVerticesData(VertexBuffer.PositionKind, positions); mesh.setVerticesData(VertexBuffer.NormalKind, normals); mesh.setIndices(indices)
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false); mesh.thinInstanceSetBuffer('look', this.looks, 4, false)
    mesh.thinInstanceCount = 0; mesh.material = this.material; mesh.isPickable = false; mesh.hasVertexAlpha = false; mesh.alwaysSelectAsActiveMesh = true; mesh.layerMask |= AR_LAYER; mesh.setEnabled(false)
    this.sheet = planSheet(deck); this.texture = this.show(deck)
  }
  /** Other cards: a new sheet, and the old one off the graphics card. */
  deal(deck: Deck) { const old = this.texture; this.sheet = planSheet(deck); this.texture = this.show(deck); old.dispose() }
  private show(deck: Deck) {
    const { width, height, across, down, back } = this.sheet
    const texture = new DynamicTexture('toy-cards', { width, height }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE)
    paintSheet(deck, this.sheet, texture.getContext() as unknown as CanvasRenderingContext2D)
    texture.anisotropicFilteringLevel = 8; texture.update()
    this.material.setTexture('faces', texture); this.material.setVector3('sheet', new Vector3(across, down, back))
    return texture
  }
  begin() { this.count = 0 }
  add(at: Matrix, face: number, bend = 0, glow = 0) {
    if (this.count >= MOST_DRAWN) return
    at.copyToArray(this.matrices, this.count * 16); const o = this.count++ * 4
    this.looks[o] = face; this.looks[o + 1] = bend; this.looks[o + 2] = glow; this.looks[o + 3] = 0
  }
  end(eye: Vector3) {
    const { mesh, count } = this
    mesh.thinInstanceCount = count
    if (mesh.isEnabled(false) !== count > 0) mesh.setEnabled(count > 0)
    if (!count) return
    this.material.setVector3('eye', eye); mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('look')
  }
  dispose() { this.mesh.dispose(); this.texture.dispose(); this.material.dispose() }
}
