// Pure finger-curl rules for the controller hands, kept free of Babylon so
// they can be unit tested. Values are radians about each joint's x axis.
export type HandCurl = { index: number; grip: number; thumb: number }
const REST = 0.18

type Button = { value?: number; pressed?: boolean; touched?: boolean } | undefined
/** xr-standard Touch / Touch Plus: 0 trigger, 1 squeeze, 3 thumbstick, 4 A/X, 5 B/Y. */
export function handCurl(buttons: readonly Button[] | undefined): HandCurl {
  const amount = (b: Button) => Math.min(1, Math.max(0, typeof b?.value === 'number' && Number.isFinite(b.value) ? b.value : b?.pressed ? 1 : 0))
  const touched = [3, 4, 5].some(i => buttons?.[i]?.touched === true || buttons?.[i]?.pressed === true)
  return {
    index: REST + 1.15 * amount(buttons?.[0]),
    grip: REST + 1.2 * amount(buttons?.[1]),
    thumb: touched ? 0.7 : 0.1,
  }
}
