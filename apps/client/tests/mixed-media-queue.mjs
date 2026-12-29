import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, configFile: false, server: { host: '127.0.0.1', port: 0 } })
const site = 'https://room.fixture.test', id = 'a'.repeat(64), song = 'b'.repeat(64), token = 'fixture'
const grant = '/media/playback/' + 'd'.repeat(32)
const ff = args => {
  const out = spawnSync('ffmpeg', ['-hide_banner','-loglevel','error',...args,'pipe:1'])
  assert.equal(out.status, 0, out.stderr?.toString() || String(out.error))
  return out.stdout
}
const video = ff(['-f','lavfi','-i','color=blue:s=120x90:r=12','-t','8','-an','-c:v','libx264','-threads','1','-movflags','frag_keyframe+empty_moov','-f','mp4'])
const tone = ff(['-f','lavfi','-i','anullsrc=r=8000:cl=mono','-t','8','-f','wav'])
let browser
try {
  await vite.listen()
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  browser = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), args: ['--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  await page.route(origin + '/fixture', async route => route.fulfill({contentType:'text/html',body:(await readFile(root + '/index.html','utf8')).replace('<script type="module" src="/src/startup.ts"></script>','')}))
  const libraries = [{ id:'movies',label:'Fixture films',kinds:['video'],mature:true },{ id:'music',label:'Fixture music',kinds:['audio'],mature:false }]
  await page.route(site+'/**', async route => {
    const path = new URL(route.request().url()).pathname
    const headers = {'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':'authorization','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'}
    if (route.request().method()==='OPTIONS') return route.fulfill({status:204,headers})
    if (path === '/media/libraries') return route.fulfill({headers,json:{actorId:1,libraries}})
    if (path.endsWith('/' + id + '/playback')) return route.fulfill({headers,json:{path:grant,mime:'video/mp4',expiresAt:Date.now()+240000}})
    if (path === grant) return route.fulfill({headers,contentType:'video/mp4',body:video})
    if (path === '/fixture-tone') return route.fulfill({headers,contentType:'audio/wav',body:tone})
    return route.fulfill({headers,json:{items:[],folders:[]}})
  })
  await page.goto(origin+'/fixture')
  await page.evaluate(async ({site,id,song,token,libraries}) => {
    const {SharedMediaPanel}=await import('/src/sharedMediaPanel.ts')
    const {MatureMedia}=await import('/src/matureMedia.ts')
    const {MediaBrowser}=await import('/src/mediaBrowser.ts')
    const {MusicPlayer}=await import('/src/musicPlayer.ts')
    const maturity=new MatureMedia(), panel=new SharedMediaPanel(()=>false,maturity)
    const elements=[new Audio(),new Audio()]
    const player=new MusicPlayer({elements,gate:maturity,store:localStorage,grant:()=>({open:async()=>({url:site+'/fixture-tone',mime:'audio/wav',expiresAt:Date.now()+240000,fallbackAvailable:false}),renew:async()=>Date.now()+240000,close:async()=>{}})})
    const media=new MediaBrowser(panel,maturity,player)
    panel.configure(site,token); panel.receive({type:'media-self',peerId:'fixture',canHost:true})
    media.setAvailable(true)
    player.connect(site,token); player.welcome(1)
    await media.loadLibraries(); maturity.learn(site,1,libraries); maturity.toggle('flat')
    const added=media.itemRow(libraries[0],{type:'item',item:{id,kind:'video',name:'Blue test clip.mp4'}})
    added.queue()
    player.add({id:song,library:'music',title:'Silent test audio'})
    media.openQueue()
    window.fixture={panel,media,maturity,player,elements,video:document.querySelector('#shared-media-video')}
    setInterval(()=>{panel.cinemaFrame();media.renderNow()},25)
  },{site,id,song,token,libraries})
  assert.deepEqual(await page.evaluate(()=>fixture.player.visibleQueue.map(({track})=>track.kind??'audio')),['video','audio'])
  const rows = await page.evaluate(()=>{const source=fixture.media.tiles(); return Array.from({length:source.total},(_,i)=>source.at(i)?.detail)})
  assert(rows.some(row=>row?.includes('Video')) && rows.some(row=>row?.includes('Music')))
  await page.evaluate(()=>fixture.media.tiles().at(0).open())
  await page.waitForFunction(()=>fixture.video.readyState>=2 && !fixture.video.paused)
  await page.evaluate(()=>fixture.player.toggle())
  await page.waitForFunction(()=>fixture.video.paused)
  await page.evaluate(()=>fixture.player.toggle())
  await page.waitForFunction(()=>!fixture.video.paused)
  await page.evaluate(()=>{fixture.video.currentTime=fixture.video.duration-0.2})
  await page.waitForFunction(()=>fixture.elements.some(a=>!a.paused))
  await page.evaluate(async ()=>{
    const {maturity}=fixture
    maturity.manage('flat')
    for(let i=0;i<2;i++){ for (const key of '4176') await maturity.key('flat',key); await maturity.key('flat','submit') }
    if (maturity.enabled) maturity.toggle('flat')
    maturity.toggle('flat') // Prompt, not unlock.
  })
  assert.deepEqual(await page.evaluate(()=>fixture.player.visibleQueue.map(({track})=>track.kind??'audio')),['audio'])
  assert.equal(await page.evaluate(()=>Object.values(localStorage).some(value=>value.includes('Blue test clip'))),false)

  await page.evaluate(async()=>{for(const key of '4176') await fixture.maturity.key('flat',key);await fixture.maturity.key('flat','submit')})
  assert.deepEqual(await page.evaluate(()=>fixture.player.visibleQueue.map(({track})=>track.kind??'audio')),['video','audio'])
  await page.evaluate(()=>{fixture.player.forget();fixture.player.connect('https://room.fixture.test','new-actor');fixture.player.welcome(2)})
  assert.equal(await page.evaluate(()=>fixture.player.visibleQueue.length),0)
  console.log('PASS synthetic mature video and silent audio share one browser queue; pause/resume, finish, maturity, and account switch verified')
} finally { await browser?.close(); await vite.close() }
