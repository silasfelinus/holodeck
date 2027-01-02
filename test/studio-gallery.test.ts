import assert from 'node:assert/strict'
import test from 'node:test'
import { parseStudioGallery } from '../packages/scene-protocol/studio-gallery.ts'
import { StudioGalleryTablet } from '../apps/client/src/studioGallery.ts'
import { kindRobotsAdapter, AvatarAccountError } from '../packages/kr-adapter/index.ts'

const model = (id: string) => ({
  id, title: 'Model ' + id, categories: ['Fixture'], tags: ['test'],
  sourceUrl: 'https://polyhaven.com/a/' + id,
  thumbnail: 'https://cdn.polyhaven.com/asset_img/thumbs/' + id + '.png?format=webp',
})
const scope = { origin: 'https://holodeck.example.org', bearer: 'admin.jwt.test' }
const request = (source: string, gallery: unknown) => Response.json({ actorId: 12, source, gallery })

test('the gallery pages all 522 upstream model IDs without a preview cap, preserving exact IDs and search terms', async () => {
  const models = Array.from({length:522}, (_, i) => model('Prop_' + i))
  const browser = new StudioGalleryTablet(() => {}, async (uri, options) => {
    assert.equal(String(uri), scope.origin + '/account/studio-gallery')
    assert.equal(options?.credentials,'omit')
    assert.equal(options?.redirect,'error')
    assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer ' + scope.bearer)
    return request('poly-haven', { models })
  })
  browser.connect(scope)
  await browser.load()
  const seen = browser.visible.map(card => card.id)
  while (browser.turn(1)) seen.push(...browser.visible.map(card => card.id))
  assert.deepEqual(seen, models.map(entry => entry.id))
  browser.setSearch('fixture PROP_521')
  assert.deepEqual(browser.visible.map(card => card.id), ['Prop_521'])
  assert.equal(browser.pages,1)
})

test('only pinned Eidoverse assets and allowed preview URLs enter the browser; no placements', () => {
  const pin = '9247e87a04d47089f12c31a7a995ba2f6d08065b'
  const path = '/' + pin + '/eidoverse/assets/models/Sub/A'
  const source = { ...model('Sub--A'), sourceUrl: 'https://github.com/SkyeShark/eidoverse-video/blob' + path + '.glb',
    thumbnail: 'https://raw.githubusercontent.com/SkyeShark/eidoverse-video' + path + '_preview.jpg', placement: 'forged' }
  const result = parseStudioGallery('eidoverse-toolkit',{models:[source]})
  assert.ok('models' in result)
  assert.equal(result.models[0]?.thumbnail,source.thumbnail)
  assert.equal(Object.hasOwn(result.models[0]!, 'placement'),false)
  assert.throws(() => parseStudioGallery('eidoverse',{models:[source]}))
  assert.throws(() => parseStudioGallery('poly-haven',{models:[model('A'),model('A')]}))
  const outside = parseStudioGallery('poly-haven',{models:[{...model('A'),thumbnail:'https://some.other.example/track'}]})
  assert.ok('models' in outside && outside.models[0]?.thumbnail === null)
})

test('only CC0 Standard humanoid Quaternius clips from admitted libraries can render', () => {
  const library = { id:'quaternius-ual2-standard', title:'Universal Animation Library 2',
    license:'CC0-1.0', publisher:'Quaternius', edition:'Standard', rigFamily:'humanoid',
    viewSize:192, previewJoints:['hips','head'], edges:[[0,1]], clips:[{name:'Idle_A',duration:1,frames:1,xy:btoa('abcd')}] }
  const result = parseStudioGallery('quaternius',{libraries:[library]})
  assert.deepEqual(result, {libraries:[library]})
  assert.throws(() => parseStudioGallery('quaternius',{libraries:[{...library,edition:'Premium'}]}))
  assert.throws(() => parseStudioGallery('quaternius',{libraries:[{...library,rigFamily:'quadruped'}]}))
  assert.throws(() => parseStudioGallery('quaternius',{libraries:[{...library,clips:[{...library.clips[0],xy:'A==='}]}]}))
})

test('changing account or disconnecting aborts and clears an in-flight gallery; denial has no public fallback', async () => {
  let release: ((value: Response) => void) | undefined
  const browser = new StudioGalleryTablet(() => {}, async () => await new Promise(resolve => { release = resolve }))
  browser.connect(scope)
  const old = browser.load()
  browser.connect({...scope, bearer:'second.jwt.test'})
  release?.(request('poly-haven',{models:[model('OldAccount')]}))
  await old
  assert.equal(browser.count,0)
  const denied = browser.load()
  release?.(Response.json({error:'forbidden'},{status:403}))
  await denied
  assert.equal(browser.status,'denied')
  assert.equal(browser.count,0)
  browser.connect(null)
  assert.equal(browser.status,'off')
})

test('room adapter uses fixed paths at the existing Kind Robots origin, and never passes credentials to media URLs', async () => {
  const seen: string[] = []
  const adapter = kindRobotsAdapter('https://kindrobots.example', async (url, options) => {
    seen.push(String(url))
    assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer ' + scope.bearer)
    assert.equal(options?.credentials,'omit')
    assert.equal(options?.redirect,'error')
    return seen.length === 1 ? Response.json({ success:true, data:{models:[model('ArmChair_01')]} }) :
      Response.json({success:false},{status:403})
  })
  const result = await adapter.studioGallery!(scope.bearer,'poly-haven')
  assert.ok('models' in result && result.models[0]?.id === 'ArmChair_01')
  await assert.rejects(adapter.studioGallery!(scope.bearer,'quaternius'), (error: unknown) => error instanceof AvatarAccountError && error.code==='forbidden')
  assert.deepEqual(seen,[
    'https://kindrobots.example/api/animator-studio/model-catalog?source=poly-haven',
    'https://kindrobots.example/api/animator-studio/animation-catalog',
  ])
})
