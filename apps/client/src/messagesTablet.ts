import { FRONT, tabletSurface } from './tabletFront.ts'
// How the tablet's Messages tab looks and where its presses are (messages.ts has what
// they do). One list of buttons for each view is both drawn and pressed, so a button is
// never where it does not look to be. The same face is in the hand and on the page.
import { PEOPLE_SHOWN, RESPONDERS_SHOWN } from './messages.ts'
import type { Drawable, Messages, MessagesPress } from './messages.ts'
import type { MessageLine, MessagePartner, MessageThread } from '../../../packages/scene-protocol/messages.ts'

export type Rect = { x: number; y: number; width: number; height: number }
export type FacePicture = (partner: MessagePartner) => CanvasImageSource & { width: number; height: number } | null
type Tone = 'plain' | 'on' | 'go' | 'record' | 'quiet'
type Button = Rect & { press: MessagesPress; label: string; tone?: Tone; off?: boolean; size?: number }
const button = (press: MessagesPress, label: string, x: number, y: number, width: number, height: number, more: Partial<Button> = {}): Button => ({ press, label, x, y, width, height, ...more })

const LEFT = 32, RIGHT = 736, TOP = 158, FOOT = 464
/** Where the conversation itself is. */
export const TALK: Rect = { x: LEFT, y: 208, width: RIGHT - LEFT, height: 246 }
/** Where a screenshot is looked at before it goes. */
export const LOOKED_AT: Rect = { x: LEFT, y: 208, width: 432, height: 243 }
const SENT_HEIGHT = 124
const ROW = 24, TALK_FONT = '19px sans-serif', WIDEST = 520
const tile = (i: number): Rect => ({ x: LEFT + i % 2 * 356, y: 210 + Math.floor(i / 2) * 63, width: 348, height: 57 })
export const inboxRow = (i: number): Rect => ({ x: LEFT, y: 210 + i * 63, width: RIGHT - LEFT, height: 57 })
const answerRow = (i: number): Rect => ({ x: LEFT, y: 210 + i * 42, width: RIGHT - LEFT, height: 38 })
const KEYS = { letters: ['qwertyuiop', "asdfghjkl'", 'zxcvbnm,.?'], signs: ['1234567890', '@#$%&*()-_', '/:;!"+=~[]'] } as const
const pager = (off = false) => [button('newer', '◀', LEFT, FOOT, 110, 40, { off }), button('older', '▶', RIGHT - 110, FOOT, 110, 40, { off })]
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** What the tab itself says: while the microphone is open, on every page of the tablet. */
export const messagesTabLabel = (m: Messages) => m.recording ? '● ' + clock(m.recorder.seconds) : 'Messages'

