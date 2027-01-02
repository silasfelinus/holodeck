import {test} from 'node:test'
import assert from 'node:assert/strict'
import {publicTarotDecks,tarotDeckReply} from '../packages/toys/tarot-decks.ts'
import {DeckTable} from '../packages/toys/decks.ts'
import {tarotReader} from '../apps/room-service/tarot-decks.ts'

const make=(slug:string,count=78)=>({slug,title:slug,cards:Array.from({length:count},(_,id)=>({key:'card-'+id,title:'Card '+id,imageUrl:'/private/art',oracleId:99})),backUrl:'/private/back'})
test('only the three current public editions, no art or admin fields, count and selected order preserved',()=>{
  const allowed=['superkate','kind-robots','zuzu']
  const result=publicTarotDecks({success:true,data:[...allowed.map(s=>make(s)),make('account-only')]})
  assert.deepEqual(result.map(d=>d.id),allowed.map(s=>'tarot:'+s))
  assert.ok(result.every(deck=>deck.cards.length===78 && deck.cards[77]?.id===deck.id+':card-77'))
  assert.deepEqual(Object.keys(result[0]!.cards[0]!),['id','label'])
  assert.deepEqual(tarotDeckReply({decks:result}),result)
  assert.deepEqual(tarotDeckReply({decks:[]}),[])
  assert.deepEqual(publicTarotDecks({success:false,data:allowed.map(s=>make(s))}),[])
})
test('omitted, empty, malformed and revoked decks never become held choices; copies remain physical slots',()=>{
  const repeated=make('zuzu');repeated.cards[77]=repeated.cards[0]!
  const active=publicTarotDecks({success:true,data:[make('superkate',0),make('kind-robots',77),repeated]})
  assert.deepEqual(active.map(d=>d.id),['tarot:zuzu'])
  const table=new DeckTable(active[0]!)
  assert.equal(table.top('hand')?.card.id,table.pile[0]?.id)
  table.takeAll()
  const copied=table.slots('hand').filter(s=>s.card.id==='tarot:zuzu:card-0')
  assert.equal(copied.length,2)
  assert.notEqual(copied[0]?.key,copied[1]?.key)
  assert.deepEqual(publicTarotDecks({success:true,data:[]}),[])
  const invalid=make('zuzu');invalid.cards[0]!.key='../secret'
  assert.deepEqual(publicTarotDecks({success:true,data:[invalid]}),[])
})
test('anonymous reader ignores origin path and rejects errors or oversized responses',async()=>{
  let got:RequestInit|undefined, address=''
  const fetcher=async (url:RequestInfo|URL,init?:RequestInit)=>{got=init;address=String(url);return Response.json({success:true,data:[]})}
  await tarotReader('https://cards.example/root/ignored',fetcher)()
  assert.equal(address,'https://cards.example/api/tarot/reader')
  assert.equal(got?.credentials,'omit');assert.equal(got?.redirect,'error');assert.equal(got?.headers,undefined)
  await assert.rejects(tarotReader('https://cards.example',async()=>new Response('',{status:403}))())
  await assert.rejects(tarotReader('https://cards.example',async()=>Response.json('x'.repeat(140000)))())
})
