import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fetchSet, readManifest } from '../packages/hero/nam/pieces.ts'
import { HALL_PLACES, hallState, plainLight } from '../packages/hero/nam/hall.ts'
import type { HallPlace } from '../packages/hero/nam/hall.ts'

const files: Record<string, string> = { 'hall-house.glb': 'walls', 'hall-harp.glb': 'forty strings', 'gilt-color.webp': 'gold' }
const listed = (text: string) => ({ bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') })
const manifest = { version: 1, sets: { hall: Object.entries(files).map(([file, text]) => ({ file, ...listed(text), ...(file === 'hall-house.glb' ? { core: true } : {}) })) } }

/** A Kind Robots with some files missing, or changed on the way. */
const server = (served: Record<string, string>, list: unknown = manifest): typeof fetch => async input => {
  const name = String(input).split('?')[0]!.split('/').at(-1)!
  if (name === 'manifest.json') return list === null ? new Response('', { status: 503 }) : Response.json(list)
  return name in served ? new Response(served[name]) : new Response('', { status: 404 })
}

test('a set arrives whole when every byte is as listed', async () => {
  const set = await fetchSet('/kr-set', 'hall', server(files))
  assert.deepEqual([...set!.keys()].sort(), Object.keys(files).sort())
  assert.equal(new TextDecoder().decode(set!.get('hall-harp.glb')), 'forty strings')
})

test('one piece refused or altered is left out; a core piece takes the set with it', async () => {
  for (const file of Object.keys(files)) for (const served of [{ ...files, [file]: files[file]!.replace(/./, 'X') }, Object.fromEntries(Object.entries(files).filter(([name]) => name !== file))]) {
    const set = await fetchSet('/kr-set', 'hall', server(served))
    if (file === 'hall-house.glb') assert.equal(set, null)
    else { assert.equal(set!.size, 2); assert.ok(!set!.has(file)) }
  }
})

test('no list, a strange list or an unknown set leaves the hall made in code', async () => {
  assert.equal(await fetchSet('/kr-set', 'hall', server(files, null)), null)
  assert.equal(await fetchSet('/kr-set', 'moon', server(files)), null)
  assert.equal(await fetchSet('/kr-set', 'hall', async () => { throw new TypeError('offline') }), null)
  const [first] = manifest.sets.hall
  for (const bad of [{ ...first, file: '../secrets.json' }, { ...first, file: 'https://elsewhere/x.glb' }, { ...first, bytes: 0 }, { ...first, bytes: 9e9 }, { ...first, sha256: 'none' }]) assert.equal(readManifest({ version: 1, sets: { hall: [bad] } }, 'hall'), null)
})

test('the hall is dark behind the curtain, gold in front of it, and one lamp afterwards', () => {
  for (const place of HALL_PLACES as HallPlace[]) for (const amount of [0, 0.5, 1, 7]) {
    const state = hallState(place, { ring: amount, house: amount, rise: amount, gold: amount, curtain: amount })
    for (const value of [state.stage, ...state.rings, state.house, state.bulb, state.bank, state.fire, state.rise, state.walk, state.curtain]) assert.ok(value >= 0 && value <= 1.3, place)
  }
  assert.equal(hallState('backstage').curtain, 0)
  assert.equal(hallState('backstage', { curtain: 1 }).lamp, 0, 'the red lamp goes out as the hall opens')
  assert.equal(hallState('hall').curtain, 1)
  const [low, middle, high] = hallState('hall', { ring: 1 }).rings
  assert.ok(middle < low && low === high, 'one ring of three dims, by a third')
  assert.ok(Math.abs(middle / low - 2 / 3) < 1e-9)
  assert.ok(hallState('hall', { house: 1 }).bank < hallState('hall', { house: 0.4 }).bank)
  assert.ok(hallState('finale', { gold: 1 }).fire < hallState('finale').fire)
  const after = hallState('afterwards')
  assert.ok(after.bulb === 1 && after.swept && after.stage + after.house + after.fire === 0)
  assert.ok(plainLight('backstage', {}) < 0.1 && plainLight('hall', {}) === 1)
})
