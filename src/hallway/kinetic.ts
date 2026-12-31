import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';
import { sampleFloatMapUV } from '../utils/imageProcessor';

type Motion = (elapsed: number, dt: number, focus: number) => void;

export function addKinetic(
  id: 'folded-silk' | 'suspended-shards',
  group: THREE.Group, maps: SpecimenMaps, params: MediumParams, w: number, h: number
): Motion {
  const uniforms = {
    photo: { value: maps.colorTexture },
    size: { value: new THREE.Vector2(w, h) },
    relief: { value: params.depth },
    time: { value: 0 },
    focus: { value: 0 },
  };
  const silk = id === 'folded-silk';
  const geometry = silk
    ? new THREE.PlaneGeometry(w, h, 108, 48)
    : glassCells(w, h, maps, params.depth);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: silk ? silkVertex : glassVertex,
    fragmentShader: silk ? silkFragment : glassFragment,
  });
  group.add(new THREE.Mesh(geometry, material));
  return (elapsed, _dt, focus) => {
    uniforms.time.value = elapsed * (0.25 + 1.1 * params.drift);
    uniforms.focus.value = focus;
  };
}

// A sheet suspended at both upper corners. Travelling waves grow towards the
// loose hem. Sampling neighbouring positions gives continuous fold normals.
const silkVertex = /* glsl */ `
  uniform float time, relief;
  uniform vec2 size;
  varying vec2 st;
  varying vec3 eye, normalView, thread;
  vec3 drape(vec2 p) {
    float x = p.x - 0.5;
    float fall = 1.0 - p.y;
    float tension = 1.0 - 4.0*x*x;
    float wind = sin(1.65*time - 3.1*fall);
    float crosswind = sin(6.5*x - 2.8*fall + time);
    float loose = fall * (0.75 + 0.25*fall);
    float phase = 19.8*x + 1.25*fall + 1.2*crosswind*loose + 0.5*wind;
    float box = (0.40 + 0.60*relief) * min(size.x / 1.25, 1.0);
    float pleats = 0.089*sin(phase) + 0.019*sin(2.0*phase + 0.95);
    float billow = 0.19*sin(4.9*x - 1.7*fall + time) + 0.055*wind;
    float z = box * (pleats*(0.48 + 0.46*tension + 0.35*fall) + loose*billow);
    float freeEdge = 1.0 - (1.0 - tension)*(1.0 - fall)*(1.0 - fall);
    float lateral = 0.079*wind*loose + 0.028*freeEdge*crosswind;
    float sag = 0.102*tension - loose*(0.057*crosswind + 0.024*cos(phase));
    return vec3((0.94*x + lateral)*size.x, (p.y - 0.45 - sag)*size.y, z*freeEdge);
  }
  void main() {
    st = uv;
    vec3 p = drape(uv);
    vec3 across = drape(uv+vec2(0.001,0.0)) - p;
    vec3 down = drape(uv+vec2(0.0,0.001)) - p;
    normalView = normalMatrix * normalize(cross(across,down));
    thread = mat3(modelViewMatrix) * normalize(down);
    vec4 view = modelViewMatrix * vec4(p,1.0);
    eye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

const silkFragment = /* glsl */ `
  uniform sampler2D photo;
  uniform vec2 size;
  uniform float focus;
  varying vec2 st;
  varying vec3 eye, normalView, thread;
  void main() {
    vec3 v = normalize(eye);
    vec3 n = normalize(normalView) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 key = normalize(vec3(-0.86, 0.62, 0.44));
    vec3 halfLight = normalize(v + key);
    float lambert = max(0.0, dot(n,key));
    // Sheen runs along one fibre direction, with a second, cooler grazing lobe.
    float along = dot(normalize(thread),halfLight);
    float sheen = exp(-18.0*along*along) * pow(max(0.0,dot(n,halfLight)), 15.0);
    float grazing = pow(1.0 - clamp(dot(n,v),0.0,1.0), 2.3);
    vec3 dye = pow(texture2D(photo,st).rgb,vec3(0.71));
    vec3 col = dye*(0.49+0.64*lambert+0.09*focus);
    col += vec3(1.0,0.84,0.66)*sheen*(0.16+0.12*dye);
    col += vec3(0.24,0.35,0.51)*grazing;
    // Fade the weave before the threads alias at a distance.
    vec2 yarn = st*size*113.0;
    vec2 fade = 1.0 - smoothstep(vec2(0.16),vec2(0.50),fwidth(yarn));
    col *= 1.0 + 0.043*dot(fade,cos(yarn*6.283185));
    vec2 border = min(st,1.0-st)*size;
    float edge = min(border.x,border.y);
    float hem = 1.0-smoothstep(0.001,0.003+fwidth(edge),edge);
    gl_FragColor = vec4(col+hem*vec3(0.39,0.31,0.22),1.0);
  }
