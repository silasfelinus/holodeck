# Beat Breaker local scoring

Scoring version 1 consumes the existing versioned chart. It uses absolute
audio position supplied by the existing player, never an independent clock.
Positive calibration compensates late input, bounded to 200 ms. Difficulty
controls timing and hit radius; compact reach scales the rendered target and
hit coordinates together. Direction, hand, position, timing and target ID
must match. Hits are single-use; incorrect swings and expired targets break
combos. Accuracy is hits divided by hits, missed targets and incorrect swings.
Pause freezes scoring; backward seek requires restart. The audio-ended event
settles outstanding notes, once. Practice is local and unranked.

Synthetic charts exercise the deterministic core only. The XR/flat controller
adapter, authorized song playback, personal best persistence, rankings and
real latency/physical comfort evidence remain in the parent integration task.
No live music, user records or service permissions are touched.
