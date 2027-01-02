import test from 'node:test'
import assert from 'node:assert/strict'
import { CatKeeper } from '../apps/client/src/catKeeper.ts'
import { cats } from '../apps/client/src/catShelf.ts'

// Two made-up administrators, each with a private library of their own, and one shared library.
const ORIGIN='https://room.example.test', id=(n:number)=>n.toString(16).padStart(64,'0')
const alice={origin:ORIGIN,bearer:'alice'}, bob={origin:ORIGIN,bearer:'bob'}
type Access=typeof alice
// The digest is worked out off the main thread, so a few turns of the loop are not always enough.
const settle=async(keeper:CatKeeper)=>{
  for(let n=0;n<50&&(n<2||keeper.looking||keeper.state==='loading');n++)await new Promise(done=>setTimeout(done,10))
}

function house() {
  const people:Record<string,{actorId:number;vault:string}>={alice:{actorId:7,vault:'vault-a'},bob:{actorId:8,vault:'vault-b'}}
  const files:Record<string,{vault:string;name:string;bytes:Uint8Array<ArrayBuffer>}>={
    [id(1)]:{vault:'vault-a',name:'SK_Cat_Alice.glb',bytes:new Uint8Array(64).fill(1)},
    [id(2)]:{vault:'vault-b',name:'SK_Cat_Bob.glb',bytes:new Uint8Array(64).fill(2)},
    [id(3)]:{vault:'shared',name:'SK_Cat_Everybody.glb',bytes:new Uint8Array(64).fill(3)},
  }
  const asked:{who:string;path:string}[]=[], revoked=new Set<string>()
  const h={access:alice as Access|undefined,now:0,asked,revoked,files,
    /** Called before an answer is given, with its path. */
    before:undefined as ((path:string)=>void|Promise<void>)|undefined,
    fetcher:(async(url:string,init:RequestInit)=>{
      const at=new URL(url), who=(init.headers as Record<string,string>).Authorization!.slice(7), me=people[who]
      asked.push({who,path:at.pathname})
      await h.before?.(at.pathname)
      if(!me)return new Response(null,{status:401})
      const mine=revoked.has(who)?[]:[me.vault]
      if(at.pathname==='/media/libraries')return Response.json({actorId:me.actorId,libraries:[{id:'shared',kinds:['model']},...mine.map(vault=>({id:vault,kinds:['model'],adminOnly:true}))]})
      const library=at.pathname.split('/')[3]!
      if(library!=='shared'&&!mine.includes(library))return new Response(null,{status:403})
      const item=/items\/([0-9a-f]{64})\/content$/.exec(at.pathname)?.[1]
      if(item)return files[item]?.vault===library?new Response(files[item]!.bytes,{status:200,headers:{'Content-Type':'model/gltf-binary'}}):new Response(null,{status:404})
      return Response.json({tiles:Object.entries(files).filter(([,f])=>f.vault===library).map(([key,f])=>({type:'item',item:{id:key,name:f.name,kind:'model',bytes:f.bytes.length}}))})
    }) as typeof fetch,
  }
  const body={out:0,opened:[] as number[],closed:0,wait:undefined as Promise<void>|undefined,
    async open(bytes:Uint8Array<ArrayBuffer>,_sha:string,live:()=>boolean){await body.wait;if(!live())return false;body.opened.push(bytes[0]!);body.out=bytes[0]!;return true},
    close(){body.closed++;body.out=0}}
  const kept=new Map<string,string>()
  const keeper=new CatKeeper({access:()=>h.access,allows:()=>true,store:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>{kept.set(k,v)}},body,changed(){},fetcher:h.fetcher,now:()=>h.now})
  const tick=()=>keeper.tick([0,0,0])
  return {h,body,keeper,tick,kept,async call(){tick();keeper.toggle();await settle(keeper);tick()}}
}

