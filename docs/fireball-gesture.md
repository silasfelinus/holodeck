# Fireball hands input (t-077, partial)

The renderer-neutral recognizer accepts arena-local metre coordinates with
+Z forward and a monotonic timestamp, not live room or player targets.
A grip press arms one short forward gesture (12–40 cm, 70–450 ms);
a trigger press is the low-movement alternative. Neither held buttons nor
unarmed motion repeat a cast. Both paths share a 350 ms cooldown.
Tracking loss or a sampling gap over 120 ms cancels the gesture and
requires a neutral sample before rearming. Direction must point forward.
On equip, pause, stow or disconnect the adapter discards the recognizer
state and creates a fresh one. Reduced effects suppress trails and bursts;
neither effects profile requests flashes. The runtime should apply the
setting without changing gameplay.

These thresholds are initial engineering defaults, not physical Quest 2
calibration evidence. The shared toy collision primitive from t-076 must
land before projectile and target simulation; the registry, visuals,
desktop controls, room cleanup and physical acceptance remain t-042.
