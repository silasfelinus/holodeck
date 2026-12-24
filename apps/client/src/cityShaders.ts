// The few materials of Slime City's streets. Every surface arrives with its light
// already on it, so a frame is unlit paint, one sheet of inked tiles, and distance:
// no live lamps and no shadows. How walls, ground and sky are drawn is in
// streetShaders.ts; here are the flat things, the glowing things and what makes
// materials of them all.
import { Constants, ShaderMaterial } from '@babylonjs/core'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js'
import type { Scene } from '@babylonjs/core'
import { GROUND_FRAGMENT, GROUND_VERTEX, HAZE_GLSL, SKY_FRAGMENT, SKY_VERTEX, SMOG_FRAGMENT, WALL_FRAGMENT, WALL_VERTEX } from './streetShaders'

const PAPER_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec2 uv;
uniform mat4 world; uniform mat4 viewProjection; uniform vec2 shift;
varying vec2 vUV; varying float vDeep; varying float vUp;
void main() { vUV = uv + shift; vUp = position.y; gl_Position = viewProjection * world * vec4(position, 1.0); vDeep = gl_Position.w * grown; }`
const PAPER_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying float vDeep; varying float vUp;
uniform sampler2D picture; uniform float bright;
${HAZE_GLSL}
void main() { vec3 c = texture2D(picture, vUV).rgb * bright; gl_FragColor = vec4(mix(c, distant(c, vDeep, vUp), 0.6), 1.0); }`

const SCREEN_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec2 uv; attribute vec4 show;
uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vUV; varying vec4 vShow; varying float vDeep; varying float vUp;
void main() { vUV = uv; vShow = show; vUp = position.y; gl_Position = viewProjection * world * vec4(position, 1.0); vDeep = gl_Position.w * grown; }`
const SCREEN_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying vec4 vShow; varying float vDeep; varying float vUp;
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
  gl_FragColor = vec4(mix(c, distant(c, vDeep, vUp), 0.4), 1.0);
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

const SMOG_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vUV; varying float vDeep;
void main() { vUV = position.xz; gl_Position = viewProjection * world * vec4(position, 1.0); vDeep = gl_Position.w * grown; }`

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
export const wallMaterial = (scene: Scene) => { const m = made(scene, 'wall', WALL_VERTEX, WALL_FRAGMENT, ['position', 'color', 'lights', 'face', 'rim'], ['warmth', 'broken', 'eye', 'now', 'drawn'], ['tiles']); m.setFloat('warmth', 1); m.setFloat('drawn', 0); m.setFloat('now', 0); m.setArray4('broken', new Array<number>(24).fill(0)); return m }
export const groundMaterial = (scene: Scene, span: number) => { const m = made(scene, 'ground', GROUND_VERTEX, GROUND_FRAGMENT, ['position', 'lights'], ['span', 'lit', 'now', 'drawn'], ['streets', 'light', 'tiles']); m.setFloat('span', span); m.setFloat('drawn', 0); m.setFloat('now', 0); return m }
/** The top of the smog, for eyes above it. */
export const smogMaterial = (scene: Scene) => { const m = made(scene, 'smog', SMOG_VERTEX, SMOG_FRAGMENT, ['position'], ['now']); m.setFloat('now', 0); return m }
export const paperMaterial = (scene: Scene, name: string, bright = 1) => { const m = made(scene, name, PAPER_VERTEX, PAPER_FRAGMENT, ['position', 'uv'], ['shift', 'bright'], ['picture']); m.setFloat('bright', bright); return m }
/** Darkness in the shape of a picture: a shadow on the street. */
const SHADE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying float vDeep; varying float vUp; uniform sampler2D picture;
void main() { gl_FragColor = vec4(0.05, 0.02, 0.1, texture2D(picture, vUV).r * 0.62 * exp(-vDeep * 0.012)); }`
export const shadeMaterial = (scene: Scene, name: string) => { const m = made(scene, name, PAPER_VERTEX, SHADE_FRAGMENT, ['position', 'uv'], ['shift'], ['picture'], true); m.setVector2('shift', { x: 0, y: 0 } as never); m.backFaceCulling = false; m.disableDepthWrite = true; m.zOffset = -2; return m }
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
export const skyMaterial = (scene: Scene, low: number) => { const m = made(scene, 'dusk', SKY_VERTEX, SKY_FRAGMENT, ['position'], ['low', 'above'], ['dusk']); m.setFloat('low', low); m.setFloat('above', 0); m.backFaceCulling = false; m.disableDepthWrite = true; return m }
export const edgeMaterial = (scene: Scene) => { const m = made(scene, 'edge', EDGE_VERTEX, EDGE_FRAGMENT, ['position'], ['close'], [], true); m.backFaceCulling = false; m.disableDepthWrite = true; m.depthFunction = Constants.ALWAYS; return m }
