import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { MediumParams, SpecimenMaps } from '../types';
import type { FilmFrames } from './filmFrames';

// The rear plate carries the full image. Only moving areas leave a trace on
// the other two panes, so a still passage naturally clears the glass.
export function addLucidVideo(
  group: THREE.Group, _maps: SpecimenMaps, params: MediumParams,
  w: number, h: number, film: FilmFrames,
): (elapsed: number, dt: number, focus: number) => void {
  const focus = { value: 0 };
  const mist = { value: params.mist };
  const clarity = { value: params.lucidity };
  const panes = [film.now, film.pastA, film.pastC].map((frame, i) => {
    const thickness = i === 0 ? 0.038 : 0.018;
    const geometry = new RoundedBoxGeometry(w, h, thickness, 2, thickness * 0.37);
    const material = new THREE.ShaderMaterial({
      transparent: i !== 0,
      depthWrite: i === 0,
      defines: i === 0 ? { SOURCE_PLATE: 1 } : {},
      uniforms: {
        frame, live: film.now, focus, mist, clarity,
        extent: { value: new THREE.Vector2(w, h) },
        strength: { value: i === 1 ? 0.105 : 0.067 },
      },
      vertexShader: /* glsl */ `
        uniform vec2 extent;
        varying vec2 st;
        varying vec3 eye, nView;
        varying float face;
        void main() {
          // Keep the picture continuous over the polished radius.
          st = position.xy / extent + 0.5;
          face = normal.z;
          nView = normalMatrix * normal;
          vec4 view = modelViewMatrix * vec4(position,1.0);
          eye = -view.xyz;
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D frame, live;
        uniform float strength, focus, mist, clarity;
        uniform vec2 extent;
        varying vec2 st;
        varying vec3 eye, nView;
        varying float face;
        void main() {
          vec3 image = sqrt(texture2D(frame,st).rgb);
          vec3 v = normalize(eye);
          vec3 n = normalize(nView);
          vec3 r = reflect(-v,n);
          float grazing = 1.0 - clamp(dot(v,n),0.0,1.0);
          float bevel = 1.0 - smoothstep(0.28,1.0,abs(face));
          vec2 border = min(st,1.0-st)*extent;
          float edge = min(border.x,border.y);
          float aa = max(fwidth(edge),0.0001);
          float rim = 1.0 - smoothstep(0.0,0.006+1.36*aa,edge);
          float frost = 1.0 - smoothstep(0.0,0.048+0.07*mist,edge);
          // A narrow gallery light crosses only the cut edge as you walk.
          float line = r.x + r.y*0.37 - 0.22;
          float glint = exp(-52.0*line*line);
          vec3 amber = vec3(1.0,0.84,0.63);
          vec3 glass = mix(vec3(0.61,0.79,0.77),amber,0.48+0.45*n.y);
          vec3 edgeLight = glass*(0.51+0.19*grazing+0.34*glint)+image*0.16;
          #ifdef SOURCE_PLATE
            vec3 col = mix(image, edgeLight, max(bevel,rim*0.6));
            gl_FragColor = vec4(col,1.0);
          #else
            vec3 now = sqrt(texture2D(live,st).rgb);
            float motion = smoothstep(0.085,0.54,length(now-image));
            float trace = motion*strength*(1.15-0.44*clarity)*(1.0-0.33*focus);
            trace *= 1.0 + 1.25*smoothstep(0.045,0.34,grazing);
            float haze = frost*mist*0.09 + grazing*grazing*0.095;
            float shine = max(bevel*0.76,rim*0.48);
            // Composite the three contributions once. No blur of the live
            // texture, and no additional render target or scene capture.
            float alpha = trace + haze + shine;
            vec3 col = image*trace + amber*haze + edgeLight*shine;
            gl_FragColor = vec4(col/max(0.0001,alpha),min(alpha,1.0));
          #endif
        }
      `,
    });
    const pane = new THREE.Mesh(geometry, material);
    group.add(pane);
    return pane;
  });

  return (_elapsed, _dt, focusFactor) => {
    focus.value = focusFactor;
    mist.value = params.mist;
    clarity.value = params.lucidity;
    // Align the pictures from the viewing mark. Their separation is revealed
    // from the aisle, where the viewer can see between the glass edges.
    const spacing = 0.105 + 0.155 * params.depth;
    panes.forEach((pane, i) => {
      const z = (i - 1) * spacing;
      const scale = (1 - z / 3.3) * (1 + i * 0.012);
      pane.position.z = z;
      pane.scale.set(scale, scale, 1);
    });
    group.rotation.y = Math.sin(film.time.value * 0.34) * params.drift * (0.13 - 0.10 * focusFactor);
  };
}
