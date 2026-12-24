// What the light of hands and bodies is drawn with (motionMagic.ts): sparks that
// move by themselves once they are let go, ribbons, a lattice, and floor tiles.
// All of it only adds light and hides nothing. `mirror` repeats what is drawn
// round the visitor: its middle (x, z) and how many copies there are.
import { Constants, ShaderMaterial } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'

const MIRROR = /* glsl */ `
vec3 mirrored(vec3 p, float copy) {
  float a = copy * 6.2831853 / max(mirror.z, 1.0), c = cos(a), s = sin(a); vec2 q = p.xz - mirror.xy;
  return vec3(mirror.x + q.x * c + q.y * s, p.y, mirror.y - q.x * s + q.y * c);
}`

/**
 * One square for each spark; `position` is its corner, with the copy in z. from: where and when it began. way: where it goes, and for how long.
 * what: 0 loose, 1 drawn to a pair of hands, 2 in a spiral, 3 after a finger, 4 a footprint, 5 the light between two hands.
 */
export const MOTE_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec4 from; attribute vec4 way; attribute vec4 tint; attribute vec4 what;
uniform mat4 view; uniform mat4 viewProjection; uniform vec3 eye; uniform float now; uniform vec3 mirror; uniform vec3 air;
uniform vec4 cores[4]; uniform vec4 spiralAt[4]; uniform vec4 spiralUp[4]; uniform vec4 path[6];
varying vec2 vOn; varying vec3 vTint; varying float vFoot;
${MIRROR}
void main() {
  float kind = floor(what.x + 0.5), seed = what.w, t = now - from.w, age = clamp(t / max(way.w, 0.001), 0.0, 1.0), glow = 0.0, size = tint.w; vec3 at = from.xyz;
  int a = int(what.y + 0.5);
  if (kind < 0.5) {
    at += way.xyz * (1.0 - exp(-1.8 * t)) / 1.8 + vec3(sin(t * 1.3 + seed * 40.0) * air.y, air.x * t, cos(t * 1.1 + seed * 30.0) * air.y) * min(t, 1.5);
    glow = (1.0 - age) * (1.0 - age) * min(1.0, t * 20.0) * (0.75 + 0.25 * sin(now * 3.0 + seed * 50.0)); size *= 1.0 - 0.5 * age;
  } else if (kind < 1.5) {
    vec4 core = cores[a]; vec3 d = from.xyz - core.xyz; float turn = age * age * 5.0, c = cos(turn), s = sin(turn), near = pow(1.0 - age, 1.3);
    at = core.xyz + vec3(d.x * c + d.z * s, d.y, d.z * c - d.x * s) * near; glow = min(1.0, t * 6.0) * smoothstep(0.0, 0.2, core.w) * step(t, way.w); size *= 0.6 + 0.6 * near;
  } else if (kind < 2.5) {
    vec4 where = spiralAt[a], up = spiralUp[a]; vec3 n = up.xyz, u = normalize(abs(n.y) > 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), n)), v = cross(n, u);
    float r = abs(where.w), out1 = fract(seed * 7.31 + now * 0.09), turn = (seed + what.z) * 6.2831853 + now * sign(where.w) * (2.6 - 1.5 * out1), wide = r * (0.35 + 0.8 * out1);
    at = where.xyz + (u * cos(turn) + v * sin(turn)) * wide + n * (fract(seed * 3.17 + now * 0.06) - 0.5) * r * 0.7; glow = up.w * sin(out1 * 3.1415927);
  } else if (kind < 3.5) {
    int i = int(what.z); vec3 on = mix(path[i].xyz, path[i + 1].xyz, fract(what.z)); float w = 0.09 + 0.06 * what.z, q = now * (1.6 + seed) + seed * 60.0;
    at = on + vec3(sin(q), sin(q * 0.7 + seed * 9.0) * 0.8, cos(q * 1.1)) * w; glow = path[0].w * (0.6 + 0.4 * sin(now * 2.0 + seed * 70.0));
  } else if (kind < 4.5) glow = (1.0 - smoothstep(0.3, 1.0, age)) * min(1.0, t * 8.0);
  else { vec4 core = cores[a]; at = core.xyz; glow = core.w; size *= 0.4 + core.w; }
  at = mirrored(at, position.z);
  float far = length(eye - at); vec2 q = position.xy; vOn = q; vFoot = kind > 3.5 && kind < 4.5 ? 1.0 : 0.0;
  // Never all that somebody sees, and gone before it is in their eye.
  size = min(size, far * 0.3); glow *= smoothstep(0.1, 0.32, far);
  if (glow <= 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTint = vec3(0.0); return; }
  if (vFoot > 0.5) {
    float a1 = what.y + position.z * 6.2831853 / max(mirror.z, 1.0), c = cos(a1), s = sin(a1); vOn.x *= what.z;
    at += vec3(q.x * c + q.y * s, 0.0, q.y * c - q.x * s) * size + vec3(0.0, 0.012, 0.0);
  } else at += (vec3(view[0][0], view[1][0], view[2][0]) * q.x + vec3(view[0][1], view[1][1], view[2][1]) * q.y) * size;
  vTint = tint.rgb * glow;
  gl_Position = viewProjection * vec4(at, 1.0);
}`
export const MOTE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vOn; varying vec3 vTint; varying float vFoot;
void main() {
  if (vFoot > 0.5) {
    // The ball of a foot, its heel, and the arch between them; the big toe's side is the inner one.
    float ball = length((vOn - vec2(-0.03, 0.42)) / vec2(0.36, 0.5)), heel = length((vOn - vec2(0.02, -0.62)) / vec2(0.26, 0.32)), arch = length((vOn - vec2(0.12, -0.16)) / vec2(0.2, 0.42));
    float shape = min(ball, min(heel, arch)); gl_FragColor = vec4(vTint * (1.0 - smoothstep(0.55, 1.0, shape)) * (0.45 + 0.55 * smoothstep(0.2, 0.8, shape)), 0.0); return;
  }
  float k = clamp(1.0 - length(vOn), 0.0, 1.0);
  gl_FragColor = vec4(vTint * k * k * (1.0 + 2.5 * k * k), 0.0);
}`

