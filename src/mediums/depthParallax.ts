import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';

/**
 * MEDIUM 03 // 2.5D DEPTH-MAP PARALLAX DIORAMA
 * High-subdivision depth-displaced plane popping out with window-like 2.5D parallax
 * inside a floating, glowing translucent gallery plate with optical depth haze.
 */
export function createDepthParallaxMedium(ctx: MediumContext): MediumInstance {
  const { scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.38);

  // 1. High-Subdivision Depth-Displaced Relief Plane
  const segX = 220;
  const segY = Math.max(120, Math.round(220 / maps.aspect));
  const dioramaGeo = new THREE.PlaneGeometry(w, h, segX, segY);

  const dioramaUniforms = {
    uColorMap: { value: maps.colorTexture },
    uDepthMap: { value: maps.depthTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  const dioramaMat = new THREE.ShaderMaterial({
    uniforms: dioramaUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform sampler2D uDepthMap;
      uniform float uTime;
      uniform float uDepth;
      uniform float uDrift;

      varying vec2 vUv;
      varying float vDepth;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        float d = texture2D(uDepthMap, uv).r;
        vDepth = d;

        // Smoothly pin outer 4% border flush with the floating gallery glass plate
        float pinX = smoothstep(0.0, 0.045, uv.x) * smoothstep(0.0, 0.045, 1.0 - uv.x);
        float pinY = smoothstep(0.0, 0.045, uv.y) * smoothstep(0.0, 0.045, 1.0 - uv.y);
        float borderPin = pinX * pinY;

        float amp = (0.08 + uDepth * 0.82) * borderPin;
        float breathe = sin(uTime * (0.5 + uDrift * 1.1)) * 0.025 * d * borderPin;

        // Estimate lighting normal from depth gradient
        float e = 0.006;
        float dL = texture2D(uDepthMap, uv - vec2(e, 0.0)).r;
        float dR = texture2D(uDepthMap, uv + vec2(e, 0.0)).r;
        float dD = texture2D(uDepthMap, uv - vec2(0.0, e)).r;
        float dU = texture2D(uDepthMap, uv + vec2(0.0, e)).r;
        vec3 n = normalize(vec3((dL - dR) * amp * 10.0, (dD - dU) * amp * 10.0, 1.0));
        vNormal = normalize(normalMatrix * n);

        vec3 pos = position;
        pos.z += (d - 0.18) * amp + breathe;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColorMap;
      uniform sampler2D uDepthMap;
      uniform sampler2D uEdgeMap;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform vec2 uPointer;

      varying vec2 vUv;
      varying float vDepth;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        // Subtle optical depth-of-field softening for distant background layers
        float focusDepth = 0.72 + uPointer.y * 0.15;
        float coc = abs(vDepth - focusDepth) * mix(0.018, 0.0025, uLucidity);

        vec3 col = texture2D(uColorMap, vUv).rgb;
        if (coc > 0.001) {
          vec3 b = col * 0.4;
          b += texture2D(uColorMap, clamp(vUv + vec2(coc, 0.0), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(uColorMap, clamp(vUv - vec2(coc, 0.0), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(uColorMap, clamp(vUv + vec2(0.0, coc), 0.001, 0.999)).rgb * 0.15;
          b += texture2D(uColorMap, clamp(vUv - vec2(0.0, coc), 0.001, 0.999)).rgb * 0.15;
          col = b;
        }

        // Grazing gallery spotlight catching sculpted relief contours
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.4 + uPointer.x * 0.5, 0.7 - uPointer.y * 0.3, 1.0));
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 32.0);
        float edge = texture2D(uEdgeMap, vUv).r;

        col += vec3(0.95, 0.96, 1.0) * (spec * 0.12 + rim * 0.16 * uDepth);
        col += vec3(0.9, 0.92, 0.95) * edge * (1.0 - uLucidity) * 0.08;

        // Atmospheric Z-depth mist (distant regions fade softly into pale archival fog)
        float depthFog = (1.0 - vDepth) * uMist * 0.58;
        vec3 fogTint = vec3(0.08, 0.085, 0.10);
        col = mix(col, fogTint, clamp(depthFog, 0.0, 0.72));

        // Crisp hairline inner mat border
        float bx = min(vUv.x, 1.0 - vUv.x);
        float by = min(vUv.y, 1.0 - vUv.y);
        float bEdge = smoothstep(0.004, 0.0, min(bx, by));
        col = mix(col, vec3(0.85, 0.88, 0.94), bEdge * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dioramaMesh = new THREE.Mesh(dioramaGeo, dioramaMat);
  root.add(dioramaMesh);

  // 2. Floating Glowing Gallery Plate & Vitrine Frame
  const plateW = w + 0.24;
  const plateH = h + 0.24;

  // Translucent luminous acrylic backing plate with soft perimeter glow
  const plateGeo = new THREE.PlaneGeometry(plateW, plateH);
  const plateUniforms = {
    uMist: { value: 0.48 },
    uTime: { value: 0 },
  };
  const plateMat = new THREE.ShaderMaterial({
    uniforms: plateUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMist;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 edge = min(vUv, 1.0 - vUv);
        float d = min(edge.x, edge.y);
        float rimGlow = smoothstep(0.06, 0.0, d);
        float crispLine = smoothstep(0.0045, 0.0, d);
        float pulse = 0.88 + 0.12 * sin(uTime * 1.4);
        vec3 col = mix(vec3(0.04, 0.045, 0.055), vec3(0.92, 0.95, 1.0), rimGlow * 0.4 + crispLine * 0.8);
        float alpha = 0.22 + rimGlow * (0.28 + uMist * 0.32) * pulse + crispLine * 0.55;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const backPlate = new THREE.Mesh(plateGeo, plateMat);
  backPlate.position.z = -0.14;
  root.add(backPlate);

  // Floating front glass depth-box wireframe frame + corner crosshairs
  const frameDepth = 0.52;
  const frameBox = new THREE.BoxGeometry(plateW, plateH, frameDepth);
  const frameEdges = new THREE.EdgesGeometry(frameBox);
  frameBox.dispose();
  const frameWire = new THREE.LineSegments(
    frameEdges,
    new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  frameWire.position.z = frameDepth * 0.35 - 0.14;
  root.add(frameWire);

  const cornerTicks = createCornerBrackets(plateW + 0.06, plateH + 0.06, 0.0, 0.14, 0xffffff, 0.65);
  cornerTicks.position.z = -0.135;
  root.add(cornerTicks);

  // Subtle ambient halo behind the floating gallery plate
  const haloGeo = new THREE.PlaneGeometry(plateW * 1.38, plateH * 1.38);
  const haloUniforms = { uMist: { value: 0.48 } };
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMist;
      varying vec2 vUv;
      void main() {
        vec2 c = abs(vUv - 0.5) * 2.0;
        float boxDist = max(c.x, c.y);
        float glow = smoothstep(1.0, 0.66, boxDist) * smoothstep(0.55, 0.76, boxDist);
        gl_FragColor = vec4(0.85, 0.90, 0.98, glow * (0.08 + uMist * 0.2));
      }
    `,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.z = -0.17;
  root.add(haloMesh);

  let targetRotX = 0;
  let targetRotY = 0;

  return {
    update: (dt, elapsed, params, pointer) => {
      dioramaUniforms.uTime.value = elapsed;
      dioramaUniforms.uLucidity.value = params.lucidity;
      dioramaUniforms.uDepth.value = params.depth;
      dioramaUniforms.uMist.value = params.mist;
      dioramaUniforms.uDrift.value = params.drift;
      dioramaUniforms.uPointer.value.copy(pointer);

      plateUniforms.uMist.value = params.mist;
      plateUniforms.uTime.value = elapsed;
      haloUniforms.uMist.value = params.mist;

      // Smooth window-like parallax tilt following cursor + gentle idle drift
      const idleX = Math.sin(elapsed * (0.3 + params.drift * 0.6)) * 0.045;
      const idleY = Math.cos(elapsed * (0.25 + params.drift * 0.5)) * 0.03;
      targetRotY = pointer.x * 0.26 + idleX;
      targetRotX = -pointer.y * 0.18 + idleY;

      const lerp = 1 - Math.exp(-Math.min(0.1, dt) * 6.5);
      root.rotation.y += (targetRotY - root.rotation.y) * lerp;
      root.rotation.x += (targetRotX - root.rotation.x) * lerp;
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}
