import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MediaAccessError } from '../packages/media-catalog/delivery.ts'
import { CATEGORY_PICTURES } from '../packages/media-catalog/category-pictures.ts'
import { NAM_PICTURES } from '../packages/media-catalog/hero-pictures.ts'
import { isPictureRequest } from '../apps/room-service/media.ts'

const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(40, 3)])
const mp4 = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(40, 1)])

async function setup(t: { after(work: () => Promise<void>): void }, answer: () => Response) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-categories-')), asked: string[] = [], clock = { now: 0 }
  t.after(() => rm(scratch, { recursive: true, force: true }))
  for (const name of ['clips', 'vids']) { await mkdir(join(scratch, name)); await writeFile(join(scratch, name, 'one.mp4'), mp4) }
  const mature = new Set(['silas'])
  const catalog = await PrivateMediaCatalog.create({ adultOwnerUserId: 1, idKey: Buffer.alloc(32, 5), now: () => clock.now,
    identity: { async identify(bearer: string) { return bearer ? { id: 1, admin: true } : null }, async authorize() { return false }, async showsMature(bearer: string) { return mature.has(bearer) } },
    fetch: (async (url: string, init?: RequestInit) => { asked.push(url); assert.equal(init?.headers, undefined, 'no sign-in leaves the room service'); return answer() }) as typeof fetch,
    roots: [{ id: 'clips', label: 'Clips', root: join(scratch, 'clips'), enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['video'] },
      { id: 'vids', label: 'Vids', root: join(scratch, 'vids'), enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['video'], mature: true }] })
  return { catalog, asked, clock, mature }
}

test('a category picture goes only to someone with that category, mature only while it is on', async t => {
  const { catalog, asked, clock, mature } = await setup(t, () => new Response(webp))
  const own = (await catalog.libraries('off')).map(library => library.category)
  assert.equal(own.length, 1)
  assert.equal((await catalog.categoryPicture('off', own[0]!)).mime, 'image/webp')
  assert.deepEqual(asked, [CATEGORY_PICTURES + own[0] + '.webp'])
  for (const [bearer, id] of [['off', 'mature'], ['silas', 'comics'], ['silas', 'nonsense'], ['', own[0]!]] as const)
    await assert.rejects(catalog.categoryPicture(bearer, id), MediaAccessError)
  assert.equal(asked.length, 1, 'nothing is fetched for a category someone does not have')
  await catalog.categoryPicture('silas', 'mature')
  mature.delete('silas'); clock.now += 11_000
  await assert.rejects(catalog.categoryPicture('silas', 'mature'), MediaAccessError)
})

test('it is fetched once, a missing one is asked for again later, and one that was there outlives an outage', async t => {
  let answer = () => new Response('', { status: 404 })
  const { catalog, asked, clock } = await setup(t, () => answer())
  const id = (await catalog.libraries('off'))[0]!.category
  const refused = () => assert.rejects(catalog.categoryPicture('off', id), MediaAccessError)
  await refused(); await refused()
  assert.equal(asked.length, 1)
  answer = () => new Response('<html>not a picture')
  clock.now += 11 * 60_000
  await refused()
  answer = () => new Response(webp)
  clock.now += 11 * 60_000
  await Promise.all([catalog.categoryPicture('off', id), catalog.categoryPicture('off', id)])
  assert.equal(asked.length, 3)
  answer = () => { throw new Error('host away') }
  clock.now += 7 * 60 * 60_000
  assert.deepEqual((await catalog.categoryPicture('off', id)).data, webp)
  assert.equal(asked.length, 4)
})

test('a theatre painting goes to anyone signed in, by a name from the fixed list', async t => {
  const { catalog, asked } = await setup(t, () => new Response(webp))
  assert.deepEqual((await catalog.namPicture('off', 'papers/stars-3')).data, webp)
  assert.deepEqual(asked, [NAM_PICTURES + 'papers/stars-3.webp'])
  for (const [bearer, name] of [['', 'act-1'], ['off', 'act-7'], ['off', 'papers/../act-1']] as const)
    await assert.rejects(catalog.namPicture(bearer, name), MediaAccessError)
  assert.equal(asked.length, 1)
  assert.ok(isPictureRequest('/media/hero/nam/act-1') && isPictureRequest('/media/hero/nam/papers/stars-0'))
  for (const url of ['/media/hero/nam/', '/media/hero/nam/a/b/c', '/media/hero/nam/../x', '/media/hero/nam/act-1?x=1']) assert.ok(!isPictureRequest(url))
})

test('the picture route counts as a picture, and only in its exact shape', () => {
  assert.ok(isPictureRequest('/media/categories/movies/picture'))
  for (const url of ['/media/categories/../picture', '/media/categories/movies/picture?x=1', '/media/categories/MOVIES/picture']) assert.ok(!isPictureRequest(url))
})
