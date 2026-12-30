import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import { DEFAULT_STARTER_PIECES, STARTER_COSTUME, type StarterSlot } from '../../../packages/scene-protocol/starter-costume.ts'
import { drawAvatarGeometry } from './avatarGeometryPreview.ts'
import { AVATAR_COLORS, HEAD_LABELS, SHAPE_LABELS, styleName, subjectName, type AvatarWardrobe } from './avatarWardrobe'
import { MAKEUPS, SHAPE_LIMIT, SHAPE_SLIDERS, SKIN_EXTRAS } from '../../../packages/scene-protocol/makeover.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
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
  const pieces = appearance.pieces ?? DEFAULT_STARTER_PIECES
  if (pieces.headwear === 'beret') fill(appearance.outfit, () => ctx.ellipse(95, 34, 45, 13, -.12, 0, Math.PI * 2))
  if (pieces.headwear === 'top-hat') {
    fill(appearance.outfit, () => ctx.roundRect(70, 11, 60, 27, 4))
    fill(appearance.outfit, () => ctx.ellipse(100, 39, 49, 6, 0, 0, Math.PI * 2))
  }
  ctx.restore()
}

/** Pictures of the sisters' own models, and word when one has changed. */
type Sitters = {
  portrait(slug: CompanionSlug, yaw: number, close: boolean, side: number): Promise<ImageData | null>
  listen(listener: (slug: CompanionSlug) => void): void
}
export function wireAvatarWardrobe(wardrobe: AvatarWardrobe, sitters?: Sitters) {
  const button = <T extends HTMLElement>(id: string) => document.getElementById('wardrobe-' + id) as T
  const dialog = button<HTMLDialogElement>('dialog')
  const trigger = button<HTMLButtonElement>('open')
  const preview = button<HTMLCanvasElement>('preview')
  const presets = button('presets')
  const rotate = button<HTMLButtonElement>('rotate')
  let yaw = 0.18
  let faceOnly = false
  const zoom = button<HTMLButtonElement>('zoom')
  let previewKey = ''
  const controls = AVATAR_COLORS.map(channel => ({ channel, node: button<HTMLInputElement>(channel) }))
  const actions = {
    load: button<HTMLButtonElement>('load'), save: button<HTMLButtonElement>('save'), cancel: button<HTMLButtonElement>('cancel'),
  }
  const reset = button<HTMLButtonElement>('reset')
  const subjects = button('subjects')
  const versions = document.createElement('div')
  const switchVersion = document.createElement('button')
  switchVersion.type = 'button'
  switchVersion.onclick = () => wardrobe.activate('avatar-preview')
  const picker = document.createElement('input')
  picker.type = 'file'; picker.accept = '.glb,model/gltf-binary'
  picker.setAttribute('aria-label', 'Import private Meshy preview GLB')
  const notice = document.createElement('p')
  notice.setAttribute('role', 'status')
  const help = 'Local Meshy preview: fixed hair and outfit, no lip-sync. Wardrobe edits and saves still apply to the original.'
  notice.textContent = help
  versions.append(picker, switchVersion, notice)
  subjects.after(versions)
  picker.onchange = async () => {
    const version = wardrobe.previewState(), file = picker.files?.[0]
    picker.value = ''
    if (!version || !file) return
    const asset = version.slug === 'sabrina'
      ? [7090940, 'c665be72517d11f2f0cbaf7ed3a1c6abdbe892eb6677da42d3ccf3af011a42bd'] as const
      : [6639460, 'cbb81d97390746859418ebd64955fe4fa6cc663dd5dc444455bab5c6c78c90fe'] as const
    try {
      if (file.size !== asset[0]) throw Error()
      const bytes = await file.arrayBuffer()
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        byte => byte.toString(16).padStart(2, '0')).join('')
      const now = wardrobe.previewState()
      if (now?.slug !== version.slug || now.revision !== version.revision) return
      if (hash !== asset[1] || !await wardrobe.selectPreview(true, bytes)) throw Error()
      notice.textContent = help
    } catch { notice.textContent = 'Choose the matching GLB from the private sister preview ZIP. The current model is unchanged.' }
  }
  const pieces = button('pieces')
  const pieceButtons = (Object.keys(STARTER_COSTUME) as StarterSlot[]).map(slot => {
    const tile = document.createElement('button'); tile.type = 'button'
    tile.addEventListener('click', () => wardrobe.cyclePiece(slot)); pieces.append(tile)
    return { slot, tile }
  })
  const headControls = (Object.keys(HEAD_FEATURES) as HeadSlot[]).map(slot => {
    const label = document.createElement('label')
    label.textContent = HEAD_LABELS[slot] + ' '
    const select = document.createElement('select')
    select.id = 'head-' + slot
    for (const value of HEAD_FEATURES[slot]) {
      const option = document.createElement('option'); option.value = value; option.textContent = styleName(value)
      select.add(option)
    }
    label.append(select); button('head').append(label)
    select.addEventListener('change', () => { faceOnly = true; wardrobe.setHead(slot, select.value) })
    return { slot, select }
  })
  const makeover = button('makeover'), skinLabel = button('skin-label')
  const field = (text: string, node: HTMLElement) => {
    const label = document.createElement('label')
    label.append(text + ' ', node); makeover.append(label)
    return label.firstChild as Text
  }
  const shapeControls = SHAPE_SLIDERS.map(slider => {
    const node = document.createElement('input')
    node.type = 'range'; node.min = String(-SHAPE_LIMIT); node.max = String(SHAPE_LIMIT); node.step = '1'; node.id = 'shape-' + slider
    node.addEventListener('input', () => wardrobe.setShape(slider, Number(node.value)))
    return { slider, node, text: field(SHAPE_LABELS[slider], node) }
  })
  const makeup = document.createElement('select')
  makeup.id = 'makeup'
  for (const name of MAKEUPS) makeup.add(new Option(name, name))
  makeup.addEventListener('change', () => { faceOnly = true; wardrobe.setMakeup(makeup.value) })
  field('Makeup', makeup)
  const extraControls = SKIN_EXTRAS.map(extra => {
    const node = document.createElement('input')
    node.type = 'checkbox'; node.id = 'extra-' + extra
    node.addEventListener('change', () => wardrobe.setExtra(extra, node.checked))
    field(extra[0]!.toUpperCase() + extra.slice(1), node)
    return { extra, node }
  })
  // One picture of her at a time; whatever changed meanwhile is drawn next.
  let posing = false, again = false, pictured = ''
  async function pose() {
    if (posing) { again = true; return }
    posing = true
    do {
      again = false
      const view = wardrobe.current(), ctx = preview.getContext('2d')
      if (!dialog.open || view.subject === 'me' || !view.appearance || !ctx) break
      const slug = view.subject, picture = await sitters?.portrait(slug, yaw, faceOnly, preview.width).catch(() => null) ?? null
      const now = wardrobe.current()
      if (now.subject !== slug || !now.appearance) continue
      if (picture) ctx.putImageData(picture, 0, 0)
      else { ctx.clearRect(0, 0, preview.width, preview.height); drawAvatarGeometry(ctx, slug, now.appearance, yaw, preview.width, faceOnly) }
    } while (again)
    posing = false
  }
  sitters?.listen(slug => { if (wardrobe.current().subject === slug) void pose() })
  let presetSubject = ''
  let presetButtons: HTMLButtonElement[] = []
  // Each subject (you or a sister) has her own row of starting looks.
  function buildPresets() {
    const view = wardrobe.current()
    if (presetSubject === view.subject) return
    presetSubject = view.subject
    presets.replaceChildren()
    presetButtons = wardrobe.presets().map((preset, index) => {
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
  }
  function buildSubjects() {
    const list = wardrobe.subjects(), view = wardrobe.current()
    subjects.hidden = list.length < 2
    if (subjects.dataset.subjects !== list.join(',')) {
      subjects.dataset.subjects = list.join(',')
      subjects.replaceChildren(...list.map(subject => {
        const tab = document.createElement('button')
        tab.type = 'button'
        tab.dataset.subject = subject
        tab.textContent = subjectName(subject)
        tab.addEventListener('click', () => wardrobe.setSubject(subject))
        return tab
      }))
    }
    for (const tab of subjects.querySelectorAll<HTMLButtonElement>('button'))
      tab.setAttribute('aria-pressed', String(tab.dataset.subject === view.subject))
  }
  function render() {
    buildSubjects()
    buildPresets()
    const view = wardrobe.current()
    const version = wardrobe.previewState()
    versions.hidden = !version
    switchVersion.disabled = !version?.available
    switchVersion.textContent = version?.active ? 'Use original model' : 'Use Meshy preview'
    switchVersion.setAttribute('aria-pressed', String(!!version?.active))
    // A sister's own model has her own clothes, face and skin; hair, body and makeup change.
    const sister = view.subject !== 'me', now = wardrobe.makeover()
    pieces.hidden = skinLabel.hidden = sister
    makeover.hidden = !sister
    for (const { slider, node, text } of shapeControls) {
      const value = now?.shape[slider] ?? 0
      node.disabled = !view.ready; node.value = String(value)
      text.data = `${SHAPE_LABELS[slider]} ${value > 0 ? '+' : ''}${value} `
    }
    makeup.disabled = !view.ready; makeup.value = now?.makeup ?? 'signature'
    for (const { extra, node } of extraControls) { node.disabled = !view.ready; node.checked = !!now?.[extra] }
    for (const { slot, tile } of pieceButtons) {
      tile.disabled = !view.ready
      tile.textContent = slot + ': ' + (view.appearance?.pieces ?? DEFAULT_STARTER_PIECES)[slot]
    }
    const scope = sister ? view.name + ' · your account remembers her look'
        : view.mode === 'account' ? 'Kind Robots account' : view.mode === 'browser' ? 'This browser only' : 'Connecting…'
    button('title').textContent = view.subject === 'me' ? 'Make it yours' : 'Dress ' + view.name
    preview.setAttribute('aria-label', 'Full-body costume preview of ' + (view.subject === 'me' ? 'your avatar' : view.name))
    for (const { slot, select } of headControls) {
      select.disabled = !view.ready
      select.parentElement!.hidden = sister && slot !== 'hairstyle'
      select.value = (view.appearance?.head ?? DEFAULT_HEAD_FEATURES)[slot]
    }
    rotate.disabled = zoom.disabled = !view.appearance
    zoom.textContent = faceOnly ? 'Full body' : 'Zoom face'
    zoom.setAttribute('aria-pressed', String(faceOnly))
    button('scope').textContent = scope
    button('status').textContent = view.status
    const ctx = preview.getContext('2d')
    const key = JSON.stringify([view.subject, view.appearance, yaw, faceOnly])
    if (ctx && key !== previewKey) {
      previewKey = key
      if (sister) {
        // Never leave somebody else's picture up while hers is taken.
        if (pictured !== view.subject) ctx.clearRect(0, 0, preview.width, preview.height)
        void pose()
      }
      else {
        ctx.clearRect(0, 0, preview.width, preview.height)
        if (view.appearance) drawAvatarGeometry(ctx, 'player', view.appearance, yaw, preview.width, faceOnly)
      }
      pictured = view.subject
    }
    for (const { channel, node } of controls) {
      node.disabled = !view.ready
      if (view.appearance) node.value = view.appearance[channel]
    }
    presetButtons.forEach((tile, index) => {
      tile.disabled = !view.ready
      tile.setAttribute('aria-pressed', String(!!view.appearance &&
        AVATAR_COLORS.every(channel => view.appearance![channel] === wardrobe.presets()[index]!.appearance[channel])))
    })
    reset.hidden = sister
    reset.disabled = !view.ready
    actions.load.disabled = view.busy
    actions.save.disabled = !view.canSave
    actions.cancel.disabled = !view.canCancel
    actions.save.textContent = view.subject !== 'me' ? 'Save ' + view.name.split(' ')[0] + "'s look" : view.mode === 'account' ? 'Save to account' : 'Save in this browser'
  }
  trigger.addEventListener('click', () => { if (!dialog.open) { dialog.showModal(); wardrobe.open(); render() } })
  reset.addEventListener('click', () => {
    const view = wardrobe.current()
    if (view.subject !== 'me' || !view.ready) return
    const scope = view.mode === 'account' ? 'your Kind Robots account' : 'this browser'
    if (window.confirm('Reset your saved avatar in ' + scope + ' to defaults? Unsaved changes will be lost.')) {
      void wardrobe.resetPlayerLook()
    }
  })
  zoom.addEventListener('click', () => { faceOnly = !faceOnly; render() })
  rotate.addEventListener('click', () => { yaw = (yaw + Math.PI / 2) % (Math.PI * 2); render() })
  button('close').addEventListener('click', () => dialog.close())
  for (const { channel, node } of controls) node.addEventListener('input', () => wardrobe.color(channel, node.value))
  for (const [action, node] of Object.entries(actions)) node.addEventListener('click', () => wardrobe.activate(`avatar-${action as keyof typeof actions}`))
  wardrobe.listen(() => { if (dialog.open) render() })
}
