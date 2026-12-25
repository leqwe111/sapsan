import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BOGIE_OFFSET, PANTOGRAPH_CARS, SALON_CAR, TRAIN_REAR_X, carCenterX,
} from './constants.js';
import { clamp } from './physics.js';

const panto = carCenterX(PANTOGRAPH_CARS[0]);
const salon = carCenterX(SALON_CAR);

// at: позиция, look: куда смотрит. Поворот мышью добавляется сверху.
const FIXED = {
  cab: { at: [7.62, 2.9, 0], look: [30, 0.2, 0], fov: 62, near: 0.1, focus: 10, yaw: 2.6, shake: 0.004 },
  salon: { at: [salon - 9.6, 2.72, 0], look: [salon + 6, 2.35, -0.5], fov: 66, near: 0.1, focus: salon, yaw: 3.1, shake: 0.003 },
  bogie: { at: [12.4, 0.75, 4.4], look: [BOGIE_OFFSET - 0.4, 0.75, 0], fov: 42, near: 0.1, focus: BOGIE_OFFSET, yaw: 0.8, shake: 0.006 },
  pantograph: { at: [panto + 5.2, 5.3, 2.7], look: [panto - 0.6, 5.1, 0], fov: 46, near: 0.1, focus: panto, yaw: 0.9, shake: 0.006 },
};

export const CAMERAS = ['orbit', 'flyby', 'cab', 'salon', 'bogie', 'pantograph'];
export const isIndoors = (name) => name === 'cab' || name === 'salon';

export function createCameras(canvas) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 2400);
  const orbit = new OrbitControls(camera, canvas);
  Object.assign(orbit, {
    enableDamping: true, dampingFactor: 0.06, minDistance: 5, maxDistance: 160, maxPolarAngle: 1.62, zoomSpeed: 0.7,
  });
  camera.position.set(29, 4.6, 14.5);
  orbit.target.set(3.5, 2.1, 0);
  const saved = camera.position.clone();
  const focus = new THREE.Vector3();
  const look = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  let current = '';
  let yaw = 0;
  let pitch = 0;
  let flyX = 0;
  let time = 0;
  let drag = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (FIXED[current]) {
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const view = FIXED[current];
    if (!drag || !view) return;
    yaw = clamp(yaw + (e.clientX - drag.x) * 0.0035, -view.yaw, view.yaw);
    pitch = clamp(pitch + (e.clientY - drag.y) * 0.003, -0.7, 0.7);
    drag = { x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });

  const select = (name) => {
    if (current === 'orbit') saved.copy(camera.position);
    current = name;
    yaw = pitch = 0;
    flyX = 95;
    orbit.enabled = name === 'orbit';
    camera.fov = FIXED[name]?.fov ?? (name === 'flyby' ? 38 : 45);
    camera.near = FIXED[name]?.near ?? 0.3;
    camera.up.set(0, 1, 0);
    if (name === 'orbit') camera.position.copy(saved);
    camera.updateProjectionMatrix();
  };

  return {
    camera,
    orbit,
    focus,
    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    update(dt, state) {
      time += dt;
      if (state.camera !== current) select(state.camera);
      const view = FIXED[current];
      const rush = Math.min(1, state.speed / 69);

      if (current === 'orbit') {
        orbit.update();
        camera.position.y = Math.max(camera.position.y, 0.4);
        focus.copy(orbit.target);
      } else if (current === 'flyby') {
        // Камера стоит у пути и ждёт, пока состав пройдёт мимо.
        flyX -= Math.max(state.speed, 6) * dt;
        if (flyX < TRAIN_REAR_X - 60) flyX = 130;
        camera.position.set(flyX, 1.5, 9.2);
        look.set(clamp(flyX - 14, TRAIN_REAR_X, 10), 2.3, 0);
        camera.lookAt(look);
        focus.set(clamp(flyX - 12, TRAIN_REAR_X, 12), 0, 0);
      } else {
        camera.position.fromArray(view.at);
        camera.position.y += Math.sin(time * 31) * Math.sin(time * 7.3) * view.shake * rush;
        camera.position.z += Math.sin(time * 23) * Math.sin(time * 4.1) * view.shake * rush;
        camera.lookAt(look.fromArray(view.look));
        euler.setFromQuaternion(camera.quaternion);
        euler.y += yaw;
        euler.x = clamp(euler.x + pitch, -1.3, 1.3);
        camera.quaternion.setFromEuler(euler);
        focus.set(view.focus, 0, 0);
      }
    },
  };
}
