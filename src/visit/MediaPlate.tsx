'use client';

import { useEffect, useRef, useState } from 'react';
import { followVideo } from './film';
import { FILM_STUDIES, isClip, type ArtifactSource, type TreatmentId } from '../exhibits/types';
import './plate.css';

interface Props {
  image: string;
  clip: NonNullable<Extract<ArtifactSource, { kind: 'dataUrl' }>['clip']>;
  treatment: TreatmentId;
  title: string;
  onFrame?: (canvas: HTMLCanvasElement | null, seconds?: number, reset?: boolean) => void;
  onFlatFallback?: () => void;
}

function clock(value: number) {
  return '0:' + String(Math.floor(value)).padStart(2, '0');
}

export default function MediaPlate({ image, clip, treatment, title, onFrame, onFlatFallback }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const projection = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLElement>(null);
  const study = FILM_STUDIES.find(id => treatment === id);
  const projected = study ?? (onFrame && isClip(treatment) ? treatment : undefined);
  const [unavailable, setUnavailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [failedClip, setFailedClip] = useState<Props['clip']>();
  const failed = failedClip === clip;
  const [time, setTime] = useState(0);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.muted = true;
    setMuted(true);
    setFailedClip(undefined);
    setTime(0);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    // A blob URL lets the browser seek in the original movie without a server.
    const hosted = clip.dataUrl.startsWith('/museum-art/');
    let url = clip.dataUrl;
    if (!hosted) {
      const comma = url.indexOf(',');
      const binary = atob(url.slice(comma + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      url = URL.createObjectURL(new Blob([bytes], { type: url.slice(5, url.indexOf(';')) }));
    }
    el.src = url;
    if (!reduced.matches && !document.hidden) void el.play().catch(() => {});
    const pauseIfHidden = () => { if (document.hidden || reduced.matches) el.pause(); };
    document.addEventListener('visibilitychange', pauseIfHidden);
    reduced.addEventListener('change', pauseIfHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseIfHidden);
      reduced.removeEventListener('change', pauseIfHidden);
      el.pause();
      el.removeAttribute('src');
      el.load();
      if (!hosted) URL.revokeObjectURL(url);
    };
  }, [clip]);

  useEffect(() => {
    const el = video.current;
    const canvas = projection.current;
    setUnavailable(false);
    if (!el || !canvas || !projected || failed) return;
    const stop = followVideo(el, canvas, projected, () => {
      setUnavailable(true);
      if (onFrame) onFlatFallback?.();
    }, onFrame);
    return () => { stop(); onFrame?.(null); };
  }, [clip, projected, failed, onFrame, onFlatFallback]);

  // timeupdate fires only a few times a second. Keep the glint moving
  // with the clip without re-rendering the controls for every frame.
  useEffect(() => {
    const el = video.current;
    const bar = playhead.current;
    if (!el || !bar || !playing || failed) return;
    let frame: number;
    const tick = () => {
      bar.style.width = Math.min(100, el.currentTime / clip.duration * 100) + '%';
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [clip, playing, failed]);

  function togglePlayback() {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(error => {
      if (error.name !== 'AbortError') setFailedClip(clip);
    });
    else el.pause();
  }

  return (
    <div className="museum-plate" data-spatial={!!onFrame || undefined} data-finish={treatment} data-playing={playing || undefined}>
      <div className="museum-mount">
        <div className="museum-emulsion">
          {!failed ? (
            <video ref={video} loop playsInline muted={muted} poster={image} aria-label={title}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onError={() => { if (video.current?.getAttribute('src')) setFailedClip(clip); }}
              onTimeUpdate={event => setTime(event.currentTarget.currentTime)} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img draggable={false} alt={title} src={image} />
          )}
          {projected && !failed && <canvas key={study ? "film" : "classic"} className="museum-projection" ref={projection} aria-hidden="true" hidden />}
          {unavailable && study && !failed && <span className="museum-film-note" role="status">
            Effect unavailable · Playing original
          </span>}
          {treatment === 'camcorder' && <span className="museum-tape" aria-hidden="true">
            {playing ? '▶ PLAY' : 'Ⅱ PAUSE'}　SP　{clock(time)}
          </span>}
        </div>
      </div>
      <div className="museum-film-controls" role="group" aria-label="Clip controls">
        {failed ? <span role="status">Showing a still. This browser couldn’t play the clip.</span> :
          <>
            <button type="button" onClick={togglePlayback} aria-label={playing ? 'Pause clip' : 'Play clip'}>
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d={playing ? 'M5 3h2.5v14H5zM12.5 3H15v14h-2.5z' : 'M5 2v16l13-8z'} />
              </svg>
            </button>
            <div className="museum-film-seek">
              <input aria-label="Clip position" type="range" min="0" max={clip.duration} step="0.01" value={time}
                aria-valuetext={clock(time) + ' of ' + clock(Math.ceil(clip.duration))}
                onChange={event => {
                  const next = event.currentTarget.valueAsNumber;
                  if (video.current) video.current.currentTime = next;
                  setTime(next);
                }} />
              <i ref={playhead} aria-hidden="true"
                style={playing ? undefined : { width: Math.min(100, time / clip.duration * 100) + '%' }} />
              <span aria-hidden="true">{clock(time)} / {clock(Math.ceil(clip.duration))}</span>
            </div>
            <button type="button" aria-label={muted ? 'Unmute clip' : 'Mute clip'} onClick={() => {
              if (video.current) video.current.muted = !muted;
              setMuted(!muted);
            }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
                <path d="M3 9h4l5-4v14l-5-4H3z" />
                <path d={muted ? 'm16 9 6 6m0-6-6 6' : 'M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14'} />
              </svg>
            </button>
          </>}
      </div>
    </div>
  );
}
