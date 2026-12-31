import type { RoomTrack } from '../exhibits/audio';
import { DEFAULT_PARAMS } from '../types';
import { parseGalleryEntry } from '../exhibits/parse';
import { isClip, type CaptionStyle, type DisplaySettings, type TreatmentId, type ArtifactSource, type ExhibitArtifact, type ExhibitManifest } from '../exhibits/types';
import { photosOf } from './photos';
import { numberLabel } from '../visit/paging';
import template from '../../PROMPT.md?raw';

export const effects: Record<TreatmentId, string> = {
  'film-16mm': 'Warm colour, moving grain and light leaking in at the edges.',
  'noir': 'Silvery highlights and dark corners in a black and white film.',
  'camcorder': 'Soft colour, fine scan lines and the tracking marks of an old tape.',
  'clean-video': 'Play the clip as recorded, without a filter.',
  'step-print': 'Hold twelve soft exposures a second. Try a crowd walking past.',
  'trichrome': 'Moving edges split into three colours. Still objects stay aligned.',
  'slit-scan': 'Bend a passing train or a turning face as time sweeps down the frame.',
  'light-painting': 'Let headlights and sparklers draw fading trails through the dark.',
  'anamorphic': 'Bright lights flare into blue streaks against deep, cool shadows.',
  'stencil-print': 'Tint a faded print with shifting washes of rose, saffron and jade.',
  'ink-reel': 'Trace the scene in moving ink and warm paper, with a touch of vermilion.',
  'pin-relief': 'Thousands of coloured pinheads rise from a dark bed of brass.',
  'contour-cuts': 'Step around the image to see its stacked, cut edges.',
  'lenticular': 'Walk from colour to silver across the two faces of a folded print.',
  'tunnel-book': 'Look into a miniature theatre of receding photographic layers.',
  'folded-silk': 'A hanging sheet catches light as a breeze moves through the folds.',
  'light-loom': 'Coloured threads cross in space and unravel below the picture.',
  'suspended-shards': 'Fragments of a print drift apart and align as you move.',
  'faceted-relic': 'Sculpt the light into a faceted silver relief.',
  'lucid-memory': 'A clear centre with soft golden mist and drifting light at the edges.',
  'depth-parallax': 'Keep the colours and add a gentle sense of depth.',
  'lidar-cloud': 'Suspend the image in a cloud of shimmering points.',
  'light-slit-totem': 'The whole image spans thin glass fins. Turn to see the light between them.',
  'rutt-etra': 'Trace the bright areas in raised horizontal lines.',
  'gray-scott': 'Let coral-like patterns ripple across the photo.',
  'curl-ribbons': 'Draw the edges in flowing strokes of light.',
  'bayer-prism': 'Reveal colour through a field of black and white dots.',
  'slit-scan-ascii': 'Fine, raised characters trace the photograph without losing its colours.',
};

export interface Draft extends DisplaySettings {
  title: string;
  words: string;
  photo?: Extract<ArtifactSource, {kind: 'dataUrl'}>;
  treatment: TreatmentId;
  original?: Pick<ExhibitArtifact, 'placard' | 'params'>;
}

export function blank(): Draft {
  return { title: '', words: '', treatment: 'depth-parallax' };
}

export function promptFor(title: string, works: Draft[], soundtrack?: RoomTrack[], cover?: ExhibitManifest['cover'], captionStyle?: CaptionStyle) {
  const entries = works.map(({ title, words, photo, treatment, installation, parallax }) => ({
    ...(photo?.clip ? { clip: photo.fileName } : photo?.additionalPhotos?.length
      ? { photos: photosOf(photo).map(item => item.fileName) }
      : { photo: photo?.fileName || '' }), title, words, treatment, installation, parallax,
  }));
  if (!captionStyle && !cover && !soundtrack?.length && !title && entries.length === 1 && !works[0].photo && !entries[0].title &&
      !entries[0].words && entries[0].treatment === 'depth-parallax') return template;
  return template + '\n## My draft in display order\n\n' +
    'I will supply the media files separately. Ask only for missing details.\n\n' +
    (soundtrack?.length ? 'Include the supplied songs as a room soundtrack in the listed order.\n\n' : '') +
    JSON.stringify({ room: title, cover: cover?.fileName, captionStyle: captionStyle ?? 'light', exhibits: entries, soundtrack: soundtrack?.map(track => track.fileName) }, null, 2);
}

export function openRoom(value: unknown) {
  const original = parseGalleryEntry(value, new Set());
  const works = original.artifacts.map(artifact => {
    if (artifact.source.kind !== 'dataUrl') throw new Error('This room uses built-in artwork. Open it in the specimen lab.');
    return {
      title: artifact.placard.title, words: artifact.placard.reflection,
      photo: artifact.source, treatment: artifact.mediumId, installation: artifact.installation, parallax: artifact.parallax,
      original: { placard: artifact.placard, params: artifact.params },
    };
  });
  const { cover, soundtrack, captionStyle, ...settings } = original;
  return { original: { ...settings, artifacts: [] }, works, soundtrack, cover, captionStyle: captionStyle === 'light' ? undefined : captionStyle };
}

export function buildRoom(title: string, works: Draft[], previous?: ExhibitManifest, soundtrack?: RoomTrack[], cover?: ExhibitManifest['cover'], captionStyle?: CaptionStyle): ExhibitManifest {
  const slug = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room-' + (Array.from(title.trim(), c => c.codePointAt(0)!.toString(36)).join('-') || 'untitled');
  return {
    subtitle: '', curator: '', year: '', wingCode: '', statement: '',
    architecture: { accentColor: '#f3d5a5', fogDensity: 0.042, floorCode: '' },
    ...previous,
    captionStyle: captionStyle === 'light' ? undefined : captionStyle,
    cover,
    soundtrack: soundtrack?.length ? soundtrack : undefined,
    schemaVersion: works.some(work => work.photo?.additionalPhotos?.length) ? '1.2'
      : works.some(work => isClip(work.treatment)) ? '1.1' : '1.0',
    id: previous?.title === title.trim() ? previous.id : slug,
    slug: previous?.title === title.trim() ? previous.slug : slug,
    title: title.trim() || 'Untitled room',
    artifacts: works.map(({ photo, title, words, treatment, installation, parallax, original }, i) => {
      if (!photo) throw new Error('Missing photo for exhibit ' + (i + 1));
      const number = numberLabel(i + 1);
      return {
        id: slug + '-' + number,
        chapterLabel: number,
        mediumId: treatment, installation, parallax,
        params: { ...(original?.params ?? DEFAULT_PARAMS) },
        placard: {
          specimenNumber: number, title: title.trim() || 'Exhibit ' + number,
          reflection: words, date: original?.placard.date ?? '', coordinates: original?.placard.coordinates ?? '',
        },
        source: photo,
      };
    }),
  };
}
