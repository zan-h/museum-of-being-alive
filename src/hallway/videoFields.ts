import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';
import type { FilmFrames } from './filmFrames';

// The post pass expects display brightness. Every frame, including a still
// poster, arrives as an sRGB texture decoded to linear by Three.
const light = /* glsl */ `
  uniform sampler2D live, recent, older;
  uniform float depth, mist, drift, lucidity, clockTime;
  vec3 sampleAt(sampler2D frame, vec2 p) { return sqrt(texture2D(frame, p).rgb); }
  float fieldLuma(vec3 c) { return dot(c, vec3(.24, .68, .08)); }
  float scan(float y) { return .5+.5*sin(y*8.-clockTime*(.45+1.4*drift)); }
`;

// The coordinates belong to the film, not the individual blades or letters.
// Use ordinary instanced attributes so even a whole field costs one draw.
function instances(base: THREE.BufferGeometry, nx: number, ny: number, w: number, h: number) {
  const cells = new Float32Array(nx * ny * 2);
  for (let i = 0; i < nx * ny; i++) {
    cells[i*2] = (i % nx + .5) / nx;
    cells[i*2+1] = (Math.floor(i / nx) + .5) / ny;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr);
  g.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2));
  g.instanceCount = nx*ny;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w/2, h/2, .45));
  return g;
}

