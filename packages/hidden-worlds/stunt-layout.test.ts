import assert from 'node:assert/strict'
import test from 'node:test'
import { courseSurface, emptyLevel, parseLevel, parseLevelJson, readSlots } from './stunt-layout.ts'
import type { Piece } from './stunt-layout.ts'
import { PlumberController } from './plumber-controller.ts'

const piece = (kind: Piece['kind'], change: Partial<Piece> = {}): Piece => ({id:kind,kind,x:0,y:0,z:0,turn:0,...change})
const still = {x:0,z:0,jump:false,slide:false}

test('layout round-trips placed pieces and rejects invalid types, overflow and duplicate IDs', () => {
  const value = {...emptyLevel(), name:'First Act', pieces:[piece('ramp',{x:.4,turn:1}),piece('crash',{z:-.7})]}
  assert.deepEqual(parseLevelJson(JSON.stringify(value)),value)
  assert.throws(()=>parseLevel({...value,pieces:[piece('ramp',{z:1.35})]}),/inside/)
  assert.throws(()=>parseLevel({...value,pieces:[piece('ramp'),piece('ramp')]}),/duplicate/)
  assert.throws(()=>parseLevel({...value,pieces:[{...piece('ramp'),kind:'<script>'}]}),/invalid/)
  assert.throws(()=>parseLevelJson(' '.repeat(35000)),/large/)
  assert.deepEqual(readSlots(JSON.stringify([{id:'ok',level:value},{id:'bad',level:{version:3}}])),[{id:'ok',level:value}])
})

test('rotated ramp uses the rendered slope and chooses highest crossed surface', () => {
  const r = piece('ramp',{turn:1})
  assert.ok(Math.abs(courseSurface([r],0,0,1).height-.13)<1e-6)
  assert.ok(courseSurface([r],.39,0,1).height > .24)
  assert.ok(courseSurface([r],-.39,0,1).height < .02)
  assert.equal(courseSurface([r,piece('platform',{y:.36})],0,0,.5).height,.13)
})

test('the player can land on a placed platform and jump again from it', () => {
  const props = [piece('platform')]
  const actor = new PlumberController(undefined,(x,z,h)=>courseSurface(props,x,z,h))
  actor.step({...still,jump:true},1/60)
  for(let i=0;i<55;i++)actor.step(still,1/60)
  assert.equal(actor.position[1],.18)
  actor.step({...still,jump:true},1/60)
  assert.ok(actor.position[1]>.18)
  for(let i=0;i<100;i++)actor.step({...still,x:1},1/60)
  assert.equal(actor.position[1],0)
})

test('the low end of a ramp can be walked up and springs rebound on a landing', () => {
  const ramp = new PlumberController(undefined,(x,z,h)=>courseSurface([piece('ramp')],x,z,h))
  ramp.position = [0,0,-.55]
  for(let i=0;i<44;i++)ramp.step({...still,z:1},1/60)
  assert.ok(ramp.position[1]>.09 && ramp.position[1]<.3)
  const spring = new PlumberController(undefined,(x,z,h)=>courseSurface([piece('spring')],x,z,h))
  spring.position = [0,.4,0]
  let touched = false, reascended = false
  for(let i=0;i<70;i++){
    spring.step(still,1/60)
    if(spring.position[1]===.1) touched=true
    if(touched && spring.position[1]>.22) reascended=true
  }
  assert.ok(touched&&reascended)
})

test('crash pad takes momentum on touchdown while a platform does not', () => {
  const run = (kind: 'crash' | 'platform') => {
    const actor = new PlumberController(undefined,(x,z,h)=>courseSurface([piece(kind)],x,z,h))
    actor.position = [-.30,.25,0]
    let landing = false, vertex = 0
    for(let i=0;i<45;i++) {
      actor.step({...still,x:1},1/60)
      if (actor.motion==='land') { landing=true; vertex=actor.position[0]; break }
    }
    assert.ok(landing)
    actor.step(still,1/60)
    return actor.position[0]-vertex
  }
  assert.equal(run('crash'),0)
  assert.ok(run('platform')>.005)
})

test('rotated balance rope survives the save format and only supports its narrow lane', () => {
  const rope = piece('rope',{turn:1,y:.12,x:.22,z:-.13})
  const layout = { ...emptyLevel(),pieces:[rope] }
  assert.deepEqual(parseLevelJson(JSON.stringify(layout)),layout)
  assert.deepEqual(readSlots(JSON.stringify([{id:'rope-room',level:layout}])),[{id:'rope-room',level:layout}])
  assert.deepEqual(courseSurface([rope],.70,-.13,.6),{height:.36,contact:'rope'})
  assert.equal(courseSurface([rope],.70,.02,.6).height,0)
  assert.equal(courseSurface([rope],.70,-.13,.3).height,0)
})

test('jumping onto a rotated rope balances along it and walks off without sticking', () => {
  const rope = piece('rope',{turn:1})
  const actor = new PlumberController(undefined,(x,z,h)=>courseSurface([rope],x,z,h))
  actor.step({...still,jump:true},1/60)
  for(let i=0;i<45;i++)actor.step(still,1/60)
  assert.equal(actor.position[1],.24)
  assert.equal(actor.motion,'ropeIdle')
  for(let i=0;i<40;i++)actor.step({...still,x:1,slide:true},1/60)
  assert.equal(actor.motion,'ropeBalance')
  assert.ok(actor.position[0]>.18 && actor.position[0]<.34)
  assert.equal(actor.position[1],.24)
  for(let i=0;i<100;i++)actor.step({...still,x:1},1/60)
  assert.equal(actor.position[1],0)
  assert.notEqual(actor.motion,'ropeBalance')
})
