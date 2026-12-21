# Pictures of 3D models in the Library

Owner feedback 2026-12-21: "Hard to tell what objects look like without
pictures." Model items in the media Library (the 3D assets library from
`tools/open-assets.mjs`, or any model in a granted folder) now show a picture
of the model on the VR tablet's Library rows and on the flat browser's tiles.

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

Unverified on a physical Quest: how long the first pictures take and whether
the brief pause is noticeable in VR.
