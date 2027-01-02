// The made-up cat, through the real loader and the real body. Needs the client's own
// packages, so it sits out where only the unit tests are installed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
const ready = existsSync(new URL('../node_modules/@babylonjs/loaders', import.meta.url))

test('any rig with named clips can be a familiar', { skip: !ready && 'client packages are not installed' }, async t => {
  const { NullEngine, Scene, FreeCamera, Vector3 } = await import('@babylonjs/core')
  const { AnimalBody } = await import('../src/animalBody.ts')
  const { madeUpCat } = await import('./made-up-cat.ts')
  const { verifiedFamiliarBytes, familiarDigest } = await import('../src/privateFamiliar.ts')
  const scene = new Scene(new NullEngine())
  new FreeCamera('eye', Vector3.Zero(), scene)
  const load = async without => AnimalBody.load(madeUpCat(without), scene, () => true)
  const bone = name => scene.transformNodes.filter(node => node.name === name).at(-1)
  const at = name => { const node = bone(name); node.computeWorldMatrix(true); return node.getAbsolutePosition() }
  const play = (cat, id, seconds, more = {}) => { for (let s = 0; s <= seconds; s += 1 / 60) cat.draw({ position: [0, 0, 0], yaw: 0, gait: 'still', act: 'look', move: { id }, seconds: s, ...more }, 1 / 60, 0.3) }

  const bytes = madeUpCat()
  assert.ok(await verifiedFamiliarBytes(bytes, await familiarDigest(bytes)))
  const cat = await load()
  await t.test('finds its own size and front', () => {
    assert.ok(Math.abs(cat.natural - 0.35) < 0.02, 'centimetres become metres')
    play(cat, 'stand', 0.5)
    assert.ok(at('head').z > 0.08 && Math.abs(at('head').x) < 0.01, 'made facing x, it looks ahead')
    assert.ok(at('tail_02').z < -0.08)
  })
  await t.test('does a different thing for each word, and walks without walking off', () => {
    const shown = new Set()
    for (const id of ['stand', 'sit', 'lie', 'sleep', 'stretch', 'stroke', 'pounce']) { play(cat, id, 1.5); shown.add(cat.showing.split(':')[1]) }
    assert.equal(shown.size, 7)
    let far = 0
    for (let s = 0; s < 4; s += 1 / 60) { cat.draw({ position: [0, 0, s * 0.5], yaw: 0, gait: 'walk', act: 'explore', seconds: s }, 1 / 60, 0.3); far = Math.max(far, Math.abs(at('spine').z - s * 0.5)) }
    assert.ok(far < 0.12, 'the clip carried it ' + far)
  })
  await t.test('lies lower than it stands, and looks up at you', () => {
    play(cat, 'stand', 1); const tall = at('spine').y
    play(cat, 'lie', 2.5); assert.ok(at('spine').y < tall * 0.6)
    play(cat, 'sit', 2, { look: [0, 1.6, 1] })
    const head = bone('head'), nose = Vector3.TransformNormal(Vector3.Right(), head.computeWorldMatrix(true)).normalize()
    assert.ok(nose.y > 0.5, 'nose at ' + nose.y)
  })
  cat.dispose()
  await t.test('lists what it lacks and uses the nearest', async () => {
    const plain = await load(['Trot', 'Stretch', 'Turn', 'Caress'])
    assert.deepEqual(plain.life.missing.map(({ want, uses }) => want + '>' + uses), ['trot>run', 'turn>walk', 'stretch>stand', 'groom>sit', 'stroke>sit', 'meow>sit'])
    plain.draw({ position: [0, 0, 0], yaw: 0, gait: 'trot', act: 'come', seconds: 0 }, 1 / 60, 0.3)
    assert.equal(plain.showing, 'trot:Cat_Run_F')
    plain.dispose()
  })
  await t.test('a statue is turned away, and nothing is left behind', async () => {
    assert.equal(await load(['Walk', 'Trot', 'Run']), undefined)
    assert.equal(scene.meshes.length, 0)
    assert.equal(scene.animationGroups.length, 0)
  })
})

