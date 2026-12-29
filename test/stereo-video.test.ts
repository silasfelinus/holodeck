import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLAT_VIDEO, StereoChoices, canMirrorStereo, chooseMode, equirectMesh, eyeAspect, eyeRect, isFlatVideo, layoutFromTitle, modeFromPreset, presetLabel, remapUv, screenSize, stepPreset, yawOf } from '../apps/client/src/stereoVideo.ts'
import { matroskaTracks, probeStereo, scanMoov } from '../apps/client/src/stereoMetadata.ts'

test('each eye sees its own half, and swapping trades them', () => {
  assert.deepEqual(eyeRect('sbs', 'left'), { u0: 0, v0: 0, u1: 0.5, v1: 1 })
  assert.deepEqual(eyeRect('sbs', 'right'), { u0: 0.5, v0: 0, u1: 1, v1: 1 })
  assert.deepEqual(eyeRect('sbs', 'left', true), eyeRect('sbs', 'right'))
  // v = 1 is the top of the picture: the left eye is the top half.
  assert.deepEqual(eyeRect('tb', 'left'), { u0: 0, v0: 0.5, u1: 1, v1: 1 })
  assert.deepEqual(eyeRect('tb', 'right'), { u0: 0, v0: 0, u1: 1, v1: 0.5 })
  assert.deepEqual(eyeRect('mono', 'right'), eyeRect('mono', 'left'))
  assert.deepEqual(remapUv([0, 0, 1, 1, 0.5, 0.5], eyeRect('sbs', 'right')), [0.5, 0, 1, 1, 0.75, 0.5])
})

test('half and full side by side and top-bottom keep the picture shape', () => {
  assert.equal(eyeAspect(1920, 1080, 'sbs'), 1920 / 1080) // half SBS: squeezed eyes shown 16:9
  assert.equal(eyeAspect(3840, 1080, 'sbs'), 1920 / 1080) // full SBS
  assert.equal(eyeAspect(1920, 1080, 'tb'), 1920 / 1080) // half OU
  assert.equal(eyeAspect(1920, 2160, 'tb'), 1920 / 1080) // full OU
  assert.equal(eyeAspect(0, 1080, 'sbs'), 16 / 9)
  assert.deepEqual(screenSize(16 / 9), { width: 4, height: 2.25 })
  assert.deepEqual(screenSize(2.4), { width: 4, height: 4 / 2.4 })
  assert.deepEqual(screenSize(1), { width: 2.25, height: 2.25 })
})

test('the tablet steps through every format and keeps the eye swap', () => {
  let mode = FLAT_VIDEO
  const seen = new Set<string>()
  for (let i = 0; i < 9; i++) { seen.add(presetLabel(mode)); mode = stepPreset(mode, 1) }
  assert.equal(seen.size, 9)
  assert.deepEqual(mode, FLAT_VIDEO)
  assert.deepEqual(stepPreset(FLAT_VIDEO, -1), { layout: 'sbs', projection: '360', swap: false })
  assert.equal(stepPreset({ layout: 'sbs', projection: 'screen', swap: true }, 1).swap, true)
  assert.equal(stepPreset({ layout: 'tb', projection: 'screen', swap: true }, 1).swap, false) // 180° 2D has no eyes to swap
  assert.equal(isFlatVideo(undefined), true)
  assert.equal(isFlatVideo(modeFromPreset('180')), false)
})

