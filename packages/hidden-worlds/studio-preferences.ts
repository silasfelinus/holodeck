/** Personal Movement Studio preferences. No room, account, headset, or save data. */
export const STUDIO_PREFS_KEY = 'holodeck.break-a-leg.preferences.v1'
export type StudioMotion = 'system' | 'reduced' | 'standard'
export type StudioPreferences = { volume: number; muted: boolean; motion: StudioMotion; largerText: boolean; highContrast: boolean }
export const STUDIO_DEFAULTS: Readonly<StudioPreferences> = Object.freeze({
  volume: 60, muted: false, motion: 'system', largerText: false, highContrast: false,
})
type Store = Pick<Storage,'getItem'|'setItem'>

export function studioPreferencesFrom(value: unknown): StudioPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...STUDIO_DEFAULTS }
  const {volume,muted,motion,largerText,highContrast}=value as Partial<Record<keyof StudioPreferences,unknown>>
  return {
    volume: typeof volume==='number' && Number.isFinite(volume) ? Math.max(0,Math.min(100,Math.round(volume))) : STUDIO_DEFAULTS.volume,
    muted: muted===true,
    motion: motion==='reduced' || motion==='standard' ? motion : 'system',
    largerText: largerText===true,
    highContrast: highContrast===true,
  }
}

export function loadStudioPreferences(store: Store | undefined): StudioPreferences {
  try {
    const raw=store?.getItem(STUDIO_PREFS_KEY)
    if(raw && raw.length<=400) return studioPreferencesFrom(JSON.parse(raw))
  } catch { /* unavailable storage and obsolete data use safe defaults */ }
  return {...STUDIO_DEFAULTS}
}

export function saveStudioPreferences(store: Store | undefined, prefs: StudioPreferences): boolean {
  try {
    if(!store) return false
    store.setItem(STUDIO_PREFS_KEY,JSON.stringify(studioPreferencesFrom(prefs)))
    return true
  } catch { return false }
}

export const studioReduced = (prefs:StudioPreferences, system:boolean) => prefs.motion==='reduced' || (prefs.motion==='system' && system)
export const studioLevel = (prefs:StudioPreferences) => prefs.muted ? 0 : prefs.volume/100
