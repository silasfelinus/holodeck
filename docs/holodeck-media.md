# Holodeck Media (cinema and photo browser)

**Holodeck Media** (header button, enabled once you have joined a private room)
is the visual library over the existing authorized media catalog. It has no
second index, crawler or stream path. It uses the same `/media/libraries`,
`/folders`, `/items` and `/content` routes that Serendipity's Media tab uses.

- **It opens on pictures** (owner direction 2026-12-21: "a front end that just
  shows me movies, comics, or tv, or 3D assets, or music, or mature (if set to
  show)"). Each category is one large tile with a cover from inside it. A
  category with one library opens it; one with several shows them first. Every
  library has exactly one category, worked out from what it holds
  (`packages/media-catalog/category.ts`) or set with `"category"` on its entry
  in `media-config.json`. A mature library is only ever under **Mature**, and
  that tile, its name and its picture do not exist until mature is switched on.
- **Each category has its own full-page picture**, on its tile and behind its
  gallery on the page and the tablet. Kind Robots draws them (requests in
  Conductor's `projects/art-prompts.yaml`, `holodeck-library-<category>-…`) and
  they stay on its media host, never in this repository. The room service
  fetches `images/holodeck/library/<category>.webp` once, checks that it is a
  picture, and answers `GET /media/categories/<category>/picture` only to
  someone who has that category, so Mature's follows the mature switch. Until
  one is drawn the tile shows a cover from inside the category. To change one,
  draw it again under the same name; it is picked up within six hours or when
  the room service restarts.
- **Then large tiles in one long gallery.** The room service answers
  `GET /media/libraries/<id>/gallery` with ordered tiles, the length of the
  whole list and a strip of letters for a long one (60 or more). The page lays
  the whole list out at once, shows a placeholder for every tile that has not
  arrived, and asks only for the stretch near the view, two requests at a time.
  A shelf of thirteen thousand films opens like a shelf of ten.
- **One tile per thing.** A film or an asset alone in its folder is that film
  or asset, a folder that holds only another folder opens that one, and
  television shows stay folders. In a library of 3D models the image files
  beside a model are its picture or its textures and never tiles of their own:
  `chair.glb`, `chair.fbx`, `chair_LOD1.glb` and `chair_front.png` are one
  chair.
- Album covers and posters saved beside the files (`cover.jpg`, `folder.jpg`,
  `<name>-poster.jpg`) are used in libraries that list no photos. They appear
  the next time that library is re-read.
- Tile pictures are 560 px JPEGs made on the room service (`/card`), three at a
  time with a short queue, and kept in the photo cache (up to 2 GiB, 24,000
  pictures). A tile that scrolls away before its turn is never fetched.
- Search looks through the library on screen: titles, shows, artists, albums
  and folder names.
- Movies and Television use **Radarr and Sonarr's own index** when the
  provisioning tool finds them (see below): real titles, years, runtimes,
  episode names and posters, and no slow walk of the share.
- Without Radarr/Sonarr, films and episodes are designed poster tiles with titles cleaned from file names
  (`The.Matrix.1999.1080p…` → *The Matrix · 1999*; `Show.S03E10.Blink…` →
  *Blink · Show · S3 · E10*).
- Music and spoken audio show as a numbered track list. A track plays
  privately and carries on through the rest of the folder (album or story
  series). The browser stays open so you can keep choosing; the in-room screen
  stays off. Tags (title, artist, album) are used when the file has them.
  MP3, M4A/M4B, AAC, FLAC, Ogg/Opus and WAV are indexed.
- Photos show real pictures, made small on the room service and kept in this
  browser's memory for the visit only.
- One click plays the item **privately** on the in-room cinema screen through
  the existing private-viewing grants. A video starts with sound and resumes
  where you stopped. A photo starts a slideshow over the photos in that folder
  (10 s, adjustable). A now-playing strip gives previous/next (or ±15 s),
  play/pause, interval and stop.
- Recent and resume points are kept in this browser's local storage under
  your Kind Robots account ID: opaque item IDs and display names only, never
  paths or credentials.
- **Favorites** are separate from Recent. Star a film, track, picture, model
  or comic from the library; open Favorites to see all visible items sorted by
  type, or open one type alone. The same list works on the tablet and on the
  desktop, and follows your Kind Robots account on this host. It is never
  shared with the room. The host stores up to 400 opaque references per
  account. Favorites obey the same library permissions as the catalog; while
  Mature is off or PIN-locked, the Favorites request excludes mature titles,
  covers and references without deleting those favorites.

- **Audiobooks** (owner direction 2026-12-23: "we need audiobook support for
  holodeck, preferably connected to audio bookshelf so we can sync playback. The
  folder is /pc/audiobooks"). A library named `audiobooks` that holds only sound
  has one tile per book, however many files it is in: an M4B is a book, and so is
  a folder of MP3s, with its discs in folders of their own. Opening a book reads
  it to you wherever you walk, not from the jukebox, from the place you left. It
  goes on from file to file, skips 30 seconds back or forward, steps through
  chapters or opens one from their list, scrubs along the whole book, and reads
  at 0.75× to 2×. The tablet has a page for the open book; the wall and the page
  have the same skips. Books under way show under Recent.
  - The place is saved every 15 seconds, on pause, on stop and between files.
  - `GET /media/books` answers with this account's places; `GET
    /media/books/<library>/<item>` with one book's parts, chapters and place; and
    `POST /media/books/<library>/<item>/place` takes `{ part, seconds, length? }`.
    Each part plays through the same playback grants as music.
  - Connect Audiobookshelf ([below](#audiobookshelf)) for its titles, covers,
    chapters and places. Without it a book is named after its tags or folder, its
    chapters are its files, and Holodeck keeps the places on this host.

- **3D models** (GLB, glTF, OBJ, STL, FBX, up to 256 MiB) are the third
  private playback type, next to slideshows and films (owner direction
  2026-12-18: any common format in any folder you have been given). One click
  loads the model into the room for you alone, across the room from the
  Mushroom Throne. Anything between 0.2 m and 14 m keeps its real size in
  meters; millimetre CAD files and tiny unit models are fitted to about 1.6 m.
  The now-playing strip shows the triangle count, and Stop removes it. Bytes
  come through the same authorized range reads as photo thumbnails; nothing is
  shared with the room or kept. A .gltf whose buffers or textures are separate
  files is listed but will not open; convert it to .glb. USD, Blender and
  Unreal packages are not opened here; they go through the import lane
  (docs/unreal-import.md).
- **Books, comics and text** (PDF, EPUB, CBZ, CBR, TXT and Markdown, kind
  `document`) are listed and searchable, for Holodeck and for Serendipity's
  Media tab, which reads this same catalog (Conductor serendipity t-033). A
  file is listed only after its own bytes prove the format: a `%PDF-` header,
  an EPUB's leading `mimetype` entry, a RAR signature, valid UTF-8 text under
  16 MiB, or a ZIP whose central directory (8 MiB, 10,000 entries at most) has
  only plain relative members. A ZIP with a parent or absolute path, a link,
  encryption, an unusual compression method, a script, executable, macro
  document or nested archive, or more than 256 MiB in one entry or 4 GiB in
  all, is skipped and counted, never listed. CBZ items carry their page count.
  Nothing is extracted, rendered or run while indexing. A granted reader gets
  their bytes only through the bearer-authenticated `/content` range read, with
  a type proven again from the file's first bytes (`application/pdf`,
  `application/epub+zip`, `application/vnd.comicbook+zip`,
  `application/vnd.comicbook-rar`, `text/plain` or `text/markdown`); the reader
  renders them (Serendipity t-034). They never get a playback grant. Verdicts
  are kept by file identity, so a refresh re-reads only new or changed files.
- **Comics open here** (CBZ and CBR; owner direction 2026-12-22: "we use
  kapowarr for comics, and the folder is /pc/comics"). Once
  connected, Kapowarr lists the library ([below](#kapowarr-index)): its series
  are the shelves, with its titles, issue order and covers. Without it the
  folder itself is read. A tile is the comic's own
  first page. Opening one stands a single large page in front of the reader,
  apart from the wide cinema screen, and it stays there until they have walked
  away and turn a page. Trigger or click the right half for the next page and
  the left half to go back, push the pointing hand's thumbstick sideways, or use
  the bar under the page. However it is turned, the page is seen going over
  (owner direction 2026-12-23: "I still expect a page turning animation"). In VR a hand can also take hold of it (owner direction
  2026-12-22: "I should be able to simulate grabbing and moving pages"): close
  the grip on an outer edge, at the paper or pointing at it, and pull across. The
  page rolls over with the hand; let go past a third of its width, or with a
  flick, and it turns, and otherwise it falls back. Close the grip on the middle
  or the bar to carry the comic: it faces you, the thumbstick brings it nearer or
  sends it off, and later pages and issues open there until you walk away. The page before
  and the five after load ahead, three at a time, and near the end so does the
  first page of the next issue (`comicPages.ts`); the nearest four are held as
  pictures and the rest as files, in memory only. A page that is late is asked
  for again with the comic still open; only a refusal closes it. After the last page, Next opens the next issue on the
  shelf. A comic opens where it was left, on any device
  ([YACReader](#yacreader-optional) included).
  - `GET /media/libraries/<id>/items/<comic>/pages` answers with one opaque ID
    per page, in reading order. A page ID reads, plays, shares and renews like a
    photo's, and every read goes back to the comic's own library and its grants.
  - `GET /media/libraries/<id>/items/<page>/sheet` gives a reader one whole page
    at reading size, checked once before and once after the file is read, with
    no grant (a grant took nine checks a page, one after another).
  - A CBZ is read in place, and so is a CBR: its list of pages comes from the
    archive's own headers (`rar.ts`), a page kept uncompressed is just read, and
    a compressed one goes to Windows' own `tar.exe` (libarchive) as a small
    archive of its own, so only that page crosses the network. A "solid" CBR,
    where every page needs the ones before it, is unpacked whole once, and only
    its pictures are kept, as a ZIP under `comic-pages-v1` in the private index
    folder (at most 8 GiB and 400 comics, oldest first). That can take up to 15
    minutes over a slow link; asking again joins the same run. The archiver gets
    bytes, never a path, and extracts nothing.
  - When a comic cannot be opened, `/pages` answers 403 with a `reason`
    (`damaged`, `unpack`, `missing`, `changed`, `linked`) and the library says
    it in words.
  - Elsewhere set `HOLODECK_COMIC_ARCHIVER` to a `bsdtar`; without one, CBR
    comics are left out. A file named `.cbr` that is really a ZIP, or the other
    way round, opens too.
  - Pages are shown at up to 2,400 px, more than photos, so lettering is readable.
  - `node tools/comics-setup.mjs --media D:\holodeck-media` adds the `comics`
    folder beside the other libraries, for the people who have Movies;
    `--folder` names another and `--off` takes it out.
- Holodeck's private intake stores each staged asset as `<sha256>/model.glb`
  beside one `source-<sha256>.json` receipt. The browser shows the original
  file name from that receipt (for example *nexus-lounge*) in place of the
  hash folder.

**Media stations.** The in-room screen stands in a styled station built from
simple shapes, one per Nexus Port style: *Organic display membrane* (Kind
Robots Bio-Tech Nexus, the default), *Enchanted viewing window* (Storybook
Cottage), *Wall-sized monitor* (Cyberpunk Operations), or *Plain screen*. Pick
it under **Media station** in the toolkit, or **Station** on the tablet's Looks
page. The choice is kept in this browser only and changes nothing for anyone
else. Each station is at most 24 primitives merged into four or fewer meshes
(one per material) for the Quest 2 72 FPS floor, and nothing in front of the
screen rises into the view from the spawn point.

Shared (room) sessions are unchanged; while one is active the browser asks you
to leave it before starting private viewing.

## Turning it on: Alexandria libraries

The room service only serves media once it is started with a media config
and an ID key. Make both with one command from the Holodeck checkout on the
room-service host (Node 24):

```
node tools/media-provision.mjs --out D:\holodeck-media --users <your KR user id>,<Kate's KR user id>
```

By default it reaches Alexandria over Tailscale, at `\\100.89.251.10\pc` (owner direction 2026-12-21; pass `--share \\192.168.7.172\pc` for the home address). It looks there for `movies`, `tv`,
`musicvideos`, `pictures`, `kindrobots\images`, `kindrobots\3d-assets` (3D
assets, which holds the house kit) and `music` (owner direction
2026-12-16: selective general roots, not all of `pc` or `personal`). Folders
it cannot find are skipped and listed. Use `--share` for another base and
`--only movies,tv,pictures` to pick libraries. It:

1. writes `media-config.json`, marking each library enabled and reviewed-general
   for exactly the listed user IDs;
2. creates `media-id.key` (32 random bytes) **only if it does not exist**, so
   item IDs, Recent and resume points stay stable;
3. loads the catalog with the room service's own startup loader and prints
   how many videos/photos each library holds and how long indexing took.

### Your own folders (any format, any folder)

Owner direction 2026-12-18: the media server plays any common format from any
folder you grant, not only the libraries above. Add one with `--folder`, as
many times as you like (up to 16):

```
node tools/media-provision.mjs --out D:\holodeck-media --users <ids> --folder "Unreal exports=\\100.89.251.10\pc\unreal\exports" --folder "D:\Scans"
```

- `Label=path` names the library; a bare path is named after its last folder.
- Each custom folder is its own library and lists **every kind** the catalog
  plays: photos, videos, audio, 3D models and documents, in any folder layout. It gets
  the same checks as every library (no links, hidden files or paths outside it).
- `--folder` grants it to `--users`. `--private-folder "Label=path"` grants it
  only to `--personal-users` and shows as *Private · Label*.
- A plain rerun keeps the custom folders (and their IDs, so Recent and resume
  survive) that the last run wrote. Naming any `--folder` replaces the list;
  `--clear-folders` drops them all.
- A folder inside another library becomes its own library, and its files move
  out of the parent library's listing.

The walked **Photos** and **Kind Robots art** libraries list videos and 3D
models as well as photos (phone photo folders hold clips). The first run after
this change re-indexes those two libraries once.

### Radarr and Sonarr index

Walking 13,000 films over SMB one directory at a time is what made the first
run hang. When Radarr and Sonarr run on Alexandria, the tool reads each one's
`config.xml` from the `appdata` share next to `--share` (folders `radarr`,
`binhex-radarr` or `Radarr`; the same for Sonarr), checks
`/api/v3/system/status`, and writes the API key to `radarr.key` / `sonarr.key`
in the output folder. The key is never written into `media-config.json`.
A rerun with the same `--out` reuses the Radarr and Sonarr that the last
run recorded in `media-config.json` when it cannot find them again, so a
plain rerun never falls back to walking the share. Override with `--appdata`, `--radarr <url>`, `--sonarr <url>`,
`--radarr-key-file` and `--sonarr-key-file`. If one is not found, that library
falls back to walking the share and the tool says so.

With an Arr index the room service lists files from Radarr/Sonarr (refreshed
every 30 minutes), but still opens every file on the share and checks it on
each read. A path Radarr reports outside the library folder is ignored. Posters
come through the room service, behind the same per-user authorization, at
`/media/libraries/<id>/(items|folders)/<opaque id>/poster`.

### Kapowarr index

Owner direction 2026-12-22: comics are indexed through Kapowarr's API "like we
do with sonarr and radarr". After `tools/comics-setup.mjs`, run once:

```
node tools/kapowarr-setup.mjs --media D:\holodeck-media
```

It looks for Kapowarr on port 5656 of the machine that has the shares (`--url`
names another address), takes the API key Kapowarr hands out when it has no
password or asks for it without showing it, checks the list, writes the key to
`kapowarr.key`, and gives the comics library an `arr` source. `--off` undoes it.

- Only `GET` requests are made once it is set up: `/api/volumes`, `/api/rootfolder`, one
  `/api/volumes/<id>` per volume that changed (all of them every six hours), and
  its cover. Kapowarr accepts its key only as part of the address, so those
  addresses are never logged, returned or put in an error.
- Container paths are read from the folder named like the library (`comics`),
  or else from Kapowarr's own root folder. A root folder counts only if one of
  its first files is really on the share.
- A comic Kapowarr has not matched to an issue is not listed. PDF and EPUB
  files it lists stay out of Holodeck's comics, as before.
- If Kapowarr does not answer, its last list stays; if there never was one, the
  folder is walked. Item IDs are the same either way, so reading places survive.
- The page count is not known from the listing. A file's format is still taken
  from its own first bytes when it is opened.

### Audiobookshelf

Run once, on the PC that runs the room service:

```
node tools/audiobookshelf-setup.mjs --media D:\holodeck-media
```

It adds the `audiobooks` folder beside the other libraries, for the people who
have Movies (`--folder` names another), and looks for Audiobookshelf on port
13378 of the machine that has the shares (`--url` names another address). Then
it asks for an API key without showing it (Audiobookshelf: Settings > API Keys,
for your own user), checks it, and keeps it in `audiobookshelf.json` beside
`media-config.json`. Enter without a key adds the folder alone. `--off` takes
both out again.

- A key is one person's, and only that Kind Robots account's places go to
  Audiobookshelf. Everyone else's stay in Holodeck. Run it again with `--user
  <Kind Robots name>` to add another person's own key.
- Audiobookshelf's place is the one that counts, so listening on in its app or on
  its page moves the book here too. A place saved here while it does not answer
  is sent when it does, unless something newer was heard there meanwhile.
- Holodeck writes only the place (`PATCH /api/me/progress/<book>`); Audiobookshelf
  decides from it when a book is finished. Its listening-time statistics are not
  added to.
- Container paths are read from the folder named like the library, or else from
  Audiobookshelf's own library folder. A book is listed when all of its files
  are there and in a format that plays here.
- If it does not answer, its last list stays; if there never was one, the folder
  is walked.

### Reading now: your place in comics

Owner direction 2026-12-23: "Show currently reading? Remember read?" and "we need
to remember the reading in our own holodeck, and show currently reading issues,
remember them if a later issue shows up, and let us edit the current reading list
if we don't want a volume to show up".

The room service keeps where each account is in each comic (`.comic-places` in
its private storage: opaque IDs, page and issue numbers, no names), so every
headset and browser agrees. **Reading now** on the library's front page has one
tile for each series someone is reading:

- the issue in hand, with its page, or once that is finished the **next issue**
  that was not read yet, in the order of the series;
- nothing while they are caught up. When a later issue arrives the series comes
  back by itself, first in the list, as a **New issue**;
- the x on a tile (page and tablet) takes the series off, new issues included.
  **Taken off**, the last tile, puts one back, and so does turning a page in it.
  What was read stays read.

A series is Kapowarr's volume, or else the folder and the name before the issue
number (`readComicName` in `gallery.ts`). A place also counts for another file of
the same issue, so a renamed or replaced one is still that comic. A finished
comic wears a **Read** mark, and Next on its last page opens the next issue.

### YACReader (optional)

`node tools/yacreader-setup.mjs --media D:\holodeck-media` also passes one
account's pages on to a YACReaderLibrary server, and takes over what is read
there. It looks for the server on the machine that has the shares; `--url` names
another address, `--user` says whose reading it is when several accounts may open
the comics, and `--off` forgets it. That server has no password and one reader, so
only the named account sees or changes it, from the PC alone; the address is kept
in `yacreader.json` beside `media-config.json`.

- Holodeck's own record comes first. A page is written down here before YACReader
  hears of it, a slow server is waited for a moment only, and nothing it says or
  has forgotten removes a place. The later of the two wins.
- A comic is matched by file name and size, or by a name that only one comic has.
  One that YACReader lacks, or has twice alike, stays with Holodeck.
- The only thing ever changed in it is the page (`/v2/library/<id>/comic/<id>/update`,
  as its own apps do). Reaching the last page marks the comic as read there.
- Not yet seen in step with a real server (2026-12-23).

`GET /media/comics` (`?mature=1`) lists the series being read, the ones taken off
and the IDs of what was read; `GET` and `POST /media/comics/<library>/<item>/place`
read and set one place, and `POST /media/comics/volumes/<volume>` with `shown`
takes a series off or puts it back.

### Libraries without an *arr index (music, photos, music videos)

There is no Lidarr, so Music (and Photos, Music videos, Kind Robots art) are
indexed by walking the share. Each directory listing and stat over SMB is a
network round trip, so the walk keeps 24 of them in flight at once, and tag
reads run six at a time. The same checks still run on every entry (no
symlinks or junctions, no hard links, size limits, names the share can't
resolve are skipped and counted).

### Open 3D models (Eidoverse and Poly Haven)

The 3D assets library starts with whatever is in `kindrobots\3d-assets`. One
command on the room-service host fetches the openly licensed models Holodeck
has reviewed into it, one folder per source:

```
node tools/open-assets.mjs --media D:\holodeck-media
```

- **Eidoverse**: the 59 CC0 models bundled with `anima-research/eidoverse-video`
  (about 1 GB), listed in `docs/eidoverse-source-inventory.json`. Each file is
  kept only if its size and Git blob hash match that inventory. The four
  persona avatars (`.vrm`) and the animations (`.vrma`) are not fetched: they
  are not models the viewer opens, and two avatars are CC-BY persona likenesses.
- **Poly Haven**: four CC0 props at 1k textures (`fern_02`, `potted_plant_02`,
  `painted_wooden_bench`, `planter_pot_clay`), packed into single GLBs after
  every source file matches Poly Haven's own size and MD5.

Eidoverse's own preview render of each model is saved beside it as
`<model>_preview.jpg` and shown as that model's picture ([model pictures](model-pictures.md)).
Each folder gets a `receipt.json` with the source, licence and SHA-256 of every
file. A rerun fetches only what is missing or damaged; `--only poly-haven`
picks a set, `--max-mb 32` leaves out larger Eidoverse models, `--list` shows
what would be fetched, and `--to <folder>` names the 3D assets folder directly.
If the media setup has no 3D assets library yet (the folder did not exist when
`media-provision` ran), the tool creates the folder beside `kindrobots\images`,
adds the library for the same users, and asks for a restart with `holodeck-up` (never `pm2 restart` on Windows: pm2
can lose the copy it has just started, and `holodeck-up` then refuses to touch it).

On the tablet: Library, 3D assets, then the Eidoverse or Poly
Haven folder. Pressing a model shows its picture and details, and **Place in
front of me** puts it on the floor ahead of you, for you alone, at real size.
If the folder cannot be reached, the tool prints Windows' own reason; if the
home address stops answering, name the folder on the Tailscale address with
`--to \\100.89.251.10\pc\kindrobots\3d-assets`. These are
private playback items. Placing a model in a room for everyone still goes
through the Kind Robots mesh catalogue ([tablet asset gallery](tablet-asset-gallery.md)),
which needs an approved copy of 10,000 triangles or fewer; most of these are
larger and have not been through that step. Nothing here is committed to Git
or published. Not tried on a headset: the largest Eidoverse models (up to
90 MB) may be slow or fail to open on a Quest 2.

### Saved indexes (library mode)

Measured on Ferngrotto over Tailscale, 2026-12-18: Movies (Radarr) 15 s,
Television (Sonarr, 126,000 episodes) 90 s, but the walked libraries took
14 min (Photos), 26 min (Kind Robots art) and 33 min (Music). So the tool
writes `indexDir` (`<out>\index`) into the config, which turns on library
mode in the room service:

- each library's index is saved there (`<library>.index`, signed with the ID
  key, relative paths only) and loaded at startup, so a restart does not walk
  anything again;
- a stale index keeps being served while one refresh at a time runs in the
  background: walked libraries once a day (`walkSnapshotMs`), Radarr/Sonarr
  every 30 minutes (`snapshotMs`), and only when someone is browsing;
- a small walked library (2,000 files and folders or fewer, such as 3D assets
  or a custom folder) is walked again after a minute instead, and the browse
  waits up to four seconds for that walk, so a file delivered into it shows
  the next time the library is opened, with no restart;
- a refresh keeps the tags of unchanged audio files, so only new music is read;
- a library with no index yet answers "still being indexed" instead of
  hanging;
- a saved index is ignored if it was altered or if the library layout changed
  (for example a new separately granted folder inside it).

Authorization is still checked on every request and every file is still
verified on every read, so a stale listing can only name a file that then
refuses to open. Without `indexDir` the catalog keeps its strict
never-serve-expired cache.

For media reads, Kind Robots' answer to who someone is serves for five seconds
(`packages/kr-adapter/brief-identity.ts`), so a withdrawn sign-in stops media at
most that much later. A page or a tile used to ask several times over, and the
city's billboards some twenty times a second, which held up everything else.
Only a yes is kept. Room commands, the desktop and accounts still ask each time.
The billboards also ask for no new pictures while someone reads a comic in the
city, and
a playing film, song or comic is renewed two minutes early and asked about again
when there is no answer, so one missed check no longer ends it.

### Mature audio (opt-in)

Owner direction 2026-12-18: the mature audio stories in
`personal/silas/literotica` are supported as their own **Mature audio**
library. It exists only when you name who may hear it:

```
--literotica-users silasfelinus
```

The tool finds it at `\\<host>\personal\silas\literotica` (next to the `pc`
share; override with `--personal-share`).

### Personal libraries (opt-in)

Owner direction 2026-12-18: the owner's own adult folders under
`personal/silas` are supported, each as its own library, only for the users
named with:

```
--personal-users silasfelinus
```

Image libraries: graphic novels, graphic archive, nhent. Video libraries, from
the personal video folder: 3D, vids, hentai, Mega Hentai, arthouse, iPhone,
parody. Folder names are matched loosely (case, spaces, plurals); the tool
prints the folder each library resolved to, any it did not find, and any other
folder in the personal video folder that it left alone. Without the flag
nothing personal is configured, and nobody listed only in `--users` can see
these. `kindrobots/private` is not configured. 3D files play as flat
side-by-side video for now.

### Jellyfin titles and artwork (opt-in)

Owner direction 2026-12-21: "We also have Jellyfin if it offers api, that would
allow us to access an index of all mature content". It does. Once, on the PC
that runs the room service:

```
git pull; node tools/jellyfin-setup.mjs --media D:\holodeck-media; node tools/holodeck-up.mjs --media D:\holodeck-media
```

The tool finds Jellyfin on the machine that has the shares, asks for an API key
(Jellyfin: **Dashboard > API Keys > +**) without showing it, checks it, says how
much of each library Jellyfin has, and writes `jellyfin.json` beside
`media-config.json`. `--url` names another address; `--off` forgets it.

- It is for the video libraries the catalog walks itself: the personal and
  other mature shelves, music videos and added folders. Movies and Television
  keep using Radarr and Sonarr.
- The files on the share stay the list. Jellyfin adds a title, a year and a
  picture to a file that is there, matched on the file's name and the folders
  above it, because Jellyfin sees the share under a path of its own. Something
  only Jellyfin has cannot be played here and is not named. Two entries that
  fit a file equally well are both left out.
- A shelf whose pictures are mostly posters is shown as posters.
- Who may see a library, and the mature switch and PIN, are decided as before,
  for the pictures too: they are proxied, and Jellyfin is never linked.
- Read only: the room service lists items and reads pictures, nothing else
  (`packages/media-catalog/jellyfin.ts`). The listing is refreshed every half
  hour in the background. When Jellyfin is away, what was known stays; when it
  was never set up, or its setting is broken, libraries keep their file names.

### Plex: places, watched marks, Watchlist, collections and genres (opt-in)

Owner request 2026-12-23: "can we actually get synced with plex playtimes?
Watchlist? Categories?" (t-137). Once, on the PC that runs the room service:

```
git pull; node tools/plex-setup.mjs --media D:\holodeck-media; node tools/holodeck-up.mjs --media D:\holodeck-media
```

The tool shows a four-character code to type at plex.tv/link while signed in to
Plex. Nobody copies a token. It finds the Plex server beside the shares (`--url`
names another address), says which libraries it has, and writes `plex.json`
beside `media-config.json`. The link belongs to one Kind Robots account: the one
the personal shelves belong to, or `--user <number>`. Someone else links their
own Plex with their own `--user`; nobody sees or changes another person's
places. `--off` forgets it, and Plex lists it as Holodeck under Authorized
Devices.

- The files here stay the list. A film or episode is matched to Plex by its
  file name and the folders above it. A file Plex does not know, or a film split
  over several files, keeps this device's own place as before.
- **Places.** Opening a film asks Plex where it was left (four seconds at most)
  and goes on from the later of that and this device's own. While it plays, Plex
  hears every ten seconds, and at once on a pause or a stop. The first minute is
  not reported. A place Plex did not take is kept in memory and sent again within
  a minute or so, unless Plex has a newer one by then. A film that began without
  Plex's place does not write over it until it has passed it.
- **Watched.** A film stopped in its last 5% counts once. A tick marks it, and a
  show says how many episodes are left.
- **Watchlist.** It lives with Plex, not on the server in the house, so it needs
  the internet. The bookmark on a film or show adds and removes it. A title that
  is not in a library here is shown as such and does not play. A title only
  Plex's old agents know has no bookmark.
- **Collections and genres** are shelves on the Plex page, with Continue
  watching. One that holds nothing that opens here is not named.
- Mature libraries take no part: nothing in them is matched, reported, named or
  bookmarked, whatever the mature switch says.
- The listing is refreshed every half hour, collections and genres every six
  hours, and what was watched last once a minute while someone browses. When Plex
  is away, what was known stays and films play as before.
- Shared room sessions are not reported, only private viewing.

Plex documents its server API at developer.plex.tv. The Watchlist calls are not
documented there; they are the ones the open source python-plexapi uses, so a
change at Plex can break them without notice.

### Adult genre libraries

Owner direction 2026-12-18: `movies/sensual`, `movies/animation_mature`,
`movies/cinemax` and `movies/b-movie` are mature art films, not pornography.
Each becomes its own library (**Movies · Sensual**, **Movies · Mature
animation**, **Movies · Cinemax**, **Movies · B-movies**), granted only to the
listed adults. Those folders are left out of **Movies**, so a child account
added to Movies later never sees them.

Then set `HOLODECK_MEDIA_CONFIG` and `HOLODECK_MEDIA_ID_KEY_FILE` to the two
printed paths on the room service and restart it. TLS must already be
configured (media is refused without it). The output folder must be outside
every library. The tool refuses otherwise.

## Known limits

- Books (`pc/books`, PDF and EPUB) are not in the browser yet; Serendipity's
  reader opens them. PDF comics are not either.
- MP4 (H.264/AAC) and WebM play directly in Chrome and on Quest. Anything
  else (most MKV, HEVC or 10-bit video, AC3/DTS audio) plays through the
  conversion below when it is turned on, and shows "needs conversion" when it
  is not.
- Without Radarr/Sonarr, video tiles are designed posters, not frames from the film.
- Sidecar SRT/WebVTT files and text subtitles embedded in MKV or MP4 both
  appear as CC tracks (see below). Bitmap tracks such as PGS stay unread.
- HEIC/HEIF photos are indexed and shown as JPEG previews when the host can
  decode them.
- Every joined room has a **poster wall**: the same library on a 3.8 m
  panel where the picture goes, as large pictures in one long gallery. In VR,
  point and pull the trigger to open something; hold the trigger and pull to
  move the pictures, let go while moving to flick them, or push that hand's
  thumbstick (it does not teleport or walk while it points at the pictures).
  The strip on the right jumps through a long list, by letter where it has
  letters. On a desktop, click and use the mouse wheel. **‹ Back** goes up;
  playback buttons appear along the foot while something plays.
- **Big screen** on the tablet's Library page calls the wall to where you
  stand, in any room, at eye height; **Put away** sends it back. It also goes
  back when something opens on the screen or you walk away from it.
  Otherwise, while something is on the screen, the wall moves to the right of
  it, turned toward the entrance. It opens things exactly as the browser does,
  so who may see what is unchanged.
- Every joined room also has a **jukebox**, to the left of the entrance.
  It has the cover, the track and its time, every playback button, the volume, and
  shelves of its own for albums, playlists, artists, favorites and the queue;
  **Library** opens the rest on the poster wall. Point at it, click it or touch it
  ([world-player.md](world-player.md)). The music goes with you, in stereo, wherever
  you walk ([music-player.md](music-player.md)).
- **Shuffle play** starts a random item from the whole Music index, not the
  folder or search on screen. Press it again to pick a different item when
  there is one. It is on the page, with **Auto-next** (on by default). The
  tablet's **Media** tab has **Shuffle my music**, scrub, previous/next, play/pause and stop. The mature-audio source is
  never selected by default and only appears when the room service lists
  that provisioned library for your account. A source change does not
  start audio; press Shuffle to use it. The source resets on leaving.
- The browser is a page overlay on desktop. The creator tablet's **Library** tab, in VR and
  beside the picture on [the page](flat-page.md), is the same browser with the whole tablet face for pictures:
  categories first, then posters four across or albums and assets three
  across, scrolling the same three ways as the wall. Coming back up lands
  where you left. A film, photo (slideshow over its folder) or track opens on
  a press; a 3D model opens its details, with a large picture and **Place in
  front of me**. **Media ▸** leads to the player, the mature switch and
  the rest of the tablet.
- **The tablet's Media tab** (`mediaTablet.ts`): Music, Movies, TV, Videos and Photos along the top, each opening that
  shelf. Under them what is on, with a timeline, back, play or pause, next and stop, and its own keys: a film's
  volume, subtitles and 3D formats; how long each picture of a slideshow stays; music's shuffle, repeat, star, queue
  and volume. Music goes on beside pictures and has its own keys there. Then how strongly the effects of the place
  answer, with the way to all of them, and the theatre screen in a music world or the big screen elsewhere. Fit and
  zoom are on the flat page.
- Only tiles in view are drawn. Pictures are decoded at the size they are
  shown (256 to 512 px wide) and at most 56 MB of them are kept; the wall
  slides five painted bands and repaints at most one a frame, and the tablet
  redraws only while something on it changes.
- In VR your hands are bright jointed gloves whose fingers follow the
  trigger (index) and grip (other fingers). A help card appears in front of
  you for 20 seconds on entering VR, with the controls, the room, whether each
  controller is ready to teleport, and the build; click the left thumbstick once
  to show or hide it (in the Infinite Gallery that click works its board instead). The page footer shows the same build (the Holodeck
  commit), in amber when the server was started before the last pull.
- On Quest 2 and Quest 3 controllers, left **X** plays or pauses and,
  pressed twice, skips ahead (next photo, next track, or 15 s in a film) for
  private playback. **B** or **Y** on either hand opens and closes the tablet,
  and held down it is the microphone once voice is joined.
- A library over 250,000 files and folders reports "could not be indexed".
  Split it with `--only` or narrower folders.

## 3D and 180°/360° video

Side by side and top and bottom 3D, and 180°/360° video, play from the same libraries; see [3D and 180°/360° video](stereo-video.md).

## Subtitles

A video's sidecar subtitle files show up as a **CC** button in the
now-playing strip, **Subtitles** in the shared media panel and on the tablet's
Media tab. Subtitles start off; each press steps through the video's tracks
and back to off. The language you pick carries on to the next video you open
in the same visit.

- Files sit beside the video with the same name: `Movie.srt`, `Movie.en.srt`,
  `Movie.eng.forced.srt`, `Movie.English.SDH.vtt`. SRT and WebVTT, up to 2 MiB,
  UTF-8, UTF-16 or Windows-1252.
- Text tracks stored inside the video itself (SubRip, WebVTT, ASS, MOV text)
  are listed after the sidecars. The room service extracts one track at a
  time through the host FFmpeg, then applies the same plain-text cue rules.
- The room service finds them at request time in the video's own folder,
  under the same rules as media files: no links, hidden files, hard links or
  paths outside the library, and the viewer's library access is checked
  before and after each read. Track IDs are opaque; file names never leave
  the service.
- The service parses each file into plain-text cues (at most 3 lines and 320
  characters each). Styling tags and ASS overrides are stripped, so nothing
  in a subtitle file is ever interpreted as markup.
- The in-room screen draws the caption onto its own frame in a dark band
  (34 px text on the 576 px screen). Desktop and fullscreen playback show the
  same cues as an escaped native text track.
- Shared room sessions: each member loads subtitles with their own library
  access and chooses them independently.

Routes, bearer-authorized like the rest of the catalog:
`GET /media/libraries/<id>/items/<opaque id>/subtitles` lists tracks and
`GET /media/libraries/<id>/items/<opaque id>/subtitles/<track id>` returns cues.

## Films the browser cannot play: local conversion

Turn it on by giving the room service an absolute FFmpeg path, then restart it:

```
HOLODECK_VIDEO_FFMPEG=C:\ffmpeg\bin\ffmpeg.exe
```

When a film can't play directly, the browser asks the room service to convert
it, privately, for that viewer only. The now-playing strip says "converted".

- FFmpeg reads the film only through a one-use loopback address on the room
  service, backed by the same verified, re-authorized range reads as direct
  playback. It never gets a share path.
- Chrome and the Quest browser get MP4: H.264 video is copied untouched and
  only the audio is converted (cheap); other video is re-encoded to H.264 at up
  to 720p with two encoder threads, which is above the 1024×576 in-room screen
  and leaves room for the room service and ComfyUI. Audio becomes stereo AAC.
- Browsers without H.264 (open-source Chromium, as in CI) get WebM instead:
  VP8/VP9 video copied, anything else re-encoded to VP8 in real-time mode, Opus
  audio.
- Converted playback still drops embedded subtitle packets from the video
  stream; the CC list reads those tracks from the original file.
- Seeking (±15 s, the seek box, resume points) starts a new stream at the film
  position; the previous one stops. Starting takes a few seconds.
- One converted film per viewer and at most two conversions at once on the
  host. Stopping, leaving or losing access ends the stream.

### Default-off maturity on each device

Holodeck starts with mature media off. Eligible signed-in users can opt in from
Holodeck Media or from the **Media** tab of the tablet. Set PIN adds an
optional lock of 4 to 6 digits, stored per account in this browser/headset. A refresh
or sign-out turns the setting off, and turning it off never requires a PIN.
Hiding mature media also stops its playback. A PIN does not change or replace
server-side library access; it is an in-app preference, not parental controls
for the signed-in account, the desktop stream, or other apps.

For a mature library, the room service checks both its explicit list of
accounts and Kind Robots' own mature-content setting. It reads the authorized
companion catalog to get that setting (Sabrina is returned only when Kind
Robots allows mature), and an error or missing answer always means no.
The result is scoped to the signed-in session and cached for at most ten
seconds. Holodeck's optional PIN only narrows this authorization. Legacy
adult genres, personal shelves and Mature Audio are recognized without
regenerating your configuration. To classify a newly added private folder,
use `--mature-folder "Label=path"` with `--personal-users`.

To take an item off **Recent**, use the × on its tile or at the right end of
its row on the XR tablet's Recent list. Its resume point is forgotten, but
the file and the other Recent entries are untouched.

### Public Media Room lobby

Guests (including signed-in viewers without Family/Admin authorization) can
enter the lobby, filter titles and browse in the headset's Library tab or
on the flat page. Regular guest listings have no play path. The two public
exceptions are an image explicitly marked Public Art and **Classic Shuffle**,
which chooses a different eligible edition when the shelf has more than one.
Regular playback still uses the original authenticated service and per-library
grants; neither the guest catalog nor its playback endpoint calls that service.

Public model previews use this same curated drop. Mark an explicitly published
non-adult model with `"kind":"model", "preview":"model"`, a link to its rights
record in `rights` and the lowercase hex digest in `sha256` for the exact file.
Put that exact file in `Models/<public-id>.glb` beneath the drop. The server checks
the digest and shape before releasing any bytes. The local viewer rotates and
closes one preview without room placement, files from a private index or a
room/account write. An ordinary model listing without `preview` is browse-only.
This first path accepts static self-contained triangle GLBs (2 MiB, up to 20,000
triangles), no textures, animations, external references or loader extensions.
It does not publish any files or derive public visibility from movie ratings.
Existing local Effects controls stay available; ordinary titles still don't get
a guest play button.
On Ferngrotto, the launcher points Vite to `guest-media` inside the media
configuration directory. That directory is a **separate, curated public
drop**, not a private library or an Alexandria mount. Make it operator-only
for writes. Publish only non-sensitive titles you mean to show publicly.
A missing catalog starts empty and never falls back to a private listing.
The server sends only the approved rows, no filesystem paths, IDs from the
private index, artwork from a private poster cache, or credentials.

Example `guest-media/catalog.json` (replace the placeholder with the rights
record for the **exact** copy you make available, including its audio):

```json
{"version":1,"entries":[
 {"id":"metadata-only","visibility":"public","maturity":"general","shelf":"Films","title":"A title to browse","kind":"video"},
 {"id":"reviewed-classic","visibility":"public","maturity":"general","shelf":"Classic","title":"A reviewed edition","kind":"video","play":"classic","rights":"https://www.example.org/rights-record-for-this-edition"}
]}
```

Copy only the reviewed playable edition into `guest-media/Classic/<id>.mp4`,
preferably H.264/AAC with fast start. For a WebM edition, set
`format:"webm"` and use `Classic/<id>.webm` instead. An image the operator is entitled to
publish uses `shelf:"Public Art", kind:"image", play:"art"` and
`guest-media/Art/<id>.webp`, with its rights/source record. Use actual copies
rather than symlinks, junctions, or hardlinks, and never point the guest drop
at a private directory. A Classic genre label alone is not rights evidence.


### Private photo derivatives

With a provisioned persistent index, the room service stores generated JPEGs
under its validated local index directory in `photo-previews-v1` (outside all
library roots). Library tiles request a maximum 560px card and the Infinite
Gallery a maximum 360px thumbnail, not original file ranges. Private and shared playback grants prefer a maximum 1600px preview;
the cinema controls offer **Original quality** for an explicit full image.
Unsupported conversion falls back to authorized original playback.

The converter uses `HOLODECK_IMAGE_FFMPEG`, the configured video or desktop
FFmpeg, or the host's existing `ffmpeg` on PATH. It has three lanes for
tile pictures, a separate one for clicked photos, fixed pixel and byte budgets, a
15-second encoder deadline and a 2 GiB / 24,000-file derivative limit. It never changes original
files. Every cache hit revalidates the source fingerprint and current viewer
authorization; URLs alone do not grant access. Playback previews additionally
require the existing cookie-authenticated grant and shared scope when applicable.
A missing index or unavailable converter leaves thumbnails ungenerated rather
than downloading the originals to make them in the browser.

After a private slideshow preview loads, the browser may request warming of
only the next image. This POST delivers no image bytes and creates no playback
grant; it uses the same live authorization and source-version checks as
ordinary photo delivery. The server allows one speculative conversion globally,
with a 500 ms minimum interval, 8 MiB source cap, and 10 second best-effort
deadline. Clicking or closing a photo cancels speculative work; an already
in-flight share read may finish, but subsequent reads and conversion stop.
Unknown or unsupported source types retain the normal original playback path.
