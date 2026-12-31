import { storeName, openDatabase, saveDisplay, notifyDisplay } from '../exhibits/localRoom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { validateSoundtrack, type RoomTrack } from '../exhibits/audio';
import { clipBytes, MAX_ROOM_CLIP_BYTES } from '../exhibits/clips';
import { importedTreatment, parseGalleryEntry, validateCaptionStyle, validateCover, validateDisplay, validateMedia } from '../exhibits/parse';
import { PRESET_EXHIBITS } from '../exhibits/presets';
import { MAX_WORKS, isClip, type ExhibitManifest } from '../exhibits/types';
import { buildRoom, effects, type Draft } from './room';

export interface RoomDraft {
  title: string;
  works: Draft[];
  index: number;
  photoIndex?: number;
  previous?: ExhibitManifest;
  soundtrack?: RoomTrack[];
  cover?: ExhibitManifest['cover'];
  captionStyle?: ExhibitManifest['captionStyle'];
}

const format = 'museum-draft';
function versionFor(draft: RoomDraft) {
  return draft.works.some(work => work.photo?.additionalPhotos?.length) ? 2 : 1;
}
const maxWorks = MAX_WORKS;

export function parseDraft(input: unknown): RoomDraft {
  const data = (typeof input === 'string' ? JSON.parse(input) : input) as
    RoomDraft & { format: string; version: number };
  if (data?.format !== format || (data.version !== 1 && data.version !== 2)) throw new Error('Unsupported museum draft format.');
  if (typeof data.title !== 'string' || !Array.isArray(data.works) ||
      !data.works.length || data.works.length > maxWorks ||
      !Number.isInteger(data.index) || data.index < 0 || data.index >= data.works.length) {
    throw new Error('Invalid room name, exhibit list or selection in this draft.');
  }

  validateSoundtrack(data.soundtrack);
  validateCover(data.cover);
  validateCaptionStyle(data.captionStyle);
  let bytes = 0;
  const works = data.works.map((work: Draft, i) => {
    const treatment = importedTreatment(work?.treatment);
    if (typeof work?.title !== 'string' || typeof work.words !== 'string' ||
        typeof treatment !== 'string' || !Object.hasOwn(effects, treatment) ||
        (!work.photo && isClip(treatment))) {
      throw new Error('Invalid text or treatment in exhibit ' + (i + 1) + '.');
    }
    validateDisplay(treatment, work);
    const { title, words, photo, original, installation, parallax } = work;
    if (photo !== undefined) {
      if (photo?.kind !== 'dataUrl') throw new Error('Draft media must be embedded in the file.');
      validateMedia(photo, treatment);
      if (photo.clip) bytes += clipBytes(photo.clip.dataUrl);
      if (bytes > MAX_ROOM_CLIP_BYTES) throw new Error('This draft exceeds the total room clip size limit.');
    }
    if (original !== undefined && (!original?.placard || !original.params || !data.previous)) {
      throw new Error('Invalid imported exhibit details.');
    }
    return { title, words, treatment, photo, installation, parallax,
      original: original && { placard: original.placard, params: original.params } };
  });

  const photoIndex = data.photoIndex ?? 0;
  if (!Number.isInteger(photoIndex) || photoIndex < 0 ||
      photoIndex > (works[data.index].photo?.additionalPhotos?.length ?? 0)) {
    throw new Error('Invalid photo selection in this draft.');
  }

  let previous: ExhibitManifest | undefined;
  if (data.previous !== undefined) {
    // Validate imported room settings and placards using the gallery schema. The
    // procedural placeholder only lives in this check. Drafts keep no old media.
    const sample = PRESET_EXHIBITS[0].artifacts[0];
    const artifacts = works.map(({ original }, i) => ({ ...sample, ...original, id: String(i) }));
    const room = parseGalleryEntry({ ...data.previous, artifacts }, new Set());
    previous = { ...room, artifacts: [], soundtrack: undefined, cover: undefined, captionStyle: undefined };
  }
  return { title: data.title, index: data.index, photoIndex, works, previous, soundtrack: data.soundtrack, cover: data.cover,
    captionStyle: data.captionStyle === 'light' ? undefined : data.captionStyle };
}

export function downloadDraft(draft: RoomDraft) {
  const json = JSON.stringify({ format, version: versionFor(draft), ...draft });
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  const name = draft.title.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  link.download = (name || 'untitled') + '.museum-draft.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const messages = {
  loading: 'Checking for a saved draft…',
  empty: 'Your draft will save in this browser.',
  saving: 'Saving draft…',
  saved: 'Draft saved in this browser.',
  error: 'Autosave unavailable. Download a draft before leaving.',
  conflict: 'Another tab saved a newer draft. Download this copy before reloading.',
};
type Status = keyof typeof messages;

