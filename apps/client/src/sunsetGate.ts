// What stands in the drain between Slime City and Nuclear Sunset (Conductor resonance-worlds
// t-033): one skin with two sides. From the street it is a beach a long way off with the sun
// going down on it; from the beach it is a street at night. Whoever walks in through one walks
// out of the other, still walking (`through` in packages/wasteland/rift.ts; main.ts carries them).
import { MeshBuilder, ShaderMaterial } from '@babylonjs/core'
import type { Mesh, Scene, TransformNode } from '@babylonjs/core'
import type { Tear } from '../../../packages/wasteland/rift.ts'

const VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP; varying vec2 vU;
void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz; vU = position.xy; gl_Position = viewProjection * at; }`
const PAINT = `precision highp float;
uniform float time; uniform vec3 eye; uniform float side; uniform vec2 facing; uniform float touch; uniform float reach; uniform float zoom;
varying vec3 vP; varying vec2 vU;
float lose(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float r = length(vU) / reach, turn = atan(vU.y, vU.x);
  // Each eye looks through it from where it is: a direction, not a picture on a plate. From far off the picture draws together (zoom), so that there is always the whole beach in it.
  vec3 way = normalize(vP - eye); float ahead = max(0.05, -(way.x * facing.x + way.z * facing.y)), across = (way.x * facing.y - way.z * facing.x) / ahead * zoom, up = (way.y / ahead + 0.02) * zoom;
  float stir = 0.02 * sin(r * 26.0 - time * 3.0) * (0.25 + touch) * r; across += stir * cos(turn); up += stir * sin(turn);
  vec3 c;
  if (side < 0.5) {
    vec2 s = vec2(across, up - 0.10); float sun = length(s), bands = up * 5.0 + 0.10 * sin(across * 7.0 + time * 0.2);
    c = mix(mix(vec3(1.0, 0.82, 0.36), vec3(1.0, 0.36, 0.16), smoothstep(0.0, 0.7, bands)), mix(vec3(0.96, 0.12, 0.46), vec3(0.36, 0.08, 0.60), smoothstep(1.4, 3.0, bands)), smoothstep(0.5, 1.7, bands));
    float cloud = smoothstep(0.35, 0.9, sin(across * 5.0 + sin(up * 21.0 + time * 0.1) * 1.4) * sin(up * 24.0 + across * 2.0)); c = mix(c, vec3(0.62, 0.95, 0.30), cloud * 0.35 * smoothstep(0.1, 0.5, up));
    c += vec3(1.0, 0.62, 0.25) * exp(-sun * 4.5) * 0.7; float slit = step(0.5, fract((s.y + time * 0.012) * 26.0)) * step(s.y, 0.02); c = mix(c, vec3(1.0, 0.90, 0.52), smoothstep(0.205, 0.195, sun) * (1.0 - 0.75 * slit));
    // Something with a very long neck goes by out there, keeping time.
    float neck = 0.46 + 0.03 * sin(time * 1.4 + up * 9.0), on = smoothstep(0.034, 0.026, abs(across - neck)) * step(up, 0.30 + 0.02 * sin(time * 1.4)); vec2 head = vec2(across - neck + 0.05, up - 0.31 - 0.02 * sin(time * 1.4)); on = max(on, smoothstep(0.062, 0.054, length(head * vec2(0.62, 1.0)))); c = mix(c, vec3(0.20, 0.05, 0.34), on);
    if (up < 0.0) { float far = 1.0 / max(0.05, -up), glint = sin(far * 3.2 - time * 2.2 + across * far * 0.8) * 0.5 + 0.5; glint = mix(0.6, glint, smoothstep(0.02, 0.09, -up)); c = mix(vec3(0.90, 0.26, 0.42), vec3(0.10, 0.62, 0.68), smoothstep(0.0, 0.16, -up)); c += vec3(1.0, 0.74, 0.32) * glint * glint * exp(-across * across * 26.0 / (0.3 - up)) * 0.9; float shore = -0.19 + 0.012 * sin(time * 0.9 + across * 6.0); c = mix(c, vec3(1.0, 0.95, 0.86), smoothstep(0.014, 0.0, abs(up - shore))); if (up < shore) c = mix(vec3(0.98, 0.60, 0.36), vec3(0.70, 0.30, 0.36), smoothstep(0.0, 0.5, shore - up)); }
  } else {
    // The street at night: towers, their windows, and wet road under the lamps.
    c = mix(vec3(0.16, 0.06, 0.30), vec3(0.03, 0.05, 0.16), smoothstep(0.0, 0.9, up)); float col = floor((across + 4.0) * 7.0), high = 0.14 + 0.52 * lose(col + 3.0) * (0.35 + abs(across)); vec3 lamp = lose(col) > 0.66 ? vec3(1.0, 0.24, 0.62) : lose(col) > 0.33 ? vec3(0.70, 1.0, 0.18) : vec3(0.25, 0.78, 1.0);
    if (up > 0.0 && up < high) { vec2 g = vec2(fract((across + 4.0) * 7.0) * 4.0, up * 34.0); float lit = step(0.52, lose(floor(g.x) + col * 5.0 + floor(g.y) * 17.0)) * step(0.22, fract(g.x)) * step(0.30, fract(g.y)); c = vec3(0.05, 0.03, 0.12) + lamp * lit * 0.62 + lamp * 0.25 * smoothstep(0.03, 0.0, high - up); }
    if (up < 0.0) { float far = 1.0 / max(0.02, -up); c = vec3(0.07, 0.05, 0.13) + lamp * 0.30 * exp(up * 7.0) * (0.6 + 0.4 * sin(far * 9.0)) + vec3(1.0, 0.86, 0.4) * smoothstep(0.05, 0.02, abs(across / max(0.05, -up) * 0.5)) * step(0.5, fract(far * 0.7 - time * 0.0)) * 0.5; }
    c += vec3(0.60, 0.95, 0.20) * exp(-length(vec2(across - 0.1, up - 0.12)) * 5.0) * 0.35;
  }
  float rim = smoothstep(0.80, 1.0, r + 0.02 * sin(turn * 9.0 + time * 1.7)); c += (side < 0.5 ? vec3(1.0, 0.66, 0.26) : vec3(0.72, 1.0, 0.30)) * rim * (0.75 + 0.5 * touch);
  gl_FragColor = vec4(c, 1.0);
}`

export class SunsetGate {
  private readonly mesh: Mesh
  private readonly paint: ShaderMaterial
  private readonly tear: Tear
  private touch = 0
  /** `side` 0 stands in the street and shows the beach; 1 stands in the drain and shows the street. `wide`: metres from its middle to its rim. */
  constructor(scene: Scene, side: 0 | 1, tear: Tear, parent: TransformNode, wide: number, order = 0) {
    this.tear = tear; const m = this.paint = new ShaderMaterial('sunset-gate-' + side, scene, { vertexSource: VERTEX, fragmentSource: PAINT }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'time', 'eye', 'side', 'facing', 'touch', 'reach', 'zoom'] })
    m.setFloat('side', side); m.setVector2('facing', { x: Math.sin(tear.yaw), y: Math.cos(tear.yaw) } as never); m.setFloat('touch', 0); m.setFloat('time', 0); m.setFloat('reach', wide); m.backFaceCulling = false
    m.onBindObservable.add(() => { const eye = scene.activeCamera?.globalPosition; if (!eye) return; const effect = m.getEffect(), at = this.mesh.absolutePosition, off = Math.hypot(eye.x - at.x, eye.z - at.z); effect?.setVector3('eye', eye); effect?.setFloat('zoom', Math.min(4, Math.max(1, off / wide / 1.7))) })
    this.mesh = MeshBuilder.CreateDisc('sunset-gate-' + side, { radius: wide, tessellation: 40 }, scene); this.mesh.material = m; this.mesh.parent = parent; this.mesh.position.set(...tear.at); this.mesh.rotation.y = tear.yaw + Math.PI; this.mesh.isPickable = false; this.mesh.alphaIndex = order; this.mesh.metadata = { seenFrom: 200 }
  }
  /** `feet`: where somebody is, in the same metres as the gate. It stirs as they come up to it. */
  update(seconds: number, feet: readonly number[] | null) {
    const near = feet ? Math.max(0, 1 - Math.hypot(feet[0]! - this.tear.at[0], feet[2]! - this.tear.at[2]) / 3.2) : 0
    this.touch += (near - this.touch) * 0.08; this.paint.setFloat('time', seconds % 3600); this.paint.setFloat('touch', this.touch)
  }
  broken() { return this.paint.getEffect()?.getCompilationError() ? this.paint.name : '' }
  dispose() { this.mesh.dispose(); this.paint.dispose() }
}
