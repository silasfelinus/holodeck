// The flat page's walkthrough panel: the same steps, answers and stage as the
// tablet page, with a note field because typing is easy here.
import { walkAnswerLabel } from './walkthrough'
import type { Walkthrough, WalkAction } from './walkthrough'
import { WALK_OTHER_REASON } from './walkthroughScript'

export function wireWalkthroughPanel(walk: Walkthrough) {
  const node = <T extends HTMLElement>(id: string) => document.getElementById('walkthrough-' + id) as T
  const panel = node<HTMLDetailsElement>('panel')
  const note = node<HTMLTextAreaElement>('note')
  const reason = node<HTMLSelectElement>('reason')
  const report = node<HTMLAnchorElement>('report')
  let shownStep = ''
  const typed = () => note.value.trim() || null
  const press = (id: string, action: () => void) => node<HTMLButtonElement>(id).addEventListener('click', action)
  const answer = (action: WalkAction) => { walk.activate(action, typed()); note.value = '' }
  press('pass', () => answer('walk-pass'))
  press('skip', () => answer('walk-skip'))
  press('problem', () => {
    // The tablet asks for the reason on its own screen; here it is the select beside the button.
    const choice = reason.selectedIndex
    const text = typed()
    walk.activate('walk-problem')
    walk.activate(('walk-reason-' + Math.max(0, Math.min(3, choice))) as WalkAction, text)
    note.value = ''
  })
  press('back', () => walk.activate('walk-back'))
  press('next', () => walk.activate('walk-next'))
  press('go', () => walk.activate('walk-go'))
  press('results-open', () => walk.activate('walk-results'))
  press('first-open', () => walk.activate('walk-first-open'))
  press('steps', () => walk.activate('walk-steps'))
  press('send', () => walk.activate('walk-send'))
  panel.addEventListener('toggle', () => { if (panel.open) walk.open() })
  function render() {
    const view = walk.view()
    panel.hidden = !view.available
    panel.dataset.status = view.status
    if (!view.available) return
    panel.dataset.step = view.step.id
    panel.dataset.answered = String(view.total - view.counts.left)
    panel.dataset.unsent = String(view.unsent)
    const results = view.screen === 'results'
    node('step').hidden = results
    node('results').hidden = !results
    node('message').textContent = view.message
    if (results) {
      const { pass, problem, skip, left } = view.counts
      node('counts').textContent = pass + ' work, ' + problem + ' with a problem, ' + skip + ' skipped, ' + left + ' left of ' + view.total + '.'
      node('problems').replaceChildren(...view.problems.map(entry => {
        const row = document.createElement('li')
        row.textContent = entry.title + (entry.choice ? ': ' + entry.choice : '')
        return row
      }))
      const send = node<HTMLButtonElement>('send')
      send.disabled = view.sending || view.unsent > 0 || left === view.total
      send.textContent = view.sending ? 'Sending…' : view.sendArmed ? 'Yes, file the issue' : 'Send to the agents'
      report.hidden = !view.report
      if (view.report) report.href = view.report.url
      return
    }
    node('progress').textContent = 'Step ' + (view.index + 1) + ' of ' + view.total + ' · ' + view.part + ' · ' + walkAnswerLabel(view.answer)
    node('title').textContent = view.step.title
    node('text').textContent = view.step.text
    node('ask').firstElementChild!.textContent = view.step.ask
    if (shownStep !== view.step.id) {
      shownStep = view.step.id
      reason.replaceChildren(...[...view.step.problems, WALK_OTHER_REASON].map(text => new Option(text)))
    }
    node<HTMLButtonElement>('back').disabled = view.index === 0
    const go = node<HTMLButtonElement>('go')
    go.disabled = !view.step.go
    go.textContent = view.step.go?.label ?? 'Nothing to set up'
    for (const [id, verdict] of [['pass', 'pass'], ['problem', 'problem'], ['skip', 'skip']] as const)
      node(id).setAttribute('aria-pressed', String(view.answer?.verdict === verdict))
  }
  walk.listen(render)
  render()
}
