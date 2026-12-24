// What a theatre screen does to the shaders of the world it hangs in (Conductor resonance-worlds
// t-020): the lights go down, most of all close to the picture; the picture's own light falls on
// what stands before it; and nothing that swims, flies or drifts ever crosses the picture. A world
// puts SHOW into its shaders, the names in SHOW_UNIFORMS on their lists, and calls `showOn` once a frame.
import { Vector3, Vector4 } from '@babylonjs/core'
import type { ShaderMaterial } from '@babylonjs/core'
import { axes } from '../../../packages/resonance/screens.ts'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'

export type ShowLight = {
  /** The big screen; null when there is none. */
  pose: SurfacePose | null
  /** How far the lights are down, 0 to 1. */
  down: number
  /** How far the picture is on, 0 to 1. */
  on: number
  tone: readonly [number, number, number]
}
export const DARK: ShowLight = { pose: null, down: 0, on: 0, tone: [0, 0, 0] }
export const SHOW_UNIFORMS = ['show', 'showAcross', 'showUp', 'showFace', 'showTone']

export const SHOW = `
// xyz: the picture's middle, w: how far it is on. Across and up reach 1 at its edges. showAcross.w: how far the lights are down. showTone.w: how large it is.
uniform vec4 show; uniform vec4 showAcross; uniform vec3 showUp; uniform vec3 showFace; uniform vec4 showTone;
/** x: how far beside the picture that way lies, 0 on it and 1 as far off again as it is high. y: 1 for what is nearer than the picture. */
vec2 besideShow(vec3 p, vec3 from) {
  vec3 way = p - from; float to = dot(show.xyz - from, showFace), by = dot(way, showFace);
  if (to > -0.01 || by > -0.0001) return vec2(9.0, 0.0);
  float k = to / by; vec3 hit = from + way * k - show.xyz;
  return vec2(length(max(abs(vec2(dot(hit, showAcross.xyz), dot(hit, showUp))) - 1.0, 0.0) * vec2(1.7, 1.0)), step(1.0, k));
}
/** What is left of something loose in the way of the picture: nothing. */
float clearOfShow(vec3 p, vec3 from) { if (show.w < 0.004) return 1.0; vec2 b = besideShow(p, from); return 1.0 - b.y * smoothstep(0.30, 0.02, b.x) * min(1.0, show.w * 3.0); }
/** The lights, that way: down, and further down the nearer to the picture. */
float houseLights(vec3 p, vec3 from) { if (showAcross.w < 0.004) return 1.0; return 1.0 - showAcross.w * (0.34 + 0.44 * smoothstep(2.6, 0.0, besideShow(p, from).x)); }
/** The picture's own light on a surface that faces \`n\`. */
vec3 fromShow(vec3 p, vec3 n) {
  if (show.w < 0.004) return vec3(0.0);
  vec3 to = show.xyz - p; float far2 = dot(to, to), far = sqrt(far2) + 0.01;
  return showTone.rgb * show.w * max(0.0, -dot(to, showFace) / far) * (0.35 + 0.65 * max(0.0, dot(n, to) / far)) * showTone.w / (far2 + showTone.w) * 3.0;
}
/** Thins out something solid without blending it: false where this pixel of it stays. */
bool goneForShow(vec3 p, vec3 from, vec2 pixel) { return clearOfShow(p, from) <= fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))); }
`
const middle = new Vector4(), right = new Vector4(), top = new Vector3(), front = new Vector3(), tone = new Vector4()
export function showOn(materials: Iterable<ShaderMaterial>, light: ShowLight) {
  const { pose } = light
  if (pose) {
    const { across, up, face } = axes(pose), w = 2 / pose.width, h = 2 / pose.height
    middle.set(...pose.position, light.on); right.set(across[0] * w, across[1] * w, across[2] * w, light.down); top.set(up[0] * h, up[1] * h, up[2] * h); front.set(...face); tone.set(...light.tone, pose.width * pose.height * 0.6)
  } else { middle.set(0, 0, 0, 0); right.set(0, 0, 0, 0); top.setAll(0); front.set(0, 0, 1); tone.set(0, 0, 0, 1) }
  for (const m of materials) { m.setVector4('show', middle); m.setVector4('showAcross', right); m.setVector3('showUp', top); m.setVector3('showFace', front); m.setVector4('showTone', tone) }
}
