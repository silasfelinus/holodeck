# Inviting friends

A room's owner can ask friends over with a link. They need no account: they open it
on a phone, a computer or a headset's browser, say what they are called, and are in.

## For the owner

Sign in to your own room. Then, on the page, *More > Invite friends*; in a headset,
the tablet's *Media > Friends*. It is the same page of the same tablet.

- **Make an invite link**, then **Copy link** and paste it to a friend. On a phone
  **Send…** opens the phone's own way to pass it on.
- **Said aloud:** the page shows the address and a code of eight letters. A friend
  goes to the address and types the code under *Invite code & more*.
- **To a WizBattle match:** *Invite* in the match's lobby makes the link and copies
  it in one press, and it leads straight to that match. So does *Copy link* on the
  tablet while you are in one.
- **Who is here:** friends are listed by the name they gave. **Out** shows one out
  and ends the link, because they could otherwise come straight back by it.
- **Turn link off:** nobody new comes in by it. Whoever is in stays.

A link is good for a week, for any number of friends, eight in the room at once. A
room has one at a time. Holodeck sends it to nobody: the owner does.

**The room is open to friends only while its owner is in it.** Before that they wait
at the door and go in by themselves when the owner comes; when the owner has been
gone for two minutes they are back at the door.

## What a friend sees

1. A card: "Robin invited you", a box for a name, and *Come in*.
2. The room, or the match when the link was to one.
3. Loading the page again brings them back in under the same name. *Leave room* is
   the end of the visit for that browser tab.

## What a friend can reach

| Can | Cannot |
| --- | --- |
| See the shared room and what stands in it, and walk everywhere | Change, move or place anything in it |
| Be seen by the others and see them, in a look made up for them | See who else has access to the room |
| Read and write the room's text chat, marked "(guest)" | Voice (see below) |
| Open, join and play WizBattle and Finders Keepers | The family's names on a records board, or a record of their own |
| Play alone: the city, the toys, the couch | Kind Robots games, toy scores, the guestbook, songs that are saved |
| What the public page shows anybody already | Any media library, music somebody plays for the room, *Watch together*, the PC's desktop, Steam, audiobooks, saved art and layouts |

Anybody with the link can come in while it works, so a link is as private as the
people it was sent to. *Who is here* shows everybody who has.

**Voice is for accounts on the same network.** It connects browsers to each other
directly, without a relay (docs/private-voice.md), so it would neither reach a
friend far away nor keep network addresses to the household. Friends far away can
type, or call each other some other way.

## How it works

`packages/scene-protocol/guests.ts` has the code, the link and the messages, for the
page and the service alike; `apps/room-service/guests.ts` keeps the links
(`invites.json` in the rooms' folder) and the guests (in memory).

- **The link** is `https://ADDRESS/?match=TABLE#invite=CODE`, with `match` only for a
  match. The code is in the fragment, which a browser sends to no server; the page
  takes it out of the address bar and keeps it for that tab.
- **The door** is `POST /rooms/guest`: `look` says who invites, `enter` gives a
  random key, kept in the page's memory. After sixty wrong codes in a minute nobody
  can try for the rest of it. There are 31 to the power of 8 codes.
- **A guest is not an account.** Their number begins at 2 to the power of 52, and
  their key is not a Kind Robots session, so everything that asks Kind Robots who
  somebody is refuses them. `service.ts` opens to them by name what the table above
  says: the ticket and the socket, their pose, chat, the room's own models, and the
  two games. A new route or a new message refuses guests unless it is opened too.
- **Games** meet guests in `live-games.ts` with `may: () => false`: no household
  names on a board, no records and nothing earned.
- **Who is here** is a message of its own (`company`), with the link in it for the
  owner only.

## Checked, and not

The room service's integration test tries every route with a guest's key. The browser
smoke has a second browser without an account come in by a link, talk, load the page
again and be shown out, and an emulated Quest asks one to its match. Two real people
on two networks have not tried it, nor a real headset at either end.
