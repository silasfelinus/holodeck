// The paint of what came to Neon Neko Underground after its owner's first visit (Conductor
// resonance-worlds t-030): one for everything that grows, hangs or is played on, and one each for
// the great screens, the traffic, fog, confetti and rain. Nothing here takes a texture or a pass
// of its own: what moves is moved by the graphics chip, from the few numbers in `play.ts`.
import type { ShaderMaterial } from '@babylonjs/core'
import { KINDS, VINES } from '../../../packages/neon/garden.ts'
import { BOARDS, CANNONS, CANNON_HIGH, DRONES, LANES, LANTERNS, PADS, RAIL, SIGNS, TREES } from '../../../packages/neon/plan.ts'
import { BIKES, BURSTS, BURST_LIFE, PLUME } from '../../../packages/neon/play.ts'
import { AIR } from './neonShaders'
import type { NeonPaint } from './neonShaders'
import { SHOW } from './theatreLight'

const f = (x: number) => { const s = String(Math.round(x * 1e5) / 1e5); return /[.e]/.test(s) ? s : s + '.0' }, v3 = (v: readonly number[]) => `vec3(${v.map(f).join(', ')})`
const is = (kind: number) => `abs(own.y - ${f(kind)}) < 0.5`
const VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform vec3 noteTones[12]; uniform float notes[12];
uniform float pads[${PADS + 2}]; uniform float beans[5]; uniform float signs[${SIGNS.length}]; uniform float swings[${LANTERNS.length}]; uniform float shakes[${TREES.length}]; uniform vec4 bikes[${BIKES}]; uniform vec4 drones[${DRONES}]; uniform vec4 rolls[${DRONES}]; uniform float fired[4]; uniform vec4 now_; uniform float roof; uniform float wind;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec2 vK;
uniform vec4 strung[${LANTERNS.length}]; uniform float treeNotes[${TREES.length}];
void main() {
  // now_: how the lanterns jump, glint, garden, the step that sounds.
  vec3 p = position, n = normal, tone = color.rgb; float glow = color.a, kind = own.y; int k = 0; vQ = position; vK = vec2(own.y, 0.0);
  if (kind < 0.5) { if (own.x > -0.5) { k = int(mod(own.x + 0.5, 12.0)); tone = mix(vec3(0.62, 0.44, 0.95), noteTones[k], 0.8); glow *= 0.34 + 0.85 * notes[k]; } }
  else if (${is(KINDS.lit)}) glow *= 0.88;
  else if (${is(KINDS.blossom)}) {
    int i = int(own.x + 0.5); k = int(treeNotes[i] + 0.5); float shake = shakes[i], up = max(0.0, p.y - 1.2);
    p.x += (0.022 * sin(time * 1.1 + p.y * 1.7 + own.x) * wind + 0.10 * shake * sin(time * 17.0 + p.y * 4.0)) * up; p.z += (0.016 * cos(time * 0.9 + p.x * 1.3) * wind + 0.05 * shake * cos(time * 15.0 + p.x * 5.0)) * up;
    p += n * 0.075 * notes[k] * now_.z; tone = mix(color.rgb, noteTones[k], 0.18 + 0.5 * notes[k] * now_.z); glow = 0.16 + 0.12 * color.a + (0.56 * notes[k] + 0.14) * now_.z + 0.35 * shake; vK.y = own.x;
  }
  else if (${is(KINDS.leaf)}) { float sway = sin(time * 1.3 + p.x * 1.9 + p.z * 1.4) * 0.05 * own.x * own.x * wind; p.x += sway; p.z += sway * 0.7; k = int(mod(floor(abs(p.x * 1.7 + p.z * 2.3)), 12.0)); tone = mix(color.rgb * 1.9, noteTones[k], 0.35); glow *= 0.35 + 0.75 * notes[k] * now_.z + 0.5 * now_.y; }
  else if (${is(KINDS.bulb)} || ${is(KINDS.hangs)}) {
    float v = floor(own.x), along = fract(own.x), a = sin(time * 0.8 + v * 1.7) * 0.05 * along * wind; p.x += a; p.z += a * 0.8; p.y += roof;
    if (kind < 6.5) { k = int(mod(v * 5.0, 12.0)); float reach = notes[k] * 1.15 * now_.z; tone = mix(vec3(1.0, 0.75, 0.45), noteTones[k], 0.75); glow = 0.20 + 0.75 * smoothstep(along - 0.12, along + 0.08, reach) + 0.35 * now_.y * step(0.6, fract(own.x * 7.3 + floor(time * 5.0) * 0.37)); }
  }
  else if (${is(KINDS.sign)}) { glow *= 0.10 + 0.95 * signs[int(own.x + 0.5)]; }
  else if (${is(KINDS.lantern)}) {
    int i = int(own.x + 0.5); vec3 at = strung[i].xyz, q = p - at; float swing = swings[i], a = 0.07 * sin(time * 1.2 + own.x) * wind + swing * 0.7 * sin(time * 6.2), b = 0.05 * cos(time * 0.9 + own.x * 2.0) * wind, s = sin(a), c = cos(a); q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); q.x += q.y * b;
    q.y += now_.x * 0.16 * (mod(own.x, 2.0) < 0.5 ? 1.0 : 0.35) * smoothstep(0.0, -0.25, q.y); p = at + q; k = int(strung[i].w + 0.5); tone = mix(color.rgb, noteTones[k], 0.35); glow *= 0.85 + 0.75 * notes[k] + 0.6 * swing;
  }
  else if (${is(KINDS.pad)}) {
    int i = int(own.x + 0.5); float lit = pads[i], down = step(1.5, lit), hit = lit - 2.0 * down; bool ear = i >= ${PADS}; float here = ear ? 0.0 : 1.0 - step(0.5, abs(mod(own.x + 0.25, 8.0) - 0.25 - now_.w));
    p -= n * 0.0; p.x += 0.045 * hit; glow *= ear ? 0.45 + 0.55 * hit : 0.10 + 0.72 * down + 0.16 * here + 0.40 * hit; tone = mix(tone, vec3(1.0, 0.95, 1.0), 0.55 * hit);
  }
  else if (${is(KINDS.bean)}) { int i = int(own.x + 0.5); float hit = beans[i]; p -= vec3(0.41, 0.91, 0.0) * 0.045 * hit; k = int(mod(own.x * 5.0, 12.0)); tone = mix(color.rgb, vec3(1.0, 0.92, 0.98), 0.6 * hit); glow *= 0.42 + 0.30 * notes[k] + 0.6 * hit; }
  else if (${is(KINDS.rail)}) {
    glow = 0.20 + 0.55 * now_.y * step(0.72, fract(sin(floor(own.x * 1.6) * 12.9 + floor(time * 9.0) * 3.7) * 437.5)); tone = mix(vec3(0.75, 0.40, 1.0), vec3(1.0, 0.45, 0.8), 0.5 + 0.5 * sin(own.x * 0.5));
    for (int i = 0; i < ${BIKES}; i++) { float d = own.x - bikes[i].x; d = (d - ${f(RAIL)} * floor(d / ${f(RAIL)} + 0.5)) * bikes[i].w; float on = (d > 0.0 ? exp(-d * d * 3.0) : exp(d * 0.42)) * bikes[i].y; int m = int(bikes[i].z + 0.5); tone = mix(tone, mix(noteTones[m], vec3(1.0), 0.25), min(1.0, on * 1.4)); glow += on; p.y += 0.05 * on; }
  }
  else if (${is(KINDS.drone)}) {
    int i = int(own.x + 0.5); float r = rolls[i].x, s = sin(r), c = cos(r); p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); s = sin(drones[i].w); c = cos(drones[i].w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + drones[i].xyz; n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); glow *= 0.55 + 0.6 * now_.y + 0.4 * rolls[i].y;
  }
  else if (${is(KINDS.button)}) { float hit = fired[int(own.x + 0.5)]; p.y -= 0.045 * hit; glow *= 0.55 + 0.45 * hit + 0.12 * sin(time * 2.0 + own.x); }
  vec4 w = world * vec4(p, 1.0); vP = w.xyz - home; vN = mat3(world) * n; vC = vec4(tone, glow); gl_Position = viewProjection * w;
}`
const PAINT = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec2 vK; uniform vec4 aim_;
${AIR}${SHOW}
void main() {
  if (vP.y > 2.6 && goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); if (!gl_FrontFacing && vK.x > 2.5) n = -n; float rim = 1.0 - max(0.0, dot(n, v)), glow = vC.a; vec3 tone = vC.rgb;
  vec3 light = vec3(0.36, 0.31, 0.48) + vec3(0.62, 0.24, 0.52) * max(0.0, dot(n, normalize(vec3(-0.45, 0.35, 0.8)))) + vec3(0.14, 0.46, 0.58) * max(0.0, dot(n, normalize(vec3(0.75, 0.3, -0.5)))) + songTone * 0.16 * max(0.0, -n.y + 0.35), c;
  if (vK.x > 1.5 && vK.x < 2.5) {
    // Blossom: petals by the thousand, and ragged where one sees past the edge of a cloud of them.
    vec3 q = vec3(vQ.x * 0.8 + vQ.z * 0.6, vQ.y * 0.9 + vQ.x * 0.44, vQ.z * 0.8 - vQ.y * 0.6) * 19.0, cell = floor(q); float a = lose(cell.xy + cell.z * 7.1), b = lose(cell.yz * 1.3 + cell.x * 3.7); vec3 r = fract(q) - 0.5; float petal = smoothstep(0.62, 0.15, length(r + (a - 0.5) * 0.4)); float near = smoothstep(26.0, 6.0, far);
    if (rim > 0.60 + 0.34 * a && far < 40.0) discard;
    float inside = 0.5 + 0.5 * n.y; c = tone * light * (0.55 + 0.55 * inside) * mix(1.0, 0.58 + (0.35 + 0.55 * a) * petal, near) + tone * glow * (0.45 + 0.55 * (1.0 - inside) + 0.60 * mix(0.35, petal * (0.4 + 0.8 * a), near)) + vec3(1.0, 0.86, 0.94) * step(0.90, b) * petal * near * (0.12 + 0.35 * glow);
  } else {
    c = tone * light * (1.0 - 0.45 * hush) + vec3(0.42, 0.26, 0.62) * rim * rim * rim * 0.40; c = mix(c, tone, min(0.92, glow)) + tone * glow * 0.24;
    // Glass that burns has a white heart.
    if (vK.x > 4.5 && vK.x < 5.5) c += vec3(1.0, 0.92, 1.0) * 0.55 * glow * smoothstep(0.55, 0.0, rim);
  }
  // What somebody points at says so.
  if (aim_.w > 0.5) { vec3 d = vP - aim_.xyz; float wide = 0.05 + length(aim_.xyz - eye) * 0.055; c += mix(tone, vec3(1.0), 0.5) * 0.42 * exp(-dot(d, d) / (wide * wide)); }
  c = far_(c * houseLights(vP, eye) + tone * 0.6 * fromShow(vP, n), way / max(far, 0.001), far, 0.7);
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
}`

