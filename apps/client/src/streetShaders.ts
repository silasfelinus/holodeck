// How the streets of Slime City are drawn: like its cards, and like the room under
// them (slimeShaders.ts). Flat paint in steps of light, pen strokes where the light
// runs out, black ink round every edge, and slime on whatever stands still. The
// light is worked out beforehand and arrives with every point, so nothing is lit
// live; what a wall is made of is one sheet of twelve inked tiles
// (tools/slime-streets), in the order of LOOKS in packages/superfamous/plan.ts.
// This file is only the shaders, so that a tool can run them without a browser.

/** Far things sink into the night: lime over the gutters, violet higher up, gold once above the smog. */
export const HAZE_GLSL = /* glsl */ `
const vec3 INK = vec3(0.075, 0.045, 0.105);
vec3 hazeAt(float up) { return mix(mix(vec3(0.27, 0.22, 0.24), vec3(0.34, 0.12, 0.42), smoothstep(0.0, 26.0, up)), vec3(1.0, 0.80, 0.66), smoothstep(84.0, 108.0, up)); }
vec3 distant(vec3 c, float d, float up) { float f = 1.0 - exp(-max(d - 14.0, 0.0) * 0.0056); return mix(c, hazeAt(up), min(f, mix(0.80, 0.42, smoothstep(92.0, 110.0, up)))); }`
/** Light arrives as its root, as a share of LIGHT_MOST (packages/superfamous/shape.ts). */
const LIGHT_GLSL = /* glsl */ `
vec3 unpack(vec3 l) { return l * l * 6.0; }
float roll(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }`

