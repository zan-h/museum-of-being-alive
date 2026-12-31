import { useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import type { EmbeddedImage } from '../exhibits/types';
import { validateCover } from '../exhibits/parse';
import { compressImageFileToDataUrl } from '../exhibits/serialization';

interface Props {
  title: string;
  cover?: EmbeddedImage;
  disabled: boolean;
  onChange: (cover?: EmbeddedImage) => void;
  onBusyChange: (busy: boolean) => void;
}

async function readCover(file: File): Promise<EmbeddedImage> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error();
  // Keep small JPEGs intact. Decode before committing, so a bad replacement
  // cannot leave the entrance or a saved room with a broken image.
  if (file.type === 'image/jpeg' && file.size <= 3 * 1024 * 1024) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reader.onabort = () => reject(new Error());
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    if (Math.max(image.naturalWidth, image.naturalHeight) <= 2048) return { fileName: file.name, dataUrl };
  }
  return { fileName: file.name, dataUrl: await compressImageFileToDataUrl(file, 1920) };
}

export default function CoverPicker({ title, cover, disabled, onChange, onBusyChange }: Props) {
  const [failed, setFailed] = useState(false);
  const label = cover ? 'Replace cover' : 'Choose cover';

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || disabled) return;
    setFailed(false);
    onBusyChange(true);
    try {
      const image = await readCover(file);
      validateCover(image);
      onChange(image);
    } catch {
      setFailed(true);
    } finally {
      onBusyChange(false);
    }
  }

  return <div className="make-cover" role="group" aria-label="Room cover">
    {cover && <div className="make-cover-preview">
      <img alt="Selected room cover" src={cover.dataUrl} />
      <span>{title.trim() || 'Untitled room'}</span>
    </div>}
    <div className="make-cover-actions">
      <label className="make-pick">
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} disabled={disabled}
          onChange={event => void choose(event.currentTarget)} />
        <ImagePlus /> {label}
      </label>
      {cover && <button type="button" aria-label="Remove cover" title="Remove cover" disabled={disabled}
        onClick={() => { setFailed(false); onChange(undefined); }}><X /></button>}
    </div>
    {failed && <p role="alert">Choose a JPEG, PNG or WebP photo for the cover.</p>}
  </div>;
}
