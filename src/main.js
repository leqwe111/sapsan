import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createAudio } from './audio/index.js';
import { createCameras, isIndoors } from './core/cameras.js';
import { clamp, stepTrain } from './core/physics.js';
import { createEnvironment } from './environment/index.js';
import { createTrain } from './train/index.js';
import { createHud } from './ui/hud.js';

const state = {
  speed: 110 / 3.6, distance: 0, accel: 0, force: 0,
  lever: 0.6, emergency: false,
  pantograph: true, pantographReady: true, lights: true, sound: true,
  camera: 'orbit', time: 'day', weather: 'clear',
};

const audio = createAudio();
const hud = createHud(document.querySelector('#hud'), state, {
  start: () => audio.start(),
  setLever(value) {
    state.emergency = false;
    state.lever = Math.round(clamp(value, -1, 1) * 100) / 100;
  },
  emergency() {
    state.emergency = state.speed > 0;
    state.lever = state.speed > 0 ? -1 : 0;
  },
  toggle(name) {
    state[name] = !state[name];
    if (name === 'sound') audio.setMuted(!state.sound);
  },
  choose(name, value) { state[name] = value; },
  horn(on) { if (on) audio.hornOn(); else audio.hornOff(); },
});

function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  return renderer;
}

function boot() {
  const canvas = document.querySelector('#scene');
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const cameras = createCameras(canvas);
  const { camera } = cameras;
  const environment = createEnvironment(renderer, scene);
  const train = createTrain();
  scene.add(train.group);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.55, 1.1);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let ratio = Math.min(devicePixelRatio, 1.75);
  const resize = () => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    cameras.resize(innerWidth / innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  // На слабых видеокартах снижаем разрешение, а не частоту кадров.
  let slow = 0;
  const adapt = (dt) => {
    slow = dt > 1 / 32 ? slow + dt : Math.max(0, slow - dt * 2);
    if (slow > 2.5 && ratio > 0.7) {
      ratio = Math.max(0.7, ratio * 0.8);
      slow = 0;
      resize();
    }
  };

  const frame = (dt) => {
    stepTrain(state, dt);
    cameras.update(dt, state);
    const { level } = environment;
    const { flash } = train.update(dt, state, state.camera, {
      night: level.night, frost: level.flakes > 0.5, haze: Math.max(level.rain, level.flakes),
    });
    environment.update(dt, state, cameras.focus, camera, innerHeight * ratio);
    const indoors = isIndoors(state.camera);
    renderer.toneMappingExposure = indoors ? 1.05 : 0.92 + level.night * 0.35;
    bloom.strength = 0.22 + level.night * 0.38;
    audio.update(state, indoors, level.rain);
    if (flash) audio.spark(flash);
    hud.sync();
    composer.render(dt);
  };

  let previous = performance.now();
  renderer.setAnimationLoop((now) => {
    const real = Math.max(0, now - previous) / 1000;
    previous = now;
    if (real < 0.25) adapt(real);
    frame(Math.min(real, 0.05));
  });
  if (import.meta.env.DEV) window.sapsan = { state, renderer, scene, camera, controls: cameras.orbit, frame };
}

try {
  boot();
  hud.ready();
} catch (error) {
  console.error(error);
  hud.fail('Не удалось запустить 3D-графику. Включите аппаратное ускорение в настройках браузера или откройте страницу в другом браузере.');
}
