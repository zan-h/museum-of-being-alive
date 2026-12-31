import * as THREE from 'three';
import type { FilmFrames } from './filmFrames';
import type { MediumParams, SpecimenMaps } from '../types';
import { sampleFloatMapUV } from '../utils/imageProcessor';

type Vertex = [number, number, number, number, number];

// Pack all the disconnected pieces into one draw. Both sides of each surface
// have their own photo coordinates, independent of the depth of the piece.
function buildMesh(group: THREE.Group, maps: SpecimenMaps, fragment: string, film?: FilmFrames) {
  const xyz: number[] = [], uv: number[] = [], label: number[] = [], edge: number[] = [], indices: number[] = [];
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, tag: number) => {
    const start = label.length;
    for (const [x, y, z, u, v] of [a, b, c, d]) {
      xyz.push(x, y, z);
      uv.push(u, v);
      label.push(tag);
    }
    edge.push(0, 1, 1, 0);
    indices.push(start,start+1,start+2,start,start+2,start+3);
  };
  const finish = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('tag', new THREE.Float32BufferAttribute(label, 1));
    g.setAttribute('across', new THREE.Float32BufferAttribute(edge, 1));
    g.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { printMap: film?.now ?? { value: maps.colorTexture },
        ...(film && { a: film.pastA, b: film.pastB, ctime: film.pastC, d: film.pastD }) },
      vertexShader: `
        attribute float tag;
        attribute float across;
        varying vec2 st;
        varying float part, lane;
        varying vec3 world;
        void main() {
          st = uv; part = tag; lane = across;
          vec4 p = modelMatrix * vec4(position, 1.);
          world = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D printMap, a, b, ctime, d;
        varying vec2 st;
        varying float part, lane;
        varying vec3 world;
        void main() {
          // The hallway's final composite writes its colour directly to the screen.
          vec3 c = pow(texture2D(printMap, st).rgb, vec3(.46));
          vec3 n = normalize(cross(dFdx(world), dFdy(world)));
          vec3 eye = normalize(cameraPosition - world);
          float rim = 1. - abs(dot(eye, n));
          ${fragment}
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    group.add(new THREE.Mesh(g, mat));
  };
  return { quad, finish };
}

function lenticular(group: THREE.Group, maps: SpecimenMaps, w: number, h: number, depth: number, film?: FilmFrames) {
  const { quad, finish } = buildMesh(group, maps, film ? `
    if (part > .5) c = sqrt(texture2D(d, st).rgb)*vec3(.94,.98,1.06);
    c *= .9+.115*smoothstep(0.,.45,lane);
    c += .13*pow(rim,2.)+.08*smoothstep(.94,1.,lane);
  ` : `
    float silver = dot(c,vec3(.24,.66,.10));
    vec3 plate = vec3(.76,.92,1.) * smoothstep(.03,.91,silver);
    vec3 dye = pow(c,vec3(.9,1.,1.1))*vec3(1.16,1.04,.96);
    c = mix(dye,plate,part);
    c *= .74 + .32*smoothstep(0.,.48,lane);
    c += .25 * pow(rim,2.) + .14 * smoothstep(.92,1.,lane);
  `, film);
  // Each half of a pleat carries the same strip of the source. Foreshortening
  // and occlusion hide one face as the viewer crosses the creases.
  const folds = Math.max(12, Math.round(31*w/1.56));
  const pitch = w/folds;
  for (let i=0; i<folds; i++) {
    const u = i/folds, t = (i+1)/folds;
    const base = (x: number) => 0.18 * Math.cos((x-.5)*4.9) - .08;
    const peak = base((u+t)*.5) + pitch*(.60+.39*depth);
    const corner = (x: number, imageX: number, v: number, z: number): Vertex =>
      [(x-.5)*w, (v-.5)*h, z, imageX, v];
    const mid = (u+t)/2;
    quad(corner(u,u,0,base(u)),corner(mid,t,0,peak),corner(mid,t,1,peak),corner(u,u,1,base(u)),0);
    quad(corner(t,t,0,base(t)),corner(mid,u,0,peak),corner(mid,u,1,peak),corner(t,t,1,base(t)),1);
  }
  finish();
}

function tunnel(group: THREE.Group, maps: SpecimenMaps, w: number, h: number, depth: number, film?: FilmFrames) {
  const { quad, finish } = buildMesh(group, maps, (film ? `
    if (part > .88) c = sqrt(texture2D(d,st).rgb);
    else if (part > .61) c = sqrt(texture2D(ctime,st).rgb);
    else if (part > .32) c = sqrt(texture2D(b,st).rgb);
    else if (part > .06) c = sqrt(texture2D(a,st).rgb);
  ` : '') + `
    if (part < 0.) {
      c = c * vec3(.28,.25,.20) + vec3(.057,.037,.012);
      c += vec3(.46,.33,.18)*pow(1.-lane,10.);
    } else {
      c *= (1.07 - .18*part) * (.76+.24*smoothstep(0.,.18,lane));
      c += .10*pow(lane,9.);
    }
  `, film);
  // A series of apertures, each carrying a narrower annulus of the picture.
  // Recessed reveals catch the light along the cut edge of each sheet.
  const point = (corner: number, scale: number, z: number): Vertex => {
    const x = (corner === 0 || corner === 3 ? -.5 : .5)*scale;
    const y = (corner < 2 ? -.5 : .5)*scale;
    return [x*w, y*h, z, .5+x, .5+y];
  };
  const sheets = 7, reach = .51 + depth*.49;
  for (let i=0; i<sheets; i++) {
    const outer = 1-.085*i, inner = outer-.085, z = reach*(.5-i/sheets);
    for (let k=0; k<4; k++) {
      const j = (k+1)%4;
      quad(point(k,outer,z),point(k,inner,z),point(j,inner,z),point(j,outer,z),i/sheets);
      quad(point(k,inner,z),point(k,inner,z-reach/sheets),point(j,inner,z-reach/sheets),point(j,inner,z),-1);
      // Show a separate physical lip from the outside of each opening.
      quad(point(k,outer,z),point(k,outer,z-.023),point(j,outer,z-.023),point(j,outer,z),-1);
    }
  }
  const end = (i: number) => point(i,1-.085*sheets,-reach/2);
  quad(end(0),end(1),end(2),end(3),1);
  finish();
}

function loom(group: THREE.Group, maps: SpecimenMaps, w: number, h: number, depth: number) {
  const { quad, finish } = buildMesh(group, maps, `
    float filament = pow(max(.0, 4.*lane*(1.-lane)), .5);
    c = (c * 1.35 + vec3(.044,.033,.021)) * (.52+.48*filament);
    c += vec3(.22,.15,.08)*pow(filament,13.)*(.32+.68*part);
  `);
  // Warp and weft are independent paths in space. They alternate above and
  // below their shared height at each crossing. Some warp ends hang loose.
  const columns = Math.max(10,Math.round(w*55)), rows = Math.max(10,Math.round(h*55));
  const heights = new Float32Array(columns*rows);
  for (let j=0; j<rows; j++) for (let i=0; i<columns; i++) {
    const u = i/(columns-1), v = j/(rows-1);
    const level = sampleFloatMapUV(maps.raw.depth,maps.width,maps.height,u,v);
    heights[j*columns+i] = (level-.5)*(.28+depth*.29)+.105*Math.sin(u*7.4+v*2.8);
  }
  const strand = (vertical: boolean, n: number) => {
    const len = vertical ? rows : columns;
    const half = (vertical ? w/columns : h/rows)*.355;
    const at = (k: number, sign: number): Vertex => {
      const x = vertical ? n : k, y = vertical ? k : n;
      const u = x/(columns-1), v = y/(rows-1);
      const z = heights[y*columns+x] + ((x+y)%2===0 ? 1 : -1)*(vertical ? .007 : -.007);
      return [(u-.5)*w+(vertical?sign*half:0), (v-.5)*h+(vertical?0:sign*half), z, u, v];
    };
    let a=at(0,-1), b=at(0,1);
    if (vertical) {
      const tail = .026+.113*(.5+.5*Math.sin(n*179.2));
      const end = (v: Vertex, sign: number): Vertex =>
        [v[0]+sign*half*.64,v[1]-tail,v[2]-.08*Math.sin(n*.72),v[3],.01];
      quad(end(a,1),end(b,-1),b,a,1);
    }
    for (let k=1; k<len; k++) {
      const c=at(k,1), d=at(k,-1);
      quad(a,b,c,d,vertical ? 1 : 0);
      a=d; b=c;
    }
  };
  for(let i=0;i<columns;i++) strand(true,i);
  for(let j=0;j<rows;j++) strand(false,j);
  finish();
}

export function addOptics(id: 'lenticular'|'tunnel-book'|'light-loom', group: THREE.Group,
  maps: SpecimenMaps, params: MediumParams, w: number, h: number, film?: FilmFrames) {
  const build = { lenticular, 'tunnel-book': tunnel, 'light-loom': loom }[id];
  build(group, maps, w, h, params.depth, film);
  return (elapsed: number, _dt: number, focus: number) => {
    group.rotation.y = Math.sin((film ? film.time.value : elapsed)*.31)*(.025+params.drift*.12)*focus;
  };
}
