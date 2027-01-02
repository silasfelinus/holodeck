import test from 'node:test'
import assert from 'node:assert/strict'
import { previewRoomGym, type GymLeg, type GymPreview } from './room-gym-preview.ts'
import { createRoomModel, type RoomBox } from './room-model.ts'
import { clearCoursePath } from './room-course.ts'
import { PlumberController } from './plumber-controller.ts'
import { courseSurface, PIECES } from './stunt-layout.ts'

type Preview = Extract<GymPreview, { status: 'preview' }>
function preview(value: GymPreview): Preview {
  if (value.status !== 'preview') assert.fail(value.reason)
  return value
}
function verifyPlannedRoutes(plan: Preview, heroHeight = .4572) {
  const radius = heroHeight/2
  const boxes: RoomBox[] = plan.pieces.map(piece => {
    const size: RoomBox['size'] = [...PIECES[piece.kind].size]
    return { id: piece.id, label: piece.kind, center: [piece.x,piece.y+size[1]/2,piece.z], size }
  })
  const room = createRoomModel({ boxes })
  for (const route of [plan.route,plan.alternate]) {
    if (!route) continue
    assert.deepEqual(route[0]!.feet[0], plan.start)
    assert.deepEqual(route.at(-1)!.feet.at(-1), plan.goal)
    for (let i=0; i<route.length; i++) {
      const leg: GymLeg = route[i]!
      if(i) assert.deepEqual(route[i-1]!.feet.at(-1),leg.feet[0])
      assert.ok(leg.feet.every(([x,,z]) => Math.hypot(x,z)+radius < plan.mat.radius))
      assert.ok(clearCoursePath(room,leg.feet.map(([x,y,z])=>[x,y+radius+.02,z]),radius))
    }
  }
}
test('empty stage has seeded reproducible jump and a shared-start-and-goal alternate', () => {
  const source = { kind: 'virtual-mat' } as const
  const plan = preview(previewRoomGym({seed:7,source}))
  assert.deepEqual(plan,previewRoomGym({seed:7,source}))
  assert.ok(Array.from({length:10},(_,seed)=>previewRoomGym({seed,source})).some(other =>
    JSON.stringify(other)!==JSON.stringify({...plan,seed:other.status==='preview'?other.seed:7})))
  assert.deepEqual(plan.mat.center, [0,0,0])
  assert.equal(plan.pieces[0]?.kind,'platform')
  assert.ok(plan.alternate)
  assert.ok(plan.route.every(leg=>leg.move==='jump'))
  assert.ok(plan.unfilled.some(r=>r.slot==='cannon' && r.reason==='stunt-simulator-landing-check-required'))
  verifyPlannedRoutes(plan)
})

test('bounded virtual mat degrades to clear floor travel when platform footprint or move cannot fit', () => {
  const plan = preview(previewRoomGym({ seed:0, source:{kind:'virtual-mat',width:1.27,depth:1.28} }))
  assert.equal(plan.pieces.length,0)
  assert.ok(plan.unfilled.some(r=>r.slot==='platform'))
  verifyPlannedRoutes(plan)
  assert.deepEqual(previewRoomGym({seed:2,source:{kind:'virtual-mat',width:.5,depth:.6}}),{status:'unavailable',reason:'no-clear-patch'})
})

test('confirmed flat support is required; clutter shifts the available mat off the centre', () => {
  const floor = { id:'floor',label:'floor',center:[0,0,0],normal:[0,1,0],width:5, height:3 } as const
  const typedFloor = { ...floor, center:[...floor.center] as RoomBox['center'], normal:[...floor.normal] as RoomBox['center'] }
  const blocker: RoomBox = { id:'blocked', label:'blocked area', center:[0,.45,0], size:[1.22,.9,1.4] }
  const plan = preview(previewRoomGym({ seed:3, source:{kind:'confirmed-surface',surfaceId:'floor',confirmed:{planes:[typedFloor],boxes:[blocker]}} }))
  assert.ok(Math.hypot(...plan.mat.center)> .8)
  assert.ok(Math.hypot(Math.max(0,Math.abs(plan.mat.center[0])-.61),Math.max(0,Math.abs(plan.mat.center[2])-.70))>=plan.mat.radius)
  verifyPlannedRoutes(plan)
  const wall = {...typedFloor,id:'wall',normal:[0,0,1] as RoomBox['center']}
  assert.deepEqual(previewRoomGym({seed:2,source:{kind:'confirmed-surface',surfaceId:'wall',confirmed:{planes:[wall]}}}),{status:'unavailable',reason:'confirm-flat-support'})
})

test('explicit blockers, ceiling and walls veto placement, including when already inside a marked solid', () => {
  const bounds = { center:[0,0,0] as RoomBox['center'],width:3,depth:3, yaw:Math.PI/4 }
  const blocked: RoomBox = {id:'fully-blocked',label:'blocked area',center:[0,.5,0],size:[20,1,20]}
  assert.deepEqual(previewRoomGym({seed:0,source:{kind:'manual-rectangle',bounds,confirmed:{boxes:[blocked]}}}),{status:'unavailable',reason:'no-clear-patch'})
  const ceiling = {id:'ceiling',label:'ceiling',center:[0,.6,0] as RoomBox['center'],normal:[0,-1,0] as RoomBox['center'],width:8,height:8}
  assert.deepEqual(previewRoomGym({seed:0,source:{kind:'manual-rectangle',bounds,confirmed:{planes:[ceiling]}}}),{status:'unavailable',reason:'no-clear-patch'})
  const wall = {id:'wall',label:'wall',center:[0,1,0] as RoomBox['center'],normal:[1,0,0] as RoomBox['center'],width:8,height:2}
  const beside = preview(previewRoomGym({seed:0,source:{kind:'manual-rectangle',bounds,confirmed:{planes:[wall]}}}))
  assert.ok(Math.abs(beside.mat.center[0]) > .30)
})

test('existing game controller runs from preview spawn, lands on the generated platform and reaches the finish', () => {
  const plan = preview(previewRoomGym({seed:7,source:{kind:'virtual-mat'}}))
  const platform = plan.pieces[0]!
  const actor = new PlumberController(undefined,(x,z,max)=>courseSurface(plan.pieces,x,z,max))
  actor.position = [...plan.start]
  let launched=false,landed=false,finished=false
  for(let t=0;t<220 && !finished;t++) {
    const jump = !launched && actor.position[0] >= platform.x-.65
    if(jump)launched=true
    const s = actor.step({ x: actor.position[0]<plan.goal[0]-.13?1:0,z:0,jump,slide:false },1/60)
    assert.ok(Math.hypot(s.position[0],s.position[2]) < plan.mat.radius-.15)
    if(s.motion==='land' && Math.abs(s.position[1]-PIECES.platform.size[1])<1e-8) landed=true
    finished = landed && s.position[1]===0 && Math.abs(s.position[0]-plan.goal[0])<.16
  }
  assert.ok(launched && landed && finished)
})
