import * as THREE from 'three';
import { BOGIE_OFFSET, CAR_GAP, HEAD_LENGTH } from '../core/constants.js';
import { box, cylinder, merge, paint } from '../core/geometry.js';
import { createLivery } from './livery.js';
import {
  GLASS, NOSE, bodyLength, glassTheta, patch, surfacePoint,
} from './surface.js';

const HALF_PI = Math.PI / 2;

/** Продольные сечения: гуще у носа и на кромках вырезов под тележки. */
function columns(kind) {
  const end = bodyLength(kind) / 2;
  const xs = new Set([-end, end]);
  for (const c of [-BOGIE_OFFSET, BOGIE_OFFSET]) {
    for (const d of [1.78, 1.83, 1.88, 1.93, 1.98]) xs.add(c - d).add(c + d);
  }
  if (kind.head) for (let i = 0; i <= 44; i++) xs.add(end - NOSE * (i / 44) ** 2);
  for (let x = -end + 1; x < end; x += 2) xs.add(x);
  return [...xs].filter((x) => Math.abs(x) <= end).sort((a, b) => a - b);
}

function endCap(kind, x, dir) {
  const pts = [];
  for (const side of [1, -1]) {
    for (let i = 0; i <= 20; i++) {
      const p = surfacePoint(kind, x, side * (-HALF_PI + (Math.PI * i) / 20), side);
      pts.push(new THREE.Vector2(-p.z * dir, p.y));
    }
  }
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
  geo.rotateY((dir * HALF_PI)).translate(x, 0, 0);
  return paint(geo, '#23272c');
}

/** Гармошка межвагонного перехода. */
function gangway(x) {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const big = i % 2 === 0;
    parts.push(box(CAR_GAP / 6, big ? 2.75 : 2.6, big ? 2.7 : 2.5, x + (i + 0.5) * (CAR_GAP / 6), 2.35, 0, big ? '#1b1e22' : '#0e1012'));
  }
  return parts;
}

function roofEquipment(head) {
  const parts = [];
  const units = head ? [-7, -1.5] : [-6.5, 6.5];
  for (const x of units) {
    parts.push(box(3.4, 0.2, 1.7, x, 4.14, 0, '#8e979f'), box(3.0, 0.06, 1.4, x, 4.26, 0, '#767f88'));
    for (const dx of [-0.75, 0.75]) parts.push(cylinder(0.46, 0.05, 'y', x + dx, 4.31, 0, '#2c3136', 20));
  }
  // Высоковольтный кабель на изоляторах.
  const from = head ? -12 : -11.6;
  const to = head ? 3 : 11.6;
  parts.push(cylinder(0.028, to - from, 'x', (from + to) / 2, 4.27, 1.0, '#1f2226', 6));
  for (let x = from + 0.8; x < to; x += 3.6) parts.push(cylinder(0.06, 0.3, 'y', x, 4.1, 1.0, '#8a3b2a', 8));
  return parts;
}

/** Материалы и геометрия вагонов общие для всего состава. */
export function createCarFactory() {
  const kinds = {
    head: { head: true, arches: true },
    mid: { head: false, arches: true },
  };
  const paintMaterials = {};
  const bodies = {};
  const details = {};

  for (const [name, kind] of Object.entries(kinds)) {
    const xs = columns(kind);
    bodies[name] = merge([1, -1].map((side) => patch(kind, { xs, t0: -HALF_PI, t1: HALF_PI, nt: 44, side })));
    paintMaterials[name] = new THREE.MeshStandardMaterial({
      ...createLivery(kind.head), metalness: 0.12, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0,
    });
    const end = bodyLength(kind) / 2;
    const parts = [endCap(kind, -end, -1), ...gangway(-end - CAR_GAP), ...roofEquipment(kind.head)];
    if (kind.head) {
      // Подносовой обтекатель и путеочиститель.
      parts.push(box(0.5, 0.3, 1.7, end - 1.25, 0.24, 0, '#1a1d21'), box(0.5, 0.3, 2.3, end - 1.75, 0.24, 0, '#1a1d21'));
    } else {
      parts.push(endCap(kind, end, 1));
    }
    details[name] = merge(parts);
  }

  const detailMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.25 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: '#07090c', roughness: 0.05, metalness: 0.4 });
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.4 });
  const lensMaterial = new THREE.MeshStandardMaterial({ color: '#10141a', roughness: 0.08, metalness: 0.6 });

  const windscreen = merge([1, -1].map((side) => patch(kinds.head, {
    ...GLASS, nx: 36, t0: glassTheta, t1: HALF_PI, nt: 18, side, offset: 0.014,
  })));

  // Фары: косые блоки по обе стороны носа, внутри по две линзы.
  const lampStart = (x) => 0.12 + (11.95 - x) * 0.09;
  const housing = merge([1, -1].map((side) => patch(kinds.head, {
    x0: 10.95, x1: 11.95, t0: lampStart, t1: (x) => lampStart(x) + 0.23, nt: 6, nx: 12, side, offset: 0.012,
  })));
  const lampPatches = (x0, x1) => merge([1, -1].map((side) => patch(kinds.head, {
    x0, x1, t0: (x) => lampStart(x) + 0.05, t1: (x) => lampStart(x) + 0.18, nt: 4, nx: 6, side, offset: 0.024,
  })));
  const whiteLamp = lampPatches(11.5, 11.88);
  const redLamp = lampPatches(11.05, 11.32);

  return {
    paintMaterials,
    create(isHead, isTail) {
      const name = isHead ? 'head' : 'mid';
      const group = new THREE.Group();
      const add = (geo, mat, shadow = false) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      add(bodies[name], paintMaterials[name], true);
      const detail = add(details[name], detailMaterial, true);

      const lamps = {};
      if (isHead) {
        add(windscreen, glassMaterial);
        add(housing, lensMaterial);
        lamps.white = new THREE.MeshStandardMaterial({ color: '#dfe6ee', emissive: '#eaf3ff', emissiveIntensity: 0, roughness: 0.2 });
        lamps.red = new THREE.MeshStandardMaterial({ color: '#4a0d10', emissive: '#ff1a1a', emissiveIntensity: 0, roughness: 0.2 });
        add(whiteLamp, lamps.white);
        add(redLamp, lamps.red);
      }
      if (isTail) group.rotation.y = Math.PI;
      return { group, lamps, detail };
    },
    frameMaterial,
    noseTip: HEAD_LENGTH / 2,
  };
}
