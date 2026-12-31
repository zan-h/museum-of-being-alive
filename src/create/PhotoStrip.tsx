import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import type { EmbeddedImage } from '../exhibits/types';

interface Props {
  photos: EmbeddedImage[];
  selected: number;
  disabled: boolean;
  onSelect: (index: number) => void;
  onChange: (photos: EmbeddedImage[], index: number) => void;
}

export function PhotoStrip({ photos, selected, disabled, onSelect, onChange }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const item = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && item) row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
  }, [photos.length, selected]);

  function move(by: number) {
    const next = selected + by;
    const reordered = photos.slice();
    [reordered[selected], reordered[next]] = [reordered[next], reordered[selected]];
    onChange(reordered, next);
  }

  function remove() {
    if (!window.confirm('Remove ' + photos[selected].fileName + ' from this exhibit?')) return;
    const rest = photos.filter((_, i) => i !== selected);
    onChange(rest, Math.min(selected, rest.length - 1));
  }

  return (
    <div className="make-series">
      <div ref={strip} className="make-thumbs" role="group" aria-label="Exhibit photos">
        {photos.map((photo, i) => (
          <button key={i} title={photo.fileName} aria-label={'Show photo ' + (i + 1)}
            aria-current={selected === i ? 'true' : undefined} disabled={disabled} onClick={() => onSelect(i)}>
            <img alt="" draggable={false} src={photo.dataUrl} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="make-photo-actions">
        <span aria-live="polite">Photo {selected + 1} of {photos.length}</span>
        <button onClick={() => move(-1)} disabled={disabled || selected === 0} aria-label="Move photo earlier" title="Move photo earlier"><ArrowLeft /></button>
        <button onClick={() => move(1)} disabled={disabled || selected === photos.length - 1} aria-label="Move photo later" title="Move photo later"><ArrowRight /></button>
        <button onClick={remove} disabled={disabled} aria-label="Remove photo" title="Remove photo"><Trash2 /></button>
      </div>
    </div>
  );
}
