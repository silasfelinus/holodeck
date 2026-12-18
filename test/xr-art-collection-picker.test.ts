import assert from 'node:assert/strict'
import test from 'node:test'
import { XrArtCollectionPicker } from '../apps/client/src/xrArtCollectionPicker.ts'

test('XR artwork picker scopes asynchronous metadata and selection to the current room', async () => {
  let pending: ((items: { id: number; label: string }[]) => void) | undefined
  let signal: AbortSignal | undefined
  let redraws = 0
  const picker = new XrArtCollectionPicker(s => {
    signal = s
    return new Promise(resolve => { pending = resolve })
  }, () => { redraws++ })
  await picker.refresh()
  assert.equal(redraws, 0)
  picker.setRoom(1)
  const first = picker.refresh()
  assert.equal(picker.snapshot.busy, true)
  picker.setRoom(2)
  assert.equal(signal?.aborted, true)
  pending!([{ id: 1, label: 'Old room' }])
  await first
  assert.equal(picker.snapshot.count, 0)
  const next = picker.refresh()
  pending!([{ id: 2, label: 'Sketches' }, { id: 3, label: 'Paintings' }])
  await next
  assert.equal(picker.snapshot.count, 2)
  picker.browse(-1)
  assert.equal(picker.snapshot.candidate, 'Paintings')
  picker.select()
  assert.equal(picker.snapshot.selected, true)
  picker.browse(1)
  assert.equal(picker.snapshot.selected, false)
  picker.browse(-1)
  assert.equal(picker.snapshot.selected, true)
  picker.deselect()
  assert.equal(picker.snapshot.selected, false)
  picker.clear()
  assert.equal(picker.snapshot.count, 0)
  assert.equal(picker.snapshot.candidate, '')
  picker.setRoom(0)
  assert.equal(picker.snapshot.available, false)
})

test('XR picker cancels when stowed and rejects unexpected metadata', async () => {
  let complete: ((value: any) => void) | undefined
  const picker = new XrArtCollectionPicker(() => new Promise(resolve => { complete = resolve }), () => {})
  picker.setRoom(1)
  const request = picker.refresh()
  picker.clear()
  complete!([{ id: 1, label: 'Late' }])
  await request
  assert.equal(picker.snapshot.count, 0)
  const bad = picker.refresh()
  complete!([{ id: 1, label: 'Invalid', path: '/private' }])
  await bad
  assert.equal(picker.snapshot.count, 0)
  assert.match(picker.snapshot.status, /unavailable/)
})
