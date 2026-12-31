import * as THREE from 'three';
import { FULLSCREEN_VERT } from './common';

export interface PostPipeline {
  render: (
    scene: THREE.Scene,
    camera: THREE.Camera,
    elapsed: number,
    mist: number,
    aberrationBoost: number,
    opacity?: number
  ) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

/**
 * Lightweight gallery post-processing pipeline:
 * 1) Scene render into MSAA render target
 * 2) Half-res luminance threshold + separable Gaussian Bloom
 * 3) Final composite with subtle Chromatic Aberration, Bloom, and 16mm Film Grain
 */
export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  pixelRatio: number,
  samples = 4
): PostPipeline {
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const hasHalfFloat =
    isWebGL2 &&
    Boolean(
      renderer.extensions.get('EXT_color_buffer_float') ||
        renderer.extensions.get('EXT_color_buffer_half_float')
    );
  const rtType = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const rw = Math.max(2, Math.floor(width * pixelRatio));
  const rh = Math.max(2, Math.floor(height * pixelRatio));
  const bw = Math.max(2, Math.floor(rw / 4));
  const bh = Math.max(2, Math.floor(rh / 4));

  const sceneRT = new THREE.WebGLRenderTarget(rw, rh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: isWebGL2 ? samples : 0,
  });

  const bloomA = new THREE.WebGLRenderTarget(bw, bh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });

  const bloomB = new THREE.WebGLRenderTarget(bw, bh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);

  // Pass 1: Bright pass extraction for smooth art-house bloom
  const extractMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: sceneRT.texture },
      uThreshold: { value: 0.56 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uThreshold;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float soft = smoothstep(uThreshold - 0.18, uThreshold + 0.22, lum);
        gl_FragColor = vec4(col * soft, 1.0);
      }
    `,
  });

  // Pass 2 & 3: Separable 9-tap Gaussian blur
  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: bloomA.texture },
      uDirection: { value: new THREE.Vector2(1 / bw, 0) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uDirection;
      varying vec2 vUv;
      void main() {
        vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
        sum += texture2D(tDiffuse, vUv + uDirection * 1.384615).rgb * 0.316216;
        sum += texture2D(tDiffuse, vUv - uDirection * 1.384615).rgb * 0.316216;
        sum += texture2D(tDiffuse, vUv + uDirection * 3.230769).rgb * 0.070270;
        sum += texture2D(tDiffuse, vUv - uDirection * 3.230769).rgb * 0.070270;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
  });

  // Pass 4: Final composite (Chromatic Aberration + Bloom + subtle 16mm Grain + Gallery Vignette)
  const compositeMat = new THREE.ShaderMaterial({
    // A second pass can dissolve a different sculpture into the same view.
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uOpacity: { value: 1 },
      tScene: { value: sceneRT.texture },
      tBloom: { value: bloomA.texture },
      uTime: { value: 0 },
      uBloomStrength: { value: 0.28 },
      uChromatic: { value: 0.0018 },
      uNoiseStrength: { value: 0.026 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform sampler2D tScene;
      uniform sampler2D tBloom;
      uniform float uTime;
      uniform float uBloomStrength;
      uniform float uChromatic;
      uniform float uNoiseStrength;
      varying vec2 vUv;

      float filmHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float r2 = dot(centered, centered);
        vec2 offset = centered * r2 * uChromatic * 4.5;

        float r = texture2D(tScene, clamp(vUv + offset, 0.0005, 0.9995)).r;
        float g = texture2D(tScene, vUv).g;
        float b = texture2D(tScene, clamp(vUv - offset, 0.0005, 0.9995)).b;
        vec3 col = vec3(r, g, b);

        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col += bloom * uBloomStrength;

        // Subtle optical gallery vignette preserving pitch-black gallery void
        float vig = 1.0 - smoothstep(0.45, 1.08, length(centered) * 1.42) * 0.26;
        col *= vig;

        // Fine 16mm silver-halide grain (zero lift in pure pitch black so void stays #000000)
        float grain = (filmHash(gl_FragCoord.xy + fract(uTime * 17.3) * 1000.0) - 0.5) * uNoiseStrength;
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col += grain * smoothstep(0.01, 0.18, lum);

        // Gentle filmic shoulder compression to prevent harsh digital clipping
        col = col / (1.0 + col * 0.18);

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), uOpacity);
      }
    `,
  });

  const quadMesh = new THREE.Mesh(quadGeo, compositeMat);
  postScene.add(quadMesh);

  let bloomTexelX = 1 / bw;
  let bloomTexelY = 1 / bh;

  return {
    render: (scene, camera, elapsed, mist, aberrationBoost, opacity = 1) => {
      // 1. Render main 3D scene into MSAA render target
      renderer.setRenderTarget(sceneRT);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);

      // 2. Bright-pass extract into bloomA
      extractMat.uniforms.tDiffuse.value = sceneRT.texture;
      extractMat.uniforms.uThreshold.value = 0.62 - mist * 0.2;
      quadMesh.material = extractMat;
      renderer.setRenderTarget(bloomA);
      renderer.render(postScene, postCamera);

      // 3. Separable Gaussian blur (2 passes: H -> V)
      quadMesh.material = blurMat;
      blurMat.uniforms.tDiffuse.value = bloomA.texture;
      blurMat.uniforms.uDirection.value.set(bloomTexelX * 1.35, 0);
      renderer.setRenderTarget(bloomB);
      renderer.render(postScene, postCamera);

      blurMat.uniforms.tDiffuse.value = bloomB.texture;
      blurMat.uniforms.uDirection.value.set(0, bloomTexelY * 1.35);
      renderer.setRenderTarget(bloomA);
      renderer.render(postScene, postCamera);

      // 4. Composite directly to screen canvas
      compositeMat.uniforms.tScene.value = sceneRT.texture;
      compositeMat.uniforms.tBloom.value = bloomA.texture;
      compositeMat.uniforms.uTime.value = elapsed;
      compositeMat.uniforms.uBloomStrength.value = 0.14 + mist * 0.44;
      compositeMat.uniforms.uChromatic.value = 0.001 + mist * 0.0024 + aberrationBoost * 0.004;
      compositeMat.uniforms.uNoiseStrength.value = 0.022 + mist * 0.018;

      quadMesh.material = compositeMat;
      compositeMat.uniforms.uOpacity.value = opacity;
      renderer.setRenderTarget(null);
      const clear = renderer.autoClear;
      if (opacity < 1) renderer.autoClear = false;
      try { renderer.render(postScene, postCamera); }
      finally { renderer.autoClear = clear; }
    },
    resize: (newW, newH, newPR) => {
      const nRW = Math.max(2, Math.floor(newW * newPR));
      const nRH = Math.max(2, Math.floor(newH * newPR));
      const nBW = Math.max(2, Math.floor(nRW / 4));
      const nBH = Math.max(2, Math.floor(nRH / 4));
      sceneRT.setSize(nRW, nRH);
      bloomA.setSize(nBW, nBH);
      bloomB.setSize(nBW, nBH);
      bloomTexelX = 1 / nBW;
      bloomTexelY = 1 / nBH;
    },
    dispose: () => {
      sceneRT.dispose();
      bloomA.dispose();
      bloomB.dispose();
      quadGeo.dispose();
      extractMat.dispose();
      blurMat.dispose();
      compositeMat.dispose();
    },
  };
}
