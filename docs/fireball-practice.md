# Fireball target practice foundation

The local simulation consumes the existing deliberate gesture/button intent and
shares the Superball swept-sphere helper and toy arena bounds. It uses a fixed
20 ms tick, fixed stance-specific origin, five deterministic seeded targets,
one hit per target, a common 360 ms simulation cooldown (rounded up from the
350 ms input cooldown), an eight-projectile FIFO cap, a 1.5-second projectile
lifetime, and a 60-second practice session. Magic projectiles dissolve on
walls rather than ricocheting. Pause freezes the simulation; reset outside a
running session restores the original seeded targets and clears score and
projectiles. No player, room object, network or persistence is involved.
Reduced-effects presentation remains separate from scoring. Actual equipment,
controller/desktop adaptation, rendering and physical Quest comfort are t-042,
not part of this isolated foundation.
