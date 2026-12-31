import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';
const file = fileURLToPath(new URL('../src/visit/galleryAcoustics.ts', import.meta.url));
const { module: { diffuseTail, reflections } } = await runnerImport(file, { configFile: false });

for (const rate of [44100, 48000, 96000]) {
  const left = diffuseTail(rate, 0), right = diffuseTail(rate, 1);
  let l = 0, r = 0, cross = 0;
  const energy = new Float64Array(left.length);
  for (let i = left.length - 1; i >= 0; i--) {
    l += left[i]**2;
    r += right[i]**2;
    cross += left[i]*right[i];
    energy[i] = l;
  }
  const time = db => energy.findIndex(value => value < 10**(db/10))/rate;
  const decay = 3*(time(-25)-time(-5));
  assert(Math.abs(l-1)<1e-5 && Math.abs(r-1)<1e-5 && Math.abs(cross)<.1);
  assert(decay>2.2 && decay<3.4);
  assert(left.subarray(0, Math.floor(.036*rate)).every(n=>n===0));
  console.log(rate, 'Hz, broadband decay', decay.toFixed(2), 's, correlation', cross.toFixed(3));
}
for (const x of [-3.5,0,3.5]) for (let z=4.6; z>-225; z-=.2) {
  const pose = { x,z,yaw:1,count:32 };
  const { field, far } = reflections(pose);
  const reversed = reflections({...pose,yaw:1+Math.PI}).field;
  assert(far>=0 && far<=1 && field.length===24);
  for (const [i, path] of field.entries()) {
    assert(path.delay>0 && path.delay<.12 && path.level>=0 && Math.abs(path.pan)<1);
    assert(Math.abs(path.pan+reversed[i].pan)<1e-6);
  }
}
console.log('All gallery positions passed');