test('180° and 360° spheres face forward with the picture centre ahead', () => {
  for (const projection of ['180', '360'] as const) {
    const mesh = equirectMesh(projection, 10, 8, 4)
    assert.equal(mesh.positions.length / 3, mesh.uvs.length / 2)
    assert.equal(mesh.indices.length, 8 * 4 * 6)
    // The vertex at u = 0.5, v = 0.5 sits straight ahead on +Z.
    const middle = 2 * 9 + 4
    assert.deepEqual(mesh.uvs.slice(middle * 2, middle * 2 + 2), [0.5, 0.5])
    const [x, y, z] = mesh.positions.slice(middle * 3, middle * 3 + 3)
    assert.ok(Math.abs(x!) < 1e-9 && Math.abs(y!) < 1e-9 && Math.abs(z! - 10) < 1e-9)
    // East edge: +X for 180°, behind (−Z) for 360°.
    const east = 2 * 9 + 8
    const [ex, , ez] = mesh.positions.slice(east * 3, east * 3 + 3)
    if (projection === '180') assert.ok(Math.abs(ex! - 10) < 1e-9 && Math.abs(ez!) < 1e-9)
    else assert.ok(Math.abs(ex!) < 1e-9 && Math.abs(ez! + 10) < 1e-9)
  }
  assert.equal(yawOf(0, 1), 0)
  assert.ok(Math.abs(yawOf(1, 0) - Math.PI / 2) < 1e-12)
})

test('titles only ever hint a flat-screen 3D layout, never 180° or 360°', () => {
  assert.equal(layoutFromTitle('Avatar.2009.1080p.Half-SBS.mkv'), 'sbs')
  assert.equal(layoutFromTitle('Gravity (2013) 3D H-SBS'), 'sbs')
  assert.equal(layoutFromTitle('Hugo.2011.3D.HOU.1080p'), 'tb')
  assert.equal(layoutFromTitle('Dredd 3D Half-OU'), 'tb')
  assert.equal(layoutFromTitle('Prometheus.3D.SBS.mkv'), 'sbs')
  assert.equal(layoutFromTitle('Ou Est Le Chat'), undefined)
  assert.equal(layoutFromTitle('Tab Hunter Confidential'), undefined)
  assert.equal(layoutFromTitle('Ocean VR 180 3D'), undefined)
  assert.deepEqual(chooseMode(undefined, undefined, 'Movie Half-SBS'), { mode: { layout: 'sbs', projection: 'screen', swap: false }, source: 'title' })
  const file = { layout: 'tb', projection: '360', swap: false } as const
  assert.deepEqual(chooseMode(undefined, file, 'Movie Half-SBS'), { mode: file, source: 'file' })
  const saved = { layout: 'mono', projection: 'screen', swap: false } as const
  assert.deepEqual(chooseMode(saved, file, ''), { mode: saved, source: 'saved' })
  assert.deepEqual(chooseMode(undefined, undefined, 'Holiday'), { mode: FLAT_VIDEO, source: 'none' })
})

test('picks are remembered on the device, bounded, and survive bad data', () => {
  const store = new Map<string, string>()
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) } }
  const choices = new StereoChoices(storage, 'k', 3)
  choices.set('a', { layout: 'sbs', projection: '180', swap: true })
  choices.set('b', FLAT_VIDEO)
  assert.deepEqual(new StereoChoices(storage, 'k').get('a'), { layout: 'sbs', projection: '180', swap: true })
  assert.deepEqual(new StereoChoices(storage, 'k').get('b'), FLAT_VIDEO)
  choices.set('c', FLAT_VIDEO); choices.set('d', FLAT_VIDEO)
  assert.equal(new StereoChoices(storage, 'k').get('a'), undefined)
  choices.set('d', undefined)
  assert.equal(new StereoChoices(storage, 'k').get('d'), undefined)
  store.set('k', '[["x","nonsense"],["y","tb:swap"],7]')
  const reloaded = new StereoChoices(storage, 'k')
  assert.equal(reloaded.get('x'), undefined)
  assert.deepEqual(reloaded.get('y'), { layout: 'tb', projection: 'screen', swap: true })
  store.set('k', '{broken')
  assert.equal(new StereoChoices(storage, 'k').get('y'), undefined)
})

