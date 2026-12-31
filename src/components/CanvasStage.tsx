import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MediumId, MediumInstance, MediumParams, SpecimenMaps } from '../types';
import { MEDIUM_FACTORIES } from '../mediums';
import { createPostPipeline } from '../shaders/postProcess';

export interface StageTelemetry {
  fps: number;
  geometries: number;
  textures: number;
  calls: number;
}

export interface CanvasStageHandle {
  getCanvas: () => HTMLCanvasElement | null;
  resetCamera: () => void;
  resetSimulation: () => void;
}

interface CanvasStageProps {
  activeMedium: MediumId;
  maps: SpecimenMaps;
  params: MediumParams;
  onTelemetry?: (stats: StageTelemetry) => void;
}

export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(function CanvasStage(
  { activeMedium, maps, params, onTelemetry },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paramsRef = useRef<MediumParams>(params);
  paramsRef.current = params;

  const onTelemetryRef = useRef(onTelemetry);
  onTelemetryRef.current = onTelemetry;

  // Persistent WebGL engine refs across medium/image transitions
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    mediumInstance: MediumInstance | null;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    resetCamera: () => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.camera.position.set(0, 0, 3.65);
      eng.controls.target.set(0, 0, 0);
      eng.controls.update();
    },
    resetSimulation: () => {
      engineRef.current?.mediumInstance?.resetSimulation?.();
    },
  }));

  // 1. Mount persistent Three.js WebGLRenderer, OrbitControls, PostPipeline & animation loop
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true, // Required for archival PNG snapshot export
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    container.appendChild(renderer.domElement);
    canvasRef.current = renderer.domElement;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 0, 3.65);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 1.35;
    controls.maxDistance = 8.5;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;

    const post = createPostPipeline(renderer, width, height, pixelRatio);

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      mediumInstance: null,
    };

    // Normalized pointer & pointer velocity tracking
    const pointer = new THREE.Vector2(0, 0);
    const prevPointer = new THREE.Vector2(0, 0);
    const pointerVel = new THREE.Vector2(0, 0);

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onDoubleClick = () => {
      camera.position.set(0, 0, 3.65);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      post.resize(w, h, pr);
      engineRef.current?.mediumInstance?.resize?.(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCounter = 0;
    let fpsAccumTime = 0;
    let smoothAbBoost = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);

      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      lastTime = now;
      elapsed += dt;

      // Smoothed pointer velocity for kinetic shader perturbations
      pointerVel.subVectors(pointer, prevPointer);
      prevPointer.copy(pointer);

      controls.update();

      const eng = engineRef.current;
      const curParams = paramsRef.current;
      if (eng?.mediumInstance) {
        eng.mediumInstance.update(dt, elapsed, curParams, pointer, pointerVel, camera);
      }

      const targetAb = Math.min(1.0, pointerVel.length() * 6.5);
      smoothAbBoost += (targetAb - smoothAbBoost) * Math.min(1, dt * 10);

      post.render(scene, camera, elapsed, curParams.mist, smoothAbBoost);

      // Update live telemetry HUD twice per second
      frameCounter++;
      fpsAccumTime += rawDt;
      if (fpsAccumTime >= 0.45) {
        const fps = Math.round(frameCounter / fpsAccumTime);
        onTelemetryRef.current?.({
          fps,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          calls: renderer.info.render.calls,
        });
        frameCounter = 0;
        fpsAccumTime = 0;
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);

      if (engineRef.current?.mediumInstance) {
        engineRef.current.mediumInstance.dispose();
        engineRef.current.mediumInstance = null;
      }
      post.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      canvasRef.current = null;
      engineRef.current = null;
    };
  }, []);

  // 2. Swap active medium or rebuild when SpecimenMaps change, strictly disposing previous GPU resources
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    if (eng.mediumInstance) {
      eng.mediumInstance.dispose();
      eng.mediumInstance = null;
    }

    const container = containerRef.current;
    const width = container?.clientWidth || window.innerWidth;
    const height = container?.clientHeight || window.innerHeight;

    const factory = MEDIUM_FACTORIES[activeMedium];
    eng.mediumInstance = factory({
      renderer: eng.renderer,
      scene: eng.scene,
      camera: eng.camera,
      maps,
      width,
      height,
    });

    return () => {
      if (eng.mediumInstance) {
        eng.mediumInstance.dispose();
        eng.mediumInstance = null;
      }
    };
  }, [activeMedium, maps]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full bg-black cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive WebGL 3D Specimen Viewport"
    />
  );
});
