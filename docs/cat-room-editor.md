# Cat Room starter editor

Open Holodeck with `?start=cat-room`. Open the tablet, then **Places → Edit Cat Room**. No headset scan is needed. In VR, open the same tablet with the normal controller gesture.

- **Add box** starts with a pass-through guide. Previous and Next select pieces; the selected box is outlined.
- Adjust width, height, depth, left/right, front/back or lift in 0.10 metre steps. **Make solid** turns the piece into a visible block that participates in virtual collisions. **Make open** gives a non-colliding guide, visible only while editing; it does not cut an opening in another wall. Use separate solid segments around an opening.
- **Edit walls** adjusts all four walls and the ceiling independently. The floor follows the walls. Edits that would intersect the entrance, an existing box or the viewer are refused.
- **Save layout** writes one layout to this browser profile. It returns automatically the next time this profile opens the Cat Room. **Load last save** reverts unsaved changes. Remove only changes the draft until saved.
- **Export saved** downloads the last saved layout as `holodeck-cat-room-layout.json`. Save recent edits first. In VR, exit to the browser, reopen the Cat Room editor if needed, and use **Export saved** there. The JSON contains only the wall bounds and box geometry, not scans, photos, or account details. Share it only if you want someone to see your layout.
- Saves do not sync between devices or accounts and should only be made in your own browser profile. No scan, photo or geometry is uploaded. The couch and other rooms are unchanged. The editor is not for headset tracking boundaries or AR alignment. Break a Leg pieces are separate work.
