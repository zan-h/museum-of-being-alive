import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';
import { FULLSCREEN_VERT } from '../shaders/common';

/**
 * Generates a crisp high-contrast procedural sub-pixel typographical glyph atlas
 * containing the 8 ordered luminance/edge glyphs: [space, ·, —, /, +, 0, 1, █]
 */
function createGlyphAtlasTexture(): THREE.CanvasTexture {
  const glyphs = [' ', '·', '—', '/', '+', '0', '1', '█'];
  const cell = 64;
  const canvas = document.createElement('canvas');
  canvas.width = cell * glyphs.length;
  canvas.height = cell;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < glyphs.length; i++) {
    const cx = i * cell + cell * 0.5;
    const cy = cell * 0.52;
    if (glyphs[i] === '█') {
      // Crisp full sub-pixel data block with minimal Ikeda hairline breathing margin
      ctx.fillRect(i * cell + 8, 8, cell - 16, cell - 16);
    } else if (glyphs[i] === '·') {
      ctx.beginPath();
      ctx.arc(cx, cell * 0.5, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (glyphs[i] === '—') {
      ctx.fillRect(i * cell + 14, cell * 0.5 - 3, cell - 28, 6);
    } else if (glyphs[i] === '+') {
      ctx.fillRect(i * cell + 14, cell * 0.5 - 3, cell - 28, 6);
      ctx.fillRect(cx - 3, 14, 6, cell - 28);
    } else if (glyphs[i] === '/') {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(i * cell + 16, cell - 13);
      ctx.lineTo(i * cell + cell - 16, 13);
      ctx.stroke();
      ctx.restore();
    } else if (glyphs[i] !== ' ') {
      ctx.font = '600 46px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(glyphs[i], cx, cy);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * MEDIUM 10 // SLIT-SCAN & TEMPORAL ECHO + SUB-PIXEL ASCII MATRIX
 * Ping-pong FBO temporal echo slit-scan buffer inspired by 16mm optical printing & Ryoji Ikeda,
 * paired with a toggleable sub-pixel typographic glyph atlas (·, +, —, /, 0, 1, █).
 */
export function createSlitScanAsciiMedium(ctx: MediumContext): MediumInstance {
  const { renderer, scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.38);
  const glyphAtlas = createGlyphAtlasTexture();

  // Ping-pong FBO temporal slit-scan echo targets
  const fboW = 512;
  const fboH = Math.max(256, Math.round(512 / maps.aspect));
  const rtOpts: THREE.RenderTargetOptions = {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let rtRead = new THREE.WebGLRenderTarget(fboW, fboH, rtOpts);
  let rtWrite = new THREE.WebGLRenderTarget(fboW, fboH, rtOpts);

  const fboScene = new THREE.Scene();
  const fboCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const echoUniforms = {
    uPrevEcho: { value: rtRead.texture },
    uColorMap: { value: maps.colorTexture },
    uLumMap: { value: maps.luminanceTexture },
    uDepthMap: { value: maps.depthTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uPointerVel: { value: new THREE.Vector2(0, 0) },
  };

  const echoMat = new THREE.ShaderMaterial({
    uniforms: echoUniforms,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPrevEcho;
      uniform sampler2D uColorMap;
      uniform sampler2D uLumMap;
      uniform sampler2D uDepthMap;
      uniform sampler2D uEdgeMap;
      uniform float uTime;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uDrift;
      uniform vec2 uPointer;
      uniform vec2 uPointerVel;

      varying vec2 vUv;

      void main() {
        float speed = 0.35 + uDrift * 1.45;
        float dep = texture2D(uDepthMap, vUv).r;

        // 16mm optical slit-scan temporal phase displacement
        float slitPos = fract(uTime * 0.16 * speed);
        float slitBand = exp(-pow(min(abs(vUv.x - slitPos), 1.0 - abs(vUv.x - slitPos)) * 11.0, 2.0));

        // Horizontal optical slit phase drift modulated by depth & sinusoidal 16mm shutter flutter
        float waveShift = sin(vUv.y * 12.0 + uTime * speed * 2.1) * (0.004 + uDepth * 0.028) * (1.0 - uLucidity * 0.55);
        float cursorPull = exp(-length(vUv - (uPointer * 0.5 + 0.5)) * 5.0) * (uPointerVel.x * 0.35 + 0.015 * uDepth);

        vec2 sampleUv = clamp(vec2(vUv.x + waveShift + cursorPull, vUv.y), 0.001, 0.999);
        vec3 liveCol = texture2D(uColorMap, sampleUv).rgb;
        float liveEdge = texture2D(uEdgeMap, sampleUv).r;

        // Advect previous echo frame slightly outward along slit-scan trail
        vec2 trailOffset = vec2(
          (0.002 + uDrift * 0.0055) * (0.4 + dep * 0.8),
          sin(vUv.x * 16.0 + uTime) * 0.0008
        );
        vec4 prev = texture2D(uPrevEcho, clamp(vUv - trailOffset, 0.001, 0.999));

        // Temporal echo persistence controlled by Memory Mist
        float persistence = mix(0.62, 0.945, uMist);
        // Stronger refresh right under the active optical slit bar so crisp frames imprint into the echo
        float inject = mix(1.0 - persistence, 0.72, slitBand * 0.8 + uLucidity * 0.32);

        vec3 nextCol = mix(prev.rgb * 0.992, liveCol, clamp(inject, 0.06, 0.92));
        float nextEdge = max(prev.a * persistence * 0.96, liveEdge);

        // Subtle Ikeda synchronization flash pulse on the active slit bar
        nextCol += vec3(0.22, 0.24, 0.28) * slitBand * (0.25 + uDepth * 0.45) * (0.4 + liveEdge);

        gl_FragColor = vec4(clamp(nextCol, 0.0, 1.0), clamp(nextEdge, 0.0, 1.0));
      }
    `,
  });

  const quadMesh = new THREE.Mesh(quadGeo, echoMat);
  fboScene.add(quadMesh);

  const stepEcho = (steps = 1) => {
    const prevTarget = renderer.getRenderTarget();
    for (let i = 0; i < steps; i++) {
      echoUniforms.uPrevEcho.value = rtRead.texture;
      renderer.setRenderTarget(rtWrite);
      renderer.render(fboScene, fboCamera);
      const tmp = rtRead;
      rtRead = rtWrite;
      rtWrite = tmp;
    }
    renderer.setRenderTarget(prevTarget);
  };

  const resetSimulation = () => {
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(rtRead);
    renderer.clearColor();
    renderer.setRenderTarget(rtWrite);
    renderer.clearColor();
    renderer.setRenderTarget(prevTarget);
    // Warm up temporal slit-scan trails immediately
    for (let i = 0; i < 22; i++) {
      echoUniforms.uTime.value = i * 0.05;
      stepEcho(1);
    }
  };
  resetSimulation();

  // Final 3D Gallery Display Plane: Sub-Pixel ASCII Glyph Matrix <-> 16mm Optical Slit-Scan
  const displayGeo = new THREE.PlaneGeometry(w, h);
  const displayUniforms = {
    uEchoTex: { value: rtRead.texture },
    uGlyphAtlas: { value: glyphAtlas },
    uEdgeMap: { value: maps.edgeTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uAsciiMode: { value: 1.0 },
    uAspect: { value: maps.aspect },
  };

  const displayMat = new THREE.ShaderMaterial({
    uniforms: displayUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uEchoTex;
      uniform sampler2D uGlyphAtlas;
      uniform sampler2D uEdgeMap;
      uniform float uTime;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uDrift;
      uniform float uAsciiMode;
      uniform float uAspect;

      varying vec2 vUv;

      void main() {
        vec4 echoFull = texture2D(uEchoTex, vUv);
        vec3 rawCol = echoFull.rgb;

        // 16mm optical slit-scan print (when ASCII matrix is toggled off)
        float rawLum = dot(rawCol, vec3(0.2126, 0.7152, 0.0722));
        float scanline16 = 0.92 + 0.08 * sin(vUv.y * 420.0 + uTime * 8.0);
        vec3 slitPrint = mix(vec3(rawLum), rawCol * 1.15, 0.42 + uLucidity * 0.4) * scanline16;

        // Sub-pixel typographical glyph atlas mode (Ryoji Ikeda datamatrix)
        float cols = floor(mix(48.0, 128.0, uLucidity));
        float rows = floor(cols / max(0.5, uAspect));
        vec2 grid = vec2(cols, rows);
        vec2 cellIdx = floor(vUv * grid);
        vec2 cellLocal = fract(vUv * grid);
        vec2 cellCenterUv = (cellIdx + 0.5) / grid;

        vec4 cellEcho = texture2D(uEchoTex, cellCenterUv);
        float cellLum = dot(cellEcho.rgb, vec3(0.2126, 0.7152, 0.0722));
        float cellEdge = cellEcho.a;

        // Map brightness + Sobel edge contrast across the 8 glyphs: [ , ·, —, /, +, 0, 1, █]
        float metric = clamp(cellLum * 0.78 + cellEdge * (0.28 + uDepth * 0.42), 0.0, 0.999);
        float glyphIndex = floor(metric * 8.0);

        // Sub-pixel RGB chromatic micro-offset sampling from the glyph atlas
        float subShift = (0.008 + uMist * 0.032) * (0.4 + cellEdge);
        vec2 baseGlyphUv = vec2((glyphIndex + clamp(cellLocal.x, 0.02, 0.98)) / 8.0, cellLocal.y);
        float gR = texture2D(uGlyphAtlas, vec2((glyphIndex + clamp(cellLocal.x - subShift, 0.02, 0.98)) / 8.0, cellLocal.y)).r;
        float gG = texture2D(uGlyphAtlas, baseGlyphUv).r;
        float gB = texture2D(uGlyphAtlas, vec2((glyphIndex + clamp(cellLocal.x + subShift, 0.02, 0.98)) / 8.0, cellLocal.y)).r;

        vec3 glyphRGB = vec3(gR, gG, gB);
        // Subtle monochrome silver-white Ikeda typography tinted softly by temporal echo photo color
        vec3 inkTint = mix(vec3(0.95, 0.97, 1.0), cellEcho.rgb * 1.35 + 0.25, 0.32 + uLucidity * 0.25);
        vec3 asciiCol = glyphRGB * inkTint * (0.35 + metric * 0.95);

        // Faint underlying 16mm temporal echo ghost beneath the crisp glyph matrix
        asciiCol += slitPrint * (0.14 + uMist * 0.22);

        // Ryoji Ikeda vertical micro-barcode telemetry rule along left/right 1.8% strips
        float sideRail = step(vUv.x, 0.018) + step(0.982, vUv.x);
        float tickBar = step(0.62, fract(vUv.y * 42.0 + uTime * (0.3 + uDrift)));
        vec3 finalCol = mix(slitPrint, asciiCol, uAsciiMode);
        finalCol = mix(finalCol, vec3(0.85) * tickBar, clamp(sideRail, 0.0, 1.0) * 0.55);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const displayMesh = new THREE.Mesh(displayGeo, displayMat);
  root.add(displayMesh);

  // Subtle 3D translucent echo frames trailing slightly behind the cinema plate when orbiting
  const trailCount = 4;
  const trailBasePlane = new THREE.PlaneGeometry(w, h);
  for (let i = 1; i <= trailCount; i++) {
    const z = -i * 0.12;
    const frameGeo = new THREE.EdgesGeometry(trailBasePlane);
    const frame = new THREE.LineSegments(
      frameGeo,
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.24 / i,
        depthWrite: false,
      })
    );
    frame.position.z = z;
    root.add(frame);
  }
  trailBasePlane.dispose();

  const brackets = createCornerBrackets(w + 0.24, h + 0.24, 0.54, 0.13, 0xffffff, 0.36);
  brackets.position.z = -0.2;
  root.add(brackets);

  return {
    update: (_dt, elapsed, params, pointer, pointerVel) => {
      echoUniforms.uTime.value = elapsed;
      echoUniforms.uLucidity.value = params.lucidity;
      echoUniforms.uDepth.value = params.depth;
      echoUniforms.uMist.value = params.mist;
      echoUniforms.uDrift.value = params.drift;
      echoUniforms.uPointer.value.copy(pointer);
      echoUniforms.uPointerVel.value.copy(pointerVel);

      stepEcho(1);

      displayUniforms.uEchoTex.value = rtRead.texture;
      displayUniforms.uTime.value = elapsed;
      displayUniforms.uLucidity.value = params.lucidity;
      displayUniforms.uDepth.value = params.depth;
      displayUniforms.uMist.value = params.mist;
      displayUniforms.uDrift.value = params.drift;
      displayUniforms.uAsciiMode.value = params.asciiMode ? 1.0 : 0.0;

      root.rotation.y = pointer.x * 0.09;
      root.rotation.x = -pointer.y * 0.05;
    },
    resetSimulation,
    dispose: () => {
      scene.remove(root);
      rtRead.dispose();
      rtWrite.dispose();
      glyphAtlas.dispose();
      quadGeo.dispose();
      echoMat.dispose();
      disposeObject3D(root, sharedTextures);
    },
  };
}
