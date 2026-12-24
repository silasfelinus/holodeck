// The faces on the tablet's Messages tab: the picture Kind Robots names for somebody,
// through this page's own proxy, two at a time and only for those on show. The sisters
// have no picture there; theirs is drawn from the look they wear in the hall.
import { drawAvatarGeometry } from './avatarGeometryPreview.ts'
import type { MessagePartner } from '../../../packages/scene-protocol/messages.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

const SIDE = 96, MOST = 160, MAX_BYTES = 6 * 1024 * 1024
export class MessageFaces {
  private readonly held = new Map<string, ImageBitmap | null>()
  private readonly line: string[] = []
  private busy = 0
  private readonly sisters = new Map<CompanionSlug, { key: string; face: HTMLCanvasElement }>()
  private readonly look: (sister: CompanionSlug) => PlayerAppearance
  /** Counts up as pictures come. */
  revision = 0
  constructor(look: (sister: CompanionSlug) => PlayerAppearance) { this.look = look }
  readonly get = (partner: MessagePartner) => partner.companion ? this.sister(partner.companion) : partner.picture ? this.held.get(partner.picture) ?? null : null
  private sister(slug: CompanionSlug) {
    const look = this.look(slug), key = JSON.stringify(look), known = this.sisters.get(slug)
    if (known?.key === key) return known.face
    const face = document.createElement('canvas')
    face.width = face.height = SIDE
    drawAvatarGeometry(face.getContext('2d')!, slug, look, 0.12, SIDE, true)
    this.sisters.set(slug, { key, face })
    return face
  }
  want(partners: readonly MessagePartner[]) {
    for (const { picture, companion } of partners) if (picture && !companion && !this.held.has(picture) && this.held.size < MOST) { this.held.set(picture, null); this.line.push(picture) }
    while (this.busy < 2 && this.line.length) void this.load(this.line.shift()!)
  }
  private async load(path: string) {
    this.busy++
    try {
      const res = await fetch('/kr-face' + path, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
      if (!res.ok || !/^image\/(webp|png|jpeg)/.test(res.headers.get('Content-Type') ?? '')) throw Error('No picture')
      const blob = await res.blob()
      if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a face')
      this.held.set(path, await createImageBitmap(blob, { resizeWidth: SIDE, resizeQuality: 'high' })); this.revision++
    } catch { /* the first letter of the name stands in */ } finally { this.busy--; this.want([]) }
  }
  dispose() { this.line.length = 0; for (const picture of this.held.values()) picture?.close(); this.held.clear() }
}
