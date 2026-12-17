import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ART_SORTER_DESTINATION, authorizeSorterLaunch } from '../apps/client/src/artSorterLaunch.ts'
function fixture() {
  const calls: string[] = []
  let current = true
  const actions = {
    authorize: async () => { calls.push('auth'); return true },
    exitXR: async () => { calls.push('exit'); return true },
    current: () => current,
    disconnect: () => { calls.push('disconnect') },
    navigate: () => { calls.push('navigate') },
  }
  return { actions, calls, invalidate: () => { current = false } }
}
test('canonical gallery launch reauthorizes after XR exit and disconnects first', async () => {
  const f = fixture()
  assert.equal(await authorizeSorterLaunch(f.actions), 'launched')
  assert.deepEqual(f.calls, ['auth', 'exit', 'auth', 'disconnect', 'navigate'])
  assert.equal(ART_SORTER_DESTINATION, 'https://kindrobots.org/butterfly-gallery')
})
test('denial at either authorization never disconnects or navigates', async () => {
  for (const deniedAt of [1, 2]) {
    const f = fixture(); let count = 0
    f.actions.authorize = async () => { f.calls.push('auth'); return ++count !== deniedAt }
    assert.equal(await authorizeSorterLaunch(f.actions), 'denied')
    assert.deepEqual(f.calls, deniedAt === 1 ? ['auth'] : ['auth', 'exit', 'auth'])
  }
})
test('room loss or other mode activation at each asynchronous boundary aborts navigation', async () => {
  for (const step of ['first', 'exit', 'second']) {
    const f = fixture(); let count = 0
    f.actions.authorize = async () => {
      f.calls.push('auth'); count++
      if ((step === 'first' && count === 1) || (step === 'second' && count === 2)) f.invalidate()
      return true
    }
    f.actions.exitXR = async () => { f.calls.push('exit'); if (step === 'exit') f.invalidate(); return true }
    assert.equal(await authorizeSorterLaunch(f.actions), 'stale')
    assert.ok(!f.calls.includes('navigate') && !f.calls.includes('disconnect'))
  }
})
test('failed XR exit or authorization exception fails closed', async () => {
  const f = fixture()
  f.actions.exitXR = async () => { throw Error('XR error') }
  assert.equal(await authorizeSorterLaunch(f.actions), 'xr-exit-failed')
  assert.deepEqual(f.calls, ['auth'])
  const g = fixture()
  g.actions.authorize = async () => { throw Error('offline') }
  assert.equal(await authorizeSorterLaunch(g.actions), 'failed')
  assert.deepEqual(g.calls, [])
})
