// Bubbles, dandelion clocks, balls of light and balloons, drawn (Conductor resonance-worlds
// t-030): one square for each, on which the shader draws a ball, in one draw for all of them.
// What they do is packages/resonance/floaters.ts.
import { Constants, Mesh, ShaderMaterial, Vector3 } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { FLOATER_LOOKS, Floaters } from '../../../packages/resonance/floaters.ts'
import type { FloaterStyle } from '../../../packages/resonance/floaters.ts'
import type { WorldColor } from '../../../packages/resonance/worldColor.ts'
import { noteColor } from '../../../packages/resonance/color.ts'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

const VERTEX = (many: number) => /* glsl */ `precision highp float;
attribute vec3 position;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec4 balls[${many}]; uniform vec4 skins[${many}]; uniform vec4 moods[${many}]; uniform float look;
varying vec2 vU; varying vec4 vSkin; varying vec4 vMood; varying vec3 vSide; varying vec3 vUp; varying vec3 vTo; varying float vFar;
${SHOW}
void main() {
  int i = int(position.z + 0.5); vec4 b = balls[i]; vSkin = skins[i]; vMood = moods[i];
  vec3 to = eye - b.xyz; float far = length(to); to /= max(far, 0.001); vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), to) + vec3(0.0001, 0.0, 0.0)), up = cross(to, side);
  // Room below a balloon for its string.
  vec2 own = position.xy; if (look > 2.5 && look < 3.5) own = vec2(own.x, own.y < 0.0 ? own.y * 2.6 : own.y); own *= 1.12;
  vec3 at = b.xyz + (side * own.x * (1.0 + 0.16 * vMood.y) + up * own.y * (1.0 - 0.16 * vMood.y)) * b.w; vU = own; vSide = side; vUp = up; vTo = to; vFar = far;
  vMood.w = clearOfShow(b.xyz, eye) * houseLights(b.xyz, eye) * smoothstep(0.10, 0.45, far);
  gl_Position = b.w > 0.001 ? viewProjection * vec4(at + home, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`