export const WALL_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec4 color; attribute vec4 lights; attribute vec4 face; attribute vec2 rim;
uniform mat4 viewProjection;
#include<instancesDeclaration>
varying vec3 vPaint; varying vec3 vLight; varying vec2 vOn; varying vec2 vRim; varying float vLook; varying float vSeed; varying float vDeep; varying float vUp; varying vec3 vAt;
void main() {
#include<instancesVertex>
  vAt = (finalWorld * vec4(position, 1.0)).xyz; vPaint = color.rgb; vLight = lights.rgb; vOn = face.xy; vRim = rim; vLook = face.z; vSeed = face.w; vUp = position.y;
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0);
  vDeep = gl_Position.w * grown;
}`
export const WALL_FRAGMENT = /* glsl */ `
precision highp float; precision highp sampler2DArray;
varying vec3 vPaint; varying vec3 vLight; varying vec2 vOn; varying vec2 vRim; varying float vLook; varying float vSeed; varying float vDeep; varying float vUp; varying vec3 vAt;
uniform sampler2DArray tiles; uniform float drawn; uniform float warmth; uniform vec4 broken[6]; uniform vec3 eye; uniform float now;
${HAZE_GLSL}${LIGHT_GLSL}
/** Metres that one tile covers, by look. */
vec2 spanOf(float look) {
  if (look < 0.5) return vec2(4.0);
  if (look < 1.5) return vec2(5.0, 6.2);
  if (look < 2.5) return vec2(6.4, 6.8);
  if (look < 3.5) return vec2(8.0, 7.4);
  if (look < 5.5) return vec2(2.8);
  if (look < 6.5) return vec2(3.4);
  if (look < 7.5) return vec2(3.6);
  if (look < 9.5) return vec2(4.0);
  return vec2(4.4);
}
void main() {
  // Both are the same over a whole wall, but arrive a hair off from point to point.
  float look = floor(vLook + 0.5), seed = floor(vSeed + 0.5);
  vec2 px = fwidth(vOn) + 1e-5;
  // Ink along the edges of flat things, and round the outline of curved ones.
  float ink = 0.0;
  if (vRim.x > 0.0) {
    float least = min(vRim.x, vRim.y), pen = clamp(0.03 * least, 0.006, 0.10);
    vec2 wide = max(vec2(pen), px * 0.8), in_ = min(vOn, vRim - vOn), line = 1.0 - smoothstep(wide, wide + px, in_);
    ink = max(line.x * smoothstep(4.0, 12.0, vRim.x / px.x), line.y * smoothstep(4.0, 12.0, vRim.y / px.y));
  } else {
    vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)) + 1e-9);
    ink = smoothstep(0.30, 0.18, abs(dot(n, normalize(eye - vAt)))) * smoothstep(120.0, 60.0, vDeep);
  }
  if (abs(look - 4.0) < 0.5) {
    vec3 c = mix(vPaint * 1.12, INK, ink * 0.8);
    gl_FragColor = vec4(mix(c, distant(c, vDeep, vUp), 0.45), 1.0); return;
  }
  vec2 span = spanOf(look), on = vOn / span;
  bool goo = abs(look - 9.0) < 0.5, windows = look > 0.5 && look < 3.5;
  if (goo) on.y += now * 0.05;
  // Far off a drawing is only a grey, and before the drawn sheet comes there is none: neither is looked up.
  vec2 ox = dFdx(vOn), oy = dFdy(vOn);
  vec3 tile = vec3(0.86, 0.0, 0.5);
  if (windows || goo || (drawn > 0.5 && vDeep < 130.0)) tile = textureGrad(tiles, vec3(on + (windows ? vec2(0.0) : vec2(seed * 0.37, seed * 0.61)), look), ox / span, oy / span).rgb;
  // Superfamous is scrubbed twice a day: hardly a speck, and white stays white.
  float clean = smoothstep(90.0, 100.0, vUp);
  if (!windows) tile.r = mix(tile.r, 1.0, clean * 0.92);

  vec3 lit = unpack(vLight); float most = max(lit.r, max(lit.g, lit.b)), bright = 1.0 - exp(-most * 1.5);
  if (goo) bright = max(bright, 0.55);
  // Steps of light, their edges torn by the pen strokes.
  float stepped = floor(bright * 4.0 + 0.5 + (tile.b - 0.5) * 0.85) / 4.0, value = mix(bright, stepped, 0.55);
  vec3 hue = lit / (most + 1e-4); hue = mix(vec3(dot(hue, vec3(0.333))), hue, 0.9);
  vec3 c = vPaint * mix(vec3(1.0), hue, goo ? 0.2 : mix(0.66, 0.28, clean)) * mix(0.12 + 1.45 * value, 0.52 + 0.46 * value, clean);
  float stroke = smoothstep(0.02, 0.10, smoothstep(0.60, 0.10, bright) * 0.86 - tile.b) * (1.0 - clean) * smoothstep(90.0, 30.0, vDeep);
  c = mix(c, INK * (0.5 + vPaint * 0.5), stroke * 0.85);
  // The drawing itself.
  c = mix(INK, c, smoothstep(0.03, 0.42, tile.r)) * (0.72 + 0.42 * tile.r);

  if (goo) c = mix(c, vec3(0.97, 1.0, 0.80), tile.g * smoothstep(70.0, 20.0, vDeep));
  else if (windows) {
    vec2 count = look < 1.5 ? vec2(2.0) : vec2(4.0, 2.0), id = floor(on * count);
    float far = clamp(max(px.x / span.x * count.x, px.y / span.y * count.y) * 2.2 - 0.6, 0.0, 1.0);
    float a = roll(id + seed), b = roll(id.yx + seed * 1.7), lamp = mix(step(look < 1.5 ? 0.42 : 0.34, a), 0.6, far) * warmth;
    vec3 tone = b < 0.42 ? vec3(1.0, 0.72, 0.26) : b < 0.62 ? vec3(0.80, 1.0, 0.16) : b < 0.82 ? vec3(1.0, 0.36, 0.72) : vec3(0.36, 0.90, 1.0);
    vec3 pane = mix(vec3(0.13, 0.08, 0.24), vec3(0.42, 0.20, 0.50), clamp(vOn.y * 0.02 + fract(on.y * count.y) * 0.2, 0.0, 1.0)) * (0.55 + 0.6 * tile.r);
    if (clean > 0.5) pane = mix(vec3(0.42, 0.66, 0.92), vec3(1.0, 0.86, 0.72), fract(on.y * count.y)) * (0.6 + 0.5 * tile.r);
    vec3 view = mix(pane, tone * (0.16 + 1.0 * tile.r), lamp * (1.0 - 0.6 * clean));
    // Where a shout has been: a dark hole with teeth of glass round it.
    if (broken[0].w > 0.0) {
      float gone = 0.0;
      for (int i = 0; i < 6; i++) if (distance(vAt, broken[i].xyz) < broken[i].w - 1.2 * a) gone = 1.0;
      vec2 q = fract(on * count) - 0.5;
      float way = atan(q.y, q.x), tooth = abs(fract(way * 2.2 + a * 3.0) - 0.5) * 2.0;
      view = mix(view, mix(vec3(0.05, 0.03, 0.10), vec3(0.8, 0.95, 1.0), step(0.16 + 0.16 * tooth, max(abs(q.x), abs(q.y)))), gone * (1.0 - far));
    }
    c = mix(c, view, tile.g);
  } else c = mix(c, vec3(0.44, 0.62, 0.06) * (0.16 + 0.85 * value) * (0.5 + 0.6 * tile.r), tile.g * (1.0 - clean) * 0.75 * smoothstep(9.0, 0.5, vUp));

  // What fourteen metres of any big wall have been through: soot, and slime from every ledge. Floors and roofs only have the soot.
  if (drawn > 0.5 && vRim.y > 3.0 && vRim.x > 3.0 && !goo && clean < 0.5 && vDeep < 200.0) {
    vec3 up = cross(dFdx(vAt), dFdy(vAt)); float upright = step(abs(up.y), 0.7 * length(up));
    vec3 grime = textureGrad(tiles, vec3(vOn / 14.0 + seed * vec2(0.317, 0.0), 4.0), ox / 14.0, oy / 14.0).rgb;
    c *= 1.0 - 0.42 * grime.r;
    float slime = upright * smoothstep(0.42, 0.55, grime.g) * step(0.45, roll(vec2(floor(vOn.x / 14.0 + seed * 0.317), seed)));
    vec3 ooze = mix(vec3(0.36, 0.56, 0.04), vec3(0.72, 0.95, 0.12), smoothstep(0.6, 0.95, grime.g)) * (0.45 + 0.75 * value);
    c = mix(c, INK, upright * smoothstep(0.25, 0.42, grime.g) * step(0.45, roll(vec2(floor(vOn.x / 14.0 + seed * 0.317), seed))) * 0.8 * smoothstep(80.0, 30.0, vDeep));
    c = mix(c, ooze, slime);
  }
  c = mix(c, INK, ink * mix(0.95, 0.45, clean));
  gl_FragColor = vec4(mix(c, distant(c, vDeep, vUp), goo ? 0.6 : 1.0), 1.0);
}`

export const GROUND_VERTEX = /* glsl */ `
precision highp float; uniform float grown;
attribute vec3 position; attribute vec4 lights;
uniform mat4 world; uniform mat4 viewProjection; uniform float span;
varying vec3 vLight; varying vec2 vUV; varying vec2 vAt; varying float vDeep;
void main() {
  vLight = lights.rgb; vAt = position.xz; vUV = position.xz / span + 0.5;
  gl_Position = viewProjection * world * vec4(position, 1.0);
  vDeep = gl_Position.w * grown;
}`
export const GROUND_FRAGMENT = /* glsl */ `
precision highp float; precision highp sampler2DArray;
varying vec3 vLight; varying vec2 vUV; varying vec2 vAt; varying float vDeep;
uniform sampler2D streets; uniform sampler2D light; uniform sampler2DArray tiles; uniform float drawn; uniform float now;
// Whether Blender's light picture is there, how many metres it spans, and what its numbers mean.
uniform vec3 lit;
${HAZE_GLSL}${LIGHT_GLSL}
/** How far inside a block a point is on one axis, below nought out on the road (BLOCKS in plan.ts). */
float within(float v) {
  float a = abs(v);
  return max(max(13.0 - abs(a - 23.0), 13.0 - abs(a - 59.0)), 12.0 - abs(a - 94.0));
}
void main() {
  vec3 on = unpack(vLight);
  if (lit.x > 0.5) {
    vec2 at = vAt / lit.y + 0.5; vec3 baked = texture2D(light, at).rgb * lit.z; baked *= baked;
    on = mix(on, baked, smoothstep(0.5, 0.42, max(abs(at.x - 0.5), abs(at.y - 0.5))));
  }
  float kerb = min(within(vAt.x), within(vAt.y)), step_ = fwidth(kerb) + 1e-4, paving = smoothstep(0.0, step_, kerb);
  vec2 ox = dFdx(vAt), oy = dFdy(vAt);
  vec3 tile = vec3(0.86, 0.0, 0.5);
  if (drawn > 0.5 && vDeep < 90.0) tile = paving > 0.5 ? textureGrad(tiles, vec3(vAt.yx / 4.4, 10.0), ox.yx / 4.4, oy.yx / 4.4).rgb : textureGrad(tiles, vec3(vAt / 5.2, 11.0), ox / 5.2, oy / 5.2).rgb;
  // The drawing of the streets ends where the city does; past it there is only dirt.
  vec3 paint = max(abs(vUV.x - 0.5), abs(vUV.y - 0.5)) > 0.499 ? vec3(0.27, 0.19, 0.32) : texture2D(streets, vUV).rgb;
  float most = max(on.r, max(on.g, on.b)), bright = 1.0 - exp(-most * 1.5), value = mix(bright, floor(bright * 4.0 + 0.5 + (tile.b - 0.5) * 0.85) / 4.0, 0.55);
  vec3 hue = on / (most + 1e-4); hue = mix(vec3(dot(hue, vec3(0.333))), hue, 0.9);
  vec3 c = paint * mix(vec3(1.0), hue, 0.7) * (0.10 + 1.45 * value);
  float near = smoothstep(70.0, 18.0, vDeep), stroke = smoothstep(0.02, 0.10, smoothstep(0.58, 0.10, bright) * 0.86 - tile.b);
  c = mix(c, INK * (0.5 + paint * 0.5), stroke * 0.8 * near);
  c = mix(c, mix(INK, c, smoothstep(0.03, 0.42, tile.r)) * (0.72 + 0.42 * tile.r), near);
  // Slime lies where it likes, and runs along every kerb.
  float pool = texture(tiles, vec3(vAt / 23.0 + 0.31, 11.0), 3.5).g, edge = texture(tiles, vec3(vAt / 9.0, 11.0), 3.0).g;
  float gutter = 1.0 - smoothstep(0.0, 0.16, abs(kerb + 0.32) - 0.22 - 0.30 * edge);
  float wet = max(smoothstep(0.55, 0.75, pool) * (1.0 - paving * 0.75), gutter * (1.0 - paving));
  float ripple = 0.5 + 0.5 * sin(pool * 21.0 + edge * 5.0 - now * 0.9 + vAt.x * 0.35);
  vec3 ooze = mix(vec3(0.34, 0.54, 0.03), vec3(0.70, 0.94, 0.10), step(0.62, ripple)) * (0.42 + 0.85 * value);
  ooze = mix(ooze, vec3(0.97, 1.0, 0.80), smoothstep(0.93, 0.97, ripple) * near * 0.8);
  c = mix(c, INK, smoothstep(0.12, 0.5, wet) * 0.9); c = mix(c, ooze, smoothstep(0.5, 0.72, wet));
  // The kerb: a lip of light stone, inked on both sides.
  float lip = smoothstep(0.30 + step_, 0.30, abs(kerb - 0.2));
  c = mix(c, vec3(0.62, 0.52, 0.66) * (0.16 + 1.2 * value), lip * 0.8);
  c = mix(c, INK, (1.0 - smoothstep(0.05, 0.05 + step_, abs(kerb - 0.42)) + 1.0 - smoothstep(0.07, 0.07 + step_, abs(kerb))) * smoothstep(90.0, 30.0, vDeep) * 0.9);
  gl_FragColor = vec4(distant(c, vDeep, 0.0), 1.0);
}`

/** The night all the way round, up to the smog; and over it, for whoever gets that far, an evening somebody is paying for. */
export const SKY_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vWay;
void main() { vWay = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`
export const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWay;
uniform sampler2D dusk; uniform float low; uniform float above;
void main() {
  vec3 d = normalize(vWay);
  float turn = atan(d.x, d.z) / 6.2831853, up = (d.y - low) / (1.0 - low);
  // Two readings of the compass, so that the seam behind it is never smeared.
  vec2 a = vec2(fract(turn), clamp(up, 0.002, 0.998)), b = vec2(fract(turn + 0.5) - 0.5, a.y);
  vec2 ax = dFdx(a), ay = dFdy(a), bx = dFdx(b), by = dFdy(b);
  bool seam = abs(ax.x) + abs(ay.x) > abs(bx.x) + abs(by.x) + 0.0001;
  vec3 night = seam ? texture2D(dusk, b).rgb : texture2D(dusk, a).rgb;
  // Four flat bands, a very clean sun.
  float h = d.y + 0.012 * sin(turn * 62.831853);
  vec3 day = h < 0.02 ? vec3(1.0, 0.86, 0.66) : h < 0.12 ? vec3(1.0, 0.74, 0.62) : h < 0.30 ? vec3(0.96, 0.62, 0.70) : h < 0.58 ? vec3(0.55, 0.58, 0.90) : vec3(0.30, 0.42, 0.82);
  float sun = distance(d, normalize(vec3(-0.80, 0.17, 0.58)));
  day = mix(day, vec3(1.0, 0.95, 0.78), smoothstep(0.125, 0.12, sun) + 0.35 * smoothstep(0.24, 0.235, sun));
  gl_FragColor = vec4(mix(night, day, above), 1.0);
}`
/** The top of the smog, drawn only for eyes above it: heaps with one hard edge of gold. */
export const SMOG_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV; varying float vDeep; uniform float now;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 p = vUV; float drift = now * 0.012;
  float a = lump(p * 0.05 + drift) * 0.6 + lump(p * 0.13 - drift * 1.7) * 0.4, b = lump(p * 0.05 + drift + vec2(0.10, -0.07)) * 0.6 + lump(p * 0.13 - drift * 1.7 + vec2(0.10, -0.07)) * 0.4;
  float side = clamp((a - b) * 9.0 + 0.45, 0.0, 1.0);
  vec3 c = side > 0.72 ? vec3(1.0, 0.86, 0.60) : side > 0.42 ? vec3(0.86, 0.52, 0.62) : side > 0.2 ? vec3(0.62, 0.34, 0.60) : vec3(0.44, 0.24, 0.52);
  c = mix(c, vec3(0.52, 0.70, 0.14), smoothstep(0.34, 0.24, a) * 0.6);
  gl_FragColor = vec4(mix(c, vec3(1.0, 0.84, 0.68), min(0.92, 1.0 - exp(-vDeep * 0.0032))), 1.0);
}`
