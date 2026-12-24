import { DEFAULT_HEAD_FEATURES, type HeadFeatures } from '../../../packages/scene-protocol/head-features.ts'
import { DEFAULT_STARTER_PIECES, type StarterPieces } from '../../../packages/scene-protocol/starter-costume.ts'

// Original parametric, low-poly companion preview. Geometry is authored in metres;
// the same 17-joint humanoid skeleton drives both looks. Not a catalog GLB.
export type Joint = { name: string; parent: number; at: [number, number, number] }
export const companionJoints: Joint[] = [
  { name: 'pelvis', parent: -1, at: [0, 0.89, 0] },
  { name: 'spine', parent: 0, at: [0, 1.1, 0] },
  { name: 'chest', parent: 1, at: [0, 1.34, 0] },
  { name: 'neck', parent: 2, at: [0, 1.51, 0] },
  { name: 'head', parent: 3, at: [0, 1.59, 0] },
  ...([-1, 1] as const).flatMap((side, i): Joint[] => {
    const suffix = side < 0 ? 'L' : 'R', base = 5 + i * 6
    return [
      { name: 'upperArm' + suffix, parent: 2, at: [side * 0.205, 1.43, 0] },
      { name: 'forearm' + suffix, parent: base, at: [side * 0.3, 1.16, 0] },
      { name: 'hand' + suffix, parent: base + 1, at: [side * 0.34, 0.95, 0] },
      { name: 'thigh' + suffix, parent: 0, at: [side * 0.105, 0.89, 0] },
      { name: 'shin' + suffix, parent: base + 3, at: [side * 0.105, 0.47, 0] },
      { name: 'foot' + suffix, parent: base + 4, at: [side * 0.105, 0.105, 0] },
    ]
  }),
]
export type Channel = 'skin' | 'hair' | 'outfit' | 'gloves' | 'accent' | 'white' | 'dark' | 'lip' | 'bottom' | 'footwear' | 'headwear' | 'iris'
export type Geometry = { positions: number[]; indices: number[]; joints: number[]; weights: number[] }
type Ring = [x: number, y: number, z: number, rx: number, rz: number, joint: number, other?: number, blend?: number]
/** 'player' is the same rig and costume pieces with plain short hair, worn by players (their own reflection and others in the room). */
type Outline = { rise?: number; fall?: number; wide?: number; tuft?: 'tail' | 'side' | 'pair' | 'knots' | 'braid' | 'fringe' | 'rolls' }
/** The wigs of tools/sisters-set/wigs.json, roughly, for a figure built in code. */
const OUTLINES: Partial<Record<HeadFeatures['hairstyle'], Outline>> = {
  wave: { rise: .02, fall: .2, tuft: 'fringe' }, bouffant: { rise: .05, fall: .16, tuft: 'fringe' },
  pixie: { tuft: 'fringe' }, fingerwaves: { fall: .1, wide: .015 }, beehive: { rise: .09, tuft: 'fringe' }, boxbraids: { fall: .3 },
  locs: { fall: .24 }, shag: { fall: .18, wide: .012, tuft: 'fringe' }, straight: { fall: .32 }, victoryrolls: { fall: .2, tuft: 'rolls' },
  flip: { fall: .16, wide: .012, tuft: 'fringe' }, sidecut: { rise: .02, tuft: 'side' }, undercut: { fall: .11, tuft: 'fringe' },
  crownbraid: { tuft: 'braid' }, pigtails: { tuft: 'pair' }, bantuknots: { tuft: 'knots' }, mullet: { fall: .2, tuft: 'fringe' },
  dreads: { fall: .06 }, dreadtail: { tuft: 'tail' }, sidetail: { fall: .22, tuft: 'side' }, hime: { fall: .13, tuft: 'fringe' }, fluffy: { fall: .05, wide: .015, tuft: 'fringe' },
}

