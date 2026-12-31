import { parseGalleryEntry } from './parse';
import { PRESET_EXHIBITS } from './presets';
import type { ExhibitManifest } from './types';

// Read raw text so malformed JSON can be reported alongside its filename in the app.
const files = import.meta.glob<string>('/collection/*.exhibit.json', {
  eager: true,
  query: '?raw',
  import: 'default',
});
// Vite expands Object.keys at build time. Public photos stay out of the JS bundle.
const photos = new Set(Object.keys(import.meta.glob('/public/photos/**/*')));

function loadCollection() {
  const paths = Object.keys(files).sort();
  if (!paths.length) return { rooms: PRESET_EXHIBITS, error: null };

  const rooms: ExhibitManifest[] = [];
  const slugs = new Map<string, string>();
  const ids = new Map<string, string>();
  for (const path of paths) {
    const name = path.slice(1);
    try {
      const room = parseGalleryEntry(JSON.parse(files[path]), photos);
      if (slugs.has(room.slug)) {
        throw new Error(`Duplicate slug. Choose a different slug from ${slugs.get(room.slug)}.`);
      }
      if (ids.has(room.id)) {
        throw new Error(`Duplicate room id. Choose a different id from ${ids.get(room.id)}.`);
      }
      slugs.set(room.slug, name);
      ids.set(room.id, name);
      rooms.push(room);
    } catch (error) {
      const reason = error instanceof SyntaxError
        ? 'Invalid JSON. Check the file for missing quotes, brackets or commas.'
        : error instanceof Error ? error.message : 'Check the exhibit format.';
      return { rooms: [], error: `${name} — ${reason}` };
    }
  }
  return { rooms, error: null };
}

const loaded = loadCollection();
export const collection: ExhibitManifest[] = loaded.rooms;
export const collectionError: string | null = loaded.error;