test('each account brings out the cat of its own private library, never a shared one',async()=>{
  const {h,body,keeper,call}=house()
  await call()
  assert.equal(keeper.state,'visible')
  assert.equal(keeper.cat?.label,'Cat Alice')
  assert.equal(body.out,1)
  keeper.clear()
  h.access=bob
  await call()
  assert.equal(keeper.cat?.label,'Cat Bob')
  assert.equal(body.out,2)
  assert.ok(!h.asked.some(({path})=>path.includes('/shared/')),'being able to read a library is not owning it')
  assert.ok(!h.asked.some(({who,path})=>who==='bob'&&path.includes('vault-a')||who==='alice'&&path.includes('vault-b')))
})
test('a readable library that is not private to the account holds no cats',async()=>{
  const {h,body,keeper,call}=house()
  h.revoked.add('alice')
  await call()
  assert.equal(keeper.state,'off')
  assert.match(keeper.notice,/No cats/)
  assert.deepEqual(body.opened,[])
})
test('changing account while the list is on its way gives neither account the other\'s cats',async()=>{
  for(const when of ['/media/libraries','/gallery']) {
    const {h,body,keeper,tick,call,kept}=house()
    h.before=path=>{if(path.endsWith(when)){h.before=undefined;h.access=bob}}
    await call()
    assert.equal(keeper.cat,undefined,when)
    assert.equal(keeper.state,'off')
    assert.deepEqual(body.opened,[])
    assert.equal(kept.size,0)
    assert.ok(!h.asked.some(({who})=>who==='bob'),'a question begun by one is never finished by the other')
    await settle(keeper);tick()
    await call()
    assert.equal(keeper.cat?.label,'Cat Bob','and the next one starts from the beginning')
  }
  const h=house().h
  h.before=path=>{if(path.endsWith('/media/libraries'))h.access=bob}
  await assert.rejects(cats(alice,()=>h.access===alice,()=>true,h.fetcher),/Account changed/)
})
test('changing account while the file, the last check or the body is on its way brings nothing out',async()=>{
  for(const point of ['file','check','body'] as const) {
    const {h,body,keeper,tick,kept}=house()
    let go=()=>{}, libraries=0
    if(point==='body')body.wait=new Promise(done=>{go=done})
    else h.before=path=>{if(point==='file'?path.endsWith('/content'):path==='/media/libraries'&&++libraries===2){h.before=undefined;h.access=bob}}
    tick();keeper.toggle();await settle(keeper)
    if(point==='body'){assert.equal(keeper.state,'loading');h.access=bob;tick();assert.equal(keeper.state,'off','at once, not when the file is done');go()}
    await settle(keeper);tick();await settle(keeper)
    assert.equal(keeper.state,'off',point)
    assert.equal(keeper.cat,undefined)
    assert.deepEqual(body.opened,[],point)
    assert.equal(kept.size,0)
  }
})
test('another account\'s cat is refused even by its exact address, and a borrowed choice is not used',async()=>{
  const {h,keeper,kept,call}=house()
  const res=await h.fetcher(ORIGIN+'/media/libraries/vault-a/items/'+id(1)+'/content',{headers:{Authorization:'Bearer bob'}})
  assert.equal(res.status,403)
  await call();keeper.clear()
  assert.equal(JSON.parse(kept.get('holodeck.familiar.cat.v1')!)['7'].item,id(1))
  h.access=bob;h.asked.length=0
  await call()
  assert.equal(keeper.cat?.label,'Cat Bob')
  assert.ok(!h.asked.some(({path})=>path.includes(id(1))))
})
test('signing out or changing account takes the cat away in the same breath',async()=>{
  const {h,body,keeper,tick,call}=house()
  await call()
  keeper.clear()
  assert.deepEqual([keeper.state,body.out,keeper.cat,keeper.several],['off',0,undefined,false])
  await call()
  assert.equal(body.out,1)
  h.access=bob
  assert.equal(keeper.cat,undefined,'its name is gone before the next frame')
  tick()
  assert.deepEqual([keeper.state,body.out],['off',0])
  await settle(keeper);tick();await settle(keeper)
  assert.deepEqual(body.opened,[1,1],'nobody called a cat for the second account')
})
test('access taken away while it is out sends it home, and no answer does not',async()=>{
  const {h,body,keeper,tick,call}=house()
  await call()
  h.now+=61_000;h.before=()=>{throw new Error('offline')}
  tick();await settle(keeper);tick()
  assert.equal(body.out,1)
  h.before=undefined;h.revoked.add('alice')
  h.now+=61_000
  tick();await settle(keeper)
  assert.deepEqual([keeper.state,body.out,keeper.cat],['off',0,undefined])
  assert.match(keeper.notice,/no longer/)
})
test('access taken away while the file is read keeps it in',async()=>{
  const {h,body,keeper,call}=house()
  h.before=path=>{if(path.endsWith('/content'))h.revoked.add('alice')}
  await call()
  assert.deepEqual(body.opened,[])
  assert.notEqual(keeper.state,'visible')
})
test('a dropped connection takes it away, and only a new tap brings it back, checked again',async()=>{
  const {h,body,keeper,tick,call}=house()
  await call()
  h.access=undefined;tick()
  assert.deepEqual([keeper.state,body.out],['off',0])
  h.asked.length=0;h.access={...alice}
  tick();await settle(keeper);tick()
  assert.deepEqual([keeper.state,h.asked.length],['off',0])
  await call()
  assert.equal(body.out,1)
  assert.equal(h.asked.filter(({path})=>path==='/media/libraries').length,2,'once to find it and once before it came out')
})
