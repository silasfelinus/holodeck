# Plunger Pop: local carnival toy foundation

This package is a private, non-rendering game controller. Equip with one stationary seated pose and optionally the room model plus wall IDs the player confirmed. It places up to three differently sized discs within a forward fan; available room geometry can block candidate targets. With no confirmed wall, the controller exposes an explicitly virtual practice panel. Its attachment never represents a physical wall.

A disc hit scores once, removes the disc and plunger, and tries another visible point. A wall miss sticks only to the face of a confirmed finite wall or the virtual practice panel. Behind a gap, blocked by furniture, and not confirmed are distinct outcomes. The controller keeps at most twenty total flying and attached plungers, evicts oldest first, and never requests a reload. Use clearShots for a player-facing cleanup of plungers; drop, tracking loss, or shared removal should call drop or trackingLost to remove the toy's entire state. When plane confirmation changes, replace its binding and discard old targets and contacts.

The renderer has not been connected. It can own these local transient visuals through the existing effect registry; no room or camera data should be saved. The two authorized prop GLBs remain separate private project assets, not committed here. The plunger model's +Y axis points toward contact and the cup rim is the pivot. The virtual foundation neither enters passthrough nor changes the headset boundary. A physical headset pass still belongs to the Hidden Worlds AR entry and room-aligned integration work.

## Local browser rehearsal

The opt-in rehearsal displays flat procedural placeholders and a synthetic panel; it does not load either private GLB. It does not link from the live Holodeck and its separate Vite config never adds the route to the standard production build. From `apps/client`, start it locally with `npx vite --config vite.plunger.config.mjs --port 5247 --strictPort`, then visit `http://127.0.0.1:5247/plunger.html`. No headset or sign-in required.

To verify the built rehearsal, run `npx vite build --config vite.plunger.config.mjs` then `npx vite preview --config vite.plunger.config.mjs --port 5247 --strictPort`. In another terminal run `node tests/plunger-pop.mjs http://127.0.0.1:5247`. Set `PLUNGER_CHROMIUM_PATH` if your Playwright browser isn't installed and you have Chrome. Browser inputs focus the booth; drop also clears targets and resets the score, while Clear all removes only plungers.