test('a cat from the library comes out for its owner alone, lives, answers and goes home', { skip: !ready && 'client packages are not installed' }, async t => {
  const { NullEngine, Scene, FreeCamera, Vector3, MeshBuilder, Ray } = await import('@babylonjs/core')
  const { CatFamiliar } = await import('../src/catFamiliar.ts')
  const { madeUpCat } = await import('./made-up-cat.ts')
  const scene = new Scene(new NullEngine())
  new FreeCamera('eye', Vector3.Zero(), scene)
  const floor = MeshBuilder.CreateGround('floor', { width: 7, height: 7 }, scene)
  const box = MeshBuilder.CreateBox('sofa', { width: 2, height: 0.8, depth: 0.8 }, scene)
  box.position.set(0, 0.4, 2); box.checkCollisions = true; box.computeWorldMatrix(true); floor.computeWorldMatrix(true)
  const id = n => n.toString(16).padStart(64, '0')
  const files = { [id(1)]: madeUpCat(), [id(2)]: madeUpCat(['Trot', 'Stretch']), [id(3)]: madeUpCat(['Walk', 'Trot', 'Run']) }
  const kept = new Map(), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  let access = { origin: 'https://room.example.test', bearer: 'mine' }
  const real = globalThis.fetch
  t.after(() => { globalThis.fetch = real })
  globalThis.fetch = async (url, init) => {
    const at = new URL(url), item = /items\/([0-9a-f]{64})\/content$/.exec(at.pathname)?.[1]
    if (init.headers.Authorization !== 'Bearer mine') return new Response(null, { status: 403 })
    if (item) { const [, from, to] = /(\d+)-(\d+)/.exec(init.headers.Range); return new Response(files[item].slice(+from, +to + 1), { status: 206, headers: { 'Content-Type': 'model/gltf-binary' } }) }
    if (at.pathname === '/media/libraries') return Response.json({ actorId: 7, libraries: [{ id: 'vault', kinds: ['model'], adminOnly: true }] })
    return Response.json({ tiles: [3, 1, 2].map((n, i) => ({ type: 'item', item: { id: id(n), name: `SK_Cat_${i + 1}.glb`, kind: 'model', bytes: files[id(n)].length } })) })
  }
  const canvas = { dataset: {} }
  const make = () => new CatFamiliar({ scene, canvas, floors: [floor], changed() {}, pathClear: () => true, access: () => access, allows: () => true, store })
  const frame = { place: 'room', position: [0, 0, 0], yaw: 0 }
  const cat = make()
  const live = async (seconds, until = () => false, ar = false) => { for (let s = 0; s < seconds && !until(); s += 1 / 60) { cat.update(frame, ar, 1000 / 60); if (s % 0.5 < 1 / 60) await new Promise(setImmediate) } }
  const out = async () => { for (let n = 0; n < 400 && !/^(Exploring|Curious|Resting|Greeting)$/.test(cat.view().status); n++) { cat.update(frame, false, 16); await new Promise(resolve => setTimeout(resolve, 5)) } }

  cat.update(frame, false, 16)
  assert.equal(cat.view().status, 'Tap to call')
  assert.equal(scene.skeletons.length, 0, 'nothing loads before it is asked for')
  cat.toggle()
  await out()
  assert.equal(cat.view().name, 'Cat 2', 'the statue was passed over')
  assert.match(cat.view().note, /washing or a meow/)
  assert.deepEqual(JSON.parse([...kept.values()][0])['7'].item, id(1))

  const words = new Set(), places = []
  await live(150, () => { words.add(canvas.dataset.familiarCat); const p = cat.position; if (!places.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.8)) places.push(p); assert.ok(Math.abs(p[0]) > 1 || Math.abs(p[2] - 2) > 0.4, 'not through the sofa: ' + p); return false })
  assert.ok(places.length >= 4, places.length + ' places')
  assert.ok(words.size >= 6, [...words].join())

  cat.call()
  await live(12, () => cat.view().status === 'Greeting')
  assert.equal(cat.view().status, 'Greeting')
  assert.ok(Math.hypot(cat.position[0], cat.position[2]) < 1.6)
  const [x, y, z] = cat.position
  cat.hands = [new Vector3(x, y + 0.25, z)]
  await live(0.3)
  assert.equal(cat.view().status, 'Happy')
  cat.hands = []
  await live(8)
  assert.ok(cat.touch(new Ray(new Vector3(cat.position[0], 3, cat.position[2]), Vector3.Down(), 9)))
  await live(0.1)
  assert.equal(cat.view().status, 'Happy')

  // In passthrough it keeps to one spot of floor, and still does things.
  await live(1, undefined, true)
  const spot = cat.position, still = new Set()
  await live(40, () => { still.add(canvas.dataset.familiarCat); return false }, true)
  assert.deepEqual(cat.position, spot)
  assert.ok(still.size >= 3)

  cat.update(frame, false, 16)
  cat.choose(1)
  await out()
  assert.equal(cat.view().name, 'Cat 3')
  assert.match(cat.view().note, /trotting/)
  access = undefined
  await live(0.02)
  assert.equal(cat.position, undefined, 'without its owner there is no cat')
  assert.equal(scene.skeletons.length, 0)
  cat.clear()
  assert.equal(cat.view().status, 'Sign in first')
  assert.equal(scene.skeletons.length, 0)
  assert.equal(scene.animationGroups.length, 0)

  // The same one is waiting next time, unless its file is no longer the one that was chosen.
  access = { origin: 'https://room.example.test', bearer: 'mine' }
  cat.update(frame, false, 16); cat.toggle(); await out()
  assert.equal(cat.view().name, 'Cat 3')
  cat.clear()
  files[id(2)] = madeUpCat(['Trot', 'Stretch', 'Sleep'])
  cat.update(frame, false, 16); cat.toggle()
  for (let n = 0; n < 100 && !/changed/.test(cat.view().status); n++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.match(cat.view().status, /changed/)
  cat.toggle(); await out()
  assert.equal(cat.view().name, 'Cat 3')
  cat.clear()
})

