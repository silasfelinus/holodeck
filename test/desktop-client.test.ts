import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DESKTOP_TABLET_BUTTONS, DESKTOP_TABLET_ENTRY, charCode, desktopKeyAt, desktopKeyboard, desktopPicturePose, desktopPictureSize, desktopPoint,
  desktopTabletActionAt, monitorLabel, softKeyCommands } from '../apps/client/src/desktopLayout.ts'
import type { SoftModifier } from '../apps/client/src/desktopLayout.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { cinemaScreenPose } from '../apps/client/src/cinemaLayout.ts'
import { DESKTOP_KEYS, parseDesktopCommand } from '../packages/scene-protocol/desktop.ts'

test('the desktop picture fits the station screen without stretching, just in front of it', () => {
  assert.deepEqual(desktopPictureSize(1920, 1080), [4, 2.25])
  assert.deepEqual(desktopPictureSize(3440, 1440).map(n => Math.round(n * 1000) / 1000), [4, 1.674])
  assert.deepEqual(desktopPictureSize(1280, 1024).map(n => Math.round(n * 1000) / 1000), [2.813, 2.25])
  assert.deepEqual(desktopPictureSize(0, 0), [4, 2.25])
  const spawn = { position: [0, 1.65, 4] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }
  const screen = cinemaScreenPose(spawn), picture = desktopPicturePose(spawn)
  // The spawn looks down -z at the screen; the picture is 3 cm nearer the viewer.
  assert.deepEqual(picture.position.map(n => Math.round(n * 1000) / 1000), [screen.position[0], screen.position[1], Math.round((screen.position[2] + 0.03) * 1000) / 1000])
  assert.deepEqual(picture.rotation, spawn.rotation)
})

test('pointer mapping: a point on the picture is a fraction of the monitor from its top left', () => {
  assert.deepEqual(desktopPoint(0, 1), { x: 0, y: 0 })
  assert.deepEqual(desktopPoint(1, 0), { x: 1, y: 1 })
  assert.deepEqual(desktopPoint(0.25, 0.75), { x: 0.25, y: 0.25 })
  assert.deepEqual(desktopPoint(1.2, -0.3), { x: 1, y: 1 }, 'an edge hit never leaves the monitor')
  assert.equal(desktopPoint(Number.NaN, 0), null)
  // Every mapped point is a valid command for the room service.
  for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.5], [2, -2]] as const) parseDesktopCommand({ type: 'move', ...desktopPoint(u, v)! })
})

test('tablet: a Desktop button on every page with a header, and a page of controls that do not overlap', () => {
  const entry = [DESKTOP_TABLET_ENTRY.x + 5, DESKTOP_TABLET_ENTRY.y + 5] as const
  // The Library's pictures have the whole face; its Playback button leads back to these pages.
  for (const page of ['comfort', 'library-player', 'media', 'looks', 'objects', 'desktop'] as const) assert.equal(tabletActionAt(page, ...entry), 'desktop')
  assert.equal(tabletActionAt('desktop', 40, 100), 'library-player', 'the tab bar still works from the desktop page')
  for (const [action, rect] of Object.entries(DESKTOP_TABLET_BUTTONS)) {
    assert.equal(tabletActionAt('desktop', rect.x + 1, rect.y + 1), action)
    assert.equal(desktopTabletActionAt(rect.x + rect.width - 1, rect.y + rect.height - 1), action)
    assert.ok(rect.x >= 0 && rect.y >= 150 && rect.x + rect.width <= 768 && rect.y + rect.height <= 512)
  }
  assert.equal(tabletActionAt('desktop', 380, 266), null, 'gaps do nothing')
  assert.equal(tabletActionAt('desktop-keys', 300, 300), null)
  assert.equal(monitorLabel(0, 1), 'One screen')
  assert.equal(monitorLabel(1, 3), 'Screen 2 of 3 ▸')
})

