import { useEffect, useState } from 'react';
import { MAX_WORKS, type ExhibitManifest } from './types';

export const storeName = 'creator';
const key = 'gallery';
const signal = 'museum-gallery-revision';
export function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('museum-room-draft', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// This is the last *complete* version of the active room. Keep media out
// of the small header so that editing a caption never rewrites a movie.
export function saveDisplay(store: IDBObjectStore, room: ExhibitManifest, revision: number, old?: ExhibitManifest) {
  const { artifacts, cover, soundtrack, ...metadata } = room;
  if (!old || old.cover !== cover) {
    if (cover) store.put(cover, key + 'Cover');
    else store.delete(key + 'Cover');
  }
  const works = artifacts.map(({ source, ...work }, i) => {
    if (old?.artifacts[i]?.source !== source) store.put(source, key + i);
    return work;
  });
  for (let i = artifacts.length; i < (old?.artifacts.length ?? MAX_WORKS); i++) store.delete(key + i);
  if (!old || old.soundtrack !== soundtrack) {
    if (soundtrack?.length) store.put(soundtrack, key + 'Songs');
    else store.delete(key + 'Songs');
  }
  store.put({ revision, metadata, works }, key);
}

export function notifyDisplay(revision: number) {
  try { localStorage.setItem(signal, String(revision)); } catch { /* refresh on focus */ }
}

interface LocalRoom { revision: number; room: ExhibitManifest }
async function readDisplay(after: number, slug?: string) {
  const db = await openDatabase();
  try {
    return await new Promise<LocalRoom | undefined>((resolve, reject) => {
      const tx = db.transaction(storeName);
      const store = tx.objectStore(storeName);
      const read = store.get(key);
      tx.onabort = () => reject(tx.error);
      read.onsuccess = () => {
        const header = read.result;
        if (!header || header.revision <= after || (slug && header.metadata.slug !== slug)) return resolve(undefined);
        const media = header.works.map((_: unknown, i: number) => store.get(key + i));
        const audio = store.get(key + 'Songs');
        const cover = store.get(key + 'Cover');
        tx.oncomplete = () => {
          const artifacts = header.works.map((work: object, i: number) => ({ ...work, source: media[i].result }));
          resolve({ revision: header.revision, room: { ...header.metadata, artifacts, cover: cover.result, soundtrack: audio.result } });
        };
      };
    });
  } finally { db.close(); }
}

export function useLocalRoom(slug?: string) {
  const [local, setLocal] = useState<LocalRoom | null>();
  useEffect(() => {
    let stopped = false;
    let revision = -1;
    let timer: number;
    async function refresh() {
      const result = await readDisplay(revision, slug).catch(() => undefined);
      if (stopped) return;
      if (result && result.revision > revision) {
        revision = result.revision;
        setLocal(result);
      } else if (revision === -1) setLocal(null);
    }
    function changed(event: StorageEvent) {
      if (event.key !== signal) return;
      clearTimeout(timer);
      timer = window.setTimeout(refresh, 300);
    }
    window.addEventListener('storage', changed);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('storage', changed);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [slug]);
  return local;
}
