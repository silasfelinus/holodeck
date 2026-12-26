// How the Dream Theatre is drawn (Conductor resonance-worlds t-021). It is always the same
// quarter of an hour after sunset: the last of it lies behind the stage, the clouds have kept
// some, and everything else has the chandelier, the footlights and the film. One way of
// lighting for everything solid; what differs is only how each kind moves (`MOVES`).
import { Constants, RawTexture, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core'
import type { DynamicTexture, Scene } from '@babylonjs/core'
import { HOOPS } from '../../../packages/dream-theatre/hearing.ts'
import type { DreamHearing } from '../../../packages/dream-theatre/hearing.ts'
import { CURTAIN, HORNS, ORRERY, PLANETS, PROJECTOR, STAGE } from '../../../packages/dream-theatre/plan.ts'
import type { Vec3 } from '../../../packages/dream-theatre/plan.ts'
import { RUNNER } from '../../../packages/dream-theatre/playShapes.ts'
import type { DreamPlay } from '../../../packages/dream-theatre/play.ts'
import { HANDFULS, HANDFUL_LIFE, planetTurn } from '../../../packages/dream-theatre/play.ts'
import { noteColor } from '../../../packages/resonance/color.ts'
import type { Palette } from '../../../packages/resonance/color.ts'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

const f = (v: number) => v.toFixed(4), v3 = (v: readonly number[]) => `vec3(${v.map(f).join(', ')})`

const EVENING = `
uniform vec3 eye; uniform float time; uniform sampler2D billow;
// The colour of the song, with no light of its own.
uniform vec3 tide;
// How far the night has come on for the music, and how its rim glows.
uniform float dusk; uniform float rim;
const vec3 AFTERGLOW = vec3(0.0, 0.1240, 0.9923);
vec3 evening(vec3 d) {
  float up = d.y, ahead = d.z / max(0.001, length(d.xz)) * 0.5 + 0.5; ahead *= ahead;
  // Gold to rose to violet to night, and all of it cooler with one's back to the stage.
  vec3 low = mix(vec3(0.440, 0.290, 0.520), vec3(1.000, 0.640, 0.400), ahead), mid = mix(vec3(0.300, 0.200, 0.440), vec3(0.830, 0.360, 0.450), ahead);
  vec3 c = mix(low, mid, smoothstep(-0.03, 0.15, up));
  c = mix(c, mix(vec3(0.185, 0.130, 0.350), vec3(0.370, 0.185, 0.440), ahead), smoothstep(0.10, 0.36, up));
  c = mix(c, vec3(0.070, 0.056, 0.200), smoothstep(0.28, 0.86, up));
  // Night comes on from overhead; the last of the day draws in to a band behind the stage.
  vec3 night = mix(vec3(0.250, 0.110, 0.330), vec3(0.030, 0.026, 0.120), smoothstep(-0.02, 0.50, up)) + vec3(0.52, 0.17, 0.16) * exp(-abs(up - 0.01) * 11.0) * (0.12 + 0.88 * ahead * ahead);
  c = mix(c, night, dusk * 0.92) + vec3(0.24, 0.07, 0.17) * rim * exp(-abs(up) * 7.0);
  return max(vec3(0.0), c + tide * dot(c, vec3(0.2126, 0.7152, 0.0722)) * 1.1);
}
vec3 hazed(vec3 colour, vec3 p, float thick) { vec3 way = p - eye; float far = length(way); way /= max(far, 0.001); way.y = max(way.y, 0.0) * 0.6; return mix(colour, evening(normalize(way)), 1.0 - exp(-far * far * thick)); }`
const SHARED = ['world', 'viewProjection', 'home', 'eye', 'time', 'tide', 'dusk', 'rim', ...SHOW_UNIFORMS]
const TWELVE = `uniform vec3 noteTones[12]; uniform float notes[12];`

// ----- everything solid -----
/** What `own` does to a corner: \`p\` may move, \`vLit\` is its own light, \`vIn\` light that falls on it from close by. */
const MOVES = {
  still: `if (own.x > -0.5) { int which = int(own.x + 0.5); vLit = mix(burning(color.rgb, 0.45 * house), noteTones[which], min(1.0, notes[which] * 1.3)); }
    else if (own.x < -3.5) vLit = color.rgb * (0.16 + 1.1 * film);
    else if (own.x < -2.5) vLit = color.rgb * (0.55 + 0.45 * valves);
    else if (own.x < -1.5) { vec3 m = own.y < 0.5 ? ${v3(HORNS[0]!.mouth)} : ${v3(HORNS[1]!.mouth)}; p = m + (p - m) * (1.0 + 0.13 * horn * smoothstep(1.7, 0.5, length(p - m))); }`,
  arch: `p += vec3(own.xy * apart * 1.7, -0.9 * apart * abs(own.x)) + vec3(0.0, 0.05 * sin(time * 0.5 + own.x * 5.0 + own.y * 3.0), 0.0);
    if (own.z > 9.5) { float k = 0.5 + 0.5 * sin((own.z - 10.0) * 0.5236 - run * 6.2832); vLit = burning(color.rgb, 0.45 - 0.30 * bulbs + bulbs * k * k * k); }`,
  flat: `p.x += own.x * sin(shiftTurn * 6.2832 + own.y) * (0.30 + 1.05 * shift); p.y += 0.10 * sin(time * 0.31 + own.y * 2.0) + 0.55 * swell * sin(time * 0.9 + own.y);
    if (own.z > 9.5) { float k = 0.5 + 0.5 * sin((own.z - 10.0) * 0.6 - run * 6.2832); vLit = burning(color.rgb, 0.45 - 0.30 * bulbs + bulbs * k * k * k); } vIn = vec3(0.22, 0.13, 0.12);`,
  box: `p.y += 0.16 * sin(time * 0.42 + own.x * 2.1) + 0.75 * swell * sin(time * 1.15 + own.x * 1.7);
    { float mine = abs(step(2.5, own.x) - side) < 0.5 ? 1.0 : 0.35, burns = house * 0.55 + 0.75 * lamp_ * mine; vLit = burning(color.rgb, burns); if (own.y > 0.5) vIn = vec3(1.10, 0.66, 0.40) * (0.35 + burns);
      float cheer = min(1.0, cheers[int(own.x + 0.5)] + 0.35 * lamp_ * mine); burns += cheer * 0.5; if (own.y > 2.5) { p.y += (0.03 + 0.30 * cheer) * abs(sin(time * (2.0 + 7.0 * step(0.05, cheer)) + own.z * 1.7 + own.x * 0.9)); vLit = color.rgb * (0.7 + 0.5 * cheer); } }`,
  orrery: `if (own.x > -0.5) { int which = int(own.x + 0.5); float a = turns[which], s = sin(a), c = cos(a); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); vec3 to = normalize(vec3(-p.x, -p.y, -p.z)); vIn = vec3(1.5, 1.05, 0.66) * house * max(0.0, dot(n, to)); vLit = color.rgb * (0.30 + 0.85 * worlds + 1.2 * asked[which]); }
    else vLit = color.rgb * (own.y > 0.5 ? 0.42 + 0.60 * house : 1.0); vIn += vec3(0.30, 0.20, 0.13) * house;`,
  star: `{ float glint = pow(0.5 + 0.5 * sin(time * (1.1 + 0.05 * own.x) + own.x * 7.0), 6.0), keeps = own.z < share ? 1.0 : 0.0; if (own.y < 0.5) { p.x += 0.10 * sin(time * 0.5 + own.x); vLit = color.rgb * (0.42 + glint * (0.45 + 1.1 * spark)); vIn = vec3(0.28, 0.20, 0.16); } p = mix(vec3(0.0, -60.0, 0.0), p, keeps); }`,
  crane: `{ float i = own.x, f = mod(i, 3.0), k = floor(i / 3.0), rank = ceil(k * 0.5), arm = mod(k, 2.0) * 2.0 - 1.0, t = time * 0.052 + f * 2.0944 - rank * 0.034;
    float away = asked[int(f + 0.5)]; float r = arm * rank * (0.62 + 1.1 * away) + 1.3 * sin(time * 0.21 + f * 2.0); vec3 c = vec3(sin(t) * (14.4 + r), 4.2 + 5.6 * high + 1.1 * sin(t * 4.0 + f * 1.7) + 0.22 * sin(time * 1.3 + i) + away * 1.6 * sin(i * 2.4), 1.9 + cos(t) * (15.0 + r)), go = normalize(vec3(cos(t) * 14.4, 1.1 * 4.0 * cos(t * 4.0 + f * 1.7) * 0.35, -sin(t) * 15.0));
    float beat = sin(time * (3.6 + 0.5 * f) + i * 1.7) * (0.35 + 0.45 * sure + 0.5 * away) + 0.18, w = own.y; p = vec3(p.x * (1.0 - 0.22 * w * abs(beat)), p.y + w * beat, p.z) * 1.25; n = normalize(vec3(-sign(position.x) * w * beat * 1.4, 1.0, 0.0));
    vec3 across = normalize(vec3(go.z, 0.0, -go.x)), over = cross(go, across); p = c + across * p.x + over * p.y + go * p.z; n = across * n.x + over * n.y + go * n.z; vLit = color.rgb * (0.55 + 0.55 * sure); if (own.z > share) p = vec3(0.0, -60.0, 0.0); }`,
  ship: `vLit = color.rgb * (own.x > 0.5 ? 0.45 + 0.6 * lamps : 0.75); vIn = vec3(0.35, 0.22, 0.18);`,
  turns: `{ float a = own.x < 0.5 ? reels.x : own.x < 1.5 ? reels.x * 1.13 + 1.0 : own.x < 2.5 ? reels.y : reels.z, s = sin(a), c = cos(a); vec2 q = p.xy - own.yz; p.xy = own.yz + vec2(q.x * c + q.y * s, q.y * c - q.x * s); }`,
  // What came with the Toy Orchestra (packages/dream-theatre/playShapes.ts).
  band: `{ int i = int(own.x + 0.5); vec4 pose = poses[i], stand = stands[i]; float lift = 0.0;
      if (own.y > -0.5) { int j = i * 4 + int(own.y + 0.5); vec4 k = joints[j]; vec3 q = p - k.xyz; float a = k.w, s = sin(a), c = cos(a);
        if (own.z < 0.5) { q.yz = vec2(q.y * c - q.z * s, q.y * s + q.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
        else if (own.z < 1.5) { q.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
        else if (own.z < 2.5) { q.xz = vec2(q.x * c + q.z * s, q.z * c - q.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); }
        else if (own.z < 3.5) { q *= color.a > 0.9 ? 0.6 + 0.75 * a : 1.0 + 0.13 * a; lift = a; if (color.a > 0.9 && a < 0.04) q = vec3(0.0, -60.0, 0.0); }
        else q.x *= a;
        p = k.xyz + q; }
      if (p.y > 0.004) { float s = sin(pose.y), c = cos(pose.y); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); if (p.y > 0.34) { s = sin(pose.z); c = cos(pose.z); vec2 q = vec2(p.y - 0.34, p.z); p.yz = vec2(0.34 + q.x * c - q.y * s, q.x * s + q.y * c); } p.y += pose.x; }
      float s = sin(stand.w), c = cos(stand.w); p = stand.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
      vIn = vec3(0.95, 0.70, 0.46) * (0.28 + pose.w); vLit = color.rgb * (0.55 + 0.45 * pose.w + 0.8 * lift); }`,
  string: `if (own.y > 0.5) { float glint = pow(0.5 + 0.5 * sin(time * 1.3 + own.z * 40.0), 5.0); vLit = color.rgb * (0.30 + 0.35 * glint * house + 1.5 * spark * (0.35 + glint)); vIn = vec3(0.5, 0.4, 0.3) * house; }
    else if (own.x > -0.5) { int which = int(own.x + 0.5); float on = min(1.0, notes[which] * 1.5), wave = 0.5 + 0.5 * sin(own.z * 12.0 - time * 5.0); vLit = mix(burning(color.rgb, 0.34 + 0.40 * house), noteTones[which] * (0.72 + 0.28 * wave) + 0.12, on); }`,
  town: `if (own.x > -0.5) { float level = octaves[int(own.x + 0.5)], on = smoothstep(own.y - 0.10, own.y + 0.04, level * 1.12), home_ = own.z < 0.24 ? 0.62 + 0.1 * sin(time * 0.7 + own.z * 90.0) : 0.0; vLit = mix(vec3(0.15, 0.10, 0.26), mix(vec3(1.0, 0.80, 0.34), vec3(1.0, 0.56, 0.16), own.y), max(on, home_)); } else vIn = vec3(0.16, 0.11, 0.20); p.y += 0.10 * sin(time * 0.31 + p.x * 0.2) + 0.45 * swell * sin(time * 0.9 + p.x * 0.11);`,
  whale: `{ float u = own.x, wave = sin(time * 1.15 - u * 3.4); p.y += 0.34 * u * u * wave; if (own.z > 0.5 && own.z < 1.5) { float out_ = max(0.0, abs(p.x) - 0.9); p.y += out_ * 0.34 * sin(time * 0.95); p.z -= out_ * 0.16 * cos(time * 0.95); } if (own.z > 1.5) p.y += 0.24 * (abs(p.x) + 0.6) * cos(time * 1.15 - 3.4);
      vIn = vec3(0.34, 0.26, 0.26) + vec3(0.7, 0.5, 0.35) * asked[0]; vLit = color.rgb * (0.80 + 0.5 * asked[0]); if (own.y > -0.5) { int which = int(own.y + 0.5); vLit = mix(burning(color.rgb, 0.30), noteTones[which] * 1.05, min(1.0, notes[which] * 1.6 + asked[0])); } }`,
  lever: `{ int i = int(own.x + 0.5); float down = asked[i], a = 0.42 - 0.98 * down, s = sin(a), c = cos(a); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); vec4 stand = stands[i]; s = sin(stand.w); c = cos(stand.w); p = stand.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); vLit = color.rgb * (0.62 + 0.45 * down); vIn = vec3(0.3); }`,
} as const
export type Moves = keyof typeof MOVES
const MOVE_UNIFORMS = ['noteTones', 'notes', 'horn', 'valves', 'film', 'house', 'apart', 'run', 'bulbs', 'shift', 'shiftTurn', 'swell', 'side', 'lamp_', 'turns', 'worlds', 'spark', 'share', 'high', 'sure', 'lamps', 'reels', 'open', 'footTone', 'foot', 'glow', 'asked', 'cheers']
/** Lists that only one kind has, and how long they are. */
const LISTS: Partial<Record<Moves, Record<string, number>>> = { band: { poses: 7, stands: 7, joints: 28 }, lever: { stands: 5 } }
const SOLID_VERTEX = (moves: string, more = '') => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 own;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time;
uniform float horn, valves, film, house, apart, run, bulbs, shift, shiftTurn, swell, side, lamp_, worlds, spark, share, high, sure, lamps, open; uniform float turns[6]; uniform vec3 reels;
// asked: what somebody has just touched, for whatever this one draws.
uniform float asked[6]; uniform float cheers[6]; ${more}
${TWELVE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vIn; varying float vShine;
/** A small lamp turned down goes amber before it goes dark. */
vec3 burning(vec3 colour, float k) { return colour * mix(vec3(0.86, 0.46, 0.20), vec3(1.0), clamp(k, 0.0, 1.0)); }
void main() {
  vec3 p = position, n = normal; vC = color; vShine = own.w; vIn = vec3(0.0); vLit = burning(color.rgb, house) * (0.70 + 0.30 * house);
  ${moves}
  // Brighter than bright keeps its colour.
  vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.97);
  vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; vN = normalize(mat3(world) * n); gl_Position = viewProjection * at;
}`
/** For many of one kind: `tint`, a colour and a note; `mood`, a second colour and how lit, or for what grows what turns it. */
const GROWS = {
  rose: `{ int which = int(tint.a + 0.5); float on = min(1.0, notes[which] * 1.4), open = 0.34 + 0.20 * house + 0.62 * on; p.xz *= mix(1.0, mix(0.50, 1.22, open), own.x); p.y += own.x * (1.0 - open) * 0.62; vC.rgb *= tint.rgb; vC.a = 0.16 + 0.55 * on; vLit = mix(vC.rgb, noteTones[which], 0.55 * on) * (0.62 + 0.55 * on); vIn = vec3(0.20, 0.14, 0.12); }`,
  sprig: `{ p.x += p.y * 0.10 * sin(time * 0.9 + tint.a * 3.0 + p.y * 2.0) * (1.0 + 2.0 * swell); vC.rgb *= tint.rgb * (0.70 + 0.45 * p.y); vLit = vC.rgb; vIn = vec3(0.10, 0.10, 0.08); }`,
  airship: `{ int which = int(tint.a + 0.5); float on = min(1.0, notes[which] * 1.3 + mood.a); if (own.x < 0.5) { vC.rgb *= mod(own.y, 2.0) < 0.5 ? tint.rgb : mood.rgb; float low = smoothstep(5.0, 1.4, p.y); vC.a = 0.14 + 0.66 * on * (0.45 + 0.55 * low); vLit = mix(vC.rgb, noteTones[which], 0.25 * on) * (0.55 + 0.75 * on * (0.5 + low)); }
      else if (own.x > 1.5) { p.xz *= 0.8 + 1.3 * on; p.y = 0.75 + (p.y - 0.75) * (0.5 + 2.2 * on + 0.2 * sin(time * 17.0 + tint.a)); vLit = color.rgb; } vIn = vec3(0.30, 0.20, 0.22) + vec3(0.8, 0.5, 0.25) * on * (own.x > 0.5 ? 1.0 : 0.0); }`,
} as const
export type Grows = keyof typeof GROWS
const GROW_VERTEX = (moves: string) => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 own; attribute vec4 tint; attribute vec4 mood;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float house; uniform float swell;
${TWELVE}
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vIn; varying float vShine;
void main() {
  #include<instancesVertex>
  vec3 p = position, n = normal; vC = color; vShine = own.w; vIn = vec3(0.0); vLit = color.rgb;
  ${moves}
  vLit /= max(1.0, max(vLit.r, max(vLit.g, vLit.b)) * 0.97);
  vec4 at = finalWorld * vec4(p, 1.0); vP = at.xyz - home; vN = normalize(mat3(finalWorld) * n); gl_Position = viewProjection * at;
}`
/** The curtain works out its own folds, corner by corner for its shape and pixel by pixel for its light. */
const FOLDS = 15
const CURTAIN_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 own;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float open; uniform float swell; uniform float horn;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vIn; varying float vShine; varying vec4 vFold;
void main() {
  float u = own.x, v = own.y, s = own.z, o = open * open * (3.0 - 2.0 * open), tied = exp(-pow((v - 0.30) / 0.26, 2.0));
  float inner = o * ${f(CURTAIN.half)} * (0.78 + 0.10 * tied + 0.02 * sin(time * 0.35 + s)), wide = ${f(CURTAIN.half)} - inner, x = inner + u * wide;
  float phase = u * ${(FOLDS * Math.PI * 2).toFixed(3)} + horn * 0.9 * sin(time * 2.1 + v * 3.0) + 0.35 * sin(time * 0.6 + v * 2.0 + s), deep = 0.16 + 0.26 * o;
  vec3 p = vec3(s * x, position.y + (1.0 - v) * o * 0.35, position.z + deep * sin(phase) + 0.45 * horn * (1.0 - v) * sin(time * 1.4 + u * 5.0 + s));
  vFold = vec4(phase, deep * ${(FOLDS * Math.PI * 2).toFixed(3)} / max(wide, 0.5) * 0.45, s, sin(phase));
  vC = color; vLit = vec3(0.0); vIn = vec3(0.0); vShine = own.w; vN = vec3(0.0, 0.0, -1.0);
  vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at;
}`
const SOLID = (folds: boolean, loose: boolean) => `precision highp float;
uniform float house; uniform vec3 footTone; uniform float foot; uniform float glow;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vLit; varying vec3 vIn; varying float vShine; ${folds ? 'varying vec4 vFold;' : ''}
${EVENING}${SHOW}
void main() {
  ${loose ? 'if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;' : ''}
  vec3 n = normalize(vN), v = normalize(eye - vP), own = vC.rgb * vC.rgb;
  ${folds ? 'n = normalize(vec3(-vFold.z * vFold.y * cos(vFold.x), 0.05, -1.0)); own *= 0.50 + 0.50 * smoothstep(0.7, -0.9, vFold.w);' : ''}
  float up = n.y * 0.5 + 0.5;
  vec3 light = (mix(vec3(0.190, 0.115, 0.180), vec3(0.360, 0.300, 0.520), up) + vec3(1.00, 0.52, 0.34) * 0.50 * max(0.0, dot(n, AFTERGLOW))) * (1.0 - 0.45 * dusk) + vIn;
  // The chandelier, a warm pool that goes down with the house lights.
  vec3 to = ${v3(ORRERY)} - vP; float far2 = dot(to, to); vec3 way = to / sqrt(far2 + 0.01); light += vec3(1.95, 1.32, 0.80) * house * (0.25 + 0.75 * max(0.0, dot(n, way))) / (1.0 + far2 * 0.0155);
  // The footlights: a row, so what counts is how far one stands from its line.
  vec3 low = vec3(clamp(vP.x, -8.0, 8.0), ${f(STAGE.high + 0.15)}, ${f(STAGE.front + 0.45)}) - vP; float low2 = dot(low, low); light += footTone * (0.35 + 1.5 * foot) * (0.3 + 0.7 * max(0.0, dot(n, low / sqrt(low2 + 0.01)))) / (1.0 + low2 * 0.030);
  light += fromShow(vP, n) * 1.25;
  vec3 colour = own * light * 1.55, mirror = reflect(-v, n);
  // Gilt and polish have the evening in them, and the chandelier.
  if (vShine > 0.02) { float rim = pow(1.0 - max(0.0, dot(n, v)), 3.0); vec3 there = evening(normalize(mirror + vec3(0.0, 0.15, 0.0))) * (mirror.y > 0.0 ? 1.0 : 0.35); float hot = pow(max(0.0, dot(mirror, way)), 26.0) * house; colour += (mix(own * 1.7, vec3(0.5), rim * 0.5) * there * 0.62 + (vC.rgb * 0.7 + 0.3) * hot * 1.15 * (0.4 + 0.6 / (1.0 + far2 * 0.02)) + showTone.rgb * show.w * 0.30 * own * max(0.0, dot(mirror, normalize(show.xyz - vP)))) * vShine; }
  ${folds ? 'colour += own * (0.25 * pow(1.0 - abs(dot(n, v)), 2.0)) * (light + 0.2);' : ''}
  colour = sqrt(max(colour, vec3(0.0)));
  colour = mix(colour, vLit, clamp(vC.a, 0.0, 1.0)) + vC.rgb * glow * 0.22; colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.96);
  gl_FragColor = vec4(hazed(colour * mix(1.0, houseLights(vP, eye), 0.85), vP, 0.000045), 1.0);
}`

// ----- the floor -----
const FLOOR_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; void main() { vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
const FLOOR = `precision highp float;
uniform float house; uniform vec3 footTone; uniform float foot; uniform float rays; uniform vec4 kicks[${HOOPS}];
varying vec3 vP;
${EVENING}${SHOW}${TWELVE}
float band(float r, float at, float wide) { return smoothstep(wide, wide * 0.4, abs(r - at)); }
void main() {
  vec3 v = normalize(eye - vP); float r = length(vP.xz), a = atan(vP.x, vP.z) / 6.283185 + 0.5;
  // Parquet laid round the middle, each ring half a board on from the last.
  float ring = floor(r / 0.62), boards = floor(8.0 + ring * 6.0), at = a * boards + ring * 0.5, seam = min(min(fract(at), 1.0 - fract(at)) / boards * 6.283 * r, min(fract(r / 0.62), 1.0 - fract(r / 0.62)) * 0.62);
  float pick = fract(sin(dot(vec2(floor(at), ring), vec2(12.98, 78.23))) * 43758.5); vec4 grain = texture2D(billow, vec2(a * boards * 0.21 + pick, r * 0.09 + pick * 3.0));
  vec3 wood = mix(vec3(0.150, 0.055, 0.030), vec3(0.300, 0.125, 0.058), pick * 0.6 + grain.g * 0.5) * (0.62 + 0.55 * grain.r) * (0.45 + 0.55 * smoothstep(0.0, 0.020, seam));
  // A sunburst let into it: twelve long rays, the notes from C round to B, and twelve short ones between.
  float twelve = fract(a * 12.0 + 0.5) - 0.5, half_ = 0.40 * (1.0 - smoothstep(1.5, 8.4, r)), away = (half_ - abs(twelve)) * r * 0.5236, inside = smoothstep(0.0, 0.025, away) * step(1.52, r), edge = smoothstep(0.05, 0.015, abs(away)) * step(1.52, r) * step(r, 8.4);
  int which = int(mod(floor(a * 12.0 + 0.5) + 6.0, 12.0) + 0.5); vec3 tone = vec3(1.0); float sounds = 0.0; for (int i = 0; i < 12; i++) if (i == which) { tone = noteTones[i]; sounds = notes[i]; }
  float brass = clamp(max(edge, max(band(r, 1.50, 0.035), max(band(r, 8.7, 0.05), band(r, 11.1, 0.07)))), 0.0, 1.0);
  wood = mix(wood, vec3(0.360, 0.190, 0.085) * (0.7 + 0.5 * grain.g), inside * 0.75); if (r < 1.5) wood = mix(vec3(0.42, 0.20, 0.07), vec3(0.62, 0.36, 0.13), grain.g) * (0.8 + 0.3 * sin(r * 26.0));
  wood = mix(wood, vec3(0.760, 0.440, 0.130), brass);
  // A runner from the doors to the sofa, with a gilt edge and a chain of diamonds.
  if (abs(vP.x) < 1.0 && vP.z < ${f(RUNNER.to)}) { float x = abs(vP.x), weave = 0.86 + 0.20 * grain.r; float dia = abs(fract(vP.z * 0.8) - 0.5) * 1.25 + x; wood = mix(vec3(0.330, 0.012, 0.050), vec3(0.200, 0.006, 0.040), smoothstep(0.30, 0.34, dia) * (1.0 - smoothstep(0.42, 0.46, dia))) * weave; wood = mix(wood, vec3(0.700, 0.400, 0.110), step(0.80, x) * step(x, 0.88) + step(0.95, x)); sounds = 0.0; }
  vec3 to = ${v3(ORRERY)} - vP; float far2 = dot(to, to); vec3 light = vec3(0.330, 0.270, 0.460) * (1.0 - 0.45 * dusk) + vec3(1.95, 1.32, 0.80) * house * (0.25 + 0.75 * to.y / sqrt(far2)) / (1.0 + far2 * 0.0155);
  vec3 low = vec3(clamp(vP.x, -8.0, 8.0), 0.7, ${f(STAGE.front + 0.45)}) - vP; float low2 = dot(low, low); light += footTone * (0.35 + 1.5 * foot) * 0.55 / (1.0 + low2 * 0.055); light += fromShow(vP, vec3(0.0, 1.0, 0.0)) * 1.3;
  vec3 colour = wood * light * 1.55;
  // Waxed: what stands over it lies in it, softly. The film most of all.
  vec3 m = reflect(-v, normalize(vec3((grain.b - 0.5) * 0.05, 1.0, (grain.r - 0.5) * 0.05))); float wax = 0.05 + 0.60 * pow(1.0 - max(0.0, v.y), 4.0); vec3 there = evening(m) * 0.55;
  vec2 q = besideShow(vP + m, vP); there = mix(there, showTone.rgb * 1.15 + 0.03, show.w * (1.0 - smoothstep(0.0, 0.75, q.x)) * step(0.0001, dot(m, -showFace)));
  colour += there * there * wax * 1.5 + vec3(1.0, 0.78, 0.5) * pow(max(0.0, dot(m, to / sqrt(far2))), 60.0) * house * 0.55;
  // Each ray for its own note, the light running out along it.
  float runs = 0.55 + 0.45 * sin(r * 1.5 - time * 3.0); colour += tone * tone * inside * sounds * (0.45 + 0.75 * runs) * (1.0 - 0.6 * smoothstep(4.0, 8.4, r)); colour += tone * tone * edge * (0.05 + 0.7 * sounds);
  for (int i = 0; i < ${HOOPS}; i++) colour += kicks[i].yzw * band(r, kicks[i].x, 0.55) * 1.1;
  colour = sqrt(max(colour, vec3(0.0))); colour /= max(1.0, max(colour.r, max(colour.g, colour.b)) * 0.96);
  gl_FragColor = vec4(colour * mix(1.0, houseLights(vP, eye), 0.85), 1.0);
}`

// ----- clouds and sky -----
const SEA_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float swell; uniform float drift; varying vec3 vP; varying vec3 vN;
void main() {
  vec3 p = position; float far = length(p.xz), high = (0.7 + 3.4 * swell) * smoothstep(8.0, 45.0, far); vec2 g = vec2(0.0); float h = 0.0;
  vec2 k = vec2(0.105, 0.060); float w = dot(p.xz, k) + time * 0.55; h += sin(w); g += k * cos(w);
  k = vec2(-0.052, 0.098); w = dot(p.xz, k) + time * 0.43 + 1.7; h += 1.2 * sin(w); g += 1.2 * k * cos(w);
  k = vec2(0.190, -0.130); w = dot(p.xz, k) + time * 0.80 + 0.6; h += 0.5 * sin(w); g += 0.5 * k * cos(w);
  p.y = -8.6 + h * high * 0.5; vN = normalize(vec3(-g.x * high * 0.5, 1.0, -g.y * high * 0.5)); vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at;
}`
const CLOUD = `
vec3 cloud(vec3 p, vec3 n, float heap) {
  float lit = max(0.0, dot(n, normalize(vec3(0.0, 0.30, 0.95)))), up = n.y * 0.5 + 0.5, turned = pow(1.0 - max(0.0, dot(n, normalize(eye - p))), 2.0);
  vec3 c = mix(vec3(0.170, 0.115, 0.330), vec3(0.480, 0.330, 0.600), up * up) + vec3(0.92, 0.46, 0.30) * lit * lit * 0.72 + vec3(0.70, 0.40, 0.40) * turned * 0.22;
  c *= mix(vec3(1.0), vec3(0.42, 0.38, 0.66), dusk);
  // The theatre's own light on what lies nearest.
  vec3 to = p - vec3(0.0, -1.0, 0.0); c += (vec3(0.75, 0.42, 0.24) * house + showTone.rgb * show.w * 0.5) * 0.55 / (1.0 + dot(to, to) * 0.010);
  return max(vec3(0.0), c + tide * dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.9);
}`
const SEA = `precision highp float; uniform float house; uniform float drift; varying vec3 vP; varying vec3 vN;
${EVENING}${SHOW}${CLOUD}
void main() {
  vec2 q = vP.xz * 0.0085 + vec2(drift * 0.004, 0.0), e = vec2(0.012, 0.0); vec4 big = texture2D(billow, q), small = texture2D(billow, q * 3.7 + 0.3);
  float h = big.r + 0.35 * small.g; vec2 g = vec2(texture2D(billow, q + e).r + 0.35 * texture2D(billow, (q + e) * 3.7 + 0.3).g - h, texture2D(billow, q + e.yx).r + 0.35 * texture2D(billow, (q + e.yx) * 3.7 + 0.3).g - h);
  float far = length(vP - eye); vec3 n = normalize(normalize(vN) + vec3(-g.x, 0.0, -g.y) * 5.5 / (1.0 + far * 0.004));
  vec3 c = cloud(vP, n, 0.0) * (0.72 + 0.42 * h); gl_FragColor = vec4(hazed(c * mix(1.0, houseLights(vP, eye), 0.6), vP, 0.000050), 1.0);
}`
const HEAP_VERTEX = `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec4 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float swell; varying vec3 vP; varying vec3 vN;
void main() { float puff = 1.0 + 0.035 * sin(time * 0.5 + own.w * 3.0 + position.x * 0.7); vec3 p = own.xyz + (position - own.xyz) * puff; if (length(own.xz) > 14.5) { p.y += (0.5 + 2.4 * swell) * sin(time * 0.6 + own.w); p.x += 2.5 * sin(time * 0.05 + own.w); } else if (own.y > 0.0) p.y += 0.07 * sin(time * 0.6); vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; vN = normal; gl_Position = viewProjection * at; }`
const HEAP = `precision highp float; uniform float house; varying vec3 vP; varying vec3 vN;
${EVENING}${SHOW}${CLOUD}
void main() { if (goneForShow(vP, eye, gl_FragCoord.xy)) discard; vec3 b = texture2D(billow, vP.xy * 0.055 + vP.z * 0.021).rgb - 0.5, n = normalize(vN + b * 0.95); vec3 c = cloud(vP, n, 1.0) * (0.92 + 0.32 * b.r), way = vP - eye; float rim = 1.0 - abs(dot(normalize(vN + b * 0.35), normalize(way))); way.y = max(way.y, -0.05 * length(way)); if (length(vP.xz) > 15.0) { c = mix(c, evening(normalize(way)), 0.9 * smoothstep(0.45, 0.92, rim)); c = mix(c, vec3(0.420, 0.260, 0.480) * (0.8 + 0.4 * b.g), 0.8 * smoothstep(-5.5, -8.6, vP.y + 2.0 * b.r)); } gl_FragColor = vec4(hazed(c * mix(1.0, houseLights(vP, eye), 0.6), vP, 0.000050), 1.0); }`
const DOME_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD; void main() { vD = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const FALLS = 3
const DOME = `precision highp float; uniform float spark; uniform vec4 comets[${FALLS}]; uniform vec3 falls[${FALLS}]; uniform float tails; varying vec3 vD;
${EVENING}${SHOW}
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vD), c = evening(d); float high = smoothstep(0.06, 0.45, d.y);
  // Thin cloud high up, that has kept the light longest.
  if (d.y > 0.02) { vec2 q = d.xz / (d.y + 0.22); float veil = texture2D(billow, q * vec2(0.055, 0.17) + time * 0.0006).r * 0.65 + texture2D(billow, q * vec2(0.14, 0.40) + 0.4).g * 0.35; c += vec3(0.50, 0.23, 0.24) * smoothstep(0.52, 0.86, veil) * smoothstep(0.02, 0.18, d.y) * smoothstep(0.85, 0.25, d.y) * (0.35 + 0.65 * smoothstep(-0.6, 0.8, d.z)); }
  // Stars: one here and there in a grid, never two alike.
  for (int i = 0; i < 2; i++) { float grid = i == 0 ? 46.0 : 90.0; vec3 q = d * grid, cell = floor(q); float one = hash(cell); if (one > 0.965) { vec3 to = q - cell - 0.5 - 0.5 * (vec3(hash(cell + 3.1), hash(cell + 7.7), hash(cell + 9.2)) - 0.5); float near = dot(to, to), blink = 0.72 + 0.28 * sin(time * (0.6 + 2.0 * hash(cell + 1.0)) + one * 900.0); c += mix(vec3(1.0, 0.86, 0.70), vec3(0.78, 0.84, 1.0), hash(cell + 5.0)) * smoothstep(0.050, 0.0, near) * high * (blink + 0.5 * dusk + 0.5 * spark) * (i == 0 ? 0.95 : 0.5); } }
  for (int i = 0; i < ${FALLS}; i++) if (comets[i].w > 0.0 && comets[i].w < 1.0) {
    float t = comets[i].w, lit = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 1.0, t)); vec3 head = comets[i].xyz + falls[i] * t, back = -falls[i] * (0.30 + 0.35 * tails); float k = clamp(dot(d * length(head) - head, back) / dot(back, back), 0.0, 1.0), off = length(d * length(head) - head - back * k);
    c += mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.62, 0.38), k) * lit * (1.0 - k) * smoothstep(0.014 * (1.0 - 0.6 * k) + 0.004, 0.0, off) * 0.95 + vec3(1.0, 0.7, 0.45) * lit * smoothstep(0.07, 0.0, off) * (1.0 - k) * 0.10;
  }
  gl_FragColor = vec4(c * mix(1.0, houseLights(eye + d * 200.0, eye), 0.75), 1.0);
}`

// ----- the moon, light in the air, and what hangs flat -----
const CARD_VERTEX = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec2 vUV; varying vec3 vP; void main() { vUV = uv; vec4 at = world * vec4(position, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
/** Painted twice on one sheet: asleep on the left, and with her eye open on the right. */
const MOON = `precision highp float; uniform sampler2D picture; uniform float wake; uniform float lit; varying vec2 vUV; varying vec3 vP; ${EVENING}${SHOW}
void main() { vec4 a = texture2D(picture, vec2(vUV.x * 0.5, vUV.y)), b = texture2D(picture, vec2(vUV.x * 0.5 + 0.5, vUV.y)); vec4 c = mix(a, b, wake); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb / c.a * (0.80 + 0.17 * lit) * mix(1.0, houseLights(vP, eye), 0.55), 1.0); }`
const HALO = `precision highp float; uniform float lit; varying vec2 vUV; varying vec3 vP; ${EVENING}${SHOW}
void main() { vec2 q = vUV * 2.0 - 1.0; float r = length(q); if (r > 1.0) discard; float k = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.76, 0.46) * k * (0.22 + 0.26 * lit) * mix(1.0, houseLights(vP, eye), 0.8), 1.0); }`
const SIGN = `precision highp float; uniform sampler2D picture; varying vec2 vUV; varying vec3 vP; ${EVENING}${SHOW} void main() { gl_FragColor = vec4(texture2D(picture, vUV).rgb * mix(1.0, houseLights(vP, eye), 0.6), 1.0); }`
const HOOP_VERTEX = `precision highp float; attribute vec3 position; attribute vec4 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec4 hoops[${HOOPS}]; uniform vec4 hoopTones[${HOOPS}]; varying vec3 vC; varying vec3 vP;
void main() { int i = int(own.x + 0.5); vec4 h = hoops[i], tone = hoopTones[i]; float s = tone.w, yaw = s < 0.0 ? ${f(HORNS[0]!.yaw)} : ${f(HORNS[1]!.yaw)}; vec3 m = s < 0.0 ? ${v3(HORNS[0]!.mouth)} : ${v3(HORNS[1]!.mouth)}, go = vec3(sin(yaw), 0.0, cos(yaw)), across = vec3(go.z, 0.0, -go.x);
  float big = h.x; vec3 p = m + go * h.y + (across * position.x + vec3(0.0, 1.0, 0.0) * position.y) * big + go * position.z + vec3(0.0, h.z, 0.0); vC = tone.rgb * h.w; if (h.w < 0.004) p = vec3(0.0, -60.0, 0.0); vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
const HOOP = `precision highp float; varying vec3 vC; varying vec3 vP; ${EVENING}${SHOW} void main() { gl_FragColor = vec4(vC * clearOfShow(vP, eye) * (0.12 + 0.88 * smoothstep(1.5, 6.0, length(vP - eye))), 1.0); }`
/** Dust in the air of the hall. \`own\`: which corner; \`kind\`: size, phase, which are left out first. */
const DUST_VERTEX = `precision highp float; attribute vec3 position; attribute vec2 own; attribute vec3 kind; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float spark; uniform float share; uniform float house; uniform vec3 across; uniform vec3 above; varying vec2 vU; varying vec3 vC; varying vec3 vP;
void main() { float t = time * 0.02 + kind.y; vec3 p = position + vec3(1.3 * sin(t * 5.0 + kind.y * 40.0), 0.9 * sin(t * 4.0 + kind.y * 90.0), 1.3 * cos(t * 4.4 + kind.y * 60.0)); float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * 1.6 + kind.y * 80.0), 4.0) + 1.6 * spark; vC = vec3(1.0, 0.78, 0.50) * glint * (0.16 + 0.30 * house); if (kind.z > share) p.y = -60.0; vU = own; vec4 at = world * vec4(p, 1.0); at.xyz += (across * own.x + above * own.y) * kind.x; vP = at.xyz - home; gl_Position = viewProjection * at; }`
const DUST = `precision highp float; varying vec2 vU; varying vec3 vC; varying vec3 vP; ${EVENING}${SHOW} void main() { float r = dot(vU, vU); if (r > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - r) * (1.0 - r) * clearOfShow(vP, eye) * smoothstep(0.6, 2.2, length(vP - eye)), 1.0); }`
/** From the lens to the corners of the picture, wherever that hangs. \`position\`: which corner, and how far along. */
const BEAM_VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec4 show; uniform vec4 showAcross; uniform vec3 showUp; varying vec3 vP; varying vec2 vB;
void main() { vec3 a = showAcross.xyz / max(dot(showAcross.xyz, showAcross.xyz), 0.0001), u = showUp / max(dot(showUp, showUp), 0.0001), from = ${v3([PROJECTOR[0], PROJECTOR[1], PROJECTOR[2] + 0.4])}; vec3 p = mix(from + vec3(position.xy * 0.10, 0.0), show.xyz + a * position.x + u * position.y, position.z); vB = vec2(position.z, position.x * 1.7 + position.y); vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`
const BEAM = `precision highp float; uniform float film; varying vec3 vP; varying vec2 vB; ${EVENING}${SHOW}
void main() { float dust = texture2D(billow, vP.xz * 0.11 + vec2(time * 0.011, vP.y * 0.13)).r * 0.6 + texture2D(billow, vP.xy * 0.31 - time * 0.006).g * 0.4, k = film * show.w * (1.0 - vB.x) * (0.35 + 1.1 * dust * dust); gl_FragColor = vec4((showTone.rgb * 0.8 + 0.12) * k * 0.14 * clearOfShow(vP, eye) * smoothstep(0.4, 3.0, length(vP - eye)), 1.0); }`

