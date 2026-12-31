import type { ExhibitManifest } from './types';

export const PRESET_EXHIBITS: ExhibitManifest[] = [
  {
    schemaVersion: '1.0',
    id: '2026-wrapped',
    slug: '2026-wrapped',
    title: '2026 Wrapped',
    subtitle: 'Twelve months of being alive',
    curator: 'OPEN-SOURCE DEMO WING',
    year: '2026',
    wingCode: 'WING // 2026-W',
    statement:
      'Six moments from a year, held in light, folded prints and glass.',
    architecture: {
      accentColor: '#f3d5a5',
      fogDensity: 0.042,
      floorCode: 'WING 2026 // WRAPPED',
    },
    artifacts: [
      {
        id: 'art-2026-jan',
        chapterLabel: '01 // JAN',
        mediumId: 'depth-parallax',
        params: { lucidity: 0.68, depth: 0.72, mist: 0.45, drift: 0.42, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 01',
          title: 'First Snow Over The Ridge',
          date: '2026.01.18 // 07:14',
          coordinates: '46.5197° N, 7.9821° E',
          reflection:
            'Cold alpine air before sunrise; the world stripped back to dark granite, silver snow, and visible breath.',
        },
        source: { kind: 'procedural', plateId: 'alpine-dawn' },
      },
      {
        id: 'art-2026-mar',
        chapterLabel: '02 // MAR',
        mediumId: 'tunnel-book',
        params: { lucidity: 0.72, depth: 0.68, mist: 0.52, drift: 0.48, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 02',
          title: 'Rain Under The Archway',
          date: '2026.03.22 // 20:41',
          coordinates: '35.0116° N, 135.7681° E',
          reflection:
            'Sudden March downpour turning vermilion lanterns into ribbons of gold across wet stone. Every raindrop felt suspended.',
        },
        source: { kind: 'procedural', plateId: 'kyoto-rain' },
      },
      {
        id: 'art-2026-may',
        chapterLabel: '03 // MAY',
        mediumId: 'slit-scan-ascii',
        params: { lucidity: 0.64, depth: 0.66, mist: 0.55, drift: 0.52, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 03',
          title: 'Rooftop At 02:14',
          date: '2026.05.09 // 02:14',
          coordinates: '40.7128° N, 74.0060° W',
          reflection:
            'Late-night shipping sprint ended on the roof. A million distant window frequencies humming like an analog synthesizer.',
        },
        source: { kind: 'procedural', plateId: 'rooftop-2am' },
      },
      {
        id: 'art-2026-jul',
        chapterLabel: '04 // JUL',
        mediumId: 'light-slit-totem',
        params: { lucidity: 0.66, depth: 0.74, mist: 0.58, drift: 0.45, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 04',
          title: 'Pacific Headland',
          date: '2026.07.19 // 19:52',
          coordinates: '36.2704° N, 121.8081° W',
          reflection:
            'Windows rolled down along the cliff highway; golden-hour ocean glare sliced into strata of salt mist and cypress shadow.',
        },
        source: { kind: 'procedural', plateId: 'coastal-highway' },
      },
      {
        id: 'art-2026-oct',
        chapterLabel: '05 // OCT',
        mediumId: 'lenticular',
        params: { lucidity: 0.65, depth: 0.62, mist: 0.54, drift: 0.48, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 05',
          title: 'Glasshouse Humidity',
          date: '2026.10.11 // 11:08',
          coordinates: '51.4787° N, 0.2956° W',
          reflection:
            'Stepped out of October rain into a vaulted iron conservatory—warm vapor curling around fern ribs like living ink.',
        },
        source: { kind: 'procedural', plateId: 'botanical-glasshouse' },
      },
      {
        id: 'art-2026-dec',
        chapterLabel: '06 // DEC',
        mediumId: 'lucid-memory',
        params: { lucidity: 0.68, depth: 0.64, mist: 0.56, drift: 0.4, asciiMode: true },
        placard: {
          specimenNumber: 'ARTIFACT // 06',
          title: 'Last Night Of 2026',
          date: '2026.12.23 // 23:48',
          coordinates: '25.2048° N, 55.2708° E',
          reflection:
            'Standing at the end of the pier watching moonlight fold across black water—grateful for every quiet mile that brought us here.',
        },
        source: { kind: 'procedural', plateId: 'winter-pier' },
      },
    ],
  },
];

export function cloneExhibit(exhibit: ExhibitManifest): ExhibitManifest {
  return JSON.parse(JSON.stringify(exhibit)) as ExhibitManifest;
}
