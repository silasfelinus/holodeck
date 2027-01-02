import test from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIAR_CARDS, FAMILIAR_SPOTS, FamiliarPage, type FamiliarControls, type FamiliarView } from '../apps/client/src/familiarTablet.ts'
import { catLabel, cats, isCat } from '../apps/client/src/catShelf.ts'

const fake=(name:string,more:Partial<FamiliarView>={})=>{
  const did:string[]=[], view:FamiliarView={name,status:'Tap to call',out:false,available:true,manual:false,canControl:false,height:.46,heightNotice:'',smaller:true,larger:true,note:'',...more}
  const familiar:FamiliarControls={view:()=>view,portrait:()=>undefined,call:()=>{did.push('call')},step:d=>{did.push(d)},changeHeight:n=>{did.push('size'+n)},choose:n=>{did.push('choose'+n)},
    toggle:()=>{view.out=view.canControl=!view.out;did.push(view.out?'out':'home')},control:()=>{view.manual=!view.manual;did.push('control')}}
  return {familiar,did,view}
}
const mid=({x,y,w,h}:{x:number;y:number;w:number;h:number})=>[x+w/2,y+h/2] as const
test('a card calls its familiar out, and the buttons speak to the one chosen',()=>{
  const debbie=fake('Debbie',{pose:true}), cat=fake('Cat',{choose:true}), page=new FamiliarPage()
  page.connect({debbie:debbie.familiar,cat:cat.familiar})
  const tap=(spot:{x:number;y:number;w:number;h:number})=>{const id=page.hit(...mid(spot));if(id)page.press(id);return id}
  assert.equal(tap(FAMILIAR_SPOTS.call),undefined,'nobody to call yet')
  tap(FAMILIAR_CARDS.debbie)
  tap(FAMILIAR_SPOTS.call)
  tap(FAMILIAR_CARDS.cat)
  tap(FAMILIAR_SPOTS.next)
  tap(FAMILIAR_CARDS.debbie)
  assert.deepEqual(debbie.did,['out','call'],'choosing her again does not send her home')
  tap(FAMILIAR_SPOTS.control);tap(FAMILIAR_SPOTS.left);tap(FAMILIAR_SPOTS.control);tap(FAMILIAR_SPOTS.larger);tap(FAMILIAR_SPOTS.home)
  assert.deepEqual(debbie.did.slice(2),['control','left','control','size1','home'])
  assert.deepEqual(cat.did,['out','choose1'])
  assert.equal(page.hit(760,300),undefined)
})
test('no two buttons overlap, in any state',()=>{
  for(const manual of [false,true])for(const chosen of ['debbie','cat'] as const) {
    const page=new FamiliarPage()
    page.connect({debbie:fake('Debbie',{out:true,manual,pose:true}).familiar,cat:fake('Cat',{out:true,manual,choose:true}).familiar})
    page.chosen=chosen
    const all=page.buttons()
    for(const [i,a] of all.entries()) {
      assert.ok(a.x>=32&&a.x+a.w<=736&&a.y>=158&&a.y+a.h<=505&&a.h>=49,a.id)
      for(const b of all.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+' and '+b.id)
    }
  }
})

const id=(n:number)=>n.toString(16).padStart(64,'0')
test('only cats count as cats',()=>{
  for(const name of ['SK_Cat_01','Kitten','LowPoly Cats','BlackCat2'])assert.ok(isCat(name),name)
  for(const name of ['Catapult','Cactus','SM_Scatter','Category'])assert.ok(!isCat(name),name)
  assert.equal(catLabel('SK_Cat_01.glb'),'Cat 01')
})
test('the shelf lists this account\'s own cats, skeletons first, and asks with its own sign-in',async()=>{
  const asked:string[]=[]
  const item=(n:number,name:string,kind='model')=>({type:'item',item:{id:id(n),name,kind,bytes:5000}})
  const fetcher=(async(url:string,init:RequestInit)=>{
    const at=new URL(url);asked.push(at.pathname+at.search)
    assert.equal((init.headers as Record<string,string>).Authorization,'Bearer mine')
    const body=at.pathname==='/media/libraries'?{actorId:7,libraries:[{id:'vault',kinds:['model'],adminOnly:true},{id:'films',kinds:['video'],adminOnly:true},{id:'everybodys',kinds:['model']},{id:'after-dark',kinds:['model'],adminOnly:true,mature:true},{id:'refused',kinds:['model'],adminOnly:true}]}
      :at.searchParams.get('folderId')?{tiles:[item(4,'Ginger.glb'),item(5,'Collar.png','image')]}
      :at.searchParams.get('query')==='cat'?{tiles:[{type:'folder',id:id(9),name:'House Cats'},item(1,'SM_Cat_Statue.glb'),item(2,'SK_Cat_10.glb'),item(3,'SK_Cat_2.glb'),item(6,'SK_Catapult.glb'),item(7,'SK_Cat.fbx')]}
      :{tiles:[item(2,'SK_Cat_10.glb'),item(8,'SK_Kitten.glb')]}
    return new Response(JSON.stringify(body))
  }) as typeof fetch
  const found=await cats({origin:'https://room.example.test',bearer:'mine'},()=>true,library=>library!=='refused',fetcher)
  assert.equal(found.owner,'7')
  assert.deepEqual(found.cats.map(cat=>cat.name),['SK_Cat_2.glb','SK_Cat_10.glb','SK_Kitten.glb','Ginger.glb','SM_Cat_Statue.glb'])
  assert.ok(!asked.some(path=>/films|everybodys|after-dark|refused/.test(path)))
  await assert.rejects(cats({origin:'https://room.example.test',bearer:'mine'},()=>false,()=>true,fetcher))
})
test('a cat installed in 3D assets counts for an account with a private library here, and for no other',async()=>{
  for(const [adminOnly,expected] of [[true,['SK_Own_Cat.glb','Ginger Cat.glb']],[false,[]]] as const) {
    const fetcher=(async(url:string)=>{
      const library=new URL(url).pathname.split('/')[3], file={vault:[1,'SK_Own_Cat.glb'],models:[2,'Ginger Cat.glb'],shared:[3,'Their Cat.glb']}[library??''] as [number,string]|undefined
      return Response.json(file?{tiles:[{type:'item',item:{id:id(file[0]),name:file[1],kind:'model',bytes:5000}}]}
        :{actorId:7,libraries:[...adminOnly?[{id:'vault',kinds:['model'],adminOnly}]:[],{id:'shared',kinds:['model']},{id:'models',kinds:['model','image']}]})
    }) as typeof fetch
    const found=await cats({origin:'https://room.example.test',bearer:'mine'},()=>true,()=>true,fetcher)
    assert.deepEqual(found.cats.map(cat=>cat.name),expected)
  }
})
