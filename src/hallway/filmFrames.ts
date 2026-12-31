import * as THREE from 'three';

export function createFilmFrames(poster: THREE.Texture) {
  const image = () => ({ value: poster });
  return { now: image(), pastA: image(), pastB: image(), pastC: image(), pastD: image(), time: { value: 0 } };
}
export type FilmFrames = ReturnType<typeof createFilmFrames>;

// The filtered projection already exists. Keep only a short history of small
// copies, shared by all surfaces in the selected sculpture. Nothing is read
// back to JS, and only the four selected ages are sampled on the GPU.
export function createFilmFeed(poster: THREE.Texture, delay = true) {
  const film = createFilmFrames(poster);
  const targets = [film.pastA, film.pastB, film.pastC, film.pastD];
  const ages = [.10, .26, .48, .80];
  const slots: { ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture; t: number }[] = [];
  let head = 0, captured = -Infinity, previous = -1;
  function clear() {
    for (const { ctx, texture } of slots) {
      texture.dispose();
      ctx.canvas.width = ctx.canvas.height = 0;
    }
    slots.length = head = 0;
    previous = -1;
    captured = -Infinity;
    for (const age of targets) age.value = poster;
    film.now.value = poster;
    film.time.value = 0;
  }
  function capture(texture: THREE.Texture, seconds: number) {
    const source = texture.image as HTMLCanvasElement;
    if (!slots[head]) {
      const scale = Math.min(1,384 / Math.max(source.width,source.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(source.width*scale));
      canvas.height = Math.max(1, Math.round(source.height*scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        return false;
      }
      const copy = new THREE.CanvasTexture(canvas);
      copy.colorSpace = THREE.SRGBColorSpace;
      copy.generateMipmaps = false;
      copy.minFilter = THREE.LinearFilter;
      slots.push({ctx, texture: copy, t: seconds});
    }
    const slot = slots[head];
    slot.ctx.drawImage(source, 0, 0, slot.ctx.canvas.width, slot.ctx.canvas.height);
    slot.t = captured = seconds;
    slot.texture.needsUpdate = true;
    head = (head + 1) % 20;
    return true;
  }
  function project(texture: THREE.Texture | null, seconds = 0, reset = false) {
    if (!texture) { clear(); return; }
    // A loop or seek changes the source frames, but it should never jump the
    // physical object. Only continuous playback advances its motion clock.
    const delta = seconds - previous;
    if (reset || previous < 0 || delta < 0 || delta > 1) {
      for (const slot of slots) slot.t = -Infinity;
      head = 0;
      captured = -Infinity;
    } else {
      film.time.value += delta;
    }
    previous = seconds;
    film.now.value = texture;
    if (!delay) return;
    if (seconds - captured >= .044 && !capture(texture,seconds)) {
      for (const age of targets) age.value = texture;
      return;
    }
    // Update the sample ages even when this frame falls between captures.
    targets.forEach((uniform, i) => {
      const wanted = seconds - ages[i];
      const closest = slots.reduce((a,b) => Math.abs(b.t-wanted)<Math.abs(a.t-wanted) ? b : a);
      uniform.value = closest.t === seconds ? texture : closest.texture;
    });
  }
  return { film, project };
}
