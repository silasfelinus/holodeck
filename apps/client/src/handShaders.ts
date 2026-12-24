// How a hand is drawn: the model bent by its twenty-five joints, lit simply,
// with a bright rim so that it reads in a dark room. As a mesh, its own faces
// are drawn on it in light. Only the shaders are here, so that a tool can run
// them without a browser.
import { JOINTS } from './handSkeleton.ts'

export const HAND_VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 joints; attribute vec4 weights; attribute vec4 edges; attribute float cuff;
uniform mat4 viewProjection; uniform vec4 rows[${JOINTS * 3}];
varying vec3 vAt; varying vec3 vNormal; varying vec4 vEdges; varying float vCuff;
void main() {
  vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    int j = int(joints[i] + 0.5) * 3; float w = weights[i];
    a += rows[j] * w; b += rows[j + 1] * w; c += rows[j + 2] * w;
  }
  vec4 p = vec4(position, 1.0);
  vAt = vec3(dot(a, p), dot(b, p), dot(c, p));
  vNormal = vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal));
  vEdges = edges;
  vCuff = cuff;
  gl_Position = viewProjection * vec4(vAt, 1.0);
}`

export const HAND_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vAt; varying vec3 vNormal; varying vec4 vEdges; varying float vCuff;
uniform vec3 eye; uniform vec3 body; uniform vec3 line; uniform float mesh; uniform float pinch;
void main() {
  // Past the wrist the hand comes apart into nothing, so that no cut end shows.
  float gone = smoothstep(-0.004, 0.021, vCuff), grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (gone > 0.0 && grain < gone) discard;
  vec3 n = normalize(vNormal), v = normalize(eye - vAt);
  float facing = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - facing, 2.6) * (1.0 - gone);
  float key = clamp(dot(n, vec3(-0.36, 0.80, -0.48)) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = body * mix(mix(0.46, 0.34, mesh), 1.06, key * key) * mix(0.72, 1.0, facing);
  // A line where a corner is nearly on an edge, one and a half pixels wide however near the hand is; far off, where lines would run together, they fade into the body.
  vec3 wide = fwidth(vEdges.xyz), on = 1.0 - smoothstep(wide * 0.55, wide * 1.55, vEdges.xyz);
  float near = 1.0 - smoothstep(0.24, 0.80, max(wide.x, max(wide.y, wide.z)));
  float drawn = max(on.x, max(on.y, on.z)) * near * mesh;
  c = mix(c, line * mix(0.62, 1.0, key), drawn * 0.80);
  c += line * rim * mix(0.34, 0.75, mesh);
  c += line * vEdges.w * pinch * 1.1;
  gl_FragColor = vec4(c, 1.0);
}`
