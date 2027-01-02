// Break a Leg!'s first whole machine run, as plain layout data. Every piece is an
// ordinary one from the tray, so the level designer can take it apart.
import { parseLevel } from './stunt-layout.ts'
import type { Level } from './stunt-layout.ts'

export const openReluctantPinball = (): Level => parseLevel({
  version:1,name:'The Reluctant Pinball',start:[-.58,-1.1],
  pieces:[
    // Climb in, and the spring takes it from there.
    {id:'clear-ball',kind:'ball',x:-1.24,y:0,z:-.74,turn:0},
    {id:'send-off',kind:'launcher',x:-1.24,y:0,z:-.74,turn:0,set:{speed:3}},
    // Up and over to the fork.
    {id:'up',kind:'lift',x:-1.24,y:0,z:1.22,turn:1,set:{size:[.52,2,.52],speed:1.5}},
    {id:'whoosh',kind:'tube',x:-1.24,y:0,z:.225,turn:0,set:{size:[.48,.48,1.47]}},
    {id:'down',kind:'slope',x:-.565,y:1.32,z:1.22,turn:1,set:{size:[.48,.68,.83]}},
    {id:'turn',kind:'bend',x:.095,y:1.32,z:1.215,turn:1,set:{size:[.49,.48,.49]}},
    {id:'choice',kind:'fork',x:.1,y:1.04,z:.72,turn:2,set:{size:[1.28,.76,.5]}},
    // The table drains onto the belt.
    {id:'table',kind:'deck',x:.1,y:.8627,z:-.0313,turn:0,set:{size:[2.1,.2,1.95],pitch:12}},
    {id:'flip-left',kind:'flipper',x:-.31,y:.809,z:-.4764,turn:0,set:{size:[.4,.16,.07],pitch:12}},
    {id:'flip-right',kind:'flipper',x:.51,y:.809,z:-.4764,turn:0,set:{size:[.4,.16,.07],dir:-1,pitch:12}},
    {id:'mud-pie',kind:'bumper',x:-.42,y:.9145,z:.02,turn:0,set:{size:[.16,.24,.16],coat:'mud',speed:1.5,pitch:12}},
    {id:'slime-pot',kind:'bumper',x:-.85,y:.9528,z:.2,turn:0,set:{size:[.16,.24,.16],coat:'slime',speed:1.5,pitch:12}},
    {id:'mud-pail',kind:'bumper',x:1.05,y:.9209,z:.05,turn:0,set:{size:[.16,.24,.16],coat:'mud',speed:1.5,pitch:12}},
    {id:'bullseye',kind:'target',x:.1,y:.9995,z:.42,turn:0,set:{size:[.2,.28,.06],pitch:12}},
    // Back for another go until the target is lit, then on to the wash.
    {id:'belt',kind:'lane',x:-.05,y:0,z:-.74,turn:1,set:{size:[.5,.2,1.9],trigger:'targets'}},
    {id:'wash-door',kind:'gate',x:.95,y:0,z:-.74,turn:1,set:{trigger:'targets'}},
    {id:'u1',kind:'bend',x:1.245,y:0,z:-.745,turn:1,set:{size:[.49,.48,.49]}},
    {id:'u2',kind:'bend',x:1.245,y:0,z:-1.235,turn:2,set:{size:[.49,.48,.49]}},
    // The car wash, and a soft place to land.
    {id:'brushes',kind:'brush',x:.83,y:0,z:-1.24,turn:3,set:{size:[.52,.66,.34]}},
    {id:'suds',kind:'soaper',x:.49,y:0,z:-1.24,turn:3,set:{size:[.52,.66,.34]}},
    {id:'jets',kind:'rinse',x:.15,y:0,z:-1.24,turn:3,set:{size:[.52,.66,.34]}},
    {id:'blow',kind:'dryer',x:-.19,y:0,z:-1.24,turn:3,set:{size:[.52,.66,.34]}},
    {id:'landing',kind:'crash',x:-1.1,y:0,z:-1.18,turn:0},
  ],
})
