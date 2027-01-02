import test from 'node:test'
import assert from 'node:assert/strict'
import { MIDNIGHT, midnight } from '../apps/client/src/midnight.ts'

const access={origin:'https://room.example.test',bearer:'mine'}, id=(n:number)=>n.toString(16).padStart(64,'0')
type Row={library:string;name:string;bytes:number}
function room(files:Record<number,Row>,down=new Set<string>()) {
  const asked:string[]=[], read:string[]=[]
  const fetcher=(async(url:string,init:RequestInit)=>{
    const at=new URL(url), library=at.pathname.split('/')[3]!
    assert.equal((init.headers as Record<string,string>).Authorization,'Bearer mine')
    asked.push(at.pathname)
    if(at.pathname==='/media/libraries')return Response.json({actorId:7,libraries:[{id:'vault',kinds:['model'],adminOnly:true},{id:'films',kinds:['video']},
      {id:'grown-up',kinds:['model'],mature:true},{id:'hidden',kinds:['model']},{id:'models',kinds:['model','image']}]})
    if(down.has(library))return new Response(null,{status:503})
    const item=/items\/([0-9a-f]{64})\/content$/.exec(at.pathname)?.[1]
    if(item){read.push(library);return new Response(new Uint8Array(MIDNIGHT.bytes),{status:200,headers:{'Content-Type':'model/gltf-binary'}})}
    const query=at.searchParams.get('query')!.toLowerCase()
    return Response.json({tiles:Object.entries(files).filter(([,f])=>f.library===library&&f.name.toLowerCase().includes(query)).map(([n,f])=>({type:'item',item:{id:id(+n),kind:'model',name:f.name,bytes:f.bytes}}))})
  }) as typeof fetch
  return {asked,read,bytes:(current=()=>true)=>midnight(library=>library!=='hidden',fetcher).bytes(access,current,new AbortController().signal)}
}
const him={name:MIDNIGHT.file,bytes:MIDNIGHT.bytes}

test('Midnight is found by name and size in the 3D assets library, which is asked first',async()=>{
  const r=room({1:{library:'vault',...him},2:{library:'models',...him},3:{library:'models',name:'Midnight Cat - light.glb',bytes:9}})
  assert.equal((await r.bytes())?.length,MIDNIGHT.bytes)
  assert.deepEqual(r.read,['models'])
  assert.equal(r.asked.filter(path=>path.endsWith('/gallery')).length,1)
})
test('a file of another size, or one in a library that is mature or not allowed, is not him',async()=>{
  const r=room({1:{library:'models',name:MIDNIGHT.file,bytes:MIDNIGHT.bytes-1},2:{library:'grown-up',...him},3:{library:'hidden',...him},4:{library:'films',...him}})
  assert.equal(await r.bytes(),undefined)
  assert.deepEqual(r.read,[])
  assert.ok(!r.asked.some(path=>/grown-up|hidden|films/.test(path)))
})
test('a library that does not answer hides nothing in the others, and is not taken for an empty one',async()=>{
  assert.ok(await room({1:{library:'vault',...him}},new Set(['models'])).bytes())
  await assert.rejects(room({},new Set(['models'])).bytes(),/unavailable/)
})
test('his file is not fetched for an account that has changed meanwhile',async()=>{
  const r=room({2:{library:'models',...him}})
  await assert.rejects(r.bytes(()=>r.asked.length<2),/Account changed/)
  assert.deepEqual(r.read,[])
})
