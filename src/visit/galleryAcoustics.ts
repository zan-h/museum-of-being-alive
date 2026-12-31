import { useCallback, useEffect, useRef, type RefObject } from 'react';

export interface Listener { x: number; z: number; yaw: number; count: number }

// An acoustic extension above the skylights. All distances are metres.
const width = 8.4, height = 6.7, ear = 1.65, mount = 3.1, speed = 343;
const spacing = 13.6, first = -3.6;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

// Image sources for either side of each overhead speaker pair. Attenuation
// and rolloff are design choices for stone below and diffusers overhead.
const paths = [
  { x: 3, y: -mount, level: .29, cutoff: 7200 },             // floor
  { x: width - 3, y: mount, level: .33, cutoff: 6200 },    // near wall
  { x: -width - 3, y: mount, level: .24, cutoff: 4400 },   // far wall
  { x: 3, y: 2*height - mount, level: .39, cutoff: 5400 }, // ceiling
  { x: width - 3, y: 2*height - mount, level: .21, cutoff: 3600 },
  { x: 3, y: 2*height + mount, level: .18, cutoff: 3200 },
];

// Keep two adjacent pairs active, reusing a bank only at zero amplitude.
export function reflections({ x, z, yaw, count }: Listener) {
  const bay = Math.min(Math.ceil((count-1)/2), Math.max(0, (first-z)/spacing));
  const base = Math.floor(bay);
  const field = [];
  let distance = 0;
  for (let bank = 0; bank < 2; bank++) {
    const i = base % 2 === bank ? base : base+1;
    const dz = first - spacing*i - z;
    const a = clamp(1 - Math.abs(bay-i));
    const blend = a*a*(3-2*a);
    for (const side of [-1, 1]) {
      const direct = Math.hypot(side*3 - x, mount-ear, dz);
      distance += .5 * blend * direct;
      for (const p of paths) {
        const dx = side*p.x - x;
        const d = Math.hypot(dx, p.y-ear, dz);
        field.push({
          delay: Math.max(.0003, (d-direct)/speed),
          pan: .94 * (dx*Math.cos(yaw) - dz*Math.sin(yaw)) / d,
          level: p.level*blend*4/(d+2),
        });
      }
    }
  }
  return { field, far: clamp((distance-3)/6) };
}

// Two independent diffuse tails. Randomly spaced signed pulses thicken
// after the discrete returns, with different decay rates across bands.
export function diffuseTail(hz: number, channel: number) {
  let seed = 13579 + channel * 1973;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const data = new Float32Array(Math.ceil(3.7*hz));
  const low = 1 - Math.exp(-2*Math.PI*300/hz);
  const mid = 1 - Math.exp(-2*Math.PI*3500/hz);
  const decay = (seconds: number) => Math.pow(.001, 1/(seconds*hz));
  const dl = decay(3.25), dm = decay(2.95), dh = decay(1.55);
  let bass = 0, body = 0, mids = 0, diffuse = 0, l = 1, m = 1, h = 1, power = 0;
  for (let i = Math.floor(.036*hz); i < data.length; i++) {
    const t = i/hz - .036;
    const density = Math.min(.95, (2600 + 18000*clamp(t/.12))/hz);
    const pulse = random() < density ? (random() < .5 ? -1 : 1)/Math.sqrt(density) : 0;
    bass += low*(pulse-bass);
    body += mid*(pulse-body);
    mids += mid*(body-mids);
    diffuse += mid*(mids-diffuse);
    const signal = bass*l + (diffuse-bass)*m + .55*(pulse-body)*h;
    data[i] = signal * clamp(t/.035) * clamp((data.length-i)/(.05*hz));
    power += data[i]*data[i];
    l *= dl; m *= dm; h *= dh;
  }
  const scale = 1/Math.sqrt(power);
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  return data;
}

export function makeRoom(ctx: BaseAudioContext, source: AudioNode) {
  // The stereo recording never passes through a moving delay.
  const dry = ctx.createGain();
  const send = ctx.createBiquadFilter();
  send.type = 'highpass';
  send.frequency.value = 115;
  send.Q.value = .7;
  send.channelCountMode = 'explicit';
  send.channelCount = 1;
  const convolver = ctx.createConvolver();
  const buffer = ctx.createBuffer(2, Math.ceil(3.7*ctx.sampleRate), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) buffer.getChannelData(ch).set(diffuseTail(ctx.sampleRate, ch));
  convolver.normalize = false;
  convolver.buffer = buffer;
  const late = ctx.createGain();
  const wet = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 6;
  limiter.ratio.value = 10;
  limiter.attack.value = .003;
  limiter.release.value = .18;
  send.connect(convolver).connect(late).connect(limiter).connect(wet);
  const taps = Array.from({ length: 4*paths.length }, (_, i) => {
    const delay = ctx.createDelay(.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = paths[i%paths.length].cutoff;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    send.connect(delay).connect(filter).connect(gain).connect(pan).connect(limiter);
    return { delay: delay.delayTime, gain: gain.gain, pan: pan.pan };
  });
  wet.gain.value = 0;
  source.connect(dry).connect(ctx.destination);
  source.connect(send);
  wet.connect(ctx.destination);
  let initial = true;
  return (position: Listener, mix: number) => {
    const { field, far } = reflections(position);
    const time = ctx.currentTime;
    function steer(param: AudioParam, value: number) {
      if (initial) param.setValueAtTime(value, time);
      else param.setTargetAtTime(value, time, .055);
    }
    steer(dry.gain, 1 - mix*(.28 + .16*far));
    steer(wet.gain, mix);
    steer(late.gain, .245 + .155*far);
    taps.forEach((tap, i) => {
      steer(tap.delay, field[i].delay);
      steer(tap.gain, field[i].level);
      steer(tap.pan, field[i].pan);
    });
    initial = false;
  };
}

export function useGalleryAcoustics(audio: RefObject<HTMLAudioElement|null>, roomMix: number, position?: RefObject<Listener>) {
  const mix = useRef(roomMix);
  const engine = useRef<{ ctx: AudioContext; stop: () => void } | null>(null);
  useEffect(() => { mix.current = roomMix; }, [roomMix]);
  useEffect(() => () => {
    engine.current?.stop();
    engine.current = null;
  }, []);
  return useCallback(() => {
    const el = audio.current;
    if (!el || typeof AudioContext === 'undefined') return;
    if (engine.current) return engine.current.ctx;
    // A single source and room graph serve the entire playlist.
    let ctx: AudioContext | undefined;
    let source: MediaElementAudioSourceNode | undefined;
    try {
      ctx = new AudioContext();
      source = ctx.createMediaElementSource(el);
      const update = makeRoom(ctx, source);
      let previous: Listener | undefined;
      let lastMix = -1;
      const tick = () => {
        const pose = position?.current ?? { x: 0, z: 0, yaw: 0, count: 1 };
        if (previous && lastMix === mix.current && previous.x === pose.x &&
            previous.z === pose.z && previous.yaw === pose.yaw && previous.count === pose.count) return;
        update(pose, mix.current);
        previous = { ...pose };
        lastMix = mix.current;
      };
      const timer = window.setInterval(() => { if (!el.paused) tick(); }, 50);
      const stop = () => {
        window.clearInterval(timer);
        void ctx?.close();
      };
      engine.current = { ctx, stop };
      tick();
    } catch {
      // Browsers without the full graph can still play the recording.
      if (ctx && source) {
        source.disconnect();
        source.connect(ctx.destination);
        engine.current = { ctx, stop: () => { void ctx?.close(); } };
      } else void ctx?.close();
    }
    return engine.current?.ctx;
  }, [audio, position]);
}
