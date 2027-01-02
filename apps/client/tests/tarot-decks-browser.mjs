import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {openTab,press,tablet,tabletAway} from './page-tools.mjs'
const origin=new URL(process.env.HOLODECK_DECK_TEST_ORIGIN??'http://127.0.0.1:5198')
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const context=await browser.newContext({viewport:{width:1280,height:760}})
  let revoked=false, seen=0
  const keys=['superkate','kind-robots','zuzu']
  await tabletAway(context)
  await context.addInitScript(value=>localStorage.setItem('holodeck:room-endpoint',value),origin.origin)
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.pathname==='/games/free-play/tarot'){
      assert.equal(route.request().headers().authorization,undefined)
      assert.equal(route.request().headers().cookie,undefined)
      seen++
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin.origin},json:{
        decks:keys.filter(key=>!revoked||key!=='zuzu').map(key=>{
          const id='tarot:'+key
          return {id,name:key+' Tarot',cards:Array.from({length:78},(_,i)=>({id:id+':card-'+i,label:'Canonical card '+i}))}
        }),
      }})
    }
    if(url.origin!==origin.origin) return route.abort()
    return route.continue()
  })
  const page=await context.newPage();page.setDefaultTimeout(95000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(new URL('/?start=hall',origin).href)
  await page.waitForFunction(()=>+document.querySelector('#world').dataset.renderedFrames>=10)
  await tablet(page,true);await press(page,await openTab(page,'items'))
  await press(page,{x:578,y:456,width:158,height:46})
  const choice={x:32,y:200,width:110,height:40}
  const shows=(id,count)=>page.waitForFunction(([id,pile])=>{
    const canvas=[...document.querySelectorAll('canvas')].find(c=>c.dataset.cardsDeck)
    const values=JSON.parse(canvas?.dataset.cardsDeck??'[]')
    return values[0]===id&&values[1]===pile
  },[id,count])
  for(const [i,key] of keys.entries()) {
    const loaded=page.waitForResponse(response=>new URL(response.url()).pathname==='/games/free-play/tarot'&&response.ok())
    await press(page,choice)
    await loaded
    await page.waitForTimeout(600)
    await press(page,{x:32,y:250+i*59,width:704,height:48})
    await shows('tarot:'+key,78)
  }
  await press(page,{x:560,y:200,width:176,height:40})
  await page.waitForFunction(()=>JSON.parse(document.querySelector('#world').dataset.toys??'{}').cards?.where==='right')
  await tablet(page,false)
  const world=page.locator('#world')
  const click=async(x,y)=>{const box=await world.boundingBox();await page.mouse.move(box.x+box.width*x,box.y+box.height*y);await page.waitForTimeout(150);await page.mouse.click(box.x+box.width*x,box.y+box.height*y,{delay:120});await page.waitForTimeout(900)}
  const expect=fn=>page.waitForFunction(new Function('const c=JSON.parse(document.querySelector("#world").dataset.toys??"{}").cards;return c&&('+fn+')(c)'))
  await click(.83,.8);await expect('c=>c.left===1 && c.pile===77')
  await click(.4,.55);await expect('c=>c.felt===1 && c.up===0')
  await click(.4,.55);await expect('c=>c.up===1')
  revoked=true
  await expect('c=>c.deck==="classic" && c.pile===52 && c.felt===0')
  assert.ok(seen>=4,'includes a new revocation check')
  assert.deepEqual(errors,[])
  console.log('Three canonical fixtures use the held deck; draw, deal, flip/inspect and public revocation passed.')
} finally {await browser.close()}
