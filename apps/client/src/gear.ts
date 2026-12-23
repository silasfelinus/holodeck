// The instruments page (gear.html): opened on the computer the real drums and
// keyboard are plugged into, it hears them through the browser and passes what
// they play to the same account's headset on the Band Stage. Nothing to
// install. It answers the headset's clock checks, so a hit is scored by when
// it was struck.
import { KIT_NOTES } from '../../../packages/band/gear.ts'
import type { GearEvent } from '../../../packages/band/gear.ts'
import { RIG_LABELS } from '../../../packages/band/rig.ts'
import { noteName } from '../../../packages/band/theory.ts'
import { GearLink } from './gearLink.ts'
import { GearPorts } from './gearPorts.ts'
import { LoginError, defaultEndpoint, forgetSession, loginWithPassword, rememberSession, rememberedSession } from './krSignIn'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const store = () => { try { return localStorage } catch { return undefined } }
const say = (step: 'sign' | 'plugged' | 'stage', text: string, how: 'good' | 'bad' | '') => {
  element(step + '-text').textContent = text
  element(step).className = 'step' + (how ? ' ' + how : '')
}
const service = defaultEndpoint(store(), __HOLODECK_ROOM_SERVICE__, location, __HOLODECK_PUBLIC_HOSTS__)
const form = element<HTMLFormElement>('login')
const chips = new Map<string, { chip: HTMLElement; off: ReturnType<typeof setTimeout> | undefined }>()
let headset = false

const link = new GearLink('gear', message => {
  if (message.type === 'there') { headset = message.there === true; tell(); draw() }
  else if (message.type === 'ping' && typeof message.sent === 'number') link.send({ type: 'pong', sent: message.sent, here: performance.now() })
}, () => draw())
const ports = new GearPorts(events => { link.send({ type: 'gear', events }); events.forEach(show) }, () => { tell(); draw() })
const tell = () => link.send({ type: 'has', has: ports.has })

/** A light for each pad or key as it is played, so a cable or a wrong setting shows at once. */
function show(event: GearEvent) {
  if (event.type !== 'on') return
  const pad = event.from === 'drums' ? KIT_NOTES[event.note] : undefined
  const name = event.from === 'keys' ? 'Key ' + noteName(event.note) : pad ? RIG_LABELS[pad.part] : 'Pad on note ' + event.note + ' (not on the stage\'s kit)'
  const key = event.from === 'keys' ? 'keys' : name
  let light = chips.get(key)
  if (!light) { light = { chip: document.createElement('span'), off: undefined }; chips.set(key, light); element('kit').append(light.chip) }
  light.chip.textContent = name
  light.chip.className = 'hit'
  clearTimeout(light.off)
  const chip = light.chip
  light.off = setTimeout(() => { chip.className = '' }, 160)
}
function draw() {
  if (link.state === 'refused') { forgetSession(store()); form.hidden = false; say('sign', 'That sign-in has ended or has no Holodeck access. Sign in again.', 'bad') }
  else if (link.state === 'on') say('sign', 'Signed in to Kind Robots.', 'good')
  else if (link.state === 'connecting') say('sign', 'Reaching the Holodeck…', '')
  element('ask-row').hidden = ports.state !== 'closed' && ports.state !== 'refused'
  if (ports.state === 'unavailable') say('plugged', 'This browser can\'t listen to instruments. On a computer, open this page in Chrome or Edge.', 'bad')
  else if (ports.state === 'closed') say('plugged', 'Plug your instruments in by USB, then press the button. The browser asks once.', '')
  else if (ports.state === 'asking') say('plugged', 'Answer the browser\'s question to go on.', '')
  else if (ports.state === 'refused') say('plugged', 'The browser said no. Allow MIDI for this page in its site settings, then press the button again.', 'bad')
  else if (!ports.names.length) say('plugged', 'Nothing is plugged in yet. On the drum module, look under Setup, USB for the driver mode, and Setup, MIDI for Tx/Rx, if it stays like this with the cable in.', '')
  else say('plugged', 'Hearing ' + ports.names.map(n => n.name + (n.kind === 'drums' ? ' (drums)' : ' (keyboard)')).join(' and ') + '. Play something: it lights up here.', 'good')
  if (link.state !== 'on') say('stage', 'Sign in first.', '')
  else say('stage', headset ? 'Your headset is on the Band Stage and hears you. Play.' : 'Waiting for your headset: open the Holodeck there with the same account, and walk onto the Band Stage.', headset ? 'good' : '')
}

function start(bearer: string) {
  form.hidden = true
  if (!service) { say('sign', 'Open the Holodeck on this computer once first, so this page knows where it is.', 'bad'); return }
  link.connect(service, bearer)
}
form.addEventListener('submit', async event => {
  event.preventDefault()
  const username = element<HTMLInputElement>('username'), password = element<HTMLInputElement>('password')
  say('sign', 'Signing in…', '')
  try {
    const bearer = await loginWithPassword(username.value, password.value)
    rememberSession(store(), bearer)
    start(bearer)
  } catch (error) {
    say('sign', error instanceof LoginError && error.reason === 'credentials' ? 'That username and password did not match.' : 'Kind Robots is not answering right now. Try again in a moment.', 'bad')
  } finally { password.value = '' }
})
element('ask').addEventListener('click', () => void ports.open())
draw()
void ports.reopen()
const bearer = rememberedSession(store())
if (bearer) start(bearer)
else { form.hidden = false; say('sign', 'Sign in with the same account as your headset. If you use Google, sign in on the Holodeck page on this computer first.', '') }
