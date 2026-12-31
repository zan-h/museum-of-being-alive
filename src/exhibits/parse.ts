import { validateSoundtrack } from './audio';
import { CAPTION_STYLES, MAX_WORKS, type CaptionStyle, type EmbeddedImage } from './types';
import { MEDIUMS } from '../types';
import { clipBytes, MAX_ROOM_CLIP_BYTES, validateClip } from './clips';
import {
  isClip, SCULPTURES, ALL_INSTALLATIONS, PARALLAX, type DisplaySettings, type ArtifactSource, type ExhibitManifest, type ProceduralPlateId, type TreatmentId,
} from './types';

// Shared with the studio importer. Keep this module free of the renderer and its textures.
export const VALID_MEDIUM_IDS = new Set<string>([...MEDIUMS, ...SCULPTURES].map(medium => medium.id));
// These legacy settings are recognised on import only. Keep the source photos intact.
const retired = new Set(['gallery-frame', 'cyanotype', 'silver-gelatin', 'instant-print']);
export function importedTreatment(id: TreatmentId): TreatmentId {
  return retired.has(id) ? 'depth-parallax' : id;
}

export function validateDisplay(treatment: TreatmentId, display: DisplaySettings) {
  const { installation, parallax } = display;
  if (installation !== undefined && (!isClip(treatment) || !ALL_INSTALLATIONS.some(i => i.id === installation))) {
    throw new Error('Choose a supported installation for a video.');
  }
  if (parallax !== undefined && ((installation ?? treatment) !== 'depth-parallax' ||
      !PARALLAX.some(item => item.id === parallax))) {
    throw new Error('Choose a supported 2.5D Parallax style.');
  }
}

export const VALID_PLATES = new Set<string>([
  'park-tricycle',
  'alpine-dawn',
  'kyoto-rain',
  'rooftop-2am',
  'coastal-highway',
  'botanical-glasshouse',
  'winter-pier',
  'subway-transit',
] satisfies ProceduralPlateId[]);

function text(value: unknown, field: string, allowEmpty = false) {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) {
    throw new Error(`${field} must be ${allowEmpty ? 'a string' : 'a non-empty string'}.`);
  }
}