export function messagesButtons(m: Messages): Button[] {
  if (m.view === 'list') return [
    button('record', '●  Voice note', LEFT, TOP, 226, 44, { tone: 'record' }),
    button('people', 'New chat', 266, TOP, 136, 44, { tone: 'go' }),
    button('chats', 'All', 470, TOP, 90, 44, { tone: m.notesOnly ? 'plain' : 'on' }),
    button('notes', 'Voice notes', 568, TOP, 168, 44, { tone: m.notesOnly ? 'on' : 'plain' }),
    ...m.onPage.map((row, i) => ({ ...inboxRow(i), press: { open: row.id }, label: '' })),
    ...(m.pages < 2 ? [] : [button('newer', '‹', 270, FOOT, 56, 40), button('older', '›', 442, FOOT, 56, 40)])]
  if (m.view === 'people') return [
    button('back', '‹ Back', LEFT, TOP, 96, 44),
    ...(['bot', 'character', 'narrator'] as const).map((source, i) => button({ source }, ['Bots', 'Characters', 'Narrators'][i]!, [136, 224, 366][i]!, TOP, [80, 134, 124][i]!, 44, { tone: m.people?.source === source ? 'on' : 'plain', size: 20 })),
    button('find', m.people?.query ? `“${m.people.query}”` : 'Find a name', 498, TOP, 238, 44, { size: 20 }),
    ...m.peopleOnPage.map((person, i) => ({ ...tile(i), press: { person }, label: '' })),
    ...pager(!m.people || (m.people.people.length <= PEOPLE_SHOWN && !m.people.more && m.people.page === 1))]
  if (m.view === 'responders') return [
    button('back', '‹ Back', LEFT, TOP, 96, 44),
    ...m.answersOnPage.map((row, i) => ({ ...answerRow(i), press: { answer: row?.model ?? null }, label: '', off: row?.ready === false })),
    ...pager(m.answers.length <= RESPONDERS_SHOWN)]
  if (m.view === 'thread') return [
    button('back', '‹ Back', LEFT, TOP, 96, 44),
    button('responders', 'Answers: ' + m.answering, 484, TOP, 252, 44, { size: 18, off: !m.open }),
    button('speak', 'Speak', LEFT, FOOT, 114, 40, { tone: 'record', off: !m.open }),
    button('type', 'Type', 154, FOOT, 94, 40, { off: !m.open }),
    button('picture', m.shot ? 'Picture ✓' : 'Picture', 256, FOOT, 124, 40, { off: !m.open, tone: m.shot ? 'on' : 'plain' }),
    m.failed ? button('retry', 'Ask again', 388, FOOT, 166, 40, { tone: 'go' })
      : button('aloud', m.speaking ? 'Stop reading' : 'Read aloud', 388, FOOT, 166, 40, { off: !m.lastReply || !m.canSpeak, tone: m.speaking ? 'on' : 'plain' }),
    button('older', '▲', 566, FOOT, 81, 40), button('newer', '▼', 655, FOOT, 81, 40)]
  if (m.view === 'picture') {
    const side = (press: MessagesPress, label: string, i: number, more: Partial<Button> = {}) => button(press, label, 480, LOOKED_AT.y + i * 50, 256, 43, { size: 20, ...more })
    return [button('back', '‹ Back', LEFT, TOP, 96, 44),
      ...(m.count !== null ? [side('stop-picture', 'Stop', 0)]
        : !m.shot ? [side('take-view', 'What I see here', 0, { tone: 'go', off: !m.canCapture }), side('take-screen', 'My whole screen', 1, { off: !m.canCapture || !m.hasScreen })]
        : m.beside === 'record' ? [side('use-picture', 'Use it', 0, { tone: 'go' }), side('again-picture', 'Another one', 1), side('drop-picture', 'Throw away', 2)]
        : [side('speak', 'Speak about it', 0, { tone: 'record' }), side('type', 'Type about it', 1), side('ask-picture', 'Ask “What do you see?”', 2, { tone: 'go' }), side('again-picture', 'Another one', 3), side('drop-picture', 'Throw away', 4)])]
  }
  if (m.view === 'type') return [
    ...KEYS[m.layer].flatMap((row, r) => [...row].map((key, i) => button({ key }, m.shift && m.layer === 'letters' ? key.toUpperCase() : key, LEFT + i * 71, 224 + r * 64, 65, 58, { size: 26 }))),
    button('back', 'Close', LEFT, 416, 104, 58), button('shift', '⇧', 142, 416, 84, 58, { tone: m.shift ? 'on' : 'plain', off: m.layer !== 'letters' }),
    button('layer', m.layer === 'letters' ? '123' : 'abc', 232, 416, 84, 58), button('space', 'Space', 322, 416, 200, 58), button('delete', '⌫', 528, 416, 84, 58),
    button('send', m.typing === 'search' ? 'Find' : 'Send', 618, 416, 118, 58, { tone: 'go', off: m.typing === 'message' && !m.draft.trim() })]
  const { state, words } = m.recorder, note = 'note' in m.target, foot = (press: MessagesPress, label: string, i: number, more: Partial<Button> = {}) => button(press, label, LEFT + i * 238, 452, 228, 52, more)
  return [
    button('back', '‹ Back', LEFT, TOP, 96, 44),
    ...(note ? m.sisters.map((sister, i) => button({ sister }, sister === 'sabrina' ? 'Sabrina' : 'Serendipity', RIGHT - (m.sisters.length - i) * 178 + 8, TOP, 170, 44, { tone: m.sister === sister ? 'on' : 'plain' })) : []),
    button('picture', m.shot ? 'Picture ✓' : 'Add a picture', 576, 226, 160, 48, { size: 20, tone: m.shot ? 'on' : 'plain' }),
    ...(state === 'opening' || state === 'recording' ? [foot('stop-send', 'Stop and send', 0, { tone: 'go', off: state === 'opening' }), foot('stop', 'Stop', 1, { off: state === 'opening' })]
      : state === 'writing' ? [foot('stop-send', 'Writing it down…', 0, { off: true }), foot('go-on', 'Go on', 1, { off: true })]
      : state === 'stuck' ? [foot('again', 'Try again', 0, { tone: 'go' }), foot('go-on', 'Go on', 1)]
      : words ? [foot('send-note', 'Send', 0, { tone: 'go' }), foot('go-on', 'Go on', 1, { tone: 'record' })]
      : [foot('go-on', 'Record', 0, { tone: 'record' }), foot(note ? 'type-note' : 'type', 'Type instead', 1)]),
    foot('discard', 'Throw away', 2)]
}
/** What a press at this pixel means. A button that is off takes the press and does nothing. */
export function messagesAt(m: Messages, x: number, y: number): MessagesPress | 'off' | null {
  const on = messagesButtons(m).find(b => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)
  return !on ? null : on.off || m.busy ? 'off' : on.press
}

