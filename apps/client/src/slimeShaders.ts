// How Slime City is drawn (t-052): like its cards. One look for everything
// solid: flat paint in steps of light, pen strokes where the light runs out,
// black ink round the edges. The light itself was worked out in Blender
// (tools/slime-set) and costs one picture to read; nothing here is lit live.

/** Things that breathe: used by the flesh, its ink outline and nothing else. */
const BREATHE = `
uniform float time;
vec3 breathe(vec3 p, vec3 n, float amount) {
  float slow = sin(time * 1.1 + p.y * 1.4 + p.x * 0.8), deep = sin(time * 2.3 + p.x * 5.0 + p.y * 4.0 + p.z * 3.0);
  vec3 q = p + n * amount * (0.022 * slow + 0.008 * deep);
  // What lives in the toilet looks about.
  vec2 d = p.xz - vec2(4.6, 1.45);
  float up = max(0.0, p.y - 0.42) * step(dot(d, d), 0.5) * step(p.y, 1.6) * amount;
  q.x += up * 0.22 * sin(time * 1.7 + p.y * 3.0);
  q.z += up * 0.18 * sin(time * 1.3 + p.y * 2.2 + 1.0);
  return q;
}`
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`
/** The sewer's own air: lime near the water, violet toward the way out. */
const AIR = `
const vec3 INK = vec3(0.075, 0.045, 0.105);
vec3 air(vec3 colour, vec3 p, float far) {
  float out_ = smoothstep(9.3, 11.0, p.z);
  float thick = (1.0 - exp(-far * 0.034)) * out_;
  vec3 haze = mix(vec3(0.24, 0.40, 0.07), vec3(0.50, 0.16, 0.52), smoothstep(16.0, 44.0, p.z));
  return mix(colour, haze * mix(1.15, 0.8, smoothstep(-1.5, 4.0, p.y)), thick * 0.85);
}`

export const INKED = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color;
uniform mat4 world; uniform mat4 viewProjection; uniform float living;
varying vec3 vP; varying vec2 vTile; varying vec2 vLit; varying vec4 vPaint;
${BREATHE}
void main() {
  vec3 p = breathe(position, normal, living);
  vP = position; vTile = uv; vLit = uv2; vPaint = color;
  gl_Position = viewProjection * world * vec4(p, 1.0);
}`,
  fragment: `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray tiles; uniform sampler2D light; uniform vec3 eye; uniform float level; uniform float flicker; uniform float time;
varying vec3 vP; varying vec2 vTile; varying vec2 vLit; varying vec4 vPaint;
${AIR}
void main() {
  vec3 tile = texture(tiles, vec3(vTile, floor(vPaint.a * 16.0))).rgb;
  vec3 lit = texture2D(light, vLit).rgb; lit *= lit * level * flicker;
  float most = max(lit.r, max(lit.g, lit.b)), bright = 1.0 - exp(-most * 1.85);
  // Steps of light, their edges torn by the pen strokes.
  float stepped = floor(bright * 4.0 + 0.5 + (tile.b - 0.5) * 0.85) / 4.0;
  float value = mix(bright, stepped, 0.62);
  vec3 hue = lit / (most + 1e-4);
  hue = mix(vec3(dot(hue, vec3(0.333))), hue, 0.86);
  vec3 paint = vPaint.rgb;
  vec3 colour = paint * mix(vec3(1.0), hue, 0.74) * (0.10 + 1.42 * value);
  // Hatching where it is dark.
  float dark = smoothstep(0.62, 0.10, bright);
  float stroke = smoothstep(0.02, 0.09, dark * 0.86 - tile.b);
  colour = mix(colour, INK * (0.5 + paint * 0.5), stroke * 0.9);
  colour = mix(INK, colour, smoothstep(0.03, 0.42, tile.r)) * (0.72 + 0.42 * tile.r);
  // Old slime in the cracks, still faintly alight.
  float muck = tile.g * smoothstep(3.4, 0.0, vP.y) * 0.85;
  colour = mix(colour, vec3(0.42, 0.62, 0.05) * (0.22 + 0.95 * value) * (0.55 + 0.6 * tile.r), muck);
  gl_FragColor = vec4(air(colour, vP, distance(eye, vP)), 1.0);
}`,
}

