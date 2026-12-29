import test from 'node:test'
import assert from 'node:assert/strict'
import { FACE, desktopTabletWidth, isArrange, shapeOf, tabletWidth } from '../apps/client/src/pageShape.ts'
import { ACCOUNT_LEAVE, ACCOUNT_SIGN_OUT, accountAt, cornerAt, cornerSpots } from '../apps/client/src/tabletCorner.ts'
import { TABLET_RETURN } from '../apps/client/src/toolkitState.ts'

test('the tablet goes beside a wide picture and under a tall one, unless somebody says otherwise', () => {
  for (const [name, width, height, shape] of [['iPad', 1180, 780, 'side'], ['iPad upright', 820, 1140, 'stack'], ['phone', 380, 790, 'stack'], ['phone on its side', 830, 340, 'side'], ['computer', 1430, 850, 'side'], ['wide screen', 2540, 1390, 'side']] as const) {
    assert.equal(shapeOf('auto', width, height), shape, name)
    assert.equal(shapeOf('side', width, height), 'side'); assert.equal(shapeOf('stack', width, height), 'stack')
    for (const way of ['side', 'stack'] as const) {
      const wide = tabletWidth(way, width, height)
      assert.ok(wide <= width && wide / FACE <= height, `${name} ${way}: the tablet fits, ${wide}`)
      assert.ok(way === 'side' ? wide <= width / 2 : wide / FACE < height / 2, `${name} ${way}: the picture keeps the larger part`)
    }
  }
  assert.ok(isArrange('stack')); assert.ok(!isArrange('row')); assert.ok(!isArrange(null))
})

test('a fitted desktop face grows while the media remains the larger pane', () => {
  for (const [width, height] of [[1248, 771], [1426, 852], [2540, 1390]]) {
    const split = desktopTabletWidth(width, height, false)
    const only = desktopTabletWidth(width, height, true)
    assert.ok(split > tabletWidth('side', width, height))
    assert.ok(width - split - 6 > width / 2)
    assert.ok(only >= split * 1.5)
    assert.ok(only <= width && only / FACE + 24 <= height)
  }
  assert.ok(desktopTabletWidth(2400, 460, false) <= 654, 'short windows cannot grow the tablet past the available height')
})

test('the corner has the account on every tablet, and more only on the page', () => {
  assert.deepEqual(cornerSpots(true).map(spot => spot.action), ['account', 'more'])
  assert.deepEqual(cornerSpots(false).map(spot => spot.action), ['account'])
  for (const onPage of [true, false]) for (const { action, rect } of cornerSpots(onPage)) {
    assert.equal(cornerAt(onPage, rect.x + rect.width / 2, rect.y + rect.height / 2), action)
    assert.ok(rect.x + rect.width <= 736 && rect.y + rect.height <= 85, 'over the tabs')
    if (onPage) assert.ok(rect.x >= TABLET_RETURN[0] + 144, 'clear of the short way back')
  }
  assert.equal(cornerAt(true, 500, 40), null)
  const view = { state: 'in', line: '', room: 'Home', canLeave: true, canSignOut: false } as const
  assert.equal(accountAt(view, ACCOUNT_LEAVE.x + 5, ACCOUNT_LEAVE.y + 5), 'leave')
  assert.equal(accountAt(view, ACCOUNT_SIGN_OUT.x + 5, ACCOUNT_SIGN_OUT.y + 5), null, 'nothing to sign out of')
})

test('a signed-in tablet outside its room offers Rejoin, not Leave', () => {
  const view = { state: 'busy', line: '', room: '', canLeave: false, canSignOut: true, canRejoin: true } as const
  const [x, y] = [ACCOUNT_LEAVE.x + 5, ACCOUNT_LEAVE.y + 5]
  assert.equal(accountAt(view, x, y), 'rejoin')
  assert.equal(accountAt({ ...view, canRejoin: false }, x, y), null, 'no duplicate request while connecting')
  assert.equal(accountAt(view, ACCOUNT_SIGN_OUT.x + 5, ACCOUNT_SIGN_OUT.y + 5), 'sign-out')
})