export function buildCompanionMesh(slug: 'serendipity' | 'sabrina' | 'player', pieces: StarterPieces = DEFAULT_STARTER_PIECES, head: HeadFeatures = DEFAULT_HEAD_FEATURES): Record<Channel, Geometry> {
  const empty = (): Geometry => ({ positions: [], indices: [], joints: [], weights: [] })
  const result: Record<Channel, Geometry> = {
    skin: empty(), hair: empty(), outfit: empty(), gloves: empty(),
    accent: empty(), white: empty(), dark: empty(), lip: empty(), bottom: empty(), footwear: empty(), headwear: empty(), iris: empty(),
  }
  function tube(channel: Channel, rings: Ring[], segments = 12) {
    const g = result[channel], start = g.positions.length / 3
    for (const [x, y, z, rx, rz, joint, other = joint, blend = 0] of rings) {
      for (let j = 0; j < segments; j++) {
        const a = j * Math.PI * 2 / segments
        g.positions.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz)
        g.joints.push(joint, other, 0, 0); g.weights.push(1 - blend, blend, 0, 0)
      }
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segments; j++) {
      const a = start + i * segments + j, b = start + i * segments + (j + 1) % segments
      g.indices.push(a, a + segments, b, b, a + segments, b + segments)
    }
  }
  function oval(channel: Channel, x: number, y: number, z: number, rx: number, ry: number, rz: number, joint: number, segments = 12) {
    const rings: Ring[] = Array.from({ length: 9 }, (_, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 8, r = Math.max(0.002, Math.cos(a))
      return [x, y + Math.sin(a) * ry, z, rx * r, rz * r, joint]
    })
    tube(channel, rings, segments)
  }
  const sabrina = slug === 'sabrina'
  // Fitted jacket/dress bodice over trousers; two independently sculpted silhouettes.
  const width = sabrina ? 1.12 : 1
  tube('outfit', [[0,.79,0,.001,.001,0],[0,.83,0,.18*width,.12,0],[0,.94,0,.19*width,.115,0],[0,1.08,0,.135*width,.085,1,0,.35],[0,1.22,.012,.16*width,.115,1,2,.35],[0,1.35,.025,.205*width,.125,2],[0,1.43,0,.22,.105,2],[0,1.49,0,.10,.072,3,2,.55],[0,1.50,0,.001,.001,3]])
  if (pieces.top === 'tunic') {
    // A flared long hem, independent of trousers/skirt, weighted at waist.
    tube('outfit', [[0,.70,0,.23*width,.14,0],[0,.80,0,.21*width,.13,0],[0,.94,0,.192*width,.117,0],[0,1.08,0,.14*width,.09,1,0,.35]])
  } else if (pieces.top === 'tailcoat') {
    for (const side of [-1,1]) {
      tube('outfit', [[side*.095,.56,-.09,.018,.012,0],[side*.095,.70,-.075,.086,.045,0],[side*.09,.88,-.05,.10,.07,0],[side*.075,1.03,-.018,.085,.075,1,0,.4]])
      oval('accent', side*.125,1.39,.077,.04,.085,.022,2)
    }
  }
  if (pieces.bottom === 'skirt') {
    tube('bottom', [[0,.49,0,.29*width,.21,0],[0,.57,0,.27*width,.19,0],[0,.75,0,.21*width,.15,0],[0,.89,0,.192*width,.12,0],[0,.94,0,.18*width,.11,0]])
  }
  oval('skin', 0, 1.525, 0, .065, .09, .065, 3)
  tube('skin', [[0,1.53,0,.001,.001,4],[0,1.56,.016,.075,.068,4],[0,1.61,.018,.112,.10,4],[0,1.68,.005,.133,.111,4],[0,1.76,-.005,.13,.106,4],[0,1.82,-.01,.09,.075,4],[0,1.84,-.01,.001,.001,4]], 20)
  for (const [i, side] of ([-1, 1] as const).entries()) {
    const arm = 5 + i * 6, thigh = arm + 3
    oval('skin', side * .13, 1.675, 0, .028, .043, .025, 4)
    const eyeWidth = head.eyes === 'round' ? .026 : head.eyes === 'narrow' ? .037 : .032
    const eyeHeight = head.eyes === 'round' ? .027 : head.eyes === 'narrow' ? .012 : .019
    oval('white', side * .049, 1.704, .105, eyeWidth, eyeHeight, .016, 4)
    oval('iris', side * .049, 1.704, .118, .013, eyeHeight*.82, .008, 4)
    // Small raised pupil over the iris; all eye parts share the head joint.
    oval('dark', side * .049, 1.704, .125, .006, eyeHeight*.52, .004, 4)
    if (head.brows === 'arched') {
      oval('hair', side*.035, 1.746, .102, .018, .006, .011, 4)
      oval('hair', side*.057, 1.752, .101, .018, .006, .011, 4)
      oval('hair', side*.075, 1.741, .098, .013, .005, .01, 4)
    } else oval('hair', side*.049, 1.741, .101, .032, head.brows === 'bold' ? .012 : .006, .01, 4)
    tube('outfit', [[side*.34,.96,0,.041,.042,arm+1],[side*.32,1.09,0,.05,.05,arm+1],[side*.30,1.16,0,.056,.054,arm,arm+1,.5],[side*.26,1.31,0,.071,.066,arm],[side*.205,1.43,0,.08,.074,arm],[side*.20,1.48,0,.025,.026,arm]])
    oval('gloves', side*.35,.913,.008,.046,.079,.028,arm+2)
    oval('gloves', side*.318,.935,.025,.018,.041,.022,arm+2)
    tube('bottom', [[side*.105,.105,0,.045,.05,thigh+1],[side*.105,.32,0,.055,.06,thigh+1],[side*.105,.47,0,.068,.067,thigh,thigh+1,.5],[side*.105,.66,0,.087,.081,thigh],[side*.105,.87,0,.102,.10,thigh],[side*.105,.94,0,.076,.07,thigh]])
    oval('footwear',side*.105,.075,.04,.067,.075,.125,thigh+2)
    if (pieces.footwear === 'boots') {
      tube('footwear', [[side*.105,.105,0,.064,.07,thigh+2],[side*.105,.17,0,.069,.067,thigh+1,thigh+2,.5],[side*.105,.32,0,.075,.074,thigh+1],[side*.105,.43,0,.078,.074,thigh+1]])
      oval('accent',side*.105,.407,.067,.04,.018,.012,thigh+1)
    }
    if (sabrina) oval('accent',side*.143,1.63,.015,.014,.035,.014,4)
  }
  if (head.nose === 'button') oval('skin',0,1.66,.125,.029,.026,.028,4)
  else if (head.nose === 'long') oval('skin',0,1.665,.123,.019,.052,.043,4)
  else oval('skin',0,1.664,.119,.023,.041,.034,4)
  if (head.mouth === 'smile') {
    oval('lip',0,1.606,.105,.038,.009,.015,4)
    for (const side of [-1,1]) oval('lip',side*.034,1.614,.099,.015,.008,.013,4)
  } else oval('lip',0,1.606,.099,head.mouth === 'full' ? .048 : .043,head.mouth === 'full' ? .019 : .012,.018,4)
  if (head.beard === 'mustache' || head.beard === 'beard')
    for (const side of [-1,1]) oval('hair',side*.021,1.632,.113,.027,.011,.016,4)
  if (head.beard === 'goatee' || head.beard === 'beard')
    oval('hair',0,1.565,.066,.032,.034,.037,4)
  if (head.beard === 'beard')
    for (const side of [-1,1]) {
      oval('hair',side*.073,1.61,.065,.046,.05,.039,4)
      oval('hair',side*.042,1.574,.056,.037,.031,.035,4)
    }
  // Every style is head-joint-weighted geometry, with signature preserving
  // each character's original look. Tall styles fit beneath headwear.
  const hatted = pieces.headwear !== 'none'
  if (head.hairstyle === 'signature') {
    oval('hair',0,1.785,-.051,.147,.129,.122,4,20)
    if (sabrina) {
      for (const side of [-1,1]) {
        oval('hair',side*.115,1.70,-.055,.066,.15,.09,4)
        oval('hair',side*.125,1.54,-.044,.067,.18,.075,4)
        oval('hair',side*.095,1.42,-.056,.064,.12,.071,4)
      }
      oval('hair',-.06,1.806,.063,.095,.069,.061,4)
    } else if (slug === 'player') {
      // Plain short hair over the crown, no character streak.
      oval('hair',0,1.76,.02,.118,.07,.1,4,20)
    } else {
      oval('hair',-.105,1.736,.017,.069,.125,.09,4)
      oval('hair',.095,1.775,.041,.092,.078,.079,4)
      oval('white',.077,1.799,.09,.026,.065,.034,4)
      oval('white',.058,1.861,.009,.025,.045,.079,4)
    }
  } else if (head.hairstyle === 'buzz') {
    oval('hair',0,1.795,-.023,.131,.053,.105,4,20)
  } else if (head.hairstyle === 'bob') {
    oval('hair',0,1.785,-.052,.146,.115,.116,4,20)
    for (const side of [-1,1]) oval('hair',side*.115,1.68,-.035,.064,.116,.085,4)
    oval('hair',-.055,1.795,.07,.081,.046,.049,4)
  } else if (head.hairstyle === 'curls') {
    oval('hair',0,1.782,-.058,.139,.113,.107,4,16)
    for (let curl = 0; curl < 9; curl++) {
      const a = curl*Math.PI*2/9
      oval('hair',Math.cos(a)*.112,1.79,Math.sin(a)*.086-.026,.052,.057,.051,4,10)
    }
    oval('hair',0,1.842,-.018,.077,hatted ? .028 : .059,.092,4,12)
  } else if (head.hairstyle === 'ponytail') {
    oval('hair',0,1.787,-.05,.142,.116,.114,4,20)
    oval('hair',0,1.745,-.139,.06,.064,.064,4)
    oval('accent',0,1.685,-.163,.04,.021,.039,4)
    oval('hair',0,1.553,-.184,.055,.145,.065,4)
  } else if (head.hairstyle === 'mohawk') {
    oval('hair',0,1.812,-.013,.053,hatted ? .047 : .122,.116,4,16)
    oval('hair',0,1.761,-.092,.048,.088,.066,4)
  } else if (head.hairstyle === 'buns') {
    oval('hair',0,1.785,-.052,.143,.112,.114,4,20)
    for (const side of [-1,1]) oval('hair',side*.115,hatted ? 1.76 : 1.87,-.05,.066,.066,.066,4)
  } else if (head.hairstyle !== 'bald') {
    // Every other style by its outline: how high it stands, how far it falls, what sits on top.
    const { rise = 0, fall = 0, wide = 0, tuft } = OUTLINES[head.hairstyle] ?? {}
    oval('hair',0,hatted ? 1.785 : 1.795+rise/2,-.055,.148+wide,hatted ? .115 : .125+rise,.125,4,20)
    if (fall) for (const side of [-1,1]) oval('hair',side*(.112+wide),1.72-fall/2,-.055,.05,.06+fall/2,.085,4)
    if (fall > .1) oval('hair',0,1.72-fall/2,-.11,.12+wide,.06+fall/2,.05,4)
    if (tuft === 'tail') oval('hair',0,1.72,-.21,.05,.13,.06,4)
    if (tuft === 'side') oval('hair',.17,1.75,-.05,.045,.15,.05,4)
    if (tuft === 'pair') for (const side of [-1,1]) oval('hair',side*.2,1.7,-.06,.06,.17,.07,4)
    if (tuft === 'knots' && !hatted) for (const [x,y,z] of [[0,1.93,-.02],[-.09,1.9,-.05],[.09,1.9,-.05],[-.13,1.82,-.09],[.13,1.82,-.09],[0,1.88,-.13]] as const) oval('hair',x,y,z,.034,.03,.034,4)
    if (tuft === 'braid' && !hatted) for (const x of [-.12,-.075,-.025,.025,.075,.12]) oval('hair',x,1.9-Math.abs(x)*.5,.015,.032,.032,.035,4)
    if (tuft === 'fringe') oval('hair',.03,1.8,.06,.1,.05,.055,4)
    if (tuft === 'rolls' && !hatted) for (const side of [-1,1]) oval('hair',side*.07,1.9,.03,.058,.055,.05,4)
  }
  if (pieces.headwear === 'beret') {
    oval('headwear',-.035,1.889,-.012,.179,.057,.15,4,20)
    oval('headwear',-.035,1.949,-.012,.012,.024,.012,4)
  } else if (pieces.headwear === 'top-hat') {
    oval('headwear',0,1.867,-.008,.192,.021,.176,4,20)
    tube('headwear', [[0,1.86,-.008,.122,.116,4],[0,1.96,-.008,.118,.112,4],[0,2.02,-.008,.134,.126,4],[0,2.03,-.008,.001,.001,4]],20)
    tube('accent', [[0,1.879,-.008,.125,.119,4],[0,1.91,-.008,.123,.117,4]],20)
  }
  // Collar trim and a small character-specific pendant.
  oval('accent',0,1.435,.102,.041,.061,.019,2)
  oval('accent',0,1.075,.091,.048,.021,.013,1)
  return result
}
