import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FolderPicker } from '../apps/client/src/folderPicker.ts'
import type { PickerMedia, PickLibrary } from '../apps/client/src/folderPicker.ts'
import { FolderShelf, FOLDER_VIEW, pickCorner } from '../apps/client/src/folderShelf.ts'
import { MatureMedia } from '../apps/client/src/matureMedia.ts'
import type { GalleryFolder } from '../packages/gallery-core/catalog.ts'
import { libraryCategory } from '../packages/media-catalog/category.ts'

const id = (n: number) => n.toString(16).padStart(64, '0')
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setTimeout(resolve, 0)) }
const lib = (name: string, label: string, kinds: string[], more: Partial<PickLibrary> = {}): PickLibrary => ({ id: name, label, kinds, ...more, category: libraryCategory({ id: name, label, kinds, ...more }) })
const LIBRARIES = [lib('photos', 'Photos', ['image']), lib('personal-trips', 'Personal · Trips', ['image', 'video'], { mature: true }), lib('personal-studio', 'Personal · Studio', ['image'], { mature: true }), lib('comics', 'Comics', ['document', 'image']),
  lib('assets', '3D assets', ['model', 'image']), lib('movies', 'Movies', ['video'], { layout: 'films' }), lib('folder-empty', 'Scans', ['image'])]
const SIZES: Record<string, number> = { photos: 1_500, 'personal-trips': 40, 'personal-studio': 3 }

/** The picker over a catalog of `libraries`, behind the real mature switch. */
function picker(libraries = LIBRARIES, over: Partial<PickerMedia> = {}) {
  const gate = new MatureMedia(() => ({ getItem: () => null, setItem() {}, removeItem() {} }) as unknown as Storage)
  gate.learn('https://media.invalid', 2, libraries)
  const asked: string[] = [], named: string[] = []
  let chosen: GalleryFolder[] = []
  const media: PickerMedia = {
    available: true, shelves: async () => { asked.push('shelves'); return libraries }, allows: library => gate.allows(library),
    cover: async library => { asked.push('cover ' + library); const inside = SIZES[library] ?? 0; return { count: inside * 10, inside, folder: id(LIBRARIES.findIndex(l => l.id === library) + 1) } },
    picks: async (library, folder, kind, offset, limit) => {
      asked.push([library, folder ? 'folder' : 'top', kind, offset].join(' '))
      const total = folder ? 2 : SIZES[library]!, base = folder ? 900_000 : 1_000
      return { revision: 'r', total, trail: [{ id: id(LIBRARIES.findIndex(l => l.id === library) + 1), name: library }, ...(folder ? [{ id: folder, name: 'open' }] : [])],
        tiles: Array.from({ length: Math.min(limit, total - offset) }, (_, i) => ({ id: id(base + offset + i), name: library + ' ' + (offset + i), count: 10, inside: !folder && i === 0 ? 2 : 0 })) }
    },
    named: (_library, _folder, name) => named.push(name), ...over }
  const p = new FolderPicker(media, { chosen: () => chosen, changed: () => {}, toggle: f => { const at = chosen.findIndex(x => x.folderId === f.folderId); chosen = at < 0 ? [...chosen, f] : chosen.toSpliced(at, 1) } })
  const labels = () => { const s = p.tiles(); return Array.from({ length: s.total }, (_, i) => s.at(i)?.label ?? '…') }
  const row = (label: string) => { const s = p.tiles(); return Array.from({ length: s.total }, (_, i) => s.at(i)).find(r => r?.label === label) ?? assert.fail(label + ' is not among ' + labels().join(', ')) }
  return { p, gate, asked, labels, row, chosen: () => chosen }
}

test('mature folders can be chosen as soon as the switch is on, though the list was read while it was off', async () => {
  const { p, gate, labels, row, chosen } = picker()
  p.open('image'); p.tiles(); await settle()
  assert.deepEqual(labels(), ['Photos'], 'nothing here hints at the others')
  gate.toggle('tablet'); p.recheck(); await settle()
  assert.deepEqual(labels(), ['Photos', 'Mature']); await settle()
  assert.equal(row('Mature').detail, '430 pictures · 2 libraries')
  row('Mature').open(); await settle()
  assert.deepEqual([p.path, labels()], [['Mature'], ['Trips', 'Studio']])
  row('Trips').open(); await settle()
  assert.deepEqual(p.path, ['Mature', 'Trips'])
  row('personal-trips 1').open(); await settle()
  assert.deepEqual(chosen(), [{ libraryId: 'personal-trips', folderId: id(1_001), recursive: true }])
  assert.equal(row('personal-trips 1').pick!.state, 'in')
})

