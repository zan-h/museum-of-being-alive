import * as THREE from 'three';

/**
 * Recursively disposes all geometries, materials, and material-owned textures
 * inside a Three.js Object3D hierarchy without touching shared SpecimenMaps textures.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  sharedTextures: Set<THREE.Texture> = new Set()
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Points;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        // Dispose non-shared textures on ShaderMaterial uniforms or standard material props
        if (m instanceof THREE.ShaderMaterial) {
          for (const key of Object.keys(m.uniforms)) {
            const val = m.uniforms[key]?.value;
            if (val instanceof THREE.Texture && !sharedTextures.has(val)) {
              val.dispose();
            }
          }
        } else {
          const anyMat = m as unknown as Record<string, unknown>;
          for (const key of Object.keys(anyMat)) {
            const val = anyMat[key];
            if (val instanceof THREE.Texture && !sharedTextures.has(val)) {
              val.dispose();
            }
          }
        }
        m.dispose();
      }
    }
  });
}

/**
 * Builds crisp 3D museum corner registration brackets around a bounding box.
 */
export function createCornerBrackets(
  w: number,
  h: number,
  d: number,
  tickLen = 0.14,
  color = 0xffffff,
  opacity = 0.45
): THREE.LineSegments {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const positions: number[] = [];

  const signs = [-1, 1];
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const x = sx * hw;
        const y = sy * hh;
        const z = sz * hd;
        positions.push(x, y, z, x - sx * tickLen, y, z);
        positions.push(x, y, z, x, y - sy * tickLen, z);
        if (d > 0.001) {
          positions.push(x, y, z, x, y, z - sz * tickLen);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineSegments(geo, mat);
}
