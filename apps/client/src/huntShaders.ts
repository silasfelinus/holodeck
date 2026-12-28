// How Finders Keepers is drawn: as a painted cel over a pen line, the way cartoons
// for grown-ups looked in the seventies. Light comes in three steps, the
// darkest is hatched by hand, and the line round everything is as thick at arm's length
// as it is across a field. Nothing is lit live, so any amount of hay costs the same.
import { ProceduralTexture, ShaderMaterial, Texture, Vector3, Vector4 } from '@babylonjs/core'
import type { BaseTexture, Scene } from '@babylonjs/core'
import type { HuntItem } from '../../../packages/finders-keepers/contract.ts'
import { SHOP } from './huntShop'

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`
/** The air over the field: peach low down. */
const AIR = `
const vec3 INK = vec3(0.110, 0.063, 0.149);
uniform float dusk;
// After dark everything keeps its three steps of light and loses most of the light; what is far off goes blue.
vec3 air(vec3 colour, float far) {
  float thick = 0.72 * (1.0 - exp(-max(0.0, far - 9.0) * 0.022));
  if (dusk <= 0.0) return mix(colour, vec3(1.0, 0.70, 0.47), thick);
  return mix(mix(colour, colour * vec3(0.30, 0.36, 0.66) + vec3(0.015, 0.018, 0.07), dusk), vec3(0.13, 0.12, 0.33), thick * dusk);
}`

/** `paint` is each copy's own: its tint, and how much it is lit up. `skin`: which cells of the sheet are its coat and its face. */
const vertex = (copies: boolean, skinned = false) => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color;
${copies ? 'attribute vec4 paint;' : 'uniform vec4 paint;'}
${skinned ? 'attribute vec2 skin; varying vec2 vSkin; varying vec2 vPart; uniform float bob;' : ''}
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform float time; uniform float sway; uniform float inked; uniform vec3 sun; uniform vec4 lamp;
varying vec3 vP; varying vec3 vN; varying vec3 vSun; varying vec4 vPaint; varying float vFar; varying float vLit;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  vec3 n = normalize(mat3(finalWorld) * normal);
  at.x += sway * sin(time * 1.3 + at.x * 0.7 + at.z) * max(0.0, at.y) * 0.02;
  ${skinned ? 'at.y += bob * (sin(time * 1.1 + finalWorld[3].x * 0.9 + finalWorld[3].z * 0.7) + 0.4 * position.z * 9.0 * sin(time * 1.7 + finalWorld[3].x * 1.7));' : ''}
  vec4 clip = viewProjection * at;
  float line = 1.0 - step(0.25, color.a);
  at.xyz += n * line * inked * clamp(clip.w * 0.0021, 0.0006, 0.09) * (1.0 + 1.8 * paint.a);
  gl_Position = viewProjection * at;
  vSun = lamp.w > 0.5 ? normalize(lamp.xyz - at.xyz) : sun;
  vP = position; vN = n; vFar = clip.w; vLit = paint.a;
  ${skinned ? 'vSkin = skin; vPart = color.b > 0.5 || color.a < 0.25 || color.a > 0.75 ? vec2(0.0) : color.rg;' : ''}
  // Of the four kinds of vertex the line is 0, the copy's own colour a half and everything else 1.
  vPaint = vec4(mix(color.rgb, paint.rgb, step(0.25, color.a) * (1.0 - step(0.75, color.a))), line);
}`
const cel = (skinned = false) => `precision highp float;
${skinned ? `varying vec2 vSkin; varying vec2 vPart; uniform sampler2D skins; uniform float coatFront; uniform vec3 coatAt; uniform vec3 coatSize; uniform vec3 faceAt; uniform vec3 faceSize;
// One cell of the sheet, four a side; the same place on it as skinAt() in huntSkins.ts.
vec4 cell(float at, vec2 uv) { float which = floor(at + 0.5); vec2 k = clamp(uv, 0.012, 0.988); return texture2D(skins, (vec2(mod(which, 4.0), 3.0 - floor(which / 4.0)) + k) * 0.25); }` : ''}
uniform float hatch; uniform float time; uniform float straw;
varying vec3 vP; varying vec3 vN; varying vec3 vSun; varying vec4 vPaint; varying float vFar; varying float vLit;
${NOISE}${AIR}
void main() {
  if (vPaint.a > 0.5) { gl_FragColor = vec4(air(mix(INK, vec3(1.0, 0.95, 0.55), vLit), vFar * 0.7), 1.0); return; }
  vec3 own = vPaint.rgb;
  ${skinned ? `vec4 on = vec4(0.0);
  if (vPart.x > 0.5) { vec3 d = (vP - coatAt) / coatSize * 2.0; on = coatFront > 0.5 ? cell(vSkin.x, vec2(0.5 - 0.49 * d.x, 0.5 + 0.49 * d.y)) * step(0.02, d.z) : cell(vSkin.x, 0.5 + 0.48 * d.zy); }
  else if (vPart.y > 0.5) { vec3 d = (vP - faceAt) / faceSize * 2.0; on = cell(vSkin.y, vec2(0.5 - 0.49 * d.x, 0.5 + 0.49 * d.y)) * step(0.02, d.z); }
  own = own * (1.0 - on.a) + on.rgb;` : ''}
  float light = dot(normalize(vN), normalize(vSun)) * 0.5 + 0.5, strands = 0.5;
  if (straw > 0.0) { strands = noise(vec2((vP.x * 0.8 - vP.y * 0.9 + vP.z * 0.7) * straw, (vP.x * 0.9 + vP.y * 0.5 - vP.z * 0.7) * straw * 0.13)); light += (strands - 0.5) * 0.42; }
  float most = smoothstep(0.60, 0.63, light), some = smoothstep(0.30, 0.33, light);
  vec3 dark = own * vec3(0.50, 0.38, 0.62), mid = own * vec3(0.84, 0.76, 0.86);
  vec3 colour = mix(mix(dark, mid, some), own * vec3(1.05, 1.02, 0.96), most);
  if (straw > 0.0) colour = mix(mix(colour, colour * vec3(1.12, 1.14, 1.25), smoothstep(0.62, 0.68, strands)), colour * vec3(0.80, 0.68, 0.60), smoothstep(0.30, 0.24, strands));
  // Pen strokes where the light runs out, drawn on the thing itself so that both eyes agree.
  float across = (vP.x + vP.y * 1.3 + vP.z * 0.8) * hatch, wide = max(0.02, fwidth(across));
  float stroke = 1.0 - smoothstep(0.16, 0.16 + wide * 1.5, abs(fract(across) - 0.5));
  colour = mix(colour, INK, stroke * (1.0 - some) * 0.42 * smoothstep(1.1, 0.35, wide));
  colour = mix(colour, vec3(1.0, 0.93, 0.62), vLit * (0.28 + 0.14 * sin(time * 7.0)));
  gl_FragColor = vec4(air(colour, vFar), 1.0);
}`
const CEL = cel()
/** How much of the slope one picture covers: this far round to either side, and up from the floor. */
const SLOPE = { round: 1.5, high: 3.6 }
/** The slope the hay lies on: straw all over it, so that no hole between two handfuls is empty. Painted once, then only looked at. */
const STRAW = `precision highp float;
varying vec2 vUV;
${NOISE}
const vec3 INK = vec3(0.110, 0.063, 0.149);
void main() {
  // Handfuls pressed together, each drawn round and lit from above; then the straws in them.
  vec2 p = vec2((vUV.x * 2.0 - 1.0) * ${SLOPE.round.toFixed(2)} * 5.6, vUV.y * ${SLOPE.high.toFixed(2)} * 5.4), cell = floor(p), one = vec2(9.0), off = vec2(0.0); float next = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = cell + vec2(float(x), float(y)), d = (g + 0.5 + 0.38 * (vec2(hash(g), hash(g + 7.7)) * 2.0 - 1.0) - p) * vec2(0.86, 1.18); float far = dot(d, d);
    if (far < one.x) { next = one.x; one = vec2(far, hash(g + 3.3)); off = -d; } else next = min(next, far);
  }
  float edge = sqrt(next) - sqrt(one.x), tilt = (one.y - 0.5) * 2.4;
  vec2 q = vec2(p.x * cos(tilt) - p.y * sin(tilt), p.x * sin(tilt) + p.y * cos(tilt));
  float straw = noise(vec2(q.x * 26.0, q.y * 3.2)), dark = noise(vec2(q.x * 19.0 + 40.0, q.y * 2.6));
  float light = off.y * 1.15 - off.x * 0.45 + 0.36 + (straw - 0.5) * 0.3;
  vec3 colour = mix(vec3(0.74, 0.45, 0.17), vec3(0.93, 0.65, 0.20), smoothstep(0.16, 0.20, light));
  colour = mix(colour, vec3(1.0, 0.82, 0.36), smoothstep(0.52, 0.56, light)) * (0.93 + 0.12 * one.y);
  colour = mix(colour, vec3(1.0, 0.92, 0.60), smoothstep(0.72, 0.76, straw) * 0.55);
  colour = mix(colour, INK, smoothstep(0.24, 0.20, dark) * 0.35 + smoothstep(0.17, 0.20, dark * 0.2 + 0.06 - light * 0.3) * 0.25);
  // The line between two handfuls, broken wherever a straw sticks across it.
  float gap = (1.0 - smoothstep(0.02, 0.05, edge)) * smoothstep(0.42, 0.30, straw) + (1.0 - smoothstep(0.03, 0.16, edge)) * 0.32 * step(light, 0.45);
  colour = mix(colour, vec3(0.42, 0.22, 0.17), clamp(gap, 0.0, 1.0));
  gl_FragColor = vec4(colour, 1.0);
}`
const SLOPED = `precision highp float;
varying vec3 vP; varying float vFar; uniform sampler2D picture;
${AIR}
void main() { gl_FragColor = vec4(air(texture2D(picture, vec2(atan(vP.x, vP.z) / ${(SLOPE.round * 2).toFixed(2)} + 0.5, vP.y / ${SLOPE.high.toFixed(2)})).rgb, vFar), 1.0); }`
/** Bath foam: bubbles of every size with a pen line round the near ones. It repeats, eight times round. */
const FOAM = `precision highp float;
varying vec2 vUV;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 colour = vec3(0.86, 0.72, 0.80);
  // Small ones first, then larger ones over them.
  for (int layer = 0; layer < 4; layer++) {
    float n = layer == 0 ? 22.0 : layer == 1 ? 15.0 : layer == 2 ? 10.0 : 7.0; vec2 p = vUV * n, c = floor(p);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = c + vec2(float(x), float(y)), id = mod(g, n) + float(layer) * 31.7; float r = 0.30 + 0.34 * hash(id + 5.1);
      if (layer > 1 && hash(id + 9.4) > 0.72) continue;
      vec2 d = (p - (g + 0.5 + 0.34 * (vec2(hash(id), hash(id + 7.7)) * 2.0 - 1.0))) / r; float far = length(d), soft = 0.9 / (r * 1024.0 / n);
      if (far > 1.06) continue;
      float light = dot(d, normalize(vec2(-0.5, 0.86))), rim = smoothstep(0.62, 0.95, far);
      vec3 one = mix(vec3(0.80, 0.66, 0.80), vec3(0.97, 0.86, 0.87), smoothstep(-0.52, -0.46, light)); one = mix(one, vec3(1.0, 0.975, 0.945), smoothstep(-0.05, 0.02, light));
      one = mix(one, vec3(0.74, 0.90, 0.92), rim * 0.55 * step(light, 0.1));
      one = mix(one, vec3(1.0), smoothstep(0.20, 0.17, length((d - vec2(-0.36, 0.46)) * vec2(1.0, 1.35))));
      one = mix(one, vec3(0.58, 0.44, 0.66), smoothstep(0.93 - soft, 0.95, far) * (layer > 1 ? 0.75 : 0.3));
      colour = mix(colour, one, smoothstep(1.06, 1.06 - soft * 2.0, far));
    }
  }
  gl_FragColor = vec4(colour, 1.0);
}`
/** Eight pictures round, read from behind for what lies behind, so that nothing meets itself. */
const FOAMED = `precision highp float;
varying vec3 vP; varying float vFar; uniform sampler2D picture;
${AIR}
void main() { float round = vP.z < 0.0 ? atan(-vP.x, -vP.z) + 3.14159265 : atan(vP.x, vP.z); gl_FragColor = vec4(air(texture2D(picture, vec2(round * 1.27323954, vP.y * 1.5)).rgb, vFar), 1.0); }`
/** The bath water. Flat paint, and white lines that wander over it. */
const WATER = `precision highp float;
varying vec3 vP; varying float vFar; uniform float time;
${NOISE}${AIR}
void main() {
  vec2 p = vP.xz; float far = length(p), near = smoothstep(30.0, 5.0, far);
  vec2 q = p * 0.55 + vec2(sin(time * 0.21) * 0.5, time * 0.05); q += 0.55 * vec2(noise(q * 1.7 + time * 0.13), noise(q.yx * 1.6 - time * 0.11));
  float swell = noise(q * 0.8), lines = abs(fract(noise(q * 1.25) * 3.0) - 0.5), wide = fwidth(lines) + 0.012;
  vec3 colour = mix(vec3(0.13, 0.47, 0.53), vec3(0.20, 0.62, 0.64), smoothstep(0.44, 0.47, swell)); colour = mix(colour, vec3(0.38, 0.77, 0.74), smoothstep(0.66, 0.69, swell));
  colour = mix(colour, vec3(0.92, 0.99, 0.95), (1.0 - smoothstep(0.03, 0.03 + wide, lines)) * near * 0.85);
  // Rafts of foam, with a pen line at the edge.
  float foam = noise(p * 0.19 + vec2(3.7, time * 0.012)) * 0.72 + noise(p * 1.4 + 11.0) * 0.28 + 0.24 * smoothstep(3.4, 2.0, far), edge = fwidth(foam) * 1.4 + 0.004;
  colour = mix(colour, INK, smoothstep(0.640 - edge, 0.640, foam) * 0.85); colour = mix(colour, mix(vec3(0.97, 0.84, 0.87), vec3(1.0, 0.97, 0.94), smoothstep(0.70, 0.72, foam)), smoothstep(0.652, 0.652 + edge, foam));
  gl_FragColor = vec4(air(colour, vFar * 0.8), 1.0);
}`
/** A bathroom somebody chose in 1974, from the middle of the bath: tiles, wallpaper, a round window and steam. Painted once, all the way round. */
const BATHROOM = `precision highp float;
varying vec2 vUV;
const vec3 INK = vec3(0.110, 0.063, 0.149);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float round = (vUV.x * 2.0 - 1.0) * 3.14159265, tall = (vUV.y * 0.6 - 0.1) * 3.14159265; vec3 d = vec3(sin(round) * cos(tall), sin(tall), cos(round) * cos(tall));
  const vec3 ROOM = vec3(1.25, 1.12, 1.65);
  vec3 t = ROOM / max(abs(d), vec3(1e-4)); if (d.y < 0.0) t.y = 1e4;
  float hit = min(t.x, min(t.y, t.z)); vec3 p = d * hit; bool side = hit == t.x, top = hit == t.y; vec2 w = side ? vec2(p.z * sign(d.x), p.y) : vec2(-p.x * sign(d.z), p.y);
  float px = hit * 0.0022; vec3 colour;
  if (top) {
    colour = vec3(0.98, 0.80, 0.56); vec2 q = p.xz - vec2(0.12, 0.35); float r = length(q);
    colour = mix(colour, vec3(1.0, 0.90, 0.66), smoothstep(0.62, 0.60, r)); colour = mix(colour, INK, smoothstep(0.250, 0.246, r)); colour = mix(colour, vec3(1.0, 0.98, 0.86), smoothstep(0.236, 0.232, r));
  } else if (w.y < 0.60) {
    // Square tiles, every other one with a flower on it that was fashionable for a year.
    vec2 g = w / 0.15, id = floor(g), f = fract(g) - 0.5; float odd = mod(id.x + id.y, 2.0), kind = hash(id);
    colour = odd > 0.5 ? vec3(0.96, 0.87, 0.68) : vec3(0.93, 0.80, 0.58); colour *= 0.97 + 0.05 * kind;
    if (odd > 0.5) {
      float a = atan(f.y, f.x), r = length(f), petal = 0.27 + 0.10 * cos(a * 8.0), e = px / 0.15 * 1.5; vec3 tone = kind > 0.55 ? vec3(0.90, 0.45, 0.20) : vec3(0.55, 0.58, 0.24);
      colour = mix(colour, vec3(0.42, 0.22, 0.16), smoothstep(petal + 0.035 + e, petal + 0.035, r)); colour = mix(colour, tone, smoothstep(petal + e, petal, r)); colour = mix(colour, vec3(0.98, 0.80, 0.36), smoothstep(0.12 + e, 0.12, r)); colour = mix(colour, vec3(0.42, 0.22, 0.16), smoothstep(0.05 + e, 0.05, r));
    }
    vec2 b = 0.5 - abs(f); colour = mix(vec3(0.60, 0.38, 0.30), colour, smoothstep(0.012, 0.012 + px / 0.15 * 1.6, min(b.x, b.y)));
  } else {
    // Wallpaper: rings in rings, in all four of the colours that were allowed.
    vec2 g = w / vec2(0.34, 0.34); g.y += 0.5 * mod(floor(g.x), 2.0); vec2 f = fract(g) - 0.5; float r = max(abs(f.x), abs(f.y)) * 0.45 + length(f) * 0.55, e = px / 0.34 * 1.5;
    colour = vec3(0.47, 0.23, 0.17); colour = mix(colour, vec3(0.90, 0.45, 0.20), smoothstep(0.44 + e, 0.44, r)); colour = mix(colour, vec3(0.98, 0.76, 0.34), smoothstep(0.33 + e, 0.33, r)); colour = mix(colour, vec3(0.55, 0.58, 0.24), smoothstep(0.22 + e, 0.22, r)); colour = mix(colour, vec3(0.97, 0.88, 0.66), smoothstep(0.11 + e, 0.11, r));
  }
  if (!top) {
    float strip = abs(w.y - 0.61); colour = mix(colour, INK, smoothstep(0.034, 0.031, strip)); colour = mix(colour, vec3(0.62, 0.66, 0.30), smoothstep(0.024, 0.021, strip));
    if (!side && d.z > 0.0) {
      // The window, and what kind of morning it is out there.
      vec2 q = w - vec2(0.60, 0.72); float r = length(q); vec3 out_ = mix(vec3(1.0, 0.78, 0.40), vec3(0.98, 0.50, 0.42), smoothstep(-0.02, 0.0, q.y + 0.02 * sin(q.x * 22.0))); out_ = mix(out_, vec3(0.62, 0.34, 0.60), smoothstep(0.11, 0.13, q.y + 0.02 * sin(q.x * 15.0 + 1.0)));
      float ray = smoothstep(-0.05, 0.05, sin(atan(q.y + 0.10, q.x) * 18.0)); out_ = mix(out_, out_ * 1.12 + 0.05, ray); out_ = mix(out_, vec3(1.0, 0.94, 0.62), smoothstep(0.105, 0.100, length(q + vec2(0.0, 0.10))));
      colour = mix(colour, INK, smoothstep(0.355, 0.350, r)); colour = mix(colour, vec3(0.62, 0.66, 0.30), smoothstep(0.340, 0.335, r)); colour = mix(colour, INK, smoothstep(0.285, 0.280, r)); colour = mix(colour, out_, smoothstep(0.270, 0.265, r));
      colour = mix(colour, INK, smoothstep(0.013, 0.010, min(abs(q.x), abs(q.y))) * step(r, 0.28));
    }
    float corner = side ? ROOM.z - abs(p.z) : ROOM.x - abs(p.x); colour = mix(colour, colour * vec3(0.74, 0.62, 0.74), smoothstep(0.26, 0.25, corner)); colour = mix(colour, INK, smoothstep(0.010, 0.007, corner));
  }
  // Steam, in layers, thickest where the bath is.
  float up = d.y; for (int i = 0; i < 3; i++) { float k = float(i); colour = mix(colour, vec3(1.0, 0.83, 0.66), 0.30 * smoothstep(0.012, 0.0, up - 0.30 + 0.085 * k - 0.030 * sin(round * (3.0 + k * 2.0) + k * 2.1) - 0.012 * sin(round * 11.0 + k))); }
  gl_FragColor = vec4(colour, 1.0);
}`
/** A shop with more on its shelves than it has shelves, from the middle of its floor: paper that looks back, and somewhere up there a window. Painted once, all the way round. */
const SHOP_WALLS = `precision highp float;
varying vec2 vUV;
const vec3 INK = vec3(0.110, 0.063, 0.149);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float round = (vUV.x * 2.0 - 1.0) * 3.14159265, tall = (vUV.y * 0.6 - 0.1) * 3.14159265; vec3 d = vec3(sin(round) * cos(tall), sin(tall), cos(round) * cos(tall));
  const vec3 ROOM = vec3(${SHOP.wide.toFixed(2)}, ${(SHOP.high - SHOP.eye).toFixed(2)}, ${SHOP.long.toFixed(2)});
  vec3 t = ROOM / max(abs(d), vec3(1e-4)); if (d.y < 0.0) t.y = 1e4;
  float hit = min(t.x, min(t.y, t.z)); vec3 p = d * hit; bool side = hit == t.x, top = hit == t.y; vec2 w = side ? vec2(p.z * sign(d.x), p.y) : vec2(-p.x * sign(d.z), p.y);
  float px = hit * 0.0022; vec3 colour;
  if (top) {
    // Planks, and beams that have been holding their breath.
    float plank = fract(p.x / 0.31), id = floor(p.x / 0.31); colour = mix(vec3(0.36, 0.20, 0.19), vec3(0.42, 0.24, 0.20), hash(vec2(id, 3.0))); colour = mix(colour, INK, smoothstep(0.007 + px, 0.007, min(plank, 1.0 - plank) * 0.31));
    float beam = abs(fract(p.z / 1.52 + 0.5) - 0.5) * 1.52; colour = mix(colour, INK, smoothstep(0.128 + px, 0.128, beam)); colour = mix(colour, vec3(0.55, 0.31, 0.21), smoothstep(0.110 + px, 0.110, beam));
  } else {
    // Striped paper; in every other stripe an eye, and about half of them are open.
    float stripe = fract(w.x / 0.44), odd = step(0.5, stripe); colour = mix(vec3(0.16, 0.36, 0.36), vec3(0.20, 0.44, 0.42), odd); float edge = min(abs(stripe - 0.5), min(stripe, 1.0 - stripe)) * 0.44; colour = mix(colour, vec3(0.62, 0.52, 0.28), smoothstep(0.007 + px, 0.007, edge));
    vec2 g = vec2(floor(w.x / 0.22), floor(w.y / 0.30 + 0.5 * mod(floor(w.x / 0.22), 2.0))), f = vec2(fract(w.x / 0.22) - 0.5, fract(w.y / 0.30 + 0.5 * mod(g.x, 2.0)) - 0.5) * vec2(0.22, 0.30);
    float open = step(0.48, hash(g)), lens = abs(f.y) + 13.0 * f.x * f.x * 0.42 - 0.030, r = length(f - vec2((hash(g + 2.0) - 0.5) * 0.022, 0.0)); vec3 gold = vec3(0.80, 0.66, 0.32);
    float shut = abs(f.y + 0.020 - 6.0 * f.x * f.x) - 0.004; if (abs(f.x) > 0.062) shut = 1.0;
    if (open > 0.5) { colour = mix(colour, INK, smoothstep(0.010 + px, 0.010, lens)); colour = mix(colour, gold, smoothstep(px, 0.0, lens)); colour = mix(colour, vec3(0.55, 0.20, 0.24), smoothstep(0.020 + px, 0.020, r)); colour = mix(colour, INK, smoothstep(0.009 + px, 0.009, r)); }
    else colour = mix(colour, gold * 0.8, smoothstep(px, 0.0, shut));
    if (side && d.x > 0.0 && abs(w.x) < 2.55 && w.y < 1.02) {
      // Behind the counter: shelves, and what never sold. Everything there is only a shape, apart from its eyes.
      colour = vec3(0.19, 0.11, 0.25); vec2 c = vec2(w.x / 0.235, (w.y + 0.92) / 0.385), id = floor(c); vec2 q = (fract(c) - vec2(0.5, 0.0)) * vec2(0.235, 0.385); float kind = hash(id + 0.5), wide = 0.058 + 0.034 * hash(id + 4.1), high = 0.15 + 0.13 * hash(id + 8.3), body;
      if (kind < 0.34) { body = max(abs(q.x) - wide, abs(q.y - high * 0.5) - high * 0.5); body = min(body, max(abs(q.x) - wide * 0.72, abs(q.y - high - 0.015) - 0.018)); }
      else if (kind < 0.55) body = min(max(abs(q.x) - wide * 0.9, abs(q.y - high * 0.32) - high * 0.32), max(abs(q.x) - wide * 0.32, abs(q.y - high * 0.62) - high * 0.42));
      else if (kind < 0.80) body = min(length((q - vec2(0.0, high * 0.34)) * vec2(1.0, 0.86)) - wide * 1.05, length(q - vec2(0.0, high * 0.86)) - wide * 0.72);
      else { float b = fract(q.x / 0.036 + 0.5); body = max(abs(q.x) - 0.09, abs(q.y - high * 0.5 + 0.03 * hash(vec2(floor(q.x / 0.036 + 0.5), id.y))) - high * 0.5); body = max(body, 0.004 - min(b, 1.0 - b) * 0.036); }
      float pick = hash(id + 6.2); vec3 tone = pick < 0.25 ? vec3(0.42, 0.24, 0.42) : pick < 0.5 ? vec3(0.22, 0.38, 0.40) : pick < 0.75 ? vec3(0.50, 0.29, 0.26) : vec3(0.36, 0.40, 0.24); tone *= 0.86 + 0.3 * step(q.x, 0.0) * 0.6;
      colour = mix(colour, INK, smoothstep(0.009 + px, 0.009, body)); colour = mix(colour, tone, smoothstep(px, 0.0, body));
      if (kind > 0.55 && kind < 0.72 && id.y > 1.0) { vec2 e = vec2(abs(q.x) - 0.020, q.y - high * 0.88); float s = length(e); colour = mix(colour, vec3(1.0, 0.86, 0.42), smoothstep(0.013 + px, 0.013, s)); colour = mix(colour, INK, smoothstep(0.005 + px, 0.005, s)); }
      float board = min(q.y + 0.012, 0.385 - q.y); colour = mix(colour, INK, smoothstep(0.020 + px, 0.020, board)); colour = mix(colour, vec3(0.60, 0.35, 0.23), smoothstep(0.012 + px, 0.012, board));
      float post = min(2.55 - abs(w.x), 1.02 - w.y); colour = mix(colour, INK, smoothstep(0.068 + px, 0.068, post)); colour = mix(colour, vec3(0.60, 0.35, 0.23), smoothstep(0.058 + px, 0.058, post));
    }
    if (!side) {
      // A window over the shelves, and the end of the street in it. The moon is taking its time.
      vec2 q = w - vec2(0.0, 0.72); float arch = max(abs(q.x) - 1.05, max(-q.y - 0.10, length(vec2(q.x * 0.62, q.y)) - 0.68));
      vec3 night = mix(vec3(0.42, 0.25, 0.50), vec3(0.16, 0.12, 0.34), smoothstep(0.0, 0.5, q.y)); vec2 m = q - vec2(0.42 * sign(d.z), 0.28); night = mix(night, night * 1.5 + 0.04, smoothstep(0.26, 0.25, length(m))); night = mix(night, INK, smoothstep(0.152, 0.148, length(m))); night = mix(night, vec3(1.0, 0.94, 0.70), smoothstep(0.140, 0.136, length(m))); night = mix(night, vec3(0.90, 0.78, 0.52), smoothstep(0.034, 0.030, min(length(m - vec2(0.05, 0.03)), length(m + vec2(0.05, 0.05)))));
      vec2 star = fract(q * 7.0) - 0.5; night = mix(night, vec3(1.0, 0.95, 0.8), smoothstep(0.05, 0.03, length(star + 0.3 * (hash(floor(q * 7.0)) - 0.5))) * step(0.72, hash(floor(q * 7.0) + 1.0)));
      float roof = 0.10 + 0.16 * abs(fract(q.x * 1.7 + 0.2) - 0.5) + 0.07 * step(0.82, fract(q.x * 2.3)); night = mix(night, vec3(0.13, 0.08, 0.20), smoothstep(roof + 0.004, roof, q.y)); vec2 lit = fract(q * vec2(5.0, 9.0)) - 0.5; night = mix(night, vec3(1.0, 0.80, 0.36), step(max(abs(lit.x) * 1.2, abs(lit.y)), 0.2) * step(q.y, roof - 0.06) * step(0.6, hash(floor(q * vec2(5.0, 9.0)))));
      colour = mix(colour, INK, smoothstep(0.082 + px, 0.082, arch)); colour = mix(colour, vec3(0.60, 0.35, 0.23), smoothstep(0.070 + px, 0.070, arch)); colour = mix(colour, INK, smoothstep(0.012 + px, 0.012, arch)); colour = mix(colour, night, smoothstep(px, 0.0, arch));
      float bars = min(abs(abs(q.x) - 0.36), abs(q.y - 0.24)); colour = mix(colour, INK, smoothstep(0.022 + px, 0.022, bars) * step(arch, 0.0)); colour = mix(colour, vec3(0.60, 0.35, 0.23), smoothstep(0.012 + px, 0.012, bars) * step(arch, 0.0));
    }
    float corner = side ? ROOM.z - abs(p.z) : ROOM.x - abs(p.x); colour = mix(colour, INK, smoothstep(0.016, 0.010, corner));
    float cornice = ROOM.y - w.y; colour = mix(colour, INK, smoothstep(0.122 + px, 0.122, cornice)); colour = mix(colour, vec3(0.66, 0.40, 0.25), smoothstep(0.110 + px, 0.110, cornice)); colour = mix(colour, INK, smoothstep(0.052 + px, 0.052, abs(cornice - 0.055) + 0.044));
  }
  // The lamp, in steps: far corners are left to whoever lives there.
  float far = length(p - vec3(${SHOP.lamp[0].toFixed(2)}, ${(SHOP.lamp[1] - SHOP.eye).toFixed(2)}, ${SHOP.lamp[2].toFixed(2)})); colour *= mix(vec3(0.62, 0.50, 0.72), vec3(0.86, 0.78, 0.88), smoothstep(4.35, 4.30, far)); colour = mix(colour, colour * vec3(1.26, 1.20, 1.04), smoothstep(3.45, 3.40, far)); colour = mix(colour, colour * 1.12 + vec3(0.05, 0.03, 0.0), smoothstep(1.55, 1.50, far));
  gl_FragColor = vec4(colour, 1.0);
}`
/** Sunrise on a record sleeve: bands of colour, rays, inked clouds and somebody else's planet. Painted once, all the way round. */
const SKY = `precision highp float;
varying vec2 vUV;
const float time = 0.0;
const vec3 INK = vec3(0.110, 0.063, 0.149);
float cloud(vec2 p) { float d = 1.0; for (int i = 0; i < 5; i++) { float k = float(i); d = min(d, length((p - vec2(k * 0.062 - 0.124, 0.018 * sin(k * 2.3))) * vec2(1.0, 1.25)) - 0.034 - 0.014 * sin(k * 1.7 + 1.0)); } return max(d, -(p.y + 0.022)); }
void main() {
  float round = (vUV.x * 2.0 - 1.0) * 3.14159, tall = (vUV.y * 0.6 - 0.1) * 3.14159; vec3 d = vec3(sin(round) * cos(tall), sin(tall), cos(round) * cos(tall)); float up = d.y;
  vec3 colour = vec3(1.0, 0.72, 0.42);
  colour = mix(colour, vec3(0.99, 0.55, 0.42), smoothstep(0.050, 0.056, up + 0.010 * sin(round * 5.0)));
  colour = mix(colour, vec3(0.90, 0.40, 0.50), smoothstep(0.150, 0.157, up + 0.018 * sin(round * 3.0 + 1.0)));
  colour = mix(colour, vec3(0.62, 0.32, 0.58), smoothstep(0.300, 0.308, up + 0.024 * sin(round * 4.0 + 2.0)));
  colour = mix(colour, vec3(0.36, 0.25, 0.56), smoothstep(0.500, 0.510, up + 0.028 * sin(round * 3.0)));
  colour = mix(colour, vec3(0.21, 0.17, 0.42), smoothstep(0.740, 0.750, up));
  // The sun, low behind the barn, and what comes off it.
  vec3 s = normalize(vec3(-0.62, 0.20, 0.76)), side = normalize(cross(vec3(0.0, 1.0, 0.0), s)), top = cross(s, side);
  vec2 q = vec2(dot(d, side), dot(d, top)); float r = length(q), ahead = step(0.0, dot(d, s));
  float ray = smoothstep(0.02, 0.05, sin(atan(q.y, q.x) * 14.0 + time * 0.05));
  colour = mix(colour, colour * 1.10 + vec3(0.07, 0.05, 0.0), ray * ahead * smoothstep(0.75, 0.16, r));
  float disc = smoothstep(0.134, 0.131, r) * ahead;
  colour = mix(colour, INK, smoothstep(0.140, 0.137, r) * ahead);
  colour = mix(colour, mix(vec3(1.0, 0.86, 0.40), vec3(1.0, 0.64, 0.30), smoothstep(-0.02, 0.0, -q.y - 0.03 + 0.012 * sin(q.x * 40.0))), disc);
  for (int i = 0; i < 6; i++) {
    float k = float(i), at = k * 1.047 + time * 0.004 * (1.0 + mod(k, 2.0)), high = 0.20 + 0.11 * mod(k * 1.7, 3.0) * 0.6;
    vec2 p = vec2(mod(round - at + 3.14159, 6.28318) - 3.14159, up - high) / (0.9 + 0.5 * mod(k * 2.3, 1.0));
    float c = cloud(p);
    colour = mix(colour, INK, smoothstep(0.007, 0.004, c));
    colour = mix(colour, mix(vec3(0.96, 0.70, 0.66), vec3(1.0, 0.95, 0.84), smoothstep(-0.008, 0.0, p.y + 0.006 * sin(p.x * 60.0))), smoothstep(0.001, -0.002, c));
  }
  vec3 m = normalize(vec3(0.72, 0.52, 0.10)); vec3 ms = normalize(cross(vec3(0.0, 1.0, 0.0), m)); vec2 o = vec2(dot(d, ms), dot(d, cross(m, ms))); float there = step(0.0, dot(d, m));
  float belt = abs(length(vec2(o.x * 0.94 + o.y * 0.34, (o.y * 0.94 - o.x * 0.34) * 4.2)) - 0.125);
  float planet = length(o);
  colour = mix(colour, INK, smoothstep(0.079, 0.076, planet) * there);
  colour = mix(colour, mix(vec3(0.98, 0.72, 0.52), vec3(0.85, 0.44, 0.52), smoothstep(-0.01, 0.01, sin(o.y * 70.0 + o.x * 20.0))), smoothstep(0.073, 0.071, planet) * there);
  float front = step(0.071, planet) + step(o.y * 0.94 - o.x * 0.34, 0.0);
  colour = mix(colour, INK, smoothstep(0.024, 0.020, belt) * there * min(1.0, front)); colour = mix(colour, vec3(1.0, 0.88, 0.62), smoothstep(0.016, 0.012, belt) * there * min(1.0, front));
  gl_FragColor = vec4(colour, 1.0);
}`
/** The painted sky, from a little under the horizon to straight up. The seam at the back is hidden by reading it without a mip there. */
const SKY_SEEN = `precision highp float;
varying vec3 vP; uniform sampler2D picture;
void main() { vec3 d = normalize(vP); gl_FragColor = vec4(textureLod(picture, vec2(atan(d.x, d.z) / 6.28318 + 0.5, clamp((asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.1) / 0.6, 0.002, 0.998)), 0.0).rgb, 1.0); }`
/** The night, from straight down to straight up: bands of dark, one long cloud of what is too far off to be anybody's, and dust. The dust is far smaller than any star that can be pointed at. */
const NIGHT = `precision highp float;
varying vec2 vUV;
${NOISE}
float soft(vec3 p) { return noise(p.xy * 2.1 + p.z * 1.7) * 0.55 + noise(p.yz * 4.3 + p.x * 2.9 + 7.0) * 0.30 + noise(p.zx * 8.7 + p.y * 5.1 + 3.0) * 0.15; }
void main() {
  float round = (vUV.x * 2.0 - 1.0) * 3.14159, tall = (vUV.y - 0.5) * 3.14159; vec3 d = vec3(sin(round) * cos(tall), sin(tall), cos(round) * cos(tall));
  float n = soft(d * 1.5 + 4.0);
  vec3 colour = vec3(0.070, 0.060, 0.185);
  colour = mix(colour, vec3(0.092, 0.075, 0.235), smoothstep(0.440, 0.448, n)); colour = mix(colour, vec3(0.118, 0.088, 0.285), smoothstep(0.580, 0.588, n));
  // The long cloud, in three flat steps with torn edges.
  float way = dot(d, normalize(vec3(0.62, 0.36, -0.42))), torn = (soft(d * 3.1) - 0.5) * 0.34, band = abs(way + torn);
  colour = mix(colour, vec3(0.170, 0.115, 0.360), smoothstep(0.232, 0.224, band)); colour = mix(colour, vec3(0.250, 0.150, 0.430), smoothstep(0.128, 0.120, band)); colour = mix(colour, vec3(0.130, 0.085, 0.300), smoothstep(0.034, 0.028, abs(way + torn * 0.6 + 0.02)) * smoothstep(0.45, 0.55, soft(d * 5.0)));
  for (int layer = 0; layer < 2; layer++) {
    float wide = layer == 0 ? 95.0 : 48.0; vec3 a = abs(d); vec2 q = a.x > a.y && a.x > a.z ? d.yz / a.x : a.y > a.z ? d.xz / a.y : d.xy / a.z;
    float face = a.x > a.y && a.x > a.z ? sign(d.x) : a.y > a.z ? 3.0 + sign(d.y) : 7.0 + sign(d.z);
    vec2 p = q * wide, c = floor(p), at = vec2(hash(c + face), hash(c + face + 17.3)) * 0.7 + 0.15; float there = step(layer == 0 ? 0.72 : 0.9, hash(c + face + 41.0) + 0.24 * smoothstep(0.3, 0.0, band));
    float r = layer == 0 ? 0.075 : 0.062; colour = mix(colour, vec3(0.52, 0.50, 0.80), there * smoothstep(r, r * 0.35, length(p - c - at)) * (layer == 0 ? 0.55 : 0.8));
  }
  gl_FragColor = vec4(colour, 1.0);
}`
const NIGHT_SEEN = `precision highp float;
varying vec3 vP; uniform sampler2D picture;
void main() { vec3 d = normalize(vP); gl_FragColor = vec4(textureLod(picture, vec2(atan(d.x, d.z) / 6.28318 + 0.5, clamp(asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5, 0.001, 0.999)), 0.0).rgb, 1.0); }`
const PICTURE = {
  vertex: `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUV; void main() { vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`,
  fragment: `precision highp float; uniform sampler2D picture; uniform float shown; varying vec2 vUV; void main() { vec4 c = texture2D(picture, vUV); if (c.a * shown < 0.35) discard; gl_FragColor = vec4(c.rgb / max(c.a, 0.001), 1.0); }`,
}