`;

type Point = THREE.Vector2;

// Clip the print to the half of each bisector containing this seed. Each
// resulting convex polygon can be extruded and triangulated as a fan.
function cellFor(seed: Point, seeds: Point[], w: number, h: number) {
  let ring = [new THREE.Vector2(0,0), new THREE.Vector2(w,0),
    new THREE.Vector2(w,h), new THREE.Vector2(0,h)];
  for (const other of seeds) {
    if (other === seed) continue;
    const dir = other.clone().sub(seed);
    const boundary = (other.lengthSq() - seed.lengthSq()) / 2;
    const clipped: Point[] = [];
    let a = ring[ring.length - 1];
    let dA = a.dot(dir) - boundary;
    for (const b of ring) {
      const dB = b.dot(dir) - boundary;
      if ((dA <= 0) !== (dB <= 0)) clipped.push(a.clone().lerp(b, dA / (dA - dB)));
      if (dB <= 0) clipped.push(b);
      a = b;
      dA = dB;
    }
    ring = clipped;
  }
  return ring;
}

function glassCells(w: number, h: number, maps: SpecimenMaps, relief: number) {
  // The same cuts reappear after a reload, and across a photo series.
  let state = 6171;
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
  const seeds: Point[] = [];
  const nx = Math.max(3, Math.round(w * 5.5));
  const ny = Math.max(3, Math.round(h * 5.5));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      seeds.push(new THREE.Vector2(w*(i+0.055+0.89*random())/nx, h*(j+0.055+0.89*random())/ny));
    }
  }
  const positions: number[] = [], uvs: number[] = [], cut: number[] = [];
  for (const seed of seeds) {
    const ring = cellFor(seed, seeds, w, h);
    const u = seed.x/w, v = seed.y/h;
    const outer = Math.max(Math.abs(u-0.5), Math.abs(v-0.5))*2;
    const depth = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
    const reach = 0.40 + outer*outer*0.60;
    const z = ((random()-0.5)*0.64*reach + (depth-0.5)*0.21)*(0.42 + relief*0.66);
    const pitch = (random()-0.5)*0.33*reach;
    const yaw = (random()-0.5)*0.38*reach;
    const phase = random()*Math.PI*2;
    const gap = 0.020 + 0.035*reach;
    const thickness = 0.014 + random()*0.015;
    // Perspective registration at the central viewing distance. The planes
    // separate as the visitor steps to either side of the work.
    const vertex = (p: Point, inset: number, offsetZ: number, face: number) => {
      const x = (p.x-seed.x)*(1-inset);
      const y = (p.y-seed.y)*(1-inset);
      const height = z + x*yaw + y*pitch;
      const perspective = 1-height/3.3;
      positions.push((seed.x+x-w/2)*perspective, (seed.y+y-h/2)*perspective, height + offsetZ);
      uvs.push((seed.x+x)/w, (seed.y+y)/h);
      cut.push(face,phase,reach);
    };
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i+1)%ring.length];
      const bevel = gap + 0.026;
      vertex(seed,0,0,0); vertex(a,bevel,0,0); vertex(b,bevel,0,0);
      vertex(seed,0,-thickness,0); vertex(b,gap,-thickness,0); vertex(a,gap,-thickness,0);
      const band = (inner: number, front: number, outer: number, back: number, face: number) => {
        vertex(a,inner,front,face); vertex(a,outer,back,face); vertex(b,outer,back,face);
        vertex(a,inner,front,face); vertex(b,outer,back,face); vertex(b,inner,front,face);
      };
      band(bevel,0,gap,-0.004,1);
      band(gap,-0.004,gap,-thickness,2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('cut', new THREE.Float32BufferAttribute(cut,3));
  geometry.computeVertexNormals();
  return geometry;
}

const glassVertex = /* glsl */ `
  uniform float time, focus;
  attribute vec3 cut;
  varying float surface;
  varying vec2 st;
  varying vec3 eye, normalView;
  void main() {
    surface = cut.x;
    st = uv;
    vec3 p = position;
    float sway = (1.0 - 0.66*focus)*cut.z;
    p.z += 0.043*sway*cos(cut.y + 1.46*time);
    p.y += 0.013*sway*sin(cut.y + time);
    vec4 view = modelViewMatrix*vec4(p,1.0);
    eye = -view.xyz;
    normalView = normalMatrix*normal;
    gl_Position = projectionMatrix * view;
  }
`;

const glassFragment = /* glsl */ `
  uniform sampler2D photo;
  varying float surface;
  varying vec2 st;
  varying vec3 eye, normalView;
  void main() {
    vec3 n = normalize(normalView) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 v = normalize(eye);
    vec3 r = reflect(-v,n);
    vec3 dye = pow(texture2D(photo,st).rgb,vec3(0.70));
    float fresnel = pow(1.0 - max(0.0,dot(n,v)),3.0);
    float strip = exp(-95.0*pow(abs(r.x+0.39*r.y-0.29),2.0));
    float lamp = pow(max(0.0,dot(r,normalize(vec3(-0.3,0.52,0.83)))),28.0);
    vec3 col = dye*(1.0 + n.x*0.22 - n.y*0.08);
    col += vec3(0.68,0.85,1.0)*(0.066*strip + 0.20*lamp + 0.17*fresnel);
    if (surface > 0.5) {
      float glint = 0.5+0.5*dot(n,normalize(vec3(-0.7,0.66,0.24)));
      col = dye*0.27 + vec3(0.51,0.79,0.91)*(0.08 + 0.6*glint*glint + 0.36*strip);
      if (surface>1.5) col *= 0.42;
    }
    gl_FragColor = vec4(col,1.0);
  }
`;
