import * as THREE from 'three';
import { FLOOR_Y, MID_WINDOWS, WINDOW } from '../core/constants.js';
import {
  box, canvasTexture, cylinder, merge, paint,
} from '../core/geometry.js';
import { patch, thetaAtY } from './surface.js';

const KIND = { head: false, arches: false };
const END = 10.3;
const TOP = Math.PI / 2;
const WALL = '#dcdfe1';

function shell() {
  const y = (h) => (x) => thetaAtY(KIND, x, h);
  const parts = [];
  for (const side of [1, -1]) {
    const add = (x0, x1, t0, t1, color, nt = 6, offset = -0.09) => parts.push(
      paint(patch(KIND, { x0, x1, nx: 1, t0, t1, nt, side, offset, inward: true }), color),
    );
    add(-END, END, y(FLOOR_Y), y(1.45), '#59616b', 2);
    add(-END, END, y(1.45), y(WINDOW.bottom), WALL);
    add(-END, END, y(WINDOW.top), TOP, '#eceeef', 14);
    // Простенки между окнами и тёмные рамки.
    const edges = [-END, ...MID_WINDOWS.flatMap((c) => [c - WINDOW.width / 2, c + WINDOW.width / 2]), END];
    for (let i = 0; i < edges.length; i += 2) {
      add(edges[i], edges[i + 1], y(WINDOW.bottom), y(WINDOW.top), WALL);
      if (i) add(edges[i] - 0.04, edges[i] + 0.02, y(WINDOW.bottom), y(WINDOW.top), '#2b3036', 4, -0.1);
      if (i < edges.length - 2) add(edges[i + 1] - 0.02, edges[i + 1] + 0.04, y(WINDOW.bottom), y(WINDOW.top), '#2b3036', 4, -0.1);
    }
    parts.push(
      box(END * 2, 0.03, 0.1, 0, WINDOW.bottom - 0.02, side * 1.48, '#b9bfc4'),
      // Багажная полка с поручнем.
      box(END * 2, 0.025, 0.46, 0, 3.2, side * 1.13, '#a9b3bc'),
      cylinder(0.018, END * 2, 'x', 0, 3.23, side * 0.9, '#e3e7ea', 8),
      box(END * 2, 0.05, 0.03, 0, 3.17, side * 0.9, '#7e8890'),
    );
  }
  return parts;
}

function seatGeometry() {
  const blue = '#2d4468';
  const parts = [
    box(0.48, 0.13, 0.45, 0.02, 1.7, 0, blue), box(0.12, 0.72, 0.45, -0.25, 2.06, 0, blue, 0.16),
    box(0.1, 0.2, 0.36, -0.345, 2.5, 0, '#e4e7ea', 0.16), box(0.03, 0.62, 0.43, -0.33, 2.03, 0, '#c4c9ce', 0.16),
    box(0.02, 0.26, 0.38, -0.36, 1.98, 0, '#8e969d', 0.16), // откидной столик
    box(0.4, 0.04, 0.05, 0.02, 1.93, 0.245, '#3a4047'), box(0.4, 0.04, 0.05, 0.02, 1.93, -0.245, '#3a4047'),
    box(0.3, 0.4, 0.06, 0, 1.45, 0, '#5a626a'),
  ];
  return merge(parts);
}

function endWalls() {
  const parts = [];
  for (const s of [1, -1]) {
    const x = s * END;
    parts.push(
      box(0.06, 2.75, 1.05, x, 2.6, 1.02, '#c9ced2'), box(0.06, 2.75, 1.05, x, 2.6, -1.02, '#c9ced2'),
      box(0.06, 0.8, 1.0, x, 3.72, 0, '#c9ced2'),
      box(0.07, 2.1, 0.05, x, 2.3, 0.5, '#868e95'), box(0.07, 2.1, 0.05, x, 2.3, -0.5, '#868e95'),
      box(0.03, 2.05, 0.95, x + s * 0.05, 2.28, 0, '#39434d'),
      box(0.05, 0.3, 0.03, x - s * 0.02, 2.25, 0.36, '#e3e7ea'),
    );
  }
  return parts;
}

export function createSalon() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02 });
  const room = new THREE.Mesh(merge([
    ...shell(), ...endWalls(),
    box(END * 2, 0.03, 3.0, 0, FLOOR_Y, 0, '#4a5057'), box(END * 2, 0.012, 0.62, 0, FLOOR_Y + 0.02, 0, '#27344b'),
  ]), material);
  group.add(room);

  const rows = 18;
  const seats = new THREE.InstancedMesh(seatGeometry(), material, rows * 4);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (const z of [-1.17, -0.66, 0.66, 1.17]) seats.setMatrixAt(n++, m.makeTranslation(-8.9 + r * 1.05, 0, z));
  }
  group.add(seats);

  const lamps = new THREE.MeshBasicMaterial({ color: '#fff4e0' });
  const strips = new THREE.Mesh(merge([0.62, -0.62].map((z) => box(END * 2 - 0.4, 0.03, 0.12, 0, 3.86, z, '#ffffff'))), lamps);
  group.add(strips);

  const texture = canvasTexture(1024, 160, () => {});
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.15), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  board.position.set(END - 0.04, 3.52, 0);
  board.rotation.y = -Math.PI / 2;
  group.add(board);

  let timer = 1;
  return {
    group,
    update(dt, state) {
      timer += dt;
      if (timer < 0.5) return;
      timer = 0;
      const ctx = texture.image.getContext('2d');
      ctx.fillStyle = '#080b10';
      ctx.fillRect(0, 0, 1024, 160);
      ctx.fillStyle = '#ffb347';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = '600 58px Arial, sans-serif';
      ctx.fillText('Москва → Санкт-Петербург', 512, 48);
      ctx.fillText(`Скорость ${Math.round(state.speed * 3.6)} км/ч`, 512, 116);
      texture.needsUpdate = true;
    },
  };
}