const FRAGMENT = /* glsl */ `precision highp float;
uniform float look; uniform float time; uniform vec3 daylight;
varying vec2 vU; varying vec4 vSkin; varying vec4 vMood; varying vec3 vSide; varying vec3 vUp; varying vec3 vTo; varying float vFar;
void main() {
  float r = dot(vU, vU), lit = vMood.x, a = 0.0; vec3 c = vec3(0.0), tone = vSkin.rgb;
  if (r < 1.0) {
    float z = sqrt(1.0 - r), rim = 1.0 - z; vec3 n = vSide * vU.x + vUp * vU.y + vTo * z; float day = max(0.0, dot(n, daylight));
    if (look < 0.5) {
      // A bubble: colours that slide over its skin, two windows of light, and its own glow inside.
      vec3 skin = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + rim * 1.5 + 0.12 * sin(n.y * 5.0 + time * 0.7 + vSkin.w * 20.0) + 0.08 * n.x));
      float shine = smoothstep(0.045, 0.0, dot(vU - vec2(-0.36, 0.42), vU - vec2(-0.36, 0.42))) + 0.5 * smoothstep(0.016, 0.0, dot(vU - vec2(0.38, -0.44), vU - vec2(0.38, -0.44)));
      c = mix(skin, tone, 0.45) * (0.07 + 0.95 * pow(rim, 1.5)) + tone * (0.16 + 0.95 * lit) * exp(-r * 4.5) + vec3(0.9, 1.0, 1.0) * shine * 0.75; a = 0.05 + 0.25 * rim * rim;
    } else if (look < 1.5) {
      // A dandelion clock: a heart, and hairs that end in little stars.
      float ang = atan(vU.y, vU.x), far = sqrt(r), hair = pow(0.5 + 0.5 * cos(ang * 23.0 + sin(far * 6.0 + vSkin.w * 30.0) * 0.5), 9.0), tuft = smoothstep(0.62, 0.86, far) * smoothstep(1.0, 0.9, far) * (0.45 + 0.55 * pow(0.5 + 0.5 * cos(ang * 23.0), 3.0));
      c = mix(vec3(1.0, 0.98, 0.9), tone, 0.5) * (hair * (0.20 + 0.5 * far) + tuft * 0.85) * (0.55 + 0.9 * lit) + tone * exp(-r * 30.0) * 1.1 + tone * lit * 0.35 * (1.0 - r); a = 0.10 * tuft + 0.6 * smoothstep(0.03, 0.015, r);
    } else if (look < 2.5) {
      // A ball of light: a net of lines that turns, and a scan that runs down it.
      float t = time * 0.6 + vSkin.w * 9.0; vec3 q = vec3(n.x * cos(t) + n.z * sin(t), n.y, n.z * cos(t) - n.x * sin(t)); float lon = atan(q.x, q.z), lat = asin(clamp(q.y, -1.0, 1.0));
      vec2 net = abs(fract(vec2(lon * 1.9099, lat * 2.8648)) - 0.5); float line = smoothstep(0.40, 0.47, max(net.x, net.y)), scan = 0.75 + 0.25 * sin(vU.y * 60.0 - time * 5.0);
      c = tone * (line * (0.55 + 0.9 * lit) + 0.10 + 0.45 * rim * rim + 0.55 * lit * exp(-r * 2.5)) * scan; a = 0.12 + 0.2 * line;
    } else if (look > 3.5) {
      // A beach ball: six panels, one in the colour of its note, that roll as it floats, with light in it when it is sung.
      float t = time * 0.5 + vSkin.w * 9.0; vec3 q = vec3(n.x * cos(t) + n.y * sin(t), n.y * cos(t) - n.x * sin(t), n.z); float part = atan(q.x, q.z) / 6.2831853 * 6.0 + 3.0; int panel = int(mod(floor(part), 6.0));
      vec3 skin = panel % 2 == 0 ? vec3(1.0, 0.95, 0.86) : panel == 1 ? tone : panel == 3 ? vec3(1.0, 0.30, 0.42) : vec3(0.10, 0.72, 0.78); skin = mix(skin, vec3(1.0, 0.95, 0.86), smoothstep(0.93, 0.95, abs(q.y))); skin *= 0.72 + 0.28 * smoothstep(0.0, 0.05, min(fract(part), 1.0 - fract(part)));
      float shine = smoothstep(0.05, 0.0, dot(vU - vec2(-0.34, 0.42), vU - vec2(-0.34, 0.42)));
      c = skin * (0.42 + 0.30 * day + 0.16 * n.y) + vec3(1.0, 0.55, 0.30) * pow(rim, 1.6) * 0.75 + tone * lit * (0.30 + 0.5 * (1.0 - rim)) + vec3(1.0, 0.96, 0.9) * shine * 0.6; a = 1.0; if (r > 0.95) { float k = smoothstep(1.0, 0.95, r); c *= k; a = k; }
    } else {
      // A balloon: thin rubber with the light coming through it.
      float shine = smoothstep(0.05, 0.0, dot((vU - vec2(-0.34, 0.40)) * vec2(1.0, 0.7), (vU - vec2(-0.34, 0.40)) * vec2(1.0, 0.7)));
      c = tone * (0.34 + 0.34 * day + 0.22 * n.y + 0.30 * rim + 0.85 * lit) + vec3(1.0, 0.95, 0.85) * shine * 0.6; a = 0.86; c *= 0.98; if (r > 0.94) { float k = smoothstep(1.0, 0.94, r); c *= k; a *= k; }
    }
  } else if (look > 2.5 && look < 3.5) {
    float down = -vU.y - 1.0, x = vU.x - 0.10 * sin(down * 3.0 + time * 1.2 + vSkin.w * 9.0) * down; if (down > 0.0 && down < 1.5) { a = smoothstep(0.03, 0.012, abs(x)) * 0.8; c = vec3(1.0, 0.86, 0.6) * a * 0.7; if (down < 0.12 && abs(vU.x) < 0.10 * (0.4 + down * 5.0)) { a = 0.9; c = tone * 0.5; } }
  }
  if (a + c.g + c.r < 0.004) discard;
  gl_FragColor = vec4(c, a) * vMood.w * vMood.z * exp(-vFar * 0.006);
}`

