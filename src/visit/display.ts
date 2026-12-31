import type { ExhibitManifest } from '../exhibits/types';

// Milliseconds. The camera uses the same pace as the photo timer.
export const PHOTO_TIMING = { arrival: 4800, guidedArrival: 6600, next: 3800, manual: 7000 } as const;

export function roomCover(room: ExhibitManifest) {
  return room.cover?.dataUrl ?? '';
}

export function workCount(room: ExhibitManifest) {
  const count = room.artifacts.length;
  return count + (count === 1 ? ' work' : ' works');
}