// ---- The great screens: small lamps in rows, so everything on them is drawn in steps
const BOARD_VERTEX = `precision highp float; attribute vec3 position; attribute vec4 board; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; varying vec4 vB; void main() { vP = position; vB = board; gl_Position = viewProjection * vec4(position + home, 1.0); }`
const BOARD = `precision highp float;
varying vec3 vP; varying vec4 vB; uniform vec4 song; uniform vec4 scene_; uniform float bands[6];
${AIR}${SHOW}
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/** song: beat, mouth, awake, travel. Every picture is two units high, and as wide as the screen. */
vec3 singer(vec2 p, vec3 a, vec3 b) {
  p.y += 0.06 - 0.10 * song.x; p.x += 0.10 * sin(time * 0.9); float head = length(p / vec2(1.0, 0.82)) - 0.66; vec2 e = vec2(abs(p.x), p.y); float ear = max(abs(e.x - 0.44 - (e.y - 0.5) * 0.12) + (e.y - 0.5) * 0.62 - 0.24, 0.30 - e.y); float d = min(head, ear); vec3 c = a * (0.20 * smoothstep(0.03, -0.03, d) + smoothstep(0.075, 0.03, abs(d)));
  float blink = smoothstep(0.96, 1.0, sin(time * 1.7)), eye_ = length((e - vec2(0.27, 0.10)) / vec2(1.0, max(0.12, 1.35 - 1.2 * blink))) - 0.125; c = mix(c, b, smoothstep(0.03, -0.01, eye_)); c = mix(c, vec3(0.04), smoothstep(0.02, -0.01, length((e - vec2(0.27, 0.10)) / vec2(0.36, 1.35)) - 0.105) * (1.0 - blink));
  // It sings what is sung.
  float open = 0.03 + 0.17 * song.y, mouth = length((p - vec2(0.0, -0.27)) / vec2(1.15, open / 0.12)) - 0.12; c = mix(c, vec3(1.0, 0.30, 0.55), smoothstep(0.03, -0.01, mouth)); c += b * smoothstep(0.045, 0.02, min(seg(e, vec2(0.52, -0.08), vec2(0.98, 0.02)), seg(e, vec2(0.52, -0.18), vec2(0.96, -0.24)))) * 0.8; return c;
}
vec3 wheel(vec2 p, vec3 a, vec3 b) { float r = length(p), turn = atan(p.x, p.y) / 6.2831853 + 0.5 + time * 0.02, t = fract(turn) * 12.0; int k = int(min(11.0, floor(t))); float tall = 0.12 + 0.52 * notes[k], bar = smoothstep(0.5, 0.40, abs(fract(t) - 0.5)) * step(0.36, r) * smoothstep(0.38 + tall, 0.35 + tall, r); vec2 h = p / (0.24 + 0.05 * song.x); h.y -= 0.12; float heart = pow(max(0.0, h.x * h.x + h.y * h.y - 0.6), 3.0) * 1.4 - h.x * h.x * h.y * h.y * h.y; return noteTones[k] * bar * (0.55 + 0.6 * notes[k]) + b * smoothstep(0.06, -0.02, h.x * h.x + pow(h.y - 0.72 * sqrt(abs(h.x)), 2.0) - 0.8); }
vec3 signal(vec2 p, vec3 a, vec3 b) { vec3 c = vec3(0.0); for (int i = 0; i < 3; i++) { float k = float(i), y = (0.10 + 0.55 * bands[i * 2]) * sin(p.x * (2.2 + k * 1.7) - time * (1.6 + k) + k) * cos(p.x * 0.7 + time * 0.3 * (k - 1.0)); c += (i == 0 ? a : i == 1 ? b : vec3(1.0, 0.8, 0.4)) * (smoothstep(0.10, 0.02, abs(p.y - y)) + 0.22 * smoothstep(0.5, 0.0, abs(p.y - y))); } return c; }
vec3 parade(vec2 p, vec3 a, vec3 b) { p.x += song.w * 0.35; float id = floor(p.x / 1.25); vec2 q = vec2(mod(p.x, 1.25) - 0.62, p.y + 0.12 - 0.22 * song.x * mod(id, 2.0)); float d; if (mod(id, 3.0) < 0.5) { d = length(q / vec2(1.0, 0.8)) - 0.30; for (int i = 0; i < 4; i++) { float t = (float(i) - 1.5) * 0.24; d = min(d, length((q - vec2(t, 0.42 - abs(t) * 0.45)) / vec2(0.8, 1.1)) - 0.12); } } else if (mod(id, 3.0) < 1.5) { d = length(q / vec2(1.35, 0.8)) - 0.28; d = min(d, max(abs(q.y) - (q.x - 0.24) * 0.9, max(q.x - 0.55, 0.24 - q.x))); d = max(d, 0.045 - length(q - vec2(-0.2, 0.05))); } else { vec2 e = vec2(abs(q.x), q.y); d = min(length(q / vec2(1.0, 0.85)) - 0.36, max(abs(e.x - 0.25) + (e.y - 0.26) * 0.7 - 0.14, 0.2 - e.y)); d = max(d, 0.06 - length(e - vec2(0.15, 0.04))); } return mix(a, b, mod(id, 2.0)) * (smoothstep(0.03, -0.03, d) * 0.85 + 0.0); }
vec3 bars(vec2 p, float wide, vec3 a, vec3 b) { float t = clamp(p.x / wide * 0.5 + 0.5, 0.0, 0.999) * 12.0; int k = int(t); float high = 0.08 + 0.90 * notes[k], y = abs(p.y); return mix(noteTones[k], vec3(1.0), 0.15 * step(high - 0.12, y)) * smoothstep(0.5, 0.40, abs(fract(t) - 0.5)) * smoothstep(high + 0.03, high - 0.03, y) * (0.45 + 0.55 * y / high); }
vec3 play(int which, vec2 p, float wide, vec3 a, vec3 b) { if (which == 0) return singer(p, a, b); if (which == 1) return wheel(p, a, b); if (which == 2) return signal(p, a, b); if (which == 3) return parade(p, a, b); return bars(p, wide, a, b); }
void main() {
  if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 way = vP - eye; float far = length(way), rows = 34.0; vec2 p = vec2(vB.x * vB.z, vB.y), g = p * rows * 0.5, q = (floor(g) + 0.5) / rows * 2.0; vec2 in_ = fract(g) - 0.5; float dot_ = mix(smoothstep(0.52, 0.26, length(in_)) * 1.35, 0.78, smoothstep(24.0, 60.0, far));
  vec3 a = mix(vec3(0.25, 0.92, 1.0), songTone, 0.3), b = mix(vec3(1.0, 0.36, 0.75), songTone, 0.2); int which = int(vB.w + 0.5); int now = int(mod(vB.w + scene_.x, 5.0) + 0.25), was = int(mod(vB.w + scene_.x + 4.0, 5.0) + 0.25);
  // One picture is wiped away by the next.
  float wipe = step(vB.x * 0.5 + 0.5, scene_.y); vec3 c = wipe > 0.5 ? play(now, q, vB.z, a, b) : play(was, q, vB.z, a, b); c += vec3(1.0) * smoothstep(0.03, 0.0, abs(vB.x * 0.5 + 0.5 - scene_.y)) * step(scene_.y, 0.99) * 0.5;
  c = c * dot_ * (0.50 + 0.50 * song.z) + vec3(0.020, 0.014, 0.045); gl_FragColor = vec4(min(far_(c * houseLights(vP, eye) * (1.0 - 0.8 * night), way / far, far, 0.45), vec3(1.0)), 1.0);
}`

