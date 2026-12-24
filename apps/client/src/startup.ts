const opening = document.getElementById('room-opening')!
const message = document.getElementById('room-opening-status')!
const retry = document.getElementById('room-opening-retry')!
const waiting = document.querySelectorAll<HTMLElement>('main > [inert], .drawers')
const wardrobe = document.querySelector<HTMLButtonElement>('#wardrobe-open')!

function revealRoom() {
  opening.hidden = true
  for (const part of waiting) part.inert = false
  wardrobe.disabled = false
}

retry.addEventListener('click', () => location.reload())

async function openRoom() {
  // Let the styled HTML paint before evaluating the renderer and its libraries.
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const preview = new URLSearchParams(location.search).get('preview')
  if (preview === 'tarot') (await import('./tarotPreview')).startTarotPreview()
  else if (preview === 'arcade') (await import('./arcadePreview')).startArcadePreview()
  else if (preview === 'space-couch') (await import('./spaceCouchPreview')).startSpaceCouchPreview()
  else if (preview === 'nexus') (await import('./nexusPreview')).startNexusPreview()
  else {
    const { start } = await import('./main')
    await start(revealRoom)
    return
  }
  revealRoom()
}

void openRoom().catch(() => {
  if (!opening.isConnected) {
    const main = document.querySelector('main')!
    const stage = document.createElement('section')
    stage.className = 'stage'
    stage.append(opening)
    main.className = 'console'
    main.replaceChildren(stage)
  }
  message.textContent = 'The 3D room couldn’t open.'
  opening.dataset.failed = 'true'
  retry.hidden = false
  const status = document.getElementById('status')
  if (status) status.textContent = 'Room unavailable'
  const xrStatus = document.getElementById('xr-status')
  if (xrStatus) xrStatus.textContent = 'Reload, or try a browser that supports WebGL.'
})