export const OUTLINE = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
uniform mat4 world; uniform mat4 viewProjection; uniform vec3 eye;
varying vec3 vP;
${BREATHE}
void main() {
  vec3 p = breathe(position, normal, uv.y);
  // Never thinner than a pen line, and never a border close up.
  float far = distance(eye, p);
  vP = position;
  gl_Position = viewProjection * world * vec4(p + normal * uv.x * clamp(far * 0.30, 0.35, 2.6), 1.0);
}`,
  fragment: `precision highp float;
uniform vec3 eye; varying vec3 vP;
${AIR}
void main() { gl_FragColor = vec4(air(INK * 0.6, vP, distance(eye, vP)), 1.0); }`,
}

/** Wet, bright and moving down. Also the drips, and whatever is about to burst. */
export const GOO = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform float time; uniform mat4 toRoom;
varying vec3 vP; varying vec3 vN; varying vec4 vPaint;
void main() {
  #include<instancesVertex>
  vec4 at = toRoom * finalWorld * vec4(position, 1.0);
  vN = mat3(toRoom) * mat3(finalWorld) * normal; vPaint = color;
  float outside = step(9.45, at.z);
  float run = sin(at.y * 9.0 + time * (1.6 + 4.0 * outside) + at.x * 5.0 + at.z * 3.0);
  vec3 swell = normalize(vN) * run * mix(0.006, 0.05, outside);
  vP = at.xyz + swell;
  gl_Position = viewProjection * (finalWorld * vec4(position, 1.0) + vec4(inverse(mat3(toRoom)) * swell, 0.0));
}`,
  fragment: `precision highp float;
uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec4 vPaint;
${NOISE}${AIR}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP);
  float outside = step(9.45, vP.z), facing = abs(dot(n, v));
  float side = vP.x * 3.0 + vP.z * 3.0;
  float flow = noise(vec2(side * 1.6, vP.y * 2.4 + time * mix(0.32, 2.6, outside)));
  float fine = noise(vec2(side * 6.0, vP.y * 5.0 + time * mix(0.5, 4.0, outside)));
  float lit = dot(n, normalize(vec3(-0.35, 0.8, -0.5))) * 0.5 + 0.5 + (flow - 0.5) * 0.7;
  float band = lit < 0.34 ? 0.30 : lit < 0.62 ? 0.62 : 1.0;
  vec3 colour = vPaint.rgb * mix(band, lit, 0.25) * 1.08;
  colour += vec3(0.10, 0.16, 0.0) * smoothstep(0.55, 0.8, fine) * band;
  // One hard highlight, as the cards have.
  vec3 h = normalize(v + normalize(vec3(-0.4, 1.0, -0.5)));
  colour = mix(colour, vec3(0.97, 1.0, 0.80), smoothstep(0.955, 0.972, dot(n, h) + (fine - 0.5) * 0.02));
  colour = mix(INK, colour, smoothstep(0.16, 0.27, facing + (flow - 0.5) * 0.08));
  gl_FragColor = vec4(air(colour, vP, distance(eye, vP)), 1.0);
}`,
}

export const GLASS = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vPaint;
void main() { vP = position; vN = normal; vUv = uv; vPaint = color; gl_Position = viewProjection * world * vec4(position, 1.0); }`,
  fragment: `precision highp float;
uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vPaint;
${NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP);
  float facing = abs(dot(n, v)), rim = smoothstep(0.55, 0.12, facing), edge = smoothstep(0.20, 0.10, facing);
  vec3 r = reflect(-v, n);
  float streak = smoothstep(0.03, 0.0, abs(r.x * 0.7 + r.z * 0.4 - 0.45) - 0.05) * step(0.35, facing);
  // Bubbles, only in the big tanks.
  float tank = step(vP.x, -3.9) * step(1.0, vP.z);
  vec2 g = vec2(vP.z * 9.0 + vP.x * 9.0, vP.y * 7.0 - time * 1.1), cell = floor(g), f = fract(g) - 0.5;
  float r0 = 0.10 + 0.24 * hash(cell + 3.0), d = length(f - (vec2(hash(cell), hash(cell + 7.0)) - 0.5) * 0.4);
  float bubble = tank * step(0.72, hash(cell + 11.0)) * smoothstep(0.05, 0.0, abs(d - r0));
  float murk = 0.75 + 0.5 * noise(vec2(vP.z * 3.0 + vP.x * 3.0, vP.y * 2.0 - time * 0.15));
  vec3 colour = vPaint.rgb * murk * 0.85;
  float alpha = 0.26 + 0.30 * rim;
  colour = mix(colour, vec3(0.95, 1.0, 0.85), max(streak * 0.85, bubble * 0.8));
  alpha = max(alpha, max(streak * 0.7, bubble * 0.75));
  colour = mix(colour, vec3(0.075, 0.045, 0.105), edge); alpha = max(alpha, edge * 0.95);
  gl_FragColor = vec4(colour, alpha);
}`,
}

/** The river: broad ink ripples sliding toward the city. */
export const RIVER = {
  vertex: `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP;
void main() { vP = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`,
  fragment: `precision highp float;
uniform vec3 eye; uniform float time; uniform vec3 falls[4]; varying vec3 vP;
${NOISE}${AIR}
void main() {
  vec2 p = vP.xz; float far = distance(eye, vP);
  float churn = 0.0;
  for (int i = 0; i < 4; i++) { vec2 d = p - falls[i].xy; churn += exp(-dot(d, d) * 0.55); }
  vec2 q = vec2(p.x * 0.9, p.y * 0.34 - time * 0.42);
  q += 0.7 * vec2(noise(q * 1.7 + time * 0.12), noise(q * 1.5 + 9.0 - time * 0.1));
  float wave = noise(q * 1.5) + 0.45 * noise(q * 3.4 + 4.0) + churn * 0.5 * sin(time * 5.0 + far);
  float lines = abs(fract(wave * 4.0) - 0.5) * 2.0, width = 0.20 + 0.02 * far;
  vec3 deep = vec3(0.03, 0.20, 0.17), mid = vec3(0.07, 0.42, 0.30), top = vec3(0.45, 0.72, 0.08);
  float band = clamp(wave * 0.85, 0.0, 1.0);
  vec3 colour = band < 0.45 ? deep : band < 0.78 ? mid : top;
  colour = mix(colour, vec3(0.06, 0.05, 0.12), smoothstep(width + 0.10, width, lines) * smoothstep(34.0, 8.0, far));
  colour = mix(colour, vec3(0.80, 1.0, 0.30), smoothstep(0.35, 0.75, churn) * step(0.45, noise(p * 3.0 + time * vec2(0.4, 1.7))));
  // The city's light on the way out.
  colour += vec3(0.42, 0.10, 0.36) * smoothstep(22.0, 44.0, vP.z) * step(0.55, noise(vec2(p.x * 0.8, p.y * 2.4 - time)));
  // A scum line along the stone.
  colour = mix(colour, vec3(0.62, 0.82, 0.12), smoothstep(3.55, 3.8, abs(p.x) + 0.35 * noise(vec2(p.y * 1.4 - time * 0.2, 2.0))));
  gl_FragColor = vec4(air(colour, vP, far), 1.0);
}`,
}

/** Eyeballs: thin instances, already turned toward whoever is in the room. `mood` is lid (0 open, 1 shut) and seed. */
export const EYE = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec4 mood;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 vL; varying vec3 vN; varying vec4 vMood; varying float vUp; varying vec3 vW;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  vL = normalize(position); vN = normalize(mat3(finalWorld) * position); vMood = mood; vW = at.xyz;
  vUp = vN.y;
  gl_Position = viewProjection * at;
}`,
  fragment: `precision highp float;
uniform vec3 eyeWorld; varying vec3 vL; varying vec3 vN; varying vec4 vMood; varying float vUp; varying vec3 vW;
${NOISE}
void main() {
  vec3 INK = vec3(0.075, 0.045, 0.105);
  float off = acos(clamp(-vL.z, -1.0, 1.0)), turn = atan(vL.y, vL.x);
  // Bloodshot from the back forward.
  float vein = abs(noise(vec2(turn * 3.2 + vMood.y * 9.0, off * 4.0)) - 0.5) + 0.05 * noise(vec2(turn * 9.0, off * 9.0));
  vec3 white = mix(vec3(0.93, 0.86, 0.66), vec3(0.78, 0.40, 0.36), smoothstep(0.7, 1.5, off));
  vec3 colour = mix(vec3(0.78, 0.05, 0.16), white, smoothstep(0.015, 0.05, vein + max(0.0, 0.85 - off) * 0.25));
  float spokes = noise(vec2(turn * 8.0, off * 3.0));
  vec3 iris = mix(vec3(0.30, 0.52, 0.02), vec3(0.88, 1.0, 0.16), smoothstep(0.24, 0.50, off + (spokes - 0.5) * 0.22));
  colour = mix(iris, colour, smoothstep(0.53, 0.55, off));
  colour = mix(colour, INK, smoothstep(0.045, 0.02, abs(off - 0.54)));
  // A goat's pupil, widening as you come near.
  float pupil = length(vec2(vL.x / mix(0.17, 0.30, vMood.z), vL.y / mix(0.05, 0.16, vMood.z)));
  colour = mix(INK * 0.4, colour, smoothstep(0.92, 1.06, pupil));
  float shade = dot(vN, normalize(vec3(0.2, 0.9, 0.3))) * 0.5 + 0.5;
  colour *= shade < 0.35 ? 0.45 : shade < 0.6 ? 0.78 : 1.0;
  vec3 v = normalize(eyeWorld - vW);
  colour = mix(colour, vec3(1.0), smoothstep(0.955, 0.965, dot(vN, normalize(v + vec3(0.25, 0.75, 0.2)))));
  float lid = mix(1.4, -0.12, vMood.x), low = mix(-1.4, -0.12, vMood.x);
  float open = min(lid - vUp, vUp - low);
  colour = mix(vec3(0.62, 0.16, 0.36) * (0.5 + 0.6 * shade), colour, step(0.0, open));
  colour = mix(INK, colour, smoothstep(0.02, 0.06, abs(open)));
  colour = mix(INK, colour, smoothstep(0.10, 0.24, abs(dot(vN, v))));
  gl_FragColor = vec4(colour, 1.0);
}`,
}

