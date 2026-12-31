import type { ArtifactSource, EmbeddedImage } from '../exhibits/types';
import { compressImageFileToDataUrl } from '../exhibits/serialization';

type Media = Extract<ArtifactSource, { kind: 'dataUrl' }>;

// Keep the first photo as the existing cover. Never carry metadata about other
// photos along when that cover is moved or deleted.
export function photosOf(media?: Media): EmbeddedImage[] {
  if (!media || media.clip) return [];
  return [{ fileName: media.fileName, dataUrl: media.dataUrl }, ...(media.additionalPhotos ?? [])];
}

export function asSeries([first, ...rest]: EmbeddedImage[]): Media {
  if (!first) throw new Error('Choose at least one photo.');
  return { kind: 'dataUrl', ...first, ...(rest.length ? { additionalPhotos: rest } : {}) };
}

export async function readPhotos(files: File[]): Promise<EmbeddedImage[]> {
  if (!files.every(file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    throw new Error('Choose JPEG, PNG or WebP photos, or a single MP4, MOV or WebM video.');
  }
  const batch: EmbeddedImage[] = [];
  // Decode one original at a time to contain memory use on phones. Commit
  // the batch only once every photo has loaded.
  for (const file of files) {
    try {
      batch.push({ fileName: file.name, dataUrl: await compressImageFileToDataUrl(file, 1080) });
    } catch {
      throw new Error('Could not open ' + file.name + '. No photos were changed.');
    }
  }
  return batch;
}