export function addVideoField(
  id: 'slit-scan-ascii' | 'light-slit-totem',
  group: THREE.Group, _maps: SpecimenMaps, params: MediumParams,
  w: number, h: number, film: FilmFrames,
): (elapsed: number, dt: number, focus: number) => void {
  const uniforms = {
    live: film.now, recent: film.pastA, older: film.pastB, clockTime: film.time,
    extent: {value: new THREE.Vector2(w,h)}, glyphs: {value: Number(params.asciiMode)},
    depth: {value: params.depth}, mist: {value: params.mist},
    drift: {value: params.drift}, lucidity: {value: params.lucidity},
  };

  const planeVertex = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `;

  if (id === 'slit-scan-ascii') {
    // Keep all source detail in the back projection. A moving band borrows
    // time from two earlier frames without bending faces or dragging edges.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: planeVertex,
      fragmentShader: light + /* glsl */ `
        uniform float glyphs;
        varying vec2 vUv;
        void main() {
          float phase = scan(vUv.y);
          vec3 echo = mix(sampleAt(recent,vUv), sampleAt(older,vUv), phase);
          vec3 src = mix(sampleAt(live,vUv), echo, phase*phase*(.36-.24*lucidity));
          gl_FragColor = vec4(src*(1.04-glyphs*(.40-.24*lucidity)),1.);
        }
      `,
    }));
    plate.position.z = -.11;
    group.add(plate);

    // One little plane per character. Analytic strokes avoid a font download
    // and can soften to their average coverage when viewed from the next bay.
    const pitch = Math.max(w,h)/(45 + 32*params.lucidity);
    const nx = Math.max(1, Math.round(w/pitch)), ny = Math.max(1, Math.round(h/(pitch*1.16)));
    const text = instances(new THREE.PlaneGeometry(1,1), nx, ny, w, h);
    const ink = new THREE.ShaderMaterial({
      uniforms: {...uniforms, stepUV: {value: new THREE.Vector2(1/nx, 1/ny)}},
      vertexShader: light + /* glsl */ `
        attribute vec2 cell;
        uniform vec2 extent, stepUV;
        varying vec2 local;
        varying vec3 colour;
        varying float level;
        void main() {
          local = position.xy;
          float phase = scan(cell.y);
          vec3 now = sampleAt(live, cell);
          vec3 echo = mix(sampleAt(recent,cell),sampleAt(older,cell),phase);
          vec3 c = mix(now,echo,.15+.31*phase);
          level = fieldLuma(c);
          float motion = smoothstep(.1,.7,length(now-echo));
          float height = .028 + (.085+.12*depth)*level + .052*motion*phase;
          vec2 xy = (cell-.5+local*stepUV)*extent;
          // Soften the type at grazing angles as it separates from the back image.
          float facing = abs(normalize(normalMatrix[2]).z);
          float angle = mix(.44,1.,smoothstep(.58,1.,facing));
          vec3 glow = c*1.09 + vec3(.10,.13,.16);
          colour = glow*(.51+.11*level+.19*phase*mist)*angle;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(xy,height-.11,1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float glyphs;
        varying vec2 local;
        varying vec3 colour;
        varying float level;
        // Ordered from a single dot to a dense luminous tile.
        float character(vec2 p, float value) {
          vec2 a = abs(p);
          if (value < .15) return length(p)-.078;
          if (value < .25) return max(a.x-.26, a.y-.066);
          if (value < .35) return max(abs(p.x-.65*p.y)-.086, a.y-.32);
          if (value < .46) return max(min(a.x,a.y)-.067, max(a.x,a.y)-.31);
          if (value < .56) return abs(length(p*vec2(1.21,1.))-.26)-.074;
          if (value < .70) return min(abs(max(a.x*1.2,a.y)-.275)-.064,
                                      max(abs(p.x-.67*p.y)-.062,a.y-.23));
          if (value < .83) return max(min(abs(a.x-.15),abs(a.y-.15))-.069, max(a.x,a.y)-.35);
          return max(a.x,a.y)-.325;
        }
        void main() {
          float d = character(local,level);
          float aa = .55*max(fwidth(local.x), fwidth(local.y));
          float ink = 1.-smoothstep(-aa,aa,d);
          ink = mix(ink, .04+.37*level, smoothstep(.13,.31,aa));
          gl_FragColor = vec4(colour, glyphs*ink);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, forceSinglePass: true,
    });
    group.add(new THREE.Mesh(text, ink));
  } else {
    // Each vertical blade is a solid with an image face and luminous returns.
    // Its endpoints follow the same curved guide as its neighbours so the
    // image stays registered as the sculpture flexes and the viewer walks.
    const count = Math.round(12 + 9*w/Math.max(w,h));
    const blades = instances(new THREE.BoxGeometry(), count, 1, w, h);
    const glass = new THREE.ShaderMaterial({
      uniforms: {...uniforms, span: {value: 1/count}},
      vertexShader: light + /* glsl */ `
        attribute vec2 cell;
        uniform float span;
        uniform vec2 extent;
        varying vec2 vUv;
        varying vec3 local, face;
        float guide(float u) {
          float angle = u*6.283185;
          float swell = sin(angle*1.5-clockTime*(.16+.47*drift));
          return min(1.,extent.x)*(.072+.090*depth)*(-cos(angle)+.21*swell);
        }
        void main() {
          local = position;
          face = normal;
          float u = cell.x + position.x*span;
          vUv = vec2(u,position.y+.5);
          float z = guide(u) + (position.z-.5)*span*extent.x*.35;
          float gap = .055-.04*lucidity;
          vec2 xy = (vUv-.5-vec2(position.x*span*gap,0.))*extent;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(xy,z,1.);
        }
      `,
      fragmentShader: light + /* glsl */ `
        varying vec2 vUv;
        varying vec3 local, face;
        void main() {
          vec3 src = sampleAt(live,vUv);
          vec3 tint = mix(vec3(.98,.73,.48), vec3(.56,.85,1.), vUv.x);
          if (abs(face.z)>.5) {
            float facet = pow(abs(local.x)*2.,18.);
            float rim = pow(abs(local.y)*2.,260.);
            float glint = .58 + .42*sin(vUv.x*12.-clockTime*(.3+.6*drift));
            src = src*1.06 + tint*(.13+.22*mist)*(facet*glint+rim);
          } else {
            vec3 memory = sampleAt(older,vUv);
            src = mix(src,memory,.5-local.z)*.68 + tint*(.10+.15*abs(local.z));
          }
          gl_FragColor = vec4(src,1.);
        }
      `,
    });
    group.add(new THREE.Mesh(blades, glass));

    // Two fine-edged panes catch delayed highlights. The bright face hides
    // them front-on and the viewer uncovers their separation from the side.
    for (let i = 0; i < 2; i++) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.ShaderMaterial({
        uniforms: {...uniforms, reflection: i ? film.pastB : film.pastA},
        vertexShader: planeVertex,
        fragmentShader: light + /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D reflection;
          void main() {
            vec2 edge = min(vUv,1.-vUv)/fwidth(vUv);
            float rim = 1.-smoothstep(.18,1.12,min(edge.x,edge.y));
            vec3 c = sampleAt(reflection,vUv);
            vec3 glow = c*(.09+.26*mist)*(.36+fieldLuma(c));
            gl_FragColor = vec4(glow + rim*vec3(.28,.36,.40),1.);
          }
        `,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, forceSinglePass: true,
      }));
      pane.position.z = -.222 - i*(.056+.105*params.depth);
      group.add(pane);
    }
  }
  return () => {
    uniforms.depth.value = params.depth;
    uniforms.mist.value = params.mist;
    uniforms.drift.value = params.drift;
    uniforms.lucidity.value = params.lucidity;
    uniforms.glyphs.value = Number(params.asciiMode);
  };
}
