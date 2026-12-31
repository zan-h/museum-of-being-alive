import type { RoomTrack } from './audio';
import type { MediumId, MediumParams, PlacardData } from '../types';

// Authoring lists stay small. Keep the complete sets for reading and playing
// previously saved work without changing a creator's choices on import.
const optionalLooks = ['trichrome', 'anamorphic'] as const;
const savedLooks = ['step-print', 'slit-scan', 'light-painting', 'stencil-print', 'ink-reel'] as const;
export const CLIP_TREATMENTS = ['film-16mm', 'noir', 'camcorder', 'clean-video', ...optionalLooks] as const;
export const ALL_CLIP_TREATMENTS = [...CLIP_TREATMENTS, ...savedLooks] as const;
export const FILM_STUDIES = [...optionalLooks, ...savedLooks] as const;
export type FilmStudy = typeof FILM_STUDIES[number];
export type ClipTreatment = typeof ALL_CLIP_TREATMENTS[number];
export const SCULPTURES = [
  { id: 'pin-relief', shortName: 'Pin Relief', index: '11' },
  { id: 'contour-cuts', shortName: 'Contour Cuts', index: '12' },
  { id: 'lenticular', shortName: 'Lenticular', index: '13' },
  { id: 'tunnel-book', shortName: 'Tunnel Book', index: '14' },
  { id: 'folded-silk', shortName: 'Folded Silk', index: '15' },
  { id: 'light-loom', shortName: 'Light Loom', index: '16' },
  { id: 'suspended-shards', shortName: 'Suspended Shards', index: '17' },
] as const;
export type SculptureId = typeof SCULPTURES[number]['id'];
export type TreatmentId = MediumId | SculptureId | ClipTreatment;
export function isSculpture(id: TreatmentId): id is SculptureId {
  return SCULPTURES.some(item => item.id === id);
}


export function isClip(id: TreatmentId): id is ClipTreatment {
  return ALL_CLIP_TREATMENTS.some(item => item === id);
}
export type ProceduralPlateId =
  | 'park-tricycle'
  | 'alpine-dawn'
  | 'kyoto-rain'
  | 'rooftop-2am'
  | 'coastal-highway'
  | 'botanical-glasshouse'
  | 'winter-pier'
  | 'subway-transit';

export type EmbeddedImage = { fileName: string; dataUrl: string };

export type ArtifactSource =
  | {
      kind: 'procedural';
      plateId: ProceduralPlateId;
    }
  | (EmbeddedImage & {
      kind: 'dataUrl';
      /** The leading photo stays in dataUrl. These follow it under the same placard. */
      additionalPhotos?: EmbeddedImage[];
      /** For video works dataUrl is the JPEG poster and clip holds the original media. */
      clip?: { dataUrl: string; duration: number };
    })
  | {
      kind: 'url';
      url: string;
      label: string;
    };

// A clip's film treatment and its physical installation are independent.
export const FORMS = [
  { id: 'depth-parallax', shortName: '2.5D Parallax', description: 'Light and motion lift the film into a changing relief.' },
  { id: 'lenticular', shortName: 'Lenticular', description: 'Cross the folds to switch between now and a moment ago.' },
  { id: 'tunnel-book', shortName: 'Tunnel Book', description: 'Each opening holds an earlier moment. Look into the centre for the oldest frame.' },
  { id: 'lucid-memory', shortName: 'Lucid Memory', description: 'A clear film behind warm glass. Only movement leaves a faint reflection.' },
  { id: 'light-slit-totem', shortName: 'Light Slit Totem', description: 'The clip spans narrow fins of glass. Step aside to see their luminous edges.' },
  { id: 'slit-scan-ascii', shortName: 'ASCII', description: 'Fine letters rise from the original colours of the film as it moves.' },
] as const;
export const ALL_INSTALLATIONS = [
  { id: 'cinema', shortName: 'Cinema', description: 'Show the film on a single curved screen with light falling on the plinth.' },
  ...FORMS,
] as const;
export const INSTALLATIONS = ALL_INSTALLATIONS.filter(item => item.id === 'cinema' || item.id === 'depth-parallax');
export const PARALLAX = [
  { id: 'classic', shortName: 'Classic', description: 'The original gently turning relief, held in a fine glass frame.' },
  { id: 'window', shortName: 'Window', description: 'Look past the brass lip into a recessed scene. Move sideways to see inside the frame.' },
  { id: 'arc', shortName: 'Arc', description: 'A panoramic print curves towards you. Try a landscape or a wide street.' },
  { id: 'multiplane', shortName: 'Multiplane', description: 'Three cut-outs float over a continuous background. Walk past to separate the layers.' },
] as const;
export type InstallationId = typeof ALL_INSTALLATIONS[number]['id'];
export type ParallaxId = typeof PARALLAX[number]['id'];
export interface DisplaySettings {
  installation?: InstallationId;
  parallax?: ParallaxId;
}

export interface ExhibitArtifact extends DisplaySettings {
  id: string;
  chapterLabel: string;
  mediumId: TreatmentId;
  params: MediumParams;
  placard: PlacardData;
  source: ArtifactSource;
}

export interface ExhibitArchitecture {
  /** Subtle warm/cool architectural accent hex used for skylight rim & plinth ticks */
  accentColor: string;
  /** Depth fog density in the pitch-black gallery wing */
  fogDensity: number;
  /** Optional corridor label painted on the gallery floor spine */
  floorCode: string;
}

export const MAX_WORKS = 32;

export const CAPTION_STYLES = ['light', 'note', 'echo'] as const;
export type CaptionStyle = typeof CAPTION_STYLES[number];

export interface ExhibitManifest {
  /** A room-wide reveal. Older rooms use Light spill. */
  captionStyle?: CaptionStyle;
  cover?: EmbeddedImage;
  soundtrack?: RoomTrack[];
  schemaVersion: '1.0' | '1.1' | '1.2';
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  curator: string;
  year: string;
  wingCode: string;
  statement: string;
  architecture: ExhibitArchitecture;
  artifacts: ExhibitArtifact[];
}