// ----- paper in the air, and the great lamps -----
/** `kind`: 0 to 2 for what comes down from the flies (snow, petals, gold), 3 and up for a handful that somebody or a cannon threw; its own number; and two seeds. */
export const PAPER_IN_THE_AIR: Made = {
  attributes: ['position', 'own', 'normal'], uniforms: ['falls', 'sides', 'handfuls', 'ways', 'dyes', 'share', 'house', 'noteTones', 'notes'], both: true,
  vertex: `precision highp float; attribute vec3 position; attribute vec4 own; attribute vec3 normal; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float share; uniform float house; uniform vec3 falls;
// sides.w: how the cymbals glitter. handfuls.w: seconds since it was thrown, below 0 for none; ways.w: how wide it spreads; dyes.w: which paper.
uniform vec4 sides; uniform vec4 handfuls[${HANDFULS}]; uniform vec4 ways[${HANDFULS}]; uniform vec4 dyes[${HANDFULS}];
varying vec3 vP; varying vec3 vC; varying vec3 vN; varying vec4 vU;
void main() {
  // position: three seeds, 0 to 1. own.xy: which corner. normal.x: the kind, normal.y: its number in it, normal.z: one more seed.
  vec3 p = vec3(0.0, -60.0, 0.0); float size = 0.0, look = normal.x, turn = 1.0; vC = vec3(1.0);
  if (normal.x < 2.5) {
    int k = int(normal.x + 0.5); float much = falls[k] * share;
    if (normal.y < much) {
      float speed = normal.x < 0.5 ? 0.62 : normal.x < 1.5 ? 0.85 : 1.15, high = 11.5, t = time * speed * (0.75 + 0.5 * normal.z) + position.y * high, down = mod(t, high); p.y = high - down;
      float r = 13.5 * sqrt(position.x), a = position.z * 6.2831853; p.xz = vec2(sin(a), cos(a)) * r + 0.55 * vec2(sin(t * 1.3 + position.x * 40.0), cos(t * 1.1 + position.z * 40.0));
      size = (normal.x < 0.5 ? 0.034 + 0.03 * normal.z : normal.x < 1.5 ? 0.055 : 0.042) * smoothstep(0.0, 0.8, down) * smoothstep(high, high - 0.5, down);
      vC = normal.x < 0.5 ? vec3(0.92, 0.95, 1.0) : normal.x < 1.5 ? mix(vec3(0.95, 0.20, 0.32), vec3(1.0, 0.72, 0.70), normal.z) : vec3(1.0, 0.74, 0.28);
    }
  } else {
    int h = int(normal.x - 3.0 + 0.5); vec4 b = handfuls[h], w = ways[h], dye = dyes[h];
    if (b.w >= 0.0 && normal.y < share) {
      // Thrown hard and stopped by the air, and then down as paper comes down.
      float t = b.w, drag = 1.9, gone = (1.0 - exp(-drag * t)) / drag, sink = (dye.w > 2.5 ? 2.6 : 0.95) * (0.7 + 0.6 * normal.z); vec3 spread = (position - 0.5) * vec3(4.2, 3.4, 4.2) * w.w;
      p = b.xyz + (w.xyz * (0.55 + 0.7 * normal.z) + spread) * gone; p.y -= sink * (t - gone); float ground = dot(p.xz, p.xz) < 150.0 ? 0.03 : -9.0; bool lies = p.y < ground; p.y = max(p.y, ground); turn = lies ? 0.0 : 1.0;
      if (!lies) p.xz += 0.16 * vec2(sin(t * 3.1 + position.x * 30.0), cos(t * 2.7 + position.z * 30.0)) * smoothstep(0.2, 1.2, t);
      size = (dye.w > 2.5 ? 0.034 : dye.w > 0.5 && dye.w < 1.5 ? 0.055 : 0.042) * smoothstep(0.0, 0.06, t) * smoothstep(${f(HANDFUL_LIFE)}, ${f(HANDFUL_LIFE - 0.9)}, t); look = dye.w < 0.5 ? 4.0 : dye.w < 1.5 ? 1.0 : dye.w < 2.5 ? 2.0 : 5.0;
      float pick = floor(position.x * 5.0); vC = dye.w < 0.5 ? (pick < 1.0 ? dye.rgb : pick < 2.0 ? vec3(1.0, 0.80, 0.30) : pick < 3.0 ? vec3(1.0, 0.42, 0.55) : pick < 4.0 ? vec3(0.40, 0.85, 0.95) : vec3(1.0, 0.95, 0.88)) : dye.w < 1.5 ? mix(vec3(0.95, 0.20, 0.32), vec3(1.0, 0.72, 0.70), position.z) : dye.w < 2.5 ? vec3(1.0, 0.76, 0.30) : vec3(1.0, 0.95, 0.80);
    }
  }
  // Each tumbles about an axis of its own; snow and popcorn only look at whoever looks at them.
  float a = time * (2.0 + 4.0 * position.x) * turn + position.y * 40.0; vec3 axis = turn < 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(position - 0.5 + vec3(0.001)), n = turn < 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vec3(sin(a) * axis.x + cos(a), cos(a * 0.7) * axis.y + 0.2, sin(a * 0.8) - axis.z));
  if (look < 0.5 || look > 4.5) n = normalize(sides.xyz - p); vec3 across = normalize(cross(abs(n.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n)), above = cross(n, across);
  p += (across * own.x + above * own.y * (look > 3.5 && look < 4.5 ? 0.55 : 1.0)) * size; vN = n; vU = vec4(own.xy, look, normal.z);
  vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = size > 0.0 ? viewProjection * at : vec4(2.0, 2.0, 2.0, 1.0);
}`,
  paint: `precision highp float; uniform float house; uniform vec4 sides; varying vec3 vP; varying vec3 vC; varying vec3 vN; varying vec4 vU;
${EVENING}${SHOW}
void main() {
  vec2 q = vU.xy; float r = length(q), a = atan(q.y, q.x);
  if (vU.z < 0.5) { float arm = abs(sin(a * 3.0)); if (r > 1.0 || (arm > 0.34 + 0.25 * sin(r * 14.0) && r > 0.25)) discard; }
  else if (vU.z < 1.5) { if (length(vec2(q.x * (1.25 + 0.5 * q.y), q.y)) > 1.0) discard; }
  else if (vU.z > 4.5) { if (r > 0.78 + 0.22 * sin(a * 5.0 + vU.w * 9.0)) discard; }
  if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), v = normalize(eye - vP); if (dot(n, v) < 0.0) n = -n; vec3 to = ${v3(ORRERY)} - vP; float far2 = dot(to, to);
  vec3 light = mix(vec3(0.34, 0.26, 0.40), vec3(0.62, 0.54, 0.80), n.y * 0.5 + 0.5) + vec3(1.5, 1.05, 0.66) * (0.25 + 0.75 * house) * (0.35 + 0.65 * abs(dot(n, to) / sqrt(far2 + 0.01))) / (1.0 + far2 * 0.012) + fromShow(vP, n);
  // Gold and foil flash as they turn.
  float flash = pow(max(0.0, dot(reflect(-v, n), normalize(to))), 10.0) * (vU.z > 1.5 && vU.z < 4.5 ? 1.0 : 0.15) * (0.8 + sides.w);
  vec3 c = vC * light * 1.05 + vec3(1.0, 0.86, 0.6) * flash; c /= max(1.0, max(c.r, max(c.g, c.b)) * 0.97); gl_FragColor = vec4(c * mix(1.0, houseLights(vP, eye), 0.8), 1.0);
}`,
}
/** `position`: the foot; `own`: across, along, which. beams: which way each points, and how bright. */
export const FAR_LAMP: Made = {
  attributes: ['position', 'own'], uniforms: ['beams', 'beamTones'], light: true,
  vertex: `precision highp float; attribute vec3 position; attribute vec4 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec4 beams[4]; uniform vec3 beamTones[4]; varying vec3 vP; varying vec3 vC; varying vec2 vU;
void main() { int i = int(own.z + 0.5); vec4 b = beams[i]; vec3 p = position + b.xyz * own.y * 62.0, side = normalize(cross(b.xyz, eye - p) + vec3(0.0001, 0.0, 0.0)); p += side * own.x * (0.9 + 6.5 * own.y); vC = beamTones[i] * b.w; vU = own.xy; vec4 at = world * vec4(p, 1.0); vP = at.xyz - home; gl_Position = b.w > 0.003 ? viewProjection * at : vec4(2.0, 2.0, 2.0, 1.0); }`,
  paint: `precision highp float; varying vec3 vP; varying vec3 vC; varying vec2 vU; ${EVENING}${SHOW}
void main() { float x = abs(vU.x), y = vU.y, dust = texture2D(billow, vP.xy * 0.018 + vec2(time * 0.004, vP.z * 0.01)).r; float a = (1.0 - x) * (1.0 - x) * (1.0 + 0.8 * smoothstep(0.35, 0.0, x)) * smoothstep(0.0, 0.05, y) * (1.0 - y) * (1.0 - y) * (0.55 + 0.75 * dust); gl_FragColor = vec4(vC * a * 0.62 * clearOfShow(vP, eye) * houseLights(vP, eye), 1.0); }`,
}
/** `own`: a corner, a note or -1, and a size (see playShapes.halos). */
export const HALOS: Made = {
  attributes: ['position', 'own'], uniforms: ['noteTones', 'notes', 'chords', 'house'], light: true,
  vertex: `precision highp float; attribute vec3 position; attribute vec4 own; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float house; uniform float dusk; uniform float chords[12]; ${TWELVE}
varying vec3 vP; varying vec3 vC; varying vec2 vU;
void main() { float foot = step(10.0, own.w), size = own.w - 10.0 * foot, on = 0.0; vec3 tone = vec3(1.0, 0.62, 0.24); if (own.z > -0.5) { int which = int(own.z + 0.5); on = min(1.2, foot > 0.5 ? chords[which] : notes[which] * 1.4); tone = mix(tone, noteTones[which], min(1.0, on * 1.5)); }
  vC = tone * (0.10 + 0.16 * dusk) * (1.0 - foot) * (0.4 + 0.6 * house) + tone * on * 0.55; size *= 0.75 + 0.6 * on;
  vec3 n = normalize(eye - position), across = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(0.0001, 0.0, 0.0)), up = cross(n, across); vU = own.xy; vec4 at = world * vec4(position + n * 0.12 + (across * own.x + up * own.y) * size, 1.0); vP = at.xyz - home; gl_Position = viewProjection * at; }`,
  paint: `precision highp float; varying vec3 vP; varying vec3 vC; varying vec2 vU; ${EVENING}${SHOW}
void main() { float r = length(vU), a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * 0.8 + 0.5 * pow(a, 6.0)) * clearOfShow(vP, eye) * houseLights(vP, eye), 1.0); }`,
}
const lots = (i: number) => { const s = Math.sin(i * 78.233 + 1.7) * 43758.5453; return s - Math.floor(s) }
/** The squares that both are drawn on. */
export const AIR = {
  paper(down: number, handfuls: number, pieces: number) {
    const s = { positions: [] as number[], normals: [] as number[], colors: [] as number[], own: [] as number[], indices: [] as number[] }; let n = 0
    const one = (kind: number, rank: number) => { const first = s.positions.length / 3, seeds = [lots(n * 3), lots(n * 5 + 0.4), lots(n * 7 + 0.7)], last = lots(n++ * 11 + 0.2); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { s.positions.push(...seeds); s.normals.push(kind, rank, last); s.own.push(x, y, 0, 0) } s.indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
    for (let k = 0; k < 3; k++) for (let i = 0; i < down; i++) one(k, (i + 0.5) / down)
    for (let h = 0; h < handfuls; h++) for (let i = 0; i < pieces; i++) one(3 + h, (i + 0.5) / pieces)
    return s
  },
  beams(lamps: readonly { at: Vec3 }[]) {
    const s = { positions: [] as number[], normals: [] as number[], colors: [] as number[], own: [] as number[], indices: [] as number[] }
    lamps.forEach(({ at }, i) => { for (let k = 0; k <= 8; k++) for (const x of [-1, 0, 1]) { s.positions.push(...at); s.own.push(x, k / 8, i, 0); if (k && x > -1) { const n = s.positions.length / 3 - 1; s.indices.push(n - 4, n - 3, n, n - 4, n, n - 1) } } })
    return s
  },
}

export type Made = { vertex: string; paint: string; attributes: string[]; uniforms?: string[]; samplers?: string[]; light?: boolean; both?: boolean }
export class DreamPaint {
  readonly solid = {} as Record<Moves, ShaderMaterial>
  readonly curtain: ShaderMaterial
  readonly floor: ShaderMaterial
  readonly sea: ShaderMaterial
  readonly heap: ShaderMaterial
  readonly dome: ShaderMaterial
  readonly hoop: ShaderMaterial
  readonly dust: ShaderMaterial
  readonly beam: ShaderMaterial
  readonly halo: ShaderMaterial
  private readonly billow: RawTexture
  private readonly made: ShaderMaterial[] = []
  private readonly tuned: ShaderMaterial[] = []
  private readonly scene: Scene
  private readonly home: Vector3
  constructor(scene: Scene, home: Vector3) {
    this.scene = scene; this.home = home; this.billow = billows(scene)
    for (const kind of Object.keys(MOVES) as Moves[]) this.solid[kind] = this.furniture(kind)
    this.curtain = this.make('curtain', { vertex: CURTAIN_VERTEX, paint: SOLID(true, false), attributes: ['position', 'normal', 'color', 'own'], uniforms: MOVE_UNIFORMS, both: true })
    this.floor = this.make('floor', { vertex: FLOOR_VERTEX, paint: FLOOR, attributes: ['position'], uniforms: ['noteTones', 'notes', 'house', 'footTone', 'foot', 'rays', 'kicks'] })
    this.sea = this.make('sea', { vertex: SEA_VERTEX, paint: SEA, attributes: ['position'], uniforms: ['swell', 'drift', 'house'] })
    this.heap = this.make('heap', { vertex: HEAP_VERTEX, paint: HEAP, attributes: ['position', 'normal', 'own'], uniforms: ['swell', 'house'] })
    this.dome = this.make('dome', { vertex: DOME_VERTEX, paint: DOME, attributes: ['position'], uniforms: ['spark', 'comets', 'falls', 'tails'], both: true })
    this.hoop = this.make('hoop', { vertex: HOOP_VERTEX, paint: HOOP, attributes: ['position', 'own'], uniforms: ['hoops', 'hoopTones'], light: true })
    this.dust = this.make('dust', { vertex: DUST_VERTEX, paint: DUST, attributes: ['position', 'own', 'kind'], uniforms: ['spark', 'share', 'house', 'across', 'above'], light: true })
    this.beam = this.make('beam', { vertex: BEAM_VERTEX, paint: BEAM, attributes: ['position'], uniforms: ['film'], light: true })
    this.halo = this.make('halo', { vertex: CARD_VERTEX, paint: HALO, attributes: ['position', 'uv'], uniforms: ['lit'], light: true })
    this.floor.setArray4('kicks', new Array(HOOPS * 4).fill(0))
    this.all('drift', 0); this.all('share', 1); this.all('lit', 0); this.show(DARK, false); this.dome.setArray4('comets', new Array(FALLS * 4).fill(0)); this.dome.setArray3('falls', new Array(FALLS * 3).fill(0)); this.dome.setFloat('tails', 0)
  }
  /** One of its own for each seat, which brightens while somebody points at it. */
  furniture(kind: Moves): ShaderMaterial {
    const m = this.make('solid-' + kind + this.made.length, { vertex: SOLID_VERTEX(MOVES[kind], [...Object.entries(LISTS[kind] ?? {}).map(([name, many]) => `uniform vec4 ${name}[${many}];`), kind === 'town' ? 'uniform float octaves[6];' : ''].join(' ')), paint: SOLID(false, ['crane', 'star', 'whale', 'string'].includes(kind)), attributes: ['position', 'normal', 'color', 'own'], uniforms: [...MOVE_UNIFORMS, ...Object.keys(LISTS[kind] ?? {}), ...kind === 'town' ? ['octaves'] : []], both: ['crane', 'ship', 'still', 'band', 'string', 'whale'].includes(kind) })
    for (const [name, many] of Object.entries(LISTS[kind] ?? {})) m.setArray4(name, new Array(many * 4).fill(0))
    if (kind === 'town') m.setFloats('octaves', new Array(6).fill(0))
    this.tuned.push(m); return m
  }
  /** Many of one kind, as thin instances. */
  grows(kind: Grows): ShaderMaterial { const m = this.make('grows-' + kind, { vertex: GROW_VERTEX(GROWS[kind]), paint: SOLID(false, true), attributes: ['position', 'normal', 'color', 'own', 'tint', 'mood'], uniforms: ['noteTones', 'notes', 'house', 'swell', 'footTone', 'foot', 'glow'], both: true }); this.grown.push(m); return m }
  private readonly grown: ShaderMaterial[] = []
  moon(picture: DynamicTexture) { const m = this.make('moon', { vertex: CARD_VERTEX, paint: MOON, attributes: ['position', 'uv'], uniforms: ['wake', 'lit'], samplers: ['picture'], both: true }); m.setTexture('picture', picture); m.setFloat('wake', 0); m.setFloat('lit', 0); return m }
  sign(name: string, picture: DynamicTexture) { const m = this.make('sign-' + name, { vertex: CARD_VERTEX, paint: SIGN, attributes: ['position', 'uv'], samplers: ['picture'] }); m.setTexture('picture', picture); return m }
  make(name: string, { vertex, paint, attributes, uniforms = [], samplers = [], light, both }: Made) {
    const m = new ShaderMaterial('dream-' + name, this.scene, { vertexSource: vertex, fragmentSource: paint }, { attributes, uniforms: [...SHARED, ...uniforms], samplers: ['billow', ...samplers], needAlphaBlending: !!light })
    if (light) { m.alphaMode = Constants.ALPHA_ONEONE; m.disableDepthWrite = true }
    m.backFaceCulling = !light && !both
    m.setVector3('home', this.home); m.setTexture('billow', this.billow); m.setVector3('tide', Vector3.Zero()); m.setFloat('time', 0); m.setFloat('dusk', 0); m.setFloat('rim', 0); m.setVector3('eye', Vector3.Zero())
    if (uniforms.includes('noteTones')) { m.setArray3('noteTones', this.twelve); m.setFloats('notes', new Array(12).fill(0)); this.toned.push(m) }
    for (const name of MOVE_UNIFORMS) if (uniforms.includes(name) && !['noteTones', 'notes', 'turns', 'reels', 'footTone', 'asked', 'cheers'].includes(name)) m.setFloat(name, 0)
    for (const name of ['asked', 'cheers']) if (uniforms.includes(name)) m.setFloats(name, new Array(6).fill(0))
    if (uniforms.includes('turns')) { m.setFloats('turns', new Array(6).fill(0)); m.setVector3('reels', Vector3.Zero()) }
    if (uniforms.includes('footTone')) m.setVector3('footTone', new Vector3(1, 0.7, 0.45))
    if (uniforms.includes('high')) m.setFloat('high', 0.5)
    showOn([m], DARK); this.made.push(m); return m
  }
  all(name: string, value: number) { for (const m of this.made) m.setFloat(name, value) }
  /** Each note's colour, on everything that has a note. */
  tones(palette: Palette) { this.twelve = Array.from({ length: 12 }, (_, note) => noteColor(note, palette, 0.55)).flat(); for (const m of this.toned) m.setArray3('noteTones', this.twelve) }
  private twelve: number[] = new Array(36).fill(1)
  private readonly toned: ShaderMaterial[] = []
  /** Once a frame: when it is, whose eyes see it and what the music does. \`house\`: how far the house lights are up. */
  frame(seconds: number, eye: Vec3, house: number, film: boolean, dream: DreamHearing, reels: Vector3, drift: number, wide: Vector3, high: Vector3, play: DreamPlay | null = null) {
    const { now, hoops, comets, notes, chord } = dream, tide = new Vector3(...dream.tide()), from = new Vector3(...eye), { mix } = dream.color, warm = [1, 0.66, 0.40], foot = new Vector3(...warm.map((w, i) => w + (mix[i]! - w) * 0.6 * now.foot))
    for (const m of this.made) { m.setFloat('time', seconds); m.setVector3('eye', from); m.setVector3('tide', tide); m.setFloat('dusk', now.dusk); m.setFloat('rim', now.rim) }
    const mine = (n: number) => play?.struck[n] ?? 0, strung = Array.from(dream.strung, (v, n) => Math.min(1.3, v + mine(n)))
    this.all('house', house); this.all('swell', now.swell); this.all('spark', now.spark); this.all('drift', drift); this.all('film', film ? 1 : 0)
    const turns = PLANETS.map((_, i) => planetTurn(i, now.orrery)), lit = Array.from(chord, (v, n) => Math.min(1.3, v + mine(n)))
    for (const m of [...this.tuned, this.curtain]) {
      m.setVector3('footTone', foot); m.setFloat('foot', now.foot); m.setFloats('notes', lit); m.setFloat('horn', now.horn); m.setFloat('valves', now.valves); m.setFloat('apart', now.apart); m.setFloat('run', now.run); m.setFloat('bulbs', now.bulbs)
      m.setFloat('shift', now.shift); m.setFloat('shiftTurn', now.shiftTurn); m.setFloat('side', now.side); m.setFloat('lamp_', now.box); m.setFloats('turns', turns); m.setFloat('worlds', now.worlds); m.setFloat('high', now.high); m.setFloat('sure', now.cranes); m.setFloat('lamps', now.lamps); m.setVector3('reels', reels)
    }
    for (const m of this.grown) { m.setVector3('footTone', foot); m.setFloat('foot', now.foot); m.setFloats('notes', strung) }
    for (const kind of ['string', 'whale'] as const) this.solid[kind].setFloats('notes', strung)
    this.solid.town.setFloats('octaves', Array.from(dream.octaves))
    if (play) {
      const { solid } = this, six = (list: ArrayLike<number>) => Array.from({ length: 6 }, (_, i) => list[i] ?? 0)
      solid.orrery.setFloats('asked', six(play.planets)); solid.crane.setFloats('asked', six(play.startled)); solid.whale.setFloats('asked', six([play.whale])); solid.lever.setFloats('asked', six(play.levers.map(l => l.at))); solid.box.setFloats('cheers', six(play.cheers))
    }
    this.curtain.setFloat('horn', now.sway)
    this.floor.setVector3('footTone', foot); this.floor.setFloat('foot', now.foot); this.floor.setFloats('notes', Array.from(notes, (v, n) => Math.min(1.3, v + mine(n))))
    const rings: number[] = [], tones: number[] = [], kicks: number[] = []
    hoops.forEach((h, i) => { const { t, lit } = dream.flying(i), s = i % 2 ? 1 : -1, k = lit * 0.85; rings.push(0.75 + 2.3 * t, 0.15 + 13 * t, 1.4 * t, k); tones.push(...h.tone, s); kicks.push(0.4 + 11 * t, ...h.tone.map(c => c * c * lit * 0.34)) })
    this.hoop.setArray4('hoops', rings); this.hoop.setArray4('hoopTones', tones); this.floor.setArray4('kicks', kicks)
    this.dome.setArray4('comets', comets.flatMap(c => [...c.from, c.age / 2.8])); this.dome.setArray3('falls', comets.flatMap(c => [-Math.sign(c.from[0]) * 0.75, -0.5, 0])); this.dome.setFloat('tails', now.tails)
    this.dust.setVector3('across', wide); this.dust.setVector3('above', high)
  }
  /** The film's own light, and the lights that go down for it. */
  show(light: ShowLight, _film: boolean) { showOn(this.made, light) }
  /** Whether one of them could not be made on this device, and which. */
  broken(): string { return this.made.filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() }
  dispose() { for (const m of this.made) m.dispose(); this.billow.dispose() }
}
/** Four soft noises on one small sheet that repeats without a seam: what clouds, dust and the grain of wood are all read from. */
function billows(scene: Scene): RawTexture {
  const N = 128, data = new Uint8Array(N * N * 4), hash = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v) }
  const noise = (x: number, y: number, cells: number, s: number) => { const u = x * cells, v = y * cells, i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), at = (m: number, n: number) => hash(((i + m) % cells + cells) % cells, ((k + n) % cells + cells) % cells, s); return (at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) { let sum = 0, share = 0.52, all = 0; for (let o = 0; o < 4; o++) { sum += share * noise(x / N, y / N, 4 * 2 ** o * (c % 2 ? 2 : 1), c * 9 + o); all += share; share *= 0.5 } const v = sum / all; data[(y * N + x) * 4 + c] = Math.round(255 * Math.min(1, Math.max(0, c < 2 ? (v - 0.5) * 1.5 + 0.5 : v))) }
  const made = RawTexture.CreateRGBATexture(data, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); made.wrapU = made.wrapV = Texture.WRAP_ADDRESSMODE; made.name = 'dream-billows'; return made
}
