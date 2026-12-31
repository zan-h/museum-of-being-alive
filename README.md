# The Museum of Being Alive

Build a walkable 3D gallery from your own photographs, short films, words and music. The open-source starter includes a browser editor, a demo room and a visitor experience.

Begin with one room. Give each exhibit a single photo, a photo series or a video, a few sentences in your own words and a visual treatment. Choose a separate cover photo and the room name will appear over it. Leave the cover empty to show the title alone. You can make the whole museum in a browser or use [the guided prompt](PROMPT.md) with an assistant.

## Start locally

Use Node.js 22 or newer and npm. In the folder containing `package.json`, run

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. The example museum contains one room, **2026 Wrapped**, with six illustrations made in code.

## Protect your work

The creator keeps one draft in this browser, at this exact address. Check for **Draft saved in this browser** before leaving. It works even when an exhibit is unfinished. **Download draft** creates a portable `.museum-draft.json` backup. Use this before switching devices, ports or browsers, clearing site data, opening another room or working in a private window. **New room** replaces the local draft.

Choose **Open room** at `/create` to reopen either a draft or a finished room previously downloaded from the creator. An older editor without **Download draft** can use **Download room** after giving the room a name and each exhibit a photo and words.

## Make your first room

1. Choose **Create a room** or open `/create`. Give the room a name.
2. Select one or more JPEG, PNG or WebP photos together, or choose one browser-playable MP4, MOV or WebM video. Enter a short title if you like, then an optional caption of one to three sentences. Try asking yourself “What happened just before I took this?”
3. Use the treatment arrows. Start with **2.5D Parallax** for gentle depth or **Lucid Memory** for a clear centre and warm edges. The same effect applies to every photo in an exhibit. For clips, choose a film look and an installation. The [guided prompt](PROMPT.md) lists all the options.
4. Choose **Add exhibit** to repeat. Each room holds up to 32 exhibits. Choose **Reorder**, tap any two works to swap, drag a row or use its arrows. **Save order** keeps the selected exhibit and all its media together. **Preview room** lets you walk through the result. **Edit room** or Escape takes you back.
5. When each exhibit is ready, choose **Download room**. The file includes your words, settings, original filenames and resized JPEG copies up to 1080 pixels on the longest side. Clips are embedded unchanged, including audio and metadata. Keep original photos separately. Use **Open room** at `/create` to edit a downloaded room again.
6. Move the downloaded `.exhibit.json` into [collection/](collection/README.md) and reload the homepage. A first file replaces the demo. A second adds room swiping. Replace an older copy when revising a room. Files appear in filename order.
7. Edit the name in `museum.config.json` to name your museum. Give each room a distinct name so its address is unique. Restart the dev server if a newly added file is missing.

## See edits in the museum

The editor updates the active room in this browser after a successful save. Name the room and add media to each exhibit. **View in local museum** opens the updated room. Leave it open in another tab to see changes. An empty slot holds back the next update while the last complete version stays on display. The local version takes precedence over a bundled room with the same slug. Save a separate room file before starting a different room. To publish a static website, use the collection and build steps below.

## Add music

Choose **Add songs** and select MP3, M4A, WAV or OGG files supported by your browser. The limits are 20 MiB per song and 45 MiB per room. Adjust the order with the arrows. Room and draft files include the audio, so share only songs you have permission to distribute.

Music starts in playlist order on entry, or on the first tap, click or movement key if the browser blocks autoplay. Press **Music** to pause or resume. Open the player controls to skip songs or seek within a track. The player keeps the high-ceilinged gallery effect at 72%. As the visitor moves, reflections shift with position and direction. Read the [acoustics notes](docs/ACOUSTICS.md) for research, design choices and tests.

## Walk around an exhibit

The six photo treatments are **2.5D Parallax**, **Lenticular**, **Tunnel Book**, **Lucid Memory**, **Light Slit Totem** and **ASCII**. Videos offer **Cinema** and **2.5D Parallax**. For either medium, compare the four Parallax styles of **Classic**, **Window**, **Arc** and **Multiplane**. Drag **Angle** to step around a work. Click **Angle** to centre it. The [sculpture guide](docs/SCULPTURES.md) includes suggested subjects, research and implementation details.

In **Preview room**, **Auto walk** visits each photograph and clip in order. It starts from the current work, or from the beginning if you are at the last work or in **Room view**. Select **Stop walk** to linger. Moving the angle slider, navigating manually or using playback controls also stops the tour. With reduced motion, the camera goes directly to each viewpoint and clips start paused.

