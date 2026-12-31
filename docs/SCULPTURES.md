# Six photo treatments and two video installations

Use **Angle** to compare the centre and sides of a work. For video, choose **Cinema** to watch a single curved screen or **2.5D Parallax** for a relief you can walk around. Both installations accept all six [film looks](FILM_STUDIES.md). The six photo treatments follow.

## 01 · 2.5D Parallax

**Classic** keeps the original photo relief and its glass brackets. With a clip, a continuous mesh changes height as light moves across it. Smooth sampling in the vertex shader limits jitter from grain. The visible colours still come from the full projected frame. Try the reflection of a passing car.

**Window** is for an arch, street or doorway. The outer eighth of the picture bends into the four returns of a deep brass frame. Moving sideways reveals the thickness of the walls before you see the back. For faces, keep the subject away from the outer edges.

**Arc** wraps a panorama around a cylindrical surface. The ends curl towards you and the light adds a finer relief across the curve. A wide landscape, river or train works well.

**Multiplane** lifts three cut-outs in front of an uninterrupted print. The layers share a central viewing position and separate as you walk sideways. Bright subjects with a strong silhouette work best. Fine edges can repeat at steep angles. This is a collage made from one view.

The key design decision is how to keep a photograph legible when the camera moves. A vertex at depth `z` uses the scale `1 − z / 3.36` in the newer forms to stay close to its original viewing ray. The reference distance matches the camera in the gallery. This keeps details aligned near the middle, then lets occlusion and the viewer's position reveal the shape.

* [The Video Mesh](https://groups.csail.mit.edu/graphics/videomesh/) explores editing video through textured geometry. [Depthy's perspective shader](https://github.com/panrafal/depthy/blob/master/app/scripts/pixi/DepthPerspectiveFilter.glsl) shows another approach to mapping image depth to a changing viewpoint. The gallery uses a mesh so visitors can also see its physical edges.
* [Tour Into the Picture](https://www.cs.princeton.edu/courses/archive/spr01/cs598b/papers/horry97.pdf) and [a Three.js implementation](https://github.com/yli262/tour-into-the-picture) informed Window. The original method asks for scene geometry. Here the recess has a fixed centre, so it also works with a moving camera.
* [Stereo Magnification](https://research.google/pubs/stereo-magnification-learning-view-synthesis-using-multiplane-images/) and its [reference repository](https://github.com/google/stereo-magnification) explore layers with colour and opacity. [3D Photography](https://shihmengli.github.io/3D-Photo-Inpainting/) fills hidden regions from depth data. The gallery keeps the complete image behind the cuts instead, which avoids a model download and invented background details.

## 02 · Lenticular

A folded photograph changes between warm colour and silver. Each side of a pleat carries a strip of the image. As you pass one face it conceals the other. Try a bright shopfront with one strong colour.

[MIT's Lenticular Objects](https://hcie.csail.mit.edu/research/lenticularobject/lenticular-object.html) and the [fabrication project](https://github.com/yunyi-zhu/lenticular-object) explore how direction changes an object's appearance.

## 03 · Tunnel Book

Photographs recede through seven nested openings. Try a doorway, corridor or road with a central vanishing point. Move off centre to reveal the inner walls. [Historical tunnel books](https://lib.utah.edu/collections/rarebooks/exhibits/past/TunnelVision.php) inspired the physical construction.

## 04 · Lucid Memory

The photo keeps its clear centre, with warm mist restricted to the perimeter. Try a face lit by a window or a figure at the end of a pier. [Bill Viola's The Veiling](https://fabricworkshopandmuseum.org/pressreleases/bill-viola-the-veiling/) explores how projection through suspended scrims softens an image.

## 05 · Light Slit Totem

A near-continuous picture spans the faces of upright glass fins. Watch from the centre for the image, then turn to see the thin luminous returns. Try bright windows or a long horizon.

[Olafur Eliasson's We only meet when we move](https://olafureliasson.net/artwork/we-only-meet-when-we-move-2004/) uses strips of filtered glass and moving light. [Tensor Displays](https://www.computationalimaging.org/publications/tensor-displays-siggraph-2012/) explores how layered displays can produce different views. The museum uses separated virtual surfaces and ordinary perspective.

## 06 · ASCII

The original full image sits behind thousands of fine characters. Their shape and height follow local brightness. Try a night street with readable signs.

[Structure-based ASCII Art](https://ttwong12.github.io/papers/asciiart/asciiart.html) examines how the shape of type can preserve image structure. [Ryoji Ikeda's datamatics](https://www.ryojiikeda.com/project/datamatics/) and this [ASCII shader project](https://github.com/niccolofanton/morphing-ascii-shader) informed the scale and visual texture. The implementation draws analytic strokes in a single instanced mesh.

## Video playback and limitations

New clips start with **16mm Film** on **2.5D Parallax** in **Classic**. With **Cinema**, the projection curves towards you and the light from the image falls on the plinth. Older clips without an installation open in Cinema. Saved works keep previous settings until you change them. Choose **Flat view** to inspect the entire film at the current playback position.

The gallery builds depth from brightness, contrast and spatial cues in a single view. Walking around the sculpture cannot reveal objects hidden from the original camera. Pausing holds the film clock. The orientation stays continuous across a seek or loop.

All effects run locally. One video player supplies the selected installation. The other works show their posters. The room file and draft include the original video, audio and metadata.

The linked works and repositories are references. The starter contains original Three.js implementations and requires no additional inference service or trained weights.
