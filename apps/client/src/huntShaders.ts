// How Finders Keepers is drawn: as a painted cel over a pen line, the way cartoons
// for grown-ups looked in the seventies. Light comes in three steps, the
// darkest is hatched by hand, and the line round everything is as thick at arm's length
// as it is across a field. Nothing is lit live, so any amount of hay costs the same.
import { ProceduralTexture, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`
/** The air over the field: peach low down. */
const AIR = `
const vec3 INK = vec3(0.110, 0.063, 0.149);
vec3 air(vec3 colour, float far) { return mix(colour, vec3(1.0, 0.70, 0.47), 0.72 * (1.0 - exp(-max(0.0, far - 9.0) * 0.022))); }`

/** `paint` is each copy's own: its tint, and how much it is lit up. */
const vertex = (copies: boolean) => `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color;
${copies ? 'attribute vec4 paint;' : 'uniform vec4 paint;'}
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform float time; uniform float sway; uniform float inked;
varying vec3 vP; varying vec3 vN; varying vec4 vPaint; varying float vFar; varying float vLit;
void main() {
  #include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  vec3 n = normalize(mat3(finalWorld) * normal);
  at.x += sway * sin(time * 1.3 + at.x * 0.7 + at.z) * max(0.0, at.y) * 0.02;
  vec4 clip = viewProjection * at;
  float line = 1.0 - step(0.25, color.a);
  at.xyz += n * line * inked * clamp(clip.w * 0.0021, 0.0006, 0.09) * (1.0 + 1.8 * paint.a);
  gl_Position = viewProjection * at;
  vP = position; vN = n; vFar = clip.w; vLit = paint.a;
  // Of the four kinds of vertex the line is 0, the copy's own colour a half and everything else 1.
  vPaint = vec4(mix(color.rgb, paint.rgb, step(0.25, color.a) * (1.0 - step(0.75, color.a))), line);
}`
const CEL = `precision highp float;
uniform float hatch; uniform vec3 sun; uniform float time; uniform float straw;
varying vec3 vP; varying vec3 vN; varying vec4 vPaint; varying float vFar; varying float vLit;
${NOISE}${AIR}
void main() {
  if (vPaint.a > 0.5) { gl_FragColor = vec4(air(mix(INK, vec3(1.0, 0.95, 0.55), vLit), vFar * 0.7), 1.0); return; }
  float light = dot(normalize(vN), sun) * 0.5 + 0.5, strands = 0.5;
  if (straw > 0.0) { strands = noise(vec2((vP.x * 0.8 - vP.y * 0.9 + vP.z * 0.7) * straw, (vP.x * 0.9 + vP.y * 0.5 - vP.z * 0.7) * straw * 0.13)); light += (strands - 0.5) * 0.42; }
  float most = smoothstep(0.60, 0.63, light), some = smoothstep(0.30, 0.33, light);
  vec3 dark = vPaint.rgb * vec3(0.50, 0.38, 0.62), mid = vPaint.rgb * vec3(0.84, 0.76, 0.86);
  vec3 colour = mix(mix(dark, mid, some), vPaint.rgb * vec3(1.05, 1.02, 0.96), most);
  if (straw > 0.0) colour = mix(mix(colour, colour * vec3(1.12, 1.14, 1.25), smoothstep(0.62, 0.68, strands)), colour * vec3(0.80, 0.68, 0.60), smoothstep(0.30, 0.24, strands));
  // Pen strokes where the light runs out, drawn on the thing itself so that both eyes agree.
  float across = (vP.x + vP.y * 1.3 + vP.z * 0.8) * hatch, wide = max(0.02, fwidth(across));
  float stroke = 1.0 - smoothstep(0.16, 0.16 + wide * 1.5, abs(fract(across) - 0.5));
  colour = mix(colour, INK, stroke * (1.0 - some) * 0.42 * smoothstep(1.1, 0.35, wide));
  colour = mix(colour, vec3(1.0, 0.93, 0.62), vLit * (0.28 + 0.14 * sin(time * 7.0)));
  gl_FragColor = vec4(air(colour, vFar), 1.0);
}`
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
    this.sky = new ShaderMaterial('hunt-sky', scene, { vertexSource: `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vP; void main() { vP = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`, fragmentSource: SKY_SEEN }, { attributes: ['position'], uniforms: ['worldViewProjection'], samplers: ['picture'] })
    this.sky.backFaceCulling = false; this.made.push(this.sky)
  }
  private cel(name: string, copies: boolean, hatch: number, sway: number, fragment = CEL, straw = 0) {
    const material = new ShaderMaterial('hunt-' + name, this.scene, { vertexSource: vertex(copies), fragmentSource: fragment }, {
      attributes: ['position', 'normal', 'color', ...(copies ? ['paint'] : [])], uniforms: ['world', 'viewProjection', 'time', 'sway', 'inked', 'hatch', 'straw', 'sun', ...(copies ? [] : ['paint'])], samplers: fragment === SLOPED ? ['picture'] : [],
    })
    material.setFloat('time', 0); material.setFloat('sway', sway); material.setFloat('inked', 1); material.setFloat('hatch', hatch); material.setFloat('straw', straw); material.setVector3('sun', SUN)
    if (!copies) material.setVector4('paint', { x: 1, y: 1, z: 1, w: 0 } as never)
    this.made.push(material)
    return material
  }
  /** Paints the sky and the straw, for whoever goes out into the field. */
  outdoors() { this.sky.setTexture('picture', this.once('sky-picture', 4096, 1024, SKY, false)); this.straw.setTexture('picture', this.once('straw-picture', 2048, 1536, STRAW, true)) }
  /** A picture worked out by the headset itself, one time. */
  private once(name: string, width: number, height: number, fragmentSource: string, mips: boolean) {
    const picture = new ProceduralTexture('hunt-' + name, { width, height } as never, { fragmentSource }, this.scene, null, mips)
    picture.refreshRate = 0; picture.wrapU = picture.wrapV = Texture.CLAMP_ADDRESSMODE; picture.anisotropicFilteringLevel = 4
    this.pictures.push(picture)
    return picture
  }
  /** Something painted on a canvas: the board, a bubble, a sign. Cut out where it is clear. */
  picture(name: string, texture: import('@babylonjs/core').BaseTexture) {
    const material = new ShaderMaterial('hunt-' + name, this.scene, { vertexSource: PICTURE.vertex, fragmentSource: PICTURE.fragment }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'shown'], samplers: ['picture'] })
    material.setTexture('picture', texture); material.setFloat('shown', 1); material.backFaceCulling = false
    this.made.push(material)
    return material
  }
  tick(time: number) { for (const material of this.made) material.setFloat('time', time) }
  dispose() { for (const thing of [...this.made, ...this.pictures]) thing.dispose() }
}
