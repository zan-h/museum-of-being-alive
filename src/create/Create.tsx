import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Captions, Check, ChevronLeft, ChevronRight, Copy, Download, FolderOpen, Save, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { isClip, CAPTION_STYLES, type CaptionStyle, MAX_WORKS, ALL_INSTALLATIONS, INSTALLATIONS, PARALLAX, type DisplaySettings, type TreatmentId, type ExhibitManifest } from '../exhibits/types';
import { isClipFile, readClip, clipBytes, MAX_ROOM_CLIP_BYTES, MAX_CLIP_BYTES, MAX_CLIP_SECONDS } from '../exhibits/clips';
import { useDraftStore, downloadDraft, parseDraft, type RoomDraft } from './drafts';
import { allPhotoOptions, allClipOptions, photoOptions, clipOptions } from '../visit/treatments';
import ViewAngle from '../visit/ViewAngle';
import MediaPlate from '../visit/MediaPlate';
import { downloadExhibitJson } from '../exhibits/serialization';
import { HallwayStage, type HallwayStageHandle } from '../components/HallwayStage';
import { numberLabel } from '../visit/paging';
import Visit from '../visit/Visit';
import { blank, buildRoom, effects, openRoom, promptFor, type Draft } from './room';
import Soundtracks from './Soundtracks';
import CoverPicker from './CoverPicker';
import { usePublishing } from './Publishing';
import { Reorder } from './Reorder';
import { PhotoStrip } from './PhotoStrip';
import { asSeries, photosOf, readPhotos } from './photos';
import './create.css';

const captions = {
  light: { label: 'Light spill', detail: 'A golden line extends from the artwork as each phrase comes into focus.' },
  note: { label: 'Field note', detail: 'A slip of ivory paper unfolds to reveal a typewritten note.' },
  echo: { label: 'Afterimage', detail: 'Two coloured shadows meet to form a film subtitle.' },
} satisfies Record<CaptionStyle, { label: string; detail: string }>;

type Choice = { id: string; shortName: string };
function Picker({ id, label, value, options, onChange, disabled, description, legacy }: {
  id: string; label: string; value: string; options: readonly Choice[];
  onChange: (value: string) => void; disabled: boolean; description: string; legacy?: string;
}) {
  const index = options.findIndex(item => item.id === value);
  const cycle = (by: number) => onChange(options[((index < 0 && by < 0 ? 0 : index) + by + options.length) % options.length].id);
  return <div className="make-choice">
    <label htmlFor={id}>{label} <span>{index < 0 ? 'From saved room' : numberLabel(index + 1) + ' / ' + numberLabel(options.length)}</span></label>
    <div className="make-treatment">
      <button disabled={disabled} onClick={() => cycle(-1)} aria-label={'Previous ' + (id === 'work-treatment' ? 'treatment' : label.toLowerCase())}><ChevronLeft /></button>
      <select id={id} disabled={disabled} value={value} onChange={event => onChange(event.target.value)}>
        {index < 0 && <option disabled hidden value={value}>{legacy}</option>}
        {options.map(item => <option key={item.id} value={item.id}>{item.shortName}</option>)}
      </select>
      <button disabled={disabled} onClick={() => cycle(1)} aria-label={'Next ' + (id === 'work-treatment' ? 'treatment' : label.toLowerCase())}><ChevronRight /></button>
    </div>
    <p aria-live="polite">{description}</p>
  </div>;
}

function Study({ photo, treatment, parallax }: Required<Pick<Draft, 'photo' | 'treatment'>> & DisplaySettings) {
  const stage = useRef<HallwayStageHandle>(null);
  const [angle, setAngle] = useState(0);
  const [still, setStill] = useState(false);
  // Editing a caption should never reset the camera or rebuild photo textures.
  const room = useMemo(() => buildRoom('Study', [{ ...blank(), photo, treatment, parallax }]), [photo, treatment, parallax]);
  useEffect(() => { stage.current?.jumpToArtifact(0); }, [room]);
  if (still) return (
    <>
      <img className="make-still" src={photo.dataUrl} alt={photo.fileName} />
      <span className="make-note">Original photo · WebGL unavailable</span>
    </>
  );
  return <>
    <HallwayStage guided ref={stage} exhibit={room} angle={angle} onUnavailable={() => setStill(true)} />
    <div className="make-angle"><ViewAngle angle={angle} setAngle={setAngle} /></div>
  </>;
}