// ---- file metadata ----

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const box = (type: string, ...body: number[][]) => {
  const payload = body.flat()
  return [...be32(8 + payload.length), ...[...type].map(c => c.charCodeAt(0)), ...payload]
}
const fullBox = (type: string, ...body: number[][]) => box(type, [0, 0, 0, 0], ...body)
const reader = (bytes: number[]) => { const data = Uint8Array.from(bytes); return async (start: number, length: number) => data.subarray(start, start + length) }
const avc1 = (...children: number[][]) => box('avc1', new Array(78).fill(0), ...children)
const moovWith = (...entry: number[][]) => box('moov', box('trak', box('mdia', box('minf', box('stbl', fullBox('stsd', be32(1), avc1(...entry)))))))

test('MP4 Spherical Video V2 tags are read from the movie header', async () => {
  const ftyp = box('ftyp', [...'isom'].map(c => c.charCodeAt(0)), be32(0))
  const mdat = box('mdat', new Array(64).fill(7))
  const sbs = moovWith(fullBox('st3d', [2]))
  assert.deepEqual(await probeStereo(reader([...ftyp, ...mdat, ...sbs])), { found: { layout: 'sbs', projection: 'screen', swap: false, source: 'mp4' } })
  const equi180 = fullBox('equi', be32(0), be32(0), be32(0x3fffffff), be32(0x3fffffff))
  const vr180 = moovWith(fullBox('st3d', [2]), box('sv3d', box('proj', fullBox('prhd', be32(0), be32(0), be32(0)), equi180)))
  assert.deepEqual(await probeStereo(reader([...ftyp, ...vr180, ...mdat])), { found: { layout: 'sbs', projection: '180', swap: false, source: 'mp4' } })
  const mono360 = moovWith(box('sv3d', box('proj', fullBox('equi', be32(0), be32(0), be32(0), be32(0)))))
  assert.deepEqual(await probeStereo(reader([...ftyp, ...mono360])), { found: { layout: 'mono', projection: '360', swap: false, source: 'mp4' } })
  const tb360 = moovWith(fullBox('st3d', [1]), box('sv3d', box('proj', fullBox('equi', be32(0), be32(0), be32(0), be32(0)))))
  assert.deepEqual(scanMoov(Uint8Array.from(tb360.slice(8))), { found: { layout: 'tb', projection: '360', swap: false, source: 'mp4' } })
  const cube = moovWith(box('sv3d', box('proj', fullBox('cbmp', be32(0), be32(0)))))
  assert.ok('unsupported' in (await probeStereo(reader([...ftyp, ...cube]))))
  const spatial = moovWith(box('vexu', box('eyes', [])))
  assert.ok('unsupported' in (await probeStereo(reader([...ftyp, ...spatial]))))
  assert.deepEqual(await probeStereo(reader([...ftyp, ...moovWith(), ...mdat])), { none: true })
})

test('Google V1 spherical XML is understood', async () => {
  const uuid = [0xff, 0xcc, 0x82, 0x63, 0xf8, 0x55, 0x4a, 0x93, 0x88, 0x14, 0x58, 0x7a, 0x02, 0x52, 0x1f, 0xdd]
  const xml = '<rdf:SphericalVideo><GSpherical:Spherical>true</GSpherical:Spherical><GSpherical:StereoMode>top-bottom</GSpherical:StereoMode>' +
    '<GSpherical:CroppedAreaImageWidthPixels>1920</GSpherical:CroppedAreaImageWidthPixels><GSpherical:FullPanoWidthPixels>3840</GSpherical:FullPanoWidthPixels></rdf:SphericalVideo>'
  const moov = box('moov', box('trak', box('uuid', uuid, [...new TextEncoder().encode(xml)])))
  assert.deepEqual(await probeStereo(reader([...box('ftyp', be32(0)), ...moov])), { found: { layout: 'tb', projection: '180', swap: false, source: 'mp4-v1' } })
})

