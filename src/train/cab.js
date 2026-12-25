import * as THREE from 'three';
import { CAB_WINDOW, FLOOR_Y } from '../core/constants.js';
import { MAX_SPEED } from '../core/physics.js';
import {
  box, canvasTexture, cylinder, merge, paint, tube,
} from '../core/geometry.js';
import { glassTheta, patch, thetaAtY } from './surface.js';

const KIND = { head: true, arches: false };
const BACK = 5.4;
const FRONT = 11.95;
const TOP = Math.PI / 2;
const INSET = { offset: -0.07, inward: true };

/** Обшивка повторяет кузов изнутри, с проёмами под лобовое и боковые стёкла. */
function shell() {
  const floor = (x) => thetaAtY(KIND, x, FLOOR_Y);
  const y = (h) => (x) => thetaAtY(KIND, x, h);
  const { x0, x1, bottom, top } = CAB_WINDOW;
  const parts = [];
  for (const side of [1, -1]) {
    const add = (o, color) => parts.push(paint(patch(KIND, { ...INSET, side, ...o }), color));
    add({ x0: x1, x1: FRONT, nx: 64, t0: floor, t1: glassTheta, nt: 14 }, '#aeb5bc');
    add({ x0, x1, nx: 6, t0: floor, t1: y(bottom), nt: 8 }, '#aeb5bc');
    add({ x0, x1, nx: 6, t0: y(top), t1: TOP, nt: 8 }, '#d4d8dc');
    add({ x0: BACK, x1: x0, nx: 4, t0: floor, t1: TOP, nt: 14 }, '#aeb5bc');
    // Чёрные уплотнители стёкол.
    const rim = { ...INSET, side, offset: -0.085 };
    parts.push(
      paint(patch(KIND, { ...rim, x0: 8.76, x1: 11.69, nx: 50, t0: (x) => glassTheta(x) - 0.05, t1: glassTheta, nt: 1 }), '#14171a'),
      paint(patch(KIND, { ...rim, x0, x1, nx: 4, t0: y(bottom - 0.05), t1: y(bottom), nt: 1 }), '#14171a'),
      paint(patch(KIND, { ...rim, x0, x1, nx: 4, t0: y(top), t1: y(top + 0.05), nt: 1 }), '#14171a'),
    );
  }
  return parts;
}

function desk() {
  const shape = new THREE.Shape([
    [8.55, 1.25], [8.55, 1.78], [8.3, 1.9], [8.32, 1.96], [8.86, 2.0], [9.2, 2.34], [9.32, 2.36], [10.9, 2.22], [10.9, 1.25],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }).translate(0, 0, -1.2);
  const parts = [paint(body, '#2c3137')];
  // Приборная рамка, поручни, ряды кнопок.
  for (const s of [1, -1]) {
    parts.push(box(0.4, 0.025, 0.34, 8.6, 2.0, s * 0.62, '#1b1f23'));
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const color = ['#c93434', '#e0b030', '#3f9a5a', '#d7dce0'][(i + j) % 4];
        parts.push(cylinder(0.016, 0.02, 'y', 8.5 + j * 0.075, 2.0, s * (0.88 + i * 0.07), color, 10));
      }
    }
  }
  // Микрофон поездной связи и подстаканник, куда же без него.
  parts.push(
    tube([8.8, 2.0, 0.28], [8.7, 2.24, 0.24], 0.007, '#111'), cylinder(0.018, 0.05, 'y', 8.695, 2.26, 0.238, '#111', 10),
    cylinder(0.042, 0.1, 'y', 8.5, 2.04, -0.36, '#c7ccd1', 18), cylinder(0.034, 0.14, 'y', 8.5, 2.07, -0.36, '#8a4a17', 16),
  );
  return parts;
}

function seat(x, z) {
  return [
    box(0.52, 0.12, 0.54, x, 1.8, z, '#27344f'), box(0.13, 0.78, 0.52, x - 0.29, 2.2, z, '#27344f', 0.12),
    box(0.1, 0.2, 0.3, x - 0.37, 2.68, z, '#1d2740', 0.12),
    box(0.4, 0.05, 0.07, x, 2.05, z + 0.31, '#16191d'), box(0.4, 0.05, 0.07, x, 2.05, z - 0.31, '#16191d'),
    cylinder(0.07, 0.5, 'y', x, 1.5, z, '#5d656d'), cylinder(0.24, 0.05, 'y', x, 1.28, z, '#3d444b', 20),
  ];
}

function lever(color) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(merge([
    tube([0, 0, 0], [0, 0.17, 0], 0.013, '#c8cdd2', 8), cylinder(0.032, 0.13, 'z', 0, 0.18, 0, color, 14),
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }));
  group.add(mesh);
  return group;
}

