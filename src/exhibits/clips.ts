import type { ArtifactSource } from './types';

type Embedded = Extract<ArtifactSource, { kind: 'dataUrl' }>;
const MiB = 1024 * 1024;
export const MAX_CLIP_SECONDS = 30;
export const MAX_CLIP_BYTES = 20 * MiB;
export const MAX_ROOM_CLIP_BYTES = 45 * MiB;

function clipType(file: File) {
  const type = file.type.split(';')[0].toLowerCase();
  if (/^video\/(x-)?webm$/.test(type)) return 'video/webm';
  if (/^video\/(x-)?(quicktime|mov)$/.test(type)) return 'video/quicktime';
  if (/^((video|application)\/mp4|video\/(x-)?m4v)$/.test(type)) return 'video/mp4';
  if (/\.webm$/i.test(file.name)) return 'video/webm';
  if (/\.mov$/i.test(file.name)) return 'video/quicktime';
  if (/\.mp4$/i.test(file.name)) return 'video/mp4';
  return '';
}

export function isClipFile(file: File) {
  return !!clipType(file);
}

// Calculate the byte budget without allocating a decoded copy of every clip.
export function clipBytes(dataUrl: string) {
  const padding = dataUrl.endsWith('==') ? 2 : dataUrl.endsWith('=') ? 1 : 0;
  return (dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4 - padding;
}

export function validateClip(clip: NonNullable<Embedded['clip']>, field: string) {
  if (!clip || !Number.isFinite(clip.duration) || clip.duration <= 0 || clip.duration > MAX_CLIP_SECONDS) {
    throw new Error(`${field}.duration must be greater than zero and at most ${MAX_CLIP_SECONDS} seconds.`);
  }
  const url = clip.dataUrl;
  const header = typeof url === 'string' && /^data:video\/(mp4|quicktime|webm);base64,/i.exec(url);
  const badData = () => new Error(`${field}.dataUrl must contain an embedded MP4, MOV or WebM clip.`);
  if (!header) throw badData();
  if (clipBytes(url) > MAX_CLIP_BYTES) throw new Error(`${field} exceeds the ${MAX_CLIP_BYTES / MiB} MiB clip limit.`);
  const data = url.slice(header[0].length);
  if (data.length < 16 || data.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw badData();
  const start = atob(data.slice(0, 16));
  const webm = start.startsWith('\x1a\x45\xdf\xa3');
  const iso = /^(ftyp|moov|mdat|wide|skip|free|uuid|pnot|styp)$/.test(start.slice(4, 8));
  if (header[1].toLowerCase() === 'webm' ? !webm : !iso) throw badData();
}

const decodeError = 'This browser could not decode the clip. Try an H.264 MP4 or a supported WebM.';

async function poster(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.muted = true;
  let timer: number | undefined;
  try {
    return await new Promise<{ duration: number; dataUrl: string }>((resolve, reject) => {
      timer = window.setTimeout(() => reject(new Error('The clip took too long to open. Try a shorter H.264 MP4.')), 15000);
      video.onerror = () => reject(new Error(decodeError));
      let duration = 0;
      function seekPoster() {
        if (duration) return;
        if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration) || video.duration <= 0) {
          reject(new Error(decodeError));
          return;
        }
        if (video.duration > MAX_CLIP_SECONDS) {
          reject(new Error(`Trim your clip to ${MAX_CLIP_SECONDS} seconds or less before adding it.`));
          return;
        }
        duration = video.duration;
        // A short seek avoids the blank first frame of many phone videos. No playback needed.
        video.currentTime = Math.min(0.35, duration / 2);
      }
      video.onloadedmetadata = () => {
        // Recorder WebMs sometimes omit duration until a seek beyond the end.
        if (video.duration === Infinity) video.currentTime = 1e9;
        else seekPoster();
      };
      video.onseeked = () => {
        if (!duration) {
          seekPoster();
          return;
        }
        try {
          const scale = Math.min(1, 1080 / Math.max(video.videoWidth, video.videoHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx || video.readyState < 2) throw new Error(decodeError);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve({ duration, dataUrl: canvas.toDataURL('image/jpeg', 0.88) });
        } catch {
          reject(new Error('Could not make a cover image from this clip. Try a different video.'));
        }
      };
      video.src = url;
    });
  } finally {
    window.clearTimeout(timer);
    video.onloadedmetadata = video.onseeked = video.onerror = null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

function asDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    const timer = window.setTimeout(() => reader.abort(), 15000);
    reader.onloadend = () => window.clearTimeout(timer);
    reader.onabort = reader.onerror = () => reject(new Error('Could not read the clip. Choose the file again.'));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(blob);
  });
}

export async function readClip(file: File): Promise<Embedded> {
  const type = clipType(file);
  if (!type || !file.size) throw new Error('Choose a non-empty MP4, WebM or MOV clip.');
  if (file.size > MAX_CLIP_BYTES) throw new Error(`This clip exceeds ${MAX_CLIP_BYTES / MiB} MiB. Trim it or export a smaller file.`);
  const blob = file.slice(0, file.size, type);
  const { duration, dataUrl } = await poster(blob);
  const clip = { duration, dataUrl: await asDataUrl(blob) };
  validateClip(clip, 'Clip');
  return { kind: 'dataUrl', fileName: file.name, dataUrl, clip };
}
