// How the laboratory is drawn. Its light was baked in Blender, so the room costs one picture a
// surface; the one thing that changes, the color of the brew, comes from a second picture that
// holds only what the cauldron lights up. A globe is half a ball that always faces whoever
// looks, with its painting standing inside it: each eye looks past the glass at the same small
// scene from its own side. Nothing here lets light through, but for the brew's own steam.
import { ShaderMaterial, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'

/** Three hundred and more elements, one small picture each: columns, rows and the side of one. */
export const SMALL = { across: 20, down: 16, size: 128 } as const
/** Bigger ones for whatever is near: in a hand, pointed at, on the workbench. */
export const LARGE = { across: 4, down: 4, size: 512 } as const
/** The words of every place: its name along the foot, or its riddle on a slab. */
export const WORDS = { across: 18, down: 17, wide: 224, high: 160, name: 36 } as const

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`
/** What the brew and the finds do to everything: `life` goes from the first four globes to all of them. */
const LIGHT = `
uniform vec4 brew; uniform float life; uniform float flick;
vec3 lit(vec3 c, float glow) {
  float grey = dot(c, vec3(0.3, 0.5, 0.2));
  c = mix(vec3(grey), c, 0.9 + life * 0.25) * (0.94 + life * 0.22) * flick;
  return 1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(vec3(1.0), brew.rgb * glow * brew.a));
}`
const HEAD = `precision highp float;
#include<instancesDeclaration>
uniform mat4 viewProjection;`

const ROOM = { vertex: `${HEAD}
attribute vec3 position; attribute vec2 uv; varying vec2 vUV;
void main() {
  #include<instancesVertex>
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0); vUV = uv;
}`, fragment: `precision highp float;
varying vec2 vUV; uniform sampler2D bake; uniform sampler2D glows; uniform vec3 which;
${LIGHT}
void main() { gl_FragColor = vec4(lit(texture2D(bake, vUV).rgb, dot(texture2D(glows, vUV).rgb, which) * 2.0), 1.0); }` }

/** Wood, brass and stone that move or come in many: lit by the candles above and the pot in the middle. */
const SOLID = { vertex: `${HEAD}
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 state; attribute vec4 tint;
uniform vec3 home; varying vec3 vN; varying vec4 vC; varying vec3 vP; varying float vGlow;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0); gl_Position = viewProjection * at;
  vN = mat3(finalWorld) * normal; vC = vec4(mix(color.rgb, tint.rgb * dot(color.rgb, vec3(1.65, 1.15, 0.5)), tint.a * (1.0 - step(0.9, color.a))), color.a); vP = at.xyz - home; vGlow = state.y;
}`, fragment: `precision highp float;
varying vec3 vN; varying vec4 vC; varying vec3 vP; varying float vGlow; uniform vec3 eye; uniform vec3 home;
${LIGHT}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - home - vP), lamp = normalize(vec3(0.0, 2.7, 0.0) - vP), pot = vec3(0.0, 0.9, 0.0) - vP;
  float top = max(0.0, dot(n, lamp)), sky = 0.5 + 0.5 * n.y, near = 1.0 / (0.6 + dot(pot, pot));
  // Color alpha is how much of it is metal.
  float shine = pow(max(0.0, dot(n, normalize(lamp + v))), mix(18.0, 46.0, vC.a)), edge = pow(1.0 - max(0.0, dot(n, v)), 3.0);
  vec3 c = vC.rgb * (0.30 + 0.24 * sky + 0.75 * top) + mix(vec3(0.16, 0.12, 0.09), vC.rgb * 1.5, vC.a) * (shine + edge * 0.35 * vC.a);
  c += vec3(1.0, 0.78, 0.4) * vGlow * (0.10 + 0.5 * edge);
  gl_FragColor = vec4(lit(c, max(0.0, dot(n, normalize(pot))) * near * 0.35), 1.0);
}` }

const GLOBE = { vertex: `${HEAD}
attribute vec3 position; attribute vec4 pick; attribute vec4 state; attribute vec4 tint;
uniform vec3 eye;
varying vec3 vAt; varying vec2 vDisc; varying vec3 vN;
varying vec3 vC; varying vec3 vR; varying vec3 vU; varying vec3 vF; varying vec4 vPick; varying vec4 vState; varying vec4 vTint; varying float vTurn;
void main() {
  #include<instancesVertex>
  // position: x and y go round the edge, z is how far out from the middle of the half ball.
  vec3 mid = (finalWorld * vec4(0.0, ${(0.135).toFixed(3)}, 0.0, 1.0)).xyz, up = mat3(finalWorld) * vec3(0.0, 1.0, 0.0), ahead = mat3(finalWorld) * vec3(0.0, 0.0, 1.0);
  float size = length(up), r = 0.066 * size; up /= max(size, 1e-4); ahead /= max(size, 1e-4);
  vec3 to = eye - mid; float far = length(to); to /= far;
  // The painting keeps the globe's own up. Seen from above, up is away from its front.
  float over = dot(up, to); vec3 u = up - ahead * over; u -= to * dot(u, to); u = normalize(u); vec3 side = cross(u, to);
  float edge = acos(clamp(r / far, 0.0, 0.95)), a = position.z * edge; vec2 round_ = position.xy;
  vec3 n = to * cos(a) + (side * round_.x + u * round_.y) * sin(a);
  vAt = mid + n * r; gl_Position = viewProjection * vec4(vAt, 1.0);
  vN = n; vDisc = round_ * sin(a) / sin(edge); vC = mid; vR = side / r; vU = u / r; vF = to; vPick = pick; vState = state; vTint = tint; vTurn = dot(ahead, side);
}`, fragment: `precision highp float;
varying vec3 vAt; varying vec2 vDisc; varying vec3 vN;
varying vec3 vC; varying vec3 vR; varying vec3 vU; varying vec3 vF; varying vec4 vPick; varying vec4 vState; varying vec4 vTint; varying float vTurn;
uniform vec3 eye; uniform float time; uniform sampler2D small_; uniform sampler2D large; uniform float calm;
${NOISE}${LIGHT}
void main() {
  vec3 d = normalize(vAt - eye), n = normalize(vN); float rr = min(1.0, dot(vDisc, vDisc)), rim = pow(rr, 2.6);
  // Where this eye's look meets the painting, which stands a little behind the middle.
  vec3 back = vC - vF * 0.012; float t = dot(back - eye, vF) / dot(d, vF); vec3 on = eye + d * t - back;
  vec2 p = vec2(dot(on, vR), dot(on, vU)); p *= 0.90 + 0.10 * rr; p.x -= vTurn * 0.05;
  // Shaken, it swims for a moment.
  float stir = vState.z; if (stir > 0.01) { float s = stir * 1.6 * exp(-dot(p, p) * 1.5) * sin(time * 7.0); p = mat2(cos(s), sin(s), -sin(s), cos(s)) * p + 0.04 * stir * vec2(sin(p.y * 9.0 + time * 11.0), cos(p.x * 8.0 - time * 9.0)); }
  vec2 uv = clamp(p * 0.5 + 0.5, 0.012, 0.988); uv.y = 1.0 - uv.y; uv = vPick.xy + uv * vPick.zw;
  vec3 c = vState.w > 0.5 ? texture2D(large, uv).rgb : texture2D(small_, uv).rgb;
  // A new one clears out of the colored mist it is made of.
  float clear = smoothstep(0.35, 1.0, vState.x); if (clear < 1.0) { float m = noise(p * 2.6 + vec2(time * 0.7, -time)) * 0.6 + noise(p * 6.0 - time) * 0.4; c = mix(vTint.rgb * (0.45 + m), c, smoothstep(0.0, 0.25, clear * 1.25 - m)); }
  if (stir > 0.01) { vec2 g = p * 7.0 + vec2(sin(time * 2.0) * 0.6, time * 1.5 * (0.4 + stir)); vec2 cell = floor(g); float h = hash(cell); vec2 o = fract(g) - 0.5 - 0.3 * vec2(sin(h * 40.0 + time * 4.0), cos(h * 60.0 + time * 3.0)); c += vec3(1.0, 0.93, 0.75) * smoothstep(0.16, 0.05, length(o)) * step(0.55, h) * min(1.0, stir * 1.6); }
  // Thick glass at the edge, darker and in the globe's own color.
  c *= 1.0 - 0.42 * rim; c = lit(c * 1.12, 0.06); c += vTint.rgb * (0.10 + 0.5 * vState.y) * rim;
  vec3 m = reflect(d, n);
  // What it mirrors: the window at one end of the room, candles over it, the pot from below.
  vec2 w = m.xy / max(0.05, m.z); float pane = smoothstep(0.34, 0.28, abs(w.x)) * smoothstep(0.66, 0.6, abs(w.y - 0.42)) * step(0.0, m.z) * (0.55 + 0.45 * smoothstep(0.02, 0.05, abs(w.x)));
  c += vec3(0.42, 0.55, 0.78) * pane * 0.42;
  vec2 k = m.xz / max(0.08, m.y) - vec2(0.12, -0.1); c += vec3(1.0, 0.76, 0.42) * smoothstep(0.17, 0.05, length(k)) * step(0.0, m.y) * 0.85 * flick;
  c += vec3(0.95, 0.86, 0.72) * pow(rr, 9.0) * (0.22 + 0.55 * vState.y); c += vec3(1.0, 0.8, 0.45) * vState.y * 0.12;
  gl_FragColor = vec4(c, 1.0);
}` }

/** Brass name plates, slabs with a riddle cut into them, and the signs over the shelves. */
const PLATE = { vertex: `${HEAD}
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 pick; attribute vec4 state;
uniform vec3 home; varying vec2 vUV; varying vec2 vOn; varying vec3 vN; varying vec3 vP; varying vec4 vState;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0); gl_Position = viewProjection * at;
  vUV = pick.xy + uv * pick.zw; vOn = uv; vN = normalize(mat3(finalWorld) * normal); vP = at.xyz - home; vState = state;
}`, fragment: `precision highp float;
varying vec2 vUV; varying vec2 vOn; varying vec3 vN; varying vec3 vP; varying vec4 vState;
uniform sampler2D words; uniform vec3 eye; uniform vec3 home;
${NOISE}${LIGHT}
void main() {
  // state: 1 when it is stone, how much it is pointed at, stronger contrast, 1 when it has words at all.
  float ink = texture2D(words, vUV).r * vState.w; vec3 v = normalize(eye - home - vP), lamp = normalize(vec3(0.0, 2.7, 0.0) - vP);
  float light = 0.62 + 0.5 * max(0.0, dot(vN, lamp)), shine = pow(max(0.0, dot(vN, normalize(lamp + v))), 20.0);
  float grain = vState.x > 0.5 ? noise(vP.xy * 90.0 + vP.z * 70.0) * 0.6 + noise(vP.xy * 24.0 + vP.z * 31.0) * 0.4 : 0.5;
  vec2 rim2 = smoothstep(vec2(0.0), vec2(0.03, 0.05), min(vOn, 1.0 - vOn)); float rim = rim2.x * rim2.y;
  vec3 stone = vec3(0.145, 0.125, 0.155) * (0.7 + 0.6 * grain) * (0.75 + 0.25 * rim), brass = vec3(0.55, 0.37, 0.145) * (0.55 + 0.45 * rim);
  vec3 ground = mix(brass * light + vec3(0.5, 0.36, 0.16) * shine, stone * light + vec3(0.10) * shine, vState.x), cut = mix(vec3(0.09, 0.045, 0.02), vec3(0.93, 0.83, 0.62), vState.x);
  if (vState.z > 0.5) { ground = vec3(0.02, 0.015, 0.02); cut = vec3(1.0, 0.96, 0.82); }
  ground += vec3(1.0, 0.72, 0.32) * vState.y * 0.14;
  gl_FragColor = vec4(mix(lit(ground, 0.05), cut * (0.92 + 0.3 * vState.y), ink), 1.0);
}` }

/** A picture as it is: the open book, the words in the air, the window. */
const PAGE = { vertex: `${HEAD}
attribute vec3 position; attribute vec2 uv; varying vec2 vUV;
void main() {
  #include<instancesVertex>
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0); vUV = uv;
}`, fragment: `precision highp float;
varying vec2 vUV; uniform sampler2D page; uniform vec4 how;
void main() { vec4 c = texture2D(page, vUV); if (c.a * how.a < 0.01) discard; gl_FragColor = vec4(c.rgb * how.rgb, c.a * how.a); }` }

/** The brew. `heat` is how near two of them are to an answer, `ring` how long ago something fell in. */
const BREW = { vertex: `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform float time; uniform vec4 ring; uniform float heat; varying vec2 vP;
void main() {
  vP = position.xz; float r = length(position.xz), d = length(position.xz - ring.xy), k = exp(-ring.z * 1.6) * smoothstep(0.37, 0.3, r);
  float y = 0.012 * sin(d * 38.0 - ring.z * 14.0) * k * exp(-d * 3.0) + 0.004 * sin(position.x * 21.0 + time * 2.3) * sin(position.z * 19.0 - time * 1.9) * (1.0 + heat * 3.0);
  y -= heat * 0.05 * exp(-r * r * 50.0);
  gl_Position = viewProjection * world * vec4(position.x, y, position.z, 1.0);
}`, fragment: `precision highp float;
varying vec2 vP; uniform float time; uniform vec3 bright; uniform vec3 deep; uniform float heat; uniform vec4 ring;
${NOISE}
void main() {
  float r = length(vP) / 0.37, s = (1.0 - r) * (2.2 + heat * 7.0) + time * (0.22 + heat * 2.6); vec2 p = mat2(cos(s), sin(s), -sin(s), cos(s)) * vP * 9.0;
  float m = noise(p + time * 0.16) * 0.62 + noise(p * 2.3 - time * 0.3) * 0.38, vein = smoothstep(0.10, 0.0, abs(m - 0.5));
  vec3 c = mix(deep, bright, smoothstep(0.30, 0.78, m)) + bright * vein * (0.30 + heat * 0.8);
  vec2 g = vP * 16.0; vec2 id = floor(g); float h = hash(id), life = fract(time * (0.35 + heat * 1.4 + h * 0.3) + h * 7.0); float b = length(fract(g) - 0.5 - 0.22 * vec2(h - 0.5, hash(id + 3.0) - 0.5)), size = 0.30 * sqrt(life) * step(0.62 - heat * 0.35, h);
  float shell = smoothstep(size, size - 0.05, b) * step(0.02, size); c += bright * shell * (0.22 + 0.7 * smoothstep(size - 0.10, size - 0.01, b)) * (1.0 - smoothstep(0.85, 1.0, life)); c += vec3(0.9) * smoothstep(0.05, 0.0, length(fract(g) - 0.5 + vec2(size * 0.3, -size * 0.3))) * shell * 0.5;
  float d = length(vP - ring.xy); c += bright * smoothstep(0.03, 0.0, abs(d - ring.z * 0.42)) * exp(-ring.z * 2.2) * 1.2;
  c += (bright * 0.8 + 0.2) * heat * smoothstep(0.6, 0.0, r); c *= 1.0 - 0.45 * smoothstep(0.82, 1.0, r); gl_FragColor = vec4(c * 1.1, 1.0);
}` }

/** Flames, steam and sparks: small soft squares that face the eye. dab: size, kind (0 flame, 1 steam, 2 spark), its own number, how much of it there is. */
const DAB = { vertex: `${HEAD}
attribute vec3 position; attribute vec4 dab; attribute vec4 tint; uniform vec3 eye; uniform float time; varying vec2 vP; varying vec4 vDab; varying vec4 vTint;
void main() {
  #include<instancesVertex>
  vec3 mid = finalWorld[3].xyz, to = normalize(eye - mid), side = normalize(cross(vec3(0.0, 1.0, 0.0), to)), up = dab.y < 0.5 ? vec3(0.0, 1.0, 0.0) : cross(to, side);
  vP = position.xy * 2.0; vDab = dab; vTint = tint; vec2 p = position.xy * dab.x; if (dab.y < 0.5) { p.y = (position.y + 0.42) * dab.x * 2.0; p.x += sin(time * 7.0 + dab.z * 9.0) * 0.12 * dab.x * (position.y + 0.5); }
  gl_Position = viewProjection * vec4(mid + side * p.x + up * p.y, 1.0);
}`, fragment: `precision highp float;
varying vec2 vP; varying vec4 vDab; varying vec4 vTint; uniform float time;
${NOISE}
void main() {
  float a; vec3 c = vTint.rgb;
  if (vDab.y < 0.5) { float y = vP.y * 0.5 + 0.5, w = 0.42 * sqrt(max(0.0, y + 0.04)) * (1.0 - y) * 2.0; a = smoothstep(w, w * 0.35, abs(vP.x)) * smoothstep(0.0, 0.1, y); c = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.93, 0.68), smoothstep(0.75, 0.15, y)); float r = length(vP * vec2(1.0, 0.8)); a = min(1.0, a + 0.22 * exp(-r * r * 4.0)); }
  else { float r = length(vP); a = vDab.y < 1.5 ? smoothstep(1.0, 0.0, r) * (0.35 + 0.65 * noise(vP * 1.7 + vec2(vDab.z, vDab.z * 0.7 - time * 0.4))) : exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r) + 0.5 * smoothstep(0.08, 0.0, min(abs(vP.x), abs(vP.y))) * smoothstep(0.9, 0.0, r); }
  gl_FragColor = vec4(c, a * vDab.w);
}` }

const SHARED = ['world', 'viewProjection', 'eye', 'home', 'time', 'brew', 'life', 'flick', 'calm']
export type Look = 'room' | 'solid' | 'globe' | 'plate' | 'page' | 'brew' | 'dab'
const CODE = { room: ROOM, solid: SOLID, globe: GLOBE, plate: PLATE, page: PAGE, brew: BREW, dab: DAB }
const HAS: Record<Look, { attributes: string[]; uniforms?: string[]; samplers?: string[]; blend?: boolean }> = {
  room: { attributes: ['position', 'uv'], uniforms: ['which'], samplers: ['bake', 'glows'] },
  solid: { attributes: ['position', 'normal', 'color', 'state', 'tint'] },
  globe: { attributes: ['position', 'pick', 'state', 'tint'], samplers: ['small_', 'large'] },
  plate: { attributes: ['position', 'normal', 'uv', 'pick', 'state'], samplers: ['words'] },
  page: { attributes: ['position', 'uv'], uniforms: ['how'], samplers: ['page'], blend: true },
  brew: { attributes: ['position'], uniforms: ['bright', 'deep', 'heat', 'ring'] },
  dab: { attributes: ['position', 'dab', 'tint'], blend: true },
}

/** Every material of the room, told the same things once a frame, and each eye where it is. */
export class LabLooks {
  private readonly made: ShaderMaterial[] = []
  private readonly scene: Scene; private readonly home: Vector3
  constructor(scene: Scene, home: Vector3) { this.scene = scene; this.home = home }
  make(look: Look, name: string, solid = false): ShaderMaterial {
    const has = HAS[look], code = CODE[look], m = new ShaderMaterial('alchemy-lab-' + name, this.scene, { vertexSource: code.vertex, fragmentSource: code.fragment }, { attributes: has.attributes, uniforms: [...SHARED, ...has.uniforms ?? []], samplers: has.samplers ?? [], needAlphaBlending: !!has.blend && !solid })
    m.setVector3('eye', Vector3.Zero()); m.setVector3('home', this.home); m.setFloat('time', 0); m.setVector4('brew', { x: 0.4, y: 0.8, z: 0.3, w: 1 } as never); m.setFloat('life', 0); m.setFloat('flick', 1); m.setFloat('calm', 0)
    // Its own place for each eye, so that a painting stands inside the glass.
    m.onBindObservable.add(() => { const eye = this.scene.activeCamera?.globalPosition; if (eye) m.getEffect()?.setVector3('eye', eye) })
    if (has.blend && !solid) m.disableDepthWrite = true; if (look === 'dab') m.backFaceCulling = false
    this.made.push(m); return m
  }
  tell(time: number, brew: readonly [number, number, number, number], life: number, flick: number) { for (const m of this.made) { m.setFloat('time', time); m.setVector4('brew', { x: brew[0], y: brew[1], z: brew[2], w: brew[3] } as never); m.setFloat('life', life); m.setFloat('flick', flick) } }
  dispose() { for (const m of this.made) m.dispose() }
}
