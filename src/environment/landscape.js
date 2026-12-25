import * as THREE from 'three';
import { TRACK_SPACING } from '../core/constants.js';
import {
  box, canvasTexture, createRandom, cylinder, lerp, merge, paint, smooth,
} from '../core/geometry.js';
import { createForestKit } from './foliage.js';
import { withSnow } from './shared.js';

const CHUNK = 400;
const COUNT = 5;
const PERIOD = CHUNK * COUNT;
const CENTER_Z = -TRACK_SPACING / 2;
const W = (Math.PI * 2) / PERIOD;

/** Рельеф периодичен по X, поэтому участки стыкуются без шва. */
function height(x, z) {
  const d = Math.abs(z - CENTER_Z);
  const hills = 3.2 * Math.sin(W * 4 * x + z * 0.011) + 2.2 * Math.sin(W * 9 * x - z * 0.023) + 1.6 * Math.sin(z * 0.031 + W * 3 * x);
  const far = 15 + 9 * Math.sin(W * 3 * x + Math.sign(z) * 1.3);
  return -1.14 - 0.5 * smooth(7, 10, d) * (1 - smooth(11, 16, d)) + hills * smooth(20, 130, d) + far * smooth(170, 480, d);
}

const forestNoise = (x, z) => Math.sin(W * 5 * x + z * 0.02) + Math.sin(W * 11 * x - z * 0.035 + 1.7) * 0.7 + Math.sin(z * 0.05 + W * 2 * x) * 0.5;

// Особенности участков: поля, деревня, храм, рощи у самого пути.
const SCENES = [
  { field: 1, fieldColor: '#c2a24c', bales: true, grove: -1 },
  { village: -1, grove: 1 },
  { grove: 1, groveBoth: true, dense: true },
  { village: 1, church: -1, field: -1, fieldColor: '#7d9a45' },
  { field: -1, fieldColor: '#6d5139', grove: 1, dense: true },
];

function grassTexture() {
  const random = createRandom(8);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b9bcae';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 15000; i++) {
      const x = random() * w;
      const y = random() * h;
      const l = 48 + random() * 44;
      ctx.strokeStyle = `hsla(${58 + random() * 45} 16% ${l}% / .6)`;
      ctx.lineWidth = 1 + random() * 1.4;
      const dx = (random() - 0.5) * 7;
      const dy = -3 - random() * 9;
      for (const ox of [0, w, -w]) {
        for (const oy of [0, h]) {
          ctx.beginPath();
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x + ox + dx, y + oy + dy);
          ctx.stroke();
        }
      }
    }
  }, { repeat: true });
}