Desktop visitors start in **Free walk**. Phones start in **Auto walk** unless reduced motion is enabled. Switch modes at any time. In Free walk, move forward and back with ↑ and ↓, turn with ← and →, or use WASD and the on-screen controls. Face a nearby work for a moment and its caption appears. Walk away or turn to another piece to clear it. Space or the caption button lets you hide or reopen it. A hidden caption stays hidden while you explore the same photo series. Select the title to inspect the work. **End walk** returns to guided browsing.

## Room captions

Choose one treatment for the room in the editor. **Light spill** draws a glint from the plinth to the words as you approach and settles the phrases into focus. **Field note** unfolds the words on an ivory slip of paper. **Afterimage** brings two colour shadows together into a film subtitle. Blank captions leave the work on its own. Reduced motion displays the words without animation.

To compare treatments, append `?caption=light`, `?caption=note` or `?caption=echo` to a visitor link. These previews never change the saved room.

## Photo series

Choose **Add photos** to extend the current exhibit. Select a thumbnail to preview its photo, use the arrows beside the thumbnails to change its position, or choose **Replace** to swap that photo. The trash button removes the selected photo. Moving a photo to the front makes it the first one visitors see. A single remaining photo behaves like a normal single-image exhibit.

All photos in a series share the same title, caption and 3D treatment. For different captions or effects choose **Add exhibit**. A video always occupies its own exhibit. **Replace** asks before swapping a whole series for a video.

In **Free walk**, face a nearby series to see its photos cycle. The first photo holds for 4.8 seconds and the others for 3.8 seconds each. Turn away to stop the cycle. In **Auto walk**, the first photo gets 6.6 seconds for the camera to arrive and the caption to appear. After the last photo the tour moves on.

Tap the photo count to pause or play just that series. Use the arrows beside the count to choose a photo. Manual choices hold for seven seconds if the series is running. Stopping a tour keeps the current photo still. Reduced motion starts with manual controls.

When inspecting a work, visitors can also swipe or press the arrow keys to move through each photo and on to the next exhibit. The bottom arrows skip between exhibits.

Older room files and draft backups still open. Photos with a discontinued print effect use **2.5D Parallax**. Your saved file stays unchanged.

## Short clips

Use clips up to 30 seconds, 20 MiB each and 45 MiB of video per room. An H.264 MP4 is a good first choice. MOV and WebM playback depends on the browser and codec. The gallery uses a still poster for inactive screens. When a visitor selects the work, only that clip plays. It loops muted with pause, seek and sound controls. Reduced motion starts paused. The filters apply during playback. The file keeps the original video.

Choose a **Film look** and a **3D installation** independently. New clips start with **16mm Film** and **2.5D Parallax** in **Classic**. For a single curved screen choose **Cinema**. **Flat view** and **3D view** keep the same playback position. Moving around the installation changes how the film appears, but the original camera view limits what you can see.

Choose **16mm Film** for grain and warm light, **Film Noir** for silver highlights, **Camcorder** for a tape recording or **Original Clip** for clean playback. Try **Trichrome** on a waving hand or **Anamorphic Night** on a street lit by headlights. These last two looks need WebGL 2. When unavailable, the original clip plays with a small notice. The [film look guide](docs/FILM_STUDIES.md) covers the techniques and research.

Older clips without an installation open in **Cinema**. Saved clips with a look or installation that has left the menu keep it until you choose a replacement.

## Use a prompt

**Copy prompt** works even before you start. Paste it into an assistant to be guided through a room. Once you've filled in exhibits, it includes your words, filenames and selected treatments. Supply media files separately. You decide what to share with the assistant. You can also use [PROMPT.md](PROMPT.md) directly.

An example entry might look like this.

```text
Museum = Things I kept
Room = The last morning
Photo = stairs.jpg
Title = The landing
Words = We took the furniture out first. I hadn't heard the stairs echo since the day we moved in.
Treatment = Lucid Memory
```

## Visit and share

Swipe, drag or press the arrow keys to move through rooms and works. Choose **Room view** to see the corridor. Without WebGL, clips still work, and the 3D treatments show a still photo with its caption. Use `/create` to edit your room. The separate experimental lab at `/studio` retains its original instruments. To share actual photos use the room file. Studio hash links replace embedded photos with demo artwork.

To check the visitor build, run

```sh
npm run build
npm run preview
```

For hosting, serve `dist/` at the domain root with an HTML fallback to `/index.html` for routes such as `/museum/the-last-morning`. Creator shortcuts appear on the development homepage only. The creator stores your draft in local browser storage and does not upload your files.

**Before sharing** check the files in `collection/` and `public/`. The built site includes your room contents and every public asset, even unused ones. Local rooms and `public/photos/` are ignored by Git by default. Build locally with the intended rooms present. A clean clone without them shows the demo. For larger collections, [use separate photo files](collection/README.md) to keep embedded pictures out of the initial JavaScript download.
