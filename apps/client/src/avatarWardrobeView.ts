import { AVATAR_COLORS, AVATAR_PRESETS, type AvatarWardrobe } from './avatarWardrobe'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance'

/** A private, illustrated preview of the same four colors rendered on the room avatar. */
export function drawAvatarWardrobe(ctx: CanvasRenderingContext2D, appearance: PlayerAppearance, x: number, y: number, side: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(side / 200, side / 200)
  const fill = (color: string, path: () => void) => {
    ctx.beginPath(); ctx.fillStyle = color; path(); ctx.fill()
  }
  fill('#172b32', () => ctx.roundRect(0, 0, 200, 200, 24))
  fill('#21424a', () => ctx.ellipse(100, 104, 69, 78, 0, 0, Math.PI * 2))
  fill('#101e26', () => ctx.ellipse(100, 174, 51, 10, 0, 0, Math.PI * 2))
  fill(appearance.outfit, () => ctx.roundRect(56, 103, 88, 66, [16, 16, 8, 8]))
  fill(appearance.outfit, () => { ctx.ellipse(49, 122, 15, 16, -0.4, 0, Math.PI * 2); ctx.ellipse(151, 122, 15, 16, 0.4, 0, Math.PI * 2) })
  fill(appearance.skin, () => ctx.roundRect(89, 91, 22, 23, 7))
  fill(appearance.hair, () => ctx.roundRect(61, 33, 78, 62, [32, 32, 20, 20]))
  fill(appearance.skin, () => ctx.roundRect(68, 49, 64, 53, [19, 18, 26, 26]))
  fill(appearance.hair, () => { ctx.ellipse(94, 48, 29, 12, -0.23, 0, Math.PI * 2); ctx.ellipse(123, 52, 10, 13, -0.25, 0, Math.PI * 2) })
  for (const eye of [88, 113]) fill('#17252e', () => ctx.arc(eye, 70, 3, 0, Math.PI * 2))
  fill(appearance.gloves, () => { ctx.roundRect(34, 125, 25, 33, 10); ctx.roundRect(141, 125, 25, 33, 10) })
  fill('#eadc9c', () => ctx.roundRect(110, 121, 14, 5, 2))
  ctx.restore()
}

export function wireAvatarWardrobe(wardrobe: AvatarWardrobe) {
  const button = <T extends HTMLElement>(id: string) => document.getElementById('wardrobe-' + id) as T
  const dialog = button<HTMLDialogElement>('dialog')
  const trigger = button<HTMLButtonElement>('open')
  const preview = button<HTMLCanvasElement>('preview')
  const presets = button('presets')
  const controls = AVATAR_COLORS.map(channel => ({ channel, node: button<HTMLInputElement>(channel) }))
  const actions = {
    load: button<HTMLButtonElement>('load'), save: button<HTMLButtonElement>('save'), cancel: button<HTMLButtonElement>('cancel'),
  }
  const presetButtons = AVATAR_PRESETS.map((preset, index) => {
    const tile = document.createElement('button')
    tile.type = 'button'
    const miniature = document.createElement('canvas')
    miniature.width = miniature.height = 84
    miniature.setAttribute('aria-hidden', 'true')
    const ctx = miniature.getContext('2d')
    if (ctx) drawAvatarWardrobe(ctx, preset.appearance, 0, 0, 84)
    tile.append(miniature, document.createTextNode(preset.name))
    tile.addEventListener('click', () => wardrobe.choose(index))
    presets.append(tile)
    return tile
  })
  function render() {
    const view = wardrobe.current()
    const scope = view.mode === 'account' ? 'Kind Robots account' : view.mode === 'browser' ? 'This browser only' : 'Connecting…'
    button('scope').textContent = scope
    button('status').textContent = view.status
    const ctx = preview.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, preview.width, preview.height)
      if (view.appearance) drawAvatarWardrobe(ctx, view.appearance, 0, 0, preview.width)
    }
    for (const { channel, node } of controls) {
      node.disabled = !view.ready
      if (view.appearance) node.value = view.appearance[channel]
    }
    presetButtons.forEach((tile, index) => {
      tile.disabled = !view.ready
      tile.setAttribute('aria-pressed', String(!!view.appearance &&
        AVATAR_COLORS.every(channel => view.appearance![channel] === AVATAR_PRESETS[index]!.appearance[channel])))
    })
    actions.load.disabled = view.busy
    actions.save.disabled = !view.canSave
    actions.cancel.disabled = !view.canCancel
    actions.save.textContent = view.mode === 'account' ? 'Save to account' : 'Save in this browser'
  }
  trigger.addEventListener('click', () => { if (!dialog.open) { dialog.showModal(); wardrobe.open(); render() } })
  button('close').addEventListener('click', () => dialog.close())
  for (const { channel, node } of controls) node.addEventListener('input', () => wardrobe.color(channel, node.value))
  for (const [action, node] of Object.entries(actions)) node.addEventListener('click', () => wardrobe.activate(`avatar-${action as keyof typeof actions}`))
  wardrobe.listen(() => { if (dialog.open) render() })
}
