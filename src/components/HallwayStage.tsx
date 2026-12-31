import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import type { SpecimenMaps } from '../types';
import { PHOTO_TIMING } from '../visit/display';
import type { WalkInput } from '../visit/FreeWalk';
import { allPhotoOptions, allClipOptions } from '../visit/treatments';
import { isClip } from '../exhibits/types';
import type { EmbeddedImage, ExhibitManifest } from '../exhibits/types';
import { resolveArtifactSourceToMaps } from '../exhibits/proceduralPlates';
import { createHallwayArtifactRig, type HallwayArtifactRig } from '../hallway/artifactRig';
import { createPostPipeline } from '../shaders/postProcess';
import { disposeObject3D } from '../utils/dispose';

export interface HallwayStageHandle {
  jumpToArtifact: (index: number) => void;
  jumpToEntrance: () => void;
  jumpToExit: () => void;
  walkFrom: (index: number | null) => void;
  getCanvas: () => HTMLCanvasElement | null;
  labelPosition: (index: number) => { x: number; y: number } | null;
  projectFrame: (index: number, frame: HTMLCanvasElement | null, seconds?: number, reset?: boolean) => void;
}

interface HallwayStageProps {
  exhibit: ExhibitManifest;
  /** The visitor controls navigation through the ref, with captions below the art. */
  guided?: boolean;
  suspended?: boolean;
  angle?: number;
  walking?: boolean;
  freeWalk?: WalkInput;
  listener?: React.RefObject<{ x: number; z: number; yaw: number; count: number }>;
  seriesPhoto?: { index: number; photo: EmbeddedImage };
  onReady?: () => void;
  onUnavailable?: () => void;
  onActiveArtifactChange?: (index: number | null, atExit: boolean) => void;
  onPickArtifact?: (index: number) => void;
  onReachExitPortal?: () => void;
  onProgressChange?: (progress: number, meters: number) => void;
  onTelemetry?: (stats: { fps: number; geometries: number; textures: number; calls: number }) => void;
}

const START_Z = 4.6;
const FIRST_BAY_Z = -3.6;
const BAY_SPACING = 6.8;
const PLINTH_X = 2.18;
const VIEW_OFFSET_Z = 2.85;

function computeBayViewPose(bay: { x: number; z: number; side: number }, guided = false) {
  const targetZ = bay.z + VIEW_OFFSET_Z;
  const targetX = -bay.side * 0.25;
  const dx = bay.x - targetX;
  const dz = bay.z - targetZ;
  // Only the editor has a placard to the right of the work.
  const targetYaw = Math.atan2(-dx, -dz) - (guided ? 0 : 0.09);
  const targetPitch = guided ? 0 : -0.045;
  return { targetX, targetZ, targetYaw, targetPitch };
}