test('tablet keyboard: every key is on the tablet, hits its own key, and maps to an allowed PC key', () => {
  for (const layer of ['letters', 'symbols'] as const) {
    const keys = desktopKeyboard(layer)
    for (const [index, { rect, key }] of keys.entries()) {
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 768 && rect.y + rect.height <= 512, layer + ' key ' + index + ' is on the tablet')
      assert.deepEqual(desktopKeyAt(layer, rect.x + rect.width / 2, rect.y + rect.height / 2), key)
      if (key.kind === 'key' || key.kind === 'modifier') assert.ok(Object.hasOwn(DESKTOP_KEYS, key.code), key.code)
      for (const other of keys.slice(index + 1)) assert.ok(rect.x + rect.width <= other.rect.x || other.rect.x + other.rect.width <= rect.x ||
        rect.y + rect.height <= other.rect.y || other.rect.y + other.rect.height <= rect.y, 'keys do not overlap')
    }
  }
  assert.equal(desktopKeyboard('letters').filter(k => k.key.kind === 'char').map(k => (k.key as { char: string }).char).join(''), "1234567890qwertyuiopasdfghjkl'zxcvbnm,./")
  assert.equal(desktopKeyAt('letters', 5, 300), null)
  assert.equal(charCode('q'), 'KeyQ'); assert.equal(charCode('7'), 'Digit7'); assert.equal(charCode('/'), 'Slash'); assert.equal(charCode('!'), null)
})

test('tablet typing: plain text for letters, one-shot Shift, and real key chords for Ctrl and Alt', () => {
  const at = { x: 0.4, y: 0.6 }
  const none = new Set<SoftModifier>()
  assert.deepEqual(softKeyCommands({ kind: 'char', char: 'a' }, none, at).commands, [{ type: 'text', text: 'a' }])
  const shift = softKeyCommands({ kind: 'modifier', code: 'ShiftLeft' }, none, at)
  assert.deepEqual([shift.commands, [...shift.armed]], [[], ['ShiftLeft']])
  const upper = softKeyCommands({ kind: 'char', char: 'a' }, shift.armed, at)
  assert.deepEqual([upper.commands, upper.armed.size], [[{ type: 'text', text: 'A' }], 0], 'Shift applies once')
  assert.equal(softKeyCommands({ kind: 'modifier', code: 'ShiftLeft' }, shift.armed, at).armed.size, 0, 'tapping again disarms')
  const ctrl = new Set<SoftModifier>(['ControlLeft'])
  assert.deepEqual(softKeyCommands({ kind: 'char', char: 'c' }, ctrl, at).commands, [
    { type: 'key', code: 'ControlLeft', down: true }, { type: 'key', code: 'KeyC', down: true }, { type: 'key', code: 'KeyC', down: false }, { type: 'key', code: 'ControlLeft', down: false }])
  assert.deepEqual(softKeyCommands({ kind: 'key', code: 'Tab' }, new Set<SoftModifier>(['AltLeft']), at).commands.map(c => c.type === 'key' ? c.code + (c.down ? '+' : '-') : ''),
    ['AltLeft+', 'Tab+', 'Tab-', 'AltLeft-'])
  assert.deepEqual(softKeyCommands({ kind: 'key', code: 'Escape' }, new Set<SoftModifier>(['ControlLeft', 'ShiftLeft']), at).commands.map(c => c.type === 'key' ? c.code + (c.down ? '+' : '-') : ''),
    ['ControlLeft+', 'ShiftLeft+', 'Escape+', 'Escape-', 'ShiftLeft-', 'ControlLeft-'])
  assert.deepEqual(softKeyCommands({ kind: 'key', code: 'Enter' }, none, at).commands, [{ type: 'key', code: 'Enter', down: true }, { type: 'key', code: 'Enter', down: false }])
  assert.deepEqual(softKeyCommands({ kind: 'wheel', dy: -1 }, none, at).commands, [{ type: 'wheel', dx: 0, dy: -3 }])
  assert.deepEqual(softKeyCommands({ kind: 'right-click' }, none, at).commands, [
    { type: 'button', button: 'right', down: true, x: 0.4, y: 0.6 }, { type: 'button', button: 'right', down: false, x: 0.4, y: 0.6 }])
  // A symbol with no key of its own is still typed, even with Ctrl armed.
  assert.deepEqual(softKeyCommands({ kind: 'char', char: '!' }, ctrl, at).commands, [{ type: 'text', text: '!' }])
  // Everything the tablet can send is a command the room service accepts.
  for (const layer of ['letters', 'symbols'] as const) for (const { key } of desktopKeyboard(layer)) for (const armed of [none, ctrl, shift.armed])
    for (const command of softKeyCommands(key, armed, at).commands) assert.deepEqual(parseDesktopCommand(command), command)
})