/** Where the light comes from: over the player's left shoulder, whatever the sky says. */
export const SUN = new Vector3(-0.42, 0.78, -0.46).normalize()
export class HuntPaint {
  readonly things: ShaderMaterial
  readonly near: ShaderMaterial
  /** The same two, for hay. */
  readonly hay: ShaderMaterial
  readonly stack: ShaderMaterial
  readonly scenery: ShaderMaterial
  readonly straw: ShaderMaterial
  /** The slopes and the water of the bath. */
  readonly foam: ShaderMaterial
  readonly water: ShaderMaterial
  readonly sky: ShaderMaterial
  private readonly scene: Scene
  private readonly made: ShaderMaterial[] = []
  private readonly pictures: ProceduralTexture[] = []
  constructor(scene: Scene) {
    this.scene = scene
    this.things = this.cel('things', true, 90, 0)
    this.near = this.cel('near', false, 55, 0)
    this.hay = this.cel('hay', true, 90, 0, CEL, 190); this.stack = this.cel('stack', false, 55, 0, CEL, 110)
    this.scenery = this.cel('scenery', false, 3.2, 1)
    this.straw = this.cel('straw', false, 1, 0, SLOPED)
    this.foam = this.cel('foam', false, 1, 0, FOAMED); this.water = this.cel('water', false, 1, 0, WATER)
    this.sky = new ShaderMaterial('hunt-sky', scene, { vertexSource: `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vP; void main() { vP = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`, fragmentSource: SKY_SEEN }, { attributes: ['position'], uniforms: ['worldViewProjection'], samplers: ['picture'] })
    this.sky.backFaceCulling = false; this.made.push(this.sky)
  }
  private cel(name: string, copies: boolean, hatch: number, sway: number, fragment = CEL, straw = 0) {
    const material = new ShaderMaterial('hunt-' + name, this.scene, { vertexSource: vertex(copies), fragmentSource: fragment }, {
      attributes: ['position', 'normal', 'color', ...(copies ? ['paint'] : [])], uniforms: ['world', 'viewProjection', 'time', 'sway', 'inked', 'hatch', 'straw', 'sun', 'lamp', 'dusk', ...(copies ? [] : ['paint'])], samplers: fragment === SLOPED || fragment === FOAMED ? ['picture'] : [],
    })
    material.setFloat('time', 0); material.setFloat('sway', sway); material.setFloat('inked', 1); material.setFloat('hatch', hatch); material.setFloat('straw', straw); material.setFloat('dusk', 0); material.setVector3('sun', SUN); material.setVector4('lamp', this.light)
    if (!copies) material.setVector4('paint', { x: 1, y: 1, z: 1, w: 0 } as never)
    this.made.push(material)
    return material
  }
  /** For copies of one kind that differ in what is painted on them: `sheet` holds the pictures, and the kind says where they go. `bob`: metres they go up and down on the water. */
  skinned(name: string, item: HuntItem, sheet: BaseTexture, bob = 0) {
    const before = this.skins.get(name)
    if (before) return before
    const { coat, face } = item.skin!, material = new ShaderMaterial('hunt-' + name, this.scene, { vertexSource: vertex(true, true), fragmentSource: cel(true) }, {
      attributes: ['position', 'normal', 'color', 'paint', 'skin'], uniforms: ['world', 'viewProjection', 'time', 'sway', 'inked', 'hatch', 'straw', 'sun', 'lamp', 'dusk', 'bob', 'coatFront', 'coatAt', 'coatSize', 'faceAt', 'faceSize'], samplers: ['skins'],
    })
    for (const [key, value] of Object.entries({ time: 0, sway: 0, inked: 1, hatch: 90, straw: 0, dusk: 0, bob })) material.setFloat(key, value)
    material.setVector3('sun', SUN); material.setVector4('lamp', this.light); material.setFloat('coatFront', coat.front ? 1 : 0); material.setTexture('skins', sheet)
    for (const [key, value] of Object.entries({ coatAt: coat.at, coatSize: coat.size, faceAt: face.at, faceSize: face.size })) material.setVector3(key, new Vector3(...value))
    this.made.push(material); this.skins.set(name, material)
    return material
  }
  private readonly skins = new Map<string, ShaderMaterial>()
  private readonly painted = new Map<string, ProceduralTexture>()
  /** One light for all of a location: a lamp that hangs somewhere in it, or without one the sun. */
  private light = new Vector4(0, 0, 0, 0)
  lamp(at: Vector3 | null) { this.light = at ? new Vector4(at.x, at.y, at.z, 1) : new Vector4(0, 0, 0, 0); for (const material of this.made) material.setVector4('lamp', this.light) }
  /** How dark it is, from 0 to 1: for what stands about, and for what is at hand. */
  dusk(about: number, near: number) { for (const material of this.made) material.setFloat('dusk', material === this.scenery || material === this.straw || material === this.stack ? about : near) }
  /** The night itself, all the way round: for a dome that turns. Made when it is first dark. */
  night(): ShaderMaterial {
    if (!this.dark) {
      this.dark = new ShaderMaterial('hunt-night', this.scene, { vertexSource: `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vP; void main() { vP = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`, fragmentSource: NIGHT_SEEN }, { attributes: ['position'], uniforms: ['worldViewProjection'], samplers: ['picture'] })
      this.dark.backFaceCulling = false; this.dark.setTexture('picture', this.once('night-picture', 4096, 2048, NIGHT, false)); this.made.push(this.dark)
    }
    return this.dark
  }
  private dark: ShaderMaterial | null = null
  /** The curio shop's walls. */
  upstairs() { this.sky.setTexture('picture', this.once('shop-picture', 4096, 1024, SHOP_WALLS, false)) }
  /** The bathroom and the foam. */
  indoors() { this.sky.setTexture('picture', this.once('bath-picture', 4096, 1024, BATHROOM, false)); this.foam.setTexture('picture', this.once('foam-picture', 1024, 1024, FOAM, true)) }
  /** Paints the sky and the straw, for whoever goes out into the field. */
  outdoors() { this.sky.setTexture('picture', this.once('sky-picture', 4096, 1024, SKY, false)); this.straw.setTexture('picture', this.once('straw-picture', 2048, 1536, STRAW, true)) }
  /** A picture worked out by the headset itself, one time. */
  private once(name: string, width: number, height: number, fragmentSource: string, mips: boolean) {
    const before = this.painted.get(name)
    if (before) return before
    const picture = new ProceduralTexture('hunt-' + name, { width, height } as never, { fragmentSource }, this.scene, null, mips)
    picture.refreshRate = 0; picture.wrapU = picture.wrapV = fragmentSource === FOAM ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE; picture.anisotropicFilteringLevel = 4
    this.pictures.push(picture); this.painted.set(name, picture)
    return picture
  }
  /** Something painted on a canvas: the board, a bubble, a sign. Cut out where it is clear. */
  picture(name: string, texture: BaseTexture) {
    const material = new ShaderMaterial('hunt-' + name, this.scene, { vertexSource: PICTURE.vertex, fragmentSource: PICTURE.fragment }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'shown'], samplers: ['picture'] })
    material.setTexture('picture', texture); material.setFloat('shown', 1); material.backFaceCulling = false
    this.made.push(material)
    return material
  }
  tick(time: number) { for (const material of this.made) material.setFloat('time', time) }
  dispose() { for (const thing of [...this.made, ...this.pictures]) thing.dispose() }
}
