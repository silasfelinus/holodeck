// The Superfamous city's few materials. Every surface arrives with its light
// already on it, so a frame is unlit paint, windows worked out from where a point
// is on its wall, and distance. No live lamps, no shadows, one texture at most.
import { Constants, ShaderMaterial } from '@babylonjs/core'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js'
import type { Scene } from '@babylonjs/core'

/** Far things sink into the evening. */
export const HAZE = [0.72, 0.44, 0.62] as const
const HAZE_GLSL = /* glsl */ `
vec3 distant(vec3 c, float d) { float f = 1.0 - exp(-max(d - 24.0, 0.0) * 0.0042); return mix(c, vec3(0.72, 0.44, 0.62), min(f, 0.78)); }`

const WALL_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec4 color; attribute vec4 face;
uniform mat4 viewProjection;
#include<instancesDeclaration>
varying vec3 vPaint; varying vec2 vOn; varying float vLook; varying float vSeed; varying float vDeep; varying vec3 vAt;
void main() {
#include<instancesVertex>
  vAt = (finalWorld * vec4(position, 1.0)).xyz; vPaint = color.rgb; vOn = face.xy; vLook = face.z; vSeed = face.w;
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0);
  vDeep = gl_Position.w * grown;
}`
const WALL_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vPaint; varying vec2 vOn; varying float vLook; varying float vSeed; varying float vDeep; varying vec3 vAt;
uniform float warmth; uniform vec4 broken[6];
${HAZE_GLSL}
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
void main() {
  vec3 c = vPaint;
  // Both are the same over a whole wall, but arrive a hair off from point to point.
  float look = floor(vLook + 0.5), seed = floor(vSeed + 0.5);
  if (look > 0.5 && look < 3.5) {
    // 1 homes, 2 glass, 3 deco: how big a window is, and where it sits in its bay.
    vec2 size = look < 1.5 ? vec2(2.5, 3.1) : look < 2.5 ? vec2(1.6, 3.4) : vec2(2.0, 3.7);
    vec2 low = look < 1.5 ? vec2(0.22, 0.3) : look < 2.5 ? vec2(0.05, 0.16) : vec2(0.27, 0.12);
    vec2 high = look < 1.5 ? vec2(0.78, 0.8) : look < 2.5 ? vec2(0.95, 0.96) : vec2(0.73, 0.84);
    vec2 g = vOn / size, id = floor(g), f = g - id, w = fwidth(g) * 0.75 + 0.001;
    vec2 edge = smoothstep(low - w, low + w, f) * (1.0 - smoothstep(high - w, high + w, f));
    vec2 part = high - low;
    float far = clamp(max(w.x, w.y) * 2.0 - 0.5, 0.0, 1.0);
    float glass = mix(edge.x * edge.y, part.x * part.y, far);
    float a = roll(id + seed), b = roll(id.yx + seed * 1.7);
    float on = mix(step(0.5, a), 0.5, far);
    vec3 lamp = b < 0.62 ? vec3(1.0, 0.8, 0.47) : b < 0.8 ? vec3(1.0, 0.55, 0.78) : vec3(0.55, 0.88, 1.0);
    lamp *= mix(0.72 + 0.5 * f.y * step(0.3, a), 0.85, far);
    vec3 pane = mix(vec3(0.2, 0.14, 0.38), vec3(0.62, 0.4, 0.66), clamp(vOn.y * 0.018 + f.y * 0.2, 0.0, 1.0));
    // Piers catch the light between bays; every floor has its line.
    if (look > 2.5) c *= 1.0 + 0.22 * (1.0 - far) * (1.0 - smoothstep(0.0, 0.1 + w.x, abs(f.x - 0.07)));
    c *= 1.0 - 0.28 * (1.0 - far) * (1.0 - smoothstep(0.0, 0.05 + w.y, f.y));
    vec3 view = mix(pane, lamp, on * warmth);
    // Where a shout has been: a dark hole with teeth of glass round it.
    if (broken[0].w > 0.0) {
      float gone = 0.0;
      for (int i = 0; i < 6; i++) if (distance(vAt, broken[i].xyz) < broken[i].w - 1.2 * a) gone = 1.0;
      vec2 q = (f - low) / part - 0.5;
      float way = atan(q.y, q.x), tooth = abs(fract(way * 2.2 + a * 3.0) - 0.5) * 2.0;
      gone *= 1.0 - far;
      view = mix(view, mix(vec3(0.07, 0.04, 0.16), vec3(0.8, 0.95, 1.0), step(0.24 + 0.2 * tooth, max(abs(q.x), abs(q.y)))), gone);
    }
    c = mix(c, view, glass);
  } else if (look > 4.5) {
    // 5 brick courses, 6 slats.
    vec2 size = look < 5.5 ? vec2(0.9, 0.42) : vec2(40.0, 0.34);
    vec2 g = vOn / size; g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 f = fract(g), w = fwidth(g);
    float fade = 1.0 - clamp(max(w.x, w.y) * 2.0, 0.0, 1.0);
    c *= 1.0 - fade * 0.26 * max(1.0 - smoothstep(0.03, 0.09 + w.x, f.x), 1.0 - smoothstep(0.05, 0.16 + w.y, f.y)) + fade * 0.1 * (roll(floor(g) + seed) - 0.5);
  }
  gl_FragColor = vec4(look > 3.5 && look < 4.5 ? mix(c, distant(c, vDeep), 0.45) : distant(c, vDeep), 1.0);
}`

