# A soundtrack in a high gallery

Select **Add songs** in the editor. Tracks play in order when a visitor enters the room. If the browser blocks autoplay, the first tap, click or movement key starts playback. Use **Music** to pause or resume. The hall effect stays at 72% throughout the visit. Listen for a short return from the walls followed by the space above the work. Turn around in **Free walk** and pass a pair of virtual loudspeakers. The early returns move across the stereo field. The recording stays in focus.

## Measurements and model

Carvalho, Gonçalves and Garcia measured six museum rooms. Room 16 at the National Museum of Soares dos Reis had a maximum height of 6.70 m and a mean reverberation time of 3.0 seconds across the 500, 1000 and 2000 Hz bands. We used those two values as design targets. [Acoustics of Modern and Old Museums, tables 2 and 3](https://commercial-acoustics.com/wp-content/uploads/2020/07/AcousticsofModernandOldMuseums.pdf#page=5)

The implementation in [galleryAcoustics.ts](../src/visit/galleryAcoustics.ts) models an imagined 8.4 m wide wing. The virtual speakers hang 3.1 m above the floor at 13.6 m intervals. We crossfade adjacent pairs as you walk. Each speaker produces six reflections including the floor, side walls, high ceiling and two longer paths. We mirror the speaker in each reflecting surface, subtract the direct distance from the reflected distance and divide by 343 m/s to obtain the relative delay. The bearing of each virtual source in the listener's frame controls its stereo position. The dry signal preserves the original left and right channels. [Allen and Berkley, Image method for efficiently simulating small-room acoustics](https://users.umiacs.umd.edu/~ramanid/cmsc828d_audio/AllenBerkley79.pdf)

Two independent sequences of signed pulses become denser as the early reflections blend. Low frequencies ring longer and treble falls away sooner. The room send attenuates sub-bass so kicks and bass lines stay distinct. The impulse responses are generated locally at the device sample rate. This simplified synthesis draws on work on sparse noise and frequency-dependent decay. [Fagerström, Schlecht and Välimäki, Non-Exponential Reverberation Modeling Using Dark Velvet Noise](https://arxiv.org/abs/2403.20090)

## Checks and limitations

Run `npm run check:audio` to check stereo independence, delay bounds, symmetry on turning and the decay of the generated tails. A browser test with a stereo impulse through the full Web Audio graph at 48 kHz gave an approximate 3.1 s mid-band decay at the fixed 72% setting. This estimate extrapolates a 20 dB fall in the integrated late energy. In a separate test of the engine with reflections disabled, the output matched the input impulse sample for sample.

This is a stereo simulation. Surface absorption, speaker positions, decay by frequency and mix are artistic choices. The engine uses a limited set of specular paths and a synthetic tail. It has no measurements of the listener's headphones or the actual physical room. If the browser lacks Web Audio the player uses ordinary playback. The original file stays unchanged. Pausing the music keeps it silent as you walk.
