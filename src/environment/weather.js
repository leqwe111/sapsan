import * as THREE from 'three';
import { TRAIN_FRONT_X, TRAIN_REAR_X } from '../core/constants.js';
import { createRandom } from '../core/geometry.js';

const BOX = new THREE.Vector3(70, 26, 50);

// Частицы живут в коробке вокруг камеры и заворачиваются по модулю.
// Внутри габарита поезда осадки не рисуются, поэтому в салоне сухо.
const common = `
  uniform vec3 uCam; uniform vec3 uShift; uniform vec3 uVelocity; uniform float uAmount;
  varying float vAlpha;
  const vec3 BOX = vec3(${BOX.toArray().map((v) => v.toFixed(1)).join(', ')});
  vec3 wrap(vec3 p) { return mod(p + uShift - uCam, BOX) - BOX * 0.5 + uCam; }
  bool insideTrain(vec3 p) {
    return p.x < ${(TRAIN_FRONT_X - 0.6).toFixed(1)} && p.x > ${(TRAIN_REAR_X + 0.6).toFixed(1)} && abs(p.z) < 1.66 && p.y < 4.2 && p.y > 0.2;
  }`;

const rainVertex = `${common}
  attribute float tail;
  void main() {
    vec3 p = wrap(position);
    bool hidden = insideTrain(p) || insideTrain(p - uVelocity * 0.03);
    p -= uVelocity * 0.022 * tail;
    vAlpha = (1.0 - tail) * 0.34 * uAmount;
    gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const snowVertex = `${common}
  uniform float uTime; uniform float uScale;
  void main() {
    vec3 p = wrap(position);
    p.x += sin(uTime * 1.3 + position.z) * 0.3;
    p.z += cos(uTime * 1.1 + position.x) * 0.3;
    bool hidden = insideTrain(p);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vAlpha = 0.85 * uAmount * smoothstep(0.4, 2.0, -mv.z);
    gl_PointSize = clamp(uScale * (0.05 + fract(position.x * 7.3) * 0.05) / max(-mv.z, 0.1), 1.0, 26.0);
    gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
  }`;

export function createWeather() {
  const group = new THREE.Group();
  const random = createRandom(77);
  const shared = {
    uCam: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uScale: { value: 800 },
  };
  const layer = (Type, count, vertexShader, round) => {
    const line = Type === THREE.LineSegments;
    const pos = [];
    const tail = [];
    for (let i = 0; i < count; i++) {
      const p = [random() * BOX.x, random() * BOX.y, random() * BOX.z];
      pos.push(...p);
      tail.push(0);
      if (line) { pos.push(...p); tail.push(1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (line) geo.setAttribute('tail', new THREE.Float32BufferAttribute(tail, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader,
      uniforms: { ...shared, uShift: { value: new THREE.Vector3() }, uVelocity: { value: new THREE.Vector3() }, uAmount: { value: 0 } },
      fragmentShader: `uniform vec3 uColor; varying float vAlpha;
        void main() {
          float a = vAlpha;
          ${round ? 'a *= smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));' : ''}
          gl_FragColor = vec4(uColor, a);
        }`,
    });
    const mesh = new Type(geo, material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };

  const rain = layer(THREE.LineSegments, 5200, rainVertex, false);
  const flakes = layer(THREE.Points, 7000, snowVertex, true);

  const advance = (mesh, amount, vx, vy, vz, dt) => {
    mesh.visible = amount > 0.02;
    const { uShift, uVelocity, uAmount } = mesh.material.uniforms;
    uAmount.value = amount;
    uVelocity.value.set(vx, vy, vz);
    const s = uShift.value.addScaledVector(uVelocity.value, dt);
    s.set(s.x % BOX.x, s.y % BOX.y, s.z % BOX.z);
  };

  return {
    group,
    update(dt, level, speed, camera, skyColor, viewportHeight) {
      shared.uCam.value.copy(camera.position);
      shared.uTime.value += dt;
      shared.uScale.value = viewportHeight;
      shared.uColor.value.copy(skyColor).lerp(new THREE.Color('#ffffff'), 0.35);
      advance(rain, level.rain, -speed, -17, 2.2, dt);
      advance(flakes, level.flakes, -speed - 1, -1.9, 0.9, dt);
    },
  };
}
