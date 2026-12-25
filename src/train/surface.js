import * as THREE from 'three';
import {
  BOGIE_OFFSET, HALF_WIDTH, HEAD_LENGTH, MID_LENGTH, ROOF_Y,
} from '../core/constants.js';
import { lerp, smooth } from '../core/geometry.js';
import { TEX_HEIGHT } from './livery.js';

// Кузов задан аналитически: сечение-суперэллипс меняется вдоль вагона.
// Из одной функции получаются борта, лобовое стекло, фары и обшивка интерьера.
export const NOSE = 6.5;
const HALF_PI = Math.PI / 2;

export const bodyLength = (kind) => (kind.head ? HEAD_LENGTH : MID_LENGTH);

/** Сечение кузова в точке x. kind: { head, arches }. */
export function section(kind, x) {
  const s = kind.head ? Math.min(1, Math.max(0, (HEAD_LENGTH / 2 - x) / NOSE)) : 1;
  let bottom = lerp(0.72, 0.28, smooth(0, 0.16, s));
  if (kind.arches) {
    const d = Math.abs(Math.abs(x) - BOGIE_OFFSET);
    bottom = lerp(bottom, 1.02, 1 - smooth(1.78, 1.98, d));
  }
  return {
    width: HALF_WIDTH * Math.sin(HALF_PI * Math.min(1, s * 1.12)) ** 0.55,
    top: 1.25 + (ROOF_Y - 1.25) * Math.sin(HALF_PI * s) ** 0.75,
    mid: lerp(1.0, 1.9, smooth(0, 0.7, s)),
    bottom,
    upper: lerp(2, 2.7, s),
    lower: lerp(2.3, 6, smooth(0, 0.5, s)),
  };
}

/** Точка поверхности: theta от -π/2 (низ) до π/2 (конёк), side = ±1. */
export function surfacePoint(kind, x, theta, side, target = new THREE.Vector3()) {
  const c = section(kind, x);
  const t = Math.min(HALF_PI, Math.max(-HALF_PI, theta));
  const up = t >= 0;
  const e = 2 / (up ? c.upper : c.lower);
  const h = up ? c.top - c.mid : c.bottom - c.mid;
  return target.set(
    x,
    c.mid + h * Math.abs(Math.sin(t)) ** e,
    side * c.width * Math.max(0, Math.cos(t)) ** e,
  );
}

/** Угол theta, на котором поверхность проходит высоту y. */
export function thetaAtY(kind, x, y) {
  const c = section(kind, x);
  const up = y >= c.mid;
  const k = Math.min(1, Math.abs(y - c.mid) / (up ? c.top - c.mid : c.mid - c.bottom));
  return (up ? 1 : -1) * Math.asin(k ** ((up ? c.upper : c.lower) / 2));
}

const du = new THREE.Vector3();
const dv = new THREE.Vector3();
const tmp = new THREE.Vector3();

export function surfaceNormal(kind, x, theta, side, target = new THREE.Vector3()) {
  const end = bodyLength(kind) / 2;
  const e = 0.004;
  surfacePoint(kind, Math.min(end, x + e), theta, side, du).sub(surfacePoint(kind, Math.max(-end, x - e), theta, side, tmp));
  surfacePoint(kind, x, Math.min(HALF_PI, theta + e), side, dv).sub(surfacePoint(kind, x, Math.max(-HALF_PI, theta - e), side, tmp));
  target.crossVectors(du, dv).multiplyScalar(side);
  return target.lengthSq() < 1e-16 ? target.set(1, 0, 0) : target.normalize();
}

const at = (v, x) => (typeof v === 'function' ? v(x) : v);

/** Лоскут поверхности между x и theta. Границы theta могут зависеть от x. */
export function patch(kind, {
  xs, x0, x1, nx = 8, t0, t1, nt = 8, side = 1, offset = 0, inward = false,
}) {
  const columns = xs ?? Array.from({ length: nx + 1 }, (_, i) => lerp(x0, x1, i / nx));
  const length = bodyLength(kind);
  const pos = [];
  const nor = [];
  const uv = [];
  const index = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  columns.forEach((x, i) => {
    for (let j = 0; j <= nt; j++) {
      const t = lerp(at(t0, x), at(t1, x), j / nt);
      surfacePoint(kind, x, t, side, p);
      surfaceNormal(kind, x, t, side, n);
      uv.push((x + length / 2) / length, (side > 0 ? 0.5 : 0) + (p.y / TEX_HEIGHT) * 0.5);
      p.addScaledVector(n, offset);
      pos.push(p.x, p.y, p.z);
      nor.push(...n.multiplyScalar(inward ? -1 : 1).toArray());
      if (i && j) {
        const a = (i - 1) * (nt + 1) + j - 1;
        const b = i * (nt + 1) + j - 1;
        if ((side > 0) !== inward) index.push(a, b, a + 1, b, b + 1, a + 1);
        else index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

// Лобовое стекло: общая граница для наружного стекла и проёма в кабине.
export const GLASS = { x0: 8.75, x1: 11.7 };
export function glassTheta(x) {
  const q = Math.min(1, Math.max(0, (x - GLASS.x0) / (GLASS.x1 - GLASS.x0)));
  const round = (1 - Math.abs(2 * q - 1) ** 5) ** 0.4;
  return HALF_PI - (HALF_PI - lerp(0.62, 0.42, q)) * round;
}