function terrainGeometry(index, scene) {
  const ds = [0, 6, 8, 10, 12, 16, 22, 30, 42, 58, 78, 105, 140, 185, 240, 310, 400, 520, 700];
  const zs = [...ds.slice(1).reverse().map((d) => -d), ...ds].map((d) => d + CENTER_Z);
  const nx = 32;
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const grass = new THREE.Color('#6f8a42');
  const dry = new THREE.Color('#9a964f');
  const wood = new THREE.Color('#4b5f30');
  const field = new THREE.Color(scene.fieldColor ?? '#ffffff');
  zs.forEach((z, j) => {
    for (let i = 0; i <= nx; i++) {
      const lx = (i / nx) * CHUNK;
      const x = index * CHUNK + lx;
      pos.push(lx, height(x, z), z);
      n.set(height(x - 1, z) - height(x + 1, z), 2, height(x, z - 1) - height(x, z + 1)).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(lx / 8, z / 8);
      c.copy(grass).lerp(dry, 0.5 + 0.5 * Math.sin(W * 7 * x + z * 0.06));
      c.lerp(wood, smooth(0, 0.9, forestNoise(x, z)) * smooth(20, 40, Math.abs(z)));
      if (scene.field && Math.sign(z) === scene.field && Math.abs(z) > 24 && Math.abs(z) < 150 && lx > 20 && lx < 380) c.copy(field);
      col.push(c.r, c.g, c.b);
      if (i && j) {
        const a = (j - 1) * (nx + 1) + i - 1;
        const b = j * (nx + 1) + i - 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function gable(w, h, d, color) {
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  return paint(geo.translate(0, 0, -w / 2).rotateY(Math.PI / 2), color);
}

/** Изба: сруб, двускатная крыша, наличники. Окна уходят в отдельный светящийся меш. */
function izba(x, y, z, turn, random, solid, lit) {
  const wall = ['#7a5232', '#4f7391', '#5c7a50', '#a5823f', '#8b4b38'][Math.floor(random() * 5)];
  const roof = ['#6b2f2a', '#4a4f55', '#3f5a48', '#7b6a58'][Math.floor(random() * 4)];
  const w = 7 + random() * 3;
  const d = 6 + random() * 1.5;
  const place = (g) => g.rotateY(turn).translate(x, y, z);
  const parts = [
    box(w, 0.9, d, 0, 0.1, 0, '#77736c'), box(w, 2.7, d, 0, 1.9, 0, wall),
    gable(w - 0.1, 2.5, d, wall).translate(0, 3.25, 0),
    box(0.6, 1.5, 0.6, w * 0.2, 5.3, 0.7, '#8a4a3a'),
  ];
  const slope = Math.atan2(2.5, d / 2);
  for (const s of [1, -1]) {
    const plate = new THREE.BoxGeometry(w + 0.8, 0.1, Math.hypot(2.5, d / 2) + 0.7);
    plate.rotateX(s * slope).translate(0, 4.45, s * (d / 4 + 0.1));
    parts.push(paint(plate, roof));
    for (let i = -1; i <= 1; i++) {
      parts.push(box(1.25, 1.45, 0.08, i * w * 0.29, 2.05, s * (d / 2 + 0.02), '#e9e7df'));
      lit.push(place(box(0.8, 1.0, 0.1, i * w * 0.29, 2.05, s * (d / 2 + 0.05), '#ffffff')));
    }
  }
  solid.push(...parts.map(place));
  // Забор вдоль участка.
  for (let i = -8; i <= 8; i += 2) solid.push(place(box(1.9, 0.9, 0.05, i, 0.35, d / 2 + 5, '#6d5b48')));
}

function church(x, y, z, solid) {
  const white = '#e9e6dc';
  const gold = '#e3a92c';
  const dome = (cx, cy, r) => {
    const profile = [[0.72, 0], [1, 0.42], [0.96, 0.85], [0.6, 1.35], [0.2, 1.8], [0.04, 2.3], [0, 2.4]];
    solid.push(paint(new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a * r, b * r)), 20).translate(cx, cy, z), gold));
    solid.push(box(0.12, r * 1.2, 0.12, cx, cy + r * 2.9, z, gold), box(0.12, 0.12, r * 0.7, cx, cy + r * 3.05, z, gold));
  };
  solid.push(
    box(11, 9, 11, x, y + 4, z, white), box(12, 0.5, 12, x, y + 8.6, z, '#5d6b63'),
    cylinder(2.3, 5, 'y', x, y + 11, z, white, 16), box(12, 5, 7, x - 11, y + 2, z, white), box(12.4, 0.4, 7.6, x - 11, y + 4.6, z, '#5d6b63'),
    box(5, 15, 5, x - 18, y + 7, z, white), cylinder(1.4, 3, 'y', x - 18, y + 15.8, z, white, 12),
  );
  dome(x, y + 13.4, 2.9);
  dome(x - 18, y + 17.2, 1.7);
}

function createChunk(index, kit, materials) {
  const scene = SCENES[index];
  const random = createRandom(100 + index);
  const group = new THREE.Group();
  const ground = new THREE.Mesh(terrainGeometry(index, scene), materials.ground);
  ground.receiveShadow = true;
  group.add(ground);

  const solid = [];
  const lit = [];
  const wx = index * CHUNK;
  const inField = (x, z, m = 0) => scene.field === Math.sign(z) && Math.abs(z) > 24 - m && Math.abs(z) < 150 + m && x > 20 - m && x < 380 + m;
  const inVillage = (x, z) => (scene.village === Math.sign(z) && Math.abs(z) > 26 && Math.abs(z) < 100 && x > 60 && x < 340)
    || (scene.church === Math.sign(z) && Math.abs(z) > 120 && Math.abs(z) < 190 && x > 150 && x < 260);

  const trees = { birch: [], spruce: [] };
  const plant = (kind, x, z, scale) => trees[kind].push({
    x, z, y: height(wx + x, z) - 0.1, scale, stretch: 0.85 + random() * 0.4, turn: random() * 6.3, tint: random(),
  });

  // Дальний лес: плотность задаёт шум.
  for (let i = 0; i < (scene.dense ? 1500 : 1100); i++) {
    const x = random() * CHUNK;
    const z = (random() < 0.5 ? -1 : 1) * (22 + random() ** 1.5 * 330) + CENTER_Z;
    const f = forestNoise(wx + x, z);
    if (f < 0.15 + random() * 0.5 || inField(x, z, 4) || inVillage(x, z)) continue;
    plant(random() < 0.52 ? 'spruce' : 'birch', x, z, 0.85 + random() * 0.75);
  }
  // Лесополоса вдоль пути.
  if (scene.grove) {
    for (let i = 0; i < 95; i++) {
      const side = scene.groveBoth && i % 2 ? -scene.grove : scene.grove;
      plant(random() < 0.75 ? 'birch' : 'spruce', random() * CHUNK, side * (15 + random() * 9) + CENTER_Z, 0.65 + random() * 0.55);
    }
  }
  // Подлесок у насыпи.
  for (let i = 0; i < 60; i++) plant('birch', random() * CHUNK, (random() < 0.5 ? -1 : 1) * (12.5 + random() * 6) + CENTER_Z, 0.16 + random() * 0.16);

  if (scene.village) {
    for (let i = 0; i < 12; i++) {
      const x = 75 + (i % 6) * 48 + random() * 10;
      const z = scene.village * (i < 6 ? 42 : 76) + random() * 6;
      izba(x, height(wx + x, z) + 0.2, z, (random() - 0.5) * 0.4, random, solid, lit);
    }
    for (let i = 0; i < 26; i++) plant('birch', 65 + random() * 280, scene.village * (56 + random() * 8), 0.45 + random() * 0.4);
  }
  if (scene.church) church(205, height(wx + 205, scene.church * 150) - 0.5, scene.church * 150, solid);
  if (scene.bales) {
    for (let i = 0; i < 22; i++) {
      const x = 35 + random() * 330;
      const z = scene.field * (32 + random() * 100);
      solid.push(cylinder(0.85, 1.3, random() < 0.5 ? 'x' : 'z', x, height(wx + x, z) + 0.8, z, '#cfae58', 14));
    }
  }
  // Пикетные столбики и релейный шкаф.
  for (let x = 50; x < CHUNK; x += 100) solid.push(box(0.16, 1.1, 0.16, x, -0.6, 5.6, '#eceae4'), box(0.17, 0.22, 0.17, x, -0.15, 5.6, '#22252a'));
  solid.push(box(1.1, 1.7, 0.8, 212, -0.3, 6.4, '#a6adb2'));

  const props = new THREE.Mesh(merge(solid), materials.props);
  group.add(props);
  if (lit.length) group.add(new THREE.Mesh(merge(lit), materials.windows));
  for (const [kind, list] of Object.entries(trees)) if (list.length) group.add(...kit(kind, list));
  return group;
}

export function createLandscape() {
  const group = new THREE.Group();
  const materials = {
    ground: withSnow(new THREE.MeshLambertMaterial({ map: grassTexture(), vertexColors: true }), { amount: 0.94 }),
    props: withSnow(new THREE.MeshLambertMaterial({ vertexColors: true }), { amount: 0.9 }),
    windows: new THREE.MeshStandardMaterial({ color: '#1b2430', roughness: 0.15, emissive: '#ffc36b', emissiveIntensity: 0 }),
  };
  const kit = createForestKit();
  const chunks = SCENES.map((_, i) => createChunk(i, kit, materials));
  group.add(...chunks);
  return {
    group,
    update(distance, night) {
      materials.windows.emissiveIntensity = lerp(0, 1.6, night);
      chunks.forEach((chunk, i) => {
        const x = (((i * CHUNK - distance + PERIOD / 2) % PERIOD) + PERIOD) % PERIOD;
        chunk.position.x = x - PERIOD / 2 - CHUNK / 2;
      });
    },
  };
}
