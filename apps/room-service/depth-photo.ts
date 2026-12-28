// A converter is injected only by a host with explicit GPU admission.
// It receives a bounded already-authorized image, never a path or URL,
// and must cancel on the signal before releasing its GPU slot.
export type DepthPhotoConverter = (image: Buffer, signal: AbortSignal) => Promise<Buffer>
export const MAX_DEPTH_PHOTO_SOURCE = 12 * 1024 * 1024
export const MAX_DEPTH_PHOTO_RESULT = 3 * 1024 * 1024
export const DEPTH_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const signature = Buffer.from('89504e470d0a1a0a', 'hex')

export function validDepthPhoto(data: Buffer) {
  if (!Buffer.isBuffer(data) || data.length < 45 || data.length > MAX_DEPTH_PHOTO_RESULT ||
      !data.subarray(0, 8).equals(signature) || data.readUInt32BE(8) !== 13 ||
      data.toString('ascii', 12, 16) !== 'IHDR') return false
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20)
  return w > 0 && w <= 1280 && w % 2 === 0 && h > 0 && h <= 640 &&
    data.toString('ascii', data.length - 8, data.length - 4) === 'IEND'
}
