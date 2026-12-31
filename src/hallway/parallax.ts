import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';
import type { ParallaxId } from '../exhibits/types';
import type { FilmFrames } from './filmFrames';
import { createCornerBrackets } from '../utils/dispose';

// Keep the source rays aligned to the middle of the aisle. Only the viewpoint
// separates the planes. No synthetic content or secondary video decoder.
export function addParallax(style: ParallaxId, group: THREE.Group, maps: SpecimenMaps,
  params: MediumParams, w: number, h: number, film?: FilmFrames) {
  const uniforms = {
    picture: film?.now ?? {value: maps.colorTexture},
    heights: {value: maps.depthTexture},
    size: {value: new THREE.Vector2(w, h)},
    amount: {value: params.depth},
  };
  const vertex = /* glsl */ `
    uniform sampler2D picture, heights;
    uniform float amount, layer;
    uniform vec2 size;
    varying vec2 st;
    varying float depthCue, shade;
    float cue(vec2 p) {
      #ifdef MOVIE
        // A low-frequency field. Film grain should colour the print without
        // making its geometry fizz. Keep a stable centre on cuts and pans.
        vec2 d = vec2(.014) / size;
        vec3 c = texture2D(picture,p).rgb * 2.0;
        c += texture2D(picture,p+d).rgb + texture2D(picture,p-d).rgb;
        c += texture2D(picture,p+vec2(d.x,-d.y)).rgb + texture2D(picture,p-vec2(d.x,-d.y)).rgb;
        float luma = dot(sqrt(c / 6.),vec3(.22,.7,.08));
        float radial = 1.-smoothstep(.04,.66,length(p-.5));
        return .46*luma + .32*radial + .22*(1.-p.y);
      #else
        return texture2D(heights,p).r;
      #endif
    }
    void main(){
      st = uv;
      vec2 edge = min(uv, 1.-uv);
      float border = min(edge.x,edge.y);
      float pin = smoothstep(.0,.085,border);
      float d = cue(uv);
      depthCue = d;
      shade = 1.;
      vec2 p = (uv-.5)*size;
      float relief = (d-.44)*(.16+.31*amount);
      float z;
      #ifdef WINDOW
        // One continuous five-sided perspective box. The outside eighth of
        // the image bends into the returns, with the subject on the back wall.
        float wall = max(0.,1.-border*8.);
        float back = -.235 - amount*.115;
        z = mix(back, .255, wall) + relief * .42 * smoothstep(.125,.22,border);
        shade = 1.-.12*smoothstep(0.,.065,wall);
      #elif defined(ARC)
        // Cylindrical front with a shallow, image-driven relief across it.
        float yaw = (uv.x-.5) * (1.62+amount*.68);
        float r = .5*size.x / sin(.81+amount*.34);
        p.x = r*sin(yaw);
        z = r*(1.-cos(yaw))-.155+relief*.49*pin;
        shade = 1.-.055*abs(yaw);
      #elif defined(MULTIPLANE)
        z = (layer-1.5)*(.041+.049*amount) + relief*.12;
        shade = .91 + layer*.045;
      #else
        z = (d-.32)*(.23+amount*.57)*pin;
        shade = .92+.15*d;
      #endif
      p *= 1.-z/3.36;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p,z,1.);
    }
  `;
  const fragment = /* glsl */ `
    uniform sampler2D picture;
    uniform float layer;
    varying vec2 st;
    varying float depthCue, shade;
    void main(){
      vec3 c = sqrt(texture2D(picture,st).rgb)*shade;
      #ifdef MULTIPLANE
        // Each lifted contour keeps its colours. The uninterrupted rear
        // print covers all disocclusions at oblique viewing angles.
        if(layer>.5) {
          float cut = .225+.133*layer;
          float edge = max(.003,fwidth(depthCue));
          if(depthCue<cut) discard;
          float lip = 1.-smoothstep(.0,.98*edge,depthCue-cut);
          c += vec3(.165,.126,.084)*lip;
        }
      #endif
      vec2 e = min(st,1.-st)/max(fwidth(st),vec2(.0001));
      float rim = 1.-smoothstep(.0,1.2,min(e.x,e.y));
      gl_FragColor = vec4(c+rim*vec3(.30,.225,.145),1.);
    }
  `;
  const geometry = new THREE.PlaneGeometry(w,h,Math.max(40,Math.round(88*w)),Math.max(40,Math.round(88*h)));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(),1.4);
  const count = style === 'multiplane' ? 4 : 1;
  for (let i=0;i<count;i++) {
    const material = new THREE.ShaderMaterial({
      uniforms: {...uniforms, layer: {value: i}},
      defines: { [style.toUpperCase()]: 1, ...(film ? { MOVIE: 1 } : {}) },
      side: THREE.DoubleSide,
      vertexShader: vertex,
      fragmentShader: fragment,
    });
    group.add(new THREE.Mesh(geometry,material));
  }
  function outline(z: number, width: number, height: number, thickness: number, opacity: number) {
    const box = new THREE.BoxGeometry(width,height,thickness);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(box),
      new THREE.LineBasicMaterial({color: style === 'window' ? 0xf3c584 : 0xece6da, transparent:true,opacity}));
    box.dispose();
    outline.position.z = z;
    group.add(outline);
  }
  if (style === 'window') {
    const windowW = w * (1-.255/3.36), windowH = h * (1-.255/3.36);
    outline(.25,windowW+.016,windowH+.016,.034,.88);
    outline(.23,windowW+.057,windowH+.057,.076,.52);
    // Solid metal returns reinforce the edge when seen from the aisle.
    const metal = new THREE.MeshBasicMaterial({color:0x876446});
    for (const side of [-1,1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(windowW+.034,.017,.056),metal);
      rail.position.set(0,side*(windowH+.017)/2,.237);
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(.017,windowH,.056),metal);
      jamb.position.set(side*(windowW+.017)/2,0,.237);
      group.add(rail,jamb);
    }
  } else if (style === 'classic') {
    outline(-.04,w+.08,h+.08,.06,.46);
    group.add(createCornerBrackets(w+.16,h+.16,.14,.1,0xffffff,.65));
  } else if (style === 'multiplane') {
    for (let i=0; i<count; i++) {
      const z = (i-1.5)*(.041+.049*params.depth);
      outline(z,w*(1-z/3.36)+.016,h*(1-z/3.36)+.016,.009,.18);
    }
  }
  return (elapsed: number, _dt: number, focus: number) => {
    const t = film ? film.time.value : elapsed;
    group.rotation.y = Math.sin(t*.34) * (style === 'classic' ? .24 : .085) * focus;
    group.rotation.x = Math.cos(t*.25) * (style === 'classic' ? .06 : .016) * focus;
  };
}
