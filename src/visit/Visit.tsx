'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HallwayStage, type HallwayStageHandle } from '../components/HallwayStage';
import { getProceduralPlatePreviewUrl } from '../exhibits/proceduralPlates';
import { isClip, type CaptionStyle, type ExhibitManifest } from '../exhibits/types';
import ViewAngle from './ViewAngle';
import { createWalkInput, FreeWalkControls } from './FreeWalk';
import MediaPlate from './MediaPlate';
import Soundtrack from './Soundtrack';
import Reflection from './Reflection';
import { Arrow, numberLabel, usePaging } from './paging';
import { PHOTO_TIMING, roomCover, workCount } from './display';
import './rooms.css';
import './visit.css';

function photoCount(room: ExhibitManifest, index: number) {
  const { source } = room.artifacts[index];
  return 1 + (source.kind === 'dataUrl' ? source.additionalPhotos?.length ?? 0 : 0);
}

// A pause or a manually chosen photo belongs to this work. A new work
// starts with a clean slate, including when steering in Free walk.
type Position = { index: number; photo: number; autoplay?: boolean; manual?: boolean };
const reducedMotion = '(prefers-reduced-motion: reduce)';

export default function Visit({ room, onBack, initialIndex = 0, initialPhoto = 0 }: {
  room: ExhibitManifest;
  onBack?: () => void;
  initialIndex?: number;
  initialPhoto?: number;
}) {
  const stage = useRef<HallwayStageHandle>(null);
  const listener = useRef({ x: 0, z: 0, yaw: 0, count: room.artifacts.length });
  const workRail = useRef<HTMLDivElement>(null);
  const [input] = useState(createWalkInput);
  const [roaming, setRoaming] = useState(false);
  const [caption, setCaption] = useState<'waiting' | 'open' | 'hidden'>('waiting');
  const [example, setExample] = useState<CaptionStyle>();
  const [nearby, setNearby] = useState<number | null>(null);
  const [view, setView] = useState<'loading' | 'hallway' | 'still'>('loading');
  const [angle, setAngle] = useState(0);
  const [walking, setWalking] = useState(false);
  const [flat, setFlat] = useState(false);
  const [overview, setOverview] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [{ index, photo, autoplay, manual }, setPosition] = useState<Position>({ index: initialIndex, photo: initialPhoto });
  const count = room.artifacts.length;
  const { placard, source, mediumId } = room.artifacts[index];
  const canRead = roaming && nearby === index && !!placard.reflection.trim();
  const reading = canRead && caption === 'open';
  const style = example ?? room.captionStyle ?? 'light';
  const toggleCaption = () => setCaption(current => current === 'open' ? 'hidden' : 'open');
  const clip = source.kind === 'dataUrl' ? source.clip : undefined;
  const mounted = isClip(mediumId) && Boolean(clip) && (!roaming || nearby !== null);
  const spatial = mounted && view !== 'still' && (overview || !flat);
  const showFilm = useCallback((frame: HTMLCanvasElement | null, seconds?: number, reset?: boolean) =>
    stage.current?.projectFrame(index, frame, seconds, reset), [index]);
  const fallBack = useCallback(() => { setOverview(false); setFlat(true); setWalking(false); setRoaming(false); }, []);
  const manually = () => { setWalking(false); setAngle(0); setFlat(false); setRoaming(false); };
  const total = photoCount(room, index);
  const atSeries = total > 1 && !overview && view !== 'loading' && (!roaming || nearby === index);
  const cycling = atSeries && (walking || (autoplay ?? !reduced));
  // Allow time to settle and read on arrival. An explicit step gives the
  // visitor longer to study that image before the series continues.
  const hold = walking && photo === 0
    ? Math.max(PHOTO_TIMING.guidedArrival, ((clip?.duration ?? 0) + 1.5) * 1000)
    : manual && !walking ? PHOTO_TIMING.manual
    : photo === 0 ? PHOTO_TIMING.arrival : PHOTO_TIMING.next;
  const extra = source.kind === 'dataUrl' ? source.additionalPhotos?.[photo - 1] : undefined;
  const seriesPhoto = useMemo(() => !overview && !mounted && extra ? { index, photo: extra } : undefined,
    [overview, mounted, index, extra]);
  const image = () => extra ? extra.dataUrl : source.kind === 'procedural' ? getProceduralPlatePreviewUrl(source.plateId)
    : source.kind === 'url' ? source.url : source.dataUrl;
  const roomsURL = '/?room=' + room.slug + '#museum';

  // Swipes follow every image in order. The work rail jumps whole exhibits.
  const advance = useCallback((by: number, manual = false) => {
    setOverview(false);
    setPosition(position => {
      const next = position.photo + by;
      if (!overview && next >= 0 && next < photoCount(room, position.index)) {
        return { ...position, photo: next, manual };
      }
      const target = (position.index + by + count) % count;
      const photo = by < 0 && !overview ? photoCount(room, target) - 1 : 0;
      return target === position.index ? { ...position, photo, manual } : { index: target, photo };
    });
  }, [room, count, overview]);
  const browse = useCallback((by: number) => {
    setWalking(false);
    setAngle(0);
    setFlat(false);
    advance(by, true);
  }, [advance]);
  const { root, handlers } = usePaging(browse, true, !roaming && (count > 1 || total > 1));

  const select = (i: number) => {
    manually();
    setOverview(false);
    setPosition({ index: (i + count) % count, photo: 0 });
  };
  const selectPhoto = (by: number) => {
    if (!roaming) manually();
    setPosition(previous => ({ ...previous, photo: (previous.photo + by + total) % total, manual: true }));
  };
  const stopWalk = useCallback(() => {
    setWalking(false);
    if (total > 1) setPosition(previous => ({ ...previous, autoplay: false }));
  }, [total]);

  // A shareable preview does not change the choice saved in the editor.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('caption');
    if (value === 'light' || value === 'note' || value === 'echo') setExample(value);
  }, []);

  // Ignore works glanced at while turning. A visitor's dismissal lasts
  // until they leave the bay, including when they cycle its photographs.
  useEffect(() => {
    if (!canRead || caption !== 'waiting') return;
    const id = window.setTimeout(() => setCaption('open'), 190);
    return () => window.clearTimeout(id);
  }, [canRead, caption, index]);

  function beginVisit() {
    setView('hallway');
    // Choose once, after hydration. Rotation and resizing keep a visitor's chosen mode.
    const phone = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 540px) and (max-width: 1024px)');
    if (phone.matches) setWalking(!window.matchMedia(reducedMotion).matches);
    else {
      stage.current?.walkFrom(initialIndex);
      setRoaming(true);
    }
  }

  function toggleFreeWalk() {
    if (roaming) { setRoaming(false); return; }
    root.current?.focus({ preventScroll: true });
    stage.current?.walkFrom(overview ? null : index);
    setOverview(false);
    setWalking(false);
    setFlat(false);
    setAngle(0);
    setNearby(null);
    setRoaming(true);
  }

  function approach(work: number | null) {
    if (nearby !== work) setCaption('waiting');
    setNearby(work);
    if (work !== null) setPosition(previous => previous.index === work ? previous : { index: work, photo: 0 });
  }

  function toggleWalk() {
    setRoaming(false);
    if (walking) { stopWalk(); return; }
    if (overview || (index === count - 1 && photo === total - 1)) setPosition({ index: 0, photo: 0 });
    else setPosition({ index, photo });
    setOverview(false);
    setAngle(0);
    setFlat(false);
    setWalking(true);
  }

  useEffect(() => {
    const preference = window.matchMedia(reducedMotion);
    function motion() {
      setReduced(preference.matches);
      if (preference.matches) {
        setWalking(false);
        setPosition(current => current.autoplay ? { ...current, autoplay: undefined } : current);
      }
    }
    motion();
    preference.addEventListener('change', motion);
    return () => preference.removeEventListener('change', motion);
  }, []);

  useEffect(() => {
    function visibility() {
      setHidden(document.hidden);
      if (document.hidden && walking) stopWalk();
    }
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [walking, stopWalk]);

  // One clock owns both modes. The tour continues to the next work, while
  // lingering at a plinth loops only that work's own photographs.
  useEffect(() => {
    if (hidden || (!walking && !cycling)) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      if (!walking) setPosition(current => current.index === index && current.photo === photo
        ? { ...current, photo: (photo + 1) % total, manual: false } : current);
      else if (index === count-1 && photo === total-1) stopWalk();
      else advance(1);
    }, hold);
    return () => window.clearTimeout(timer);
  }, [hidden, walking, roaming, cycling, index, photo, total, count, advance, hold, stopWalk]);

  useEffect(() => {
    if (roaming || view !== 'hallway') return;
    setCaption('waiting');
    if (overview) stage.current?.jumpToEntrance();
    else stage.current?.jumpToArtifact(index);
  }, [roaming, overview, index, view]);

  // Long rooms need comfortably sized targets. Keep the selected marker
  // visible on jumps, photo swipes, and when a phone changes orientation.
  useEffect(() => {
    const rail = workRail.current;
    if (!rail) return;
    const reveal = () => {
      if (rail.clientWidth && rail.scrollWidth > rail.clientWidth) {
        rail.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    };
    const resize = new ResizeObserver(reveal);
    resize.observe(rail);
    reveal();
    return () => resize.disconnect();
  }, [roaming, index, overview, count]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (canRead && (event.code === 'Space' || event.key === ' ')) {
        // Native controls keep their own Space activation, including the prompt button.
        if (event.target instanceof Element &&
            event.target.closest('button, a, input, select, textarea, [contenteditable], [role="slider"]')) return;
        event.preventDefault();
        if (!event.repeat) toggleCaption();
        return;
      }
      if (event.key !== 'Escape') return;
      if (reading) { setCaption('hidden'); return; }
      if (roaming) { setRoaming(false); return; }
      if (onBack) onBack();
      else window.location.assign(roomsURL);
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [roomsURL, onBack, roaming, canRead, index, reading]);

  const photos = total > 1 && (
    <div className="museum-photos" role="group" aria-label="Photos in this exhibit" aria-live="off">
      <button aria-label="Previous photo" onClick={() => selectPhoto(-1)}><Arrow back /></button>
      <button type="button" className="museum-photo-toggle" aria-label={cycling ? 'Pause photos' : 'Play photos'}
        title={cycling ? 'Pause photos' : 'Play photos'} aria-describedby="work-photo"
        onClick={() => {
          if (walking) stopWalk();
          else setPosition({ index, photo, autoplay: !cycling });
        }}>
        <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d={cycling ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 2l10 6-10 6z'} />
        </svg>
        <span id="work-photo">Photo {numberLabel(photo + 1)} / {numberLabel(total)}</span>
        {cycling && !reduced && !hidden && <i key={photo + '-' + hold} aria-hidden="true" style={{ animationDuration: hold + 'ms' }} />}
      </button>
      <button aria-label="Next photo" onClick={() => selectPhoto(1)}><Arrow /></button>
    </div>
  );

  return (
    <section className="museum-visit" tabIndex={-1} aria-label={room.title} ref={root} {...handlers} data-view={view} data-roaming={roaming || undefined} data-mounted={mounted || undefined} data-spatial={spatial || undefined}>
      {view === 'still' ? !mounted && (
        <div className="museum-still" aria-label={placard.title} role="img"
          style={{ backgroundImage: 'url("' + image() + '")' }} />
      ) : (
        <HallwayStage ref={stage} exhibit={room} guided suspended={mounted && !spatial} angle={angle} walking={walking} seriesPhoto={seriesPhoto} onPickArtifact={select}
          listener={listener} freeWalk={roaming ? input : undefined} onActiveArtifactChange={roaming ? approach : undefined}
          onReady={beginVisit}
          onUnavailable={() => { setView('still'); setOverview(false); setWalking(false); setRoaming(false); }} />
      )}
      {view === 'loading' && !mounted && (
        <div className="museum-loading" role="status" style={roomCover(room) ? { backgroundImage: 'url("' + roomCover(room) + '")' } : undefined}>
          Opening exhibit…
        </div>
      )}

      <header className="museum-visit-header">
        <a href={onBack ? '/create' : roomsURL} draggable={false}
          onClick={onBack ? event => { event.preventDefault(); onBack(); } : undefined}>
          <Arrow back /> {onBack ? 'Edit room' : 'Museum'}
        </a>
        <h1>{room.title}</h1>
        {view === 'hallway' && (
          <div className="museum-walk">
            <button onClick={toggleWalk} aria-pressed={walking}>{walking ? 'Stop walk' : 'Auto walk'}</button>
            <button onClick={toggleFreeWalk} aria-pressed={roaming}
              title={roaming ? 'Return to the selected work (Esc)' : 'Walk with the arrow keys or on-screen controls'}>
              {roaming ? 'End walk' : 'Free walk'}
            </button>
            <button onClick={() => { manually(); setOverview(!overview); }}>{overview ? 'View work' : 'Room view'}</button>
          </div>
        )}
        {view === 'still' && !mounted && <span>Still view</span>}
      </header>
      <Soundtrack tracks={room.soundtrack} position={listener} />

      {mounted && clip && <div className="museum-wall" onPointerDown={() => setWalking(false)}>
        <MediaPlate key={index} image={image()} title={placard.title} treatment={mediumId} clip={clip}
          onFrame={spatial ? showFilm : undefined} onFlatFallback={fallBack} />
      </div>}
      <div className="museum-plaque">
        {roaming ? <>
          <div className="museum-nearby" aria-live="polite">
            {nearby === null
              ? <button onClick={() => stage.current?.walkFrom(index)}>Reset view <Arrow /></button>
              : <>
                <button className="museum-inspect" onClick={() => setRoaming(false)}>
                  <small>{numberLabel(index+1)} / {numberLabel(count)}</small>
                  <span>{placard.title} <Arrow /></span>
                </button>
                {/* Reserve the text height during the brief dwell so the title stays put. */}
                {canRead && caption !== 'hidden' && (
                  <div className="museum-reading" key={index + caption} aria-hidden={!reading} id="work-caption">
                    <Reflection text={placard.reflection} style={style} index={index} stage={mounted || !reading ? undefined : stage} />
                  </div>
                )}
                {(photos || canRead) && <div className="museum-nearby-actions">
                  {photos}
                  {canRead && <button type="button" className="museum-caption-prompt"
                    aria-expanded={reading} aria-controls={reading ? 'work-caption' : undefined}
                    aria-keyshortcuts="Space" onClick={toggleCaption}>
                    <kbd aria-hidden="true">Space</kbd>
                    {reading ? 'Hide caption' : 'Read caption'}
                  </button>}
                </div>}
              </>}
          </div>
          <FreeWalkControls input={input} />
        </> : <>
          {view === 'hallway' && !overview && <div className="museum-look">
            {(!mounted || spatial) && <ViewAngle angle={angle} setAngle={value => { stopWalk(); setAngle(value); }} />}
            {mounted && <button className="museum-flat" onClick={() => { setWalking(false); setFlat(!flat); }}>
              {spatial ? 'Flat view' : '3D view'}
            </button>}
          </div>}
          <div key={overview ? -1 : index} className="museum-caption" aria-live="polite" aria-atomic="true">
            {overview ? (
              <>
                <span>{workCount(room)}</span>
                <h2>{room.title}</h2>
                <p>{count > 1 ? 'Choose a work, take an auto walk or explore with the arrow keys in Free walk.' : 'Select the work to take a closer look.'}</p>
              </>
            ) : (
              <>
                {photos}
                {(total === 1 || placard.date) && <span>{numberLabel(index+1)} / {numberLabel(count)} {placard.date && <><i />{placard.date.split(' // ')[0].replaceAll('.', ' · ')}</>}</span>}
                <h2>{placard.title}</h2>
                {placard.reflection.trim() && <Reflection text={placard.reflection} style={style} index={index} />}
              </>
            )}
          </div>
          {count > 1 && <nav aria-label="Exhibit works">
            <button className="museum-arrow" aria-label="Previous work" onClick={() => select(index - 1)}><Arrow back /></button>
            <div className="museum-work-rail" ref={workRail}>
              {room.artifacts.map((work, i) => (
                <button key={work.id} onClick={() => select(i)} aria-label={work.placard.title}
                  title={work.placard.title} aria-current={!overview && i === index ? 'true' : undefined} />
              ))}
            </div>
            <button className="museum-arrow" aria-label="Next work" onClick={() => select(index + 1)}><Arrow /></button>
          </nav>}
        </>}
      </div>
    </section>
  );
}