function unit(value: unknown, field: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${field} must be a number between 0 and 1.`);
  }
}

function embeddedImage(value: unknown) {
  if (typeof value !== 'string') return false;
  const header = /^data:image\/(jpeg|png|webp);base64,/i.exec(value);
  if (!header) return false;
  const data = value.slice(header[0].length);
  if (data.length < 16 || data.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) return false;
  // Check the signature without decoding a whole collection of images at startup.
  switch (header[1].toLowerCase()) {
    case 'jpeg': return data.startsWith('/9j/');
    case 'png': return data.startsWith('iVBORw0KGgo');
    case 'webp': return data.startsWith('UklGR') && atob(data.slice(0, 16)).endsWith('WEBP');
  }
}

export function validateCaptionStyle(value: unknown): asserts value is CaptionStyle | undefined {
  if (value !== undefined && !CAPTION_STYLES.some(style => style === value)) {
    throw new Error('Choose Light spill, Field note or Afterimage for room captions.');
  }
}

export function validateCover(value: unknown): asserts value is EmbeddedImage | undefined {
  if (value === undefined) return;
  const image = value as EmbeddedImage;
  if (!image || typeof image !== 'object' || Array.isArray(image) ||
      Object.keys(image).some(key => key !== 'fileName' && key !== 'dataUrl') ||
      !embeddedImage(image.dataUrl)) {
    throw new Error('Choose a single JPEG, PNG or WebP room cover.');
  }
  text(image.fileName, 'cover.fileName');
}

export function validateMedia(source: ArtifactSource, treatment: TreatmentId, field = 'source'): void {
  if (source?.kind !== 'dataUrl') throw new Error(field + ' must contain embedded media.');
  text(source.fileName, field + '.fileName');
  if (!embeddedImage(source.dataUrl)) {
    throw new Error(field + '.dataUrl must be an embedded JPEG, PNG or WebP photo or clip poster.');
  }
  if (source.additionalPhotos !== undefined) {
    if (source.clip !== undefined) throw new Error(field + ' can contain photos or one video, never both.');
    if (!Array.isArray(source.additionalPhotos) || !source.additionalPhotos.length) {
      throw new Error(field + '.additionalPhotos must contain at least one photo. Omit it for a single photo.');
    }
    for (const [index, photo] of source.additionalPhotos.entries()) {
      const item = `${field}.additionalPhotos[${index}]`;
      if (!photo || typeof photo !== 'object' || Array.isArray(photo) ||
          Object.keys(photo).some(key => key !== 'dataUrl' && key !== 'fileName')) {
        throw new Error(item + ' must contain only fileName and dataUrl.');
      }
      text(photo.fileName, item + '.fileName');
      if (!embeddedImage(photo.dataUrl)) {
        throw new Error(item + '.dataUrl must be an embedded JPEG, PNG or WebP photo.');
      }
    }
  }
  if (source.clip !== undefined) {
    if (!isClip(treatment)) throw new Error(field + ' needs a video treatment.');
    validateClip(source.clip, field + '.clip');
  } else if (!VALID_MEDIUM_IDS.has(treatment)) {
    throw new Error(field + ' needs a photo treatment.');
  }
}

function validateSource(source: ArtifactSource, field: string, photos: ReadonlySet<string>, treatment: TreatmentId) {
  if (source?.kind !== 'dataUrl' && source && typeof source === 'object' && 'additionalPhotos' in source) {
    throw new Error(field + '.additionalPhotos requires an embedded photo as the first image.');
  }
  if (source?.kind !== 'dataUrl' && (isClip(treatment) || (source && typeof source === 'object' && 'clip' in source))) {
    throw new Error(field + ' must include an embedded video and poster.');
  }
  switch (source?.kind) {
    case 'procedural':
      if (!VALID_PLATES.has(source.plateId)) {
        throw new Error(`${field}.plateId must be one of ${[...VALID_PLATES].join(', ')}.`);
      }
      return;
    case 'dataUrl':
      return validateMedia(source, treatment, field);
    case 'url': {
      text(source.url, field + '.url');
      let path: string;
      try {
        path = decodeURIComponent(source.url);
      } catch {
        throw new Error(`${field}.url contains invalid URL encoding.`);
      }
      if (!source.url.startsWith('/photos/') || /[?#"\\]/.test(source.url) ||
          !/\.(?:jpe?g|png|webp)$/i.test(path) || !photos.has('/public' + path)) {
        throw new Error(`${field}.url must point to an existing image under public/photos/ using /photos/filename.jpg.`);
      }
      text(source.label, field + '.label');
      return;
    }
    default:
      throw new Error(`${field}.kind must be dataUrl, url or procedural.`);
  }
}

/** Validate visitor files as authored, independently of the studio's legacy import defaults. */
export function parseGalleryEntry(value: unknown, photos: ReadonlySet<string>): ExhibitManifest {
  const room = value as ExhibitManifest;
  if (room?.schemaVersion !== '1.0' && room?.schemaVersion !== '1.1' && room?.schemaVersion !== '1.2') {
    throw new Error('Use schemaVersion "1.0", "1.1" or "1.2".');
  }
  text(room.id, 'id');
  text(room.title, 'title');
  text(room.slug, 'slug');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(room.slug)) {
    throw new Error('Use lowercase letters, digits and single hyphens for slug.');
  }
  for (const field of ['subtitle', 'year', 'curator', 'statement', 'wingCode'] as const) {
    text(room[field], field, true);
  }
  const architecture = room.architecture;
  if (typeof architecture?.accentColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(architecture.accentColor)) {
    throw new Error('Use a six-digit hex colour for architecture.accentColor, such as #f3d5a5.');
  }
  unit(architecture.fogDensity, 'architecture.fogDensity');
  text(architecture.floorCode, 'architecture.floorCode', true);

  validateCover(room.cover);
  validateCaptionStyle(room.captionStyle);
  validateSoundtrack(room.soundtrack);
  if (!Array.isArray(room.artifacts) || !room.artifacts.length || room.artifacts.length > MAX_WORKS) {
    throw new Error('Include 1 to 32 works in artifacts. Split larger selections across rooms.');
  }
  const ids = new Set<string>();
  let videoBytes = 0;
  const artifacts = room.artifacts.map((work, index) => {
    const field = `artifacts[${index}]`;
    text(work?.id, field + '.id');
    if (ids.has(work.id)) throw new Error(`${field}.id must be unique within this room.`);
    ids.add(work.id);
    text(work.chapterLabel, field + '.chapterLabel', true);
    const mediumId = importedTreatment(work.mediumId);
    validateDisplay(mediumId, work);
    if (isClip(mediumId)) {
      if (room.schemaVersion === '1.0') throw new Error(`${field}.mediumId requires schemaVersion "1.1" or "1.2".`);
    } else if (!VALID_MEDIUM_IDS.has(mediumId)) {
      throw new Error(`${field}.mediumId is not a supported treatment.`);
    }
    for (const key of ['lucidity', 'depth', 'mist', 'drift'] as const) {
      unit(work.params?.[key], `${field}.params.${key}`);
    }
    if (typeof work.params.asciiMode !== 'boolean') {
      throw new Error(`${field}.params.asciiMode must be true or false.`);
    }
    text(work.placard?.title, field + '.placard.title');
    for (const key of ['specimenNumber', 'date', 'coordinates', 'reflection'] as const) {
      text(work.placard[key], `${field}.placard.${key}`, true);
    }
    if (work.source?.kind === 'dataUrl' && work.source.additionalPhotos !== undefined && room.schemaVersion !== '1.2') {
      throw new Error(`${field}.source.additionalPhotos requires schemaVersion "1.2".`);
    }
    validateSource(work.source, field + '.source', photos, mediumId);
    if (work.source.kind === 'dataUrl' && work.source.clip) {
      videoBytes += clipBytes(work.source.clip.dataUrl);
      if (videoBytes > MAX_ROOM_CLIP_BYTES) throw new Error('Clips in one room cannot exceed 45 MiB in total.');
    }
    return { ...work, mediumId };
  });
  return { ...room, artifacts };
}
