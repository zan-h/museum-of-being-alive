import { FILM_STUDIES, type ClipTreatment, type FilmStudy } from '../exhibits/types';
import { fragmentFor, projectionVertex } from './filmShaders';

// Keep a bounded ring of downsampled exposures, never a decoded copy of the movie.
const layers: Record<FilmStudy, number> = {
  'step-print': 4, 'trichrome': 6, 'slit-scan': 16, 'light-painting': 16,
  anamorphic: 1, 'stencil-print': 1, 'ink-reel': 1,
};

function compile(gl: WebGL2RenderingContext, effect: FilmStudy) {
  const program = gl.createProgram()!;
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, projectionVertex], [gl.FRAGMENT_SHADER, fragmentFor(effect)]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed');
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Link failed');
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

export function createProjection(canvas: HTMLCanvasElement, effect: FilmStudy, width: number, height: number) {
  const depth = layers[effect];
  const scale = Math.min(1, (depth > 6 ? 864 : 1080) / Math.max(width, height));
  const stage = document.createElement('canvas');
  const w = canvas.width = stage.width = Math.max(1, Math.round(width * scale));
  const h = canvas.height = stage.height = Math.max(1, Math.round(height * scale));
  const context = stage.getContext('2d', { alpha: false });
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl || !context) throw new Error('WebGL 2 unavailable');
  const program = compile(gl, effect);
  const film = gl.createTexture();
  const target = gl.TEXTURE_2D_ARRAY;
  const mip = effect === 'anamorphic';
  gl.bindTexture(target, film);
  gl.texStorage3D(target, mip ? 1 + Math.floor(Math.log2(Math.max(w,h))) : 1, gl.RGBA8, w, h, depth);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.viewport(0, 0, w, h);
  gl.useProgram(program);
  const history = gl.getUniformLocation(program, 'history[0]');
  const clock = gl.getUniformLocation(program, 'clockTime');
  gl.uniform2f(gl.getUniformLocation(program, 'pixel'), 1/w, 1/h);
  gl.uniform1i(gl.getUniformLocation(program, 'film'), 0);
  const stamps = new Float64Array(depth);
  const ages = new Float32Array(16 * 2);
  let cursor = -1, count = 0, previous = -1;
  const dispose = () => {
    gl.deleteTexture(film);
    gl.useProgram(null);
    gl.deleteProgram(program);
    stage.width = stage.height = 1;
  };
  if (!film || gl.getError() !== gl.NO_ERROR) {
    dispose();
    throw new Error('Could not allocate film buffer');
  }
  function reset() {
    cursor = previous = -1;
    count = 0;
  }
  const draw = (source: HTMLVideoElement | HTMLCanvasElement, seconds: number) => {
    const elapsed = seconds - previous;
    if (elapsed < -0.002 || elapsed > 0.32) reset();
    // Use media timestamps, independent of monitor refresh rate. Keep at most 31 samples per second.
    if (previous >= 0 && elapsed < 0.032) return;
    const hold = effect === 'step-print' && Math.floor(12*seconds + 0.001) === Math.floor(12*previous + 0.001);
    previous = seconds;
    cursor = (cursor+1) % depth;
    stamps[cursor] = seconds;
    count = Math.min(count+1,depth);
    context.drawImage(source, 0, 0, w, h);
    gl.texSubImage3D(target, 0, 0, 0, cursor, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, stage);
    if (hold) return;
    if (mip) gl.generateMipmap(target);
    if (depth > 1) {
      // Clamp to the oldest valid sample while warming up and after every seek.
      for (let i = 0; i < 16; i++) {
        const index = (cursor + depth - Math.min(i, count-1)) % depth;
        ages[2*i] = index;
        ages[2*i+1] = seconds - stamps[index];
      }
      gl.uniform2fv(history, ages);
    } else {
      gl.uniform2f(history, 0, 0);
    }
    gl.uniform1f(clock, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (count === 1 && gl.getError() !== gl.NO_ERROR) throw new Error('Could not project this frame');
  };
  return { draw, reset, dispose };
}

