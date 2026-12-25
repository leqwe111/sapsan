import * as THREE from 'three';
import { TRACK_SPACING, WIRE_Y } from '../core/constants.js';
import {
  box, canvasTexture, createRandom, cylinder, merge, ribbon, tube,
} from '../core/geometry.js';
import { withSnow } from './shared.js';

const LENGTH = 1800;
const SLEEPER_STEP = 1000 / 1840; // эпюра 1840 шпал на километр
const SLEEPER_RANGE = 260;
const SPAN = 50;
const TRACKS = [0, -TRACK_SPACING];

function gravelTexture() {
  const random = createRandom(5);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5f5b57';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 2.5 + random() * 5;
      const l = 32 + random() * 34;
      // Повтор на краях, чтобы щебень стыковался без шва.
      for (const ox of [0, -w, w]) {
        for (const oy of [0, -h, h]) {
          if (x + ox < -9 || x + ox > w + 9 || y + oy < -9 || y + oy > h + 9) continue;
          ctx.fillStyle = `hsl(${20 + (i % 5) * 6} 7% ${l}%)`;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + i;
            const q = r * (0.7 + ((i * 7 + k * 13) % 10) / 22);
            ctx.lineTo(x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q);
          }
          ctx.fill();
        }
      }
    }
  }, { repeat: true });
}

function sleeperGeometry() {
  const parts = [box(0.26, 0.2, 2.7, 0, -0.27, 0, '#9c9a94')];
  for (const s of [1, -1]) {
    parts.push(
      box(0.2, 0.03, 0.4, 0, -0.165, s * 0.79, '#6a5a4c'),
      cylinder(0.025, 0.06, 'y', 0, -0.13, s * 0.67, '#4a3a2e', 6), cylinder(0.025, 0.06, 'y', 0, -0.13, s * 0.91, '#4a3a2e', 6),
    );
  }
  return merge(parts);
}

/** Опора контактной сети с консолью и изоляторами для одного пути. */
function mastGeometry(side) {
  const z = side * 3.25;
  const reach = side * 0.35;
  const steel = '#9aa3aa';
  return merge([
    cylinder(0.17, 9.0, 'y', 0, 3.5, z, '#b5b6b2', 12, 0.12),
    box(0.7, 0.5, 0.7, 0, -0.75, z, '#8b8b86'),
    tube([0, 6.9, z], [0, 7.35, reach], 0.035, steel), tube([0, 5.7, z], [0, 7.3, reach * 1.4], 0.035, steel),
    tube([0, 6.35, z - side * 1.2], [0, 6.18, -side * 0.5], 0.024, steel),
    tube([0, 6.18, -side * 0.4], [0, WIRE_Y + 0.03, side * 0.28], 0.014, steel),
    cylinder(0.07, 0.42, 'z', 0, 6.92, z - side * 0.42, '#7a2e22', 10), cylinder(0.07, 0.42, 'z', 0, 5.92, z - side * 0.38, '#7a2e22', 10),
    tube([0, 7.35, reach], [0, 7.05, reach * 0.4], 0.03, '#7a2e22'),
  ]);
}

