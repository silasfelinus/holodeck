# Superball toy practice (t-076)

The isolated local simulation uses fixed 20 ms ticks, five seeded stationary
targets, six cycling colors, a bounded forward-only launch, a fixed launch
origin, toy gravity and damped wall reflections. Swept sphere intersections
follow each actual reflected segment. The arena is separate from players and
persistent room objects. A successful hit removes the ball and marks its
target once; ricochets earn a small bonus. Reset while stopped restores the
same targets. Pause freezes time. No persistent scores or movement.

Limits: 24 balls, 4-tick cooldown, 300-tick lifetime, 8 bounces, 4 segments
per tick per ball, 5 targets, 9000-tick session. The shared toy collision
helper can be reused for fireball hands without adding another geometry
implementation. Tests exercise deterministic replay, bounds, cooldown,
collision, reset and expiry. Actual tool registry, visuals, input adapters,
effects settings, XR comfort and room exit cleanup belong to t-042.
