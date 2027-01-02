// A local-space, editable traversal rig. Metres, y up, +z forward.
// The collision/controller owns world position; the pose never moves it.
export type V3 = [number, number, number]
export const HERO_HEIGHT = 0.4572
export const JOINTS = [
  'hips', 'chest', 'head',
  'leftArm', 'leftForearm', 'rightArm', 'rightForearm',
  'leftLeg', 'leftShin', 'rightLeg', 'rightShin',
] as const
export type Joint = typeof JOINTS[number]
type Angles = Partial<Record<Joint, V3>>
export type Pose = { offset: V3; angles: Record<Joint, V3> }
type Key = { t: number; offset?: V3; angles: Angles }
type Clip = { seconds: number; loop: boolean; keys: Key[] }
const a = (x = 0, y = 0, z = 0): V3 => [x, y, z]
const k = (t: number, angles: Angles, offset?: V3): Key => ({ t, angles, offset })
// Angles in degrees, offsets in fractions of heroine height. Explicitly authored
// poses, including held contacts and anticipation; missing channels rest at zero.
const gait = (s: number): Angles => ({
  leftLeg: a(48 * s), rightLeg: a(-48 * s),
  leftShin: a(Math.max(0, -s) * 65), rightShin: a(Math.max(0, s) * 65),
  leftArm: a(-34 * s), rightArm: a(34 * s),
  leftForearm: a(-65), rightForearm: a(-65), chest: a(10),
})
const wallGait = (stride: number, side: number): Angles => ({
  ...gait(stride), hips:a(0,0,74*side), chest:a(14,0,-8*side), head:a(-8,0,-24*side),
  leftArm:a(-27*stride,0,-16), rightArm:a(27*stride,0,16),
})
const wallKeys = (side:number) => [
  k(0,wallGait(1,side)), k(.25,wallGait(0,side),a(0,.025)), k(.5,wallGait(-1,side)),
  k(.75,wallGait(0,side),a(0,.025)), k(1,wallGait(1,side)),
]
const crouch: Angles = {
  hips: a(-18), chest: a(25), leftLeg: a(-55), rightLeg: a(-55),
  leftShin: a(90), rightShin: a(90), leftArm: a(35), rightArm: a(35),
}
const reach: Angles = {
  leftArm: a(180, 0, -8), rightArm: a(180, 0, 8),
  leftForearm: a(-12), rightForearm: a(-12),
}
const tuck: Angles = {
  leftLeg: a(-95), rightLeg: a(-95), leftShin: a(105), rightShin: a(105),
  leftArm: a(-68), rightArm: a(-68), leftForearm: a(-75), rightForearm: a(-75),
}
// Ground stunts are deliberate, metre-bounded actions. These authored poses
// distinguish the rolling tuck, split-leg cartwheel and two hand-supported springs.
const handPlant: Angles = { leftArm: a(168,0,-8), rightArm: a(168,0,8),
  leftForearm: a(-8), rightForearm: a(-8), chest:a(12), head:a(-12) }
const split: Angles = { leftLeg:a(-16,0,-42), rightLeg:a(22,0,42),
  leftArm:a(0,0,-82), rightArm:a(155,0,12), head:a(-8,0,12) }
