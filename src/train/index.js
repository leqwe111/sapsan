import * as THREE from 'three';
import {
  CAR_COUNT, PANTOGRAPH_CARS, SALON_CAR, TRAIN_FRONT_X, carCenterX, isHead,
} from '../core/constants.js';
import { createBogies } from './bogie.js';
import { createCab } from './cab.js';
import { createCarFactory } from './carBody.js';
import { createPantograph, createSparks } from './pantograph.js';
import { createSalon } from './salon.js';

/** Мягкий световой конус прожектора. */
function createBeam() {
  const length = 46;
  const geo = new THREE.CylinderGeometry(5.5, 0.25, length, 28, 1, true).rotateZ(-Math.PI / 2).translate(length / 2, 0, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uPower: { value: 0 } },
    vertexShader: `varying float vX; varying float vRim;
      void main() {
        vX = position.x / ${length.toFixed(1)};
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vRim = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uPower; varying float vX; varying float vRim;
      void main() {
        float a = pow(1.0 - vX, 2.2) * pow(vRim, 1.6) * uPower;
        gl_FragColor = vec4(vec3(0.82, 0.9, 1.0) * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(TRAIN_FRONT_X - 1.1, 1.6, 0);
  mesh.rotation.z = -0.03;
  return mesh;
}

export function createTrain() {
  const group = new THREE.Group();
  const factory = createCarFactory();
  const cars = [];

  for (let i = 0; i < CAR_COUNT; i++) {
    const car = factory.create(isHead(i), i === CAR_COUNT - 1);
    car.group.position.x = carCenterX(i);
    group.add(car.group);
    cars.push(car);
  }

  const bogies = createBogies();
  const pantographs = PANTOGRAPH_CARS.map((i) => {
    const p = createPantograph();
    cars[i].group.add(p.group);
    p.contact.x += carCenterX(i);
    return p;
  });
  const sparks = createSparks();
  const cab = createCab();
  const salon = createSalon();
  cars[0].group.add(cab.group);
  cars[SALON_CAR].group.add(salon.group);

  const beam = createBeam();
  const spot = new THREE.SpotLight('#e4eeff', 0, 260, 0.2, 0.7, 1.1);
  spot.position.set(TRAIN_FRONT_X + 0.2, 2.1, 0);
  spot.target.position.set(TRAIN_FRONT_X + 60, -0.4, 0);
  const inner = new THREE.PointLight('#fff0d8', 0, 16, 1.2);
  group.add(bogies.group, sparks.points, sparks.light, beam, spot, spot.target, inner);

  let time = 0;
  return {
    group,
    /** view: 'cab' | 'salon' | прочее; env: { night, frost, haze } */
    update(dt, state, view, env) {
      time += dt;
      const { speed } = state;
      bogies.update(state.distance);
      pantographs.forEach((p) => p.update(dt, state.pantograph, speed));
      state.pantographReady = pantographs.some((p) => p.touching);
      const flash = sparks.update(dt, pantographs.filter((p) => p.touching).map((p) => p.contact), speed, env.frost);

      // Лёгкая качка кузова на рессорах.
      const sway = Math.min(1, speed / 60);
      cars.forEach((car, i) => {
        car.group.position.y = Math.sin(time * 6.1 + i * 1.7) * 0.004 * sway;
        car.group.rotation.x = Math.sin(time * 2.3 + i * 0.9) * 0.0016 * sway;
      });

      const on = state.lights ? 1 : 0;
      cars[0].lamps.white.emissiveIntensity = on * (2.2 + env.night * 4);
      cars[CAR_COUNT - 1].lamps.red.emissiveIntensity = on * 5;
      beam.material.uniforms.uPower.value = on * (0.02 + 0.2 * env.night + 0.12 * env.haze);
      beam.visible = on > 0 && view !== 'cab';
      spot.intensity = on * (60 + 1400 * env.night);

      const glow = 0.12 + env.night * 1.5;
      factory.paintMaterials.head.emissiveIntensity = glow;
      factory.paintMaterials.mid.emissiveIntensity = glow;

      cab.group.visible = view === 'cab';
      salon.group.visible = view === 'salon';
      if (cab.group.visible) {
        cab.update(dt, state);
        inner.position.set(6.6, 3.5, 0);
        inner.intensity = 1.6 - env.night * 1.25;
      } else if (salon.group.visible) {
        salon.update(dt, state);
        inner.position.set(carCenterX(SALON_CAR) - 3, 3.4, 0);
        inner.intensity = 4;
      } else {
        inner.intensity = 0;
      }
      return { flash };
    },
  };
}
