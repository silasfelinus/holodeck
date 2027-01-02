import test from 'node:test'
import assert from 'node:assert/strict'
import { MIDNIGHT, midnight } from '../apps/client/src/midnight.ts'

test('only a file of his exact size is taken for Midnight, and no sign-in goes with the question',async()=>{
  const ask=(answer:()=>Response)=>midnight(()=>'https://holodeck.example.test/?room=1',(async(url:URL,init:RequestInit)=>{
    assert.equal(String(url),'https://holodeck.example.test/'+MIDNIGHT.path)
    assert.equal(init.credentials,'omit');assert.equal(init.headers,undefined)
    return answer()
  }) as typeof fetch).bytes(new AbortController().signal)
  assert.equal((await ask(()=>new Response(new Uint8Array(MIDNIGHT.bytes))))?.length,MIDNIGHT.bytes)
  assert.equal(await ask(()=>new Response('<!doctype html>')),undefined)
  assert.equal(await ask(()=>new Response(null,{status:404})),undefined)
  assert.equal(await ask(()=>new Response(new Uint8Array(8),{headers:{'Content-Length':String(MIDNIGHT.bytes+1)}})),undefined)
})
