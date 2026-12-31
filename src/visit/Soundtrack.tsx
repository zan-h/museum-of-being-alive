'use client';

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import type { RoomTrack } from '../exhibits/audio';
import { useGalleryAcoustics } from './galleryAcoustics';
import './soundtrack.css';

interface Props {
  tracks?: RoomTrack[];
  position?: RefObject<{ x: number; z: number; yaw: number; count: number }>;
}

const paths = {
  play: 'M6 4L19 12 6 20Z',
  pause: 'M6 5H10V19H6ZM14 5H18V19H14Z',
  next: 'M6 5L16 12 6 19ZM18 5H20V19H18Z',
  previous: 'M18 5L8 12 18 19ZM6 5H4V19H6Z',
  settings: 'M4 8H7 M11 8H20 M4 16H13 M17 16H20 M7 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M13 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24">
    <path d={paths[name]} fill={name === 'settings' ? 'none' : 'currentColor'}
      stroke={name === 'settings' ? 'currentColor' : 'none'} strokeLinecap="round" strokeWidth="1.7" />
  </svg>;
}

function time(t: number) {
  return Math.floor(t/60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}

export default function Soundtrack({ tracks, position }: Props) {
  if (!tracks?.length) return null;
  return <Player tracks={tracks} position={position} />;
}

function Player({ tracks, position }: Required<Pick<Props, 'tracks'>> & Pick<Props, 'position'>) {
  const root = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLButtonElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const source = useRef<string | undefined>(undefined);
  const awaitingStart = useRef(true);
  const panelId = useId();
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const getContext = useGalleryAcoustics(audio, .72, position);
  const index = Math.min(cursor, tracks.length-1);
  const current = tracks[index];
  const title = current.fileName.replace(/\.[^.]+$/, '') || current.fileName;

  useEffect(() => {
    const player = audio.current!;
    const hide = () => { if (document.hidden) player.pause(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', hide);
      player.pause();
      player.removeAttribute('src');
      player.load();
      source.current = undefined;
    };
  }, []);

  useEffect(() => {
    // A live room update may replace or reorder the track currently playing.
    if (source.current && source.current !== current.dataUrl) {
      const player = audio.current!;
      player.pause();
      player.removeAttribute('src');
      player.load();
      source.current = undefined;
      setElapsed(0);
      setDuration(0);
      setFailed(false);
    }
  }, [current]);

  function fail() {
    setFailed(true);
    setPlaying(false);
    setOpen(true);
  }

  const play = useCallback((i: number) => {
    const player = audio.current!;
    const next = (i + tracks.length) % tracks.length;
    const url = tracks[next].dataUrl;
    awaitingStart.current = false;
    const ctx = getContext();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => player.pause());
    setFailed(false);
    if (source.current !== url || failed || index !== next) {
      source.current = url;
      setElapsed(0);
      setDuration(0);
      setCursor(next);
      player.src = url;
    }
    void player.play().catch(error => {
      if (source.current !== url || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        awaitingStart.current = true;
        setPlaying(false);
      } else fail();
    });
  }, [getContext, tracks, index, failed]);

  useEffect(() => {
    let active = true;
    const ready = () => active && awaitingStart.current && !document.hidden;
    function start() {
      if (ready()) play(index);
    }
    function enter() {
      if (!ready()) return;
      // A blocked AudioContext can stay suspended indefinitely. Keep the
      // recording at the beginning until the room can actually be heard.
      const ctx = getContext();
      if (ctx && ctx.state !== 'running') void ctx.resume().then(start, () => {});
      else start();
    }
    function interact(event: PointerEvent | KeyboardEvent) {
      if (!ready() || !event.isTrusted) return;
      if (event.target instanceof Element &&
          (root.current?.contains(event.target) || event.target.closest('a'))) return;
      if (event instanceof KeyboardEvent &&
          (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key === 'Escape')) return;
      start();
    }
    // Give Strict Mode's first cleanup a chance to cancel graph creation.
    queueMicrotask(enter);
    document.addEventListener('visibilitychange', enter);
    window.addEventListener('pointerup', interact, true);
    window.addEventListener('keydown', interact, true);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', enter);
      window.removeEventListener('pointerup', interact, true);
      window.removeEventListener('keydown', interact, true);
    };
  }, [getContext, play, index]);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      setOpen(false);
      settings.current?.focus();
    }
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    return () => {
      document.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
    };
  }, [open]);

  function toggle() {
    if (audio.current?.paused) play(index);
    else audio.current?.pause();
  }

  return <div className="museum-soundtrack" ref={root} role="group" aria-label="Room soundtrack">
    <audio ref={audio} preload="none" crossOrigin="anonymous"
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)}
      onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
      onEnded={() => play(index+1)} onError={fail} />
    <div className="museum-soundtrack-strip">
      <button type="button" aria-label={playing ? 'Pause music' : 'Play music'} onClick={toggle}>
        <Icon name={playing ? 'pause' : 'play'} /> Music
      </button>
      <button type="button" aria-expanded={open} aria-controls={panelId} ref={settings}
        title="Soundtrack controls" aria-label="Soundtrack controls" onClick={() => setOpen(!open)}>
        <Icon name="settings" />
      </button>
    </div>
    {open && <div id={panelId} className="museum-soundtrack-panel">
      <div className="museum-soundtrack-song">
        <div aria-live="polite">
          <span>{index+1} / {tracks.length}</span>
          <strong title={title}>{title}</strong>
        </div>
        {tracks.length > 1 && <>
          <button type="button" onClick={() => play(index-1)} aria-label="Previous song"><Icon name="previous" /></button>
          <button type="button" onClick={() => play(index+1)} aria-label="Next song"><Icon name="next" /></button>
        </>}
      </div>
      {failed && <p role="alert">This song could not play. Try again or choose another song.</p>}
      {duration > 0 && <div className="museum-soundtrack-time">
        <span>{time(elapsed)}</span>
        <input type="range" aria-label="Song position" aria-valuetext={time(elapsed)} min={0} max={duration}
          step={.1} value={elapsed} onChange={event => {
            const seconds = event.currentTarget.valueAsNumber;
            audio.current!.currentTime = seconds;
            setElapsed(seconds);
          }} />
        <span>{time(duration)}</span>
      </div>}
    </div>}
  </div>;
}
