# Circus juggling props

In Holodeck AR, open the tablet and go to **Assets → Toys**. Select a hand, then choose a **Juggling ball**, **Juggling club**, or **Juggling torch**. Stow the tablet before using a hand that carries it. Close the grip and release to toss, or tap the trigger for an easy toss. Close an empty hand close to the prop to catch it or pick it up. After a toss, summon another from the same card to set up several props.

Each prop has a different shape and holds from the hand instead of its centre. The torch is a stationary cloth-like shape, with no flame particles, flash, damage, light, or heat. The shared toy cap is 12 loose props. Juggling uses the tracked floor and any finite collision geometry already confirmed by the room; it does not find or invent new surfaces. Long props use the existing simple rounded contact proxy rather than per-end rigid-body collision.

**Put away** clears held and loose toys. Juggling props also clear on room or XR exit and if AR loses the tracked floor. Nothing is saved or shared, and there is no score. This is separate from Debbie's animations.
