# Virtual circus magic props

On the Holodeck tablet, open **Assets → Toys**.

- **Magic top hat:** equip it in one hand, stow the tablet if it occupies the other, close that empty hand inside the brim and lift. Or set the hat down, on a table or the floor: it stands on its crown and can be reached into there, so one hand is enough. Trigger or a desktop click makes the next thing climb out by itself.
  - Two dozen things are in it, and each stays until it is put away. Every one can be held, thrown and set down, and the trigger or a click while it is held is its own trick. On the page, G over a thing takes it up and G again lets it go.
  - Six can be out at once. The next one sends the oldest away; what is in a hand is never taken from it.
  - Dropping or throwing a thing back into the hat puts it away.
  - Everything ordinary comes before anything comes twice. A few are rare (the same odds and the same Settings choice of often, sometimes or never as the other rare things), a few belong to a time of year or to the night, and two wait for something else to have happened. This page does not say which. `packages/toys/hatSurprises.ts` does, and spoils it.
  - What has been seen stays on this device. There is no scoring, payment or inventory.
- **Stage puffer:** tap the trigger or click once for a brief cartoon puff. Holding it down does not repeat. The soft glow and wisps use the existing AR effects opacity and motion policy. No fire, heat, fuel, physical damage, microphone access, or sound recognition.

Put away stows props and ends their effects. Clear all FX ends the puffs; what came out of the hat is a toy and not an effect, and stays. Toy state clears on XR or room exit or loss of a tracked AR floor. Long and short presses use the existing grip controls; a hat that lies on its side or is in the air cannot be reached into.

## What a surprise is

| | where |
| --- | --- |
| what there is, when it comes, how big and how heavy | `packages/toys/hatSurprises.ts` |
| what each does by itself, in a hand and when its trick is asked for | `packages/toys/hatLives.ts`, checked in `test/hat-surprises.test.ts` |
| its shape, until it has a model | `packages/toys/hatShapes.ts` |
| keeping, drawing and hearing them, and how the other toys meet them ([contact](toy-contact.md)) | `apps/client/src/toySurprises.ts` |
| its model | `apps/client/src/toyModels.ts` |

`body` says what each one wears. `plain` is simple enough for code to be the finished thing (a ball, a card, a cloud). `mesh` wears an approved Kind Robots model, and the code shape only shows until that has come. `code` is a stand-in that still waits for a model. A model approved in the catalog under the key `hat-<id>` replaces a stand-in by itself, with no change here; it has to look along +z and stand upright. The teeth, the umbrella, the pumpkin and the owl come apart as they move, so they wait for models in parts (Conductor holodeck/t-247) and take no whole one. The gloves are one glove, and the other is its mirror image.