/** Провода одного периода (два пролёта): несущий трос, струны, зигзаг контактного. */
function wireGeometry() {
  const pts = [];
  const steps = 8;
  const zig = (x) => 0.28 * (1 - 2 * Math.abs(((x / SPAN) % 2) - 1)); // ±0,28 м у опор
  const sag = (x) => 7.05 - 1.1 * 4 * ((x % SPAN) / SPAN) * (1 - (x % SPAN) / SPAN);
  for (const z of TRACKS) {
    for (let i = 0; i < steps * 2; i++) {
      const a = (i / steps) * SPAN;
      const b = ((i + 1) / steps) * SPAN;
      const end = (i + 1) % steps === 0 ? 7.05 : sag(b);
      pts.push(a, WIRE_Y, z + zig(a), b, WIRE_Y, z + zig(b), a, sag(a), z, b, end, z);
      if (i % steps) pts.push(a, WIRE_Y, z + zig(a), a, sag(a), z);
    }
  }
  // Питающий провод на внешней стороне опор.
  for (const z of [3.5, -TRACK_SPACING - 3.5]) {
    for (let i = 0; i < steps * 2; i++) {
      const y = (k) => 7.9 - 0.7 * 4 * ((k % steps) / steps) * (1 - (k % steps) / steps);
      pts.push((i / steps) * SPAN, y(i), z, ((i + 1) / steps) * SPAN, y(i + 1), z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function instanced(geometry, material, step, range, zs) {
  const count = Math.ceil((range * 2) / step);
  const mesh = new THREE.InstancedMesh(geometry, material, count * zs.length);
  const m = new THREE.Matrix4();
  let n = 0;
  for (const z of zs) for (let i = 0; i < count; i++) mesh.setMatrixAt(n++, m.makeTranslation(-range + i * step, 0, z));
  return mesh;
}

export function createTrack() {
  const group = new THREE.Group();
  const gravel = gravelTexture();
  const tile = 2.4;
  const bed = new THREE.Mesh(
    ribbon([[4.6, -1.12], [2.5, -0.24], [-TRACK_SPACING - 2.5, -0.24], [-TRACK_SPACING - 4.6, -1.12]], LENGTH, tile),
    withSnow(new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 }), { amount: 0.55 }),
  );
  bed.receiveShadow = true;
  group.add(bed);

  const railProfile = [[0.075, -0.18], [0.075, -0.165], [0.012, -0.14], [0.012, -0.05], [0.036, -0.036], [0.036, -0.004], [0.03, 0]];
  const railSide = new THREE.MeshStandardMaterial({ color: '#6b4a35', roughness: 0.85, metalness: 0.4 });
  const railHead = new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.22, metalness: 0.95 });
  const sides = [];
  const heads = [];
  for (const z of TRACKS) {
    for (const s of [0.79, -0.79]) {
      sides.push(
        ribbon(railProfile, LENGTH, 1).translate(0, 0, z + s),
        ribbon(railProfile.map(([a, y]) => [-a, y]).reverse(), LENGTH, 1).translate(0, 0, z + s),
      );
      heads.push(ribbon([[0.031, 0.001], [-0.031, 0.001]], LENGTH, 1).translate(0, 0, z + s));
    }
  }
  const rails = new THREE.Mesh(merge(sides), railSide);
  rails.receiveShadow = true;
  group.add(rails, new THREE.Mesh(merge(heads), railHead));

  const concrete = withSnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { amount: 0.5 });
  const sleepers = instanced(sleeperGeometry(), concrete, SLEEPER_STEP, SLEEPER_RANGE, TRACKS);
  sleepers.receiveShadow = true;

  const mastMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 });
  // Соседние опоры ставят фиксатор с разных сторон, поэтому период два пролёта.
  const masts = new THREE.Group();
  for (const [geo, z] of [[mastGeometry(1), 0], [mastGeometry(-1), -TRACK_SPACING]]) {
    const mesh = instanced(geo, mastMaterial, SPAN, 800, [z]);
    mesh.castShadow = true;
    masts.add(mesh);
  }
  const wires = new THREE.Group();
  const wireGeo = wireGeometry();
  const wireMaterial = new THREE.LineBasicMaterial({ color: '#23272b' });
  for (let x = -800; x < 800; x += SPAN * 2) {
    const line = new THREE.LineSegments(wireGeo, wireMaterial);
    line.position.x = x;
    wires.add(line);
  }
  group.add(sleepers, masts, wires);

  return {
    group,
    update(distance) {
      gravel.offset.x = (distance / tile) % 1;
      sleepers.position.x = -(distance % SLEEPER_STEP);
      masts.position.x = -(distance % SPAN);
      wires.position.x = -(distance % (SPAN * 2));
    },
  };
}
