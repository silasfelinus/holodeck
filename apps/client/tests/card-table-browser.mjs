import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {openTab, tablet, tabletAway} from './page-tools.mjs'
const origin=new URL(process.env.HOLODECK_DECK_TEST_ORIGIN??'http://127.0.0.1:5198')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try{
 const context=await browser.newContext({viewport:{width:1180,height:780}}), errors=[]
 await tabletAway(context)
 await context.route('**/*',route=>new URL(route.request().url()).origin!==origin.origin ? route.abort() : route.continue())
 const page=await context.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(new URL('/?start=hall',origin).href)
 await page.waitForFunction(()=>Number(document.querySelector('#world')?.dataset.renderedFrames)>=10,null,{timeout:95000})
 const check=fn=>page.waitForFunction(new Function('const t=JSON.parse(document.querySelector("#world").dataset.toys??"{}");return !!t.cards&&('+fn+')(t)'),null,{timeout:45000})
 const tap=async({x,y,width=0,height=0})=>{
  const b=await page.locator('#tablet-face').boundingBox()
  await page.mouse.click(b.x+(x+width/2)*b.width/768,b.y+(y+height/2)*b.height/512)
 }
 await tablet(page,true); await tap(await openTab(page,'items'));await tap({x:698,y:477})
 await check('t=>t.cardTable==="placed" && t.cards.tableHeight!==null')
 await tap({x:615,y:477});await tap({x:648,y:220});await tap({x:648,y:478})
 await check('t=>t.cards.down===9 && t.cards.up===9 && t.cards.pile===43 && Math.abs(t.cards.last[1]-t.cards.tableHeight)<.02')
 await tablet(page,false);await page.locator('#world').focus();await page.keyboard.press('g')
 await check('t=>t.cards.parked && t.cards.where==="lying"')
 await tablet(page,true);await tap({x:90,y:175});await tap({x:698,y:477})
 await check('t=>t.cardTable==="away" && t.cards.down===0 && t.cards.pile===52 && !t.cards.parked')
 assert.deepEqual(errors,[])
 console.log('Assets placement, nine face-up cards on tabletop, distinct parked deck with 43 cards, and stow/re-home passed.')
}finally{await browser.close()}
