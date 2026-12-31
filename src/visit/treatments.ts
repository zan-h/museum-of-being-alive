import { MEDIUMS } from '../types';
import { FORMS, SCULPTURES, CLIP_TREATMENTS, ALL_CLIP_TREATMENTS, type ClipTreatment } from '../exhibits/types';

const labels: Record<ClipTreatment, string> = {
  'film-16mm': '16mm Film',
  'noir': 'Film Noir',
  'camcorder': 'Camcorder',
  'clean-video': 'Original Clip',
  'step-print': 'Step Print',
  'trichrome': 'Trichrome',
  'slit-scan': 'Slit Scan',
  'light-painting': 'Light Painting',
  'anamorphic': 'Anamorphic Night',
  'stencil-print': 'Stencil Print',
  'ink-reel': 'Ink Reel',
};
export const allPhotoOptions = [...MEDIUMS, ...SCULPTURES];
export const photoOptions = FORMS;
const clipLabel = (id: ClipTreatment) => ({ id, shortName: labels[id] });
export const allClipOptions = ALL_CLIP_TREATMENTS.map(clipLabel);
export const clipOptions = CLIP_TREATMENTS.map(clipLabel);
