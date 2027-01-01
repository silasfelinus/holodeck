import assert from 'node:assert/strict'
import test from 'node:test'
import { PrivateFamiliarRuntime, verifiedFamiliarBytes, type FamiliarGrant, type FamiliarScope, type FamiliarSlot } from '../apps/client/src/privateFamiliar.ts'
const scope: FamiliarScope = {owner:'owner',session:'one',place:'room',presentation:'flat',spots:{avatar:[0,0,0],cat:[1,0,0]}}
const grant = (slot: FamiliarSlot): FamiliarGrant => ({
  owner:'owner',session:'one',slot,destination:'familiar',audience:'owner-only',
  access:{origin:'https://room.example.test',bearer:'test-only'},
  source:{library:'owner-models',item:slot,name:slot+'.glb',bytes:1024},
  sha256:'a'.repeat(64),clip:'Walk',
})
test('private Familiar slots start off and toggle independently, with no automatic restore', async()=>{
  const visible = new Set<FamiliarSlot>()
  const runtime = new PrivateFamiliarRuntime(async (_, slot)=>grant(slot),slot=>({
    open:async (g,at,ar)=>{assert.equal(g.slot,slot);assert.deepEqual(at,scope.spots[slot]);assert.equal(ar,false);visible.add(slot);return true},
    close:()=>{visible.delete(slot)},
  }))
  runtime.context(scope)
  assert.equal(runtime.state('avatar'),'off')
  await Promise.all([runtime.toggle('avatar'),runtime.toggle('cat')])
  assert.deepEqual([...visible].sort(),['avatar','cat'])
  await runtime.toggle('avatar')
  assert.deepEqual([...visible],['cat'])
  runtime.context({...scope,presentation:'ar'})
  assert.equal(visible.size,0)
  runtime.context(scope)
  assert.equal(runtime.state('cat'),'off')
  await runtime.toggle('cat')
  runtime.context({...scope,spots:{avatar:[0,0,0],cat:undefined}})
  assert.equal(runtime.state('cat'),'off')
  runtime.clear()
  await runtime.toggle('avatar')
  assert.equal(runtime.state('avatar'),'unavailable')
})
test('untrusted designation, stale/wrong owner, and unavailable sources never reach playback', async()=>{
  for(const result of [undefined,{...grant('cat'),owner:'other'},{...grant('cat'),session:'old'},grant('avatar'),
    {...grant('cat'),destination:'character'},{...grant('cat'),audience:'room'},
    {...grant('cat'),source:{...grant('cat').source,item:'../escape'}},
    {...grant('cat'),source:{...grant('cat').source,name:'cat.gltf'}}]){
    const runtime = new PrivateFamiliarRuntime(async()=>result as FamiliarGrant|undefined,
      ()=>({open:async()=>{assert.fail('must not open')},close:()=>{}}))
    runtime.context(scope)
    await runtime.toggle('cat')
    assert.equal(runtime.state('cat'),'unavailable')
  }
})
test('sign-out, tracking loss and stowing abort an in-flight resolver or renderer',async()=>{
  let resolveGrant!: (value:FamiliarGrant)=>void
  let requested!: AbortSignal
  let opened = 0
  const runtime = new PrivateFamiliarRuntime((_scope,_slot,signal)=>{
    requested=signal
    return new Promise(resolve=>{resolveGrant=resolve})
  },()=>({open:async()=>{opened++;return true},close:()=>{}}))
  runtime.context(scope)
  const pending = runtime.toggle('cat')
  runtime.context(undefined)
  assert.equal(requested.aborted,true)
  resolveGrant(grant('cat'))
  await pending
  runtime.context(scope)
  assert.equal(opened,0)
  let finishRender!: (ok:boolean)=>void, renderSignal!: AbortSignal
  const staged = new PrivateFamiliarRuntime(async()=>grant('cat'),()=>({
    open:(_grant,_point,_ar,signal)=>{renderSignal=signal;return new Promise(resolve=>{finishRender=resolve})},
    close:()=>{},
  }))
  staged.context(scope)
  const mounting = staged.toggle('cat')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(staged.state('cat'),'loading')
  await staged.toggle('cat')
  assert.equal(renderSignal.aborted,true)
  finishRender(true)
  await mounting
  assert.equal(staged.state('cat'),'off')
})
const tiny = (extra: Record<string,unknown>={}) => {
  const payload=JSON.stringify({asset:{version:'2.0'},buffers:[{byteLength:4}],skins:[{}],animations:[{}],...extra})
  const json = new TextEncoder().encode(payload.padEnd(payload.length+(4-payload.length%4)%4))
  const bytes = new Uint8Array(20+json.length+12)
  const h = new DataView(bytes.buffer)
  ;[0x46546c67,2,bytes.length,json.length,0x4e4f534a].forEach((v,i)=>h.setUint32(i*4,v,true))
  bytes.set(json,20);h.setUint32(20+json.length,4,true);h.setUint32(24+json.length,0x004e4942,true)
  return bytes
}
const digest = async (b: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
test('byte gate requires the reviewed GLB digest and forbids references to outside assets and lights',async()=>{
  const file=tiny()
  assert.equal(await verifiedFamiliarBytes(file,await digest(file)),true)
  assert.equal(await verifiedFamiliarBytes(file,'0'.repeat(64)),false)
  for(const invalid of [tiny({images:[{uri:'https://other.test/not-authorized'}]}),
    tiny({extensionsUsed:['KHR_lights_punctual']}),tiny({cameras:[{}]}),tiny({animations:[]})]){
    assert.equal(await verifiedFamiliarBytes(invalid,await digest(invalid)),false)
  }
})
