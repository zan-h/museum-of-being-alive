import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';
import { sampleFloatMapUV } from '../utils/imageProcessor';

type ReliefId = 'pin-relief' | 'contour-cuts';
type Animate = (elapsed: number, dt: number, focus: number) => void;

// A shared, softened height field keeps hair and film grain from becoming spikes.
// Use the image's own range so a low-contrast photograph still casts a silhouette.
function heightField(maps: SpecimenMaps, nx: number, ny: number, radius: number) {
  const values = new Float32Array(nx * ny);
  let lo = 1, hi = 0;
  const du = radius / nx, dv = radius / ny;
  const depth = (u: number, v: number) =>
    sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const u = (x + 0.5) / nx, v = (y + 0.5) / ny;
      const value = (4 * depth(u, v)
        + 2 * (depth(u-du, v) + depth(u+du, v) + depth(u, v-dv) + depth(u, v+dv))
        + depth(u-du, v-dv) + depth(u+du, v-dv) + depth(u-du, v+dv) + depth(u+du, v+dv)) / 16;
      values[y * nx + x] = value;
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
  }
  for (let i = 0; i < values.length; i++) values[i] = (values[i] - lo) / Math.max(0.001, hi-lo);
  return values;
}

function addPins(group: THREE.Group, maps: SpecimenMaps, params: MediumParams, w: number, h: number): Animate {
  const pitch = Math.max(w,h) / Math.round(48 + params.lucidity * 36);
  const nx = Math.max(3, Math.round(w / pitch)), ny = Math.max(3, Math.round(h / pitch));
  const heights = heightField(maps, nx, ny, 0.62);
  const cells = new Float32Array(heights.length * 3);
  for (let i = 0; i < heights.length; i++) {
    cells[3*i] = (i%nx + 0.5) / nx;
    cells[3*i+1] = (Math.floor(i/nx) + 0.5) / ny;
    cells[3*i+2] = heights[i];
  }

  // One box per cell. The enamel cap and brass shaft share a single draw call.
  const box = new THREE.BoxGeometry();
  const pins = new THREE.InstancedBufferGeometry();
  pins.setIndex(box.index);
  pins.setAttribute('position', box.attributes.position);
  pins.setAttribute('normal', box.attributes.normal);
  pins.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 3));
  pins.instanceCount = heights.length;
  pins.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w/2, h/2, 0.4));

  const uniforms = {
    imageMap: { value: maps.colorTexture },
    size: { value: new THREE.Vector2(w,h) },
    stepSize: { value: new THREE.Vector2(w/nx,h/ny) },
    stroke: { value: 0.23 + 0.28 * params.depth },
    time: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 cell;
      uniform vec2 size, stepSize;
      uniform float stroke, time;
      varying vec3 vFace, vCell, vEye, vNormal;
      varying vec2 vUv;
      varying float vDrop;
      void main() {
        float wave = sin(time + dot(cell.xy,vec2(7.0,4.0)));
        float reach = 0.105 + cell.z*stroke + wave*0.014;
        vec2 offset = position.xy * stepSize * 0.934;
        vec3 p = vec3((cell.xy - 0.5) * size + offset, -0.285 + (position.z + 0.5)*reach);
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        vDrop = reach*(0.5-position.z);
        vCell = position;
        vFace = normal;
        vNormal = normalMatrix * normal;
        vUv = cell.xy + offset / size;
        vEye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D imageMap;
      varying vec3 vFace, vCell, vEye, vNormal;
      varying vec2 vUv;
      varying float vDrop;
      void main() {
        vec3 pigment = sqrt(texture2D(imageMap,vUv).rgb);
        vec3 brass = vec3(0.87,0.60,0.30);
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        float shine = pow(max(0.0,dot(n,normalize(eye + vec3(-0.62,0.70,0.80)))),18.0);
        vec3 col;
        if (vFace.z > 0.5) {
          float bevel = smoothstep(0.418,0.5,max(abs(vCell.x),abs(vCell.y)));
          float glint = max(0.0,vCell.y-vCell.x);
          col = pigment * (1.09 + 0.14*shine) + 0.018;
          col = mix(col,brass*(0.23+0.72*glint),bevel*0.50);
        } else {
          float facing = max(0.0,dot(n,vec3(-0.51,0.73,0.45)));
          float edge = 1.0 - smoothstep(0.001,0.006,vDrop);
          float light = (0.19 + 0.54*facing + 0.54*shine) * exp(-vDrop*6.0);
          col = (0.72*brass + 0.28*pigment) * (light + edge*0.44 + 0.055);
        }
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  group.add(new THREE.Mesh(pins,material));
  const base = new THREE.Mesh(new THREE.BoxGeometry(w+0.012,h+0.012,0.035),
    new THREE.MeshBasicMaterial({ color: 0x514536 }));
  base.position.z = -0.303;
  group.add(base);
  return elapsed => {
    const t = elapsed * (0.45 + params.drift);
    uniforms.time.value = t;
    group.rotation.y = 0.20 * Math.sin(0.33*t);
    group.rotation.x = 0.09 + 0.045 * Math.cos(0.45*t);
  };
}

// Clip each triangular patch at integer elevations. Adjacent shelves meet at a
// vertical riser, including around holes and isolated islands in the photograph.
function terraces(w: number, h: number, maps: SpecimenMaps, params: MediumParams) {
  const pitch = Math.max(w,h) / 64;
  const nx = Math.max(5, Math.round(w/pitch)), ny = Math.max(5, Math.round(h/pitch));
  const heights = heightField(maps,nx,ny,1.3);
  const levels = 8;
  const thickness = (0.20 + 0.34*params.depth) / levels;
  const vertices: number[] = [], bands: number[] = [];
  const grid: THREE.Vector3[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const k = j*nx+i;
      const inside = i>0 && i<nx && j>0 && j<ny;
      const average = inside ? (heights[k]+heights[k-1]+heights[k-nx]+heights[k-nx-1])*0.25 : 0;
      grid.push(new THREE.Vector3((i/nx-0.5)*w,(j/ny-0.5)*h,average*(levels+0.65)));
    }
  }
  function emit(point: THREE.Vector3, level: number, band = point.z-level) {
    vertices.push(point.x,point.y,(level-levels/2)*thickness);
    bands.push(band);
  }
  function shelf(points: THREE.Vector3[], level: number) {
    for (let i = 2; i < points.length; i++) {
      emit(points[0],level);
      emit(points[i-1],level);
      emit(points[i],level);
    }
  }
  function cut(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    let polygon = [a,b,c];
    let level = Math.floor(Math.min(a.z,b.z,c.z));
    const highest = Math.floor(Math.max(a.z,b.z,c.z));
    for (; level < highest; level++) {
      const low: THREE.Vector3[] = [], high: THREE.Vector3[] = [], seam: THREE.Vector3[] = [];
      const next = level+1;
      for (let i = 0; i < polygon.length; i++) {
        const p = polygon[i], q = polygon[(i+1)%polygon.length];
        (p.z < next ? low : high).push(p);
        if ((p.z < next) === (q.z < next)) continue;
        const hit = p.clone().lerp(q,(next-p.z)/(q.z-p.z));
        hit.z = next;
        low.push(hit);
        high.push(hit);
        seam.push(hit);
      }
      shelf(low,level);
      const [p,q] = seam;
      if (p && q) {
        // Negative band values mark the cut edge, from the foot (-1) to its lip (-2).
        emit(p,level,-1); emit(q,level,-1); emit(q,next,-2);
        emit(p,level,-1); emit(q,next,-2); emit(p,next,-2);
      }
      polygon = high;
    }
    shelf(polygon,level);
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j*(nx+1)+i;
      const a = grid[k], b = grid[k+1], c = grid[k+nx+1], d = grid[k+nx+2];
      cut(a,b,d);
      cut(a,d,c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('band',new THREE.Float32BufferAttribute(bands,1));
  return geometry;
}

function addCuts(group: THREE.Group, maps: SpecimenMaps, params: MediumParams, w: number, h: number): Animate {
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      imageMap: { value: maps.colorTexture },
      size: { value: new THREE.Vector2(w,h) },
    },
    vertexShader: /* glsl */ `
      attribute float band;
      uniform vec2 size;
      varying vec2 vUv;
      varying float vBand, vHeight;
      void main() {
        vUv = position.xy/size + 0.5;
        vHeight = position.z;
        vBand = band;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D imageMap;
      varying vec2 vUv;
      varying float vBand, vHeight;
      void main() {
        vec3 printColour = sqrt(texture2D(imageMap,vUv).rgb);
        vec3 stock = vec3(1.0,0.88,0.68);
        float width = clamp(fwidth(vBand),0.012,0.31);
        vec3 col;
        if (vBand < -0.5) {
          float height = -vBand-1.0;
          float lip = smoothstep(0.72,1.0,height);
          col = mix(printColour,stock,0.70) * (0.24+0.41*height+0.38*lip);
        } else {
          float shadow = smoothstep(0.54,1.0,vBand);
          float lip = 1.0-smoothstep(0.0,width*1.30,vBand);
          col = mix(printColour,stock,0.065)*(1.03+vHeight*0.55-0.43*shadow);
          col = mix(col,stock,lip*0.61);
        }
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  group.add(new THREE.Mesh(terraces(w,h,maps,params),material));
  return elapsed => {
    const t = elapsed * (0.5+params.drift);
    group.rotation.y = Math.sin(0.34*t)*0.22;
    group.rotation.x = -0.13 + Math.sin(0.43*t)*0.055;
  };
}

export function addRelief(id: ReliefId, group: THREE.Group, maps: SpecimenMaps,
  params: MediumParams, w: number, h: number): Animate {
  return id === 'pin-relief' ? addPins(group,maps,params,w,h) : addCuts(group,maps,params,w,h);
}
