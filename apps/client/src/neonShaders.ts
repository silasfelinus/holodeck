// The paint of Neon Neko Underground (Conductor resonance-worlds t-018, t-022). No live lights, no
// screen passes and no pictures: every window, tile and reflection is worked out where it is seen,
// and whatever moves is moved by the graphics chip from the numbers that packages/neon/live.ts
// and wonders.ts give it once a frame. Places are in the club's own metres.
import { Constants, ShaderMaterial, Vector2, Vector3, Vector4 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { CAT, EYES, GOD } from '../../../packages/neon/cats.ts'
import { FRAME, LIMBS } from '../../../packages/neon/dancers.ts'
import { BEAMS, WAVES } from '../../../packages/neon/live.ts'
import { RINGS } from '../../../packages/neon/play.ts'
import { PAW_AT } from '../../../packages/neon/booth.ts'
import { GOD_AT, PODIUMS, ROOF, TILES, TOWERS } from '../../../packages/neon/plan.ts'
import { STARS, STAR_LINES } from '../../../packages/neon/wonders.ts'
import { DARK, SHOW, SHOW_UNIFORMS, showOn } from './theatreLight'
import type { ShowLight } from './theatreLight'

const f = (x: number) => { const s = String(Math.round(x * 1e5) / 1e5); return /[.e]/.test(s) ? s : s + '.0' }, v3 = (v: readonly number[]) => `vec3(${v.map(f).join(', ')})`
const FRONT = TOWERS.filter(t => t.band >= 0).length
const SHARED = ['world', 'viewProjection', 'home', 'eye', 'time', 'hush', 'night', 'noteTones', 'notes', 'songTone', ...SHOW_UNIFORMS]

/** What the haze over the city does to something that far off, and the colours that everything shares. */
export const AIR = `
uniform vec3 eye; uniform float time; uniform float hush; uniform float night; uniform vec3 noteTones[12]; uniform float notes[12]; uniform vec3 songTone;
float lose(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 bandTone(int i) { return i == 0 ? vec3(1.00, 0.30, 0.62) : i == 1 ? vec3(0.72, 0.38, 1.00) : i == 2 ? vec3(0.30, 0.62, 1.00) : i == 3 ? vec3(0.22, 0.92, 0.95) : i == 4 ? vec3(0.45, 1.00, 0.62) : vec3(1.00, 0.72, 0.34); }
vec3 haze(vec3 way) { float up = max(0.0, way.y); vec3 low = mix(vec3(0.36, 0.10, 0.36), vec3(0.10, 0.13, 0.34), 0.5 + 0.5 * way.x); return mix(low, vec3(0.022, 0.016, 0.070), smoothstep(0.0, 0.42, up)) * (1.0 - 0.72 * night); }
vec3 far_(vec3 c, vec3 way, float far, float much) { return mix(c, haze(way), (1.0 - exp(-far * 0.0105)) * much); }
`
const PLAIN = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; varying vec3 vP; void main() { vec4 p = world * vec4(position, 1.0); vP = p.xyz - home; gl_Position = viewProjection * p; }`

// ---- What stands
const STAND_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float paw; uniform float roof; uniform float punch;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec2 vO;
void main() {
  vec3 p = position, n = normal;
  if (own.y > 4.5 && own.y < 5.5) { float a = (paw - 0.5) * 0.9, s = sin(a), c = cos(a); vec3 at = vec3(${f(PAW_AT[0])}, ${f(PAW_AT[1] + 0.72)}, ${f(PAW_AT[2])}), q = p - at; p = at + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); }
  if (own.y > 5.5) p.y += roof;
  if (p.z > 6.6 && p.z < 8.4 && abs(p.x) > 6.2 && p.y > 0.12 && p.y < 3.3 && own.x > -0.5) p += normalize(vec3(-sign(p.x) * 0.38, 0.0, -0.92)) * punch * 0.13;
  vec4 w = world * vec4(p, 1.0); vP = w.xyz - home; vN = mat3(world) * n; vC = color; vO = own; gl_Position = viewProjection * w;
}`
const STAND = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec2 vO; uniform float bright;
${AIR}${SHOW}
void main() {
  // Lines of light overhead go out where they would lie over a film.
  if (vO.y > 5.5 && goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); float rim = 1.0 - max(0.0, dot(n, v));
  // Light from the city ahead, from the floor below, and a little from everywhere.
  vec3 light = vec3(0.34, 0.30, 0.46) + vec3(0.62, 0.24, 0.52) * max(0.0, dot(n, normalize(vec3(-0.45, 0.35, 0.8)))) + vec3(0.14, 0.46, 0.58) * max(0.0, dot(n, normalize(vec3(0.75, 0.3, -0.5)))) + songTone * 0.16 * max(0.0, -n.y + 0.35);
  vec3 c = vC.rgb * light * (1.0 - 0.45 * hush) + vec3(0.42, 0.26, 0.62) * rim * rim * rim * 0.42;
  float glow = vC.a; vec3 tone = vC.rgb;
  if (vO.y > 3.5 && vO.y < 4.5) { float wave = 0.5 + 0.5 * sin(vP.y * 5.0 - time * 2.6 + vO.x * 1.9); glow *= 0.42 + 0.42 * wave; }
  else if (vO.y > 1.5 && vO.y < 3.5) { int k = int(vO.x + 0.5); float level = notes[k] * 1.08, on = smoothstep(vO.y - 2.0 - 0.01, vO.y - 2.0 + 0.07, level); tone = noteTones[k]; glow *= 0.10 + 0.86 * on; }
  else if (vO.x > -0.5) { int k = int(mod(vO.x + 0.5, 12.0)); tone = mix(vec3(0.62, 0.44, 0.95), noteTones[k], 0.8); glow *= 0.34 + 0.82 * notes[k]; }
  else if (vO.y > 0.5) glow *= 0.88;
  c = mix(c, tone, min(0.92, glow)) + tone * glow * 0.22 * bright;
  c = far_(c * houseLights(vP, eye) + vC.rgb * fromShow(vP, n), way / max(far, 0.001), far, 0.8);
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
}`

// ---- The roof itself: wet, with the city in it, a floor of glass, and a dot that somebody points with
const FLOOR_PAINT = `precision highp float;
varying vec3 vP; uniform float bands[6]; uniform float beat; uniform float dance; uniform vec4 waves[${WAVES}]; uniform vec4 dot_; uniform vec4 small; uniform float runway; uniform float roofs[${FRONT}]; uniform vec2 rings[${RINGS}]; uniform float rains;
${AIR}${SHOW}
void main() {
  vec3 way = vP - eye; float far = length(way); way /= max(far, 0.001); vec2 p = vP.xz;
  vec2 slab = abs(fract(p / 2.2 + 0.5) - 0.5) * 2.2; float seam = smoothstep(0.035 + far * 0.002, 0.0, min(slab.x, slab.y)) * exp(-far * 0.05), grit = lose(floor(p * 9.0));
  vec3 c = vec3(0.050, 0.040, 0.094) * (0.9 + 0.18 * grit) + vec3(0.12, 0.08, 0.22) * seam;
  // The first row of the city upside down in the wet: from where the light would have come.
  float wet = smoothstep(0.32, 0.62, 0.5 + 0.25 * sin(p.x * 0.9 + 1.7 * sin(p.y * 0.31)) + 0.25 * sin(p.y * 0.7 + 2.1 * sin(p.x * 0.23))), shine = pow(1.0 - max(0.0, -way.y), 3.0);
  if (way.z > 0.02) {
    float to = (17.8 - vP.z) / way.z; vec2 hit = vec2(vP.x + way.x * to + 0.05 * sin(p.y * 4.0 + time * 0.7), -way.y * to); float i = floor(hit.x / 3.25 + 7.5);
    if (i > -0.5 && i < ${f(FRONT)} - 0.5) { int k = int(i); float high = roofs[k], bar = bands[int(mod(i + 0.25, 6.0))] * high, soft = 0.4 + to * 0.02, gap = smoothstep(1.35, 1.0, abs(hit.x - (i - 7.0) * 3.25)); c += (bandTone(int(mod(i + 0.25, 6.0))) * smoothstep(bar + soft, bar - soft, hit.y) * 0.85 + vec3(0.30, 0.18, 0.42) * smoothstep(high, high - 1.0, hit.y) * 0.35) * gap * shine * (0.32 + 0.75 * wet) * (1.0 - hush); }
  }
  // Glass, six by nine: each column a band that climbs away from the booth, every tile breathing with the beat.
  vec2 q = vec2(p.x + ${f(TILES.half)}, ${f(TILES.to)} - p.y) / ${f(TILES.size)}; float light = 0.0; vec3 tone = vec3(0.0);
  if (q.x > 0.0 && q.x < 6.0 && q.y > 0.0 && q.y < 9.0) {
    vec2 cell = floor(q), in_ = abs(fract(q) - 0.5); float edge = max(in_.x, in_.y), glass = smoothstep(0.475, 0.455 - far * 0.002, edge), line = smoothstep(0.40, 0.45, edge) * glass; int k = int(cell.x);
    float check = mod(cell.x + cell.y, 2.0), step_ = smoothstep(cell.y / 9.0 - 0.02, cell.y / 9.0 + 0.10, bands[k] * 1.05 - 0.12);
    tone = mix(bandTone(k), songTone, 0.25); light = (0.33 + dance * (0.26 * beat * (0.35 + 0.65 * check) + 0.62 * step_)) * (0.76 + 0.60 * line);
    for (int w = 0; w < ${WAVES}; w++) { float d = (length((cell + 0.5 - vec2(waves[w].x + ${f(TILES.half)}, ${f(TILES.to)} - waves[w].y) / ${f(TILES.size)})) * ${f(TILES.size)} - waves[w].z) / 0.85; float on = exp(-d * d) * waves[w].w; light += on * 0.55; tone = mix(tone, vec3(1.0, 0.82, 0.95), on * 0.5); }
    c = mix(c, vec3(0.06, 0.045, 0.12) + tone * light, glass) + tone * 0.05 * (1.0 - glass);
  } else {
    // What the glass throws on the roof beside it, and stitches of light along either side.
    vec2 out_ = max(vec2(abs(p.x) - ${f(TILES.half)}, abs(p.y) - ${f(TILES.to)}), 0.0); c += songTone * 0.10 * exp(-length(out_) * 1.3) * (0.7 + 0.3 * beat);
    float stitch = smoothstep(0.07 + far * 0.002, 0.03, abs(abs(p.x) - 3.72)) * smoothstep(0.34, 0.28, abs(fract(p.y / 0.82) - 0.5)) * step(-9.6, p.y) * step(p.y, 4.9); c += vec3(1.0, 0.45, 0.76) * stitch * (0.40 + 0.35 * runway);
  }
  // A pool of light under the small cat, and the dot it cannot leave alone.
  if (small.w > 0.01) { float d = length(p - small.xz) * (1.0 + small.y * 1.5); c += vec3(0.30, 0.85, 0.95) * exp(-d * d * 22.0) * 0.30 * small.w; }
  if (dot_.w > 0.01) { float d = length(p - dot_.xz), r = 0.035 + far * 0.0016; c += (vec3(1.0, 0.10, 0.16) * (smoothstep(r * 1.6, r, d) + 0.35 * exp(-d * d * 60.0)) + vec3(1.0, 0.75, 0.7) * smoothstep(r * 0.7, r * 0.3, d)) * dot_.w; }
  // A ring from the booth for every kick, over glass and roof alike.
  float from_ = length(p - vec2(0.0, 6.2)); for (int r = 0; r < ${RINGS}; r++) { float d = from_ - rings[r].x, on = exp(-d * d * 5.0) + 0.35 * exp(-max(0.0, -d) * 0.8) * step(d, 0.0); c += mix(songTone, vec3(1.0, 0.45, 0.85), 0.35) * on * rings[r].y * 0.62; }
  if (rains > 0.01) {
    // Drops: in every hand's breadth one now and then, and its ring.
    for (int k = 0; k < 2; k++) { vec2 g = p * (k == 0 ? 2.3 : 3.1) + float(k) * 7.7, id = floor(g), q = fract(g) - 0.5; float own = lose(id + float(k) * 31.0), t = fract(time * (0.9 + 0.4 * own) + own * 9.0), d = length(q - (vec2(lose(id + 3.0), lose(id + 5.0)) - 0.5) * 0.5) - t * 0.34; c += mix(vec3(0.35, 0.95, 1.0), vec3(1.0, 0.5, 0.85), step(0.5, own)) * smoothstep(0.035 + far * 0.003, 0.0, abs(d)) * (1.0 - t) * 0.42 * rains * exp(-far * 0.10); }
    c += vec3(0.10, 0.05, 0.16) * rains * shine;
  }
  c = far_(c * houseLights(vP, eye) + vec3(0.22, 0.20, 0.28) * fromShow(vP, vec3(0.0, 1.0, 0.0)) * (0.5 + 1.2 * shine), way, far, 1.0);
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
}`

// ---- The city. \`face\`: metres along a wall and up it, which tower, and its band; \`size\`: how wide and high the wall is.
const CITY_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 face; attribute vec2 size; uniform mat4 world; uniform mat4 viewProjection; uniform vec3 home; uniform float grow;
varying vec3 vP; varying vec3 vN; varying vec4 vF; varying vec2 vS;
void main() {
  // While it dreams the low roofs in the middle rise, or half of the cat would lie behind the booth.
  float high = normal.y > 0.5 ? position.y : size.y, more = face.w > -0.5 && grow > 0.0 ? 1.0 + grow * max(0.0, 14.2 / max(high, 0.1) - 1.0) : 1.0; vec4 p = world * vec4(position.x, position.y * more, position.z, 1.0); vF = face; vS = size; if (normal.y < 0.5) { vF.y *= more; vS.y *= more; }
  vP = p.xyz - home; vN = normal; gl_Position = viewProjection * p; }`
const CITY = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vF; varying vec2 vS; uniform float bands[6]; uniform float crests[6]; uniform float windows[12]; uniform float picture; uniform float skyline; uniform float beckoned; uniform vec2 breath;
${AIR}${SHOW}
float melt(float a, float b) { float h = max(0.0, 1.0 - abs(a - b) / 0.07); return min(a, b) - h * h * 0.0175; }
/** A cat that sleeps along the skyline with its tail round it, as somebody in the club sees it: across, and up. Its outline is in y. */
vec2 sleeper(vec2 p) {
  p.y /= 1.0 + breath.x * smoothstep(0.0, 0.2, p.y) * smoothstep(-0.2, 0.15, p.x); float d = 9.0;
  d = melt(d, (length((p - vec2(0.20, 0.115)) / vec2(1.50, 0.86)) - 0.262) * 0.86);
  d = melt(d, (length((p - vec2(0.46, 0.09)) / vec2(1.1, 0.95)) - 0.16) * 0.95);
  // Its head lies before the rest of it. Ears; one of them turns after a sound.
  float head = (length((p - vec2(-0.36, 0.125)) / vec2(1.16, 0.88)) - 0.150) * 0.88;
  for (int s = 0; s < 2; s++) { vec2 e = p - vec2(s == 0 ? -0.475 : -0.245, 0.215); e.x -= (s == 0 ? -0.22 + breath.y : 0.22) * max(0.0, e.y + 0.05); float w = 0.060 - max(0.0, e.y + 0.02) * 0.44; head = min(head, max((abs(e.x) - w) * 0.9, max(-e.y - 0.07, e.y - 0.12))); }
  // The tail comes round before it.
  float t = clamp((p.x + 0.12) / 0.80, 0.0, 1.0), tail = length(p - vec2(-0.12 + 0.80 * t, 0.022 + 0.075 * t * t + 0.012 * sin(t * 6.0))) - 0.034 + 0.008 * (1.0 - t);
  // Lines that stay dark: round the head and the tail, eyes that are shut, a nose and a mouth.
  float line = min(head > 0.0 ? abs(head - 0.010) : 9.0, tail > 0.0 && head > 0.0 ? abs(tail - 0.010) : 9.0); vec2 q = p - vec2(-0.36, 0.115);
  vec2 e = vec2(abs(q.x) - 0.080, q.y); line = min(line, max(abs(length(e) - 0.042) - 0.002, e.y)); vec2 m = vec2(abs(q.x) - 0.020, q.y + 0.050); line = min(line, max(abs(length(m) - 0.020), m.y)); line = min(line, length(q + vec2(0.0, 0.040)) - 0.004);
  return vec2(min(min(d, head), tail), line);
}
void main() {
  vec3 way = vP - eye; float far = length(way); way /= max(far, 0.001); int band = int(vF.w + 0.5); bool first = vF.w > -0.5; vec3 tone = first ? bandTone(band) : vec3(0.62, 0.40, 0.95);
  vec3 n = normalize(vN), c = vec3(0.050, 0.040, 0.105) + vec3(0.085, 0.030, 0.090) * max(0.0, -n.z) * 0.6 + vec3(0.02, 0.04, 0.06) * max(0.0, n.x);
  if (n.y > 0.5) c = vec3(0.060, 0.045, 0.115);
  else {
    float grain = first ? 1.0 : 1.55; vec2 cell = vec2(0.51, 0.70) * grain, q = vec2(vF.x, vF.y) / cell, id = floor(q), in_ = fract(q); float soft = min(0.4, far * 0.0042 / grain);
    float pane = smoothstep(0.12 - soft, 0.12 + soft, in_.x) * smoothstep(0.88 + soft, 0.88 - soft, in_.x) * smoothstep(0.16 - soft, 0.16 + soft, in_.y) * smoothstep(0.80 + soft, 0.80 - soft, in_.y) * step(cell.y * 1.02, vS.y - vF.y) * step(0.5, abs(id.y));
    float any = lose(id + vF.z * 17.0), other = lose(id * 1.7 + vF.z * 5.0 + 9.0), up = (id.y + 0.5) * cell.y;
    // People who are up late, more of them further off.
    float lit = step(first ? 0.70 : 0.54, any) * (0.55 + 0.45 * other); vec3 glow = (other > 0.72 ? vec3(0.45, 0.88, 1.0) : other > 0.4 ? vec3(1.0, 0.74, 0.44) : vec3(1.0, 0.50, 0.78)) * lit * (first ? 0.42 : 0.62);
    if (first) {
      // The building is a band of what plays: full up to where it stands, and a crest that sinks slowly.
      float high = bands[band] * vS.y, on = smoothstep(high + 0.35, high - 0.35, up) * smoothstep(-3.0, 0.0, up), crest = smoothstep(0.75, 0.25, abs(up - crests[band] * vS.y));
      glow = mix(glow, tone * (0.50 + 0.42 * up / max(high, 0.5)), on) + tone * crest * 0.42 * (1.0 - on);
    }
    glow *= 1.0 - 0.75 * hush * (1.0 - night);
    if (night > 0.001) {
      // They go out one by one; then a window here and there is a note.
      glow *= smoothstep(any * 0.8 + 0.18, any * 0.8, night); int k = int(min(11.0, floor(other * 12.0))); float woke = smoothstep(any * 0.92 + 0.02, any * 0.92 + 0.12, windows[k]) * night;
      vec2 seen = vec2(vP.x, vP.y - 1.65) / (vP.z + 4.0); vec2 cat = vP.z > 5.0 ? sleeper(vec2(seen.x, seen.y - 0.175)) : vec2(9.0);
      float inside = smoothstep(0.012, -0.012, cat.x), rim = smoothstep(0.034, 0.010, abs(cat.x + 0.012));
      glow += noteTones[k] * woke * (0.40 + 0.35 * other) * mix(1.0, 0.30, picture * step(0.0, cat.x)); vec3 fur = mix(vec3(1.0, 0.56, 0.36), vec3(1.0, 0.42, 0.72), clamp((seen.y - 0.17) * 3.4, 0.0, 1.0)) * (0.55 + 0.25 * other); fur = mix(fur, vec3(1.0, 0.86, 0.72), rim * 0.8) * (1.0 - 0.95 * smoothstep(0.013, 0.006, cat.y));
      float come = inside * picture * smoothstep(0.05, 0.3, picture * 1.3 - any * 0.3); glow = mix(glow, fur, come); c += fur * come * 0.34;
    }
    // Light runs out over the city from the paw that beckons.
    float ring = length(vP - ${v3([GOD_AT[0] - 7.6, GOD_AT[1] + 15, GOD_AT[2] - 6])}) - beckoned * 15.0; glow += mix(tone, vec3(1.0, 0.8, 0.95), 0.4) * exp(-ring * ring * 0.10) * 0.60 * exp(-beckoned * 0.8);
    c += glow * pane;
    // A line of light round the roof, and down two corners.
    float edge = max(smoothstep(0.16 + soft * 0.3, 0.05, vS.y - vF.y), first ? smoothstep(0.10, 0.03, min(vF.x, vS.x - vF.x)) * 0.55 : 0.0); c += tone * edge * (first ? 0.30 + 0.38 * skyline : 0.26) * (1.0 - 0.8 * night) * (1.0 - 0.5 * hush);
  }
  // Down in the street it is never dark.
  c = mix(c, vec3(0.62, 0.17, 0.46) * (1.0 - 0.6 * night), 0.85 * smoothstep(1.0, -27.0, vP.y));
  gl_FragColor = vec4(min(far_(c * houseLights(vP, eye), way, far, 0.85), vec3(1.0)), 1.0);
}`

// ---- The sky, with a moon that has ears, and nine stars that are not always there
const SKY = `precision highp float;
varying vec3 vP; uniform float lines; uniform float starLit[9]; uniform vec4 sweep; uniform float breathes;
${AIR}${SHOW}
float star(vec3 w, vec3 at, float size) { return smoothstep(size, size * 0.15, length(w - at)); }
float line(vec3 w, vec3 a, vec3 b) { vec3 d = b - a; float t = clamp(dot(w - a, d) / dot(d, d), 0.0, 1.0); return smoothstep(0.0036, 0.0012, length(w - a - d * t)); }
void main() {
  vec3 way = normalize(vP - eye), c = haze(way); float up = way.y;
  // Clouds that the city lights from below.
  float cloud = sin(way.x * 7.0 + 1.3 * sin(way.y * 21.0 + time * 0.02)) * sin(way.z * 5.0 + way.y * 17.0 + time * 0.013); c += vec3(0.16, 0.05, 0.17) * smoothstep(0.25, 1.0, cloud) * smoothstep(0.02, 0.12, up) * smoothstep(0.42, 0.16, up) * (1.0 - night);
  c += songTone * (0.05 + 0.15 * breathes) * smoothstep(0.55, 0.0, abs(up - 0.05)) * (0.6 + 0.4 * max(0.0, cloud)) * (1.0 - 0.9 * night);
  // Below the edge of the roof the streets glow.
  c = mix(c, vec3(0.62, 0.17, 0.46) * (1.0 - 0.6 * night), smoothstep(0.0, -0.45, up));
  // Four lights from down in the city, each leaning its own way, and lit where they meet the clouds.
  if (sweep.w > 0.01 && up > 0.0) for (int i = 0; i < 4; i++) { float k = float(i), yaw = -1.1 + k * 0.74 + 0.12 * sin(sweep.x * 0.23 + k * 2.0), lean = 0.55 * sin(sweep.x * 0.31 + k * 1.9); vec2 q = vec2(atan(way.x, way.z) - yaw - lean * up, up); float wide = 0.010 + 0.075 * up, core = 1.0 - abs(q.x) / wide; if (core > 0.0) c += mix(i == 0 || i == 2 ? vec3(0.35, 0.80, 1.0) : vec3(1.0, 0.50, 0.85), songTone, 0.3) * core * core * smoothstep(0.75, 0.05, up) * sweep.w * (0.30 + 0.45 * max(0.0, cloud)); }
  vec2 g = vec2(atan(way.x, way.z) * 38.0, up * 46.0), cell = floor(g), q = fract(g) - 0.5; float any = lose(cell), r = 0.05 + 0.09 * lose(cell + 3.0);
  c += vec3(0.85, 0.88, 1.0) * step(0.90 - 0.14 * night, any) * smoothstep(r, r * 0.2, length(q - (vec2(lose(cell + 7.0), lose(cell + 11.0)) - 0.5) * 0.6)) * smoothstep(0.10, 0.35, up) * (0.45 + 0.35 * sin(time * (0.4 + any) + any * 40.0)) * (0.7 + 0.5 * night);
  vec3 m = normalize(vec3(-0.46, 0.30, 0.84)), a = normalize(cross(vec3(0.0, 1.0, 0.0), m)), b = cross(m, a); vec2 p = vec2(dot(way, a), dot(way, b)) / 0.082;
  if (dot(way, m) > 0.9) {
    float ears = 9.0; for (int s = 0; s < 2; s++) { vec2 e = vec2(abs(p.x) - 0.60, p.y - 0.62); e.x -= e.y * 0.16; ears = max(abs(e.x) + e.y * 0.42 - 0.34, -e.y - 0.2); } float disc = min(length(p) - 1.0, ears), on = smoothstep(0.03, -0.03, disc);
    vec3 pale = mix(vec3(1.0, 0.80, 0.92), vec3(0.98, 0.93, 0.80), 0.5 + 0.5 * p.y) * (0.86 - 0.16 * smoothstep(0.35, 0.10, length(p - vec2(-0.32, 0.22))) - 0.13 * smoothstep(0.30, 0.12, length(p - vec2(0.38, -0.30))) - 0.10 * smoothstep(0.22, 0.08, length(p - vec2(0.12, 0.45))));
    c = mix(c + vec3(0.42, 0.20, 0.42) * exp(-max(0.0, disc) * 1.7) * 0.42, pale, on);
  }
  if (lines > 0.001 || starLit[0] > 0.001) {
${STARS.map((s, i) => { const l = Math.hypot(...s); return `    vec3 s${i} = ${v3(s.map(v => v / l))}; c += vec3(1.0, 0.92, 0.80) * (star(way, s${i}, 0.012) + 0.35 * star(way, s${i}, 0.034)) * starLit[${i}];` }).join('\n')}
    float l = 0.0; ${STAR_LINES.map(([a, b]) => `l = max(l, line(way, s${a}, s${b}));`).join(' ')} c += vec3(0.62, 0.86, 1.0) * l * lines * 0.8;
  }
  gl_FragColor = vec4(min(c * houseLights(vP, eye), vec3(1.0)), 1.0);
}`

// ---- Holograms
const HOLO = `
/** Lines that a projector leaves, too fine to be seen from far away. */
float scan(float y, float every, float far) { return 1.0 - 0.22 * smoothstep(0.35, 0.65, abs(fract(y / every - time * 0.7) - 0.5) * 2.0) * smoothstep(every * 900.0, every * 300.0, far); }
`
/** Eyes drawn on a head: \`q\` in units of the head from its middle. rgb, and how much of an eye there is. */
const EYE = `
/** A cat's mouth: two small bows under the nose. In units of the head. */
float smile_(vec3 q) { vec2 m = vec2(abs(q.x) - 0.125, q.y + 0.335); return q.z < 0.3 ? 0.0 : max(smoothstep(0.032, 0.014, abs(length(m) - 0.125)) * step(m.y, 0.03), smoothstep(0.022, 0.010, abs(q.x)) * step(-0.34, q.y) * step(q.y, -0.2)); }
vec4 eyes_(vec3 q, float open, vec2 gaze, vec3 tone) {
  float side = q.x < 0.0 ? -1.0 : 1.0; vec2 e = vec2(abs(q.x) - ${f(EYES.x)}, q.y - ${f(EYES.y)}); float tilt = 0.24; e = vec2(e.x * cos(tilt) + e.y * sin(tilt), -e.x * sin(tilt) + e.y * cos(tilt));
  float high = ${f(EYES.high)} * max(open, 0.05), a = abs(e.x) / ${f(EYES.wide)}, arch = high * sqrt(max(0.0, 1.0 - a * a)) * (1.0 - 0.35 * a), d = abs(e.y) - arch; if (q.z < 0.2 || a > 1.25) return vec4(0.0);
  float in_ = smoothstep(0.012, -0.012, d) * step(a, 1.0), lid = smoothstep(0.050, 0.018, abs(d)) * smoothstep(1.22, 1.0, a);
  vec2 g = e - vec2(gaze.x * side, gaze.y); float slit = smoothstep(0.014, -0.010, abs(g.x) - 0.045 * sqrt(max(0.0, 1.0 - g.y * g.y / 0.040))), glint = smoothstep(0.034, 0.018, length(g - vec2(0.055 * side, 0.075)));
  vec3 iris = mix(tone, vec3(1.0, 0.93, 0.55), smoothstep(0.24, 0.02, length(g))) * (0.72 + 0.5 * smoothstep(-0.2, 0.15, e.y)); iris = mix(iris, vec3(0.02, 0.0, 0.05), slit) + vec3(1.0) * glint;
  return vec4(mix(vec3(0.05, 0.0, 0.10), iris, in_), max(in_, lid * 0.9));
}
`
const CAT_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute vec4 place; attribute vec4 gait; attribute vec4 look;
uniform mat4 viewProjection; uniform vec3 home; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vL; varying vec3 vQ;
void turn(inout vec3 p, inout vec3 n, vec3 at, float a) { float s = sin(a), c = cos(a); vec3 q = p - at; p = at + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); }
void main() {
  // place: where, and its yaw. gait: where in a stride, how large the stride is, how far it sits, and its pitch. look: size, how much there is of it, tone, and where its head is turned.
  vec3 p = position, n = normal; float part = own.x, along = own.y, t = gait.x * 6.2831853, go = gait.y, sit = gait.z; const vec3 hip = ${v3(CAT.hip)}, shoulder = ${v3(CAT.shoulder)}, neck = ${v3(CAT.neck)}, rump = ${v3(CAT.rump)};
  bool leg = part > 1.5 && part < 5.5, hind = part > 3.5; float other = mod(part, 2.0);
  if (leg) {
    // At a walk each leg in its turn; at a run the front pair and then the hind pair, stretched out and gathered in.
    float walk = sin(t + (hind ? 1.5708 : 0.0) + other * 3.14159) * 0.55, run = sin(t + (hind ? 2.9 : 0.0) + other * 0.45) * 1.05, a = mix(walk, run, smoothstep(0.35, 0.9, go)) * min(1.0, go * 1.6), lift = max(0.0, cos(t + (hind ? 1.5708 : 0.0) + other * 3.14159)) * 0.05 * go;
    turn(p, n, hind ? vec3(p.x, hip.y, hip.z) : vec3(p.x, shoulder.y, shoulder.z), -a * smoothstep(0.0, 0.35, along)); p.y += lift * along;
  }
  if (part > 5.5) { float sway = sin(time * 2.1 - along * 2.4 + look.z * 9.0) * 0.13 * along * along; p.x += sway; p.y -= sit * along * 0.30 * (1.0 - 0.5 * along); p.z += sit * along * 0.05; turn(p, n, rump, go * 0.7 * along); }
  if (part > 0.5 && part < 1.5) { float a = look.w, s = sin(a), c = cos(a); vec3 q = p - neck; p = neck + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); turn(p, n, neck, 0.35 * go - gait.w * 0.5); }
  // Sitting: its chest comes up over its hips, its front legs stay upright and its hind legs fold.
  if (sit > 0.001) {
    float a = sit * 0.86, k = part < 0.5 ? smoothstep(-0.20, 0.02, p.z) : part < 1.5 || (leg && !hind) ? 1.0 : 0.0; vec3 q = p, m = n; turn(q, m, hip, -a);
    if (leg && !hind) { vec3 top = shoulder, tn = n; turn(top, tn, hip, -a); q = vec3(p.x, top.y - (shoulder.y - p.y) * (top.y - 0.14 * sit) / shoulder.y, top.z + (p.z - shoulder.z)); m = n; }
    if (part > 0.5 && part < 1.5) { vec3 mid = vec3(0.0, 0.44, 0.27), mn = n; turn(mid, mn, hip, -a); q = mid + (p - vec3(0.0, 0.44, 0.27)); m = n; }
    p = mix(p, q, k); n = normalize(mix(n, m, k)); if (leg && hind) { p.y = mix(p.y, 0.14 + p.y * 0.52, sit); p.z += sit * 0.09 * along; p.x *= 1.0 + 0.3 * sit; } p.y -= 0.14 * sit;
  }
  // Crouched to spring, or in the air: its whole body follows.
  p.y -= max(0.0, -gait.y) * 0.10 * smoothstep(0.05, 0.3, p.y); if (part < 1.5 && go > 0.0) p.y += 0.018 * go * cos(t * 2.0);
  if (abs(gait.w) > 0.001) turn(p, n, vec3(0.0, 0.26, 0.0), -gait.w);
  vQ = p; p *= look.x; float s = sin(place.w), c = cos(place.w); vP = place.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); vC = color; vL = look;
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const CAT_PAINT = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vL; varying vec3 vQ; uniform vec2 blink;
${AIR}${SHOW}${HOLO}
void main() {
  if (vL.y < 0.01 || goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); float rim = 1.0 - abs(dot(n, v));
  int k = int(mod(vL.z * 12.0 + 0.5, 12.0)); vec3 tone = mix(noteTones[k], mix(vec3(0.30, 0.90, 1.0), vec3(1.0, 0.45, 0.80), smoothstep(0.1, 0.62, vQ.y)), vL.x < 2.0 ? 0.85 : 0.30);
  vec3 c = tone * (0.17 + 0.20 * vC.r + 0.95 * rim * rim + 0.62 * vC.g) + vec3(1.0, 0.42, 0.72) * vC.b * 0.55 + tone * 0.30 * notes[k];
  if (vC.a > 0.95) c = vC.r > 0.5 ? mix(tone * 0.5, vec3(0.92, 1.0, 0.72), blink.x) : vec3(0.02); else c += vC.a * vec3(0.7, 0.9, 1.0) * 0.5;
  c *= scan(vP.y, 0.011 * vL.x, far); float a = clamp(0.62 + 0.40 * max(rim, vC.g) + vC.a, 0.0, 1.0) * vL.y * (vL.x > 1.4 ? smoothstep(0.5, 1.6, far) : 1.0);
  gl_FragColor = vec4(min(c, vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.6), a);
}`

/** A head that floats, looks about, and can be touched. \`place\`: where, and its yaw. \`look\`: size, pitch, how far its eyes are open, and how far it has still to spin. */
const HEAD_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec4 place; attribute vec4 look; uniform mat4 viewProjection; uniform vec3 home;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec4 vL;
void main() {
  vec3 p = position, n = normal; vQ = p; float a = look.y, s = sin(a), c = cos(a); p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  a = place.w + look.w * look.w * (3.0 - 2.0 * look.w) * 6.2831853; s = sin(a); c = cos(a); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * look.x * (1.0 + 0.12 * sin(look.w * 3.14159)); vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  vP = place.xyz + p; vC = color; vL = look; gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const HEAD = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec4 vL; uniform vec2 winks;
${AIR}${SHOW}${HOLO}${EYE}
void main() {
  if (goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); float rim = 1.0 - abs(dot(n, v)); bool left = vP.x < 0.0;
  vec3 tone = left ? vec3(0.24, 0.90, 0.95) : vec3(1.0, 0.42, 0.74); tone = mix(tone, songTone, 0.25);
  vec3 c = tone * (0.15 + 0.20 * vC.r + 0.90 * rim * rim + 0.55 * vC.g) + vec3(1.0, 0.45, 0.75) * vC.b * 0.55 + vC.a * vec3(0.8, 0.95, 1.0) * 0.5;
  float wink = left ? winks.x : winks.y, open = vQ.x > 0.0 && wink > 0.0 ? 0.0 : vL.z; vec4 e = eyes_(vQ, open, vec2(0.0), left ? vec3(1.0, 0.62, 0.90) : vec3(0.45, 1.0, 0.95)); c = mix(c * scan(vP.y, 0.021, far) + vec3(1.0, 0.72, 0.92) * 0.55 * smile_(vQ), e.rgb, e.a);
  gl_FragColor = vec4(min(c, vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.6), clamp(0.60 + 0.4 * max(rim, vC.g) + e.a + vC.a, 0.0, 1.0));
}`

const DANCERS = PODIUMS.length
const DANCER_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own; attribute float who;
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform vec4 stand[${DANCERS}]; uniform vec4 pose[${DANCERS}]; uniform vec4 more[${DANCERS}]; uniform vec3 ways[${DANCERS * LIMBS}];
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying float vW; varying float vH; varying float vS;
/** Turns something that hangs straight down until it points that way. */
vec3 toward(vec3 q, vec3 way) { vec3 w = vec3(-way.z, 0.0, way.x); float c = -way.y; vec3 x = cross(w, q); return q + x + cross(w, x) / max(1.0 + c, 0.02); }
void main() {
  int i = int(who + 0.5); vec3 p = position, n = normal; float part = own.x; vec4 at = stand[i], hips = pose[i], m = more[i];
  const vec3 S = ${v3(FRAME.shoulder)}, H = ${v3(FRAME.hip)};
  if (part > 1.5 && part < 9.5) {
    int limb = int(part - 1.5); float side = p.x < 0.0 ? -1.0 : 1.0; bool arm = part < 5.5, lower = mod(part, 2.0) > 0.5; int k = i * ${LIMBS} + (arm ? 0 : 4) + (side < 0.0 ? 0 : 2); vec3 root = arm ? vec3(side * S.x, S.y, S.z) : vec3(side * H.x, H.y, H.z), U = ways[k], F = ways[k + 1]; float first = arm ? ${f(FRAME.upper)} : ${f(FRAME.thigh)};
    vec3 joint = root + vec3(0.0, -first, 0.0); if (!arm) root += hips.xyz;
    // A foot stays level, whatever its shin does.
    if (lower) { bool sole = !arm && p.y < 0.10; vec3 q = p - joint, base = root + U * first; vec3 ankle = vec3(0.0, -${f(FRAME.shin - 0.05)}, 0.0); p = sole ? base + toward(ankle, F) + (q - ankle) : base + toward(q, F); if (!sole) n = toward(n, F); }
    else { p = root + toward(p - (arm ? root : root - hips.xyz), U); n = toward(n, U); }
  } else if (part > 9.5) p.x += sin(time * 2.2 - own.y * 2.6 + who) * 0.10 * own.y;
  // Her body leans over her hips, and takes her arms and her head along.
  if (part < 5.5 || part > 9.5) { float up = smoothstep(0.80, 1.35, p.y); p += hips.xyz; float a = -m.x * up, s = sin(a), c = cos(a); vec2 q = p.xy - vec2(hips.x, 0.95); p.xy = vec2(hips.x, 0.95) + vec2(q.x * c - q.y * s, q.x * s + q.y * c); a = m.y * up; s = sin(a); c = cos(a); q = p.yz - vec2(0.95, 0.0); p.yz = vec2(0.95, 0.0) + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  vH = position.y; float big = 1.16, a = at.w + m.z, s = sin(a), c = cos(a); vP = at.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * big; vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); vC = color; vW = who; vS = hips.w;
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const DANCER = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying float vW; varying float vH; varying float vS;
${AIR}${SHOW}${HOLO}
void main() {
  // She is drawn from her feet up when she comes, and goes the same way.
  if (vH / 1.8 > vS || goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); float rim = 1.0 - abs(dot(n, v)); int k = int(vW + 0.5) * 3;
  vec3 a = mod(vW + 0.25, 2.0) < 1.0 ? vec3(0.26, 0.86, 1.0) : vec3(1.0, 0.40, 0.76), b = mod(vW + 0.25, 2.0) < 1.0 ? vec3(0.62, 0.42, 1.0) : vec3(1.0, 0.72, 0.36), tone = mix(b, a, smoothstep(0.2, 1.5, vH));
  vec3 c = tone * (0.15 + 0.24 * vC.r + 1.0 * rim * rim) + mix(vec3(1.0), noteTones[k], 0.7) * vC.g * (0.42 + 0.45 * notes[k]) + vec3(1.0, 0.45, 0.8) * vC.b * 0.6 + vC.a * vec3(0.75, 0.95, 1.0) * 0.55; c *= scan(vP.y, 0.024, far);
  gl_FragColor = vec4(min(c, vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.6), clamp(0.56 + 0.44 * max(rim, vC.g) + vC.a, 0.0, 1.0));
}`

// ---- The Neon Cat God. Its own metres; \`made\` and \`kept\` are how far up it is there already, and still.
const GOD_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform vec4 rises; uniform vec4 turns;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec2 vO;
void tip(inout vec3 p, inout vec3 n, vec3 at, float yaw, float pitch) { vec3 q = p - at; float s = sin(pitch), c = cos(pitch); q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); s = sin(yaw); c = cos(yaw); p = at + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); }
void main() {
  vec3 p = position, n = normal; float part = own.x; vQ = (p - ${v3(GOD.head)}) / ${f(GOD.half)};
  if (part > 1.5 && part < 2.5) tip(p, n, ${v3(GOD.elbow)}, 0.0, (turns.z - 0.15) * -0.62 + 0.62 * (1.0 - rises.w));
  if (part > 2.5 && part < 3.5) { p.x += sin(time * 0.7 - own.y * 3.4 + step(0.0, p.x) * 1.4) * 2.0 * own.y * own.y; p.z += cos(time * 0.5 - own.y * 2.0) * 1.2 * own.y; }
  if (part < 0.5) tip(p, n, ${v3(GOD.neck)}, turns.x * own.y, turns.y * own.y + turns.w * own.y); else if (part < 1.5) tip(p, n, ${v3(GOD.neck)}, turns.x, turns.y + turns.w);
  if (part > 4.5) { float a = 0.22 * sin(time * 1.9) * (0.3 + turns.z); p.x += sin(a) * 1.0; }
  if (part > 3.5 && part < 4.5) { float a = time * 0.05; vec2 q = p.xy - ${`vec2(${f(GOD.halo.at[0])}, ${f(GOD.halo.at[1])})`}; p.xy = ${`vec2(${f(GOD.halo.at[0])}, ${f(GOD.halo.at[1])})`} + q; }
  p.y += 0.16 * sin(time * 0.9) * smoothstep(4.0, 10.0, p.y) - rises.x;
  vO = own; vC = color; vN = vec3(-n.x, n.y, -n.z); vP = ${v3(GOD_AT)} + vec3(-p.x, p.y, -p.z); gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const GOD_PAINT = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vQ; varying vec2 vO; uniform vec4 rises; uniform vec4 stare;
${AIR}${SHOW}${HOLO}${EYE}
void main() {
  // Built from below, line by line; and at the end it goes the same way, in crumbs.
  float y = vP.y - ${f(GOD_AT[1])} + rises.x, top = rises.y * ${f(GOD.tall + 3)}, crumb = lose(floor(vec2(vP.x + vP.z, y) * 1.6)), bottom = (1.0 - rises.z) * ${f(GOD.tall + 5)} - 1.0 + (crumb - 0.5) * 3.0 * step(rises.z, 0.999); bool ring = vO.x > 3.5 && vO.x < 4.5;
  if (y > top || (rises.z < 0.999 && y < bottom) || goneForShow(vP, eye, gl_FragCoord.xy)) discard;
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001); float rim = 1.0 - abs(dot(n, v)), edge = pow(rim, 2.6), up = smoothstep(2.0, 24.0, y);
  vec3 tone = mix(vec3(0.62, 0.22, 1.0), mix(vec3(1.0, 0.28, 0.70), vec3(0.30, 0.90, 1.0), smoothstep(0.55, 1.0, up)), smoothstep(0.0, 0.5, up)); int k = int(mod(floor(y * 0.62 + (vP.x < 0.0 ? 6.0 : 0.0)), 12.0));
  float contour = smoothstep(0.42, 0.5, abs(fract(y * 1.15) - 0.5)), front = exp(-max(0.0, top - y) * 0.55) * step(rises.y, 0.999), last = exp(-max(0.0, y - bottom) * 0.6) * step(rises.z, 0.999);
  vec3 c = vec3(0.060, 0.022, 0.135) + tone * (0.06 + 0.10 * vC.r + 0.95 * edge + 0.13 * contour); float a = 0.80 + 0.2 * edge;
  if (ring) { int j = int(vO.y + 0.5); c = mix(vec3(0.75, 0.55, 1.0), noteTones[j], 0.85) * (0.30 + 0.85 * notes[j]) * vC.r; a = 0.95; }
  else {
    c += mix(tone, noteTones[k], 0.65) * vC.g * (0.34 + 0.75 * notes[k]) + (vO.x > 4.5 || (vO.x < 0.5 && vC.a > 0.3) ? vec3(1.0, 0.76, 0.34) * (0.55 + 0.3 * vC.r) : vec3(1.0, 0.48, 0.78) * 0.62) * vC.b + vC.a * vec3(1.0, 0.80, 0.50) * (vO.x > 4.5 ? 0.62 : 0.0) + vC.a * (vO.x < 1.5 && vO.x > 0.5 ? vec3(0.8, 0.95, 1.0) * 0.6 : vec3(0.0));
    c *= 1.0 - 0.10 * smoothstep(0.3, 0.7, abs(fract(y * 4.6 - time * 0.5) - 0.5) * 2.0);
    if (vO.x > 0.5 && vO.x < 1.5) { vec4 e = eyes_(vQ, stare.x, stare.yz, vec3(0.32, 1.0, 0.92)); c = mix(c + vec3(1.0, 0.72, 0.92) * 0.62 * smile_(vQ), e.rgb * 1.05, e.a); }
  }
  c += mix(tone, vec3(1.0), 0.45) * (front * (0.35 + 0.65 * contour) + last * 0.7);
  gl_FragColor = vec4(min(far_(c, way / far, far, 0.22), vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.5), a * stare.w);
}`

// ---- Pixels, beams, rings and glitter
const PIXEL_VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 at; attribute float which; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform float drop; uniform float night; varying vec3 vP; varying vec3 vN; varying float vI; varying float vL;
void main() { float a = time * (0.6 + 0.5 * fract(which * 0.37)) + which, s = sin(a), c = cos(a), size = 0.052 + 0.030 * fract(which * 0.618) + 0.02 * drop; vec3 p = position, n = normal; p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); vN = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); vP = at.xyz + p * size * min(1.0, at.w * 1.6) * (1.0 - 0.85 * night); vI = which; vL = at.w; gl_Position = viewProjection * vec4(vP + home, 1.0); }`
const PIXEL = `precision highp float; varying vec3 vP; varying vec3 vN; varying float vI; varying float vL;
${AIR}${SHOW}
void main() { if (vL < 0.02 || goneForShow(vP, eye, gl_FragCoord.xy)) discard; int k = int(mod(vI + 0.25, 12.0)); vec3 tone = mix(bandTone(int(mod(vI + 0.25, 6.0))), noteTones[k], 0.45); gl_FragColor = vec4(min(tone * (0.55 + 0.30 * max(0.0, normalize(vN).y) + 0.35 * notes[k]) * (0.6 + 0.5 * vL), vec3(1.0)), 1.0); }`
const BEAM_VERTEX = `precision highp float;
attribute vec3 position; uniform mat4 viewProjection; uniform vec3 home; uniform vec3 eye; uniform vec3 from[${BEAMS}]; uniform vec4 to[${BEAMS}]; varying vec2 vU; varying float vI; varying float vL; varying vec3 vP;
void main() { int i = int(position.z + 0.5); vec3 a = from[i], b = to[i].xyz, d = normalize(b - a), at = mix(a, b + d * 1.5, position.y), side = normalize(cross(d, eye - at)); float far = length(eye - at); vP = at + side * position.x * (0.035 + far * 0.0014); vU = vec2(position.x, position.y); vI = position.z; vL = to[i].w; gl_Position = viewProjection * vec4(vP + home, 1.0); }`
const BEAM = `precision highp float; varying vec2 vU; varying float vI; varying float vL; varying vec3 vP;
${AIR}${SHOW}
void main() { float core = 1.0 - abs(vU.x); vec3 tone = mod(vI + 0.25, 2.0) < 1.0 ? vec3(0.28, 0.95, 1.0) : vec3(1.0, 0.32, 0.72); float near = smoothstep(0.4, 1.6, length(vP - eye)); gl_FragColor = vec4((tone * core * core + vec3(0.5) * pow(core, 6.0)) * vL * (1.0 - 0.75 * vU.y) * near * clearOfShow(vP, eye) * houseLights(vP, eye), 1.0); }`
const HOOP_VERTEX = `precision highp float;
attribute vec3 position; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform vec4 hoopAt[3]; uniform vec4 hoopUp[3]; varying float vA; varying float vI; varying vec3 vP; varying float vR;
void main() { int i = int(position.z + 0.5); vec3 up = normalize(hoopUp[i].xyz), x = normalize(cross(abs(up.y) > 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), up)), z = cross(up, x); float a = position.x + time * (0.12 + 1.6 * hoopUp[i].w) * (i == 1 ? -1.0 : 1.0), thick = mix(0.026, 0.016, hoopUp[i].w); vec3 out_ = x * sin(a) + z * cos(a); vP = hoopAt[i].xyz + out_ * (hoopAt[i].w + cos(position.y) * thick) + up * sin(position.y) * thick; vA = position.x; vI = position.z; vR = hoopUp[i].w; gl_Position = viewProjection * vec4(vP + home, 1.0); }`
const HOOP = `precision highp float; varying float vA; varying float vI; varying vec3 vP; varying float vR; uniform float sure;
${AIR}${SHOW}
void main() { if (goneForShow(vP, eye, gl_FragCoord.xy)) discard; float t = fract(vA / 6.2831853) * 12.0; int k = int(min(11.0, floor(t))); float gap = smoothstep(0.5, 0.42, abs(fract(t) - 0.5)); gl_FragColor = vec4(min(mix(vec3(0.30, 0.22, 0.50), noteTones[k], 0.4 + 0.6 * max(sure, vR)) * (0.34 + 0.72 * notes[k] + 0.30 * vR) * (0.35 + 0.65 * gap) * (1.0 - 0.6 * night), vec3(1.0)) * mix(1.0, houseLights(vP, eye), 0.6), 1.0); }`
const GLITTER_VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 seed; uniform mat4 viewProjection; uniform vec3 home; uniform float time; uniform vec3 across; uniform vec3 above; uniform vec4 rises; varying vec2 vU; varying vec3 vC;
void main() {
  // While the god is made they stream up to where it is being made; when it goes they fall over the club, slowly.
  float falls = 1.0 - rises.z, t = fract(time * (0.05 + 0.05 * seed.w) + seed.y), a = seed.x * 6.2831853; vec3 up = vec3(sin(a) * (5.0 + 9.0 * seed.z), t * (rises.y * ${f(GOD.tall)} + 2.0) - 1.0, 27.0 - abs(cos(a)) * (5.0 + 5.0 * seed.z)), down = vec3((seed.x - 0.5) * 34.0 + sin(time * 0.6 + seed.y * 40.0) * 0.8, 19.0 - 19.5 * t, -9.0 + 32.0 * seed.z);
  float rise = smoothstep(0.02, 0.10, rises.y) * smoothstep(1.0, 0.92, rises.y), fall = smoothstep(0.05, 0.3, falls); vec3 p = fall > 0.0 ? down : up; float lit = max(rise, fall) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.85, t) * (0.6 + 0.4 * sin(time * 3.0 + seed.w * 50.0)), size = (0.05 + 0.10 * seed.w * seed.w) * (fall > 0.0 ? 0.55 : 1.6);
  vC = mix(vec3(1.0, 0.45, 0.80), seed.w > 0.5 ? vec3(0.40, 0.95, 1.0) : vec3(1.0, 0.82, 0.45), step(0.35, seed.z)) * lit; vU = position.xy; gl_Position = lit < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(p + home + (across * position.x + above * position.y) * size, 1.0);
}`
const GLITTER = `precision highp float; varying vec2 vU; varying vec3 vC; void main() { float d = abs(vU.x) + abs(vU.y), r = length(vU); float s = max(smoothstep(1.0, 0.0, d * 1.3), smoothstep(0.10, 0.0, min(abs(vU.x), abs(vU.y))) * smoothstep(1.0, 0.1, r) * 0.7); if (s < 0.01) discard; gl_FragColor = vec4(vC * s, 1.0); }`

export type Extra = { uniforms?: string[]; attributes: string[]; /** Light that is added, or a hologram that covers what is behind it. */ kind?: 'light' | 'holo'; both?: boolean }
export class NeonPaint {
  readonly stand: ShaderMaterial; readonly floor: ShaderMaterial; readonly city: ShaderMaterial; readonly sky: ShaderMaterial; readonly cat: ShaderMaterial; readonly head: ShaderMaterial
  readonly dancer: ShaderMaterial; readonly god: ShaderMaterial; readonly pixel: ShaderMaterial; readonly beam: ShaderMaterial; readonly hoop: ShaderMaterial; readonly glitter: ShaderMaterial
  private readonly made: ShaderMaterial[] = []
  private readonly scene: Scene
  private readonly home: Vector3
  constructor(scene: Scene, home: Vector3) {
    this.scene = scene; this.home = home
    const solid = ['position', 'normal', 'color', 'own']
    this.stand = this.make('stand', STAND_VERTEX, STAND, { attributes: solid, uniforms: ['paw', 'roof', 'bright', 'punch'] })
    this.floor = this.make('floor', PLAIN, FLOOR_PAINT, { attributes: ['position'], uniforms: ['bands', 'beat', 'dance', 'waves', 'dot_', 'small', 'runway', 'roofs', 'rings', 'rains'] })
    this.city = this.make('city', CITY_VERTEX, CITY, { attributes: ['position', 'normal', 'face', 'size'], uniforms: ['bands', 'crests', 'windows', 'picture', 'skyline', 'beckoned', 'breath', 'grow'] })
    this.sky = this.make('sky', PLAIN, SKY, { attributes: ['position'], uniforms: ['lines', 'starLit', 'sweep', 'breathes'], both: true })
    this.cat = this.make('cat', CAT_VERTEX, CAT_PAINT, { attributes: [...solid, 'place', 'gait', 'look'], uniforms: ['blink'], kind: 'holo' })
    this.head = this.make('head', HEAD_VERTEX, HEAD, { attributes: ['position', 'normal', 'color', 'place', 'look'], uniforms: ['winks'], kind: 'holo' })
    this.dancer = this.make('dancer', DANCER_VERTEX, DANCER, { attributes: [...solid, 'who'], uniforms: ['stand', 'pose', 'more', 'ways'], kind: 'holo', both: true })
    this.god = this.make('god', GOD_VERTEX, GOD_PAINT, { attributes: solid, uniforms: ['rises', 'turns', 'stare'], kind: 'holo' })
    this.pixel = this.make('pixel', PIXEL_VERTEX, PIXEL, { attributes: ['position', 'normal', 'at', 'which'], uniforms: ['drop'] })
    this.beam = this.make('beam', BEAM_VERTEX, BEAM, { attributes: ['position'], uniforms: ['from', 'to'], kind: 'light', both: true })
    this.hoop = this.make('hoop', HOOP_VERTEX, HOOP, { attributes: ['position'], uniforms: ['hoopAt', 'hoopUp', 'sure'] })
    this.glitter = this.make('glitter', GLITTER_VERTEX, GLITTER, { attributes: ['position', 'seed'], uniforms: ['across', 'above', 'rises'], kind: 'light', both: true })
    this.stand.setFloat('bright', 1); this.floor.setFloats('roofs', TOWERS.filter(t => t.band >= 0).map(t => t.high))
  }
  make(name: string, vertexSource: string, fragmentSource: string, { attributes, uniforms = [], kind, both }: Extra) {
    const m = new ShaderMaterial('neko-' + name, this.scene, { vertexSource, fragmentSource }, { attributes, uniforms: [...SHARED, ...uniforms], needAlphaBlending: !!kind })
    if (kind === 'light') { m.alphaMode = Constants.ALPHA_ONEONE; m.disableDepthWrite = true } else if (kind) { m.alphaMode = Constants.ALPHA_COMBINE; m.forceDepthWrite = true }
    // Its own far side would shine through a hologram: what is nearest is found first.
    if (name === 'god' || name === 'cat') m.needDepthPrePass = true
    if (both) m.backFaceCulling = false
    m.setVector3('home', this.home); m.setArray3('noteTones', new Array(36).fill(1)); m.setFloats('notes', new Array(12).fill(0)); m.setVector3('songTone', new Vector3(1, 0.5, 0.9)); m.setFloat('hush', 0); m.setFloat('night', 0); m.setFloat('time', 0); m.onBindObservable.add(() => { const eye = this.scene.activeCamera?.globalPosition; if (eye) m.getEffect()?.setFloat3('eye', eye.x - this.home.x, eye.y - this.home.y, eye.z - this.home.z) }); m.setVector3('eye', new Vector3(0, 1.65, 0)); showOn([m], DARK)
    this.made.push(m)
    return m
  }
  tones(tones: number[]) { for (const m of this.made) m.setArray3('noteTones', tones) }
  /** What all of them hear and see, once a frame. */
  hear(time: number, notes: number[], song: readonly number[], hush: number, night: number) { const tone = new Vector3(song[0], song[1], song[2]); for (const m of this.made) { m.setFloat('time', time); m.setFloats('notes', notes); m.setVector3('songTone', tone); m.setFloat('hush', hush); m.setFloat('night', night) } }
  show(light: ShowLight) { showOn(this.made, light) }
  /** Whether one of them could not be made on this device, and which. */
  broken(): string { return this.made.filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() }
  dispose() { for (const m of this.made) m.dispose() }
}
export const four = (a: number, b: number, c: number, d: number) => new Vector4(a, b, c, d), two = (a: number, b: number) => new Vector2(a, b)