// The original player stays mounted across views, so sound and position
// belong to the clip, independently of the gallery projection.
function ClipStudy({ photo, treatment, title, spatial, fallback, installation, parallax }: DisplaySettings & {
  photo: NonNullable<Draft['photo']>;
  treatment: TreatmentId;
  title: string;
  spatial: boolean;
  fallback: () => void;
}) {
  const stage = useRef<HallwayStageHandle>(null);
  const [angle, setAngle] = useState(0);
  const room = useMemo(() => buildRoom('Study', [{ ...blank(), photo, treatment: 'clean-video', installation, parallax }]), [photo, installation, parallax]);
  const showFilm = useCallback((frame: HTMLCanvasElement | null, seconds?: number, reset?: boolean) =>
    stage.current?.projectFrame(0, frame, seconds, reset), []);
  useEffect(() => { stage.current?.jumpToArtifact(0); }, [room, spatial]);
  return <>
    {spatial && <HallwayStage ref={stage} guided angle={angle} exhibit={room} onUnavailable={fallback} />}
    <MediaPlate title={title} image={photo.dataUrl} clip={photo.clip!} treatment={treatment}
      onFrame={spatial ? showFilm : undefined} onFlatFallback={fallback} />
    {spatial && <div className="make-angle"><ViewAngle angle={angle} setAngle={setAngle} /></div>}
  </>;
}