/** The same for the hand that holds the tablet, which goes from one to the next with its stick (tabletInput.ts). */
export const messagesSpots = (m: Messages) => messagesButtons(m).filter(b => !b.off).map(({ x, y, width, height, press }) => ({ x, y, width, height, key: typeof press === 'string' ? press : 'person' in press ? 'person-' + press.person.kind + press.person.id : JSON.stringify(press) }))

const SHADE: Record<Tone, string> = { plain: FRONT.panel, on: '#4a392c', go: FRONT.accent, record: '#352631', quiet: FRONT.quiet }
const GLOW = ['#7a4fa3', '#a3694f', '#4f7fa3', '#5b8f4f', '#a34f78', '#4f9a94']

/** The words broken into rows that fit; a word longer than a row is cut. */
export function wrap(measure: (text: string) => number, text: string, width: number): string[] {
  const rows: string[] = []
  for (const paragraph of text.split('\n')) {
    let row = ''
    for (let word of paragraph.split(' ')) {
      if (row && measure(row + ' ' + word) <= width) { row += ' ' + word; continue }
      if (row) rows.push(row)
      while (measure(word) > width) { let n = word.length - 1; while (n > 1 && measure(word.slice(0, n)) > width) n--; rows.push(word.slice(0, n)); word = word.slice(n) }
      row = word
    }
    rows.push(row)
  }
  return rows
}
export function moment(at: number, now: number, compact = false): string {
  if (!at) return ''
  const then = new Date(at), minutes = (now - at) / 60_000, time = then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (minutes < 1) return 'now'
  if (minutes < 60) return Math.floor(minutes) + ' min'
  if (then.toDateString() === new Date(now).toDateString()) return time
  return then.toLocaleDateString([], { month: 'short', day: 'numeric' }) + (!compact && minutes < 7 * 1440 ? ' ' + time : '')
}

