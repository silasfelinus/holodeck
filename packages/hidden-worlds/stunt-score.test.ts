import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHAIN_TICKS, StuntScore } from './stunt-score.ts'
import { StuntEventJournal, type StuntMove } from './stunt-events.ts'

const sample=()=>{
  const score=new StuntScore(), journal=new StuntEventJournal()
  const trick=(attempt:number,move:StuntMove,tick:number)=>{
    const start=journal.record({type:'attempt',origin:'player',run:journal.run,tick,attempt,move,accepted:true})!
    const complete=journal.record({type:'complete',origin:'gameplay',run:journal.run,tick:tick+1,attempt})!
    assert.ok(score.record(start));assert.ok(score.record(complete));return complete
  }
  const land=(contact:number,tick:number)=>{
    const event=journal.record({type:'land',origin:'gameplay',run:journal.run,tick,contact,surface:'crash-pad'})!
    assert.ok(score.record(event));return event
  }
  return {score,journal,trick,land}
}

test('varied jumps and wall moves chain, with air credit banked once on landing',()=>{
  const a=sample(), b=sample()
  a.trick(1,'air-flip',0);a.trick(2,'wall-bounce',20)
  b.trick(1,'air-flip',0);b.trick(2,'air-flip',20)
  assert.equal(a.score.snapshot().score,0)
  assert.equal(a.score.snapshot().pending,281)
  assert.equal(b.score.snapshot().pending,187)
  const event=a.land(1,23)
  assert.equal(a.score.record(event),false)
  assert.deepEqual(a.score.snapshot(),{run:0,score:281,pending:0,chain:2,bestChain:2,variety:2})
})

test('a cooldown, replay, forged completion without a start and timestamp reversal cannot award more',()=>{
  const {score,trick}=sample()
  const done=trick(1,'slide',0)
  assert.equal(score.record(done),false)
  assert.equal(score.record({...done,attempt:7,tick:2}),false)
  assert.equal(score.record({type:'start',run:0,tick:0,attempt:8,move:'slide'}),false)
  trick(2,'slide',8)
  assert.equal(score.snapshot().score,85)
  assert.equal(score.snapshot().chain,1)
})

test('missed and timed-out landings discard air points but never unbank ground points',()=>{
  const {score,trick,land}=sample()
  trick(1,'slide',0);trick(2,'wall-bounce',20)
  assert.ok(score.wipeout(0,22));land(1,30)
  assert.equal(score.snapshot().score,85)
  trick(3,'air-flip',40)
  land(2,42+CHAIN_TICKS)
  assert.deepEqual(score.snapshot(),{run:0,score:85,pending:0,chain:0,bestChain:1,variety:0})
})

test('interrupted chain and stale callbacks are fenced from a new run',()=>{
  const {score,journal,trick}=sample()
  const old=trick(1,'air-flip',0)
  const attempt=journal.record({type:'attempt',origin:'player',run:0,tick:3,attempt:2,move:'wall-run',accepted:true})!
  const loss=journal.record({type:'invalidate',origin:'gameplay',run:0,tick:4,attempt:2,reason:'lost-contact'})!
  assert.ok(score.record(attempt));assert.ok(score.record(loss))
  assert.equal(score.snapshot().pending,0)
  assert.ok(score.reset(journal.reset()))
  assert.equal(score.record(old),false)
  assert.equal(score.wipeout(0,100),false)
  trick(1,'cartwheel',0)
  assert.equal(score.snapshot().score,85)
})