// Minimal EBML writer: id bytes, one-byte-or-longer size, payload.
const size = (n: number) => n < 127 ? [0x80 | n] : [0x40 | (n >> 8), n & 255]
const ebml = (id: number[], ...body: number[][]) => { const payload = body.flat(); return [...id, ...size(payload.length), ...payload] }
const mkv = (...video: number[][]) => [
  ...ebml([0x1a, 0x45, 0xdf, 0xa3], ebml([0x42, 0x82], [...'matroska'].map(c => c.charCodeAt(0)))),
  ...ebml([0x18, 0x53, 0x80, 0x67], ebml([0x15, 0x49, 0xa9, 0x66], ebml([0x2a, 0xd7, 0xb1], [0x0f, 0x42, 0x40])),
    ebml([0x16, 0x54, 0xae, 0x6b],
      ebml([0xae], ebml([0x83], [2])), // an audio track first
      ebml([0xae], ebml([0x83], [1]), ebml([0xe0], ebml([0xb0], [0x07, 0x80]), ...video))),
    ebml([0x1f, 0x43, 0xb6, 0x75], new Array(20).fill(0))),
]

test('Matroska and WebM StereoMode and Projection are read from the tracks', async () => {
  const read = async (...video: number[][]) => probeStereo(reader(mkv(...video)))
  assert.deepEqual(await read(ebml([0x53, 0xb8], [1])), { found: { layout: 'sbs', projection: 'screen', swap: false, source: 'matroska' } })
  assert.deepEqual(await read(ebml([0x53, 0xb8], [11])), { found: { layout: 'sbs', projection: 'screen', swap: true, source: 'matroska' } })
  assert.deepEqual(await read(ebml([0x53, 0xb8], [3])), { found: { layout: 'tb', projection: 'screen', swap: false, source: 'matroska' } })
  assert.deepEqual(await read(ebml([0x53, 0xb8], [2])), { found: { layout: 'tb', projection: 'screen', swap: true, source: 'matroska' } })
  const equi = (left: number, right: number) => ebml([0x76, 0x70], ebml([0x76, 0x71], [1]), ebml([0x76, 0x72], [0, 0, 0, 0], be32(0), be32(0), be32(left), be32(right)))
  assert.deepEqual(await read(ebml([0x53, 0xb8], [1]), equi(0x3fffffff, 0x3fffffff)), { found: { layout: 'sbs', projection: '180', swap: false, source: 'matroska' } })
  assert.deepEqual(await read(equi(0, 0)), { found: { layout: 'mono', projection: '360', swap: false, source: 'matroska' } })
  assert.ok('unsupported' in await read(ebml([0x53, 0xb8], [10])))
  assert.ok('unsupported' in await read(ebml([0x76, 0x70], ebml([0x76, 0x71], [2]))))
  assert.deepEqual(await read(), { none: true })
  assert.deepEqual(matroskaTracks(new Uint8Array(), { id: 0, size: 0, data: 0, end: 0 }), { none: true })
})

test('unknown or truncated files are reported as having no 3D info', async () => {
  assert.deepEqual(await probeStereo(reader([])), { none: true })
  assert.deepEqual(await probeStereo(reader([1, 2, 3, 4, 5, 6, 7, 8, 9])), { none: true })
  assert.deepEqual(await probeStereo(reader([0x1a, 0x45, 0xdf, 0xa3, 0x00])), { none: true })
  assert.deepEqual(await probeStereo(reader([...be32(4), ...[...'ftyp'].map(c => c.charCodeAt(0))])), { none: true })
})


test('only stationary side-by-side content offers a stereo mirror', () => {
  assert.equal(canMirrorStereo(undefined), false)
  for (const layout of ['mono', 'sbs', 'tb'] as const) for (const projection of ['screen', '180', '360'] as const)
    for (const swap of [false, true])
      assert.equal(canMirrorStereo({ layout, projection, swap }), layout === 'sbs' && projection === 'screen')
})
