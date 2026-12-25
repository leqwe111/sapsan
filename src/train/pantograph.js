import * as THREE from 'three';
import { WIRE_Y } from '../core/constants.js';
import { box, cylinder, merge, paint, smooth, tube } from '../core/geometry.js';
import {
  FOLDED, HEAD_X, LOWER_ARM, UPPER_ARM, solveArms,
} from './pantographKinematics.js';

const BASE_Y = 4.42;
const HEAD_TOP = 0.13; // от шарнира до рабочей поверхности полоза
const RAISED = WIRE_Y - BASE_Y - HEAD_TOP;
const SPARKS = 140;

function insulator(x, z) {
  const parts = [cylinder(0.05, 0.3, 'y', x, 4.24, z, '#6d2f22', 10)];
  for (let i = 0; i < 4; i++) parts.push(cylinder(0.1, 0.022, 'y', x, 4.14 + i * 0.065, z, '#8a3b2a', 14, 0.07));
  return parts;
}

function headGeometry() {
  const parts = [];
  for (const x of [-0.17, 0.17]) {
    parts.push(box(0.055, 0.03, 1.1, x, HEAD_TOP - 0.015, 0, '#1a1b1d'), box(0.07, 0.03, 1.14, x, HEAD_TOP - 0.045, 0, '#a9b0b6'));
    for (const s of [1, -1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, HEAD_TOP - 0.03, s * 0.55), new THREE.Vector3(x, HEAD_TOP - 0.05, s * 0.72),
        new THREE.Vector3(x, HEAD_TOP - 0.15, s * 0.88), new THREE.Vector3(x, HEAD_TOP - 0.29, s * 0.95),
      ]);
      parts.push(paint(new THREE.TubeGeometry(curve, 10, 0.018, 6), '#d9dde0'));
    }
  }
  for (const s of [1, -1]) parts.push(tube([-0.17, HEAD_TOP - 0.05, s * 0.4], [0.17, HEAD_TOP - 0.05, s * 0.4], 0.015, '#a9b0b6'), tube([0, 0, s * 0.3], [0, HEAD_TOP - 0.05, s * 0.4], 0.02, '#a9b0b6'));
  parts.push(cylinder(0.025, 0.64, 'z', 0, 0, 0, '#a9b0b6', 8));
  return merge(parts);
}

const armMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.42 });

export function createPantograph() {
  const group = new THREE.Group();
  const material = armMaterial();
  const mesh = (parts) => {
    const m = new THREE.Mesh(Array.isArray(parts) ? merge(parts) : parts, material);
    m.castShadow = true;
    return m;
  };

  group.add(mesh([
    ...[-0.75, 0.75].flatMap((x) => [-0.55, 0.55].flatMap((z) => insulator(x, z))),
    box(1.75, 0.06, 0.07, 0, BASE_Y - 0.03, 0.55, '#8d959c'), box(1.75, 0.06, 0.07, 0, BASE_Y - 0.03, -0.55, '#8d959c'),
    box(0.07, 0.06, 1.17, -0.75, BASE_Y - 0.03, 0, '#8d959c'), box(0.07, 0.06, 1.17, 0.75, BASE_Y - 0.03, 0, '#8d959c'),
    box(0.12, 0.1, 1.17, 0, BASE_Y - 0.01, 0, '#8d959c'),
    cylinder(0.08, 0.6, 'x', 0.4, BASE_Y + 0.04, 0.28, '#565e66', 12),
  ]));

  const lower = mesh([
    tube([0, 0, 0], [LOWER_ARM, 0, 0], 0.045, '#c9ced3', 10),
    cylinder(0.065, 0.42, 'z', 0, 0, 0, '#9aa1a8', 12), cylinder(0.05, 0.36, 'z', LOWER_ARM, 0, 0, '#9aa1a8', 12),
  ]);
  const upper = mesh([
    tube([0, 0, 0.16], [UPPER_ARM, 0, 0.28], 0.021, '#d6dade'), tube([0, 0, -0.16], [UPPER_ARM, 0, -0.28], 0.021, '#d6dade'),
    tube([UPPER_ARM * 0.45, 0, 0.21], [UPPER_ARM * 0.45, 0, -0.21], 0.014, '#d6dade'),
    tube([UPPER_ARM * 0.45, 0, 0.21], [UPPER_ARM, 0, -0.28], 0.009, '#d6dade'),
  ]);
  const head = mesh(headGeometry());
  lower.position.y = BASE_Y;
  group.add(lower, upper, head);

  let lift = 1;
  let time = 0;
  const pose = (speed) => {
    const bounce = lift === 1 ? Math.sin(time * 9) * 0.006 * Math.min(1, speed / 40) : 0;
    const h = FOLDED + (RAISED - FOLDED) * smooth(0, 1, lift) + Math.min(0, bounce);
    const arms = solveArms(h);
    lower.rotation.z = arms.lower;
    upper.position.set(arms.knee.x, BASE_Y + arms.knee.y, 0);
    upper.rotation.z = arms.upper;
    head.position.set(HEAD_X, BASE_Y + h, 0);
  };
  pose(0);

  return {
    group,
    contact: new THREE.Vector3(HEAD_X, WIRE_Y, 0),
    get touching() { return lift === 1; },
    update(dt, raised, speed) {
      time += dt;
      lift = Math.min(1, Math.max(0, lift + (raised ? dt : -dt) * 0.45));
      pose(speed);
    },
  };
}

