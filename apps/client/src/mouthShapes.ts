// Mouth shapes for words the browser's own voice reads. That voice gives no
// sound to listen to, so the shapes come from the spelling: close enough to
// look like talking, not real lip reading. Pure data, no Babylon.

/** The face shapes both sisters' models carry (tools/face-kit.py). */
export const FACE_SHAPES = ['sil', 'aa', 'ee', 'ih', 'oh', 'ou', 'mbp', 'fv', 'smile', 'grin', 'blinkLeft', 'blinkRight', 'browUp', 'browDown'] as const
export type FaceShape = (typeof FACE_SHAPES)[number]
export type MouthShape = 'sil' | 'aa' | 'ee' | 'ih' | 'oh' | 'ou' | 'mbp' | 'fv'
/** One shape held from `at` until the next; `char` is where in the text it came from. */
export type MouthStep = { at: number; char: number; shape: MouthShape }

const LETTERS: Record<string, MouthShape> = {
  a: 'aa', e: 'ee', i: 'ih', y: 'ih', o: 'oh', u: 'ou', w: 'ou', q: 'ou', m: 'mbp', b: 'mbp', p: 'mbp', f: 'fv', v: 'fv',
}
/** Seconds a letter takes at the ordinary pace: about 14 a second. */
const LETTER = .07

/** The shapes for a line, in order, on a clock that starts with its first letter. */
export function mouthSteps(text: string): MouthStep[] {
  const steps: MouthStep[] = []
  let at = 0
  const put = (shape: MouthShape, char: number) => { if (steps.at(-1)?.shape !== shape) steps.push({ at, char, shape }) }
  for (let i = 0; i < text.length; i++) {
    const letter = text[i]!.toLowerCase()
    if (/[.!?,;:]/.test(letter)) { put('sil', i); at += .22; continue }
    if (/[a-z]/.test(letter)) {
      // A silent closing e, as in "make", does not open the mouth again.
      const silent = letter === 'e' && i > 2 && !/[a-z]/i.test(text[i + 1] ?? ' ') && !/[aeiou]/i.test(text[i - 1]!) && /[aeiou]/i.test(text[i - 2]!)
      put(silent ? 'ih' : LETTERS[letter] ?? 'ih', i)
    }
    at += LETTER
  }
  put('sil', text.length)
  return steps
}

/** The shape at a moment; closed before the start and after the end. */
export function mouthAt(steps: readonly MouthStep[], time: number): MouthShape {
  let shape: MouthShape = 'sil'
  for (const step of steps) { if (step.at > time) break; shape = step.shape }
  return shape
}

/** Where on the clock a character falls, to catch up with a voice that says which word it is on. */
export function mouthTime(steps: readonly MouthStep[], char: number): number {
  for (const step of steps) if (step.char >= char) return step.at
  return steps.at(-1)?.at ?? 0
}
