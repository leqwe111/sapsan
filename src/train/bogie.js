import * as THREE from 'three';
import {
  BOGIE_OFFSET, CAR_COUNT, WHEEL_BASE, WHEEL_RADIUS, carCenterX,
} from '../core/constants.js';
import { box, cylinder, merge, paint, tube } from '../core/geometry.js';

const STEEL = '#aab0b6';
const DARK = '#2a2e33';
const FRAME = '#3a4047';

/** Колёсная пара: ось, колёса с гребнями, тормозные диски, болты. */
function wheelsetGeometry() {
  const parts = [cylinder(0.085, 2.1, 'z', 0, 0, 0, STEEL, 14)];
  for (const s of [1, -1]) {
    parts.push(
      cylinder(WHEEL_RADIUS, 0.12, 'z', 0, 0, s * 0.81, '#c3c8cd', 36),
      cylinder(WHEEL_RADIUS + 0.03, 0.03, 'z', 0, 0, s * 0.735, '#8b9197', 36),
      cylinder(WHEEL_RADIUS - 0.06, 0.012, 'z', 0, 0, s * 0.875, '#3b4147', 30),
      cylinder(0.15, 0.05, 'z', 0, 0, s * 0.89, '#7d848b', 18),
      cylinder(0.31, 0.05, 'z', 0, 0, s * 0.4, '#83776b', 28),
      cylinder(0.31, 0.05, 'z', 0, 0, s * 0.32, '#83776b', 28),
      cylinder(0.14, 0.2, 'z', 0, 0, s * 0.36, DARK, 14),
    );
    // Болты и балансировочная метка показывают вращение.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push(cylinder(0.022, 0.03, 'z', Math.cos(a) * 0.25, Math.sin(a) * 0.25, s * 0.885, '#cfd4d8', 6));
    }
    parts.push(box(0.1, 0.035, 0.02, 0.33, 0, s * 0.882, '#e9c53a'));
  }
  return merge(parts);
}

function spring(x, y, z, r, height, turns) {
  const pts = [];
  for (let i = 0; i <= turns * 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    pts.push(new THREE.Vector3(x + Math.cos(a) * r, y + (i / (turns * 10)) * height, z + Math.sin(a) * r));
  }
  return paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 10, 0.018, 5), '#c98a1b');
}

function frameGeometry() {
  const half = WHEEL_BASE / 2;
  const parts = [
    box(0.36, 0.2, 2.1, 0, 0.66, 0, FRAME),
    box(0.16, 0.14, 2.1, -0.62, 0.7, 0, FRAME),
    box(0.16, 0.14, 2.1, 0.62, 0.7, 0, FRAME),
    cylinder(0.16, 0.36, 'y', 0, 0.86, 0, DARK, 16),
  ];
  for (const s of [1, -1]) {
    const z = s * 1.1;
    parts.push(
      box(1.35, 0.2, 0.18, 0, 0.58, z, FRAME),
      box(0.5, 0.17, 0.17, -0.86, 0.7, z, FRAME, -0.5),
      box(0.5, 0.17, 0.17, 0.86, 0.7, z, FRAME, 0.5),
      cylinder(0.29, 0.1, 'y', 0, 0.74, z, '#15181b', 22),
      cylinder(0.25, 0.1, 'y', 0, 0.84, z, '#202428', 22),
      cylinder(0.29, 0.1, 'y', 0, 0.94, z, '#15181b', 22),
      // Гаситель виляния и вертикальный гаситель.
      cylinder(0.055, 0.8, 'x', 0.35, 0.76, s * 1.34, '#c4cad0', 10),
      cylinder(0.034, 0.5, 'x', -0.25, 0.76, s * 1.34, '#eceff1', 8),
      tube([0.42, 0.5, s * 1.26], [0.42, 0.96, s * 1.26], 0.04, '#b0342c', 8),
    );
    for (const e of [1, -1]) {
      const x = e * half;
      parts.push(
        box(0.72, 0.15, 0.18, x, 0.84, z, FRAME),
        box(0.3, 0.3, 0.2, x, WHEEL_RADIUS, z, '#4b5259'),
        cylinder(0.13, 0.06, 'z', x, WHEEL_RADIUS, s * 1.22, '#8f969d', 16),
        box(0.62, 0.09, 0.12, x - e * 0.38, 0.46, z, '#4b5259'),
        spring(x - 0.1, 0.61, z, 0.075, 0.17, 4),
        spring(x + 0.1, 0.61, z, 0.075, 0.17, 4),
        tube([x + e * 0.36, 0.8, z], [x + e * 0.5, 0.12, s * 0.8], 0.02, '#8a9198'), // песочница
        box(0.22, 0.2, 0.16, x - e * 0.38, 0.52, s * 0.36, '#8c2b26'), // тормозной клещ
      );
    }
  }
  for (const e of [1, -1]) {
    // Тяговый двигатель с рёбрами и редуктор.
    parts.push(cylinder(0.25, 0.62, 'z', e * 0.72, 0.5, 0.1, '#59616a', 18));
    for (let i = 0; i < 5; i++) parts.push(cylinder(0.275, 0.025, 'z', e * 0.72, 0.5, -0.12 + i * 0.11, '#454c54', 18));
    parts.push(box(0.5, 0.34, 0.16, e * 1.02, 0.48, -0.36, '#454c54'));
  }
  return merge(parts);
}

/** Все тележки состава: два вызова отрисовки на 20 рам и 40 колёсных пар. */
export function createBogies() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.48 });
  const frames = new THREE.InstancedMesh(frameGeometry(), material, CAR_COUNT * 2);
  const wheels = new THREE.InstancedMesh(wheelsetGeometry(), material, CAR_COUNT * 4);
  frames.castShadow = wheels.castShadow = true;
  frames.receiveShadow = wheels.receiveShadow = true;

  const axles = [];
  const m = new THREE.Matrix4();
  let f = 0;
  for (let i = 0; i < CAR_COUNT; i++) {
    for (const o of [BOGIE_OFFSET, -BOGIE_OFFSET]) {
      const x = carCenterX(i) + o;
      frames.setMatrixAt(f++, m.makeTranslation(x, 0, 0));
      axles.push(x + WHEEL_BASE / 2, x - WHEEL_BASE / 2);
    }
  }
  group.add(frames, wheels);

  const update = (distance) => {
    const angle = -((distance / WHEEL_RADIUS) % (Math.PI * 2));
    axles.forEach((x, i) => {
      m.makeRotationZ(angle + i * 0.7).setPosition(x, WHEEL_RADIUS, 0);
      wheels.setMatrixAt(i, m);
    });
    wheels.instanceMatrix.needsUpdate = true;
  };
  update(0);
  wheels.computeBoundingSphere();
  return { group, update };
}