test('the cat that lives here comes to anybody, and shares the arrows with a library of one\'s own', { skip: !ready && 'client packages are not installed' }, async () => {
  const { NullEngine, Scene, FreeCamera, Vector3, MeshBuilder } = await import('@babylonjs/core')
  const { CatFamiliar } = await import('../src/catFamiliar.ts')
  const { familiarDigest } = await import('../src/privateFamiliar.ts')
  const { madeUpCat } = await import('./made-up-cat.ts')
  const scene = new Scene(new NullEngine())
  new FreeCamera('eye', Vector3.Zero(), scene)
  const floor = MeshBuilder.CreateGround('floor', { width: 7, height: 7 }, scene)
  const id = n => n.toString(16).padStart(64, '0')
  let shelf = [1, 2], access, file = madeUpCat()
  const files = { [id(1)]: madeUpCat(['Trot']), [id(2)]: madeUpCat(['Stretch']) }, asked = []
  const fetcher = async (url, init) => {
    const at = new URL(url), item = /items\/([0-9a-f]{64})\/content$/.exec(at.pathname)?.[1]
    asked.push(at.pathname)
    assert.equal(init.headers.Authorization, 'Bearer mine')
    if (item) return new Response(files[item], { status: 200, headers: { 'Content-Type': 'model/gltf-binary' } })
    if (at.pathname === '/media/libraries') return Response.json({ actorId: 7, libraries: [{ id: 'vault', kinds: ['model'], adminOnly: true }] })
    return Response.json({ tiles: shelf.map(n => ({ type: 'item', item: { id: id(n), name: `SK_Cat_${n}.glb`, kind: 'model', bytes: files[id(n)].length } })) })
  }
  const kept = new Map(), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  const house = { name: 'Housecat', sha256: await familiarDigest(file), bytes: async () => file }
  const make = () => new CatFamiliar({ scene, canvas: { dataset: {} }, floors: [floor], changed() {}, pathClear: () => true, access: () => access, allows: () => true, store, fetcher, house })
  const frame = { place: 'room', position: [0, 0, 0], yaw: 0 }
  let cat = make()
  const settle = async () => { for (let n = 0; n < 400; n++) { cat.update(frame, false, 16); await new Promise(resolve => setTimeout(resolve, 5)); if (n > 3 && !/^(Looking for your cats|On the way|Waiting for you)$/.test(cat.view().status)) return } }

  // Nobody is signed in, and nobody is asked anything.
  cat.update(frame, false, 16)
  assert.deepEqual([cat.view().name, cat.view().status, cat.view().available, cat.view().choose], ['Housecat', 'Tap to call', true, false])
  cat.toggle(); await settle()
  assert.ok(cat.position)
  assert.equal(scene.skeletons.length, 1)
  cat.choose(1); await settle()
  assert.equal(cat.view().name, 'Housecat')
  assert.deepEqual(asked, [])

  // Signed in, the arrows go around: here, one, two, here, and back the other way.
  access = { origin: 'https://room.example.test', bearer: 'mine' }
  const names = []
  for (const step of [1, 1, 1, -1, -1, -1]) { cat.choose(step); await settle(); names.push(cat.view().name); assert.equal(scene.skeletons.length, 1, 'one cat at a time') }
  assert.deepEqual(names, ['Cat 1', 'Cat 2', 'Housecat', 'Cat 2', 'Cat 1', 'Housecat'])

  // A library cat goes with its owner. The one that lives here is still to be had, and is
  // who comes for the next person, whatever the last one chose.
  cat.choose(1); await settle()
  assert.equal(cat.view().name, 'Cat 1')
  access = undefined; cat.update(frame, false, 16)
  assert.deepEqual([cat.position, scene.skeletons.length, cat.view().name], [undefined, 0, 'Housecat'])
  cat = make(); cat.toggle(); await settle(); cat.toggle()
  cat.update(frame, false, 16); cat.toggle(); await settle()
  assert.equal(cat.view().name, 'Housecat')
  cat.clear()
  assert.equal(scene.skeletons.length, 0)
  access = { origin: 'https://room.example.test', bearer: 'mine' }
  cat = make(); cat.update(frame, false, 16); cat.toggle(); await settle(); cat.choose(1); await settle()
  cat = make(); cat.update(frame, false, 16); assert.equal(cat.view().name, 'Your cat', 'the last choice is waiting next time')
  for (const skeleton of [...scene.skeletons]) skeleton.dispose()

  // With nothing in the library he stays, and the card says why.
  shelf = []; kept.clear()
  cat = make(); cat.update(frame, false, 16); cat.toggle(); await settle(); cat.choose(1); await settle()
  assert.equal(cat.view().name, 'Housecat'); assert.ok(cat.position)
  assert.match(cat.view().note, /No cats/)
  // Sent home while on the way, he stays home. Another file under his name is refused.
  cat.toggle(); cat.toggle(); cat.toggle(); await settle()
  assert.equal(cat.view().out, false)
  file = madeUpCat(['Walk'])
  cat.toggle(); await settle()
  assert.equal(cat.view().status, 'Housecat did not load')
  assert.equal(cat.view().out, false)
})
