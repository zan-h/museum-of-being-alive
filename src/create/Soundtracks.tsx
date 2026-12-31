import { useState } from 'react';
import { ArrowDown, ArrowUp, Music2, Plus, Trash2 } from 'lucide-react';
import { AUDIO_ACCEPT, addSongs, type RoomTrack } from '../exhibits/audio';
import './soundtracks.css';

interface Props {
  tracks?: RoomTrack[];
  onChange: (tracks: RoomTrack[]) => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}

export default function Soundtracks({ tracks = [], onChange, disabled, onBusyChange }: Props) {
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const busy = disabled || reading;
  const summary = tracks.length ? tracks.length + (tracks.length === 1 ? ' song' : ' songs') : 'Optional';

  async function append(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || busy) return;
    setReading(true);
    onBusyChange?.(true);
    setError('');
    try {
      onChange(await addSongs(tracks, files));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open this audio file.');
    } finally {
      onBusyChange?.(false);
      setReading(false);
    }
  }

  function edit(index: number, direction?: number) {
    const next = tracks.slice();
    const [moved] = next.splice(index, 1);
    if (direction) next.splice(index + direction, 0, moved);
    setError('');
    onChange(next);
  }

  return <section className="make-soundtrack" aria-label="Room soundtrack">
    <div className="make-soundtrack-heading">
      <div><Music2 aria-hidden="true" /> Room soundtrack <span>{summary}</span></div>
      <label className="make-song-add">
        <input type="file" accept={AUDIO_ACCEPT} multiple disabled={busy} aria-label="Add songs"
          onChange={event => void append(event.currentTarget)} />
        <Plus aria-hidden="true" /> {reading ? 'Opening…' : 'Add songs'}
      </label>
    </div>
    {tracks.length > 0 && <ol>
      {tracks.map(({fileName}, index) => <li key={index}>
        <span>{String(index + 1).padStart(2, '0')}</span>
        <span title={fileName}>{fileName}</span>
        <button type="button" aria-label={'Move ' + fileName + ' up'} title="Move up"
          disabled={busy || !index} onClick={() => edit(index,-1)}><ArrowUp /></button>
        <button type="button" aria-label={'Move ' + fileName + ' down'} title="Move down"
          disabled={busy || index === tracks.length - 1} onClick={() => edit(index,1)}><ArrowDown /></button>
        <button type="button" aria-label={'Remove ' + fileName} title="Remove song"
          disabled={busy} onClick={() => edit(index)}><Trash2 /></button>
      </li>)}
    </ol>}
    <p>{tracks.length ? 'Songs start in this order on entry or with the first tap or keypress. Room files include the original audio and metadata. Only share music you have permission to use.'
      : 'MP3, M4A, WAV or OGG · 20 MiB per song · 45 MiB total'}</p>
    {error && <p role="alert">{error}</p>}
  </section>;
}
