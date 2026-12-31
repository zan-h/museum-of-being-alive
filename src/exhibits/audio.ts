/** Soundtracks are embedded in the room, with one shared list per room. */
export type RoomTrack = { fileName: string; dataUrl: string };

const MiB = 1024 * 1024;
export const MAX_TRACK_BYTES = 20 * MiB;
export const MAX_SOUNDTRACK_BYTES = 45 * MiB;
const formats = { mp3: 'mpeg', m4a: 'mp4', wav: 'wav', ogg: 'ogg' } as const;
export const AUDIO_ACCEPT = Object.keys(formats).map(ext => '.' + ext).join(',');
const limit = 'A room can hold up to 45 MiB of music.';
const invalid = 'Choose a playable MP3, M4A, WAV or OGG audio file.';

function sizeOf(url: string) {
  const padding = url.endsWith('==') ? 2 : url.endsWith('=') ? 1 : 0;
  return (url.length - url.indexOf(',') - 1) * 3 / 4 - padding;
}

export function validateSoundtrack(value: unknown): asserts value is RoomTrack[] | undefined {
  if (value === undefined) return;
  if (!Array.isArray(value)) throw new Error('The soundtrack must be a list of audio files.');
  let total = 0;
  for (const track of value) {
    const data = track?.dataUrl;
    if (typeof track?.fileName !== 'string' || !track.fileName.trim() || typeof data !== 'string') {
      throw new Error('A soundtrack entry needs a file name and embedded audio.');
    }
    const header = /^data:audio\/(mpeg|mp4|wav|ogg);base64,/.exec(data);
    if (!header) throw new Error(invalid);
    const size = sizeOf(data);
    if (size > MAX_TRACK_BYTES) throw new Error('Each song can be up to 20 MiB.');
    if ((total += size) > MAX_SOUNDTRACK_BYTES) throw new Error(limit);
    const payload = data.slice(header[0].length);
    if (payload.length < 16 || payload.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(payload)) {
      throw new Error(invalid);
    }
    const start = atob(payload.slice(0, 16));
    const matches = header[1] === 'mpeg' ? start.startsWith('ID3') || (start.charCodeAt(0) === 255 && (start.charCodeAt(1) & 224) === 224)
      : header[1] === 'mp4' ? start.slice(4, 8) === 'ftyp'
      : header[1] === 'wav' ? start.startsWith('RIFF') && start.endsWith('WAVE')
      : start.startsWith('OggS');
    if (!matches) throw new Error(invalid);
  }
}

async function checkPlayable(blob: Blob) {
  const source = URL.createObjectURL(blob);
  const audio = new Audio();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('The audio took too long to open. Try a smaller file.')), 15000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        if (Number.isFinite(audio.duration) && audio.duration > 0) resolve();
        else reject(new Error(invalid));
      };
      audio.onerror = () => { window.clearTimeout(timer); reject(new Error(invalid)); };
      audio.preload = 'metadata';
      audio.src = source;
    });
  } finally {
    audio.onloadedmetadata = audio.onerror = null;
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(source);
  }
}

function embed(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onabort = reader.onerror = () => reject(new Error('Could not read this song. Choose it again.'));
    reader.readAsDataURL(blob);
  });
}

// Check the entire batch before loading, then decode one file at a time. A
// failed batch leaves the existing playlist untouched.
export async function addSongs(existing: RoomTrack[], files: File[]): Promise<RoomTrack[]> {
  const batch = files.map(file => {
    const extension = file.name.toLowerCase().split('.').pop() ?? '';
    if (!file.size || !Object.hasOwn(formats, extension)) throw new Error(invalid);
    if (file.size > MAX_TRACK_BYTES) throw new Error('Each song can be up to 20 MiB.');
    return { name: file.name, blob: file.slice(0, file.size, 'audio/' + formats[extension as keyof typeof formats]) };
  });
  const used = existing.reduce((bytes, track) => bytes + sizeOf(track.dataUrl), 0);
  if (batch.reduce((bytes, file) => bytes + file.blob.size, used) > MAX_SOUNDTRACK_BYTES) throw new Error(limit);
  const next = existing.slice();
  for (const { name, blob } of batch) {
    await checkPlayable(blob);
    const track = { fileName: name, dataUrl: await embed(blob) };
    validateSoundtrack([track]);
    next.push(track);
  }
  return next;
}
