import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';
import { FULLSCREEN_VERT, NOISE_GLSL } from '../shaders/common';

/**
 * MEDIUM 08 // CURL-NOISE VECTOR RIBBONS (KINETIC INK CALLIGRAPHY)
 * 9,216 GPU-advected multi-segment 3D ribbons (64,512 line segments) stored in a
 * ping-pong GPGPU state FBO and steered by a 3D Simplex Curl-Noise vector field.
 * Sobel image edge contrast attracts ribbons tightly along subject contours while
 * outer trails unravel into billowing smoky ink calligraphy.
 */
export function createCurlRibbonsMedium(ctx: MediumContext): MediumInstance {
  const { renderer, scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.42);

  // 128 x 72 = 9,216 continuous ribbons (>8,000+), each with 8 trail vertices (7 segments)
  const RIBBON_COLS = 128;
  const RIBBON_ROWS = 72;
  const TRAIL_LEN = 8;
  const NUM_RIBBONS = RIBBON_COLS * RIBBON_ROWS; // 9,216
  const FBO_W = RIBBON_COLS * TRAIL_LEN; // 1024
  const FBO_H = RIBBON_ROWS; // 72

  const supportsFloat =
    renderer.capabilities.isWebGL2 && Boolean(renderer.extensions.get('EXT_color_buffer_float'));
  const supportsHalfFloat =
    renderer.capabilities.isWebGL2 &&
    Boolean(renderer.extensions.get('EXT_color_buffer_half_float'));
  const fboType = supportsFloat
    ? THREE.FloatType
    : supportsHalfFloat
      ? THREE.HalfFloatType
      : THREE.HalfFloatType;

  const rtOpts: THREE.RenderTargetOptions = {
    type: fboType,
    format: THREE.RGBAFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  };

  let rtRead = new THREE.WebGLRenderTarget(FBO_W, FBO_H, rtOpts);
  let rtWrite = new THREE.WebGLRenderTarget(FBO_W, FBO_H, rtOpts);

  // Pre-seed ribbon spawn anchors weighted strongly toward Sobel edge features & subject depth
  const spawnAnchors = new Float32Array(NUM_RIBBONS * 4);
  const { width: mw, height: mh, edges, luminance, depth } = maps.raw;
  for (let i = 0; i < NUM_RIBBONS; i++) {
    let bestU = Math.random();
    let bestV = Math.random();
    let bestScore = -1;
    // Rejection-importance sampling: 6 candidates, pick strongest edge/subject weight for 78% of ribbons
    const isContourRibbon = i < NUM_RIBBONS * 0.78;
    const tries = isContourRibbon ? 7 : 2;
    for (let t = 0; t < tries; t++) {
      const u = 0.03 + Math.random() * 0.94;
      const v = 0.03 + Math.random() * 0.94;
      const px = Math.min(mw - 1, Math.floor(u * mw));
      const py = Math.min(mh - 1, Math.floor((1 - v) * mh));
      const idx = py * mw + px;
      const score = isContourRibbon
        ? edges[idx] * 2.4 + depth[idx] * 0.55 + Math.random() * 0.15
        : luminance[idx] * 0.6 + Math.random() * 0.6;
      if (score > bestScore) {
        bestScore = score;
        bestU = u;
        bestV = v;
      }
    }
    spawnAnchors[i * 4 + 0] = (bestU - 0.5) * w;
    spawnAnchors[i * 4 + 1] = (bestV - 0.5) * h;
    spawnAnchors[i * 4 + 2] = (depth[Math.min(mh - 1, Math.floor((1 - bestV) * mh)) * mw + Math.min(mw - 1, Math.floor(bestU * mw))] - 0.45) * 0.5;
    spawnAnchors[i * 4 + 3] = Math.random(); // initial staggered life
  }

  // Pack spawn anchors into a DataTexture (RIBBON_COLS x RIBBON_ROWS)
  const spawnTex = new THREE.DataTexture(
    spawnAnchors,
    RIBBON_COLS,
    RIBBON_ROWS,
    THREE.RGBAFormat,
    THREE.FloatType
  );
  spawnTex.minFilter = THREE.NearestFilter;
  spawnTex.magFilter = THREE.NearestFilter;
  spawnTex.needsUpdate = true;

  // Offscreen FBO simulation scene
  const fboScene = new THREE.Scene();
  const fboCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  const initMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpawnTex: { value: spawnTex },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSpawnTex;
      varying vec2 vUv;
      void main() {
        float colF = floor(vUv.x * ${FBO_W.toFixed(1)});
        float ribbonCol = floor(colF / ${TRAIL_LEN.toFixed(1)});
        vec2 anchorUv = vec2((ribbonCol + 0.5) / ${RIBBON_COLS.toFixed(1)}, vUv.y);
        vec4 anchor = texture2D(uSpawnTex, anchorUv);
        gl_FragColor = anchor;
      }
    `,
  });

  const simUniforms = {
    uPrevTex: { value: rtRead.texture },
    uSpawnTex: { value: spawnTex },
    uEdgeMap: { value: maps.edgeTexture },
    uDepthMap: { value: maps.depthTexture },
    uLumMap: { value: maps.luminanceTexture },
    uPlaneSize: { value: new THREE.Vector2(w, h) },
    uTime: { value: 0 },
    uDt: { value: 0.016 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uPointerVel: { value: new THREE.Vector2(0, 0) },
  };

  const simMat = new THREE.ShaderMaterial({
    uniforms: simUniforms,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform sampler2D uPrevTex;
      uniform sampler2D uSpawnTex;
      uniform sampler2D uEdgeMap;
      uniform sampler2D uDepthMap;
      uniform sampler2D uLumMap;
      uniform vec2 uPlaneSize;
      uniform float uTime;
      uniform float uDt;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uDrift;
      uniform vec2 uPointer;
      uniform vec2 uPointerVel;

      varying vec2 vUv;

      void main() {
        float texX = floor(vUv.x * ${FBO_W.toFixed(1)});
        float segIdx = mod(texX, ${TRAIL_LEN.toFixed(1)});
        float ribbonCol = floor(texX / ${TRAIL_LEN.toFixed(1)});
        float headU = (ribbonCol * ${TRAIL_LEN.toFixed(1)} + 0.5) / ${FBO_W.toFixed(1)};
        vec2 anchorUv = vec2((ribbonCol + 0.5) / ${RIBBON_COLS.toFixed(1)}, vUv.y);

        vec4 headState = texture2D(uPrevTex, vec2(headU, vUv.y));
        vec4 anchor = texture2D(uSpawnTex, anchorUv);

        // Respawn threshold check
        float lifeDecay = uDt * (0.28 + uDrift * 0.52) * (0.65 + (1.0 - uMist) * 0.7);
        bool willRespawn = headState.w - lifeDecay <= 0.0 ||
                           abs(headState.x) > uPlaneSize.x * 0.85 ||
                           abs(headState.y) > uPlaneSize.y * 0.85;

        if (segIdx < 0.5) {
          // HEAD SEGMENT: advect through 3D Simplex Curl-Noise + Sobel edge attraction
          if (willRespawn) {
            float jx = (hash12(anchorUv * 91.7 + fract(uTime)) - 0.5) * 0.04;
            float jy = (hash12(anchorUv * 47.3 + fract(uTime * 1.3)) - 0.5) * 0.04;
            gl_FragColor = vec4(anchor.x + jx, anchor.y + jy, anchor.z, 0.75 + 0.25 * hash12(anchorUv * 123.1 + uTime));
            return;
          }

          vec3 pos = headState.xyz;
          vec2 imgUv = pos.xy / uPlaneSize + 0.5;
          bool inBounds = imgUv.x > 0.01 && imgUv.x < 0.99 && imgUv.y > 0.01 && imgUv.y < 0.99;

          vec4 edgeSample = inBounds ? texture2D(uEdgeMap, imgUv) : vec4(0.0, 0.5, 0.5, 0.0);
          float edgeMag = edgeSample.r;
          vec2 grad = (edgeSample.gb - 0.5) * 2.0; // Sobel gradient (gx, gy)
          float gradLen = length(grad);
          vec2 tangent = gradLen > 0.02 ? vec2(-grad.y, grad.x) / gradLen : vec2(0.0);

          float dep = inBounds ? texture2D(uDepthMap, imgUv).r : 0.2;

          // 3D Simplex Curl-Noise vector field
          float curlFreq = 0.85 + uDepth * 1.35;
          vec3 curl = curlNoise(pos * curlFreq + vec3(0.0, 0.0, uTime * (0.12 + uDrift * 0.25)));

          // Contour ribbons lock gracefully onto subject edge tangents & pull gently toward their anchor contour;
          // Outer ribbons unravel into free-flowing smoky ink calligraphy!
          float edgeLock = smoothstep(0.08, 0.45, edgeMag) * (0.35 + uLucidity * 0.65);
          vec3 contourFlow = vec3(tangent * (0.65 + edgeMag * 0.85), (dep - 0.45) * uDepth * 0.4 - pos.z * 0.5);
          vec3 anchorPull = vec3((anchor.xy - pos.xy) * (0.35 * uLucidity), ((dep - 0.42) * (0.3 + uDepth * 0.8) - pos.z) * 1.4);

          vec3 vel = mix(curl * (0.75 + uDepth * 0.65), contourFlow + curl * 0.22, edgeLock) + anchorPull * edgeLock;

          // Cursor calligraphic brush sweep vortex
          vec2 cursorWorld = uPointer * (uPlaneSize * 0.55);
          vec2 dCursor = pos.xy - cursorWorld;
          float cDist = length(dCursor);
          float cMask = exp(-cDist * cDist * 4.5);
          vec2 cSwirl = cDist > 0.001 ? vec2(-dCursor.y, dCursor.x) / cDist : vec2(0.0);
          vel.xy += (cSwirl * 0.85 + uPointerVel * 9.0) * cMask;
          vel.z += cMask * 0.45;

          float speed = (0.28 + uDrift * 0.95) * uDt;
          vec3 nextPos = pos + vel * speed;
          gl_FragColor = vec4(nextPos, headState.w - lifeDecay);
        } else {
          // TAIL SEGMENTS: follow previous segment down the ribbon; snap to head on respawn
          if (willRespawn) {
            gl_FragColor = vec4(anchor.xyz, 0.9);
          } else {
            float prevU = (texX - 1.0 + 0.5) / ${FBO_W.toFixed(1)};
            vec4 prevSeg = texture2D(uPrevTex, vec2(prevU, vUv.y));
            gl_FragColor = prevSeg;
          }
        }
      }
    `,
  });

  const quadMesh = new THREE.Mesh(quadGeo, initMat);
  fboScene.add(quadMesh);

  const stepAdvection = (dt: number) => {
    const prevTarget = renderer.getRenderTarget();
    quadMesh.material = simMat;
    simUniforms.uPrevTex.value = rtRead.texture;
    simUniforms.uDt.value = dt;
    renderer.setRenderTarget(rtWrite);
    renderer.render(fboScene, fboCamera);
    const tmp = rtRead;
    rtRead = rtWrite;
    rtWrite = tmp;
    renderer.setRenderTarget(prevTarget);
  };

  const resetSimulation = () => {
    const prevTarget = renderer.getRenderTarget();
    quadMesh.material = initMat;
    renderer.setRenderTarget(rtRead);
    renderer.render(fboScene, fboCamera);
    renderer.setRenderTarget(rtWrite);
    renderer.render(fboScene, fboCamera);
    renderer.setRenderTarget(prevTarget);
    // Pre-advect so lush calligraphic ribbons already weave around the silhouette on frame 1
    for (let i = 0; i < 18; i++) {
      simUniforms.uTime.value = i * 0.03;
      stepAdvection(0.022);
    }
  };

  resetSimulation();

  // Build ONE LineSegments geometry containing 9,216 ribbons x 7 segments = 64,512 line segments!
  const segsPerRibbon = TRAIL_LEN - 1;
  const totalVerts = NUM_RIBBONS * segsPerRibbon * 2;
  const dummyPos = new Float32Array(totalVerts * 3);
  const stateUvs = new Float32Array(totalVerts * 2);
  const trailMeta = new Float32Array(totalVerts * 2); // x: normalized position along ribbon (0=head..1=tail), y: ribbon seed

  let ptr = 0;
  for (let row = 0; row < RIBBON_ROWS; row++) {
    const v = (row + 0.5) / RIBBON_ROWS;
    for (let col = 0; col < RIBBON_COLS; col++) {
      const seed = ((row * RIBBON_COLS + col) * 0.6180339887) % 1;
      for (let s = 0; s < segsPerRibbon; s++) {
        const u0 = (col * TRAIL_LEN + s + 0.5) / FBO_W;
        const u1 = (col * TRAIL_LEN + s + 1 + 0.5) / FBO_W;
        const t0 = s / segsPerRibbon;
        const t1 = (s + 1) / segsPerRibbon;

        // Vertex A
        stateUvs[ptr * 2 + 0] = u0;
        stateUvs[ptr * 2 + 1] = v;
        trailMeta[ptr * 2 + 0] = t0;
        trailMeta[ptr * 2 + 1] = seed;
        ptr++;

        // Vertex B
        stateUvs[ptr * 2 + 0] = u1;
        stateUvs[ptr * 2 + 1] = v;
        trailMeta[ptr * 2 + 0] = t1;
        trailMeta[ptr * 2 + 1] = seed;
        ptr++;
      }
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
  ribbonGeo.setAttribute('aStateUv', new THREE.BufferAttribute(stateUvs, 2));
  ribbonGeo.setAttribute('aTrailMeta', new THREE.BufferAttribute(trailMeta, 2));
  ribbonGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 6.0);

  const ribbonUniforms = {
    uStateTex: { value: rtRead.texture },
    uColorMap: { value: maps.colorTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uLumMap: { value: maps.luminanceTexture },
    uPlaneSize: { value: new THREE.Vector2(w, h) },
    uLucidity: { value: 0.65 },
    uMist: { value: 0.48 },
  };

  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: ribbonUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aStateUv;
      attribute vec2 aTrailMeta;

      uniform sampler2D uStateTex;
      uniform vec2 uPlaneSize;

      varying vec2 vImgUv;
      varying float vTrailT;
      varying float vLife;
      varying float vSeed;

      void main() {
        vec4 st = texture2D(uStateTex, aStateUv);
        vec3 pos = st.xyz;
        vLife = st.w;
        vTrailT = aTrailMeta.x;
        vSeed = aTrailMeta.y;
        vImgUv = clamp(pos.xy / uPlaneSize + 0.5, 0.0, 1.0);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColorMap;
      uniform sampler2D uEdgeMap;
      uniform sampler2D uLumMap;
      uniform float uLucidity;
      uniform float uMist;

      varying vec2 vImgUv;
      varying float vTrailT;
      varying float vLife;
      varying float vSeed;

      void main() {
        vec3 srcCol = texture2D(uColorMap, vImgUv).rgb;
        float edge = texture2D(uEdgeMap, vImgUv).r;
        float lum = texture2D(uLumMap, vImgUv).r;

        // Taper smoothly from crisp ink calligraphic tip to smoky dissolving tail
        float taper = pow(1.0 - vTrailT, 1.15);
        float lifeEnv = smoothstep(0.0, 0.18, vLife) * smoothstep(1.0, 0.82, vLife);

        // Ink silver-ivory on contour locks, warm amber-smoke on unraveling curl trails
        vec3 inkWhite = vec3(0.98, 0.99, 1.0);
        vec3 smokeGold = vec3(0.86, 0.74, 0.56);
        vec3 baseTint = mix(smokeGold, inkWhite, clamp(edge * 1.5 + 0.38, 0.0, 1.0));
        vec3 col = mix(baseTint, srcCol * 1.48 + 0.24, uLucidity * 0.52);

        float alpha = taper * lifeEnv * (0.24 + edge * 0.56 + lum * 0.28) * (0.68 + uMist * 0.78);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });

  const ribbons = new THREE.LineSegments(ribbonGeo, ribbonMat);
  ribbons.frustumCulled = false;
  root.add(ribbons);

  // Subtle translucent photographic ghost plate behind the calligraphy (scales with lucidity)
  const ghostGeo = new THREE.PlaneGeometry(w, h);
  const ghostUniforms = {
    uColorMap: { value: maps.colorTexture },
    uLucidity: { value: 0.65 },
  };
  const ghostMat = new THREE.ShaderMaterial({
    uniforms: ghostUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColorMap;
      uniform float uLucidity;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(uColorMap, vUv).rgb;
        float vig = smoothstep(0.92, 0.2, length((vUv - 0.5) * 1.75));
        gl_FragColor = vec4(c * 0.35, vig * uLucidity * 0.24);
      }
    `,
  });
  const ghostPlane = new THREE.Mesh(ghostGeo, ghostMat);
  ghostPlane.position.z = -0.22;
  root.add(ghostPlane);

  const brackets = createCornerBrackets(w + 0.28, h + 0.28, 0.85, 0.13, 0xffffff, 0.28);
  root.add(brackets);

  return {
    update: (dt, elapsed, params, pointer, pointerVel) => {
      simUniforms.uTime.value = elapsed;
      simUniforms.uLucidity.value = params.lucidity;
      simUniforms.uDepth.value = params.depth;
      simUniforms.uMist.value = params.mist;
      simUniforms.uDrift.value = params.drift;
      simUniforms.uPointer.value.copy(pointer);
      simUniforms.uPointerVel.value.copy(pointerVel);

      stepAdvection(Math.min(0.033, Math.max(0.008, dt)));

      ribbonUniforms.uStateTex.value = rtRead.texture;
      ribbonUniforms.uLucidity.value = params.lucidity;
      ribbonUniforms.uMist.value = params.mist;
      ghostUniforms.uLucidity.value = params.lucidity;

      root.rotation.y = Math.sin(elapsed * 0.18 * (0.4 + params.drift)) * 0.08 + pointer.x * 0.09;
      root.rotation.x = -pointer.y * 0.05;
    },
    resetSimulation,
    dispose: () => {
      scene.remove(root);
      rtRead.dispose();
      rtWrite.dispose();
      spawnTex.dispose();
      quadGeo.dispose();
      initMat.dispose();
      simMat.dispose();
      disposeObject3D(root, sharedTextures);
    },
  };
}