export class FloaterMesh {
  readonly floaters: Floaters
  private readonly mesh: Mesh
  private readonly paint: ShaderMaterial
  private readonly color: WorldColor
  private time = 0
  private readonly flat: { balls: number[]; skins: number[]; moods: number[] }
  constructor(scene: Scene, parent: TransformNode, home: Vector3, id: string, style: FloaterStyle, color: WorldColor, order = 32) {
    this.color = color; this.floaters = new Floaters(style); const n = style.many; this.flat = { balls: new Array<number>(n * 4).fill(0), skins: new Array<number>(n * 4).fill(0), moods: new Array<number>(n * 4).fill(0) }
    const paint = this.paint = new ShaderMaterial('floaters-' + id, scene, { vertexSource: VERTEX(n), fragmentSource: FRAGMENT }, { attributes: ['position'], uniforms: ['viewProjection', 'home', 'eye', 'balls', 'skins', 'moods', 'look', 'time', 'daylight', ...SHOW_UNIFORMS], needAlphaBlending: true })
    paint.alphaMode = Constants.ALPHA_PREMULTIPLIED; paint.disableDepthWrite = true; paint.backFaceCulling = false; paint.setVector3('home', home); paint.setFloat('look', FLOATER_LOOKS.indexOf(style.look)); paint.setVector3('daylight', new Vector3(0.3, 0.85, 0.43)); showOn([paint], DARK)
    const mesh = this.mesh = new Mesh('floaters-' + id, scene), position: number[] = [], indices: number[] = []
    for (let i = 0; i < n; i++) { position.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i); indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3) }
    mesh.setVerticesData('position', position); mesh.setIndices(indices); mesh.material = paint; mesh.parent = parent; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.metadata = { seenFrom: 400 }; mesh.alphaIndex = order
  }
  light(light: ShowLight) { showOn([this.paint], light) }
  broken() { return this.paint.getEffect()?.getCompilationError() ? this.paint.name : '' }
  /** After `floaters.step`: `aimed` is the one pointed at, `strength` how much the music lights them. */
  draw(deltaMs: number, eyes: readonly [number, number, number], strength: number, aimed: unknown = null) {
    const { paint, flat, floaters, color } = this
    this.time = (this.time + Math.min(100, deltaMs) / 1000) % 3600; paint.setFloat('time', this.time); paint.setVector3('eye', new Vector3(...eyes))
    // The nearest last, so that one before another looks so.
    const far = (f: { at: readonly number[] }) => (f.at[0]! - eyes[0]) ** 2 + (f.at[1]! - eyes[1]) ** 2 + (f.at[2]! - eyes[2]) ** 2, order = floaters.shown.slice().sort((a, b) => far(b) - far(a))
    flat.balls.fill(0)
    order.forEach((f, i) => {
      const [r, g, b] = noteColor(f.note, color.palette, 0.6), k = i * 4, glow = Math.min(1.2, f.lit + color.notes[f.note]! * strength * 0.8 + (f === aimed ? 0.4 : 0))
      flat.balls.splice(k, 4, f.at[0], f.at[1], f.at[2], f.there < 0.02 ? 0 : f.size * (0.4 + 0.6 * f.there) * (1 + 0.10 * color.notes[f.note]! * strength)); flat.skins.splice(k, 4, r, g, b, f.own); flat.moods.splice(k, 4, glow, f.squash, f.there, 1)
    })
    for (const [name, data] of Object.entries(flat)) paint.setArray4(name, data)
  }
  dispose() { this.paint.dispose(); this.mesh.dispose() }
}