/** A strip with two edges; when: when this point was drawn, and how wide to which side. */
export const RIBBON_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec3 along; attribute vec4 tint; attribute vec2 when; attribute float copy;
uniform mat4 viewProjection; uniform vec3 eye; uniform float now; uniform float life; uniform float swell; uniform vec3 mirror; uniform vec3 air;
varying vec3 vTint; varying float vSide;
${MIRROR}
void main() {
  float t = max(0.0, now - when.x), fade = 1.0 - clamp(t / life, 0.0, 1.0);
  vec3 at = position + vec3(sin(t * 1.2 + position.y * 5.0) * air.y, air.x * t, cos(t + position.x * 5.0) * air.y) * min(t, 1.5);
  at = mirrored(at, copy); vec3 way = mirrored(vec3(mirror.x, 0.0, mirror.y) + along, copy) - vec3(mirror.x, 0.0, mirror.y);
  vec3 over = cross(way, eye - at); over /= max(length(over), 1e-5);
  at += over * when.y * (0.25 + 0.75 * fade) * (1.0 + 0.7 * swell);
  vTint = tint.rgb * tint.a * fade * smoothstep(0.12, 0.4, length(eye - at)); vSide = sign(when.y);
  gl_Position = viewProjection * vec4(at, 1.0);
}`
export const RIBBON_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vTint; varying float vSide;
void main() { float k = 1.0 - abs(vSide); gl_FragColor = vec4(vTint * (0.75 * k + 0.6 * smoothstep(0.7, 1.0, k)), 0.0); }`

/** The edges of a round lattice. position and other are an edge's two ends, end says which, and to which side; place: middle and radius. */
export const FIELD_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec3 other; attribute vec2 end; attribute vec4 place; attribute vec4 tint;
uniform mat4 viewProjection; uniform vec3 eye; uniform float now;
varying vec3 vTint; varying float vSide;
vec3 out1(vec3 d) { return place.xyz + d * place.w * (1.0 + 0.05 * sin(d.y * 7.0 + d.x * 5.0 + now * 5.0)); }
void main() {
  vec3 at = out1(position), to = out1(other), over = cross((to - at) * end.x, eye - at); over /= max(length(over), 1e-5);
  float far = length(eye - at); at += over * end.y * (0.0025 + far * 0.0013);
  vTint = tint.rgb * tint.a * smoothstep(0.25, 0.9, far); vSide = end.y;
  gl_Position = viewProjection * vec4(at, 1.0);
}`
export const FIELD_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vTint; varying float vSide;
void main() { gl_FragColor = vec4(vTint * (1.0 - abs(vSide)), 0.0); }`

/** Six-sided tiles; cell is a tile's middle, rim is 1 at its edge. The sums are tileGlow's, in motionEffects.ts. */
export const TILE_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec2 cell; attribute float rim;
uniform mat4 viewProjection; uniform vec3 base; uniform vec4 waves[4]; uniform vec4 waveTints[4]; uniform vec2 wide;
varying vec3 vTint; varying float vRim;
void main() {
  vec3 sum = vec3(0.0); vec2 mid = base.xz + cell;
  for (int i = 0; i < 4; i++) { vec4 w = waves[i]; if (w.w > 0.0) { float off = (length(mid - w.xy) - w.z) / wide.x; sum += waveTints[i].rgb * exp(-off * off) * w.w; } }
  float edge = 1.0 - smoothstep(wide.y * 0.7, wide.y, length(cell)), lit = max(sum.r, max(sum.g, sum.b));
  vTint = sum * edge; vRim = rim;
  if (lit * edge < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = viewProjection * vec4(mid.x + (position.x - cell.x), base.y + 0.014 + 0.03 * lit, mid.y + (position.z - cell.y), 1.0);
}`
export const TILE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vTint; varying float vRim;
void main() { gl_FragColor = vec4(vTint * (0.35 + 0.65 * vRim * vRim), 0.0); }`

function material(scene: Scene, name: string, vertexSource: string, fragmentSource: string, attributes: string[], uniforms: string[]) {
  const made = new ShaderMaterial('motion-' + name, scene, { vertexSource, fragmentSource }, { attributes, uniforms: ['viewProjection', ...uniforms], needAlphaBlending: true })
  made.alphaMode = Constants.ALPHA_PREMULTIPLIED; made.disableDepthWrite = true; made.backFaceCulling = false
  return made
}
export const motionMaterials = (scene: Scene) => ({
  motes: material(scene, 'motes', MOTE_VERTEX, MOTE_FRAGMENT, ['position', 'from', 'way', 'tint', 'what'], ['view', 'eye', 'now', 'mirror', 'air', 'cores', 'spiralAt', 'spiralUp', 'path']),
  ribbons: material(scene, 'ribbons', RIBBON_VERTEX, RIBBON_FRAGMENT, ['position', 'along', 'tint', 'when', 'copy'], ['eye', 'now', 'life', 'swell', 'mirror', 'air']),
  fields: material(scene, 'fields', FIELD_VERTEX, FIELD_FRAGMENT, ['position', 'other', 'end', 'place', 'tint'], ['eye', 'now']),
  tiles: material(scene, 'tiles', TILE_VERTEX, TILE_FRAGMENT, ['position', 'cell', 'rim'], ['base', 'waves', 'waveTints', 'wide']),
})
