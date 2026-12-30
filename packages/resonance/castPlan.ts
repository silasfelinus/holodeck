/** Semantic cast plan only. It is not a manifest, loader or permission grant. */
export const STAFFED_CAST_WORLDS = ['abyssal', 'faerie', 'neon', 'sunset'] as const
export type StaffedCastWorld = typeof STAFFED_CAST_WORLDS[number]
const COMPANIONS = ['serendipity', 'sabrina'] as const
const KAIJU = ['tsunamona', 'pompadorsal', 'crabigail', 'kickline'] as const
type Companion = typeof COMPANIONS[number]
type Kaiju = typeof KAIJU[number]
export type PublicCastActor = Companion | Kaiju

export type CastRole = {
  readonly actor: PublicCastActor
  readonly role: string
  /** A semantic home; scene artists must still check space and collision. */
  readonly slot: 'resident-desk' | 'resident-floor' | 'ensemble'
  /** Implemented actor on source, not proof of asset enrollment or deployment. */
  readonly source: 'resident' | 'procedural' | 'planned'
}

type WorldRoles = Record<PublicCastActor, string>
const roles = {
  abyssal: {
    serendipity: 'Scallop booth tide mixer',
    sabrina: 'Siren on the reef floor',
    tsunamona: 'Four-arm kelp-current conductor',
    pompadorsal: 'Eelgrass bass caller',
    crabigail: 'Beacon keeper and claw percussion',
    kickline: 'Plankton lantern chorus',
  },
  faerie: {
    serendipity: 'Bellflower stump-set keeper',
    sabrina: 'Fairy-ring dance caller',
    tsunamona: 'Pond-ring wave dancer',
    pompadorsal: 'Hedge-horn melody caller',
    crabigail: 'Acorn clock percussion',
    kickline: 'Fern-ribbon chorus',
  },
  neon: {
    serendipity: 'Netrunner deck mixer',
    sabrina: 'Black-cat floor host',
    tsunamona: 'Four-arm light-grid dancer',
    pompadorsal: 'Waveform bass marquee',
    crabigail: 'Crosswalk signal percussion',
    kickline: 'Rooftop pixel chorus',
  },
  sunset: {
    serendipity: 'Beach desk mixer',
    sabrina: 'Boardwalk floor host',
    tsunamona: 'Shallows hula dancer',
    pompadorsal: 'Breaking-wave-haired singer',
    crabigail: 'Lighthouse claw castanets',
    kickline: 'Top-hat tentacle chorus',
  },
} as const satisfies Record<StaffedCastWorld, WorldRoles>

const privateGuestRoles: Record<StaffedCastWorld, string> = {
  abyssal: 'Shell lantern ensemble',
  faerie: 'Glade lantern ensemble',
  neon: 'Side-stage signal ensemble',
  sunset: 'Boardwalk rhythm ensemble',
}

export function staffedCastWorld(id: string): id is StaffedCastWorld {
  return STAFFED_CAST_WORLDS.some(world => world === id)
}

/** Public role preview, not a promise that all listed actors appear at once.
 * Pass the existing authorized maturity result, not a client preference. */
export function publicCastPlan(world: string, approvedMaturity = false): readonly CastRole[] {
  if (!staffedCastWorld(world)) return []
  return [
    ...COMPANIONS.filter(actor => actor !== 'sabrina' || approvedMaturity === true)
      .map((actor): CastRole => ({
        actor, role: roles[world][actor], source: 'resident',
        slot: actor === 'serendipity' ? 'resident-desk' : 'resident-floor',
      })),
    ...KAIJU.map((actor): CastRole => ({
      actor, role: roles[world][actor], slot: 'ensemble',
      source: world === 'sunset' ? 'procedural' : 'planned',
    })),
  ]
}

export type PrivateCastAccess = {
  readonly room: 'public' | 'private'
  /** Must be supplied from current room-scoped authorization, not sign-in alone. */
  readonly approvedPrivateCast: boolean
}

export type PrivateGuestSlot = {
  readonly slot: 'guest-ensemble'
  readonly role: string
  readonly maxActive: 1
  /** No silhouette resembling private source art and no private-name fallback. */
  readonly fallback: 'none'
}

/** One rotating capacity hint; no actor names, asset refs, authorizations or
 * ability to load a model. A future loader must establish a current ACL grant
 * and the approved rig/digest, then dispose when either changes or the room exits. */
export function privateGuestSlot(world: string, access?: PrivateCastAccess): PrivateGuestSlot | null {
  if (!staffedCastWorld(world) || access?.room !== 'private' || access.approvedPrivateCast !== true) return null
  return { slot: 'guest-ensemble', role: privateGuestRoles[world], maxActive: 1, fallback: 'none' }
}
