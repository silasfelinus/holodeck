// What the streets of Slime City are drawn on: twelve inked tiles, one for each of
// LOOKS in packages/superfamous/plan.ts, as one texture with a layer for each. They
// come with the city's set from Kind Robots; until then, or without it, a small
// plain sheet made here stands in, with windows where windows go.
import { Constants, RawTexture2DArray, Texture } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { LOOKS } from '../../../packages/superfamous/plan.ts'

const LAYERS = LOOKS.length
function arrayOf(scene: Scene, name: string, all: Uint8Array, size: number, layers = LAYERS) {
  const texture = new RawTexture2DArray(all, size, size, layers, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
  texture.name = name
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE
  texture.anisotropicFilteringLevel = 4
  return texture
}
/** Nothing drawn yet: an even grey, for a place whose sheet is on its way. */
export function blankTiles(scene: Scene, name: string, layers: number) { const all = new Uint8Array(4 * 4 * 4 * layers); for (let i = 0; i < all.length; i += 4) all.set([220, 0, 128, 255], i); return arrayOf(scene, name, all, 4, layers) }
/** Red is the drawing, green what is glass or muck, blue the pen strokes: here no ink, square panes and an even grey. */
export function plainTiles(scene: Scene) {
  const size = 32, all = new Uint8Array(size * size * 4 * LAYERS)
  LOOKS.forEach((look, layer) => {
    const panes = look === 'flats' ? 2 : look === 'glass' || look === 'deco' ? 4 : 0
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * panes % 1, v = y / size * 2 % 1, pane = panes > 0 && u > 0.22 && u < 0.8 && v > 0.25 && v < 0.85
      all.set([225, pane ? 255 : 0, 128, 255], (layer * size * size + y * size + x) * 4)
    }
  })
  return arrayOf(scene, 'city-plain-tiles', all, size)
}
/** The drawn sheet: a strip of square tiles, one under another. A layer a frame. Other places hand over sheets of their own. */
export async function drawnTiles(scene: Scene, data: ArrayBuffer, name = 'city-tiles', LAYERS = LOOKS.length) {
  const strip = await createImageBitmap(new Blob([data], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), size = strip.width
  try {
    if (strip.height !== size * LAYERS) throw Error('Another sheet of tiles')
    const canvas = new OffscreenCanvas(size, size), context = canvas.getContext('2d', { willReadFrequently: true })!, all = new Uint8Array(size * size * 4 * LAYERS)
    for (let i = 0; i < LAYERS; i++) {
      context.drawImage(strip, 0, i * size, size, size, 0, 0, size, size)
      all.set(context.getImageData(0, 0, size, size).data, i * size * size * 4)
      await new Promise(done => setTimeout(done))
    }
    return arrayOf(scene, name, all, size, LAYERS)
  } finally { strip.close() }
}