/** Puddles, and the ring a drip makes in one. `pool` is radius, seconds since the last drip, seed. */
export const PUDDLE = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec4 pool;
#include<instancesDeclaration>
uniform mat4 viewProjection; varying vec2 vQ; varying vec4 vPool; varying vec3 vW;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  vQ = position.xz * 2.0; vPool = pool; vW = at.xyz;
  gl_Position = viewProjection * at;
}`,
  fragment: `precision highp float;
uniform vec3 eyeWorld; uniform float time; varying vec2 vQ; varying vec4 vPool; varying vec3 vW;
${NOISE}
void main() {
  float turn = atan(vQ.y, vQ.x), r = length(vQ), seed = vPool.z * 17.0;
  float edge = 0.70 + 0.10 * sin(turn * 3.0 + seed) + 0.08 * sin(turn * 5.0 - seed * 2.0) + 0.05 * sin(turn * 2.0 + time * 0.35 + seed);
  if (r > edge) discard;
  float in_ = edge - r, metres = vPool.x;
  float ring = r * metres - vPool.y * 0.75, wave = exp(-vPool.y * 2.6) * sin(ring * 34.0) * exp(-abs(ring) * 7.0);
  float swirl = noise(vQ * 2.2 * metres + vec2(seed, time * 0.12)) + wave * 1.6;
  vec3 colour = swirl < 0.34 ? vec3(0.27, 0.42, 0.03) : swirl < 0.66 ? vec3(0.47, 0.68, 0.06) : vec3(0.66, 0.88, 0.14);
  // Bubbles that rise and burst.
  vec2 g = vQ * metres * 7.0 + seed, cell = floor(g), f = fract(g) - 0.5;
  float life = fract(time * 0.22 + hash(cell)), size = 0.34 * life * step(0.62, hash(cell + 5.0)) * step(life, 0.94), d = length(f);
  colour = mix(colour, vec3(0.80, 0.97, 0.26), smoothstep(size, size - 0.05, d) * step(0.02, size));
  colour = mix(colour, vec3(0.075, 0.045, 0.105), smoothstep(0.05, 0.02, abs(d - size)) * step(0.05, size));
  vec3 v = normalize(eyeWorld - vW);
  vec3 n = normalize(vec3((swirl - 0.5) * 0.5, 1.0, (noise(vQ * 3.0 + seed) - 0.5) * 0.5));
  colour = mix(colour, vec3(0.98, 1.0, 0.82), smoothstep(0.972, 0.982, dot(n, normalize(v + vec3(0.2, 1.0, 0.6)))) * step(0.66, noise(vQ * vec2(2.6, 4.6) * metres * 1.6 + seed + 4.0)));
  colour = mix(vec3(0.075, 0.045, 0.105), colour, smoothstep(0.012, 0.03, in_ * metres));
  gl_FragColor = vec4(colour, 1.0);
}`,
}

/** The curtain in the doorway: a sheet of slime that draws itself up. */
export const CURTAIN = {
  vertex: `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform float time; varying vec3 vP;