// Keep large embedded media in separate slots. Typing only writes the small
// metadata record. Media replacements and their metadata commit atomically.
function read(db: IDBDatabase): Promise<{ revision: number; displayReady?: boolean; draft: RoomDraft } | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName);
    const store = tx.objectStore(storeName);
    const header = store.get('room');
    const audio = store.get('soundtrack');
    const cover = store.get('cover');
    const media = Array.from({ length: maxWorks }, (_, i) => store.get(i));
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      try {
        const record = header.result;
        if (!record) return resolve(undefined);
        const works = record.works.map((work: Draft, i: number) => ({ ...work, photo: media[i].result }));
        resolve({ revision: record.revision, displayReady: record.displayReady, draft: parseDraft({ ...record, works, soundtrack: audio.result, cover: cover.result }) });
      } catch (error) {
        reject(error);
      }
    };
  });
}

function display(draft: RoomDraft) {
  return draft.title.trim() && draft.works.every(work => work.photo)
    ? buildRoom(draft.title, draft.works, draft.previous, draft.soundtrack, draft.cover, draft.captionStyle) : undefined;
}

function write(db: IDBDatabase, revision: number, old: RoomDraft, next: RoomDraft): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    // The revision comparison and write share one transaction across all tabs.
    const check = store.get('room');
    let conflict = false;
    let published = false;
    check.onsuccess = () => {
      if ((check.result?.revision ?? 0) !== revision) {
        conflict = true;
        return;
      }
      const complete = display(next);
      const changed = old.works !== next.works || old.title !== next.title || old.soundtrack !== next.soundtrack ||
        old.cover !== next.cover || old.captionStyle !== next.captionStyle;
      if (complete && (changed || !check.result?.displayReady)) {
        saveDisplay(store, complete, revision+1, check.result?.displayReady ? display(old) : undefined);
        published = true;
      }
      const works = next.works.map(({ photo, ...work }) => work);
      const { soundtrack, cover, ...metadata } = next;
      store.put({ format, version: versionFor(next), ...metadata, works, displayReady: Boolean(complete), revision: revision + 1 }, 'room');
      if (cover !== old.cover) {
        if (cover) store.put(cover, 'cover');
        else store.delete('cover');
      }
      if (soundtrack !== old.soundtrack) {
        if (soundtrack?.length) store.put(soundtrack, 'soundtrack');
        else store.delete('soundtrack');
      }
      for (let i = 0; i < Math.max(old.works.length, next.works.length); i++) {
        const media = next.works[i]?.photo;
        if (media === old.works[i]?.photo) continue;
        if (media) store.put(media, i);
        else store.delete(i);
      }
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      if (published) notifyDisplay(revision + 1);
      resolve(!conflict);
    };
  });
}

interface Session {
  queue: (draft: RoomDraft) => void;
  flush: () => void;
}

export function useDraftStore(draft: RoomDraft, onRestore: (stored: RoomDraft) => void) {
  const [status, setStatus] = useState<Status>('loading');
  const session = useRef<Session | null>(null);
  const first = useRef(draft);
  const restore = useRef(onRestore);
  restore.current = onRestore;

  useEffect(() => {
    let closed = false;
    let db: IDBDatabase | undefined;
    let revision = 0;
    let saved = first.current;
    let latest = saved;
    let writing = false;

    function queue(next: RoomDraft) {
      if (next.works === latest.works && next.title === latest.title && next.soundtrack === latest.soundtrack && next.cover === latest.cover &&
          next.captionStyle === latest.captionStyle && next.index === latest.index && next.photoIndex === latest.photoIndex && next.previous === latest.previous) return;
      latest = next;
      setStatus('saving');
      // Start immediately. While a transaction runs, keep only the latest edit in the queue.
      void flush();
    }

    async function flush() {
      if (!db || writing || saved === latest || !session.current) return;
      const snapshot = latest;
      writing = true;
      try {
        if (!(await write(db, revision, saved, snapshot))) {
          session.current = null;
          setStatus('conflict');
          return;
        }
        revision++;
        saved = snapshot;
        if (latest === saved) setStatus('saved');
      } catch {
        setStatus('error');
      } finally {
        writing = false;
        if (latest !== snapshot) void flush();
        else if (closed) db.close();
      }
    }

    async function start() {
      try {
        db = await openDatabase();
        if (closed) return db.close();
        const stored = await read(db);
        if (closed) return db.close();
        if (stored) {
          revision = stored.revision;
          latest = saved = stored.draft;
          // Upgrade pre-gallery drafts once, using the same conflict check.
          if (!stored.displayReady && display(saved)) {
            if (await write(db, revision, saved, saved)) revision++;
            if (closed) return db.close();
          }
          restore.current(stored.draft);
        }
        session.current = { queue, flush };
        setStatus(stored ? 'saved' : 'empty');
      } catch {
        db?.close();
        if (!closed) setStatus('error');
      }
    }

    const onHidden = () => { if (document.hidden) void flush(); };
    void start();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      closed = true;
      void flush();
      if (!writing) db?.close();
    };
  }, []);

  // Invalidate the prior save indicator before the edited content is painted.
  useLayoutEffect(() => session.current?.queue(draft), [draft]);
  return { status, message: messages[status], flush: () => session.current?.flush() };
}
