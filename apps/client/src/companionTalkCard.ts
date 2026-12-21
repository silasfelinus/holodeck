// The talk card that stands beside the sisters in the hall: one plane and
// one texture, redrawn only when what it shows changes, so the room keeps
// its frame rate on a Quest 2. Pointing at the card (or at a sister) and
// pulling the trigger presses what is under the pointer.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Node, PickingInfo, Scene } from '@babylonjs/core'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS } from './companionCast.ts'
import { TALK_CARD, talkActionAt, talkButtons } from './companionTalk.ts'
import type { TalkAction, TalkView } from './companionTalk.ts'

export const TALK_CARD_SPOT: [number, number, number] = [COMPANION_SPOTS.sabrina[0] + 1.2, 1.35, COMPANION_SPOTS.sabrina[2] + .6]
const SIZE = { width: 1.2, height: .75 }
const ACCENT: Record<CompanionSlug, string> = { serendipity: '#8b5cf6', sabrina: '#e0457b' }

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word
      if (ctx.measureText(next).width > width && line) { lines.push(line); line = word }
      else line = next
    }
    lines.push(line)
  }
  return lines
}

/** The sister whose figure a pick landed on, if any. */
export function pickedSister(mesh: AbstractMesh | null | undefined): CompanionSlug | null {
  let node: Node | null | undefined = mesh
  while (node) {
    const found = /^companion-(serendipity|sabrina)$/.exec(node.name)
    if (found) return found[1] as CompanionSlug
    node = node.parent
  }
  return null
}

export function createCompanionTalkCard(scene: Scene, press: (action: TalkAction) => void) {
  const texture = new DynamicTexture('companion-talk-card', { width: TALK_CARD.width, height: TALK_CARD.height }, scene, true)
  const material = new StandardMaterial('companion-talk-card', scene)
  material.diffuseTexture = texture
  material.emissiveColor = new Color3(1, 1, 1)
  material.disableLighting = true
  material.backFaceCulling = false
  const plane = MeshBuilder.CreatePlane('companion-talk-card', SIZE, scene)
  plane.position.copyFromFloats(...TALK_CARD_SPOT)
  plane.billboardMode = Mesh.BILLBOARDMODE_Y
  plane.material = material
  plane.isPickable = true
  plane.checkCollisions = false
  let shown: TalkView | null = null

  function draw(view: TalkView) {
    shown = view
    const ctx = texture.getContext() as CanvasRenderingContext2D
    const { width, height } = TALK_CARD
    const accent = ACCENT[view.slug]
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = accent; ctx.fillRect(0, 0, width, 8)
    const button = (x: number, y: number, w: number, h: number, label: string, on: boolean, size = 40) => {
      ctx.fillStyle = on ? accent : '#1c2440'; ctx.fillRect(x, y, w, h)
      ctx.strokeStyle = on ? '#ffffff' : '#3a4670'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3)
      ctx.fillStyle = '#f4f7fb'; ctx.font = 'bold ' + size + 'px sans-serif'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + w / 2, y + h / 2 + 2, w - 16)
    }
    const listening = view.phase === 'listening' || view.phase === 'hearing'
    for (const b of talkButtons(view)) {
      if (b.action === 'serendipity' || b.action === 'sabrina') button(b.x, b.y, b.w, b.h, COMPANION_NAMES[b.action].split(' ')[0]!, b.action === view.slug, 36)
      else if (b.action === 'talk') button(b.x, b.y, b.w, b.h, listening ? 'Send' : view.phase === 'speaking' ? 'Talk again' : 'Talk', listening, 48)
      else if (b.action === 'send') button(b.x, b.y, b.w, b.h, b.label, !!view.draft.trim(), 36)
      else button(b.x, b.y, b.w, b.h, b.label, false, b.action.startsWith('key:') ? 40 : 34)
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
    if (view.typing) {
      ctx.fillStyle = '#141b33'; ctx.fillRect(12, 98, width - 24, 76)
      ctx.fillStyle = '#f4f7fb'; ctx.font = '34px sans-serif'
      const draft = view.draft || 'Type a message'
      ctx.globalAlpha = view.draft ? 1 : .55
      let shownDraft = draft
      while (ctx.measureText(shownDraft + '|').width > width - 60 && shownDraft.length > 1) shownDraft = shownDraft.slice(1)
      ctx.fillText(shownDraft + (view.draft ? '|' : ''), 30, 148)
      ctx.globalAlpha = 1
    } else {
      ctx.fillStyle = '#c9d3ee'; ctx.font = '28px sans-serif'
      ctx.fillText(view.status, 28, 124, width - 56)
      ctx.font = '30px sans-serif'
      const rows: { text: string; you: boolean }[] = []
      for (const line of view.lines) {
        const who = line.who === 'you' ? 'You: ' : COMPANION_NAMES[line.who].split(' ')[0] + ': '
        for (const [i, text] of wrap(ctx, who + line.text, width - 70).entries()) rows.push({ text: i ? '   ' + text : text, you: line.who === 'you' })
      }
      const visible = rows.slice(-9)
      visible.forEach((row, i) => {
        ctx.fillStyle = row.you ? '#9fb2e0' : '#ffffff'
        ctx.fillText(row.text, 32, 172 + i * 38, width - 64)
      })
      if (!rows.length) {
        ctx.fillStyle = '#7f8db8'
        ctx.fillText(view.signedIn ? 'Say hello, ask about your day, or start a story.' : 'Sign in from the menu to talk with the sisters.', 32, 190, width - 64)
      }
    }
    texture.update(true)
  }

  return {
    draw,
    /** True when the pick pressed something on the card or chose a sister. */
    pick(hit: PickingInfo | null | undefined, from?: Vector3, reach = Infinity): boolean {
      if (!hit?.hit || !hit.pickedMesh || !shown) return false
      if (from && hit.pickedPoint && Vector3.Distance(from, hit.pickedPoint) > reach) return false
      if (hit.pickedMesh === plane) {
        const uv = hit.getTextureCoordinates()
        if (!uv) return true
        const action = talkActionAt(shown, uv.x * TALK_CARD.width, (1 - uv.y) * TALK_CARD.height)
        if (action) press(action)
        return true
      }
      const sister = pickedSister(hit.pickedMesh)
      if (!sister || !shown.sisters.includes(sister)) return false
      if (sister !== shown.slug) press(sister)
      press('talk')
      return true
    },
    dispose() { plane.dispose(); material.dispose(); texture.dispose() },
  }
}
