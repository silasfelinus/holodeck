import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { DESKTOP_TABLET_ENTRY } from '../src/desktopLayout.ts'
import { FAMILIAR_CARDS, FAMILIAR_SPOTS } from '../src/familiarTablet.ts'
import { openTab, press, tablet, tabletAway, familiarRoams, familiarSpot } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5195')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  for (const scenario of (process.env.HOLODECK_AR_SCENARIO ? [process.env.HOLODECK_AR_SCENARIO] : ['unsupported', 'denied', 'available', 'mesh-only'])) {
    const context = await browser.newContext({
      viewport: scenario === 'wall-marks' ? { width: 800, height: 500 } : { width: 1280, height: 760 },
    })
    await tabletAway(context)
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === origin.origin && !(scenario === 'wall-marks' && /^\/(api|images|holodeck\/sets)\//.test(url.pathname))
        ? route.continue() : route.abort()
    })
    await context.addInitScript({ content: iwer + `
      ;(() => {
        const scenario = ${JSON.stringify(scenario)}
        const device = new IWER.XRDevice(scenario === 'unsupported' ? { ...IWER.metaQuest3, supportedSessionModes: ['inline', 'immersive-vr'] } : IWER.metaQuest3)
        device.installRuntime({ forceInstall: true }); window.__marksDevice = device
        const request = navigator.xr.requestSession.bind(navigator.xr)
        window.xrRequests = []; window.arReferenceRequests = []
        navigator.xr.requestSession = async (mode, options) => {
          window.xrRequests.push({ mode, options })
          if (scenario === 'denied' && mode === 'immersive-ar') throw new DOMException('Denied in fixture', 'NotAllowedError')
          const session = await request(mode, options)
          if (mode !== 'inline') window.lastImmersiveSession = session
          if (mode === 'immersive-ar') {
            const refRequest = session.requestReferenceSpace.bind(session)
            session.requestReferenceSpace = type => { window.arReferenceRequests.push(type); return refRequest(type) }
            const frameRequest = session.requestAnimationFrame.bind(session)
            const roomMeshes = Array.from({length:55},(_,i)=>({
              meshSpace:{}, semanticLabel:'floor', vertices:new Float32Array([0,0,0,4,0,0,0,0,6]),
              indices:new Uint32Array([0,1,2]), offset:i/10
            }))
            const bySpace = new Map(roomMeshes.map(mesh=>[mesh.meshSpace,mesh]))
            const wall = {planeSpace:{},semanticLabel:'wall',lastChangedTime:0,
              polygon:[{x:-1.5,y:0,z:-1.4},{x:1.5,y:0,z:-1.4},{x:1.5,y:0,z:1.4},{x:-1.5,y:0,z:1.4}]}
            const floor = {...wall,planeSpace:{},semanticLabel:'floor'}
            let wallMatrix, floorMatrix
            session.requestAnimationFrame = callback => frameRequest((time, frame) => {
              const realPose = frame.getPose.bind(frame)
              Object.defineProperty(frame,'detectedMeshes',{value:window.testMeshes ? roomMeshes : undefined})
              Object.defineProperty(frame,'detectedPlanes',{value:window.testPlanes ? [wall,floor] : undefined})
              frame.getPose = (space, ref) => {
                const chunk = bySpace.get(space)
                if (chunk) return {transform:{matrix:[1,0,0,0,0,1,0,0,0,0,1,0,chunk.offset,0,2,1]}}
                if (space !== wall.planeSpace && space !== floor.planeSpace) return realPose(space,ref)
                const pose = frame.getViewerPose(ref)
                if (!pose) return null
                if (!wallMatrix) {
                  const p=pose.transform.position, m=pose.transform.matrix, len=Math.hypot(m[8],m[10])
                  const x=m[8]/len,z=m[10]/len
                  wallMatrix=[z,0,-x,0,x,0,z,0,0,1,0,0,p.x-2*x,p.y-.6,p.z-2*z,1]
                  floorMatrix=[1,0,0,0,0,1,0,0,0,0,1,0,p.x,p.y-1.6,p.z,1]
                }
                return {transform:{matrix:space===wall.planeSpace?wallMatrix:floorMatrix}}
              }
              callback(time,frame)
            })
          }
          return session
        }
      })()
    ` })
    const page = await context.newPage()
    const errors = []
    page.setDefaultTimeout(60000)
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
    await tablet(page, true)
    const see = state => page.waitForFunction(s => document.querySelector('#world')?.dataset.tabletAr === s, state, { timeout: 35000 })
    const requests = () => page.evaluate(() => window.xrRequests.filter(r => r.mode !== 'inline'))
    if (scenario === 'unsupported') {
      await see('unavailable')
      await press(page, AR_BUTTON)
      assert.deepEqual(await requests(), [])
      assert.equal(await page.locator('#enter').isVisible(), true)
    } else {
      await see('ready')
      const at = await page.locator('#world').getAttribute('data-zone')
      await press(page, AR_BUTTON)
      if (scenario === 'denied') {
        await see('failed')
        await page.locator('#xr-handoff').getByRole('button', { name: 'Stay in browser' }).click()
        await see('ready')
        assert.equal(await page.locator('#xr-handoff').isVisible(), false)
        assert.equal(await page.locator('#enter').isVisible(), true)
      } else {
        await see('active')
        const seeContact = state => page.waitForFunction(s => document.querySelector('#world')?.dataset.arToyContact === s, state, { timeout: 25000 })
        await seeContact('floor-only')
        await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrTool === 'tablet')
        await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        // The same tablet face/input handler serves the handheld tablet. The
        // emulated session has no physical controller pointed at a real panel.
        const pressXRTablet = (rect = AR_BUTTON) => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
          const box = face.getBoundingClientRect()
          const at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
            clientX: box.left + (x + width / 2) / 768 * box.width,
            clientY: box.top + (y + height / 2) / 512 * box.height }
          for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
        }, rect)
        assert.equal(await page.locator('#world').getAttribute('data-tablet-ar-clear'), 'true')
        if (scenario === 'available') {
          // Use the real shared tablet picker while in immersive AR. The asset
          // is the pinned Debbie build artifact, not a fixture standing in for her.
          await pressXRTablet(await openTab(page,'familiar'))
          await page.waitForFunction(() => document.querySelector('#world')?.dataset.familiarPortrait === 'debbie', null, {timeout:45000})
          const enable = familiarSpot(FAMILIAR_CARDS.debbie)
          const world = page.locator('#world')
          const familiarStatus = status => page.waitForFunction(s =>
            document.querySelector('#world')?.dataset.familiar === s, status, {timeout:30000})
          await pressXRTablet(enable)
          await familiarRoams(page)
          assert.equal(await world.getAttribute('data-familiar-motion'),'idle', 'no walking on a floor nobody has mapped')
          await pressXRTablet(familiarSpot(FAMILIAR_SPOTS.home))
          await familiarStatus('Off')
          await page.waitForFunction(() => !document.querySelector('#world')?.dataset.familiarMotion)
        }
        await pressXRTablet(await openTab(page,'comfort'))
        await pressXRTablet({x:32,y:462,width:704,height:42})
        const roomPage={x:32,y:455,width:210,height:47}, roomButton={x:32,y:150,width:704,height:58}, roomBack={x:32,y:456,width:704,height:46}
        const scanButton={x:250,y:455,width:264,height:47}
        const saveButton={x:522,y:455,width:214,height:47}
        const seeScan = state => page.waitForFunction(s => document.querySelector('#world')?.dataset.arRoomScan === s, state, {timeout:25000}).catch(async error => { console.error('Scan:', state, await page.locator('#world').getAttribute('data-ar-room-scan'), errors); throw error })
        if (scenario === 'mesh-only') {
          await page.evaluate(() => window.testMeshes=true)
          await pressXRTablet(scanButton)
          await seeScan('No plane access '+String.fromCharCode(183)+' 55 meshes')
          await pressXRTablet(saveButton)
          await seeScan('Exit AR to download')
          await pressXRTablet()
          await see('to-vr')
          const panel = page.locator('#room-capture-export')
          await panel.getByText('0 outlines, 55 meshes ready.',{exact:false}).waitFor()
          const got = page.waitForEvent('download')
          await panel.getByRole('button',{name:'Download room JSON'}).click()
          const capture=JSON.parse(await readFile(await (await got).path(),'utf8'))
          assert.equal(capture.playBoundaryUsed,false)
          assert.equal(capture.coverage.planesSaved,0)
          assert.equal(capture.coverage.meshesSaved,55)
          assert.deepEqual(capture.coverage.observedSizeM,[9.4,0,6])
          assert.ok(!(await page.evaluate(() => window.arReferenceRequests)).includes('bounded-floor'))
          assert.deepEqual(errors, [])
          console.log('PASS AR tablet entry:', scenario)
          await context.close()
          continue
        }
        const seeRoom = (phase, nothing = false) => page.waitForFunction(([phase, nothing]) => { const room = JSON.parse(document.querySelector('#world')?.dataset.arRoom ?? '{}'); return room.phase === phase && !!room.nothing === nothing }, [phase, nothing], {timeout:15000}).catch(async error => { console.error('Room:', phase, await page.locator('#world').getAttribute('data-ar-room'), errors); throw error })
        if (scenario === 'wall-marks') {
          const findToySpot = key => {
            const spot = toySpots({ shelves: SHELVES, cards: shelfOf('toys', true).map(id => ({ id })), out: 1 }, false)
              .find(spot => spot.key === key)
            assert.ok(spot, key)
            return spot
          }
          await pressXRTablet(await openTab(page,'items'))
          await pressXRTablet(findToySpot('shelf-toys'))
          await pressXRTablet(findToySpot('item-laser'))
          await page.waitForFunction(() => JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}').right?.startsWith('laser'))
          const trigger = value => page.evaluate(value => {
            const device = window.__marksDevice, right = device.controllers.right, p = device.position
            right.position.set(p.x+.35,p.y-.3,p.z-.50); right.quaternion.set(0,0,0,1)
            right.updateButtonValue('trigger',value)
          },value)
          const hasMarks = async on => page.waitForFunction(on =>
            !!document.querySelector('#world')?.dataset.arSurfaceMarks === on, on)
          const confirmWall = async () => {
            await pressXRTablet(roomButton)
            await seeRoom('found')
            await pressXRTablet(roomButton)
            await seeContact('floor-and-room')
          }
          await trigger(1)
          await page.waitForFunction(() => JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}').shot)
          await trigger(0)
          await hasMarks(false)
          await pressXRTablet(await openTab(page,'comfort'))
          await pressXRTablet({x:32,y:462,width:704,height:42})
          await page.evaluate(() => window.testPlanes = true)
          await pressXRTablet(roomPage)
          await confirmWall()
          await trigger(1); await hasMarks(true); await trigger(0)
          await pressXRTablet(DESKTOP_TABLET_ENTRY)
          await seeRoom('off'); await hasMarks(false)
          await confirmWall()
          await trigger(1); await hasMarks(true); await trigger(0)
          await page.evaluate(() => window.testPlanes = false)
          await seeContact('floor-only'); await hasMarks(false)
          assert.deepEqual(errors, [])
          console.log('PASS simulated Quest AR laser hit marks, unconfirmed wall veto, clear, and plane loss')
          await context.close()
          continue
        }
        await pressXRTablet(roomPage)
        await pressXRTablet(roomButton)
        await seeRoom('looking', true)
        await page.evaluate(() => window.testPlanes = true)
        await seeRoom('found')
        await pressXRTablet(roomButton)
        await seeRoom('on')
        await seeContact('floor-and-room')
        await page.evaluate(() => window.testPlanes = false)
        await seeRoom('looking', true)
        await seeContact('floor-only')
        await pressXRTablet(DESKTOP_TABLET_ENTRY)
        await seeRoom('off')
        await pressXRTablet(roomBack)
        await page.locator('#xr-status').filter({ hasText: 'AR toy effects cleared.' }).waitFor({ state: 'attached' })
        await see('active')
        await pressXRTablet(scanButton)
        await seeScan('No plane access '+String.fromCharCode(183)+' no mesh access')
        await pressXRTablet(saveButton)
        assert.equal(await page.locator('#room-capture-export').isVisible(), false)
        await page.evaluate(() => window.testPlanes = true)
        await seeScan('2 planes '+String.fromCharCode(183)+' no mesh access')
        await pressXRTablet(saveButton)
        await seeScan('Exit AR to download')
        await pressXRTablet()
        await see('to-vr')
        const panel = page.locator('#room-capture-export')
        await panel.getByText('2 outlines, 0 meshes ready.',{exact:false}).waitFor()
        const got = page.waitForEvent('download')
        await panel.getByRole('button',{name:'Download room JSON'}).click()
        const download = await got
        const capture = JSON.parse(await readFile(await download.path(),'utf8'))
        assert.equal(download.suggestedFilename(),'holodeck-room-capture.json')
        assert.equal(capture.units,'meters')
        assert.equal(capture.registered,false)
        assert.equal(capture.coverage.planesSaved,2)
        assert.deepEqual(capture.planes.map(p=>p.label),['wall','floor'])
        assert.equal(await panel.isVisible(), false)
        assert.deepEqual((await requests()).map(r => r.mode), ['immersive-ar'], 'no automatic VR request')
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        await page.getByRole('button', { name: 'Enter VR', exact: true }).and(page.locator('#xr-handoff-primary')).click()
        await see('in-vr')
        assert.equal(await page.locator('#xr-handoff').isVisible(), false)
        assert.equal(await page.locator('#world').getAttribute('data-tablet-ar-clear'), 'false')
        assert.equal(await page.locator('#world').getAttribute('data-ar-toy-contact'), null)
        await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'vr')
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        await pressXRTablet()
        await see('to-ar')
        assert.deepEqual((await requests()).map(r => r.mode), ['immersive-ar', 'immersive-vr'], 'no automatic AR request')
        await page.locator('#xr-handoff').getByText('VR has ended.', { exact: false }).waitFor()
        await page.locator('#xr-handoff-primary').click()
        await see('active')
        assert.equal(await page.locator('#xr-handoff').isVisible(), false)
        await page.evaluate(() => window.lastImmersiveSession.end())
        await see('ready')
        assert.equal(await page.locator('#world').getAttribute('data-xr-presentation'), null)
        assert.equal(await page.locator('#world').getAttribute('data-zone'), at)
        assert.deepEqual((await requests()).map(r => r.mode), ['immersive-ar', 'immersive-vr', 'immersive-ar'])
      }
      const req = (await requests())[0]
      assert.equal(req.mode, 'immersive-ar')
      assert.ok(!JSON.stringify(req.options).includes('camera-access'))
      assert.ok(req.options.optionalFeatures.includes('plane-detection'))
      assert.ok(!req.options.requiredFeatures?.includes('plane-detection'))
      assert.ok(req.options.optionalFeatures.includes('mesh-detection'))
      assert.ok(!req.options.requiredFeatures?.includes('mesh-detection'))
    }
    assert.deepEqual(errors, [])
    console.log('PASS AR tablet entry:', scenario)
    await context.close()
  }
} finally { await browser.close() }
