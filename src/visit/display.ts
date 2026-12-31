import type { ExhibitManifest } from '../exhibits/types';

export function roomCover(room: ExhibitManifest) {
  return room.cover?.dataUrl ?? '';
}

export function workCount(room: ExhibitManifest) {
  const count = room.artifacts.length;
  return count + (count === 1 ? ' work' : ' works');
}
