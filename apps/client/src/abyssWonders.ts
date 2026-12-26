// The ocean's rare events, drawn (Conductor resonance-worlds t-012). When they come and what
// they do is packages/abyssal/wonders.ts; most of it is done with what swims and drifts there
// already (abyssShaders.ts). What is new is the Leviathan: one mesh that bends along its own
// back, dark in the dark, with its lights on. Along its throat run twelve lines, one for each
// note, and they play what is being played.
import { Matrix, Mesh, Vector3, VertexData } from '@babylonjs/core'
import type { Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import { LONG, SPINE, WIDE, leviathan } from '../../../packages/abyssal/leviathan.ts'
import type { Vec3 } from '../../../packages/abyssal/plan.ts'
import { SeaWonders } from '../../../packages/abyssal/wonders.ts'
import type { WonderId } from '../../../packages/abyssal/wonders.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { DAYLIGHT, NET, SEA } from './abyssShaders'
import type { AbyssPaint } from './abyssShaders'
import { rareCalendar } from './rareCalendar'

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 own;
uniform mat4 viewProjection; uniform vec3 home; uniform vec3 back[${SPINE}]; uniform vec3 left[${SPINE}]; uniform float stroke;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vQ;
void main() {
  // Which point of its back this hangs from, and smoothly between two of them.
  float u = clamp(position.z, 0.0, 1.06) * ${(SPINE - 1).toFixed(1)}; int i = int(min(floor(u), ${(SPINE - 2).toFixed(1)})); float t = u - float(i), t2 = t * t, t3 = t2 * t;
  vec3 a = back[i], b = back[i + 1], before = i > 0 ? back[i - 1] : a * 2.0 - b, after = i < ${SPINE - 2} ? back[i + 2] : b * 2.0 - a;
  vec3 at = 0.5 * (2.0 * a + (b - before) * t + (2.0 * before - 5.0 * a + 4.0 * b - after) * t2 + (3.0 * a - before - 3.0 * b + after) * t3);
  vec3 along = -normalize(0.5 * ((b - before) + 2.0 * (2.0 * before - 5.0 * a + 4.0 * b - after) * t + 3.0 * (3.0 * a - before - 3.0 * b + after) * t2));
  vec3 side = normalize(mix(left[i], left[i + 1], t)), up = normalize(cross(along, side)); side = cross(up, along);
  vec3 p = position, n = normal;
  // Its arms are wings, and slower than its tail.
  if (own.x > 0.5 && own.x < 1.5) { float turn = sin(stroke * 3.1415927 - own.y * 0.9) * own.y; p.y += turn * own.y * 2.1; n.x -= turn * 0.45 * sign(position.x); }
  if (own.x > 1.5 && own.x < 2.5) p.y += sin((stroke - 0.78) * 6.2831853) * own.y * own.y * 0.7;
  vP = at + side * p.x + up * p.y; vN = side * n.x + up * n.y + along * n.z; vC = color; vQ = vec4(position.x, position.y, position.z, own.x);
  gl_Position = viewProjection * vec4(vP + home, 1.0);
}`
const FRAGMENT = `precision highp float;
uniform vec3 eye; uniform float time; uniform float seen; uniform vec2 beat; uniform vec3 noteTones[12]; uniform float notes[12]; uniform vec3 songTone;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vQ;
${SEA}${NET}
float lose(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Lamps in its skin: one in some of the cells of a net laid over it, each as large as it likes. */
float lamps(vec2 p, float share, float soft) {
  vec2 cell = floor(p), q = fract(p) - 0.5; float k = lose(cell); if (k > share) return 0.0;
  vec2 off = (vec2(lose(cell + 7.0), lose(cell + 19.0)) - 0.5) * 0.5; float r = 0.10 + 0.13 * k / share; return smoothstep(r + soft, r * 0.35, length(q - off));
}
void main() {
  vec3 n = normalize(vN), way = vP - eye; float far = length(way); vec3 v = -way / max(far, 0.001);
  float u = vQ.z, body = 1.0 - step(0.5, vQ.w), day = max(0.0, dot(n, DAY)), rim = 1.0 - max(0.0, dot(n, v)), soft = 0.05 + far * 0.004;
  vec2 round_ = vec2(u * ${LONG.toFixed(1)}, atan(vQ.x, -vQ.y) * ${(WIDE * 0.42).toFixed(2)});
  // Old skin: marks that lie along it, and pale ones where something held on for a while.
  vec3 weave = texture2D(waves, vec2(round_.x * 0.055, round_.y * 0.16)).rgb; vec3 skin = vC.rgb * (0.62 + 0.62 * weave.g) + vec3(0.10, 0.13, 0.15) * smoothstep(0.66, 0.86, texture2D(waves, round_ * 0.17 + 0.4).g) * body;
  vec3 light = mix(vec3(0.075, 0.140, 0.260), vec3(0.340, 0.580, 0.660), n.y * 0.5 + 0.5) + vec3(0.50, 0.62, 0.52) * day * 0.8 + vec3(0.80, 0.95, 0.78) * net(vP.xz, time) * smoothstep(0.1, 0.6, day);
  // How far round from the middle of its belly, 0 to 1 on either side.
  float down = abs(atan(vQ.x, -vQ.y)) / 3.1415927, fold = 0.0, lit = 0.0; vec3 glow = vec3(0.0);
  // The light that runs from its head to its tail with the beat.
  float run = fract(beat.y * 0.25), pass = u - run * 1.5 + 0.2, wave = exp(-pass * pass * 60.0) * beat.x;
  if (body > 0.5) {
    // Twelve lines along the throat, six on either side.
    float grooves = smoothstep(0.045, 0.10, u) * smoothstep(0.60, 0.50, u) * smoothstep(0.415, 0.40, down), across = down * 15.0, line = abs(fract(across) - 0.5), wide = 0.10 + min(0.22, far * 0.0028);
    int which = int(min(5.0, floor(across))) * 2 + (vQ.x > 0.0 ? 1 : 0); fold = grooves * smoothstep(0.5, 0.25, line);
    float on = grooves * smoothstep(wide + 0.10, wide * 0.4, line) * (0.75 + 0.25 * sin(round_.x * 1.3 - time * 1.1)); glow += mix(vec3(0.28, 0.85, 0.95), noteTones[which], 0.85) * on * (0.50 + 1.25 * notes[which] + 0.6 * wave);
    // Lamps down its flanks and over its back, thickest along the line where it turns pale.
    float flank = exp(-pow((down - 0.52) * 6.5, 2.0)), back_ = smoothstep(0.55, 0.8, down) * 0.55, belly = smoothstep(0.50, 0.66, u) * smoothstep(0.5, 0.2, down) * 0.9, there = max(flank, max(back_, belly)) * smoothstep(0.03, 0.10, u);
    float big = lamps(round_ * 0.85, 0.42, soft), small = lamps(round_ * 2.3 + 40.0, 0.30, soft * 2.0) * smoothstep(60.0, 20.0, far); vec3 tone = mix(vec3(0.42, 0.95, 1.0), mix(songTone, vec3(1.0), 0.25), 0.55);
    glow += tone * there * (big * 1.25 + small * 0.75) * (0.85 + 0.35 * sin(time * 0.6 + round_.x * 0.4) + 1.3 * wave);
    // The corner of the mouth, a long curve.
    float lip = abs(down - 0.50 - 0.05 * sin(u * 20.0)); skin *= 1.0 - 0.55 * smoothstep(0.022, 0.008, lip) * smoothstep(0.135, 0.12, u);
    lit = wave * 0.10;
  } else if (vQ.w < 2.5) glow += mix(vec3(0.40, 0.92, 1.0), songTone, 0.4) * vC.a * vC.a * vC.a * (0.55 + 0.6 * beat.x);
  else { float shine = pow(max(0.0, dot(n, normalize(v + DAY))), 40.0); glow += vec3(0.85, 0.95, 1.0) * shine + vec3(0.85, 0.62, 0.30) * smoothstep(0.62, 0.80, dot(n, v)) * smoothstep(0.97, 0.86, dot(n, v)) * 0.8; }
  skin *= 1.0 - 0.55 * fold;
  vec3 colour = skin * light + vec3(0.06, 0.24, 0.32) * rim * rim * (0.8 + lit) + songTone * lit;
  // Its lights reach further through the water than it does itself.
  vec3 sea = sunk(colour, vP, eye), out_ = mix(water(way / max(far, 0.001)), sea, seen) + glow * seen * exp(-far * 0.013);
  gl_FragColor = vec4(out_ / max(1.0, max(out_.r, max(out_.g, out_.b)) * 0.96), 1.0);
}`

export class AbyssWonders {
  readonly sea = new SeaWonders(undefined, rareCalendar)
  private readonly mesh: Mesh
  private readonly paint: AbyssPaint
  private readonly skin: ShaderMaterial
  private readonly canvas: HTMLCanvasElement
  private eyes: Vec3 = [0, 0, 0]
  private felt = 0
  constructor(scene: Scene, root: TransformNode, home: Vector3, paint: AbyssPaint, canvas: HTMLCanvasElement) {
    this.paint = paint; this.canvas = canvas
    const s = leviathan(), data = new VertexData(), mesh = this.mesh = new Mesh('abyss-leviathan', scene)
    data.positions = s.positions; data.normals = s.normals; data.colors = s.colors; data.indices = s.indices; data.applyToMesh(mesh); mesh.setVerticesData('own', s.own, false, 2)
    const skin = this.skin = paint.make('leviathan', VERTEX, FRAGMENT, { attributes: ['position', 'normal', 'color', 'own'], uniforms: ['back', 'left', 'stroke', 'seen', 'beat', 'noteTones', 'notes'], both: true })
    skin.setTexture('waves', paint.waves); skin.setVector3('home', home); skin.setFloats('notes', new Array<number>(12).fill(0)); skin.setFloat('seen', 0)
    // It hangs from its back and not from this mesh, which stays where the hall is.
    mesh.hasVertexAlpha = false; mesh.material = skin; mesh.parent = root; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.metadata = { seenFrom: 400 }; mesh.setEnabled(false)
    mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(Matrix.Translation(home.x, home.y, home.z))
    // Made ready while the world is being built, or its first frame would be a late one.
    skin.forceCompilation(mesh)
  }
  tones(tones: number[]) { this.skin.setArray3('noteTones', tones) }
  listen(rack: EffectRack, on: boolean) { if (on) this.sea.mount(rack, () => this.eyes); else this.sea.leave() }
  /** Once a frame: `notes` as the pillars have them. `rumble` is for hands that hold something. */
  update(eyes: Vec3, time: number, dt: number, notes: readonly number[], rumble: ((strength: number) => void) | null) {
    this.eyes = eyes
    const { sea, skin, mesh, paint, canvas } = this, { now, back } = sea, there = back.length > 0 && now.whale > 0.002
    paint.wonder({ now, trail: sea.trail, shadow: sea.shadow([DAYLIGHT.x, DAYLIGHT.y, DAYLIGHT.z]) })
    if (mesh.isEnabled(false) !== there) mesh.setEnabled(there)
    if (canvas.dataset.abyssalWonder !== (sea.on ?? '')) canvas.dataset.abyssalWonder = sea.on ?? ''
    if (!there) { this.felt = 0; return }
    skin.setArray3('back', back.flatMap(b => b.at)); skin.setArray3('left', back.flatMap(b => b.side));
    skin.setFloat('stroke', sea.stroke % 2); skin.setFloat('seen', now.whale); skin.setVector2('beat', { x: now.pulse, y: now.run % 4 } as never); skin.setFloats('notes', notes as number[]); skin.setFloat('time', time % 3600); skin.setVector3('eye', new Vector3(...eyes))
    // So large that one feels it go by.
    this.felt -= dt; if (rumble && now.flee > 0.25 && this.felt <= 0) { this.felt = 1.3; rumble(0.22 * now.flee) }
  }
  aside(at: Vec3, room?: number) { return this.sea.aside(at, room) }
  show(id: WonderId) { this.sea.show(id, this.eyes) }
  dispose() { this.sea.leave(); this.mesh.dispose() }
}