/** Искры в точках контакта: один буфер частиц на весь состав и одна вспышка. */
export function createSparks() {
  const position = new Float32Array(SPARKS * 3).fill(-999);
  const color = new Float32Array(SPARKS * 3);
  const velocity = new Float32Array(SPARKS * 3);
  const life = new Float32Array(SPARKS);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.055, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  const light = new THREE.PointLight('#a9cdff', 0, 26, 1.6);
  light.position.set(0, WIRE_Y, 0);
  let cursor = 0;

  const burst = (origin, strength) => {
    const count = 6 + Math.floor(Math.random() * 16 * strength);
    for (let i = 0; i < count; i++) {
      const k = cursor;
      cursor = (cursor + 1) % SPARKS;
      life[k] = 0.25 + Math.random() * 0.5;
      position.set([origin.x, origin.y, origin.z + (Math.random() - 0.5) * 0.4], k * 3);
      velocity.set([(Math.random() - 0.5) * 4, Math.random() * 2.2, (Math.random() - 0.5) * 3], k * 3);
    }
    light.position.copy(origin);
    light.intensity = 60 + 160 * strength;
  };

  return {
    points,
    light,
    /** Возвращает силу вспышки в этом кадре: по ней звучит разряд. */
    update(dt, contacts, speed, frost) {
      let flash = 0;
      const rate = (0.12 + (speed / 70) * 1.6) * (frost ? 2.4 : 1) * (speed > 1 ? 1 : 0);
      for (const c of contacts) {
        if (Math.random() < rate * dt) {
          flash = 0.3 + Math.random() * 0.7;
          burst(c, flash);
        }
      }
      light.intensity *= Math.exp(-dt * 16);
      for (let i = 0; i < SPARKS; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const k = i * 3;
        velocity[k + 1] -= 9.8 * dt;
        // Искра быстро теряет скорость поезда и отстаёт от него.
        position[k] += (velocity[k] - speed * 0.55) * dt;
        position[k + 1] += velocity[k + 1] * dt;
        position[k + 2] += velocity[k + 2] * dt;
        const f = Math.max(0, life[i]) * 5;
        color[k] = f * 1.3;
        color[k + 1] = f * 0.85;
        color[k + 2] = f * 0.5;
        if (life[i] <= 0) position[k + 1] = -999;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      return flash;
    },
  };
}