const wrapped = new WeakMap<MessageLine, string[]>()
export class MessagesTablet {
  draw(c: CanvasRenderingContext2D, m: Messages, picture: FacePicture, now: number) {
    c.save()
    c.textBaseline = 'alphabetic'
    for (const b of messagesButtons(m)) if (b.label) this.button(c, b, m.busy)
    if (m.view === 'list') this.list(c, m, picture, now)
    else if (m.view === 'people') { this.tiles(c, m.peopleOnPage.map(person => ({ partner: person, name: person.name, below: person.label })), picture); this.foot(c, m.people ? m.status || `Page ${(m.people.page - 1) * Math.ceil(36 / PEOPLE_SHOWN) + m.page + 1}` : m.status) }
    else if (m.view === 'responders') this.answers(c, m)
    else if (m.view === 'thread') this.thread(c, m, picture, now)
    else if (m.view === 'type') this.keys(c, m)
    else if (m.view === 'picture') this.picture(c, m)
    else this.record(c, m)
    c.restore()
  }
  private button(c: CanvasRenderingContext2D, b: Button, busy: boolean) {
    const tone = b.tone ?? 'plain', size = b.size ?? 19
    tabletSurface(c, b.x, b.y, b.width, b.height, b.off ? FRONT.quiet : SHADE[tone],
      tone === 'on' ? FRONT.accent : FRONT.border)
    c.fillStyle = b.off || busy ? FRONT.muted : tone === 'go' ? '#201923' : tone === 'record' ? FRONT.rose : tone === 'on' ? FRONT.accent : FRONT.ink
    c.font = `600 ${size}px system-ui`; c.textAlign = 'center'
    c.fillText(b.label, b.x + b.width / 2, b.y + b.height / 2 + size * 0.36, b.width - 12)
  }
  private text(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, font: string, color: string, align: CanvasTextAlign = 'left') {
    c.font = font; c.fillStyle = color; c.textAlign = align
    let shown = text
    if (c.measureText(shown).width > width) { while (shown && c.measureText(shown + '…').width > width) shown = shown.slice(0, -1); shown = shown.trimEnd() + '…' }
    c.fillText(shown, x, y)
  }
  private foot(c: CanvasRenderingContext2D, text: string) { this.text(c, text, 384, FOOT + 27, 460, '18px sans-serif', '#a6c5d8', 'center') }
  private face(c: CanvasRenderingContext2D, partner: MessagePartner, x: number, y: number, side: number, picture: FacePicture) {
    const art = picture(partner)
    c.save(); c.beginPath(); c.arc(x + side / 2, y + side / 2, side / 2, 0, Math.PI * 2); c.clip()
    if (art) {
      const scale = Math.max(side / art.width, side / art.height), size = side / scale
      c.drawImage(art, (art.width - size) / 2, Math.min(art.height - size, (art.height - size) * 0.2), size, size, x, y, side, side)
    } else {
      c.fillStyle = GLOW[(partner.id + partner.name.length) % GLOW.length]!; c.fillRect(x, y, side, side)
      this.text(c, (partner.name[0] ?? '?').toUpperCase(), x + side / 2, y + side * 0.68, side, `bold ${Math.round(side * 0.5)}px sans-serif`, '#ffffff', 'center')
    }
    c.restore()
  }
  private tiles(c: CanvasRenderingContext2D, rows: { partner: MessagePartner; name: string; below: string; time?: string; unread?: number; note?: boolean }[], picture: FacePicture, placement = tile) {
    rows.forEach((row, i) => {
      const { x, y, width, height } = placement(i)
      tabletSurface(c, x, y, width, height, row.unread ? '#342d40' : FRONT.quiet, row.unread ? '#756078' : FRONT.border)
      this.face(c, row.partner, x + 6, y + 6, 45, picture)
      const left = x + 60, time = row.time ?? ''
      c.font = '12px system-ui'
      const side = time ? Math.min(54, c.measureText(time).width) + 10 : 0
      if (row.note) this.mic(c, left + 6, y + 15)
      this.text(c, row.name, left + (row.note ? 18 : 0), y + 23, width - 70 - side - (row.note ? 18 : 0), 'bold 19px sans-serif', '#ffffff')
      if (time) this.text(c, time, x + width - 8, y + 21, 54, '12px system-ui', FRONT.muted, 'right')
      this.text(c, row.below, left, y + 46, width - 72 - (row.unread ? 30 : 0), '16px sans-serif', row.unread ? '#e6f4ff' : '#a6c5d8')
      if (row.unread) this.unread(c, row.unread, x + width - 18, y + 41)
    })
  }
  /** How many answers nobody has read, also on the tab itself. */
  unread(c: CanvasRenderingContext2D, count: number, x: number, y: number) {
    c.save(); c.fillStyle = '#65e6cf'; c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.fill()
    c.textBaseline = 'alphabetic'; this.text(c, String(Math.min(99, count)), x, y + 5, 20, 'bold 14px sans-serif', '#0d2230', 'center'); c.restore()
  }
  /** The small microphone in front of a spoken note. */
  private mic(c: CanvasRenderingContext2D, x: number, y: number) {
    c.strokeStyle = c.fillStyle = '#ffb1a8'; c.lineWidth = 2
    c.beginPath(); c.roundRect(x - 3, y - 7, 6, 11, 3); c.fill()
    c.beginPath(); c.arc(x, y, 6, 0.1, Math.PI - 0.1); c.moveTo(x, y + 6); c.lineTo(x, y + 9); c.stroke()
  }
  private list(c: CanvasRenderingContext2D, m: Messages, picture: FacePicture, now: number) {
    this.tiles(c, m.onPage.map((row: MessageThread) => ({ partner: row.partner, name: row.title || row.partner.name, note: row.note, time: moment(row.at, now, true), unread: row.unread,
      below: row.activity === 'typing' || row.activity === 'seen' ? 'Writing back…' : row.last ? (row.last.mine ? 'You: ' : row.title ? row.partner.name + ': ' : '') + row.last.text : row.title ? row.partner.name : 'No messages yet' })), picture, inboxRow)
    if (m.threads && !m.listed.length) {
      this.text(c, m.notesOnly ? 'No voice notes yet.' : 'No conversations yet.', 384, 300, 600, 'bold 24px sans-serif', '#ffffff', 'center')
      this.text(c, 'Press Voice note and say what is on your mind. Serendipity reads it and answers.', 384, 334, 690, '18px sans-serif', '#a6c5d8', 'center')
    }
    this.foot(c, m.status || (!m.threads ? 'Getting your messages…' : m.pages > 1 ? `${m.page + 1} of ${m.pages}` : ''))
  }
  private answers(c: CanvasRenderingContext2D, m: Messages) {
    this.text(c, 'Who writes the answers from ' + (m.open?.partner.name ?? 'here'), 144, TOP + 30, 590, 'bold 22px sans-serif', '#ffffff')
    m.answersOnPage.forEach((row, i) => {
      const { x, y, width, height } = answerRow(i), on = (row?.model ?? null) === m.open?.responder
      c.fillStyle = on ? SHADE.on : SHADE.quiet; c.fillRect(x, y, width, height)
      const off = row?.ready === false
      this.text(c, row?.label ?? 'The usual model', x + 12, y + 26, 400, 'bold 20px sans-serif', off ? '#8ba0ab' : '#ffffff')
      this.text(c, on ? 'Answers now' : off ? 'Not running on the home computer yet' : row ? '' : 'Kind Robots picks it', x + width - 12, y + 25, 300, '16px sans-serif', on ? '#ffffff' : '#a6c5d8', 'right')
    })
    this.foot(c, m.status)
  }
  private thread(c: CanvasRenderingContext2D, m: Messages, picture: FacePicture, now: number) {
    const partner = m.open?.partner ?? m.opening?.partner, title = m.open?.title || m.opening?.title || ''
    if (!partner) return
    this.face(c, partner, 138, TOP, 44, picture)
    this.text(c, title || partner.name, 192, TOP + (title ? 20 : 29), 282, 'bold 20px sans-serif', '#ffffff')
    if (title) this.text(c, (m.open?.note ? 'Voice note · ' : '') + partner.name, 192, TOP + 40, 282, '16px sans-serif', '#a6c5d8')
    c.fillStyle = '#0d1a24'; c.fillRect(TALK.x, TALK.y, TALK.width, TALK.height)
    if (!m.open) { this.text(c, m.status || 'Getting the messages…', 384, TALK.y + 130, 640, '20px sans-serif', '#a6c5d8', 'center'); return }
    c.save(); c.beginPath(); c.rect(TALK.x, TALK.y, TALK.width, TALK.height); c.clip()
    c.font = TALK_FONT
    const measure = (text: string) => c.measureText(text).width
    type Block = { height: number; draw(y: number): void }
    const blocks: Block[] = [], bubble = (rows: string[], from: MessageLine['from'], color: string, below = '', name = '', art: Drawable | 'coming' | 'gone' | null = null): Block => {
      c.font = TALK_FONT
      const shot = art && typeof art !== 'string' ? { image: art, height: SENT_HEIGHT, width: Math.min(WIDEST, art.width * SENT_HEIGHT / art.height) } : null
      if (art && !shot) rows = [art === 'coming' ? 'Getting the picture…' : 'The picture cannot be shown now.', ...rows]
      const width = Math.max(...rows.map(measure), shot ? shot.width - 8 : 0) + 24, x = from === 'me' ? RIGHT - 10 - width : from === 'them' ? LEFT + 10 : 384 - width / 2, head = name ? 18 : 0, over = shot ? shot.height + 10 : 0, height = rows.length * ROW + 12 + over
      return { height: head + height + (below ? 20 : 0) + 8, draw: y => {
        if (name) this.text(c, name, x + 4, y + 13, 400, '14px sans-serif', '#a6c5d8')
        c.fillStyle = color; c.beginPath(); c.roundRect(x, y + head, width, height, 12); c.fill()
        if (shot) c.drawImage(shot.image, x + 8, y + head + 8, shot.width, shot.height)
        c.font = TALK_FONT; c.fillStyle = '#ffffff'; c.textAlign = 'left'
        rows.forEach((row, i) => c.fillText(row, x + 12, y + head + over + 24 + i * ROW))
        if (below) this.text(c, below, from === 'me' ? RIGHT - 12 : x + 4, y + head + height + 15, 600, '14px sans-serif', '#ffb1a8', from === 'me' ? 'right' : 'left')
      } }
    }
    let before = 0
    for (const line of m.open.lines) {
      if (line.at - before > 3_600_000) { const at = moment(line.at, now); blocks.push({ height: 24, draw: y => this.text(c, at, 384, y + 16, 300, '14px sans-serif', '#7f9bab', 'center') }) }
      before = line.at
      let rows = wrapped.get(line)
      if (!rows) { c.font = TALK_FONT; rows = wrap(measure, line.text, WIDEST); wrapped.set(line, rows) }
      blocks.push(bubble(rows, line.from, line.from === 'me' ? '#2b5f86' : line.from === 'them' ? '#3b3358' : '#1d2c38', line.failed ? 'No answer came. Press Ask again.' : '', line.name ?? '', m.pictureOf(line)))
    }
    if (m.sent) blocks.push(bubble(wrap(measure, m.sent.text, WIDEST), 'me', '#24475f', '', '', m.sent.image))
    const name = partner.name.split(' ')[0]!, doing = m.sent ? 'Sending…' : { idle: '', delivered: `${name} has it. The answer comes when the home computer is free.`, busy: `${name} answers as soon as the home computer has finished a picture.`, seen: `${name} is reading…`, typing: `${name} is writing…` }[m.open.activity]
    if (m.open.writing && m.open.activity === 'typing') blocks.push(bubble(wrap(measure, m.open.writing, WIDEST), 'them', '#2b2740'))
    if (doing || m.status) blocks.push({ height: 28, draw: y => this.text(c, m.status || doing, LEFT + 14, y + 18, 660, '17px sans-serif', '#a6c5d8') })
    const total = blocks.reduce((sum, { height }) => sum + height, 12)
    m.scroll = Math.min(m.scroll, Math.max(0, Math.ceil((total - TALK.height) / ROW)))
    // A short conversation begins at the top; a long one is shown from its end.
    let y = total <= TALK.height ? TALK.y + 8 : TALK.y + TALK.height - total + 8 + m.scroll * ROW
    for (const block of blocks) { if (y + block.height > TALK.y && y < TALK.y + TALK.height) block.draw(y); y += block.height }
    c.restore()
  }
  private keys(c: CanvasRenderingContext2D, m: Messages) {
    c.fillStyle = '#0d1a24'; c.fillRect(LEFT, TOP, RIGHT - LEFT, 60)
    c.font = '20px sans-serif'
    const rows = wrap(text => c.measureText(text).width, m.draft + '▏', RIGHT - LEFT - 28).slice(-2)
    c.fillStyle = '#ffffff'; c.textAlign = 'left'
    rows.forEach((row, i) => c.fillText(row, LEFT + 14, TOP + 25 + i * 25))
    if (!m.draft) this.text(c, m.typing === 'search' ? 'Whose name?' : 'note' in m.target ? 'A note to ' + (m.sister === 'sabrina' ? 'Sabrina' : 'Serendipity') : 'A message to ' + (m.open?.partner.name ?? 'them'), LEFT + 30, TOP + 25, 600, '20px sans-serif', '#7f9bab')
    this.text(c, m.status || (m.typing === 'message' ? `${m.draft.length} of ${m.most}${m.shot ? ' · your picture goes along' : ''}` : ''), 384, 497, 700, '16px sans-serif', '#a6c5d8', 'center')
  }
  /** A screenshot before it goes, or what there is to take. */
  private picture(c: CanvasRenderingContext2D, m: Messages) {
    const { x, y, width, height } = LOOKED_AT, lines = (text: string, top: number, color: string) => {
      c.font = '20px sans-serif'; c.textAlign = 'left'
      const rows = wrap(text => c.measureText(text).width, text, width - 40)
      c.fillStyle = color; rows.forEach((row, i) => c.fillText(row, x + 20, top + i * 27))
    }
    const to = 'note' in m.target && m.beside === 'record' ? (m.sister === 'sabrina' ? 'Sabrina' : 'Serendipity') : m.open?.partner.name ?? 'them'
    this.text(c, 'A picture for ' + to, 144, TOP + 30, 590, 'bold 22px sans-serif', '#ffffff')
    c.fillStyle = '#0d1a24'; c.fillRect(x, y, width, height)
    if (m.shot) {
      const { image } = m.shot, scale = Math.min(width / image.width, height / image.height), w = image.width * scale, h = image.height * scale
      c.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h)
    } else if (m.count !== null) {
      this.text(c, m.count > 0 ? String(m.count) : '…', x + width / 2, y + 140, width, 'bold 96px sans-serif', '#ffffff', 'center')
      this.text(c, m.count > 0 ? 'Look at what it should show.' : 'Taking it…', x + width / 2, y + 200, width - 20, '20px sans-serif', '#a6c5d8', 'center')
    } else if (m.canCapture) lines('What I see here counts down from 3 and leaves the tablet out.' + (m.hasScreen ? ' For your whole screen the browser asks which one.' : ' Your whole screen can be taken from the page, not in a headset.'), y + 60, '#a6c5d8')
    else lines(m.responders ? 'Nothing on the home computer reads pictures yet. On the Kind Robots site, get Qwen3-VL 8B under Resources, Language models.' : 'Looking up what can read a picture…', y + 60, '#ffd287')
    this.foot(c, m.status || (m.shot ? 'Nobody has it until you send it.' : m.seer ? m.seer.label + ' reads it, on the home computer.' : ''))
  }
  private record(c: CanvasRenderingContext2D, m: Messages) {
    const { state, seconds, words, loading, problem, loud } = m.recorder, live = state === 'recording', note = 'note' in m.target
    if (!note) this.text(c, 'To ' + (m.open?.partner.name ?? 'them'), RIGHT, TOP + 29, 560, 'bold 22px sans-serif', '#ffffff', 'right')
    else this.text(c, 'Read by', RIGHT - m.sisters.length * 178, TOP + 29, 100, '20px sans-serif', '#a6c5d8', 'right')
    c.fillStyle = live ? '#e5484d' : '#5a3337'; c.beginPath(); c.arc(56, 250, 16 + (live ? loud * 8 : 0), 0, Math.PI * 2); c.fill()
    this.text(c, clock(seconds), 88, 266, 160, 'bold 46px sans-serif', '#ffffff')
    const said = m.status || problem || (state === 'opening' ? 'Opening the microphone…' : live ? 'Recording. Take your time.' : state === 'writing' ? 'Writing down the rest…' : state === 'ready' ? 'The microphone is closed. Send it, or go on.' : 'Press Record to begin.')
    c.font = '19px sans-serif'; c.fillStyle = problem || m.status ? '#ffd287' : '#a6c5d8'; c.textAlign = 'left'
    wrap(text => c.measureText(text).width, said, 330).slice(0, 2).forEach((row, i) => c.fillText(row, 236, 246 + i * 24))
    c.fillStyle = '#0d1a24'; c.fillRect(LEFT, 290, RIGHT - LEFT, 150)
    c.font = '20px sans-serif'
    const rows = words ? wrap(text => c.measureText(text).width, words, RIGHT - LEFT - 28).slice(-5) : []
    c.fillStyle = '#ffffff'; c.textAlign = 'left'
    rows.forEach((row, i) => c.fillText(row, LEFT + 14, 318 + i * 26))
    if (!words) this.text(c, loading > 0 && loading < 100 ? `Getting ready to write it down: ${loading}%. It records meanwhile.` : live ? 'What you say appears here a little later.' : '', LEFT + 14, 318, 670, '18px sans-serif', '#7f9bab')
  }
}