const GROUND_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec4 color;
uniform mat4 world; uniform mat4 viewProjection; uniform float span;
varying vec3 vLight; varying vec2 vUV; varying vec2 vAt; varying float vDeep;
void main() {
  vLight = color.rgb; vAt = position.xz; vUV = position.xz / span + 0.5;
  gl_Position = viewProjection * world * vec4(position, 1.0);
  vDeep = gl_Position.w * grown;
}`
const GROUND_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vLight; varying vec2 vUV; varying vec2 vAt; varying float vDeep;
uniform sampler2D streets; uniform sampler2D light;
// Whether Blender's light picture is there, how many metres it spans, and what its numbers mean.
uniform vec3 lit;
${HAZE_GLSL}
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
void main() {
  vec3 c = texture2D(streets, vUV).rgb, on = vLight * 1.12;
  if (lit.x > 0.5) {
    vec2 at = vAt / lit.y + 0.5; vec3 baked = texture2D(light, at).rgb * lit.z; baked *= baked;
    float inside = smoothstep(0.5, 0.42, max(abs(at.x - 0.5), abs(at.y - 0.5)));
    on = mix(on, 1.0 - exp(-baked * 1.25), inside);
  }
  float near = 1.0 - smoothstep(3.0, 14.0, vDeep);
  if (near > 0.0) c *= 1.0 + near * 0.16 * (roll(floor(vAt * 38.0)) - 0.5);
  gl_FragColor = vec4(distant(c * on, vDeep), 1.0);
}`

const PAPER_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec2 uv;
uniform mat4 world; uniform mat4 viewProjection; uniform vec2 shift;
varying vec2 vUV; varying float vDeep;
void main() { vUV = uv + shift; gl_Position = viewProjection * world * vec4(position, 1.0); vDeep = gl_Position.w * grown; }`
const PAPER_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying float vDeep;
uniform sampler2D picture; uniform float bright;
${HAZE_GLSL}
void main() { vec3 c = texture2D(picture, vUV).rgb * bright; gl_FragColor = vec4(mix(c, distant(c, vDeep), 0.6), 1.0); }`

const SCREEN_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec2 uv; attribute vec4 show;
uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vUV; varying vec4 vShow; varying float vDeep;
void main() { vUV = uv; vShow = show; gl_Position = viewProjection * world * vec4(position, 1.0); vDeep = gl_Position.w * grown; }`
const SCREEN_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying vec4 vShow; varying float vDeep;
uniform sampler2D first; uniform sampler2D second; uniform float now;
${HAZE_GLSL}
// show: which sheet, when it last changed, when it was last hit, how high up the screen this is.
void main() {
  float hit = exp(-max(now - vShow.z, 0.0) * 1.6), fresh = exp(-max(now - vShow.y, 0.0) * 5.0);
  vec2 at = vUV;
  float band = floor(vShow.w * 18.0);
  at.x += hit * 0.02 * sin(band * 12.9 + floor(now * 24.0) * 4.1);
  vec3 a = texture2D(first, at).rgb, b = texture2D(second, at).rgb, c = vShow.x < 0.5 ? a : b;
  // Close to, it is made of little lamps.
  vec2 lamp = vUV * 512.0, w = fwidth(lamp), f = fract(lamp) - 0.5;
  float seen = 1.0 - clamp(max(w.x, w.y) * 2.4, 0.0, 1.0);
  c *= 1.0 + seen * (0.32 - 1.9 * dot(f, f));
  c = c * (1.12 + 0.05 * sin(vShow.w * 9.0 - now * 1.3)) + fresh * vec3(0.7, 0.75, 0.9) * smoothstep(0.0, 0.5, vShow.w);
  c += hit * vec3(0.6, 0.22, 0.05);
  gl_FragColor = vec4(mix(c, distant(c, vDeep), 0.4), 1.0);
}`

const GLOW_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 uv;
uniform mat4 world; uniform mat4 viewProjection;
varying vec4 vTone; varying vec2 vUV;
void main() { vTone = color; vUV = uv; gl_Position = viewProjection * world * vec4(position, 1.0); }`
/** Light with a soft edge: a round spark where uv spans a square, an even wash where it stays in the middle. */
const GLOW_FRAGMENT = /* glsl */ `
precision highp float;
varying vec4 vTone; varying vec2 vUV;
void main() { float r = clamp(1.0 - length(vUV), 0.0, 1.0); gl_FragColor = vec4(vTone.rgb * vTone.a * r * r * (1.0 + 2.0 * r * r), 1.0); }`

const SKY_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vWay;
void main() { vWay = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWay;
uniform sampler2D dusk; uniform float low;
void main() {
  vec3 d = normalize(vWay);
  float turn = atan(d.x, d.z) / 6.2831853, up = (d.y - low) / (1.0 - low);
  // Two readings of the compass, so that the seam behind it is never smeared.
  vec2 a = vec2(fract(turn), clamp(up, 0.002, 0.998)), b = vec2(fract(turn + 0.5) - 0.5, a.y);
  vec2 ax = dFdx(a), ay = dFdy(a), bx = dFdx(b), by = dFdy(b);
  bool seam = abs(ax.x) + abs(ay.x) > abs(bx.x) + abs(by.x) + 0.0001;
  gl_FragColor = vec4(seam ? texture2D(dusk, b).rgb : texture2D(dusk, a).rgb, 1.0);
}`