test('switching mature off takes its folders, names and all, off the wall at once', async () => {
  const { p, gate, labels, row } = picker()
  gate.toggle('tablet'); p.open('image'); p.tiles(); await settle()
  row('Mature').open(); await settle(); row('Trips').open(); await settle()
  assert.equal(p.here?.name, 'Trips')
  gate.toggle('tablet')
  // Before anybody told the picker, even: what may be shown is asked each time.
  assert.deepEqual([p.path, p.here, labels()], [[], null, ['Photos']])
  p.recheck(); await settle()
  assert.deepEqual(labels(), ['Photos'])
})

test('every category on one page, and only what can play', async () => {
  const { p, gate, asked, labels } = picker()
  gate.toggle('flat'); p.open('image')
  assert.equal(p.message?.text, 'Loading your folders…')
  await settle(); p.tiles(); await settle()
  // No comics or 3D assets in a slideshow, and nothing that turns out to hold no pictures.
  assert.deepEqual(labels(), ['Photos', 'Mature'])
  assert.ok(!asked.includes('cover comics') && !asked.includes('cover assets'))
  p.open('video'); await settle(); p.tiles(); await settle()
  assert.deepEqual(labels(), ['Personal · Trips'], 'a film library without films is not offered either')
  p.open('image')
  assert.deepEqual(labels(), ['Photos', 'Mature'])
})

test('a library of folders is one long wall: only what is near the view is asked for', async () => {
  const { p, asked, row, chosen } = picker()
  p.open('image'); await settle(); p.tiles(); await settle()
  row('Photos').open(); p.tiles(); await settle()
  const shelf = new FolderShelf(p)
  let now = 1_000
  assert.ok(shelf.update(now)); const { surface } = shelf
  assert.equal(surface.grid.total, 1_500)
  assert.ok(surface.grid.columns >= 4)
  for (const { label, at: [x, y, width, height] } of shelf.said().tiles) { assert.ok(x! >= 0 && x! + width! <= 768, label); assert.ok(height! > width!, 'posters stand') ; assert.ok(y! < FOLDER_VIEW.y + FOLDER_VIEW.height) }
  // Down the strip to the end: the stretch in between is never fetched.
  const strip = surface.strip!
  shelf.press(strip.x + 5, strip.y + strip.height - 2, now); shelf.move(0, 600, now); shelf.release(0, 0, now)
  shelf.update(now += 100); shelf.said(); await settle(); shelf.update(now += 100)
  assert.equal(shelf.said().tiles.at(-1)!.label, 'photos 1499')
  assert.ok(asked.filter(a => a.startsWith('photos')).length <= 3, asked.join())
  // A pull scrolls and chooses nothing.
  const before = surface.scroll.at
  shelf.press(300, 200, now); shelf.move(300, 230, now + 20); shelf.move(300, 300, now + 40); assert.equal(shelf.release(300, 300, now + 200), null)
  assert.ok(surface.scroll.at < before); assert.equal(chosen().length, 0)
})

test('a poster opens when there is more inside and is chosen when there is not; its corner always chooses it', async () => {
  const { p, row, labels, chosen } = picker()
  p.open('image'); await settle(); p.tiles(); await settle()
  row('Photos').open(); p.tiles(); await settle()
  const shelf = new FolderShelf(p); shelf.update(1_000)
  const press = (index: number, corner: boolean) => { const r = shelf.surface.rect(index), c = pickCorner(r), at = corner ? [c.x + 30, c.y + 20] as const : [r.x + 40, r.y + r.height - 20] as const; shelf.press(...at, 1_000); return shelf.release(...at, 1_000) }
  press(0, true)
  assert.deepEqual(chosen().map(f => f.folderId), [id(1_000)]); assert.equal(p.path.length, 1)
  press(3, false)
  assert.deepEqual(chosen().map(f => f.folderId), [id(1_000), id(1_003)])
  press(3, false); assert.equal(chosen().length, 1, 'and pressed again it is let go')
  press(0, false); await settle()
  assert.deepEqual([p.path, labels()], [['Photos', 'photos 0'], ['photos 0', 'photos 1']])
  assert.deepEqual([p.here!.folder.folderId, row('photos 1').pick!.state], [id(1_000), 'around'], 'inside a chosen folder everything plays already')
  p.up(); await settle()
  assert.equal(labels().length, 1_500)
  p.up(); assert.equal(p.up(), false)
})

test('what cannot be read says so and can be tried again; a new account starts with nothing', async () => {
  let broken = true
  const { p, labels, row } = picker(LIBRARIES, { shelves: async () => { if (broken) throw Error('offline'); return LIBRARIES } })
  p.open('image'); await settle()
  assert.deepEqual(p.message, { text: 'Your folders did not load.', retry: true })
  broken = false; p.retry(); await settle(); p.tiles(); await settle()
  row('Photos').open(); await settle()
  p.forget()
  assert.deepEqual([p.path, labels()], [[], []])
  const none = picker([]); none.p.open('video'); await settle()
  assert.equal(none.p.message!.text, 'Nothing here has videos to show.')
})