void main() {
  vP = position; vec3 p = position;
  p.z += 0.035 * sin(position.x * 5.0 + time * 0.9) * sin(position.y * 2.0 - time * 1.3);
  gl_Position = viewProjection * world * vec4(p, 1.0);
}`,
  fragment: `precision highp float;
uniform float time; uniform float open; varying vec3 vP;
${NOISE}
void main() {
  float high = vP.y + 1.45;
  float strand = noise(vec2(vP.x * 5.0, 3.0)) * 0.75 + noise(vec2(vP.x * 13.0, 8.0)) * 0.35;
  float hem = open * 2.92 - strand * 0.62 * smoothstep(0.0, 0.35, open) - 0.03 * sin(time * 1.4 + vP.x * 7.0) * open;
  if (high < hem) discard;
  float flow = noise(vec2(vP.x * 4.2, high * 1.3 + time * 0.38)), fine = noise(vec2(vP.x * 15.0, high * 2.6 + time * 0.75));
  float lit = flow * 0.75 + fine * 0.35 + 0.10 * sin(vP.x * 9.0);
  vec3 colour = lit < 0.36 ? vec3(0.20, 0.33, 0.02) : lit < 0.62 ? vec3(0.43, 0.64, 0.05) : vec3(0.66, 0.88, 0.13);
  colour = mix(colour, vec3(0.97, 1.0, 0.78), smoothstep(0.80, 0.84, lit));
  colour = mix(vec3(0.075, 0.045, 0.105), colour, smoothstep(0.02, 0.055, abs(lit - 0.36)) * smoothstep(0.012, 0.05, high - hem + step(open, 0.01)));
  gl_FragColor = vec4(colour, 1.0);
}`,
}

/** Posters, the sign and the city at the end of the tunnel. \`color\` is brightness, sign, far. */
export const PICTURES = {
  vertex: `precision highp float;
attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vUv; varying vec4 vKind;
void main() { vUv = uv; vKind = color; gl_Position = viewProjection * world * vec4(position, 1.0); }`,
  fragment: `precision highp float;
uniform sampler2D pictures; uniform float time; varying vec2 vUv; varying vec4 vKind;
void main() {
  vec4 seen = texture2D(pictures, vUv);
  if (seen.a < 0.5) discard;
  // The sign's tubes were never wired properly.
  float buzz = 0.93 + 0.07 * sin(time * 47.0) - 0.55 * step(0.985, sin(time * 1.7) * sin(time * 2.9 + 1.0)) * step(0.0, sin(time * 61.0));
  gl_FragColor = vec4(seen.rgb * vKind.r * mix(1.0, buzz, vKind.g), 1.0);
}`,
}
