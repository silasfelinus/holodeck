import {
  appendRecipeLayer, DEFAULT_RECIPE, editRecipe, exportRecipe, GARDEN_RECIPE, importRecipe, MAX_RECIPE_LAYERS, MAX_RECIPE_TEXT,
  parseRecipe, RECIPE_FIGURES, RECIPE_MOTIONS, RECIPE_PARTICLES, RECIPE_SIGNALS, removeRecipeLayer,
} from '../../../packages/resonance/composer.ts'
import type { RecipeLayer } from '../../../packages/resonance/composer.ts'
import type { EffectProfiles } from './effectProfiles'

/** The browser bench and the tablet use the same profile-backed recipes. */
export function createComposerPanel(root: HTMLElement, profiles: EffectProfiles, allowed: () => boolean) {
  const box = document.createElement('fieldset'), legend = document.createElement('legend'), editor = document.createElement('div')
  legend.textContent = 'Compose a constellation'
  const makeButton = (text: string, action: () => void) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text })
    button.onclick = () => { if (allowed()) action() }
    return button
  }
  const status = Object.assign(document.createElement('p'), { role: 'status' })
  const recipe = () => profiles.resolved().recipe ?? null
  let selected = 0, busy = false
  const set = (value: ReturnType<typeof parseRecipe>, gesture = 'recipe') => profiles.change({ recipe: value }, gesture)
  const newEffect = makeButton('Create effect', () => { selected = 0; set(DEFAULT_RECIPE, 'recipe-new') })
  const demo = makeButton('Load Constellation Garden example', () => { selected = 0; set(GARDEN_RECIPE, 'recipe-example') })
  const clear = makeButton('Clear effect', () => { selected = 0; set(null, 'recipe-clear') })
  const undo = makeButton('Undo composition change', () => profiles.undo())
  const add = makeButton('Add layer', () => { const r = recipe(); if (r && r.layers.length < MAX_RECIPE_LAYERS) { selected = r.layers.length; set(appendRecipeLayer(r), 'recipe-add') } })
  const remove = makeButton('Remove layer', () => { const r = recipe(); if (r) { const next = removeRecipeLayer(r, selected); selected = Math.max(0, selected - 1); set(next, 'recipe-remove') } })
  const ownName = Object.assign(document.createElement('input'), { type: 'text', maxLength: 48 })
  const layer = document.createElement('select')
  function label(title: string, input: HTMLElement) {
    const l = document.createElement('label'); input.setAttribute('aria-label', title)
    l.append(title + ' ', input); editor.append(l)
  }
  const select = <T extends string>(title: string, options: readonly T[], key: keyof Omit<RecipeLayer, 'strength'>) => {
    const field = document.createElement('select')
    field.append(...options.map(v => new Option(v, v)))
    field.onchange = () => { const r = recipe(); if (allowed() && r) set(editRecipe(r, selected, { [key]: options[field.selectedIndex]! } as Partial<RecipeLayer>), 'recipe-' + key + '-' + selected) }
    label(title, field)
    return field
  }
  ownName.onchange = () => {
    const r = recipe()
    if (!allowed() || !r) return
    try { set(parseRecipe({ ...r, name: ownName.value }), 'recipe-name'); status.textContent = '' }
    catch { status.textContent = 'Choose a name of 1–48 characters.'; render() }
  }
  layer.onchange = () => { selected = layer.selectedIndex; render() }
  label('Effect name', ownName); label('Layer', layer)
  editor.append(add, remove)
  const figure = select('Figure', RECIPE_FIGURES, 'figure')
  const motion = select('Motion', RECIPE_MOTIONS, 'motion')
  const particle = select('Particle', RECIPE_PARTICLES, 'particle')
  const signal = select('Recipe signal', RECIPE_SIGNALS, 'signal')
  const amount = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.05' })
  amount.oninput = () => { const r = recipe(); if (allowed() && r) set(editRecipe(r, selected, { strength: amount.valueAsNumber }), 'recipe-strength-' + selected) }
  label('Recipe strength', amount)
  const save = makeButton('Save named version', () => {
    const r = recipe()
    if (!r || profiles.state !== 'ready' || profiles.full || busy) return
    const used = new Set(profiles.saved.map(p => p.name.toLowerCase()))
    let name = r.name
    for (let n = 2; used.has(name.toLowerCase()); n++) { const tail = ' ' + n; name = r.name.slice(0, 48 - tail.length) + tail }
    busy = true; render()
    void profiles.saveAs(name).then(() => { status.textContent = 'Saved as ' + name + ' · open it in any world' },
      error => { status.textContent = 'Not saved: ' + (error instanceof Error ? error.message : String(error)) }).finally(() => { busy = false; render() })
  })
  const share = Object.assign(document.createElement('textarea'), { rows: 3, maxLength: MAX_RECIPE_TEXT })
  share.setAttribute('aria-label', 'Recipe share text')
  share.placeholder = 'Paste a household recipe here'
  const exportButton = makeButton('Export share text', () => {
    const r = recipe()
    if (!r) return
    share.value = exportRecipe(r); share.focus(); share.select()
    status.textContent = 'Copy this text to share only the effect recipe.'
  })
  const copy = makeButton('Copy recipe', () => {
    const r = recipe()
    if (!r) return
    share.value = exportRecipe(r)
    const fallback = () => { share.focus(); share.select(); status.textContent = 'Share text selected. Copy it to share the effect.' }
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(share.value).then(() => { status.textContent = 'Recipe copied.' }, fallback)
    else fallback()
  })
  const importButton = makeButton('Import share text', () => {
    try { const next = importRecipe(share.value); selected = 0; set(next, 'recipe-import'); status.textContent = 'Imported ' + next.name }
    catch { status.textContent = 'Invalid recipe. Only bounded Studio share text is accepted.' }
  })
  const help = document.createElement('p')
  help.textContent = 'The effect stays in the world where you place it. Original brightness, reduced-effects and particle limits remain locked.'
  box.append(legend, newEffect, demo, clear, undo, editor, save, share, exportButton, copy, importButton, status, help)
  root.append(box)
  function render() {
    const r = recipe(), count = r?.layers.length ?? 0
    editor.hidden = !r; newEffect.disabled = !!r; clear.disabled = !r; undo.disabled = !profiles.canUndo
    save.disabled = !r || busy || profiles.state !== 'ready' || profiles.full
    exportButton.disabled = copy.disabled = !r
    if (!r) return
    selected = Math.max(0, Math.min(count - 1, selected))
    ownName.value = r.name
    layer.replaceChildren(...r.layers.map((l, i) => new Option((i + 1) + ' · ' + l.figure, String(i))))
    layer.selectedIndex = selected; add.disabled = count >= MAX_RECIPE_LAYERS
    const current = r.layers[selected]!
    figure.value = current.figure; motion.value = current.motion; particle.value = current.particle; signal.value = current.signal; amount.value = String(current.strength)
  }
  profiles.subscribe(render)
  render()
}
