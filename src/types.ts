import type * as THREE from 'three';

export type MediumId =
  | 'faceted-relic'
  | 'lucid-memory'
  | 'depth-parallax'
  | 'lidar-cloud'
  | 'light-slit-totem'
  | 'rutt-etra'
  | 'gray-scott'
  | 'curl-ribbons'
  | 'bayer-prism'
  | 'slit-scan-ascii';

export interface MediumParams {
  lucidity: number; // 0..1: sharp recognizability <-> abstract dispersion
  depth: number; // 0..1: Z-elevation / facet sharpness / slice spacing / sim strength
  mist: number; // 0..1: volumetric fog / trail decay / bloom glow
  drift: number; // 0..1: temporal animation / wave / particle speed
  asciiMode: boolean; // Toggleable glyph atlas for Medium 10
}

export interface MediumMeta {
  id: MediumId;
  index: string;
  group: 'A' | 'B';
  groupName: string;
  name: string;
  shortName: string;
  mediumTag: string;
  reference: string;
  description: string;
  paramHints: {
    lucidity: string;
    depth: string;
    mist: string;
    drift: string;
  };
  hasAsciiToggle?: boolean;
  hasResetSim?: boolean;
}

export interface SpecimenRawData {
  width: number;
  height: number;
  /** Top-down RGBA from offscreen canvas */
  rgba: Uint8ClampedArray;
  /** Top-down luminance [0..1] */
  luminance: Float32Array;
  /** Top-down depth estimation [0..1] */
  depth: Float32Array;
  /** Top-down Sobel edge magnitude [0..1] */
  edges: Float32Array;
  /** Top-down Sobel gradient X [-1..1] */
  gradX: Float32Array;
  /** Top-down Sobel gradient Y [-1..1] */
  gradY: Float32Array;
}

export interface SpecimenMaps {
  id: string;
  sourceUrl: string;
  label: string;
  width: number;
  height: number;
  aspect: number;
  colorTexture: THREE.CanvasTexture;
  luminanceTexture: THREE.DataTexture;
  depthTexture: THREE.DataTexture;
  edgeTexture: THREE.DataTexture;
  raw: SpecimenRawData;
  dispose: () => void;
}

export interface PlacardData {
  specimenNumber: string;
  title: string;
  date: string;
  coordinates: string;
  reflection: string;
}

export interface MediumContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  maps: SpecimenMaps;
  width: number;
  height: number;
}

export interface MediumInstance {
  update: (
    dt: number,
    elapsed: number,
    params: MediumParams,
    pointer: THREE.Vector2,
    pointerVel: THREE.Vector2,
    camera: THREE.PerspectiveCamera
  ) => void;
  resize?: (width: number, height: number) => void;
  resetSimulation?: () => void;
  dispose: () => void;
}

export const DEFAULT_PARAMS: MediumParams = {
  lucidity: 0.65,
  depth: 0.62,
  mist: 0.48,
  drift: 0.45,
  asciiMode: true,
};

export const DEFAULT_PLACARD: PlacardData = {
  specimenNumber: 'SPECIMEN // 004',
  title: 'KINETIC JOY',
  date: '1998.07.14 // 17:42',
  coordinates: '37.7694° N, 122.4862° W',
  reflection:
    'Late afternoon light breaking through eucalyptus leaves along the park path. The rattle of steel spokes on warm asphalt—speed felt infinite at three feet off the ground.',
};

