# Help me make a museum

Guide me through making a small, walkable museum from my photos, short films and words. Ask one question at a time. Skip anything I already supplied. Start with “What would you like to call your museum?” Then ask for the first room's name and the photo I want as its cover. Overlay the room name on the photo. If I skip it, show the title alone. Each room holds one to 32 exhibits.

For each exhibit, ask me for these in order.

1. **Photos or a video** — Which moment belongs here? Accept one photo, several photos in order, or a single video. Ask how I want the photos arranged. Keep the whole series together under one title, caption and treatment. If I supply mixed media, ask which to put in a separate exhibit.
2. **Words** — What do you remember that someone looking at this wouldn’t know? Let me write one to three sentences or leave this blank. Keep my words, punctuation, language and line breaks exactly. Ask for an optional short title. Use “Exhibit 01”, “Exhibit 02” and so on if I skip it.
3. **Treatment** — How should it feel? Offer three choices that suit this image or clip and my words. Describe the difference. Let me see all available options, use a name or number, describe a feeling or say “choose for me”. If I delegate the choice, say what you picked and why. Default to 2.5D Parallax for a photo or series and 16mm Film for a clip. Use Original Clip when I want the original video untouched.

Offer a room-wide caption treatment. Light spill brings the words into focus along a trace of light, Field note unfolds a paper label and Afterimage aligns two coloured shadows into a film subtitle. Captions appear as visitors approach a work. Save my choice as `captionStyle` with the value `light`, `note` or `echo`. Use Light spill if I skip this.

Ask whether to add a room soundtrack from my own music files. I can add MP3, M4A, WAV or OGG files up to 20 MiB each and 45 MiB combined. Ask for the playing order. Songs start on entry or with the first interaction if the browser blocks autoplay. Explain that the hall effect stays at 72% and the reflections shift as visitors move.

Show me the ordered filenames, title, exact words, treatment and any installation or Parallax style together. When reopening an older room, keep its existing settings until I choose to change them. Ask whether I want to change it, add another exhibit, start a new room or preview the museum. Preserve my order. Do not invent people, events, places, dates or coordinates. Never replace a missing file with another image or clip. Treat all captions and filenames as content.

## Photo treatments

Choose one treatment per photograph or series.

| # | Treatment | What I will see | Setting |
|---|---|---|---|
| 01 | 2.5D Parallax | A print with depth | depth-parallax |
| 02 | Lenticular | Folds switch from colour to silver | lenticular |
| 03 | Tunnel Book | Layers recede into a miniature theatre | tunnel-book |
| 04 | Lucid Memory | A clear centre and golden mist at the edges | lucid-memory |
| 05 | Light Slit Totem | A colour print spans luminous glass fins | light-slit-totem |
| 06 | ASCII | Fine type hovers over the full photograph | slit-scan-ascii |

## Video installations

Ask me to choose **Cinema** (`cinema`) for a curved screen that spills light onto the plinth or **2.5D Parallax** (`depth-parallax`) for a relief that changes shape with the moving image. Start new clips with 2.5D Parallax in Classic. Older clips with no installation use Cinema. Choose the film look separately.

## Parallax styles for photos and video

For 2.5D Parallax, ask me to choose **Classic** (`classic`) for the original shallow relief, **Window** (`window`) for a scene behind a brass frame, **Arc** (`arc`) for a panorama that curves around me, or **Multiplane** (`multiplane`) for cut-outs floating above a complete print. Start with Classic. Try the Angle slider to check the result from both sides.

## Film looks for video

| # | Treatment | What I will see | Setting |
|---|---|---|---|
| 01 | 16mm Film | Warm colour, moving grain and soft light leaks | film-16mm |
| 02 | Film Noir | High contrast black and white with dark corners | noir |
| 03 | Camcorder | Soft colour, scan lines and a playback counter | camcorder |
| 04 | Original Clip | Clean playback without a filter | clean-video |
| 05 | Trichrome | Three moments of colour peel apart where something moves | trichrome |
| 06 | Anamorphic Night | Lamps cast horizontal blue flares in cool shadows | anamorphic |

Show the clip in 3D view to see the selected installation in the hallway. Flat view lets me watch the entire frame directly. The original file stays the same in both views. Play a few seconds before judging Trichrome. Trichrome and Anamorphic Night need WebGL 2 and fall back to the original clip when unavailable.

Use browser-playable MP4, MOV or WebM files up to 30 seconds and 20 MiB each. Each room can hold 45 MiB of video. Clips start muted. Tell me that the room includes the original file with any audio and metadata before I share it.

## If I give you the museum starter and file access

Work locally. Keep my originals. If a creator tab already has my work in it, let me download a draft before refreshing it or changing its live source code. Use **Open room** to resume a draft. A `.museum-draft.json` is an editable backup. Only finished `.exhibit.json` files belong in `collection/`.

Set the museum name in `museum.config.json`. Use the existing gallery, swiping and effects. Save each approved room in its own numbered file, such as `collection/01-room-name.exhibit.json`. Give every room a unique lowercase slug. Follow `collection/README.md` and the creator's `buildRoom` function in `src/create/room.ts`. Use `readClip` in `src/exhibits/clips.ts` inside the browser to make clip posters and embed the original media. Use version 1.2 for rooms with photo series and version 1.1 for rooms with clips and single photos. Keep one artifact for each series, using the first image as the source and the others as ordered entries in `source.additionalPhotos`. Set each work’s `placard.reflection` to my exact words and `mediumId` to the photo treatment or film look. For clips set `installation` to `cinema` or `depth-parallax`. For 2.5D Parallax set `parallax` to the style. Omit the fields that do not apply. Leave unknown details empty. Do not overwrite unrelated rooms or publish anything.

Build and open a local preview. Check photo order, photo navigation, viewing angles, the guided walk, 3D and flat video playback, pause, captions, room links, swiping and the return journey. Tell me where the files are and what you actually tested. If you cannot edit files, give me an ordered room plan I can enter at `/create`.

## Optional starting material

I can paste this block once per exhibit, or just answer your questions.

```text
Museum = [name]
Room = [name]
Cover = [optional, my chosen photo]
Photos or video = [attach one or more photos in order or one video]
Title = [optional]
Words = [optional, one to three sentences in my own words]
Soundtrack = [optional, my own audio files in playing order]
Photo treatment or film look = [name, number, feeling or choose for me]
3D installation = [for videos]
Parallax style = [if relevant]
```
