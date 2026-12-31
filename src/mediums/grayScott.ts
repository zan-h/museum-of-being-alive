import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';
import { FULLSCREEN_VERT, NOISE_GLSL } from '../shaders/common';

/**
 * MEDIUM 07 // GRAY-SCOTT REACTION-DIFFUSION (ORGANIC BIOLOGICAL GROWTH)
 * Ping-pong FBO GPU reaction-diffusion PDE (uFeed, uKill, uDiffusionA, uDiffusionB)
 * spatially modulated by the specimen's luminance & Sobel edges so coral-like
 * cellular labyrinths grow, pulse, and emboss organically along the subject silhouette.
 */
export function createGrayScottMedium(ctx: MediumContext): MediumInstance {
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

  // Simulation resolution preserves image aspect cleanly up to 384px for lush visible coral scales
  const maxSim = 384;
  const simW = maps.aspect >= 1 ? maxSim : Math.max(192, Math.round(maxSim * maps.aspect));
  const simH = maps.aspect >= 1 ? Math.max(192, Math.round(maxSim / maps.aspect)) : maxSim;

  const supportsHalfFloat =
    renderer.capabilities.isWebGL2 &&
    Boolean(
      renderer.extensions.get('EXT_color_buffer_float') ||
        renderer.extensions.get('EXT_color_buffer_half_float')
    );

  const rtOpts: THREE.RenderTargetOptions = {
    type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  };

  let rtRead = new THREE.WebGLRenderTarget(simW, simH, rtOpts);
  let rtWrite = new THREE.WebGLRenderTarget(simW, simH, rtOpts);

  // Offscreen FBO scene + ortho camera
  const fboScene = new THREE.Scene();
  const fboCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  // Seed shader: initializes chemical A=1.0, seeds organic chemical B spores along silhouette edges & center
  const seedMat = new THREE.ShaderMaterial({
    uniforms: {
      uLumMap: { value: maps.luminanceTexture },
      uEdgeMap: { value: maps.edgeTexture },
      uDepthMap: { value: maps.depthTexture },
      uSeedOffset: { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform sampler2D uLumMap;
      uniform sampler2D uEdgeMap;
      uniform sampler2D uDepthMap;
      uniform float uSeedOffset;
      varying vec2 vUv;

      void main() {
        float lum = texture2D(uLumMap, vUv).r;
        float edge = texture2D(uEdgeMap, vUv).r;
        float dep = texture2D(uDepthMap, vUv).r;

        float n = fbm2(vUv * 18.0 + uSeedOffset);
        float spots = smoothstep(0.66, 0.78, n);
        float edgeSpore = smoothstep(0.18, 0.45, edge) * step(0.45, hash12(floor(vUv * 64.0) + uSeedOffset));
        float b = clamp(edgeSpore * 0.92 + spots * smoothstep(0.25, 0.85, dep) * 0.72 + step(0.94, hash12(vUv * 120.0 + uSeedOffset)) * (1.0 - lum), 0.0, 1.0);
        float a = 1.0 - b * 0.55;
        gl_FragColor = vec4(a, b, 0.0, 1.0);
      }
    `,
  });

  // Gray-Scott PDE simulation shader with explicit canonical uniforms
  const simUniforms = {
    uPrevState: { value: rtRead.texture },
    uLumMap: { value: maps.luminanceTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uDepthMap: { value: maps.depthTexture },
    uTexelSize: { value: new THREE.Vector2(1 / simW, 1 / simH) },
    uFeed: { value: 0.037 },
    uKill: { value: 0.060 },
    uDiffusionA: { value: 1.0 },
    uDiffusionB: { value: 0.5 },
    uDelta: { value: 1.0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uTime: { value: 0 },
    uBrushUv: { value: new THREE.Vector2(-10, -10) },
    uBrushStrength: { value: 0 },
  };

  const simMat = new THREE.ShaderMaterial({
    uniforms: simUniforms,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPrevState;
      uniform sampler2D uLumMap;
      uniform sampler2D uEdgeMap;
      uniform sampler2D uDepthMap;
      uniform vec2 uTexelSize;
      uniform float uFeed;
      uniform float uKill;
      uniform float uDiffusionA;
      uniform float uDiffusionB;
      uniform float uDelta;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uTime;
      uniform vec2 uBrushUv;
      uniform float uBrushStrength;

      varying vec2 vUv;

      void main() {
        vec2 ab = texture2D(uPrevState, vUv).rg;
        float a = ab.r;
        float b = ab.g;

        // 9-point isotropic Laplacian stencil
        vec2 dx = vec2(uTexelSize.x, 0.0);
        vec2 dy = vec2(0.0, uTexelSize.y);

        vec2 lap = -ab;
        lap += 0.20 * texture2D(uPrevState, vUv + dx).rg;
        lap += 0.20 * texture2D(uPrevState, vUv - dx).rg;
        lap += 0.20 * texture2D(uPrevState, vUv + dy).rg;
        lap += 0.20 * texture2D(uPrevState, vUv - dy).rg;
        lap += 0.05 * texture2D(uPrevState, vUv + dx + dy).rg;
        lap += 0.05 * texture2D(uPrevState, vUv - dx + dy).rg;
        lap += 0.05 * texture2D(uPrevState, vUv + dx - dy).rg;
        lap += 0.05 * texture2D(uPrevState, vUv - dx - dy).rg;

        // Modulate local uFeed and uKill smoothly by photo luminance, depth & Sobel edges
        float lum = texture2D(uLumMap, vUv).r;
        float edge = texture2D(uEdgeMap, vUv).r;
        float dep = texture2D(uDepthMap, vUv).r;

        float modContrast = 0.55 + uDepth * 0.75;
        // Coral / fingerprint labyrinth regime along silhouette, delicate pulsing spores outside
        float localFeed = uFeed + (lum - 0.5) * 0.018 * modContrast + edge * 0.012;
        float localKill = uKill + (0.5 - dep) * 0.0045 * modContrast - edge * 0.0025;
        localFeed = clamp(localFeed, 0.022, 0.062);
        localKill = clamp(localKill, 0.053, 0.066);

        float abb = a * b * b;
        float nextA = a + (uDiffusionA * lap.r - abb + localFeed * (1.0 - a)) * uDelta;
        float nextB = b + (uDiffusionB * lap.g + abb - (localKill + localFeed) * b) * uDelta;

        // Gentle continuous organic seeding along subject silhouette edges so coral stays alive
        float pulse = 0.5 + 0.5 * sin(uTime * 1.1 + vUv.x * 9.0 + vUv.y * 7.0);
        if (edge > 0.26 && nextB < 0.14) {
          nextB += edge * 0.014 * uLucidity * pulse;
        }

        // Interactive cursor chemical B spore inoculation
        float brushDist = length(vUv - uBrushUv);
        float brushMask = smoothstep(0.055, 0.0, brushDist) * uBrushStrength;
        nextB = max(nextB, brushMask * 0.85);

        gl_FragColor = vec4(clamp(nextA, 0.0, 1.0), clamp(nextB, 0.0, 1.0), 0.0, 1.0);
      }
    `,
  });

  const quadMesh = new THREE.Mesh(quadGeo, seedMat);
  fboScene.add(quadMesh);

  const stepSimulation = (iterations: number) => {
    const prevTarget = renderer.getRenderTarget();
    quadMesh.material = simMat;
    for (let i = 0; i < iterations; i++) {
      simUniforms.uPrevState.value = rtRead.texture;
      renderer.setRenderTarget(rtWrite);
      renderer.render(fboScene, fboCamera);
      const tmp = rtRead;
      rtRead = rtWrite;
      rtWrite = tmp;
    }
    renderer.setRenderTarget(prevTarget);
  };

  let seedCounter = 1;
  const resetSimulation = () => {
    const prevTarget = renderer.getRenderTarget();
    seedMat.uniforms.uSeedOffset.value = seedCounter++ * 13.7;
    quadMesh.material = seedMat;
    renderer.setRenderTarget(rtRead);
    renderer.render(fboScene, fboCamera);
    renderer.setRenderTarget(rtWrite);
    renderer.render(fboScene, fboCamera);
    renderer.setRenderTarget(prevTarget);
    // Pre-warm lush organic coral growth immediately so Frame 1 looks alive
    stepSimulation(130);
  };

  resetSimulation();

  // 3D sculptural display mesh showing embossed living reaction-diffusion coral growth
  const displayGeo = new THREE.PlaneGeometry(w, h, 140, Math.max(96, Math.round(140 / maps.aspect)));
  const displayUniforms = {
    uSimTex: { value: rtRead.texture },
    uColorMap: { value: maps.colorTexture },
    uLumMap: { value: maps.luminanceTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uDepthMap: { value: maps.depthTexture },
    uTexelSize: { value: new THREE.Vector2(1 / simW, 1 / simH) },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uTime: { value: 0 },
  };

  const displayMat = new THREE.ShaderMaterial({
    uniforms: displayUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform sampler2D uSimTex;
      uniform sampler2D uDepthMap;
      uniform float uDepth;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vChemB;

      void main() {
        vUv = uv;
        float b = texture2D(uSimTex, uv).g;
        float d = texture2D(uDepthMap, uv).r;
        vChemB = b;

        vec3 pos = position;
        float border = smoothstep(0.0, 0.05, uv.x) * smoothstep(0.0, 0.05, 1.0 - uv.x)
                     * smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.05, 1.0 - uv.y);
        pos.z += ((d - 0.35) * 0.28 + b * 0.24) * (0.25 + uDepth * 0.95) * border;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSimTex;
      uniform sampler2D uColorMap;
      uniform sampler2D uLumMap;
      uniform sampler2D uEdgeMap;
      uniform vec2 uTexelSize;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vChemB;

      void main() {
        vec2 ab = texture2D(uSimTex, vUv).rg;
        float b = ab.g;

        // Compute organic cellular micro-relief normal from B concentration gradient
        float bL = texture2D(uSimTex, vUv - vec2(uTexelSize.x, 0.0)).g;
        float bR = texture2D(uSimTex, vUv + vec2(uTexelSize.x, 0.0)).g;
        float bD = texture2D(uSimTex, vUv - vec2(0.0, uTexelSize.y)).g;
        float bU = texture2D(uSimTex, vUv + vec2(0.0, uTexelSize.y)).g;

        float bumpScale = 6.5 + uDepth * 16.0;
        vec3 N = normalize(vec3((bL - bR) * bumpScale, (bD - bU) * bumpScale, 1.0));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L1 = normalize(vec3(0.55, 0.72, 0.9));
        vec3 L2 = normalize(vec3(-0.7, -0.35, 0.6));

        float diff = max(dot(N, L1), 0.0);
        float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), 28.0);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        float fill = max(dot(N, L2), 0.0);

        vec3 srcCol = texture2D(uColorMap, vUv).rgb;
        float lum = texture2D(uLumMap, vUv).r;
        float edge = texture2D(uEdgeMap, vUv).r;

        // Organic bone-ivory / silver-coral ridge vs deep obsidian crevice palette
        float ridge = smoothstep(0.11, 0.42, b);
        float membrane = smoothstep(0.06, 0.19, b) * (1.0 - smoothstep(0.19, 0.34, b));

        vec3 creviceCol = mix(vec3(0.025, 0.028, 0.036), srcCol * 0.32, uLucidity * 0.85);
        vec3 coralCol = mix(vec3(0.86, 0.85, 0.82), mix(vec3(0.95, 0.92, 0.86), srcCol * 1.35 + 0.16, 0.65), uLucidity);

        vec3 col = mix(creviceCol, coralCol, ridge);
        col *= (0.28 + diff * 0.92 + fill * 0.25);

        // Bioluminescent subtle silver-amber cellular membrane glow
        vec3 bioTint = mix(vec3(0.76, 0.88, 0.95), vec3(1.0, 0.86, 0.64), lum);
        col += bioTint * membrane * (0.45 + uMist * 1.15);
        col += vec3(0.95, 0.97, 1.0) * spec * (0.28 + ridge * 0.45);
        col += bioTint * rim * (0.18 + uMist * 0.5);

        // Preserve delicate photographic silhouette recognizability
        col = mix(col, srcCol * (0.55 + ridge * 0.65), uLucidity * 0.26);
        col += vec3(0.9, 0.92, 0.95) * edge * 0.14 * uLucidity;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const displayMesh = new THREE.Mesh(displayGeo, displayMat);
  root.add(displayMesh);

  const brackets = createCornerBrackets(w + 0.22, h + 0.22, 0.28, 0.13, 0xffffff, 0.34);
  root.add(brackets);

  const raycaster = new THREE.Raycaster();
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPoint = new THREE.Vector3();

  return {
    update: (_dt, elapsed, params, pointer, pointerVel, camera) => {
      simUniforms.uTime.value = elapsed;
      simUniforms.uLucidity.value = params.lucidity;
      simUniforms.uDepth.value = params.depth;
      simUniforms.uFeed.value = 0.034 + params.depth * 0.014;
      simUniforms.uKill.value = 0.0615 - params.mist * 0.0035;

      // Map cursor ray to plane UV for live organic chemical B inoculation
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(hitPlane, hitPoint)) {
        const u = hitPoint.x / w + 0.5;
        const v = hitPoint.y / h + 0.5;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
          simUniforms.uBrushUv.value.set(u, v);
          simUniforms.uBrushStrength.value = Math.min(1.0, 0.25 + pointerVel.length() * 6.0);
        } else {
          simUniforms.uBrushStrength.value = 0;
        }
      }

      const steps = Math.max(1, Math.round(2 + params.drift * 10));
      stepSimulation(steps);

      displayUniforms.uSimTex.value = rtRead.texture;
      displayUniforms.uLucidity.value = params.lucidity;
      displayUniforms.uDepth.value = params.depth;
      displayUniforms.uMist.value = params.mist;
      displayUniforms.uTime.value = elapsed;

      root.rotation.y = pointer.x * 0.08;
      root.rotation.x = -pointer.y * 0.05;
    },
    resetSimulation,
    dispose: () => {
      scene.remove(root);
      rtRead.dispose();
      rtWrite.dispose();
      quadGeo.dispose();
      seedMat.dispose();
      simMat.dispose();
      disposeObject3D(root, sharedTextures);
    },
  };
}
