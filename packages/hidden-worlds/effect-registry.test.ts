import test from 'node:test'
import assert from 'node:assert/strict'
import { EffectRegistry } from './effect-registry.ts'
import type { Effect, FramePolicy } from './effect-registry.ts'
function fixture(id: string, extra: Partial<Effect> = {}) {
  const policies: FramePolicy[]=[];let removed=0
  const effect:Effect={id,kind:'effect',cost:1,apply:p=>policies.push(p),remove:()=>{removed++},...extra}
  return {effect,policies,get removed(){return removed},last:()=>policies.at(-1)!}
}
test('all effect kinds share cost, duplicate protection and synchronous clear',()=>{
  const r=new EffectRegistry(4)
  const items=['effect','toy','creature','screen'].map((kind,i)=>fixture(String(i),{kind:kind as Effect['kind']}))
  for(const item of items)assert.equal(r.register(item.effect),true)
  assert.equal(r.cost,4);assert.equal(r.size,4)
  assert.equal(r.register(fixture('4').effect),false);assert.equal(r.register(items[0]!.effect),false)
  assert.deepEqual(r.clear(),[]);assert.equal(r.cost,0);assert.equal(r.size,0)
  for(const item of items)assert.equal(item.removed,1)
  assert.deepEqual(r.clear(),[])
})
test('clear during a frame stops further callbacks and nested registration',()=>{
  const r=new EffectRegistry(),other=fixture('other'),newItem=fixture('new')
  const first=fixture('first',{apply:()=>r.clear(),remove:()=>assert.equal(r.register(newItem.effect),false)})
  r.register(first.effect);r.register(other.effect)
  assert.deepEqual(r.tick({seconds:.016,tracked:true}),[]);assert.equal(r.size,0);assert.equal(other.policies.length,1);assert.equal(other.last().opacity,0);assert.equal(other.removed,1)
})
test('comfort settings suppress excess creatures, disallowed horror and near-foot effects',()=>{
  const r=new EffectRegistry(),a=fixture('a',{kind:'creature'}),b=fixture('b',{kind:'creature'}),ghost=fixture('ghost',{horror:'frightening'}),feet=fixture('feet',{position:()=>[0,.1,0]})
  for(const i of [a,b,ghost,feet])r.register(i.effect)
  r.setSettings({creatureDensity:.5,horror:'eerie',reducedMotion:true})
  r.tick({seconds:.016,tracked:true,feet:[0,0,0]})
  assert.equal(a.last().opacity,1);assert.equal(b.last().opacity,0);assert.equal(ghost.last().opacity,0);assert.equal(feet.last().opacity,0);assert.equal(a.last().motionScale,.2)
  r.setSettings({creatureDensity:1,horror:'frightening',reducedMotion:false})
  r.tick({seconds:.016,tracked:true,feet:[1,0,0]})
  assert.equal(b.last().opacity,1);assert.equal(ghost.last().opacity,1);assert.equal(feet.last().opacity,1)
})
test('tracking loss freezes motion and fades; recovery is gradual',()=>{
  const r=new EffectRegistry(),f=fixture('f');r.register(f.effect)
  r.tick({seconds:.1,tracked:false});assert.equal(f.last().motionScale,0);assert.ok(f.last().opacity>0&&f.last().opacity<1)
  r.tick({seconds:.2,tracked:false});assert.equal(f.last().opacity,0)
  r.tick({seconds:.1,tracked:true});assert.ok(f.last().opacity>0&&f.last().opacity<1)
  r.tick({seconds:.2,tracked:true});assert.equal(f.last().opacity,1)
})
test('one global rolling flash budget, even with many effect kinds and clear',()=>{
  const r=new EffectRegistry();let items=Array.from({length:6},(_,i)=>fixture(String(i),{wantsFlash:()=>true}))
  for(const i of items)r.register(i.effect)
  r.tick({seconds:.01,tracked:true});assert.equal(items.filter(i=>i.last().flashAllowed).length,3)
  r.tick({seconds:.4,tracked:true});assert.equal(items.filter(i=>i.last().flashAllowed).length,0)
  r.clear();items=[fixture('new',{wantsFlash:()=>true})];r.register(items[0]!.effect)
  r.tick({seconds:.4,tracked:true});assert.equal(items[0]!.last().flashAllowed,false)
  r.tick({seconds:.21,tracked:true});assert.equal(items[0]!.last().flashAllowed,true)
  r.setSettings({flashes:false});r.tick({seconds:1,tracked:true});assert.equal(items[0]!.last().flashAllowed,false)
})
test('failing render and removal callbacks fail closed without stranding other effects',()=>{
  const r=new EffectRegistry(),bad=fixture('bad',{apply:()=>{throw Error('render')},remove:()=>{throw Error('dispose')}}),good=fixture('good')
  r.register(bad.effect);r.register(good.effect)
  assert.equal(r.tick({seconds:.01,tracked:true}).length,2);assert.equal(r.cost,1);assert.equal(good.last().opacity,1)
  r.clear();assert.equal(good.removed,1);assert.equal(r.size,0)
})
