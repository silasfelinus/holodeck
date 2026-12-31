import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STUNT_MOVES, StuntEventJournal } from './stunt-events.ts'
import type { StuntSignal } from './stunt-events.ts'

const attempt = (move:'cartwheel'|'wall-run'='cartwheel',extra:Partial<Extract<StuntSignal,{type:'attempt'}>>={}) =>
  ({type:'attempt',run:0,tick:1,attempt:1,move,origin:'player',accepted:true,...extra}) as Extract<StuntSignal,{type:'attempt'}>

test('authoritative input starts and completes a move exactly once; preview does neither',()=>{
  const q=new StuntEventJournal()
  assert.equal(q.record(attempt('cartwheel',{origin:'preview'})),undefined)
  assert.deepEqual(q.record(attempt()),{type:'start',run:0,tick:1,attempt:1,move:'cartwheel'})
  assert.equal(q.record(attempt()),undefined)
  const done={type:'complete',run:0,tick:5,attempt:1,origin:'gameplay'} as const
  assert.equal(q.record({...done,origin:'preview'}),undefined)
  assert.deepEqual(q.record(done),{type:'complete',run:0,tick:5,attempt:1,move:'cartwheel'})
  assert.equal(q.record({...done,tick:6}),undefined)
})

test('a rejected input or lost wall contact cannot become a completion',()=>{
  const q=new StuntEventJournal()
  assert.equal(q.record(attempt('cartwheel',{accepted:false}))?.type,'invalid')
  assert.equal(q.record({type:'complete',origin:'gameplay',run:0,tick:2,attempt:1}),undefined)
  assert.equal(q.record(attempt('wall-run',{tick:3,attempt:2}))?.type,'start')
  assert.deepEqual(q.record({type:'invalidate',origin:'gameplay',run:0,tick:4,attempt:2,reason:'lost-contact'}),
    {type:'invalid',run:0,tick:4,attempt:2,move:'wall-run',reason:'lost-contact'})
  assert.equal(q.record({type:'complete',origin:'gameplay',run:0,tick:5,attempt:2}),undefined)
})

test('a landing is distinct from pose completion, and repeated contact is ignored',()=>{
  const q=new StuntEventJournal()
  q.record(attempt())
  const land={type:'land',origin:'gameplay',run:0,tick:4,contact:1,surface:'crash-pad'} as const
  assert.deepEqual(q.record(land),{type:'landing',run:0,tick:4,contact:1,surface:'crash-pad'})
  assert.equal(q.record({...land,tick:5}),undefined)
  assert.equal(q.record({...land,contact:2}),undefined)
  assert.equal(q.record({type:'complete',origin:'gameplay',run:0,tick:4,attempt:1})?.type,'complete')
  assert.equal(q.record({...land,tick:3,contact:2}),undefined)
  assert.equal(q.record({...land,tick:8,contact:2,surface:'rope'})?.type,'landing')
})

test('reset fences off stale callbacks and makes the same route replay deterministically',()=>{
  const a=new StuntEventJournal(), b=new StuntEventJournal()
  const events:StuntSignal[]=[attempt(),{type:'complete',origin:'gameplay',run:0,tick:3,attempt:1}]
  assert.deepEqual(events.map(e=>a.record(e)),events.map(e=>b.record(e)))
  const run=a.reset()
  assert.equal(run,1)
  assert.equal(a.record(events[0]!),undefined)
  assert.equal(a.record({...events[0]!,run})?.type,'start')
  assert.equal(a.record(events[1]!),undefined)
  assert.equal(a.record({...events[1]!,run})?.type,'complete')
  for (const move of ['rope-transfer-flip','trapeze-catch','pole-dismount','dive','cannon-launch'])
    assert.ok(Object.hasOwn(STUNT_MOVES,move))
})
