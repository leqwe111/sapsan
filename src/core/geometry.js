import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Детерминированный генератор: пейзаж одинаков при каждом запуске. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Красит геометрию в вершинах, чтобы сливать разноцветные детали в один меш. */
export function paint(geometry, color) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(color);
  const data = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < data.length; i += 3) c.toArray(data, i);
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  geo.deleteAttribute('uv');
  return geo;
}

export const merge = (parts) => mergeGeometries(parts, false);

export function box(w, h, d, x, y, z, color, rotZ = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (rotZ) geo.rotateZ(rotZ);
  return paint(geo.translate(x, y, z), color);
}

export function cylinder(r, length, axis, x, y, z, color, segments = 12, r2 = r) {
  const geo = new THREE.CylinderGeometry(r2, r, length, segments);
  if (axis === 'x') geo.rotateZ(-Math.PI / 2);
  if (axis === 'z') geo.rotateX(Math.PI / 2);
  return paint(geo.translate(x, y, z), color);
}

/** Труба между двумя точками. */
export function tube(a, b, r, color, segments = 6) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const geo = new THREE.CylinderGeometry(r, r, from.distanceTo(to), segments);
  const dir = to.clone().sub(from).normalize();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  geo.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return paint(geo, color);
}

/**
 * Профиль [z, y], протянутый вдоль X. UV в метрах, делённых на tile.
 * Длина разбита на отрезки: на сплошной ленте в километр теряется точность глубины.
 */
export function ribbon(profile, length, tile) {
  const segments = Math.ceil(length / 30);
  const pos = [];
  const uv = [];
  const index = [];
  let run = 0;
  profile.forEach(([z, y], i) => {
    if (i) run += Math.hypot(z - profile[i - 1][0], y - profile[i - 1][1]);
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      pos.push((t - 0.5) * length, y, z);
      uv.push((t * length) / tile, run / tile);
      if (i && s) {
        const a = (i - 1) * (segments + 1) + s - 1;
        const b = i * (segments + 1) + s - 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function canvasTexture(width, height, draw, { srgb = true, repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
