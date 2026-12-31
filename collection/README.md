# Your rooms

Put one `.exhibit.json` file per room directly in this folder. Open the standalone
museum with `npm run dev` from the project root. An empty folder shows the demo.
Adding your first room replaces the demo. To restore it, move your files outside
this folder and reload.

Rooms appear in filename order. For example, name them `01-home.exhibit.json`
and `02-away.exhibit.json`. The `slug` inside each file sets its address, such as
`/museum/home`. Use a unique `id` and `slug` for every room. Slugs use lowercase
letters, digits and single hyphens.

The optional room-level `cover` holds one JPEG, PNG or WebP as
`{fileName, dataUrl}`. The visitor overlays the room title on this image.
Without a cover only the title is used. Reordering the exhibits leaves this
choice unchanged.

The optional `captionStyle` field accepts `light` (Light spill, the default),
`note` (Field note) and `echo` (Afterimage). Empty reflections are skipped.

Each room holds 1 to 32 works in the order listed in `artifacts`. Use the
version 1.0, 1.1 or 1.2 format in `src/exhibits/types.ts`. Each work needs its own ID,
title and source. Leave unknown dates, coordinates, years and other optional
text as empty strings (`""`).

## Photo series and clips

Use version 1.2 when any exhibit contains a series. Its first image stays in
`source.dataUrl` and `source.fileName`. For the rest, add an ordered array
`source.additionalPhotos` of objects containing only `fileName` and `dataUrl`.
Omit this array on single photos and videos. One series occupies one plinth
and has one caption and treatment. Use version 1.1 for rooms with videos
and no photo series. Each video can be up to 30 seconds or 20 MiB, whichever
limit comes first. Keep videos under 45 MiB in total per room.

Use **Download room** in the creator
to generate this file. Draft backups are for reopening in the editor only.
Put only completed rooms here. A clip uses an embedded JPEG poster in
`source.dataUrl`, its original filename in `source.fileName` and an embedded
video in `source.clip.dataUrl` with `source.clip.duration` in seconds. The original
audio and metadata remain in the video. All embedded media loads with the
collection, so trim or compress longer clips before adding them.

## Photos

- An exported room can contain embedded JPEG, PNG or WebP images. Keep the
  complete `dataUrl` in the file.
- For separate images, put a copy in `public/photos/` and reference it with
  `{"kind":"url","url":"/photos/window.jpg","label":"Window"}`.
- Built-in artwork uses `procedural` and a known `plateId`. The list is in
  `src/exhibits/parse.ts`.

If a file fails validation, the museum reports its name and the field to fix.
Array positions start at zero, so `artifacts[0]` means the first work.

**Only include material you intend to share.** A published build includes
the room files' contents and every file in `public/`, even unused photos.
Keep private originals elsewhere. Rebuild with `npm run build` after changes.

## Sculpture settings

For photos, set `mediumId` to one of the six photo treatments. For video,
set `mediumId` to `film-16mm`, `noir`, `camcorder`, `clean-video`, `trichrome`
or `anamorphic`. Choose `cinema` or `depth-parallax` for `installation`.
New clips start with `film-16mm` and `depth-parallax`. Older clips without
an installation play in Cinema. Keep existing settings on saved clips
until the creator chooses a replacement.

For either medium, only `depth-parallax` takes an optional `parallax` style.
The default is `classic`. You can also choose `window`, `arc` or `multiplane`.
This example puts an unfiltered film in a brass frame.

```json
{ "mediumId": "clean-video", "installation": "depth-parallax", "parallax": "window" }
```
