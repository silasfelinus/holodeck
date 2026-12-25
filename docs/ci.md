# Holodeck checks

- A PR update runs bootstrap tests, room service and house-kit tests, plus a client typecheck and production build.
- A push to main runs the bootstrap tests.
- The full desktop and emulated Quest browser tour is independent. In GitHub **Actions → Holodeck Browser Regression → Run workflow**, select the branch or tag you intend to test. Record the resulting commit SHA and run link with release evidence.

With GitHub CLI: `gh workflow run holodeck-browser-regression.yml --ref YOUR_BRANCH`

The manual workflow still runs the same codec checks, fixed Quest emulator setup, and complete browser tour. A green automatic PR check is not evidence that the browser tour passed. Run focused feature checks on the change you made, and use the manual suite when broad integration or release verification warrants it. A physical-headset playtest is separate.
