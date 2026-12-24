// A gallery picture as plain bytes (t-032): the picture at its screen's size
// and its smaller copies, so that hanging it is nothing but copying, and can be
// done a piece at a time. Pure: the client makes them off the page's own
// thread (picture.worker.ts) and hands the pieces to the graphics chip
// (galleryScreenSheets.ts).

/** Smaller copies kept of each picture, so that far screens do not shimmer. */
const LEVELS = 5
export function levelCount(width: number, height: number) { return Math.min(LEVELS, Math.floor(Math.log2(Math.max(width, height)))) }
export function levelSize(width: number, height: number, level: number): [width: number, height: number] { return [Math.max(1, width >> level), Math.max(1, height >> level)] }

/** Where a picture goes on a screen: whole, as large as fits, in the middle. */
export function containRect(w: number, h: number, W: number, H: number) {
  const s = Math.min(W / w, H / h)
  return { x: (W - w * s) / 2, y: (H - h * s) / 2, width: w * s, height: h * s }
}

/** Four bytes a pixel, the lowest row first, one list a level: the picture itself, then each half as wide as the one before. */
export type Picture = { width: number; height: number; levels: Uint8Array[] }

/** The next smaller copy: every pixel the mean of the four it stands for. */
function halved(from: Uint8Array, width: number, height: number): Uint8Array {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), to = new Uint8Array(w * h * 4), right = width > 1 ? 4 : 0, up = height > 1 ? width * 4 : 0
  for (let y = 0, out = 0; y < h; y++) for (let x = 0, at = y * 2 * width * 4; x < w; x++, at += 8) for (let c = 0; c < 4; c++, out++) {
    to[out] = (from[at + c]! + from[at + right + c]! + from[at + up + c]! + from[at + up + right + c]! + 2) >> 2
  }
  return to
}
export function pictureLevels(pixels: Uint8Array, width: number, height: number): Picture {
  if (pixels.length !== width * height * 4) throw Error('Invalid picture size')
  const levels = [pixels]
  for (let l = 1; l <= levelCount(width, height); l++) levels.push(halved(levels[l - 1]!, ...levelSize(width, height, l - 1)))
  return { width, height, levels }
}

/** Some whole rows of one level. */
export type PicturePart = { level: number; row: number; rows: number; bytes: number }
/** What to hand over next, at most about so many bytes and at least one row; undefined when all of it is there. */
export function nextPart(width: number, height: number, after: PicturePart | undefined, bytes: number): PicturePart | undefined {
  let level = after?.level ?? 0, row = after ? after.row + after.rows : 0
  if (row >= levelSize(width, height, level)[1]) { level++; row = 0 }
  if (level > levelCount(width, height)) return undefined
  const [w, h] = levelSize(width, height, level), rows = Math.min(h - row, Math.max(1, Math.floor(bytes / (w * 4))))
  return { level, row, rows, bytes: rows * w * 4 }
}
