import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';

/**
 * An emissive, bowed film surface with a solid return on all four sides.
 * The same frame drives shallow relief, the rim and the light on the plinth.
 * Brightness produces a shallow artistic relief. No scene reconstruction is required.
 */
export function addCinema(
  group: THREE.Group, maps: SpecimenMaps, params: MediumParams, w: number, h: number, spillOnly = false,
) {
  const bow = w * (0.20 + 0.11 * params.depth);
  const thickness = 0.105 + 0.035 * params.depth;
  const uniforms = {
    uFrame: { value: maps.colorTexture as THREE.Texture },
    uDecoded: { value: true },
    uSize: { value: new THREE.Vector2(w, h) },
    uBow: { value: bow },
    uDepth: { value: thickness },
    uRise: { value: Math.min(w, h) * (0.034 + params.depth * 0.046) },
    uFocus: { value: 0 },
  };

  // The gallery composite expects display values. Three uploads sRGB canvas
  // textures with hardware decoding, whereas video pixels stay display-encoded.
  const sampleFrame = /* glsl */ `
    uniform sampler2D uFrame;
    uniform bool uDecoded;
    uniform float uFocus;
    vec3 frameAt(vec2 p) {
      vec3 c = texture2D(uFrame, clamp(p, 0.0, 1.0)).rgb;
      return uDecoded ? sqrt(max(c, vec3(0.0))) : c;
    }
  `;
  const shape = /* glsl */ `
    uniform vec2 uSize;
    uniform float uBow;
    // Compensate the horizontal foreshortening around the usual viewing point.
    // Retain some vertical curvature so the sweep is visible from the aisle.
    vec3 curve(vec2 uv0) {
      float x = uv0.x * 2.0 - 1.0;
      float z = uBow * (x * x - 0.36);
      vec2 p = (uv0 - 0.5) * uSize * (1.0 - z * vec2(0.25, 0.075));
      return vec3(p, z);
    }
  `;
  if (!spillOnly) {
    const surface = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        ${sampleFrame}
        ${shape}
        uniform float uDepth;
        uniform float uRise;
        varying vec2 vFilm;
        varying float vFace;
        varying float vLayer;
        void main() {
          vFilm = position.xy / uSize + 0.5;
          vFace = normal.z;
          vLayer = 0.5 - position.z / uDepth;
          vec3 pos = curve(vFilm);
          pos.z -= vLayer * uDepth;
          if (vFace > 0.5) {
            // A short low-pass filter protects fine text and keeps grain from
            // making the relief chatter. Pin the perimeter to its glass edge.
            vec2 r = vec2(0.011) / uSize;
            vec3 c = 2.0 * frameAt(vFilm) + frameAt(vFilm + r) + frameAt(vFilm - r)
                   + frameAt(vFilm + vec2(r.x,-r.y)) + frameAt(vFilm - vec2(r.x,-r.y));
            vec2 edge = min(vFilm, 1.0 - vFilm);
            float mask = smoothstep(0.0, 0.15, min(edge.x, edge.y));
            float light = dot(c / 6.0, vec3(0.2126,0.7152,0.0722));
            pos.z += (light - 0.38) * uRise * mask;
          }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${sampleFrame}
        varying vec2 vFilm;
        varying float vFace;
        varying float vLayer;
        void main() {
          vec3 film = frameAt(vFilm);
          vec3 rim = mix(vec3(0.87,0.79,0.66), film, 0.55);
          if (vFace > 0.5) {
            vec2 d = min(vFilm, 1.0 - vFilm) / max(fwidth(vFilm),vec2(0.00001));
            float edge = 1.0 - smoothstep(0.0, 1.2, min(d.x,d.y));
            gl_FragColor = vec4(film + rim * edge * 0.54, 1.0);
          } else if (vFace < -0.5) {
            gl_FragColor = vec4(vec3(0.018,0.018,0.021) + film*0.055, 1.0);
          } else {
            // Thin illuminated laminations are visible only along the return.
            float dist = abs(fract(3.0 * vLayer + 0.5) - 0.5);
            float aa = max(0.008, fwidth(vLayer) * 1.6);
            float line = 1.0 - smoothstep(0.01, 0.055 + aa, dist);
            float glow = line * 0.95 / (1.0 + 4.0 * aa) + 0.12 + 0.12 * exp(-3.8 * vLayer);
            gl_FragColor = vec4(vec3(0.027,0.025,0.022) + rim * glow, 1.0);
          }
        }
      `,
    });
    const shell = new THREE.BoxGeometry(w, h, thickness, Math.ceil(w * 42), Math.ceil(h * 42));
    // Curvature extends beyond BoxGeometry's undeformed bounds.
    shell.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w / 2, h / 2, 0.4));
    group.add(new THREE.Mesh(shell, surface));
  }

  // Both the hanging veil of light and its footprint use a coarse sample of
  // the lower part of the image. Interpolate in the GPU, without pixel reads.
  const spill = new THREE.ShaderMaterial({
    uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      ${sampleFrame}
      ${shape}
      varying vec3 vLight;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float u = 0.07 + 0.86*uv.x;
        vec3 c = frameAt(vec2(u,0.08)) + frameAt(vec2(u-0.065,0.23))
               + frameAt(vec2(u+0.065,0.32)) + frameAt(vec2(u,0.47));
        vLight = pow(c * 0.25, vec3(0.74));
        vec3 p = vec3(uv.x - 0.5, -1.037, 0.5 - uv.y);
        if (normal.z > 0.5) {
          // A tapered curtain between the film and basalt plinth.
          vec3 foot = vec3((uv.x - 0.5) * 0.92, -1.037, 0.0);
          p = mix(foot, curve(vec2(uv.x,0.0)), uv.y);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${sampleFrame}
      varying vec3 vLight;
      varying vec2 vUv;
      void main() {
        float x = 2.0 * vUv.x - 1.0;
        float fade = 1.0 - smoothstep(0.54,1.0,abs(x));
        float strength = 0.072 + 0.17*pow(vUv.y,3.0) + 0.112*exp(-11.0*vUv.y);
        if (!gl_FrontFacing) strength *= 0.82;
        gl_FragColor = vec4(vLight, fade * strength * (0.45 + 0.55*uFocus));
      }
    `,
  });
  const veil = new THREE.PlaneGeometry(1, 1, 32, 1);
  veil.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,-0.52,0), 1.2);
  group.add(new THREE.Mesh(veil, spill));
  const pool = new THREE.PlaneGeometry(1, 1, 32, 1);
  pool.rotateX(-Math.PI / 2);
  const wash = new THREE.ShaderMaterial({
    uniforms, vertexShader: spill.vertexShader,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLight;
      uniform float uFocus;
      void main() {
        vec2 d = vUv - 0.5;
        float pool = exp(-dot(d*d, vec2(8.0,20.0)));
        float fade = 1.0 - smoothstep(0.38,0.50,max(abs(d.x),abs(d.y)));
        gl_FragColor = vec4(vLight, pool * fade * (0.33 + 0.52*uFocus));
      }
    `,
  });
  pool.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,-1.037,0), 0.72);
  group.add(new THREE.Mesh(pool, wash));

  return {
    // Reset to the shared poster before recursive disposal of the group.
    setTexture(texture: THREE.Texture | null) {
      const frame = texture ?? maps.colorTexture;
      uniforms.uFrame.value = frame;
      uniforms.uDecoded.value = frame.colorSpace === THREE.SRGBColorSpace && !(frame instanceof THREE.VideoTexture);
    },
    update(_elapsed: number, dt: number, focus: number) {
      uniforms.uFocus.value = THREE.MathUtils.damp(uniforms.uFocus.value, focus, 6.5, dt);
    },
  };
}
