import type { ExhibitManifest } from '../exhibits/types';

export function roomCover(room: ExhibitManifest) {
  const source = room.artifacts[0].source;
  if (source.kind === 'dataUrl') return source.dataUrl;
  if (source.kind === 'url') return source.url;
  return '/museum-art/2026-wrapped.webp';
}

export function workCount(room: ExhibitManifest) {
  const count = room.artifacts.length;
  return count + (count === 1 ? ' work' : ' works');
}