const swim = (s: number): Angles => ({
  hips: a(85), leftArm: a(100 + 70 * s), rightArm: a(100 - 70 * s),
  leftForearm: a(-35), rightForearm: a(-35),
  leftLeg: a(15 * s), rightLeg: a(-15 * s),
  leftShin: a(15), rightShin: a(15), head: a(-25),
})
const climb = (s: number): Angles => ({
  leftArm: a(140 + 35 * s), rightArm: a(140 - 35 * s),
  leftForearm: a(-45), rightForearm: a(-45),
  leftLeg: a(-40 - 25 * s), rightLeg: a(-40 + 25 * s),
  leftShin: a(70), rightShin: a(70),
})
const balance = (s: number): Angles => ({
  chest: a(0, 0, 9 * s), head: a(0, 0, -6 * s),
  leftArm: a(0, 0, -82), rightArm: a(0, 0, 82),
  leftForearm: a(-18), rightForearm: a(-18),
  leftLeg: a(20 * s), rightLeg: a(-20 * s),
  leftShin: a(Math.max(0, -s) * 25), rightShin: a(Math.max(0, s) * 25),
})
const scramble = (windmill:number, kick:number): Angles => ({
  hips:a(13,0,12*windmill), chest:a(-12,10*windmill,-8*windmill),
  head:a(-14,-10*windmill,7*windmill),
  leftArm:a(102+48*windmill,-12,-68+24*windmill),
  rightArm:a(114-46*windmill,14,63+26*windmill),
  leftForearm:a(-53+29*kick), rightForearm:a(-60-29*kick),
  leftLeg:a(-32-23*kick,0,-15), rightLeg:a(-19+33*kick,0,20),
  leftShin:a(44+21*kick), rightShin:a(41-20*kick),
})
export const CLIPS = {
  idle: { seconds: 2.8, loop: true, keys: [
    k(0, { head: a(0, -8) }), k(.5, { chest: a(2), head: a(0, 8) }, a(0, .012)),
    k(1, { head: a(0, -8) }),
  ] },
  idleStretch: { seconds: 2.2, loop: false, keys: [
    k(0, {}), k(.35, { ...reach, chest: a(-12), head: a(-10) }),
    k(.7, { ...reach, chest: a(0, 0, 12) }), k(1, {}),
  ] },
  run: { seconds: .52, loop: true, keys: [
    k(0, gait(1)), k(.25, gait(0), a(0, .035)), k(.5, gait(-1)),
    k(.75, gait(0), a(0, .035)), k(1, gait(1)),
  ] },
  turn: { seconds: .36, loop: false, keys: [
    k(0, gait(.5)), k(.45, { ...crouch, chest: a(14, 48), head: a(0, 45) }, a(0, -.09)),
    k(1, { chest: a(0, -10) }),
  ] },
  slide: { seconds: .64, loop: false, keys: [
    k(0, gait(1)), k(.24, crouch, a(0, -.16)), k(.7, {
      hips: a(-25), chest: a(-15), leftLeg: a(-75), rightLeg: a(-55),
      leftShin: a(10), rightShin: a(30), leftArm: a(-25), rightArm: a(-25),
    }, a(0, -.30)), k(1, crouch, a(0, -.14)),
  ] },
  skid: { seconds: .55, loop: false, keys: [
    k(0, gait(-1)), k(.35, {
      chest: a(-24), hips: a(-12), leftLeg: a(-36), rightLeg: a(18),
      leftShin: a(20), rightShin: a(48), leftArm: a(0, 0, -65), rightArm: a(0, 0, 65),
    }, a(0, -.08)), k(1, {}),
  ] },
  jump: { seconds: .45, loop: false, keys: [
    k(0, crouch, a(0, -.13)), k(.32, reach), k(1, { ...reach, leftLeg: a(-35), rightLeg: a(15) }),
  ] },
  doubleJump: { seconds: .42, loop: false, keys: [
    k(0, tuck), k(.38, { ...reach, leftLeg: a(22), rightLeg: a(22) }), k(1, tuck),
  ] },
  flip: { seconds: .63, loop: false, keys: [
    k(0, tuck), k(.25, { ...tuck, hips: a(90) }), k(.5, { ...tuck, hips: a(180) }),
    k(.75, { ...tuck, hips: a(270) }), k(1, { hips: a(360), ...reach }),
  ] },
  chainJump: { seconds: .62, loop: false, keys: [
    k(0, crouch, a(0, -.13)), k(.30, { ...reach, rightLeg: a(-60) }),
    k(.70, { leftArm: a(0, 0, -55), rightArm: a(0, 0, 55), leftLeg: a(-35), rightLeg: a(20) }),
    k(1, reach),
  ] },
  tripleJump: { seconds: .88, loop: false, keys: [
    k(0, crouch, a(0, -.12)), k(.18, { ...reach, hips: a(15) }),
    k(.45, { ...tuck, hips: a(150) }), k(.70, { ...tuck, hips: a(290) }),
    k(1, { ...reach, hips: a(360) }),
  ] },
  crouch: { seconds: 1, loop: true, keys: [
    k(0, crouch, a(0, -.13)), k(.5, { ...crouch, head: a(-5) }, a(0, -.15)),
    k(1, crouch, a(0, -.13)),
  ] },
  backflip: { seconds: .80, loop: false, keys: [
    k(0, crouch, a(0, -.13)), k(.18, { ...reach, hips: a(-20) }),
    k(.45, { ...tuck, hips: a(-150) }), k(.72, { ...tuck, hips: a(-290) }),
    k(1, { ...reach, hips: a(-360) }),
  ] },
  somersault: { seconds: .66, loop: false, keys: [
    k(0,{}), k(.18,crouch,a(0,-.12)), k(.4,{ ...tuck, hips:a(125) },a(0,-.27)),
    k(.61,{ ...tuck, hips:a(240) },a(0,-.28)), k(.83,{ ...crouch, hips:a(350) },a(0,-.12)),
    k(1,{ hips:a(360) }),
  ] },
  cartwheel: { seconds: .87, loop: false, keys: [
    k(0,{}), k(.19,{ ...split, hips:a(0,0,28) },a(0,-.06)),
    k(.38,{ ...split, ...handPlant, leftArm:a(120,0,-25), hips:a(0,0,125) },a(0,-.08)),
    k(.52,{ ...split, ...handPlant, hips:a(0,0,180) },a(0,-.04)),
    k(.70,{ ...split, ...handPlant, rightArm:a(120,0,25), hips:a(0,0,255) },a(0,-.08)),
    k(.89,{ ...split, hips:a(0,0,340) },a(0,-.06)), k(1,{ hips:a(0,0,360) }),
  ] },
  frontHandspring: { seconds: .79, loop: false, keys: [
    k(0,{}), k(.17,{ ...reach, chest:a(20), leftLeg:a(-28), hips:a(15) }),
    k(.41,{ ...handPlant, leftLeg:a(-18), rightLeg:a(22), hips:a(162) },a(0,-.05)),
    k(.55,{ ...handPlant, hips:a(201) }), k(.72,{ ...reach, hips:a(304), leftLeg:a(-25) }),
    k(.89,{ ...crouch, hips:a(350) },a(0,-.09)), k(1,{ hips:a(360) }),
  ] },
  backHandspring: { seconds: .84, loop: false, keys: [
    k(0,{}), k(.2,{ ...crouch, hips:a(-24) },a(0,-.14)),
    k(.37,{ ...reach, chest:a(-20), hips:a(-94) }),
    k(.53,{ ...handPlant, chest:a(-10), hips:a(-184) },a(0,-.04)),
    k(.68,{ ...handPlant, hips:a(-251), leftShin:a(30), rightShin:a(30) }),
    k(.88,{ ...crouch, hips:a(-347) },a(0,-.1)), k(1,{ hips:a(-360) }),
  ] },
  ropeIdle: { seconds: 1.6, loop: true, keys: [
    k(0, balance(-.2)), k(.5, balance(.2)), k(1, balance(-.2)),
  ] },
  ropeBalance: { seconds: .88, loop: true, keys: [
    k(0, balance(-1)), k(.25, balance(0)), k(.5, balance(1)),
    k(.75, balance(0)), k(1, balance(-1)),
  ] },
  ropeTransferFlip: { seconds: .84, loop: false, keys: [
    k(0, balance(0)), k(.18, { ...tuck, hips: a(45) }),
    k(.45, { ...tuck, hips: a(170) }), k(.72, { ...tuck, hips: a(300) }),
    k(1, { ...balance(0), hips: a(360) }),
  ] },
  wallRunLeft: { seconds:.44, loop:true, keys:wallKeys(-1) },
  wallRunRight: { seconds:.44, loop:true, keys:wallKeys(1) },
  wallBounce: { seconds: .44, loop: false, keys: [
    k(0, { ...crouch, chest: a(30, 0, -20), leftArm: a(-90), rightArm: a(-40) }),
    k(.3, { ...tuck, hips: a(0, 0, 30) }), k(1, { ...reach, hips: a(0, 0, -12) }),
  ] },
  fall: { seconds: .46, loop: true, keys: [
    k(0,scramble(1,-.45)), k(.22,scramble(-.2,-1)), k(.47,scramble(-1,.65)),
    k(.74,scramble(.25,1)), k(1,scramble(1,-.45)),
  ] },
  squirrelGlide: { seconds: .68, loop: true, keys: [
    k(0,{hips:a(76), chest:a(-10), head:a(-23), leftArm:a(4,0,-12), rightArm:a(-4,0,12), leftLeg:a(-8,0,-10), rightLeg:a(6,0,10)}),
    k(.5,{hips:a(71,0,5), chest:a(-7), head:a(-25), leftArm:a(-8,0,-18), rightArm:a(4,0,9), leftLeg:a(-5,0,-9), rightLeg:a(10,0,12)}),
    k(1,{hips:a(76), chest:a(-10), head:a(-23), leftArm:a(4,0,-12), rightArm:a(-4,0,12), leftLeg:a(-8,0,-10), rightLeg:a(6,0,10)}),
  ] },
  umbrellaGlide: { seconds: .72, loop: true, keys: [
    k(0,{hips:a(-7), head:a(-12), leftArm:a(-5,0,59), leftForearm:a(-20), rightArm:a(27,0,66), leftLeg:a(-13), rightLeg:a(8), leftShin:a(28)}),
    k(.5,{hips:a(-10,0,-4), head:a(-14), leftArm:a(-7,0,62), leftForearm:a(-21), rightArm:a(23,0,69), leftLeg:a(-5), rightLeg:a(15), leftShin:a(25)}),
    k(1,{hips:a(-7), head:a(-12), leftArm:a(-5,0,59), leftForearm:a(-20), rightArm:a(27,0,66), leftLeg:a(-13), rightLeg:a(8), leftShin:a(28)}),
  ] },
  parachuteGlide: { seconds: .74, loop: true, keys: [
    k(0,{hips:a(-11), chest:a(8), leftArm:a(-12,0,52), rightArm:a(-12,0,-52), leftForearm:a(-33), rightForearm:a(-33), leftLeg:a(-21), rightLeg:a(-17), leftShin:a(46), rightShin:a(39)}),
    k(.5,{hips:a(-13), chest:a(8), leftArm:a(-11,0,54), rightArm:a(-11,0,-54), leftForearm:a(-35), rightForearm:a(-35), leftLeg:a(-18), rightLeg:a(-20), leftShin:a(42), rightShin:a(44)}),
    k(1,{hips:a(-11), chest:a(8), leftArm:a(-12,0,52), rightArm:a(-12,0,-52), leftForearm:a(-33), rightForearm:a(-33), leftLeg:a(-21), rightLeg:a(-17), leftShin:a(46), rightShin:a(39)}),
  ] },
  airTurn: { seconds: .38, loop: false, keys: [
    k(0,{}), k(.24,{hips:a(4,52,-8),leftArm:a(105,0,-23),rightArm:a(63,0,22),
      leftForearm:a(-82),rightForearm:a(-77),leftLeg:a(-19),rightLeg:a(-8),leftShin:a(32)}),
    k(.63,{hips:a(2,249,-6),leftArm:a(80,0,-16),rightArm:a(78,0,16),
      leftForearm:a(-72),rightForearm:a(-74),leftLeg:a(-12),rightLeg:a(-9),leftShin:a(21),rightShin:a(15)}),
    k(1,{hips:a(0,360,0),leftArm:a(20,0,-42),rightArm:a(20,0,42),leftLeg:a(-6),rightLeg:a(-6)}),
  ] },
  land: { seconds: .38, loop: false, keys: [
    k(0, reach), k(.26, crouch, a(0, -.14)), k(.65, crouch, a(0, -.06)), k(1, {}),
  ] },
  swim: { seconds: 1.12, loop: true, keys: [
    k(0, swim(1)), k(.25, swim(0)), k(.5, swim(-1)), k(.75, swim(0)), k(1, swim(1)),
  ] },
  dive: { seconds: .66, loop: false, keys: [
    k(0, crouch, a(0, -.11)), k(.36, { ...reach, hips: a(105) }),
    k(.68, { ...reach, hips: a(150) }), k(1, swim(1)),
  ] },
  trapezeGrab: { seconds: .38, loop: false, keys: [k(0, tuck), k(.55, reach), k(1, reach)] },
  trapezeSwing: { seconds: 1.3, loop: true, keys: [
    k(0, { ...reach, hips: a(-28), leftLeg: a(-25), rightLeg: a(-25) }),
    k(.5, { ...reach, hips: a(28), leftLeg: a(25), rightLeg: a(25) }),
    k(1, { ...reach, hips: a(-28), leftLeg: a(-25), rightLeg: a(-25) }),
  ] },
  trapezeRelease: { seconds: .36, loop: false, keys: [
    k(0, reach), k(.45, { ...tuck, chest: a(-15) }), k(1, { leftArm: a(0, 0, -60), rightArm: a(0, 0, 60) }),
  ] },
  poleGrab: { seconds: .36, loop: false, keys: [k(0, reach), k(.6, climb(1)), k(1, climb(1))] },
  poleClimb: { seconds: .82, loop: true, keys: [k(0, climb(1)), k(.5, climb(-1)), k(1, climb(1))] },
  poleSlide: { seconds: .76, loop: true, keys: [
    k(0, climb(.2)), k(.5, { ...climb(.2), chest: a(-10), leftLeg: a(-65), rightLeg: a(-65) }),
    k(1, climb(.2)),
  ] },
  poleDismount: { seconds: .48, loop: false, keys: [k(0, climb(1)), k(.45, tuck), k(1, reach)] },
  wallEnter: { seconds: 1, loop: false, keys: [
    k(0, gait(1), a(0, 0, -.4)), k(.45, gait(-1), a(0, 0, -.16)), k(1, {}),
  ] },
  wallExit: { seconds: 1, loop: false, keys: [
    k(0, {}), k(.5, gait(1), a(0, 0, -.16)), k(1, gait(-1), a(0, 0, -.4)),
  ] },
  floorEnter: { seconds: 1.38, loop: false, keys: [
    k(0, {leftArm:a(145,0,-35),rightArm:a(145,0,35)},a(0,-.75)),
    k(.33, {leftArm:a(75,0,-44),rightArm:a(75,0,44),chest:a(18)},a(0,-.42)),
    k(.61, {...crouch,leftArm:a(-10,0,-42),rightArm:a(-10,0,42),leftForearm:a(-28),rightForearm:a(-28)},a(0,-.13)),
    k(.78, {...gait(.7),chest:a(20),leftLeg:a(-50),leftShin:a(59)}), k(1, {}),
  ] },
  floorExit: { seconds: .95, loop: false, keys: [
    k(0, {}), k(.24, {...gait(.65),chest:a(12)}),
    k(.4, {...crouch,rightArm:a(-102,88,-46),rightForearm:a(-79,-28,41),leftArm:a(-30,0,-70),head:a(12)}),
    k(.57, {rightArm:a(-102,88,-46),rightForearm:a(-79,-28,41),leftArm:a(-10,0,-75),head:a(12),leftLeg:a(-12),rightShin:a(17)}),
    k(1, {rightArm:a(-102,88,-46),rightForearm:a(-79,-28,41),leftArm:a(-14,0,-47),head:a(12)},a(0,-.75)),
  ] },
  ceilingEnter: { seconds: 1.2, loop: false, keys: [
    k(0, reach, a(0, .72)), k(.28, reach, a(0, .27)),
    k(.54, reach, a(0, .27)), k(.78, tuck, a(0, .12)), k(1, reach),
  ] },
  ceilingExit: { seconds: 1.4, loop: false, keys: [
    k(0, reach), k(.3, climb(1), a(0, .22)), k(.67, climb(-1), a(0, .5)),
    k(1, reach, a(0, .72)),
  ] },
} satisfies Record<string, Clip>
export type Motion = keyof typeof CLIPS
export const STUNTS = ['somersault','cartwheel','frontHandspring','backHandspring'] as const
export type GroundStunt = typeof STUNTS[number]
export function isGroundStunt(motion: Motion): motion is GroundStunt {
  return STUNTS.some(stunt => stunt === motion)
}
const lerp = (a: V3, b: V3, t: number): V3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
function mix(a: Key, b: Key, t: number): Pose {
  return {
    offset: lerp(a.offset ?? [0, 0, 0], b.offset ?? [0, 0, 0], t),
    angles: Object.fromEntries(JOINTS.map(j => [j, lerp(a.angles[j] ?? [0, 0, 0], b.angles[j] ?? [0, 0, 0], t)])) as Pose['angles'],
  }
}
export function sampleMotion(motion: Motion, elapsed: number): Pose {
  const { seconds, loop, keys } = CLIPS[motion]
  const t = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0) / seconds
  const phase = loop ? t % 1 : Math.min(1, t)
  const i = keys.findIndex(key => key.t >= phase)
  if (i <= 0) return mix(keys[0], keys[0], 0)
  const a = keys[i - 1], b = keys[i]
  return mix(a, b, (phase - a.t) / (b.t - a.t))
}
// Crossfading uses shortest angle paths, unlike the authored full flip itself.
export function blendMotion(from: Pose, to: Pose, weight: number): Pose {
  const w = Math.min(1, Math.max(0, Number.isFinite(weight) ? weight : 0))
  const angles = Object.fromEntries(JOINTS.map(j => [
    j, from.angles[j].map((v, i) => v + ((((to.angles[j][i] - v) % 360) + 540) % 360 - 180) * w),
  ])) as Pose['angles']
  return { angles, offset: lerp(from.offset, to.offset, w) }
}
export type AirTurn = { direction:-1|1; seconds:number }
export function airTurnPose(base:Pose, turn:AirTurn):Pose {
  const t = Math.min(1,Math.max(0,turn.seconds/CLIPS.airTurn.seconds))
  const smooth = (v:number) => v*v*(3-2*v)
  const weight = smooth(Math.min(1,t/.22,(1-t)/.22))
  const intent = sampleMotion('airTurn',turn.seconds)
  intent.angles.hips[1] = 0
  const pose = blendMotion(base,intent,weight)
  pose.angles.hips[1] += turn.direction*360*smooth(t)
  return pose
}
export function orientOffset(offset: V3, yawRadians: number, height = HERO_HEIGHT): V3 {
  const [x, y, z] = offset, cos = Math.cos(yawRadians), sin = Math.sin(yawRadians)
  return [(x * cos + z * sin) * height, y * height, (z * cos - x * sin) * height]
}
// A gallery sequence for the rig preview, not a scripted gameplay route.
export const GALLERY: readonly Motion[] = [
  'wallEnter', 'idle', 'idleStretch', 'run', 'turn', 'skid', 'slide', 'jump',
  'wallBounce', 'wallRunLeft', 'wallRunRight', 'doubleJump', 'flip', 'chainJump', 'tripleJump', 'crouch', 'backflip', ...STUNTS, 'fall', 'airTurn', 'squirrelGlide', 'umbrellaGlide', 'parachuteGlide', 'land', 'trapezeGrab',
  'trapezeSwing', 'trapezeRelease', 'ropeIdle', 'ropeBalance', 'ropeTransferFlip', 'poleGrab', 'poleClimb', 'poleSlide',
  'poleDismount', 'dive', 'swim', 'floorExit', 'floorEnter', 'ceilingExit',
  'ceilingEnter', 'wallExit',
]