/** Generates a crisp archival museum wall/plinth nameplate texture on a 2D canvas */
function createPlinthPlateTexture(
  chapter: string,
  title: string,
  mediumTag: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070709';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = accentHex;
  ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(chapter.toUpperCase(), 28, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = '500 30px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(title.toUpperCase().slice(0, 24), 28, 98);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = '400 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(mediumTag.toUpperCase().slice(0, 38), 28, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Typography for the light walls at each end of the hall. */
function createWallTexture(
  title: string,
  wingCode: string,
  artifactCount: number,
  accentHex: string,
  guided: boolean,
  entrance: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  // Soft Turrell inner glow
  if (guided) {
    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const grad = ctx.createRadialGradient(512, 310, 40, 512, 310, 480);
  grad.addColorStop(0, 'rgba(255, 250, 240, 0.24)');
  grad.addColorStop(0.5, 'rgba(255, 242, 224, 0.08)');
  grad.addColorStop(1, 'rgba(4, 4, 6, 0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);

  ctx.textAlign = 'center';
  ctx.fillStyle = accentHex;
  ctx.font = '400 24px "JetBrains Mono", ui-monospace, monospace';
  const label = entrance ? 'ENTRANCE' : 'EXIT THRESHOLD';
  ctx.fillText(wingCode ? `${label}  //  ${wingCode}` : label, 512, 165, 900);

  ctx.fillStyle = '#ffffff';
  ctx.font = '500 64px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(title.toUpperCase().slice(0, 32), 512, 285, 900);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '400 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(guided ? `${artifactCount} ${artifactCount === 1 ? 'WORK' : 'WORKS'}` : `${artifactCount} SPECIMENS EXPERIENCED  ·  OPEN-SOURCE WING`, 512, 360);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  if (!guided) ctx.strokeRect(272, 430, 480, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 23px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(guided ? 'THE MUSEUM OF BEING ALIVE' : '[ SHARE · EXPORT .EXHIBIT.JSON · FORK ]', 512, 476);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export const HallwayStage = forwardRef<HallwayStageHandle, HallwayStageProps>(function HallwayStage(
  {
    exhibit,
    guided = false,
    suspended, angle, walking, freeWalk, listener,
    seriesPhoto,
    onReady,
    onPickArtifact,
    onUnavailable,
    onActiveArtifactChange,
    onReachExitPortal,
    onProgressChange,
    onTelemetry,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const projectLabel = useRef<HallwayStageHandle['labelPosition']>(() => null);

  const frameRef = useRef<{index: number; frame: HTMLCanvasElement | null; revision: number; seconds: number; reset: boolean}>({
    index: -1, frame: null, revision: 0, seconds: 0, reset: false,
  });
  const callbacksRef = useRef({
    suspended, angle, walking, freeWalk, listener,
    seriesPhoto,
    onReady,
    onPickArtifact,
    onUnavailable,
    onActiveArtifactChange,
    onReachExitPortal,
    onProgressChange,
    onTelemetry,
  });
  callbacksRef.current = {
    suspended, angle, walking, freeWalk, listener,
    seriesPhoto,
    onReady,
    onPickArtifact,
    onUnavailable,
    onActiveArtifactChange,
    onReachExitPortal,
    onProgressChange,
    onTelemetry,
  };

  // Camera navigation target state shared cleanly between imperative controls & RAF loop
  const navRef = useRef({
    targetZ: START_Z,
    currentZ: START_Z,
    targetX: 0,
    currentX: 0,
    targetYaw: 0,
    currentYaw: 0,
    targetPitch: -0.02,
    currentPitch: -0.02,
    lockedArtifactIdx: null as number | null,
    minZ: -45,
    maxZ: START_Z + 1.2,
    bayPositions: [] as { x: number; z: number; side: number }[],
    exitZ: -45,
  });

  useImperativeHandle(ref, () => ({
    labelPosition: index => projectLabel.current(index),
    projectFrame: (index, frame, seconds = 0, reset = false) => {
      const active = frameRef.current;
      if (frame || active.index === index) {
        active.index = index;
        active.frame = frame;
        active.seconds = seconds;
        active.reset ||= reset || !frame;
        active.revision++;
      }
    },
    jumpToArtifact: (index: number) => {
      const bay = navRef.current.bayPositions[index];
      if (!bay) return;
      const pose = computeBayViewPose(bay, guided);
      navRef.current.lockedArtifactIdx = index;
      navRef.current.targetZ = pose.targetZ;
      navRef.current.targetX = pose.targetX;
      navRef.current.targetYaw = pose.targetYaw;
      navRef.current.targetPitch = pose.targetPitch;
    },
    walkFrom: (index) => {
      const nav = navRef.current;
      const bay = index === null ? undefined : nav.bayPositions[index];
      nav.lockedArtifactIdx = null;
      nav.targetZ = bay ? bay.z + 5.8 : START_Z;
      nav.targetX = nav.targetYaw = nav.targetPitch = 0;
    },
    jumpToEntrance: () => {
      navRef.current.lockedArtifactIdx = null;
      // Step back far enough for the nearest plinth to fit even in portrait.
      navRef.current.targetZ = guided ? 7.25 : START_Z;
      navRef.current.targetX = 0;
      navRef.current.targetYaw = 0;
      navRef.current.targetPitch = -0.02;
    },
    jumpToExit: () => {
      navRef.current.lockedArtifactIdx = null;
      navRef.current.targetZ = navRef.current.exitZ + 4.8;
      navRef.current.targetX = 0;
      navRef.current.targetYaw = 0;
      navRef.current.targetPitch = 0.02;
    },
    getCanvas: () => canvasRef.current,
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let ready = false;
    let needsRender = true;
    const reducedMotion = guided && window.matchMedia('(prefers-reduced-motion: reduce)');
    const unavailable = () => {
      if (cancelled) return;
      cancelled = true;
      callbacksRef.current.onUnavailable?.();
    };

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const getPixelRatio = (w: number, h: number) => Math.min(
      window.devicePixelRatio || 1,
      guided ? Math.min(1.5, Math.sqrt(2_400_000 / (w * h))) : 2
    );
    const pixelRatio = getPixelRatio(width, height);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !guided,
        alpha: false,
        preserveDrawingBuffer: !guided,
        powerPreference: guided ? 'default' : 'high-performance',
      });
    } catch (error) {
      if (!guided && !callbacksRef.current.onUnavailable) throw error;
      unavailable();
      return;
    }
    if (guided) {
      renderer.domElement.addEventListener('webglcontextlost', unavailable);
      renderer.debug.onShaderError = unavailable;
    }
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    container.appendChild(renderer.domElement);
    canvasRef.current = renderer.domElement;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, exhibit.architecture.fogDensity || 0.042);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 95);
    camera.position.set(0, 1.68, START_Z);

    const visitor = container.closest('.museum-visit');
    const caption = visitor?.querySelector<HTMLElement>('.museum-plaque');
    let studyAspect = 1;
    const frameCamera = (w: number, h: number) => {
      camera.aspect = w / h;
      if (guided) {
        // A constant lens prevents the corridor jumping when a video comes into range.
        if (callbacksRef.current.freeWalk) {
          const field = Math.max(.56 / camera.aspect, .64);
          camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(field));
          camera.setViewOffset(w, h, 0, h * .055, w, h);
          return;
        }
        // Keep the whole frame visible on narrow screens. Shift the horizon above
        // the caption area without tilting or distorting the sculpture.
        const projected = visitor?.hasAttribute('data-spatial');
        const roomBelow = caption
          ? caption.clientHeight - parseFloat(getComputedStyle(caption).paddingTop) + (projected ? 44 : 0)
          : 0;
        const top = Math.min(.22, 62/h);
        const bottom = caption ? Math.min(.84, 1 - roomBelow / h) : .79;
        const usable = Math.max(.23, bottom - top);
        // The creator has less space than the visitor. Fill the study pane
        // while leaving room for its playback controls and viewpoint slider.
        const field = visitor
          ? Math.max(.33/camera.aspect, (projected ? .256 : .27)/usable, Math.tan(Math.PI*48/360))
          : Math.max(.31/camera.aspect, .258 / (Math.max(1,studyAspect)*usable), .21);
        camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(field));
        camera.setViewOffset(w, h, 0, h * (caption ? .5-(bottom+top)/2 : .07), w, h);
      } else {
        camera.updateProjectionMatrix();
      }
    };
    frameCamera(width, height);

    const post = createPostPipeline(renderer, width, height, pixelRatio, guided ? 0 : 4);

    const accentColor = new THREE.Color(exhibit.architecture.accentColor || '#f3d5a5');
    const count = exhibit.artifacts.length;
    const lastBayZ = FIRST_BAY_Z - Math.max(0, count - 1) * BAY_SPACING;
    const exitZ = lastBayZ - 7.4;
    const corridorLen = START_Z - exitZ + 10;

    const bayPositions = exhibit.artifacts.map((_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      return {
        x: side * PLINTH_X,
        z: FIRST_BAY_Z - i * BAY_SPACING,
        side,
      };
    });

    navRef.current.bayPositions = bayPositions;
    navRef.current.exitZ = exitZ;
    navRef.current.minZ = exitZ + 3.4;
    navRef.current.maxZ = START_Z + 1.2;
    navRef.current.targetZ = START_Z;
    navRef.current.currentZ = START_Z;
    navRef.current.targetX = 0;
    navRef.current.currentX = 0;
    navRef.current.targetYaw = 0;
    navRef.current.currentYaw = 0;
    navRef.current.targetPitch = -0.02;
    navRef.current.currentPitch = -0.02;
    navRef.current.lockedArtifactIdx = null;

    // -------------------------------------------------------------------------
    // 1. ARCHITECTURAL CORRIDOR SHELL (Obsidian Floor, Wall Ribs, Turrell Skylights)
    // -------------------------------------------------------------------------
    const archGroup = new THREE.Group();
    scene.add(archGroup);

    // Custom GLSL reflective obsidian floor with hairline perspective grid & plinth light pools
    const floorUniforms = {
      uTime: { value: 0 },
      uAccent: { value: accentColor },
      uExitZ: { value: exitZ },
      uBayCount: { value: count },
    };

    const floorGeo = new THREE.PlaneGeometry(11, corridorLen + 14, 1, 1);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAccent;
        uniform float uExitZ;
        uniform float uBayCount;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float distCam = length(cameraPosition.xz - p);
          float fogFade = exp(-distCam * distCam * 0.0024);

          // Architectural hairline grid lines (1.7m concrete slabs + subtle center spine)
          vec2 g = abs(fract(p / 1.7 - 0.5) - 0.5) / max(fwidth(p / 1.7), vec2(0.002));
          float gridLine = 1.0 - min(min(g.x, g.y), 1.0);

          // Crisp twin walking-rail guide hairlines along center spine (x = ±0.85)
          float rail = exp(-pow((abs(p.x) - 0.85) * 48.0, 2.0));
          float spineDash = exp(-pow(p.x * 65.0, 2.0)) * step(0.55, fract(-p.y * 0.5));

          // Only the two adjacent bays can light this floor fragment. Derive
          // their positions here to support a room of any length.
          float pool = 0.0;
          float first = floor((${FIRST_BAY_Z} - p.y) / ${BAY_SPACING});
          for (int i = 0; i < 2; i++) {
            float bay = first + float(i);
            if (bay < 0.0 || bay >= uBayCount) continue;
            float side = 2.0 * mod(bay, 2.0) - 1.0;
            vec2 delta = p - vec2(side * ${PLINTH_X}, ${FIRST_BAY_Z} - bay * ${BAY_SPACING});
            pool += exp(-dot(delta, delta) * 0.42) * 0.34;
          }

          // Exit Turrell light-wall floor spill
          float exitDist = length(vec2(p.x * 0.55, p.y - uExitZ));
          float exitSpill = exp(-exitDist * exitDist * 0.085) * 0.46;

          float microGrain = (hash21(floor(p * 42.0)) - 0.5) * 0.015;
          vec3 col = vec3(0.014, 0.015, 0.018) + microGrain;
          col += vec3(0.16, 0.17, 0.2) * gridLine * 0.28;
          col += mix(vec3(0.55), uAccent, 0.4) * rail * 0.22;
          col += vec3(0.45) * spineDash * 0.2;
          col += mix(vec3(0.85, 0.88, 0.96), uAccent, 0.55) * pool;
          col += mix(vec3(0.95, 0.96, 1.0), uAccent, 0.38) * exitSpill;

          gl_FragColor = vec4(col * fogFade, 1.0);
        }
      `,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.z = (START_Z + exitZ) * 0.5;
    archGroup.add(floor);

    // Repeating monolithic architectural ribs + overhead Turrell light-slit skylights
    const ribMat = new THREE.MeshBasicMaterial({ color: 0x07080b });
    const seamMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
    });
    const skylightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff').lerp(accentColor, 0.25),
      transparent: true,
      opacity: 0.88,
    });
    const ribGeo = new THREE.BoxGeometry(0.28, 4.5, 0.22);
    const ribEdgeGeo = new THREE.EdgesGeometry(ribGeo);
    const skylightGeo = new THREE.PlaneGeometry(3.8, 0.09);
    skylightGeo.rotateX(Math.PI / 2);

    // Align architectural structural ribs & overhead Turrell light-slits precisely with bay Z-centers
    const bayStepStart = FIRST_BAY_Z + BAY_SPACING * 1.5;
    let ribIdx = 0;
    for (let z = bayStepStart; z >= exitZ - 1.5; z -= BAY_SPACING * 0.5) {
      // Left & right structural wall pilasters
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(ribGeo, ribMat);
        rib.position.set(side * 4.35, 2.25, z);
        const ribEdges = new THREE.LineSegments(ribEdgeGeo, seamMat);
        ribEdges.position.copy(rib.position);
        archGroup.add(rib, ribEdges);
      }

      // Ceiling crossbeam hairline
      const beamPts = [
        new THREE.Vector3(-4.2, 4.45, z),
        new THREE.Vector3(4.2, 4.45, z),
      ];
      const beamGeo = new THREE.BufferGeometry().setFromPoints(beamPts);
      archGroup.add(new THREE.Line(beamGeo, seamMat));

      // Overhead James Turrell light-slit aperture centered directly over every artifact bay & entrance
      if (ribIdx % 2 === 1) {
        const slit = new THREE.Mesh(skylightGeo, skylightMat);
        slit.position.set(0, 4.42, z);
        archGroup.add(slit);
      }
      ribIdx++;
    }

    // Long architectural baseboard & ceiling cornice rails running the full length of the hall
    for (const side of [-1, 1]) {
      for (const railY of [0.04, 4.42]) {
        const pts = [
          new THREE.Vector3(side * 4.2, railY, START_Z + 4),
          new THREE.Vector3(side * 4.2, railY, exitZ - 2),
        ];
        const railGeo = new THREE.BufferGeometry().setFromPoints(pts);
        archGroup.add(
          new THREE.Line(
            railGeo,
            new THREE.LineBasicMaterial({
              color: railY < 1 ? accentColor : 0xffffff,
              transparent: true,
              opacity: railY < 1 ? 0.22 : 0.14,
            })
          )
        );
      }
    }

    // -------------------------------------------------------------------------
    // 2. LIGHT WALLS
    // -------------------------------------------------------------------------
    const lightWall = (z: number, entrance: boolean) => {
      const wall = new THREE.Group();
      wall.position.set(0, 2.05, z);
      if (entrance) wall.rotation.y = Math.PI;
      const map = createWallTexture(
        exhibit.title,
        exhibit.wingCode,
        count,
        exhibit.architecture.accentColor || '#f3d5a5',
        guided,
        entrance
      );
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 3.25),
        new THREE.MeshBasicMaterial({ map })
      );
      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(5.35, 3.4, 0.24)),
        new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: 0.72 })
      );
      wall.add(panel, border);
      archGroup.add(wall);
      return panel;
    };
    const exitWallMesh = lightWall(exitZ, false);
    // Free walk allows a full turn, including looking back at the entrance.
    if (visitor) lightWall(START_Z + BAY_SPACING, true);

    // -------------------------------------------------------------------------
    // 3. FLOATING GALLERY DUST MOTES DRIFTING THROUGH LIGHT-SLITS
    // -------------------------------------------------------------------------
    const dustCount = 720;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3 + 0] = (Math.random() - 0.5) * 7.8;
      dustPos[i * 3 + 1] = 0.2 + Math.random() * 4.0;
      dustPos[i * 3 + 2] = exitZ + Math.random() * (START_Z - exitZ + 3);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: new THREE.Color('#ffffff').lerp(accentColor, 0.35),
      size: 0.028,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // -------------------------------------------------------------------------
    // 4. MONOLITHIC PLINTHS & ASYNC LIVE 3D WEBGL ARTIFACT RIGS
    // -------------------------------------------------------------------------
    const plinthGroup = new THREE.Group();
    scene.add(plinthGroup);

    const plinthGeo = new THREE.BoxGeometry(1.04, 0.68, 1.04);
    const plinthEdgeGeo = new THREE.EdgesGeometry(plinthGeo);
    const plinthBaseMat = new THREE.MeshBasicMaterial({ color: 0x090a0d });
    const spotConeGeo = new THREE.ConeGeometry(1.15, 3.8, 24, 1, true);

    type MountedRig = HallwayArtifactRig & { maps: SpecimenMaps; photo?: EmbeddedImage };
    const rigs: (MountedRig | null)[] = new Array(count).fill(null);
    let dissolve: { index: number; previous: MountedRig; start: number } | undefined;
    const release = (rig: MountedRig) => {
      rig.group.removeFromParent();
      rig.dispose();
      rig.maps.dispose();
    };
    const finishDissolve = () => {
      if (dissolve) release(dissolve.previous);
      dissolve = undefined;
    };
    const pendingRigs = new Set<number>();
    const loadRigs: (() => void)[] = [];
    let series = guided ? callbacksRef.current.seriesPhoto : undefined;
    const hitTargets: { mesh: THREE.Object3D; index: number }[] = [];
    const plinthBezelMats: THREE.LineBasicMaterial[] = [];
    const spotMats: THREE.MeshBasicMaterial[] = [];
    const nameplates: THREE.Mesh[] = [];
    // Sample the physical nameplate at the instant a caption unfolds. The
    // light then travels independently, even if the visitor keeps walking.
    projectLabel.current = index => {
      if (!nameplates[index]) return null;
      const point = nameplates[index].getWorldPosition(new THREE.Vector3()).project(camera);
      if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) return null;
      const bounds = container.getBoundingClientRect();
      return {
        x: bounds.left + (1 + point.x) * bounds.width / 2,
        y: bounds.top + (1 - point.y) * bounds.height / 2,
      };
    };

    for (let i = 0; i < count; i++) {
      const art = exhibit.artifacts[i];
      const bay = bayPositions[i];
      const choices = isClip(art.mediumId) ? allClipOptions : allPhotoOptions;
      const mediumIndex = choices.findIndex(m => m.id === art.mediumId);
      const med = choices[mediumIndex];
      const code = 'index' in med ? med.index : 'FILM';

      const bayRoot = new THREE.Group();
      bayRoot.position.set(bay.x, 0, bay.z);
      // Angle plinth gracefully inward toward walking spine so 3D depth reads immediately
      bayRoot.rotation.y = -bay.side * 0.54;
      plinthGroup.add(bayRoot);

      // Dark monolithic basalt pedestal
      const pedestal = new THREE.Mesh(plinthGeo, plinthBaseMat);
      pedestal.position.y = 0.34;
      bayRoot.add(pedestal);

      const bezelMat = new THREE.LineBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.32,
      });
      plinthBezelMats.push(bezelMat);
      const pedestalEdges = new THREE.LineSegments(plinthEdgeGeo, bezelMat);
      pedestalEdges.position.y = 0.34;
      bayRoot.add(pedestalEdges);

      // Crisp museum nameplate mounted on the front face of the pedestal
      const plateTex = createPlinthPlateTexture(
        art.chapterLabel,
        art.placard.title,
        `${code} // ${med.shortName}`,
        exhibit.architecture.accentColor || '#f3d5a5'
      );
      const plateMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.34),
        new THREE.MeshBasicMaterial({ map: plateTex })
      );
      plateMesh.position.set(0, 0.36, 0.525);
      bayRoot.add(plateMesh);
      nameplates.push(plateMesh);
      hitTargets.push({ mesh: plateMesh, index: i });

      // Subtle volumetric overhead spotlight cone
      const spotMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffffff').lerp(accentColor, 0.4),
        transparent: true,
        opacity: 0.032,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      spotMats.push(spotMat);
      const spotCone = new THREE.Mesh(spotConeGeo, spotMat);
      spotCone.position.y = 2.52;
      bayRoot.add(spotCone);

      // Floor anchor hairline ring
      const ringGeo = new THREE.RingGeometry(0.76, 0.785, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const floorRing = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        })
      );
      floorRing.position.y = 0.012;
      bayRoot.add(floorRing);

      // Keep the current rig visible until its replacement is ready. An image may
      // finish decoding after the visitor has already moved on to another photo.
      const currentPhoto = () => series?.index === i ? series.photo : undefined;
      const mountRig = async (photo?: EmbeddedImage) => {
        const mounted = rigs[i];
        if (mounted && mounted.photo === photo) return;
        const source = photo
          ? { kind: 'dataUrl' as const, fileName: photo.fileName, dataUrl: photo.dataUrl }
          : art.source;
        const maps = await resolveArtifactSourceToMaps(source, { preview: guided });
        const previous = rigs[i];
        if (cancelled || photo !== currentPhoto() || (previous && previous.photo === photo)) {
          maps.dispose();
          return;
        }
        let rig: HallwayArtifactRig;
        try {
          rig = createHallwayArtifactRig(art.mediumId, maps, art.params, exhibit.architecture.accentColor, art);
        } catch (error) {
          maps.dispose();
          throw error;
        }
        if (previous) {
          // Only the work in front of the visitor needs two live sculptures.
          const focused = callbacksRef.current.freeWalk ? lastReportedIdx : navRef.current.lockedArtifactIdx;
          const fade = reducedMotion && !reducedMotion.matches && focused === i;
          if (fade || dissolve?.index === i) finishDissolve();
          if (fade) {
            previous.group.visible = false;
            dissolve = { index: i, previous, start: performance.now() };
          } else release(previous);
        }
        rig.group.position.set(0, 1.72, 0);
        bayRoot.add(rig.group);
        rigs[i] = { ...rig, maps, photo };
        if (guided && !visitor && container.clientWidth && container.clientHeight) {
          studyAspect = maps.aspect;
          frameCamera(container.clientWidth,container.clientHeight);
        }
        needsRender = true;
      };
      if (guided) {
        pendingRigs.add(i);
        loadRigs[i] = () => {
          const photo = currentPhoto();
          void mountRig(photo).catch(() => {
            if (photo === currentPhoto()) unavailable();
          });
        };
      } else {
        void mountRig();
      }
    }

    // -------------------------------------------------------------------------
    // 5. INPUT CONTROLS: Scroll glide, WASD/Arrows walk, Mouse Drag gaze, Click raycast
    // -------------------------------------------------------------------------
    const keys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    let isDragging = false;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      navRef.current.lockedArtifactIdx = null;
      const step = Math.sign(e.deltaY) * Math.min(2.6, Math.abs(e.deltaY) * 0.012);
      navRef.current.targetZ = Math.max(
        navRef.current.minZ,
        Math.min(navRef.current.maxZ, navRef.current.targetZ - step)
      );
      // Gently re-center lateral drift & yaw as visitor scrolls along the spine
      navRef.current.targetX *= 0.86;
      navRef.current.targetYaw *= 0.82;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      dragDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);

      navRef.current.lockedArtifactIdx = null;
      navRef.current.targetYaw = Math.max(
        -0.95,
        Math.min(0.95, navRef.current.targetYaw + dx * 0.0032)
      );
      navRef.current.targetPitch = Math.max(
        -0.36,
        Math.min(0.36, navRef.current.targetPitch + dy * 0.0024)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;

      if (dragDist < 7) pick(e);
    };

    const pick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);

      const exitHit = raycaster.intersectObject(exitWallMesh, false);
      if (exitHit.length > 0 && exitHit[0].distance < 18) {
        callbacksRef.current.onReachExitPortal?.();
        return;
      }

      const targets = [...hitTargets];
      rigs.forEach((rig, index) => {
        if (rig) targets.push({ mesh: rig.hitMesh, index });
      });
      const hits = raycaster.intersectObjects(targets.map(target => target.mesh), false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const match = targets.find((t) => t.mesh === hitObj);
        if (match !== undefined) {
          if (guided) {
            callbacksRef.current.onPickArtifact?.(match.index);
            return;
          }
          const bay = bayPositions[match.index];
          const pose = computeBayViewPose(bay);
          navRef.current.lockedArtifactIdx = match.index;
          navRef.current.targetZ = pose.targetZ;
          navRef.current.targetX = pose.targetX;
          navRef.current.targetYaw = pose.targetYaw;
          navRef.current.targetPitch = pose.targetPitch;
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      keys.add(e.key.toLowerCase());
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };

    if (guided) {
      renderer.domElement.addEventListener('click', pick);
    } else {
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const pr = getPixelRatio(w, h);
      frameCamera(w, h);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      post.resize(w, h, pr);
      needsRender = true;
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    // Long captions and series controls move the edge of the unobstructed
    // portion of the room without resizing the WebGL canvas.
    const captionObserver = new ResizeObserver(() => {
      if (cancelled || !container.clientHeight || !container.clientWidth) return;
      frameCamera(container.clientWidth, container.clientHeight);
      needsRender = true;
    });
    if (caption) captionObserver.observe(caption);

    // -------------------------------------------------------------------------
    // 6. MAIN 60–120 FPS ANIMATION & PROXIMITY LOOP
    // -------------------------------------------------------------------------
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCounter = 0;
    let fpsAccum = 0;
    let lastReportedIdx: number | null | undefined = undefined;
    let lastReportedExit = false;
    let lastProgressEmit = 0;
    let preloadAt = 0;
    let lastFrame = -1;
    let liveTexture: THREE.CanvasTexture | undefined;
    let liveIndex = -1;
    let attached: MountedRig | null = null;
    // Frames arrive independently of geometry loading, seeking and camera motion.
    // Keep only the selected work live. A released bay returns to its own poster.
    const project = () => {
      const { index, frame, revision, seconds, reset } = frameRef.current;
      const rig = rigs[index];
      if (revision === lastFrame && (!frame || attached === rig)) return;
      if (liveIndex !== index || liveTexture?.image !== frame || attached !== rig) {
        attached?.setTexture?.(null);
        liveTexture?.dispose();
        liveTexture = undefined;
        attached = null;
        liveIndex = index;
        if (frame && rig?.setTexture) {
          liveTexture = new THREE.CanvasTexture(frame);
          liveTexture.colorSpace = THREE.SRGBColorSpace;
          liveTexture.generateMipmaps = false;
          liveTexture.minFilter = THREE.LinearFilter;
          liveTexture.magFilter = THREE.LinearFilter;
          attached = rig;
        }
      }
      if (liveTexture) {
        liveTexture.needsUpdate = true;
        attached?.setTexture?.(liveTexture, seconds, reset);
        frameRef.current.reset = false;
      }
      lastFrame = revision;
      needsRender = true;
    };
    let lastWalking = false;
    let wasFree = false;
    let lastAngle: number | undefined;
    let lastFocus: number | null = null;
    let arrived = 0;
    const orbit = (nav: typeof navRef.current, now: number, still: boolean) => {
      const { angle, walking } = callbacksRef.current;
      const index = nav.lockedArtifactIdx;
      if (index !== lastFocus || angle !== lastAngle || !!walking !== lastWalking) {
        if (index !== lastFocus || !!walking !== lastWalking) arrived = now;
        lastWalking = !!walking;
        lastFocus = index;
        lastAngle = angle;
        needsRender = true;
      }
      if (index === null) return;
      const bay = bayPositions[index];
      const seconds = (now - arrived)/1000;
      const source = exhibit.artifacts[index].source;
      const extras = source.kind === 'dataUrl' ? source.additionalPhotos?.length ?? 0 : 0;
      const sweepDuration = (PHOTO_TIMING.guidedArrival + extras * PHOTO_TIMING.next) / 1000 - .8;
      const sweep = still || angle ? 0 : walking
        ? bay.side * Math.cos(Math.min(1, seconds / sweepDuration)*Math.PI)*.47
        : .092*Math.sin(seconds*.53);
      // Move the eye on an arc about the actual object, keeping the view aimed
      // at its centre. The sloping sides and occlusion follow the viewpoint.
      const yaw = -bay.side*.66 + (angle ?? 0)*Math.PI/180 + sweep;
      const radius = 3.36 + (walking && !still ? .36*Math.cos(seconds*.79) : 0);
      nav.targetX = bay.x + Math.sin(yaw)*radius;
      nav.targetZ = bay.z + Math.cos(yaw)*radius;
      nav.targetYaw = yaw;
    };

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(tick);
      if (ready && callbacksRef.current.suspended) return;
      const nav = navRef.current;
      const still = reducedMotion && reducedMotion.matches;
      const free = callbacksRef.current.freeWalk;
      if (guided) {
        if (wasFree !== !!free) {
          wasFree = !!free;
          lastReportedIdx = undefined;
          frameCamera(container.clientWidth || width, container.clientHeight || height);
          needsRender = true;
        }
        // Only the selected bay changes, plus a previous bay returning to its cover.
        const nextSeries = callbacksRef.current.seriesPhoto;
        if (series?.index !== nextSeries?.index || series?.photo !== nextSeries?.photo) {
          if (series) pendingRigs.add(series.index);
          if (nextSeries) pendingRigs.add(nextSeries.index);
          // The camera stays on the same arc throughout a photo series.
          series = nextSeries;
        }
        // Map generation is CPU-bound. Draw the selected piece first, then
        // stagger the remaining plinths rather than block the initial frame.
        const selected = nav.lockedArtifactIdx ?? (free ? lastReportedIdx : null) ?? 0;
        const next = pendingRigs.has(selected) ? selected : pendingRigs.keys().next().value;
        if (next !== undefined && (next === selected || now >= preloadAt)) {
          loadRigs[next]?.();
          pendingRigs.delete(next);
          preloadAt = now + 180;
        }
        if (!free && count && !rigs[selected]) return;
        project();
        if (!free) orbit(nav, now, !!still);
        if (still && !free?.moving && !needsRender && nav.currentZ === nav.targetZ
          && nav.currentX === nav.targetX && Math.abs(Math.sin((nav.currentYaw - nav.targetYaw) / 2)) < .0001) return;
        if (!still && now - lastTime < 15) return;
      }
      needsRender = false;
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      lastTime = now;
      if (!still) elapsed += dt;

      // Keyboard hallway walking (W/S/Up/Down forward-back, A/D/Left/Right strafe/look)
      const walkSpeed = 5.4 * dt;
      if (keys.has('w') || keys.has('arrowup')) {
        nav.lockedArtifactIdx = null;
        nav.targetZ = Math.max(nav.minZ, nav.targetZ - walkSpeed);
        nav.targetYaw *= 0.94;
      }
      if (keys.has('s') || keys.has('arrowdown')) {
        nav.lockedArtifactIdx = null;
        nav.targetZ = Math.min(nav.maxZ, nav.targetZ + walkSpeed);
        nav.targetYaw *= 0.94;
      }
      if (keys.has('a') || keys.has('arrowleft')) {
        nav.lockedArtifactIdx = null;
        nav.targetX = Math.max(-1.25, nav.targetX - 2.6 * dt);
        nav.targetYaw = Math.min(0.68, nav.targetYaw + 0.95 * dt);
      }
      if (keys.has('d') || keys.has('arrowright')) {
        nav.lockedArtifactIdx = null;
        nav.targetX = Math.min(1.25, nav.targetX + 2.6 * dt);
        nav.targetYaw = Math.max(-0.68, nav.targetYaw - 0.95 * dt);
      }

      // Stay in the aisle and at least two metres from each plinth.
      if (free?.moving) {
        const { distance, turn } = free.read(dt);
        nav.targetYaw += turn;
        nav.targetZ = THREE.MathUtils.clamp(nav.targetZ - distance * Math.cos(nav.targetYaw), nav.minZ, nav.maxZ);
        nav.targetX = THREE.MathUtils.clamp(nav.targetX - distance * Math.sin(nav.targetYaw), -1.25, 1.25);
        for (const bay of bayPositions) {
          const dz = nav.targetZ - bay.z;
          if (Math.abs(dz) >= 2) continue;
          const limit = PLINTH_X - Math.sqrt(4 - dz * dz);
          if (bay.side * nav.targetX > limit) nav.targetX = bay.side * limit;
        }
        // Keep angles bounded so leaving free walk takes the shortest turn.
        const turns = Math.round(nav.targetYaw / (2 * Math.PI)) * 2 * Math.PI;
        nav.currentYaw -= turns;
        nav.targetYaw -= turns;
      }

      // Smooth exponential gallery glide damping
      const travelling = guided && Math.abs(nav.targetZ - nav.currentZ) > .75;
      const rate = travelling ? 2.35 : free ? 11 : 5.8;
      const smooth = still || (guided && !ready && !visitor) ? 1 : 1 - Math.exp(-rate * dt);
      nav.currentZ += (nav.targetZ - nav.currentZ) * smooth;
      nav.currentX += (nav.targetX - nav.currentX) * smooth;
      const yawDelta = nav.targetYaw - nav.currentYaw;
      nav.currentYaw += Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta)) * smooth;
      nav.currentPitch += (nav.targetPitch - nav.currentPitch) * smooth;

      // Subtle human breathing micro-bob while walking
      const moveSpeed = Math.abs(nav.targetZ - nav.currentZ);
      const bob = Math.sin(elapsed * 4.5) * Math.min(0.022, moveSpeed * 0.015);
      camera.position.set(nav.currentX, 1.68 + bob, nav.currentZ);

      // Compute camera look direction from yaw & pitch (looking toward -Z)
      const lookDist = 6.0;
      const lookX = camera.position.x - Math.sin(nav.currentYaw) * lookDist;
      const lookY = camera.position.y + Math.sin(nav.currentPitch) * lookDist;
      const lookZ = camera.position.z - Math.cos(nav.currentYaw) * lookDist;
      camera.lookAt(lookX, lookY, lookZ);

      const listener = callbacksRef.current.listener?.current;
      if (listener) {
        listener.x = nav.currentX;
        listener.z = nav.currentZ;
        listener.yaw = nav.currentYaw;
        listener.count = count;
      }

      // Proximity detection: identify closest artifact or Exit Threshold
      let nearestIdx: number | null = null;
      let nearestDist = Infinity;
      const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const visible = Math.cos(Math.atan(halfWidth) + .08);
      for (let i = 0; i < bayPositions.length; i++) {
        const bay = bayPositions[i];
        let distance = Math.abs(nav.currentZ - (bay.z + VIEW_OFFSET_Z));
        if (free) {
          // Prefer a visible work in front of the visitor over a closer one
          // behind them. Only the selected clip runs while walking.
          const dx = bay.x - nav.currentX;
          const dz = bay.z - nav.currentZ;
          distance = Math.hypot(dx, dz);
          const facing = -(dx * Math.sin(nav.currentYaw) + dz * Math.cos(nav.currentYaw)) / distance;
          // Require a nearby, visible work. Keep a small margin on exit
          // so a caption stays stable while the visitor is on the threshold.
          if (distance > (lastReportedIdx === i ? 6.85 : 6.55) || facing < visible) continue;
          distance *= 1 + (1 - facing) * 2;
        }
        if (distance < nearestDist) {
          nearestDist = distance;
          nearestIdx = i;
        }
      }

      const atExit = (guided ? nav.targetZ : nav.currentZ) < exitZ + 6.4;
      const activeIdx =
        free ? nearestIdx : atExit
          ? null
          : guided || nav.lockedArtifactIdx !== null
            ? nav.lockedArtifactIdx
            : nearestDist < 3.1
              ? nearestIdx
              : null;

      if (activeIdx !== lastReportedIdx || atExit !== lastReportedExit) {
        lastReportedIdx = activeIdx;
        lastReportedExit = atExit;
        callbacksRef.current.onActiveArtifactChange?.(activeIdx, atExit);
      }

      // Update floor, floating dust, spotlights, and all live 3D WebGL artifact rigs
      floorUniforms.uTime.value = elapsed;
      dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.08;

      for (let i = 0; i < count; i++) {
        const isFocused = activeIdx === i;
        const focusAmt = isFocused ? 1 : 0;
        // The HTML caption takes over the physical label at the selected bay.
        nameplates[i].visible = !guided || !isFocused;
        const rig = rigs[i];
        if (rig) {
          rig.update(elapsed, dt, focusAmt);
        }
        if (plinthBezelMats[i]) {
          plinthBezelMats[i].opacity += ((isFocused ? 0.82 : 0.28) - plinthBezelMats[i].opacity) * smooth;
        }
        if (spotMats[i]) {
          spotMats[i].opacity += ((isFocused ? 0.072 : 0.026) - spotMats[i].opacity) * smooth;
        }
      }

      // Render through shared MSAA + Bloom + Chromatic Aberration + 16mm Grain pipeline
      const speedAberration = Math.min(0.65, moveSpeed * 0.14);
      try {
        // Render both from the moving camera so only the artwork fades.
        // This reuses the post targets and works for custom shaders too.
        if (dissolve && (still || activeIdx !== dissolve.index || now - dissolve.start >= 460)) finishDissolve();
        let opacity = 1;
        if (dissolve) {
          const { previous, index, start } = dissolve;
          const current = rigs[index]!;
          opacity = THREE.MathUtils.smoothstep(now - start, 0, 460);
          previous.update(elapsed, dt, 1);
          previous.group.visible = true;
          current.group.visible = false;
          post.render(scene, camera, elapsed, 0.56, speedAberration);
          previous.group.visible = false;
          current.group.visible = true;
        }
        post.render(scene, camera, elapsed, 0.56, speedAberration, opacity);
      } catch (error) {
        if (!guided) throw error;
        unavailable();
        return;
      }
      if (!ready && !cancelled) {
        ready = true;
        callbacksRef.current.onReady?.();
      }

      // Emit corridor progress bar updates smoothly (~15fps)
      if (elapsed - lastProgressEmit > 0.07) {
        lastProgressEmit = elapsed;
        const totalSpan = Math.max(1, START_Z - (exitZ + 4.2));
        const progress = Math.max(0, Math.min(1, (START_Z - nav.currentZ) / totalSpan));
        const meters = Math.max(0, START_Z - nav.currentZ);
        callbacksRef.current.onProgressChange?.(progress, meters);
      }

      // Telemetry HUD
      frameCounter++;
      fpsAccum += rawDt;
      if (fpsAccum >= 0.45) {
        callbacksRef.current.onTelemetry?.({
          fps: Math.round(frameCounter / fpsAccum),
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          calls: renderer.info.render.calls,
        });
        frameCounter = 0;
        fpsAccum = 0;
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      projectLabel.current = () => null;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      captionObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', unavailable);
      renderer.domElement.removeEventListener('click', pick);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);

      attached?.setTexture?.(null);
      liveTexture?.dispose();
      finishDissolve();
      for (const rig of rigs) if (rig) release(rig);
      disposeObject3D(archGroup);
      disposeObject3D(plinthGroup);
      dustGeo.dispose();
      dustMat.dispose();
      post.dispose();
      renderer.dispose();
      if (guided) renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      canvasRef.current = null;
    };
  }, [exhibit, guided]);

  return (
    <div
      ref={containerRef}
      className={guided ? undefined : 'fixed inset-0 w-full h-full bg-black cursor-grab active:cursor-grabbing select-none'}
      style={guided ? { position: 'absolute', inset: 0, overflow: 'hidden' } : undefined}
      aria-label={guided ? exhibit.title : 'Walkable 3D Digital Museum Hallway'}
    />
  );
});
