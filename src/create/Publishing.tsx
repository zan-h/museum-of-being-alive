import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExhibitManifest } from '../exhibits/types';

interface Target { label: string; token: string; slug: string }
const endpoint = '/__museum/publish';

// The standard starter has no publishing service. Only a configured local
// preview server can offer an external destination. Never persist consent.
export function usePublishing(room: ExhibitManifest | null, ready: boolean) {
  const [site, setSite] = useState<Target>();
  const [auto, setAuto] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const sent = useRef<ExhibitManifest | null>(null);
  const enabled = Boolean(site && room?.slug === site.slug);
  useEffect(() => {
    if (location.hostname !== '127.0.0.1') return;
    let disposed = false;
    void fetch(endpoint, { cache: 'no-store', redirect: 'error' }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
      const target = await response.json();
      if (!disposed && target?.token && target.slug && target.label) setSite(target);
    }).catch(() => {});
    return () => { disposed = true; };
  }, []);
  const reset = useCallback(() => { setAuto(false); setMessage(''); }, []);
  const publish = useCallback(async () => {
    if (!room || !site || !enabled || !ready || sending) return;
    setSending(true);
    setMessage('Preparing the public room…');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', redirect: 'error', headers: { 'Content-Type':'application/json', 'X-Museum-Publish':site.token },
        body: JSON.stringify(room),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      sent.current = room;
      setMessage(result.message);
    } catch {
      setAuto(false);
      setMessage('Publication failed. Your local room is saved. Check the publishing server before retrying.');
    } finally { setSending(false); }
  }, [room, site, enabled, ready, sending]);

  const pending = auto && enabled && !sending && sent.current !== room;
  useEffect(() => {
    if (!pending || !ready) return;
    const timer = window.setTimeout(publish, 15000);
    return () => window.clearTimeout(timer);
  }, [pending, ready, publish]);
  useEffect(() => { if (room && !enabled) reset(); }, [room, enabled, reset]);
  const panel = site && (enabled || auto) && <section className="make-public" aria-label="Website publishing">
    <label>
      <input type="checkbox" checked={auto} onChange={event => setAuto(event.target.checked)} />
      Auto-publish to {site.label}
    </label>
    <button disabled={!enabled || !ready || sending} onClick={publish}>{sending ? 'Sending…' : 'Publish now ↗'}</button>
    <p role="status">{pending ? 'Publishing after 15 seconds without edits. Switch off to cancel.'
      : auto && !room ? 'Waiting for every exhibit to have media.' : message || 'Off by default. Applies to this editing session.'}
      {' '}The public room includes your photos, clips, words and songs.</p>
  </section>;
  return { panel, reset };
}