export default function Create() {
  const [title, setTitle] = useState('');
  const [previous, setPrevious] = useState<ExhibitManifest>();
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('light');
  const [cover, setCover] = useState<ExhibitManifest['cover']>();
  const [soundtrack, setSoundtrack] = useState<ExhibitManifest['soundtrack']>();
  const [works, setWorks] = useState<Draft[]>([blank()]);
  const [index, setIndex] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [spatial, setSpatial] = useState(true);
  const flatFallback = useCallback(() => {
    setSpatial(false);
    setMediaError('3D playback is unavailable here. Showing the clip in flat view.');
  }, []);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [notice, setNotice] = useState('');
  const [manualCopy, setManualCopy] = useState('');
  const [removing, setRemoving] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const current = works[index];
  const photos = useMemo(() => photosOf(current.photo), [current.photo]);
  const selectedMedia = useMemo(() => photoIndex === 0 ? current.photo :
    asSeries([photos[photoIndex]]), [current.photo, photos, photoIndex]);
  const choices = current.photo?.clip ? clipOptions : photoOptions;
  const installation = ALL_INSTALLATIONS.find(item => item.id === (current.installation ?? 'cinema'))!;
  const parallax = PARALLAX.find(item => item.id === (current.parallax ?? 'classic'))!;
  const relief = (current.photo?.clip ? installation.id : current.treatment) === 'depth-parallax';
  const draft = useMemo(() => ({ title, works, previous, index, photoIndex, soundtrack, cover,
    captionStyle: captionStyle === 'light' ? undefined : captionStyle }),
    [title, works, previous, index, photoIndex, soundtrack, cover, captionStyle]);
  const autosave = useDraftStore(draft, applyDraft);
  const hasClips = works.some(work => work.photo?.clip);
  const room = useMemo(() => works.every(work => work.photo) ? buildRoom(title, works, previous, soundtrack, cover, captionStyle) : null,
    [title, works, previous, soundtrack, cover, captionStyle]);

  const publishing = usePublishing(room, !busy && autosave.status === 'saved');

  useEffect(() => {
    if (saved || autosave.status === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saved, autosave.status]);

  useEffect(() => {
    const strip = tabs.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current]');
    if (active && strip) strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
  }, [index, preview, works.length]);

  function select(i: number, photo = 0) {
    setIndex(i);
    setPhotoIndex(photo);
    setMediaError('');
    setNotice('');
    setManualCopy('');
    setRemoving(false);
  }

  function update(changes: Partial<Draft>, photo = photoIndex) {
    setWorks(previous => previous.map((work, i) => i === index ? { ...work, ...changes } : work));
    setSaved(false);
    select(index, photo);
  }

  function applyDraft(value: RoomDraft) {
    publishing.reset();
    setPrevious(value.previous);
    setSoundtrack(value.soundtrack);
    setCover(value.cover);
    setCaptionStyle(value.captionStyle ?? 'light');
    setTitle(value.title);
    setWorks(value.works);
    select(value.index, value.photoIndex);
    setSaved(false);
  }

  function startOver() {
    if (!saved && !window.confirm('Replace the current browser draft with a new room? Download a draft first to keep a copy.')) return;
    applyDraft({ title: '', works: [blank()], index: 0 });
    setSaved(true);
  }

  async function restore(file: File) {
    if (!saved && !window.confirm('Replace the current browser draft with this file? Download a draft first to keep a copy.')) return;
    setBusy(true);
    try {
      const data = JSON.parse(await file.text());
      if (data?.format === 'museum-draft') {
        applyDraft(parseDraft(data));
      } else {
        const loaded = openRoom(data);
        applyDraft({ previous: loaded.original, title: loaded.original.title, works: loaded.works, soundtrack: loaded.soundtrack,
          cover: loaded.cover, captionStyle: loaded.captionStyle, index: 0 });
      }
      setSaved(true);
      setNotice('Opened ' + file.name + '.');
    } catch (error) {
      setNotice(error instanceof SyntaxError ? 'Choose a .museum-draft.json or .exhibit.json file.'
        : 'Could not open this room. ' + (error instanceof Error ? error.message : 'Check the file.'));
    } finally {
      setBusy(false);
    }
  }

  async function choose(input: HTMLInputElement, append = false) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || busy) return;
    const video = files.some(isClipFile);
    if (video && (files.length !== 1 || append)) {
      setMediaError('Choose one or more photos, or a single video. Use a separate exhibit for another video.');
      return;
    }
    if (video && photos.length > 1 && !window.confirm('Replace all ' + photos.length + ' photos with this one video?')) return;
    setBusy(true);
    setNotice('');
    setMediaError('');
    try {
      if (video) {
        const otherBytes = works.reduce((total, work, i) => {
          const clip = work.photo?.clip;
          return i !== index && clip ? total + clipBytes(clip.dataUrl) : total;
        }, 0);
        if (otherBytes + files[0].size > MAX_ROOM_CLIP_BYTES) {
          throw new Error('This room can hold up to 45 MiB of video. Try a smaller clip or a separate room.');
        }
        const photo = await readClip(files[0]);
        setSpatial(true);
        // A new upload may keep a current film look, but a photo's form
        // must never introduce an unavailable video installation.
        const previousForm = current.photo?.clip ? installation.id : current.treatment;
        update({
          photo,
          treatment: clipOptions.find(item => item.id === current.treatment)?.id ?? 'film-16mm',
          installation: INSTALLATIONS.find(item => item.id === previousForm)?.id ?? 'depth-parallax',
        }, 0);
      } else {
        const batch = await readPhotos(files);
        const first = append ? photos.length : photoIndex;
        const next = photos.slice();
        next.splice(first, append ? 0 : 1, ...batch);
        update({
          photo: asSeries(next),
          treatment: isClip(current.treatment) ? photoOptions.find(item => item.id === current.installation)?.id ?? 'depth-parallax' : current.treatment,
          installation: undefined,
        }, first);
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : 'Could not open these files. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function backup() {
    downloadDraft(draft);
    setSaved(true);
    setNotice('Keep the .museum-draft.json file. Use Open room to resume in any browser.');
  }

  function check(download: boolean) {
    const missing = works.findIndex(work => !work.photo);
    if (missing >= 0) {
      select(missing);
      setNotice('Add a photo or clip to exhibit ' + numberLabel(missing + 1) + '.');
      return;
    }
    if (!room) return;
    if (download) {
      if (!title.trim()) {
        document.getElementById('room-title')?.focus();
        setNotice('Give your room a name before downloading.');
        return;
      }
      downloadExhibitJson(room);
      setSaved(true);
      setNotice('Downloaded ' + room.slug + '.exhibit.json with all media.');
    } else {
      setPreview(true);
    }
  }

  async function copy() {
    const prompt = promptFor(title, works, soundtrack, cover, draft.captionStyle);
    try {
      await navigator.clipboard.writeText(prompt);
      setNotice('Prompt copied. Attach the media files separately when you paste it.');
    } catch {
      setManualCopy(prompt);
      setNotice('Copy the selected text, then attach your media files separately.');
    }
  }

  const number = numberLabel(index + 1);
  if (autosave.status === 'loading') return <div role="status" className="grid place-items-center h-full">{autosave.message}</div>;
  if (room && preview) return <Visit room={room} initialIndex={index} initialPhoto={photoIndex} onBack={() => setPreview(false)} />;

  return (
    <main className="make">
      <div className="make-page">
        <header>
          <a href="/#museum"><ArrowLeft /> Museum</a>
          <button className="make-new" disabled={busy} onClick={startOver}><Plus /> New room</button>
          <label className="make-open">
            <input type="file" disabled={busy} accept=".json" aria-label="Open room or draft file"
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void restore(file);
              }} />
            <FolderOpen /> Open room
          </label>
          <button type="button" onClick={copy} disabled={busy}><Copy /> Copy prompt</button>
        </header>
        <div className="make-title">
          <div>
            <label htmlFor="room-title">Room name</label>
            <input id="room-title" maxLength={60} placeholder="Name your room" value={title}
              onChange={event => { setTitle(event.target.value); setSaved(false); select(index, photoIndex); }} />
          </div>
          <CoverPicker cover={cover} title={title} disabled={busy} onBusyChange={setBusy} onChange={value => {
            setCover(value);
            setSaved(false);
            select(index, photoIndex);
          }} />
        </div>
        <div className="make-order">
          <div ref={tabs} role="group" aria-label="Your exhibits">
            {works.map((_, i) => (
              <button key={i} disabled={busy} aria-current={i === index ? 'true' : undefined}
                aria-label={'Exhibit ' + numberLabel(i+1)} onClick={() => select(i)}>
                {i === index ? 'Exhibit ' : ''}{numberLabel(i+1)}
              </button>
            ))}
          </div>
          {works.length > 1 && <Reorder works={works} index={index} busy={busy} onOrder={next => {
            setWorks(next);
            setSaved(false);
            select(next.indexOf(current), photoIndex);
          }} />}
          {works.length < MAX_WORKS && <button disabled={busy} onClick={() => {
            setWorks([...works, blank()]); setSaved(false); select(works.length);
          }}><Plus /> Add exhibit</button>}
        </div>
        <div className="make-editor">
          <div className="make-media">
            <div className="make-art" data-video={Boolean(selectedMedia?.clip) || undefined}>
              {!selectedMedia ? <img src="/museum-art/2026-wrapped.webp" alt="" /> : selectedMedia.clip ?
                <ClipStudy key={index} title={current.title || 'Exhibit ' + number} photo={selectedMedia}
                  treatment={current.treatment} installation={current.installation} parallax={current.parallax} spatial={spatial} fallback={flatFallback} /> :
                <Study photo={selectedMedia} treatment={current.treatment} parallax={current.parallax} />}
              <div className="make-pickers" data-empty={!selectedMedia || undefined}>
                {selectedMedia?.clip && <button type="button" className="make-pick" onClick={() => {
                  setMediaError('');
                  setSpatial(!spatial);
                }}>{spatial ? 'Flat view' : '3D view'}</button>}
                {!!photos.length && <label className="make-pick">
                  <input type="file" disabled={busy} multiple accept="image/jpeg,image/png,image/webp"
                    aria-label="Add photos" onChange={event => void choose(event.currentTarget, true)} />
                  <Plus /> Add photos
                </label>}
                <label className="make-pick" data-empty={!selectedMedia || undefined}>
                  <input type="file" disabled={busy} multiple
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov"
                    aria-label={selectedMedia ? 'Replace selected media' : 'Choose photos or a video'}
                    onChange={event => void choose(event.currentTarget)} />
                  {!photos.length && <ImagePlus />}
                  {busy ? 'Opening…' : selectedMedia ? 'Replace' : 'Choose photos or a video'}
                </label>
              </div>
              {!selectedMedia && <span className="make-note">
                Videos up to {MAX_CLIP_SECONDS}s / {MAX_CLIP_BYTES / 1024 ** 2} MiB
              </span>}
            </div>
            {photos.length > 1 && <PhotoStrip photos={photos} selected={photoIndex} disabled={busy}
              onSelect={i => select(index, i)} onChange={(next, i) => update({ photo: asSeries(next) }, i)} />}
            {mediaError && <p role="alert" className="make-media-error">{mediaError}</p>}
          </div>
          <div className="make-fields">
            <div>
              <label htmlFor="work-title">Exhibit title <span>Optional</span></label>
              <input id="work-title" value={current.title} placeholder={'Exhibit ' + number} maxLength={60}
                onChange={event => update({ title: event.target.value })} />
            </div>
            <div>
              <label htmlFor="work-words">Your words <span>Optional · 1–3 sentences</span></label>
              <textarea id="work-words" value={current.words} rows={3} maxLength={360}
                placeholder="What do you remember that we can’t see?"
                onChange={event => update({ words: event.target.value })} />
            </div>
            <Picker id="work-treatment" label={current.photo?.clip ? 'Film look' : photos.length > 1 ? 'Series treatment' : 'Photo treatment'}
              value={current.treatment} options={choices} disabled={busy}
              legacy={(current.photo?.clip ? allClipOptions : allPhotoOptions).find(item => item.id === current.treatment)?.shortName}
              description={effects[current.treatment]} onChange={value => update({
                treatment: value as TreatmentId, parallax: current.photo?.clip ? current.parallax : undefined,
              })} />
            {current.photo?.clip && <Picker id="work-installation" label="3D installation" options={INSTALLATIONS}
              value={installation.id} legacy={installation.shortName} disabled={busy} description={installation.description}
              onChange={value => {
                setSpatial(true);
                update({ installation: value as Draft['installation'], parallax: undefined });
              }} />}
            {relief && <Picker id="work-parallax" label="Parallax style" options={PARALLAX}
              value={parallax.id} disabled={busy} description={parallax.description}
              onChange={value => {
                setSpatial(true);
                update({ parallax: value as Draft['parallax'] });
              }} />}
          </div>
        </div>
        <section className="make-captions" aria-labelledby="caption-heading">
          <div>
            <h2 id="caption-heading"><Captions aria-hidden="true" /> Room captions</h2>
            <p id="caption-description" aria-live="polite">{captions[captionStyle].detail}</p>
          </div>
          <div role="radiogroup" aria-label="Caption style" aria-describedby="caption-description">
            {CAPTION_STYLES.map(style => <label key={style}>
              <input type="radio" name="caption-style" value={style} checked={captionStyle === style}
                disabled={busy} onChange={() => {
                  setCaptionStyle(style);
                  setSaved(false);
                  select(index, photoIndex);
                }} />
              <span>{captions[style].label}</span>
            </label>)}
          </div>
        </section>
        <Soundtracks tracks={soundtrack} disabled={busy} onBusyChange={setBusy} onChange={tracks => {
          setSoundtrack(tracks.length ? tracks : undefined);
          setSaved(false);
          select(index, photoIndex);
        }} />
        {publishing.panel}
        <div className="make-draft">
          <span role="status" data-status={autosave.status}>{autosave.message}
            {autosave.status === 'saved' && title.trim() && (room
              ? <a className="make-live" href={'/museum/' + room.slug} target="_blank" rel="noopener">View in local museum ↗</a>
              : ' Add media to each exhibit to update the museum.')}
          </span>
          <button onClick={backup} disabled={busy}><Save /> Download draft</button>
        </div>
        <footer>
          <div>
            {works.length > 1 && (removing ? <>
              <button disabled={busy} onClick={() => {
                setWorks(works.filter((_, i) => i !== index)); setSaved(false); select(Math.max(0, index-1));
              }}><Check /> Remove {number}</button>
              <button onClick={() => setRemoving(false)}>Cancel</button>
            </> : <button disabled={busy} onClick={() => setRemoving(true)}><Trash2 /> Remove exhibit</button>)}
          </div>
          <button className="make-preview" disabled={busy} onClick={() => check(false)}>Preview room</button>
          <button className="make-save" disabled={busy} onClick={() => check(true)}><Download /> Download room</button>
        </footer>
        {hasClips && <p className="make-status">Files include original clips with sound and metadata. Clips start muted.</p>}
        <p className="make-status" role="status">{notice}</p>
        {manualCopy && <textarea aria-label="Prompt to copy" readOnly value={manualCopy}
          ref={node => { if (node) { node.focus(); node.select(); } }} />}
      </div>
    </main>
  );
}