// CSS compositing on <video> is invisible to WebGL. Redraw the original
// looks into a small texture only when the clip is inside the installation.
function classicProjection(canvas: HTMLCanvasElement, effect: ClipTreatment, width: number, height: number) {
  const scale = Math.min(1, 1080 / Math.max(width,height));
  const w = canvas.width = Math.max(1,Math.round(width*scale));
  const h = canvas.height = Math.max(1,Math.round(height*scale));
  const ctx = canvas.getContext('2d',{alpha:false});
  if (!ctx) throw new Error('Canvas unavailable');
  const tape = effect === 'camcorder';
  const film = effect === 'film-16mm';
  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const noise = grain.getContext('2d')!;
  const dots = noise.createImageData(128,128);
  for (let i=0; i<dots.data.length; i+=4) {
    dots.data[i] = dots.data[i+1] = dots.data[i+2] = Math.random()*255;
    dots.data[i+3] = 18;
  }
  noise.putImageData(dots,0,0);
  const pattern = ctx.createPattern(grain,'repeat');
  const vignette = ctx.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,Math.hypot(w,h)*.5);
  vignette.addColorStop(.47,'#05030600');
  vignette.addColorStop(1,'#06010887');
  const warm = ctx.createRadialGradient(0,h*.7,0,0,h*.7,w*.48);
  warm.addColorStop(0,'#ffaf51a6');
  warm.addColorStop(.36,'#f84d3240');
  warm.addColorStop(1,'#f84d3200');
  let previous = -1;
  const draw = (video: HTMLVideoElement, time: number) => {
    if (time >= previous && time - previous < .032) return;
    previous = time;
    ctx.save();
    if (effect !== 'clean-video') {
      ctx.filter = tape ? 'saturate(.95) contrast(.94) hue-rotate(-8deg) blur(.6px)'
        : film ? 'saturate(.83) contrast(1.09) sepia(.21) brightness(1.025)'
        : 'grayscale(1) contrast(1.34) brightness(1.04)';
    }
    ctx.drawImage(video,0,0,w,h);
    ctx.restore();
    if (effect === 'clean-video') return;
    if (tape) {
      ctx.fillStyle = '#0a151e33';
      for (let i=0; i<h; i+=4) ctx.fillRect(0,i,w,1);
      ctx.fillStyle = '#f2f4e6';
      ctx.font = Math.max(12,Math.round(Math.min(w,h)*.041))+'px monospace';
      ctx.fillText((video.paused ? 'Ⅱ PAUSE' : '▶ PLAY')+'  SP  0:'+String(Math.floor(time)).padStart(2,'0'), w*.052,h*.1);
    } else if (pattern) {
      ctx.save();
      const d = Math.floor(time*12)*59 % 128;
      ctx.translate(-d,-d);
      ctx.fillStyle = pattern;
      ctx.fillRect(d,d,w,h);
      ctx.restore();
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(0,0,w,h);
    if (film) {
      ctx.save();
      ctx.globalAlpha=.45+.32*Math.sin(time*1.5);
      ctx.fillStyle = warm;
      ctx.fillRect(0,0,w,h);
      ctx.restore();
    }
  };
  return { draw, reset: () => { previous = -1; }, dispose: () => { grain.width = 1; } };
}

// Leave the native player responsible for audio, controls, looping and reduced motion.
export function followVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement, effect: ClipTreatment,
  onUnavailable: () => void, onFrame?: (canvas: HTMLCanvasElement, seconds: number, reset: boolean) => void) {
  const study = FILM_STUDIES.find(item => item === effect);
  let projection: ReturnType<typeof createProjection | typeof classicProjection> | undefined;
  let frame = 0, stopped = false, primed = false;
  const decoded = typeof video.requestVideoFrameCallback === 'function';
  function cancel() {
    if (decoded) video.cancelVideoFrameCallback(frame);
    else cancelAnimationFrame(frame);
    frame = 0;
  }
  function stop() {
    stopped = true;
    cancel();
    projection?.dispose();
    projection = undefined;
    canvas.hidden = true;
    video.removeEventListener('loadeddata', refresh);
    video.removeEventListener('seeked', refresh);
    video.removeEventListener('play', schedule);
    video.removeEventListener('pause', cancel);
    canvas.removeEventListener('webglcontextlost', unavailable);
  }
  function unavailable() {
    stop();
    onUnavailable();
  }
  function render(seconds: number, reset = false) {
    if (stopped || video.seeking || video.readyState < 2 || !video.videoWidth) return;
    try {
      projection ??= study ? createProjection(canvas, study, video.videoWidth, video.videoHeight)
        : classicProjection(canvas, effect, video.videoWidth, video.videoHeight);
      projection.draw(video, seconds);
      canvas.hidden = false;
      onFrame?.(canvas, seconds, reset);
    } catch (error) {
      console.warn('Showing original clip.', error);
      unavailable();
    }
  }
  function schedule() {
    if (stopped || video.paused || frame) return;
    const next = (seconds: number) => {
      frame = 0;
      if (video.paused) return;
      render(seconds);
      schedule();
    };
    frame = decoded ? video.requestVideoFrameCallback((_, meta) => next(meta.mediaTime))
      : requestAnimationFrame(() => next(video.currentTime));
  }
  function refresh() {
    cancel();
    projection?.reset();
    // A paused <video poster> can report readyState 4 while drawImage still
    // yields transparent pixels. Seek within frame zero once, without playing.
    if (!primed && video.paused && video.readyState >= 2 && video.currentTime === 0) {
      primed = true;
      video.currentTime = Math.min(0.001, video.duration / 2);
      return;
    }
    render(video.currentTime, true);
    schedule();
  }
  video.addEventListener('loadeddata', refresh);
  video.addEventListener('seeked', refresh);
  video.addEventListener('play', schedule);
  video.addEventListener('pause', cancel);
  canvas.addEventListener('webglcontextlost', unavailable);
  refresh();
  return stop;
}
