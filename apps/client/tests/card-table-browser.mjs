import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {openTab, tablet, tabletAway} from './page-tools.mjs'
const origin=new URL(process.env.HOLODECK_DECK_TEST_ORIGIN??'http://127.0.0.1:5198')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const tarot=process.env.HOLODECK_CARD_TABLE_TAROT==='1'
const count=tarot ? 78 : 52
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try{
 const context=await browser.newContext({viewport:{width:900,height:640}}), errors=[]
 await tabletAway(context)
 if(tarot) await context.addInitScript(value=>localStorage.setItem('holodeck:room-endpoint',value),origin.origin)
 await context.route('**/*',route=>{
  const url=new URL(route.request().url())
  if(tarot && url.pathname==='/games/free-play/tarot'){
   const id='tarot:kind-robots'
   return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin.origin},json:{decks:[{id,name:'Kind Robots Tarot',cards:Array.from({length:78},(_,i)=>({id:id+':card-'+i,label:'Canonical fixture card '+i}))}]}})
  }
  return url.origin!==origin.origin ? route.abort() : route.continue()
 })
 const page=await context.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(new URL('/?start=hall',origin).href)
 await page.waitForFunction(()=>Number(document.querySelector('#world')?.dataset.renderedFrames)>=2,null,{timeout:135000,polling:500})
 const check=fn=>page.waitForFunction(new Function('const t=JSON.parse(document.querySelector("#world").dataset.toys??"{}");return !!t.cards&&('+fn+')(t)'),null,{timeout:75000,polling:350}).catch(async error=>{console.error(fn,await page.locator('#world').getAttribute('data-toys'),errors);throw error})
 const tap=async({x,y,width=0,height=0})=>{
  const b=await page.locator('#tablet-face').boundingBox()
  await page.mouse.click(b.x+(x+width/2)*b.width/768,b.y+(y+height/2)*b.height/512)
 }
 await tablet(page,true); await tap(await openTab(page,'items'));await tap({x:698,y:477})
 // Toy telemetry starts only after a deck is called; it is not a placement signal on its own.
 await tap({x:615,y:477})
 if(tarot){
  const response=page.waitForResponse(response=>new URL(response.url()).pathname==='/games/free-play/tarot' && response.ok())
  await tap({x:87,y:220}); await response; await page.waitForTimeout(900);await tap({x:340,y:274})
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('canvas')).some(c=>JSON.parse(c.dataset.cardsDeck??'[]')[0]==='tarot:kind-robots'))
 }
 await tap({x:648,y:220})
 await check('t=>t.cardTable==="placed" && t.cards.tableHeight!==null && t.cards.where==="right"')
 await tap({x:476,y:220})
 await check(`t=>t.cards.down===9 && t.cards.up===9 && t.cards.pile===${count-9} && Math.abs(t.cards.last[1]-t.cards.tableHeight)<.02`)
 await tablet(page,false);await page.locator('#world').focus();await page.keyboard.press('g')
 await check('t=>t.cards.parked && t.cards.where==="lying"')
 await tablet(page,true);await tap({x:90,y:175});await tap({x:698,y:477})
 await check(`t=>t.cardTable==="away" && t.cards.down===0 && t.cards.pile===${count} && !t.cards.parked`)
 assert.deepEqual(errors,[])
 console.log(`Assets placement, nine face-up cards on tabletop, separate parked ${count-9}-card deck, and stow/re-home passed.`)
}finally{await browser.close()}
