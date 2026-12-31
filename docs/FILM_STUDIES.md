# Six film looks

Choose a video at `/create`. Use **Film look** to change the image and **3D installation** to choose between **Cinema** and **2.5D Parallax**. Both support every look below. New clips start with **16mm Film** on **2.5D Parallax** in **Classic**.

## 01 · 16mm Film

Try a family gathering in late afternoon. Warm colour, moving grain and faint light leaks give the clip the texture of a home movie.

## 02 · Film Noir

Try a face beside a window or a bright shopfront at night. Black and white, stronger contrast and dark corners bring the highlights forward.

## 03 · Camcorder

Try a handheld walk through a familiar place. Soft colour, fine scan lines and a playback counter evoke home video on tape.

## 04 · Original Clip

Watch the recording without a film filter. Choose **Flat view** to see the entire frame or compare the two installations with the same colour and detail.

## 05 · Trichrome

Try a hand waving in front of a still wall, a bird lifting off or water behind someone’s shoulder. A steady camera gives you the most control over where colour breaks apart.

Early three-colour photography could record three filtered exposures in sequence. A moving subject changed position between them. An RGB delay sketch demonstrates how separate buffers can produce a related effect in live video. [Library of Congress collection](https://www.loc.gov/pictures/collection/prok/method.html) · [RGB delay sketch](https://github.com/kittrick/rgbDelay/blob/master/rgbDelay.pde)

Here the red record comes from the current frame. Green follows about 57 ms behind, blue about 114 ms. A stationary object lines up across all three. A moving object leaves a trail the width of its movement.

## 06 · Anamorphic Night

Try a petrol station, a backlit stage or headlights at twilight. A few bright points against a deep shadow give the horizontal flares room to breathe.

The lens-flare paper models the paths light can take inside a lens. KinoStreak offers a much lighter image-space treatment built around bright regions. [Hullin et al., SIGGRAPH 2011](https://resources.mpi-inf.mpg.de/lensflareRendering/pdf/flare.pdf) · [KinoStreak filter](https://github.com/keijiro/KinoStreak/blob/master/Assets/Kino/Streak/Shader/Streak.cginc)

The museum uses a screen-space approximation. It samples highlights at several scales along a horizontal axis, gives nearby light a warmer glow and lets the flare show through in shadows. It preserves the clip’s framing and aspect ratio.

## How the player works

Trichrome and Anamorphic Night use original TypeScript and GLSL. The linked projects served as technical references. The starter includes no source files, model weights, footage or colour tables from them. Check each project’s licence before incorporating any of its code.

- [film.ts](../src/visit/film.ts) feeds decoded frames into a bounded WebGL 2 texture array. Trichrome uses up to six frames and Anamorphic Night uses one, each with a maximum edge of 1080 pixels. Playback samples at up to roughly 30 frames per second. Slower devices may show fewer exposures.
- [filmShaders.ts](../src/visit/filmShaders.ts) contains one projection per treatment. Only the chosen projection runs. Seeking, looping and changing the clip start fresh histories. Effects that depend on motion need a moment to build up again.
- [MediaPlate.tsx](../src/visit/MediaPlate.tsx) is shared by the editor and visitors. The original video controls duration and sound. Reduced motion starts paused. If WebGL 2 is unavailable, Trichrome and Anamorphic Night fall back to the original video with a notice.
- Downloading a room preserves the original clip, its audio and metadata, plus the selected film look and installation. The clip itself is unchanged. Review its contents before sharing. Older clips with no installation default to Cinema. Previously saved choices stay in place until you change them.