export const MEDIUMS: MediumMeta[] = [
  {
    id: 'faceted-relic',
    index: '01',
    group: 'A',
    groupName: 'LO-FI 3D SPECIMENS & LUCID MEMORY',
    name: 'Faceted Monochrome Low-Poly Relic',
    shortName: 'Low-Poly Relic',
    mediumTag: 'BASALT RELIEF // FLAT-SHADED SCANNER HUD',
    reference: 'PS1 Archival Lab / Mineral Photogrammetry',
    description:
      'Chiseled non-indexed dark basalt & brushed silver relief mesh inside a rotating wireframe scanner cage with RGB chromatic streaks.',
    paramHints: {
      lucidity: 'Surface Polish / Image Fidelity',
      depth: 'Facet Extrusion & Chisel Relief',
      mist: 'Dust Motes & Chromatic Glitch',
      drift: 'Scanner Sweep & Relic Rotation',
    },
  },
  {
    id: 'lucid-memory',
    index: '02',
    group: 'A',
    groupName: 'LO-FI 3D SPECIMENS & LUCID MEMORY',
    name: 'Lucid Memory Reconstruction',
    shortName: 'Lucid Memory',
    mediumTag: 'FROSTED VISOR // VOLUMETRIC ECHO CHAMBER',
    reference: 'Dream Optics / Backlit Fresnel',
    description:
      'Backlit Fresnel frosted-glass subject glow eliminating harsh detail, framed by drifting mist planes, sunlight bokeh orbs, and wireframe terrain echoes.',
    paramHints: {
      lucidity: 'Visor Clarity vs. Frosted Diffusion',
      depth: 'Relief Elevation & Terrain Echo',
      mist: 'Volumetric Haze & Bokeh Halation',
      drift: 'Mist Current & Orbiting Motes',
    },
  },
  {
    id: 'depth-parallax',
    index: '03',
    group: 'A',
    groupName: 'LO-FI 3D SPECIMENS & LUCID MEMORY',
    name: '2.5D Depth-Map Parallax Diorama',
    shortName: '2.5D Parallax',
    mediumTag: 'DISPLACED RELIEF // FLOATING GALLERY PLATE',
    reference: 'Stereoscopic Glass Plate / Light-Field',
    description:
      'High-subdivision depth-displaced window diorama suspended inside a beveled luminous gallery frame reacting to orbit and cursor tilt.',
    paramHints: {
      lucidity: 'Optical Focus & Edge Crispness',
      depth: 'Z-Axis Parallax Displacement',
      mist: 'Atmospheric Depth Fog & Vignette',
      drift: 'Subtle Breathing Parallax',
    },
  },
  {
    id: 'lidar-cloud',
    index: '04',
    group: 'A',
    groupName: 'LO-FI 3D SPECIMENS & LUCID MEMORY',
    name: 'LiDAR Stippled Point-Cloud Scan',
    shortName: 'LiDAR Cloud',
    mediumTag: '48,000-POINT LIDAR // SPATIAL TELEMETRY',
    reference: 'Laser Rangefinder / Archival Void Scan',
    description:
      '48,000+ luminous silver-white spatial points suspended in pitch black that breathe with depth waves and scatter when perturbed by the cursor.',
    paramHints: {
      lucidity: 'Point Cohesion vs. Cloud Dispersion',
      depth: 'Z-Scan Extrusion Depth',
      mist: 'Point Halo Glow & Depth Attenuation',
      drift: 'Spatial Breathing & Scan Pulse',
    },
  },
  {
    id: 'light-slit-totem',
    index: '05',
    group: 'A',
    groupName: 'LO-FI 3D SPECIMENS & LUCID MEMORY',
    name: 'Suspended Frosted-Glass Light-Slit Totem',
    shortName: 'Light-Slit Totem',
    mediumTag: '24-PANE ACRYLIC STACK // CAUSTIC TOTEM',
    reference: 'James Turrell / Olafur Eliasson',
    description:
      'Luminance strata sliced across 24 translucent frosted-acrylic panes with shifting volumetric light shafts and spectral caustics.',
    paramHints: {
      lucidity: 'Strata Sharpness & Band Isolation',
      depth: 'Pane Z-Spacing & Stack Expansion',
      mist: 'Volumetric Caustics & Frosted Scatter',
      drift: 'Spectral Light Shaft Sweep',
    },
  },
  {
    id: 'rutt-etra',
    index: '06',
    group: 'B',
    groupName: 'ART-HOUSE GENERATIVE CODE SHADERS',
    name: 'Rutt-Etra Scanline Relief',
    shortName: 'Rutt-Etra',
    mediumTag: 'ANALOG VIDEO SYNTH // 220 SCANLINE STRIPS',
    reference: 'Steve Rutt & Bill Etra (1973)',
    description:
      '220 horizontal 3D scanline contours displaced along Z by pixel luminance with analog wave drift, depth fog attenuation, and RGB split.',
    paramHints: {
      lucidity: 'Signal Lock vs. Analog Noise',
      depth: 'Luminance Z-Deflection Gain',
      mist: 'Phosphor Trail & RGB Split',
      drift: 'Horizontal Sync Wave Drift',
    },
  },
  {
    id: 'gray-scott',
    index: '07',
    group: 'B',
    groupName: 'ART-HOUSE GENERATIVE CODE SHADERS',
    name: 'Gray-Scott Reaction-Diffusion',
    shortName: 'Gray-Scott RD',
    mediumTag: 'PING-PONG FBO // MORPHOGENETIC LABYRINTH',
    reference: 'Alan Turing / Gray-Scott Cellular PDE',
    description:
      'GPU ping-pong FBO reaction-diffusion simulation whose feed/kill rates are modulated by image luminance, growing living coral labyrinths along the silhouette.',
    paramHints: {
      lucidity: 'Photo Silhouette Imprint Strength',
      depth: 'Surface Emboss & Feed/Kill Contrast',
      mist: 'Bioluminescent Rim & Diffusion Glow',
      drift: 'Simulation Reaction Speed',
    },
    hasResetSim: true,
  },
  {
    id: 'curl-ribbons',
    index: '08',
    group: 'B',
    groupName: 'ART-HOUSE GENERATIVE CODE SHADERS',
    name: 'Curl-Noise Vector Ribbons',
    shortName: 'Curl Ribbons',
    mediumTag: '10,000 VECTOR TRAILS // KINETIC CALLIGRAPHY',
    reference: 'Refik Anadol / Simplex Curl Flow',
    description:
      '10,000+ kinetic ink ribbons advected through a 3D Simplex curl-noise field: image edges attract tight contour strokes while outer trails unravel into smoke.',
    paramHints: {
      lucidity: 'Edge Contour Attraction Lock',
      depth: '3D Curl Field Turbulence & Z-Spread',
      mist: 'Ink Trail Persistence & Smoke Blur',
      drift: 'Advection Flow Velocity',
    },
    hasResetSim: true,
  },
  {
    id: 'bayer-prism',
    index: '09',
    group: 'B',
    groupName: 'ART-HOUSE GENERATIVE CODE SHADERS',
    name: '1-Bit Bayer Dithering + Glass Prism',
    shortName: 'Bayer + Prism',
    mediumTag: '8×8 BAYER MATRIX // REFRACTIVE PRISM LENS',
    reference: 'Early Macintosh / Optical Dispersion',
    description:
      'Razor-sharp 8×8 Bayer ordered monochrome dithering overlaid with an interactive cursor-following refractive glass prism lens and chromatic dispersion.',
    paramHints: {
      lucidity: 'Dither Matrix Resolution & Contrast',
      depth: 'Prism Refraction Index & Dispersion',
      mist: 'Lens Caustic Halo & Silver Halation',
      drift: 'Micro-Scan & Prism Harmonic Drift',
    },
  },
  {
    id: 'slit-scan-ascii',
    index: '10',
    group: 'B',
    groupName: 'ART-HOUSE GENERATIVE CODE SHADERS',
    name: 'Slit-Scan Echo + Sub-Pixel ASCII',
    shortName: 'Slit-Scan ASCII',
    mediumTag: 'TEMPORAL FBO ECHO // SUB-PIXEL GLYPH MATRIX',
    reference: 'Ryoji Ikeda / 16mm Optical Slit-Scan',
    description:
      'Ping-pong FBO temporal slit-scan echo combined with a toggleable sub-pixel typographic glyph atlas (· + — / 0 1 █) driven by luminance and edges.',
    paramHints: {
      lucidity: 'Glyph Density & Subject Clarity',
      depth: 'Slit-Scan Phase Shift & Edge Gain',
      mist: 'Temporal Echo Persistence Trail',
      drift: 'Slit Sweep Velocity',
    },
    hasAsciiToggle: true,
    hasResetSim: true,
  },
];
