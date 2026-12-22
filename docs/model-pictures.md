# Pictures of 3D models in the Library

Owner feedback 2026-12-21: "Hard to tell what objects look like without
pictures." Model items in the media Library (the 3D assets library from
`tools/open-assets.mjs`, or any model in a granted folder) now show a picture
of the model on the VR tablet's Library tiles and on the flat browser's tiles.

- The picture is drawn from the model file itself (`modelPicture.ts`), in a
  separate hidden 256 px canvas with its own engine, so the room's scene is not
  touched. A three-quarter view from the front and above frames the whole
  model (`modelPictureView.ts`, unit tested).
- One model is drawn at a time, only when its row or tile is shown, and the
  picture is kept in this browser's cache (`holodeck-model-pictures-v1`), so a
  model is drawn once per device. The same authorized range reads as playback
  fetch the bytes; nothing is uploaded or shared.
- Files over 12 MB keep the plain 3D tile rather than being downloaded only
  for a picture, and reading a file pauses the browser briefly, once.
  Drawing pictures on the server, so every device gets them without reading
  the file, is a later step.

## Pictures saved beside a model, and the tablet (2026-12-21)

Owner report 2026-12-21: "No pictures on anything, and clicking the objects
does not give us info, picture, option to spawn at a location". The VR tablet's
Library rows had never drawn the pictures; only the flat browser tiles and the
in-room poster wall did.

- An image beside a model named `<model>_preview.<jpg|png|webp|…>` or
  `<model>.<image>` is that model's picture (`attachModelPictures` in the media
  catalog). It is read through the same authorized content route and is not
  listed as a photo of its own. `tools/open-assets.mjs` saves Eidoverse's own
  preview renders this way (58 of 59 models; the corn cob has none), so large
  models get a picture without being downloaded to a headset.
- Models without one are still drawn in the hidden canvas when 12 MB or smaller.
- The tablet's Library shows each picture as a large tile once it has loaded.
- Pressing a model on the tablet opens its details instead of loading it: the
  picture, format and size, its folder, and after placing it the triangle count
  and size in metres. **Place in front of me** puts it on the floor about 1.6 m
  ahead of you, wherever you stand; **Move in front of me** moves it there again;
  **Remove** takes it away; **Back** returns to the list. Only you see it. The
  flat browser's tiles also place the model in front of you now, instead of in
  the Media Room.
- Placing a model for everyone in a room is the tablet's Menu > 3D models for the room
  ([tablet asset gallery](tablet-asset-gallery.md)), which needs a reviewed
  runtime copy of 10,000 triangles or fewer.

Unverified on a physical Quest: how long the first pictures take and whether
the brief pause is noticeable in VR.
