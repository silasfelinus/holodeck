import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nearPortalMark, portalAnchor, portalMark, portalPlatformTop, PortalRehearsal, WALL_PLATFORM } from './stunt-portals.ts'
import type { PortalAnchor } from './stunt-portals.ts'

const frames = (route: PortalRehearsal) => {
  const result: NonNullable<ReturnType<typeof route.step>>[] = []
  for (let i=0;i<50;i++) {
    const f=route.step(.05)
    if (!f) break
    result.push(f)
  }
  return result
}

test('each facing stays aligned to its authored threshold and land mark',()=>{
  const y=WALL_PLATFORM.height
  const marks = [[0,y,.64],[.64,y,0],[0,y,-.64],[-.64,y,0]]
  for (const turn of [0,1,2,3] as const) {
    const anchor: PortalAnchor = {kind:'wall',position:[0,0,0],turn}
    const route = new PortalRehearsal(anchor)
    assert.deepEqual(portalMark(anchor),marks[turn])
    const [x,top,z]=portalMark(anchor)
    assert.equal(portalPlatformTop(anchor,x,z,top+.002),top)
    assert.equal(portalPlatformTop(anchor,x,z,top-.002),0)
    assert.equal(portalPlatformTop(anchor,x+5,z,top+.002),0)
    assert.ok(route.start([0,0,0],()=>true))
    assert.equal(route.start([0,0,0],()=>true),false)
    const entry=frames(route)
    assert.ok(entry.some(frame=>frame.opening===1))
    assert.equal(entry.at(-1)?.actor.yaw,turn*Math.PI/2)
    assert.deepEqual(entry.at(-1)?.actor.position,marks[turn])
    assert.equal(route.phase,'stage')
    assert.equal(route.start([5,0,0],()=>true),false)
    assert.ok(route.start(portalMark(anchor),()=>true))
    const exit=frames(route)
    assert.equal(exit.at(-1)?.actor.yaw,turn*Math.PI/2+Math.PI)
    assert.equal(route.phase,'backstage')
  }
})

test('trapdoor climbs vertically inside the mouth, returns on cue, blocks unsafe completion and resets mid-stunt',()=>{
  const anchor=portalAnchor('floor')
  const route=new PortalRehearsal(anchor)
  const mark=portalMark(anchor)
  assert.equal(route.start(mark,()=>false),false)
  assert.ok(route.start(mark,at=>nearPortalMark(anchor,at)))
  assert.equal(route.step(Number.NaN)?.actor.position[1],-.6)
  const entry=frames(route)
  assert.ok(entry.some(({actor})=>actor.position[1]<-.1&&actor.position[2]===anchor.position[2]))
  assert.ok(entry.every(({actor})=>actor.position[1]>=0 || actor.position[2]===anchor.position[2]))
  assert.deepEqual(entry.at(-1)?.actor.position,mark)
  assert.equal(route.start([mark[0],.2,mark[2]],()=>true),false)
  assert.ok(route.start(mark,()=>true))
  assert.equal(frames(route).at(-1)?.actor.position[1],-.6)
  assert.ok(route.start(mark,()=>true))
  route.step(.05)
  route.reset()
  assert.equal(route.phase,'backstage')
  assert.equal(route.step(.05),undefined)
})
