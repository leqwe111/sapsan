import * as THREE from 'three';
import {
  canvasTexture, createRandom, merge, paint,
} from '../core/geometry.js';
import { withSnow } from './shared.js';

/** Атлас: слева ветка берёзы, справа еловая лапа. */
function foliageTexture() {
  const random = createRandom(21);
  return canvasTexture(1024, 512, (ctx) => {
    for (let i = 0; i < 620; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 225;
      ctx.save();
      ctx.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
      ctx.rotate(random() * 6.3);
      ctx.fillStyle = `hsl(${72 + random() * 28} ${38 + random() * 18}% ${26 + random() * 22}%)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 8, 0, 0, 6.3);
      ctx.fill();
      ctx.restore();
    }
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 46; i++) {
        const y = 20 + i * 10.4;
        const reach = 30 + (i / 46) * 205;
        for (const s of [1, -1]) {
          for (let k = 0; k < 9; k++) {
            const t = (k + random()) / 9;
            const x0 = 768 + s * reach * t;
            const y0 = y + t * 34;
            ctx.strokeStyle = `hsl(${128 + random() * 26} ${24 + random() * 14}% ${12 + random() * 15 + pass * 4}%)`;
            ctx.lineWidth = 4 + random() * 3;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0 + s * (8 + random() * 16), y0 + 12 + random() * 16);
            ctx.stroke();
          }
        }
      }
    }
  });
}

function setUv(geo, u0, u1) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
  return geo;
}

/** Нормали от центра кроны делают свет мягким и объёмным. */
function roundNormals(geo, cy, squash = 1) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), (p.getY(i) - cy) * squash + 0.35, p.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

function birchCrown() {
  const random = createRandom(31);
  const quads = [];
  for (let i = 0; i < 20; i++) {
    const t = (i + 0.5) / 20;
    const r = 1.35 * Math.sin(Math.PI * (0.16 + t * 0.8)) ** 0.8;
    const a = i * 2.4;
    const size = 2.5 - t * 0.9;
    const quad = setUv(new THREE.PlaneGeometry(size, size), 0, 0.5);
    quad.rotateX((random() - 0.5) * 1.3).rotateY(a + random());
    quads.push(quad.translate(Math.cos(a) * r * 0.75, 3.3 + t * 5.4, Math.sin(a) * r * 0.75));
  }
  return roundNormals(merge(quads), 5.8, 0.6);
}

function spruceCrown() {
  const quads = [];
  for (let tier = 0; tier < 8; tier++) {
    const t = tier / 7;
    const size = 3.6 * (1 - t) + 0.9;
    const count = tier > 5 ? 3 : 5;
    for (let k = 0; k < count; k++) {
      const quad = setUv(new THREE.PlaneGeometry(size, size), 0.5, 1);
      quad.translate(0, -size / 2, 0).rotateX(-0.62 - (1 - t) * 0.22);
      quads.push(quad.rotateY((k / count) * Math.PI * 2 + tier * 0.7).translate(0, 3.0 + t * 7.9, 0));
    }
  }
  return roundNormals(merge(quads), 3.2, 0.35);
}

function birchTrunk() {
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.CylinderGeometry(0.15 - i * 0.016, 0.166 - i * 0.016, 1.12, 6, 1, true).translate(0, 0.5 + i * 1.12, 0);
    parts.push(paint(seg, i % 2 ? '#d9d8d2' : '#c5c4bd'));
    const mark = new THREE.CylinderGeometry(0.156 - i * 0.016, 0.158 - i * 0.016, 0.1, 6, 1, true).translate(0, 0.85 + i * 1.12, 0);
    parts.push(paint(mark, '#2c2b2a'));
  }
  return merge(parts);
}

const spruceTrunk = () => paint(new THREE.CylinderGeometry(0.03, 0.2, 10, 6, 1, true).translate(0, 5, 0), '#4b382b');

/** Общие для всех участков геометрия и материалы леса. */
export function createForestKit() {
  const leaves = withSnow(new THREE.MeshLambertMaterial({
    map: foliageTexture(), alphaTest: 0.42, side: THREE.DoubleSide,
  }), { amount: 0.75, softNormals: true });
  const bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const kinds = {
    birch: [[birchCrown(), leaves], [birchTrunk(), bark]],
    spruce: [[spruceCrown(), leaves], [spruceTrunk(), bark]],
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  /** trees: [{ x, y, z, scale, turn, tint }] */
  return (kind, trees) => kinds[kind].map(([geo, mat], part) => {
    const mesh = new THREE.InstancedMesh(geo, mat, trees.length);
    trees.forEach((t, i) => {
      q.setFromAxisAngle(up, t.turn);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.scale, t.scale * t.stretch, t.scale)));
      if (part === 0) mesh.setColorAt(i, new THREE.Color().setHSL(0.18 + t.tint * 0.1, 0.25, 0.72 + t.tint * 0.2));
    });
    return mesh;
  });
}