/** Экраны пульта: тяга слева, скорость в центре, состояние справа. */
function drawScreens(ctx, w, h, s) {
  const kmh = s.speed * 3.6;
  ctx.fillStyle = '#04070b';
  ctx.fillRect(0, 0, w, h);
  const third = w / 3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = (str, x, y, size, color = '#dbe7f3', weight = 600) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px Arial, sans-serif`;
    ctx.fillText(str, x, y);
  };
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = '#1c2733';
    ctx.lineWidth = 6;
    ctx.strokeRect(i * third + 5, 5, third - 10, h - 10);
  }

  text('ТЯГА / ТОРМОЗ', third / 2, 34, 20, '#8296aa');
  const lv = s.emergency ? -1 : s.lever;
  ctx.fillStyle = '#152130';
  ctx.fillRect(70, 62, 60, 230);
  ctx.fillStyle = lv >= 0 ? '#3f8cff' : '#f0a020';
  ctx.fillRect(70, 177 - Math.max(0, lv) * 115, 60, Math.abs(lv) * 115);
  ctx.fillStyle = '#dbe7f3';
  ctx.fillRect(62, 176, 76, 2);
  text(`${Math.round(lv * 100)}%`, 235, 130, 44);
  text(`${Math.round(s.force / 1000)} кН`, 235, 195, 28, '#8fb6e8');
  text(`${s.accel.toFixed(2)} м/с²`, 235, 240, 22, '#8296aa');

  const cx = w / 2;
  const cy = h / 2 + 14;
  const a0 = Math.PI * 0.8;
  const a1 = Math.PI * 2.2;
  for (let v = 0; v <= 250; v += 10) {
    const a = a0 + (a1 - a0) * (v / 250);
    const major = v % 50 === 0;
    ctx.strokeStyle = v > 200 ? '#ff5148' : '#dbe7f3';
    ctx.lineWidth = major ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 138, cy + Math.sin(a) * 138);
    ctx.lineTo(cx + Math.cos(a) * (major ? 116 : 126), cy + Math.sin(a) * (major ? 116 : 126));
    ctx.stroke();
    if (major) text(String(v), cx + Math.cos(a) * 94, cy + Math.sin(a) * 94, 18, '#a9bacb');
  }
  const a = a0 + (a1 - a0) * Math.min(1, s.speed / MAX_SPEED);
  ctx.strokeStyle = '#ff3b30';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
  ctx.lineTo(cx + Math.cos(a) * 134, cy + Math.sin(a) * 134);
  ctx.stroke();
  text(String(Math.round(kmh)), cx, cy, 58, '#fff', 700);
  text('км/ч', cx, cy + 40, 18, '#8296aa');

  const rx = third * 2.5;
  text('СОСТОЯНИЕ', rx, 34, 20, '#8296aa');
  [
    ['Контактная сеть', s.pantographReady ? '3,0 кВ' : 'нет', s.pantographReady],
    ['Прожектор', s.lights ? 'включён' : 'выключен', s.lights],
    ['Экстренный тормоз', s.emergency ? 'АКТИВЕН' : 'готов', !s.emergency],
    ['Пройдено', `${(s.distance / 1000).toFixed(1)} км`, true],
  ].forEach(([label, value, ok], i) => {
    ctx.textAlign = 'left';
    text(label, third * 2 + 28, 92 + i * 56, 20, '#a9bacb');
    ctx.textAlign = 'right';
    text(value, w - 28, 92 + i * 56, 22, ok ? '#6fe0a0' : '#ff7a5c');
  });
}

export function createCab() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
  const wall = [
    box(0.05, 2.9, 3.1, BACK, 2.7, 0, '#9aa2aa'), box(0.03, 2.05, 0.8, BACK + 0.04, 2.3, 0.4, '#c5cace'),
    box(0.05, 0.05, 0.12, BACK + 0.08, 2.25, 0.1, '#53595f'), box(0.04, 1.5, 0.7, BACK + 0.04, 2.3, -0.75, '#474e55'),
  ];
  const room = new THREE.Mesh(merge([
    ...shell(), ...desk(), ...wall, ...seat(7.35, 0), ...seat(6.3, 0.95),
    box(4.4, 0.04, 3.0, 7.4, FLOOR_Y, 0, '#3b4046'),
  ]), material);
  room.receiveShadow = true;
  group.add(room);

  const width = 1152;
  const height = 320;
  const texture = canvasTexture(width, height, () => {});
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.416),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  // Плоскость лежит на скосе пульта (8.86, 2.00) → (9.20, 2.34) лицом к машинисту.
  const normal = new THREE.Vector3(-1, 1, 0).normalize();
  const right = new THREE.Vector3(0, 0, 1);
  screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(normal, right), normal));
  screen.position.set(9.025, 2.175, 0);
  group.add(screen);

  const power = lever('#b3262b');
  const brake = lever('#20252a');
  power.position.set(8.6, 2.01, -0.62);
  brake.position.set(8.6, 2.01, 0.62);
  group.add(power, brake);

  let timer = 1;
  return {
    group,
    update(dt, state) {
      const lv = state.emergency ? -1 : state.lever;
      power.rotation.z = 0.35 - Math.max(0, lv) * 0.85;
      brake.rotation.z = -0.35 + Math.max(0, -lv) * 0.85;
      timer += dt;
      if (timer < 0.1) return;
      timer = 0;
      drawScreens(texture.image.getContext('2d'), width, height, state);
      texture.needsUpdate = true;
    },
  };
}
