import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, configFile:false, server:{host:'127.0.0.1',port:0} })
const site = 'https://gallery.fixture.test', folder = 'f'.repeat(64), revision = 'e'.repeat(64)
const id = n => n.toString(16).padStart(64,'0')
const fixture = (args, source='testsrc2=size=96x64:rate=8') => {
  const result = spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i',source,'-threads','1',...args,'pipe:1'])
  assert.equal(result.status,0,String(result.stderr)); return result.stdout
}
const gif=fixture(['-t','1','-f','gif']), jpeg=fixture(['-frames:v','1','-f','mjpeg']), orange=fixture(['-frames:v','1','-f','mjpeg'],'color=c=0xff6100:s=96x64:r=8')
let browser
try {
  await vite.listen()
  const origin='http://127.0.0.1:'+vite.httpServer.address().port
  browser=await chromium.launch({...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN}:{}),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for (const [count,animated] of [[16,false],[32,true]]) {
    const page=await browser.newPage({viewport:{width:960,height:540}})
    await page.route(origin+'/fixture',route=>route.fulfill({contentType:'text/html',body:'<canvas id="world" width="960" height="540"></canvas>'}))
    const pages=[], pictures=new Set(), grants=new Set(), total=739
    await page.route(site+'/**',async route=>{
      const req=route.request(), url=new URL(req.url()), path=url.pathname
      const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':'authorization','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'}
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
      if(path.endsWith('/items')) {
        assert.equal(req.headers().authorization,'Bearer fixture')
        const offset=Number(url.searchParams.get('offset')), limit=Number(url.searchParams.get('limit'))
        if(offset) assert.equal(url.searchParams.get('revision'),revision)
        pages.push(offset)
        return route.fulfill({headers,json:{revision,total,items:Array.from({length:Math.min(limit,total-offset)},(_,i)=>({kind:'image',id:id(offset+i+1),name:'safe-'+(offset+i+1)+(animated?'.gif':'.jpg')})),nextOffset:offset+limit<total?offset+limit:null}})
      }
      const match=/\/items\/([a-f0-9]{64})\/(playback|thumbnail)$/.exec(path)
      if(match?.[2]==='thumbnail'){pictures.add(match[1]);await new Promise(r=>setTimeout(r,1200));return route.fulfill({headers,contentType:'image/jpeg',body:parseInt(match[1].slice(-3),16)%2 ? jpeg : orange})}
      if(match?.[2]==='playback'){
        assert.equal(req.headers().authorization,'Bearer fixture'); pictures.add(match[1]); grants.add(match[1])
        return route.fulfill({headers,json:{path:'/media/playback/'+match[1].slice(-32),mime:animated?'image/gif':'image/jpeg',expiresAt:Date.now()+240000}})
      }
      if(path.startsWith('/media/playback/') && req.method()==='GET')return route.fulfill({headers,contentType:animated?'image/gif':'image/jpeg',body:animated?gif:jpeg})
      return route.fulfill({headers,json:{items:[],folders:[]}})
    })
    await page.goto(origin+'/fixture')
    await page.evaluate(async ({site,folder,count})=>{
      const {Engine,Scene,FreeCamera,Vector3}=await import('/node_modules/@babylonjs/core/index.js')
      const {GalleryRoom}=await import('/src/galleryRoom.ts')
      const {GalleryMedia}=await import('/src/galleryMedia.ts')
      const {MatureMedia}=await import('/src/matureMedia.ts')
      const canvas=document.querySelector('canvas'), engine=new Engine(canvas,false,{preserveDrawingBuffer:true}), scene=new Scene(engine)
      const camera=new FreeCamera('fixture',Vector3.Zero(),scene)
      const gate=new MatureMedia()
      gate.learn(site,1,[{id:'fixtures',mature:true}]); gate.toggle('flat')
      const media=new GalleryMedia(()=>({origin:site,bearer:'fixture'}),gate)
      const noop=()=>{}
      const gallery=new GalleryRoom(scene,canvas,media,{leave:noop,stand:(at,target)=>{camera.position.copyFromFloats(...at);camera.setTarget(new Vector3(...target))},surfaces:noop,look:noop,screen:noop,eyes:()=>1.7,display:()=>({device:'desktop',immersive:false,pixels:[960,540],build:'fixture'}),edges:noop,pace:noop})
      gate.subscribe(()=>{media.forgetPools(); media.clearImages(); gallery.refreshMedia()})
      const config=structuredClone(gallery.config)
      config.effects=false
      for(const tier of Object.values(config.tiers)) tier.count=0
      config.tiers.giant.count=1; config.tiers.small.count=count-1
      config.groups=[{...config.groups[0],members:['tier:giant','tier:small'],program:{kind:'slideshow',folders:[{libraryId:'fixtures',folderId:folder,recursive:true}],minSeconds:3,maxSeconds:3}}]
      gallery.setConfig(config)
      const arrival=gallery.arrival();camera.position.copyFromFloats(...arrival.position);camera.setTarget(new Vector3(...arrival.target))
      engine.runRenderLoop(()=>{gallery.update(true,camera.position,engine.getFps(),engine.getDeltaTime(),false);scene.render()})
      window.gate=gate
      window.screenPixels=()=>new Promise(resolve=>scene.onAfterRenderObservable.addOnce(()=>resolve(engine.readPixels(0,0,engine.getRenderWidth(),engine.getRenderHeight())))).then(bytes=>{
        let saturated=0
        for(let i=0;i<bytes.length;i+=4) if(Math.max(bytes[i],bytes[i+1],bytes[i+2])-Math.min(bytes[i],bytes[i+1],bytes[i+2])>90 && Math.max(bytes[i],bytes[i+1],bytes[i+2])>140) saturated++
        return saturated
      })
    },{site,folder,count})
    await page.waitForFunction(count=>Number(document.querySelector('#world').dataset.galleryPicturesReady)===count,count,{timeout:100000})
    assert.deepEqual([...new Set(pages)],Array.from({length:8},(_,i)=>i*100))
    await page.waitForFunction(async()=>await window.screenPixels()>100,null,{timeout:20000})
    const before=pictures.size, pixels=await page.evaluate(()=>window.screenPixels())
    await page.waitForTimeout(5500)
    assert(pictures.size>before,'still slideshow advances while all screens receive images')
    await page.waitForFunction(async before=>Math.abs((await window.screenPixels())-before)>40,pixels,{timeout:20000})
    if(animated) await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.galleryMotionFrames)>=3,null,{timeout:30000})
    await page.evaluate(()=>window.gate.toggle('flat'))
    await page.waitForFunction(()=>document.querySelector('#world').dataset.galleryPicturesReady==='0',null,{timeout:15000})
    const locked=pictures.size
    await page.waitForTimeout(750)
    assert.equal(pictures.size,locked)
    if(animated) assert(grants.size>1)
    console.log('PASS Infinite Gallery',count,animated?'animated GIF':'still JPEG','739 safe mock files across eight pages')
    await page.close()
  }
} finally {await browser?.close();await vite.close()}