const EDGE_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying float vOut;
void main() { vOut = length(position.xy); gl_Position = viewProjection * world * vec4(position, 1.0); }`
const EDGE_FRAGMENT = /* glsl */ `
precision highp float;
varying float vOut;
uniform float close;
void main() { float from = mix(1.9, 0.78, close); gl_FragColor = vec4(0.05, 0.02, 0.1, smoothstep(from, from + 0.55, vOut)); }`

function made(scene: Scene, name: string, vertexSource: string, fragmentSource: string, attributes: string[], uniforms: string[] = [], samplers: string[] = [], blend = false) {
  const material = new ShaderMaterial('city-' + name, scene, { vertexSource, fragmentSource }, { attributes, uniforms: ['world', 'viewProjection', 'grown', ...uniforms], samplers, needAlphaBlending: blend })
  material.setFloat('grown', 1)
  return material
}
/** Haze is measured in the city's own metres, for giants too. */
export function setGrown(scene: Scene, size: number) { for (const material of scene.materials) if (material instanceof ShaderMaterial && material.name.startsWith('city-')) material.setFloat('grown', size) }
export const wallMaterial = (scene: Scene) => { const m = made(scene, 'wall', WALL_VERTEX, WALL_FRAGMENT, ['position', 'color', 'face'], ['warmth', 'broken']); m.setFloat('warmth', 1); m.setArray4('broken', new Array<number>(24).fill(0)); return m }
export const groundMaterial = (scene: Scene, span: number) => { const m = made(scene, 'ground', GROUND_VERTEX, GROUND_FRAGMENT, ['position', 'color'], ['span', 'lit'], ['streets', 'light']); m.setFloat('span', span); return m }
export const paperMaterial = (scene: Scene, name: string, bright = 1) => { const m = made(scene, name, PAPER_VERTEX, PAPER_FRAGMENT, ['position', 'uv'], ['shift', 'bright'], ['picture']); m.setFloat('bright', bright); return m }
export const screenMaterial = (scene: Scene) => made(scene, 'screens', SCREEN_VERTEX, SCREEN_FRAGMENT, ['position', 'uv', 'show'], ['now'], ['first', 'second'])
/** Tongues of fire climbing a panel: uv is metres across and share of its height; the third number is the panel's own height. */
const FLAME_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying vec4 vTone; uniform float now;
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1.0, 0.0), vec2(12.9, 78.2)), dot(i + vec2(0.0, 1.0), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 4375.8);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main() {
  float up = vUV.y, rise = up * vTone.a * 30.0;
  float n = lump(vec2(vUV.x * 1.1, rise * 0.55 - now * 2.4)) * 0.62 + lump(vec2(vUV.x * 2.7 + 7.0, rise * 1.2 - now * 4.1)) * 0.38;
  float body = smoothstep(0.24, 0.72, n + 0.5 * (1.0 - up) - 0.32 * up);
  vec3 c = mix(vec3(0.75, 0.08, 0.02), mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.86, 0.4), smoothstep(0.55, 1.0, body * (1.15 - up))), body);
  gl_FragColor = vec4(c * body * 0.95, 1.0);
}`
export const flameMaterial = (scene: Scene) => {
  const m = made(scene, 'flames', GLOW_VERTEX, FLAME_FRAGMENT, ['position', 'color', 'uv'], ['now'], [], true)
  m.alphaMode = Constants.ALPHA_ONEONE; m.backFaceCulling = false; m.disableDepthWrite = true
  return m
}
export const glowMaterial = (scene: Scene, name: string) => {
  const m = made(scene, name, GLOW_VERTEX, GLOW_FRAGMENT, ['position', 'color', 'uv'], [], [], true)
  m.alphaMode = Constants.ALPHA_ONEONE; m.backFaceCulling = false; m.disableDepthWrite = true
  return m
}
export const skyMaterial = (scene: Scene, low: number) => { const m = made(scene, 'dusk', SKY_VERTEX, SKY_FRAGMENT, ['position'], ['low'], ['dusk']); m.setFloat('low', low); m.backFaceCulling = false; m.disableDepthWrite = true; return m }
export const edgeMaterial = (scene: Scene) => { const m = made(scene, 'edge', EDGE_VERTEX, EDGE_FRAGMENT, ['position'], ['close'], [], true); m.backFaceCulling = false; m.disableDepthWrite = true; m.depthFunction = Constants.ALWAYS; return m }