// ---- Traffic. `lane`: which axis, where across, how high, which way. `car`: where in the lane, its note, how large, and which part of it a corner is.
const TRAFFIC_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 lane; attribute vec4 car; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 noteTones[12]; uniform float notes[12]; uniform float travel; uniform float punch; uniform float share;
varying vec3 vP; varying vec4 vC; varying vec3 vU;
void main() {
  // Slower when it is quiet, a lurch for each kick, and each car a little its own pace.
  float s = fract(car.x + travel * (0.020 + 0.006 * fract(car.x * 7.0))) * 2.0 - 1.0, along = s * 62.0 * lane.w, stretch = car.z * (car.w < 0.5 ? 1.15 : 4.0 + 5.0 * punch), high = car.z * (car.w < 0.5 ? 0.42 : 0.10); int k = int(car.y + 0.5);
  float x = along + (car.w < 0.5 ? position.x * stretch : -lane.w * (0.9 * car.z + (position.x * 0.5 + 0.5) * stretch)); vec3 at = lane.x < 0.5 ? vec3(x, lane.z, lane.y) : vec3(lane.y, lane.z, x); at.y += position.y * high + 0.35 * sin(car.x * 40.0 + travel * 0.6); vP = at;
  vU = vec3(car.w < 0.5 ? position.x * lane.w : position.x * 0.5 + 0.5, position.y, car.w); vC = vec4(mix(noteTones[k], vec3(1.0, 0.55, 0.85), 0.2), (0.45 + 0.75 * notes[k]) * smoothstep(1.0, 0.86, abs(s))); gl_Position = position.z < share ? viewProjection * vec4(at + home, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`
const TRAFFIC = `precision highp float; varying vec3 vP; varying vec4 vC; varying vec3 vU;
${AIR}${SHOW}
void main() {
  vec3 c; float light = vC.a * clearOfShow(vP, eye) * houseLights(vP, eye) * exp(-length(vP - eye) * 0.006) * (1.0 - 0.7 * night);
  if (vU.z < 0.5) {
    // A small car from the side: a hull with light under it, a cabin, a lamp before and one behind.
    vec2 p = vU.xy; float hull = smoothstep(0.10, 0.0, max(abs(p.x) - 0.86 + 0.25 * max(0.0, p.y), abs(p.y + 0.18) - 0.30)), cabin = smoothstep(0.10, 0.0, max(abs(p.x + 0.10) - 0.42 + 0.45 * p.y, abs(p.y - 0.40) - 0.32));
    c = vC.rgb * (hull * 0.34 + smoothstep(0.34, 0.0, abs(p.y + 0.62)) * smoothstep(1.0, 0.4, abs(p.x)) * 0.95) + vec3(0.55, 0.85, 1.0) * cabin * 0.5 + vec3(1.0, 0.97, 0.88) * smoothstep(0.20, 0.0, length(p - vec2(0.86, -0.12))) * 1.4 + vec3(1.0, 0.16, 0.24) * smoothstep(0.18, 0.0, length(p - vec2(-0.86, -0.10))) * 1.2;
  } else c = vC.rgb * pow(1.0 - vU.x, 1.6) * (1.0 - vU.y * vU.y) * 0.62;
  gl_FragColor = vec4(c * light, 1.0);
}`

// ---- Fog out of a cannon: puffs that fly up, open and thin out
export const PUFFS = 11
const FOG_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 seed; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 across; uniform vec3 above; uniform float plumes[4]; varying vec2 vU; varying float vL; varying vec3 vP; varying float vW;
uniform vec4 cannons_[4];
void main() {
  int i = int(seed.x + 0.5); float age = plumes[i] - seed.y * 0.55, t = clamp(age / ${f(PLUME - 0.55)}, 0.0, 1.0), up = 4.3 * (1.0 - pow(1.0 - t, 2.6)) * (0.55 + 0.45 * seed.z), a = seed.w * 6.2831853, wide = 0.14 + (0.70 + 0.5 * seed.z) * sqrt(t); vP = cannons_[i].xyz + vec3(sin(a) * 0.45 * t, ${f(CANNON_HIGH)} + up, cos(a) * 0.45 * t);
  vL = age <= 0.0 || t >= 1.0 ? 0.0 : smoothstep(0.0, 0.05, t) * (1.0 - t) * (1.0 - t * 0.4); float near = length(vP - eye); vL *= smoothstep(0.5, 1.8, near); vU = position.xy; vW = seed.w; gl_Position = vL < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(vP + home + (across * position.x + above * position.y) * wide, 1.0);
}`
const FOG_PAINT = `precision highp float; varying vec2 vU; varying float vL; varying vec3 vP; varying float vW;
${AIR}${SHOW}
void main() { float r = length(vU); if (r > 1.0) discard; float puff = (1.0 - r) * (0.75 + 0.35 * sin(vU.x * 5.0 + vW * 20.0 + time * 1.3) * cos(vU.y * 4.0 - time + vW * 9.0)); vec3 tone = mix(vec3(0.75, 0.70, 0.95), mix(songTone, vP.x < 0.0 ? vec3(0.35, 0.9, 1.0) : vec3(1.0, 0.45, 0.8), 0.45), 0.55); float a = min(0.85, puff * vL * 1.5) * clearOfShow(vP, eye); gl_FragColor = vec4(tone * (0.85 + 0.30 * vU.y) * houseLights(vP, eye), a); }`

// ---- Confetti and petals
export const BITS = 38
const BITS_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 seed; attribute float which; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float time; uniform vec4 burstAt[${BURSTS}]; uniform vec4 burstHow[${BURSTS}]; uniform vec3 noteTones[12]; varying vec4 vC; varying vec2 vU; varying float vK; varying vec3 vP;
void main() {
  int i = int(which + 0.5); vec4 at = burstAt[i], how = burstHow[i]; float t = at.w, petal = how.w; vK = petal; vC = vec4(0.0); vU = position.xy; vP = at.xyz;
  if (t >= ${f(BURST_LIFE)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // Thrown out, then only falling, and fluttering all the way.
  float a = seed.x * 6.2831853, e = seed.y * 2.0 - 0.7, out_ = (petal > 0.5 ? 1.35 : 2.6) * (0.35 + 0.65 * seed.z) * (1.0 - exp(-t * (petal > 0.5 ? 1.6 : 3.2))); vec3 p = at.xyz + vec3(sin(a), e * 0.8, cos(a)) * out_; p.y -= (petal > 0.5 ? 0.42 : 0.62) * t * t / (1.0 + 0.55 * t) * (0.8 + 0.4 * seed.w); p.x += 0.16 * sin(t * 2.6 + seed.w * 30.0) * min(t, 1.0); p.y = max(p.y, 0.015);
  float turn = time * (3.0 + 5.0 * seed.w) + seed.x * 30.0, s = sin(turn), c = cos(turn), size = petal > 0.5 ? 0.055 : 0.045; if (p.y < 0.03) { s = 1.0; c = 0.0; } vec3 side = vec3(cos(a * 3.0), 0.0, sin(a * 3.0)), up = vec3(-side.z * s, c, side.x * s);
  vP = p; float left = smoothstep(${f(BURST_LIFE)}, ${f(BURST_LIFE - 1.1)}, t); vC = vec4(petal > 0.5 ? mix(vec3(1.0, 0.62, 0.84), how.rgb, 0.35) : mix(noteTones[int(seed.z * 11.99)], how.rgb, 0.25), left * (0.75 + 0.35 * abs(c))); gl_Position = viewProjection * vec4(p + home + (side * position.x + up * position.y * (petal > 0.5 ? 1.0 : 0.62)) * size * left, 1.0);
}`
const BITS_PAINT = `precision highp float; varying vec4 vC; varying vec2 vU; varying float vK; varying vec3 vP;
${AIR}${SHOW}
void main() { if (vC.a < 0.02 || goneForShow(vP, eye, gl_FragCoord.xy) || (vK > 0.5 && length(vU * vec2(1.0, 0.75) + vec2(0.0, 0.15)) > 0.72)) discard; gl_FragColor = vec4(min(vC.rgb * vC.a, vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.6), 1.0); }`

// ---- Rain: streaks that stand still in the world while whoever is there walks through them
const RAIN_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 seed; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform float fall; uniform float wet; varying vec2 vU; varying float vL; varying vec3 vP; varying float vT;
void main() {
  float box = 17.0; vec2 at = mod(seed.xy * box - eye.xz + box * 0.5, box) - box * 0.5 + eye.xz; float y = 9.0 * (1.0 - fract(fall * (0.95 + 0.25 * seed.z) + seed.w)), tall = 0.24 + 0.16 * seed.z, far = length(at - eye.xz); vec3 side = normalize(vec3(eye.z - at.y, 0.0, at.x - eye.x) + vec3(0.0001, 0.0, 0.0)); vP = vec3(at.x, y, at.y);
  vL = step(seed.z, wet) * smoothstep(0.6, 1.8, far) * smoothstep(8.5, 5.0, far) * wet; vU = position.xy; vT = seed.w; gl_Position = vL < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(vP + home + side * position.x * (0.006 + far * 0.0016) + vec3(0.0, position.y * tall, 0.0), 1.0);
}`
const RAIN_PAINT = `precision highp float; varying vec2 vU; varying float vL; varying vec3 vP; varying float vT;
${AIR}${SHOW}
void main() { vec3 tone = vT > 0.66 ? vec3(1.0, 0.55, 0.88) : vT > 0.33 ? vec3(0.45, 0.90, 1.0) : vec3(0.75, 0.70, 1.0); gl_FragColor = vec4(tone * (1.0 - abs(vU.x)) * smoothstep(1.0, -1.0, vU.y) * vL * 0.85 * clearOfShow(vP, eye) * houseLights(vP, eye), 1.0); }`

export class GardenPaint {
  readonly solid: ShaderMaterial; readonly boards: ShaderMaterial; readonly traffic: ShaderMaterial; readonly fog: ShaderMaterial; readonly bits: ShaderMaterial; readonly rain: ShaderMaterial
  constructor(paint: NeonPaint) {
    this.solid = paint.make('garden', VERTEX, PAINT, { attributes: ['position', 'normal', 'color', 'own'], uniforms: ['pads', 'beans', 'signs', 'swings', 'shakes', 'bikes', 'drones', 'rolls', 'fired', 'now_', 'roof', 'wind', 'aim_', 'strung', 'treeNotes'] }); this.solid.backFaceCulling = false
    this.boards = paint.make('boards', BOARD_VERTEX, BOARD, { attributes: ['position', 'board'], uniforms: ['song', 'scene_', 'bands'] }); this.boards.backFaceCulling = false
    this.traffic = paint.make('traffic', TRAFFIC_VERTEX, TRAFFIC, { attributes: ['position', 'lane', 'car'], uniforms: ['travel', 'punch', 'share'], kind: 'light', both: true })
    this.fog = paint.make('fog', FOG_VERTEX, FOG_PAINT, { attributes: ['position', 'seed'], uniforms: ['across', 'above', 'plumes', 'cannons_'], kind: 'holo', both: true }); this.fog.forceDepthWrite = false; this.fog.disableDepthWrite = true
    this.bits = paint.make('bits', BITS_VERTEX, BITS_PAINT, { attributes: ['position', 'seed', 'which'], uniforms: ['burstAt', 'burstHow'], both: true })
    this.rain = paint.make('rain', RAIN_VERTEX, RAIN_PAINT, { attributes: ['position', 'seed'], uniforms: ['fall', 'wet'], kind: 'light', both: true })
    this.traffic.setFloat('share', 1); this.solid.setArray4('strung', LANTERNS.flatMap(l => [...l.at, l.note])); this.solid.setFloats('treeNotes', TREES.map(t => t.note)); this.fog.setArray4('cannons_', CANNONS.flatMap(at => [...at, 0]))
  }
}
export { BOARDS, LANES, VINES }
