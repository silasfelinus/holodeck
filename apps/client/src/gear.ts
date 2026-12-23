// The instruments page (gear.html): opened on the computer the real drums and
// keyboard are plugged into, it hears them through the browser and passes what
// they play to the same account's headset on the Band Stage. Nothing to
// install. It answers the headset's clock checks, so a hit is scored by when
// it was struck.
import { KIT_NOTES } from '../../../packages/band/gear.ts'
import type { GearEvent } from '../../../packages/band/gear.ts'
import { RIG_LABELS } from '../../../packages/band/rig.ts'
import { NOTE_NAMES, noteName } from '../../../packages/band/theory.ts'
import { GearLink } from './gearLink.ts'
import { GearPorts } from './gearPorts.ts'
import { UkeEar } from './ukeEar.ts'
import { chordIn } from '../../../packages/band/listen.ts'
import { LoginError, defaultEndpoint, forgetSession, loginWithPassword, rememberSession, rememberedSession } from './krSignIn'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const store = () => { try { return localStorage } catch { return undefined } }
const say = (step: 'sign' | 'plugged' | 'uke' | 'stage', text: string, how: 'good' | 'bad' | '') => {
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
// A computer beside a headset plays no band of its own, so the ukulele is taken as it comes.
const ear = new UkeEar(({ at, velocity, notes }) => {
  const event: GearEvent = { from: 'uke', type: 'strum', at, velocity, notes }, chord = chordIn(notes)
  link.send({ type: 'gear', events: [event] })
  light('strums', 'strum', NOTE_NAMES[chord.root] + (chord.minor ? 'm' : ''))
}, () => { tell(); draw() }, true)
const tell = () => link.send({ type: 'has', has: { drums: ports.has('drums'), keys: ports.has('keys'), uke: ear.state === 'open' } })

/** A light for each pad or key as it is played, so a cable or a wrong setting shows at once. */
function show(event: GearEvent) {
  if (event.type !== 'on') return
  const pad = event.from === 'drums' ? KIT_NOTES[event.note] : undefined
  const name = event.from === 'keys' ? 'Key ' + noteName(event.note) : pad ? RIG_LABELS[pad.part] : 'Pad on note ' + event.note + ' (not on the stage\'s kit)'
  light('kit', event.from === 'keys' ? 'keys' : name, name)
}
function light(row: 'kit' | 'strums', key: string, text: string) {
  let lit = chips.get(key)
  if (!lit) { lit = { chip: document.createElement('span'), off: undefined }; chips.set(key, lit); element(row).append(lit.chip) }
  const { chip } = lit
  chip.textContent = text
  chip.className = 'hit'
  clearTimeout(lit.off)
  lit.off = setTimeout(() => { chip.className = '' }, 160)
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
  element('uke-row').hidden = ear.state !== 'closed' && ear.state !== 'refused'
  element('uke-input-row').hidden = ear.state !== 'open' || ear.inputs.length < 2
  if (ear.state === 'unavailable') say('uke', 'This browser can\'t listen to a ukulele.', 'bad')
  else if (ear.state === 'closed') say('uke', 'Plug its jack into this computer\'s audio input, or play near the microphone, then press the button.', '')
  else if (ear.state === 'asking') say('uke', 'Answer the browser\'s question to go on.', '')
  else if (ear.state === 'refused') say('uke', 'The browser said no, or that input is not there any more. Allow the microphone for this page in its site settings, then press the button again.', 'bad')
  else say('uke', 'Listening. Strum a chord: its name lights up here.', 'good')
  const inputs = element<HTMLSelectElement>('uke-input')
  inputs.replaceChildren(...ear.inputs.map(input => new Option(input.name, input.id, false, input.id === ear.using)))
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
element('uke-ask').addEventListener('click', () => void ear.open())
element<HTMLSelectElement>('uke-input').addEventListener('change', event => void ear.open((event.target as HTMLSelectElement).value))
element('ask').addEventListener('click', () => void ports.open())
draw()
void ports.reopen()
const bearer = rememberedSession(store())
if (bearer) start(bearer)
else { form.hidden = false; say('sign', 'Sign in with the same account as your headset. If you use Google, sign in on the Holodeck page on this computer first.', '') }
