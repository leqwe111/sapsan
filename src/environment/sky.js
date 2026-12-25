import * as THREE from 'three';
import { clamp } from '../core/physics.js';
import { lerp } from '../core/geometry.js';
import { snow } from './shared.js';

const sun = (elevation, azimuth) => new THREE.Vector3().setFromSphericalCoords(
  1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth),
);
const c = (hex) => new THREE.Color(hex);

// Время суток. intensity: солнце или луна, ambient: рассеянный свет неба.
const TIMES = {
  dawn: { dir: sun(9, 62), light: c('#ffc9a0'), intensity: 2.3, ambient: 0.75, top: c('#5f8fc9'), horizon: c('#f3c9b4'), ground: c('#66614f'), night: 0.25, stars: 0, disk: 1 },
  day: { dir: sun(44, 38), light: c('#fff1d8'), intensity: 3.4, ambient: 0.95, top: c('#2b68b8'), horizon: c('#b4d0e6'), ground: c('#6b6e52'), night: 0, stars: 0, disk: 1 },
  sunset: { dir: sun(6, 118), light: c('#ff8a4a'), intensity: 2.5, ambient: 0.6, top: c('#34416f'), horizon: c('#f08a55'), ground: c('#574438'), night: 0.45, stars: 0.15, disk: 1 },
  night: { dir: sun(38, 60), light: c('#8fb0ff'), intensity: 0.45, ambient: 0.22, top: c('#03060f'), horizon: c('#0d1626'), ground: c('#0c0f12'), night: 1, stars: 1, disk: 0.25 },
};

const WEATHER = {
  clear: { cloud: 0.32, overcast: 0, fogNear: 220, fogFar: 1150, snow: 0, rain: 0, flakes: 0, wet: 0 },
  rain: { cloud: 1, overcast: 0.85, fogNear: 40, fogFar: 620, snow: 0, rain: 1, flakes: 0, wet: 1 },
  snow: { cloud: 1, overcast: 0.7, fogNear: 20, fogFar: 430, snow: 1, rain: 0, flakes: 1, wet: 0.2 },
};

const fragmentShader = `
  uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSun; uniform vec3 uLight;
  uniform float uStars; uniform float uCloud; uniform float uOvercast; uniform float uTime; uniform float uDisk;
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec3 col = mix(uHorizon, uTop, pow(h, 0.5));
    float s = max(dot(d, uSun), 0.0);
    float clear = 1.0 - uOvercast;
    col += uLight * (pow(s, 7.0) * 0.16 + pow(s, 90.0) * 0.3) * clear * uDisk;
    if (uStars > 0.0) {
      vec3 g = floor(d * 170.0);
      float star = step(0.9972, hash(g)) * smoothstep(0.5, 0.1, length(fract(d * 170.0) - 0.5));
      col += star * uStars * clear * smoothstep(0.02, 0.25, d.y) * (0.6 + 0.6 * hash(g + 3.0));
    }
    vec2 p = d.xz / (h + 0.12) * 0.9 + vec2(uTime * 0.012, 0.0);
    float n = fbm(p * 1.5);
    float cover = smoothstep(0.72 - uCloud * 0.45, 0.95 - uCloud * 0.35, n) * smoothstep(0.0, 0.2, d.y);
    vec3 cloud = mix(uHorizon, uLight, 0.4 * clear) * (0.82 + 0.5 * (1.0 - n)) ;
    col = mix(col, mix(cloud, uHorizon * (0.75 + n * 0.5), uOvercast), cover * 0.88);
    col += uLight * smoothstep(0.99955, 0.99985, s) * 14.0 * clear * uDisk * (1.0 - cover * 0.8);
    col = mix(col, uGround, smoothstep(0.0, -0.12, d.y));
    gl_FragColor = vec4(col, 1.0);
  }`;

export function createSky(renderer, scene) {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color() }, uStars: { value: 0 },
    uCloud: { value: 0 }, uOvercast: { value: 0 }, uTime: { value: 0 }, uDisk: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1900, 48, 32), material);
  dome.renderOrder = -1;
  dome.frustumCulled = false;

  const light = new THREE.DirectionalLight('#fff', 1);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 40, bottom: -40, near: 1, far: 260 });
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.05;
  const ambient = new THREE.HemisphereLight('#fff', '#555', 1);
  scene.fog = new THREE.Fog('#fff', 100, 1000);
  scene.add(dome, light, light.target, ambient);

  // Отражения берутся с того же неба.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(dome.geometry, material));
  let envTarget = null;

  const now = {
    dir: new THREE.Vector3(), light: new THREE.Color(), top: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(),
  };
  const gray = new THREE.Color();
  const mixGray = (color, amount) => {
    const l = color.r * 0.3 + color.g * 0.55 + color.b * 0.15;
    return color.lerp(gray.setRGB(l * 0.94, l * 0.98, l * 1.04), amount);
  };
  let started = false;
  let envTimer = 0;
  let settle = 1;
  let key = '';

  return {
    /** Текущие погодные величины для остальных модулей. */
    level: { rain: 0, flakes: 0, night: 0, wet: 0, overcast: 0 },
    update(dt, state, focus, camera) {
      const t = TIMES[state.time];
      const w = WEATHER[state.weather];
      const k = started ? 1 - Math.exp(-dt * 1.8) : 1;
      const nextKey = state.time + state.weather;
      if (nextKey !== key) { key = nextKey; settle = 4; }
      started = true;

      for (const name of ['light', 'top', 'horizon', 'ground']) now[name].lerp(t[name], k);
      now.dir.lerp(t.dir, k).normalize();
      for (const name of ['intensity', 'ambient', 'night', 'stars', 'disk']) now[name] = lerp(now[name] ?? t[name], t[name], k);
      for (const name of Object.keys(w)) now[`w_${name}`] = lerp(now[`w_${name}`] ?? w[name], w[name], k);

      const over = now.w_overcast;
      const dim = 1 - over * 0.42;
      uniforms.uTop.value.copy(now.top).lerp(now.horizon, over * 0.8);
      mixGray(uniforms.uTop.value, over * 0.85).multiplyScalar(dim);
      mixGray(uniforms.uHorizon.value.copy(now.horizon), over * 0.85).multiplyScalar(dim);
      uniforms.uGround.value.copy(now.ground).lerp(uniforms.uHorizon.value, now.w_snow * 0.6);
      uniforms.uSun.value.copy(now.dir);
      uniforms.uLight.value.copy(now.light);
      uniforms.uStars.value = now.stars;
      uniforms.uCloud.value = now.w_cloud;
      uniforms.uOvercast.value = over;
      uniforms.uDisk.value = now.disk;
      uniforms.uTime.value += dt;

      light.color.copy(now.light);
      light.intensity = now.intensity * (1 - over * 0.82);
      light.position.copy(focus).addScaledVector(now.dir, 130);
      light.target.position.copy(focus);
      ambient.color.copy(uniforms.uHorizon.value).lerp(uniforms.uTop.value, 0.35);
      ambient.groundColor.copy(uniforms.uGround.value);
      ambient.intensity = now.ambient * (1.5 + over * 0.8);
      scene.fog.color.copy(uniforms.uHorizon.value);
      scene.fog.near = now.w_fogNear;
      scene.fog.far = now.w_fogFar;
      snow.value = clamp(now.w_snow, 0, 1);
      dome.position.copy(camera.position);
      Object.assign(this.level, { rain: now.w_rain, flakes: now.w_flakes, night: now.night, wet: now.w_wet, overcast: over });

      // Карту отражений пересчитываем только во время смены погоды.
      envTimer -= dt;
      if (settle > 0) settle -= dt;
      if (!envTarget || (settle > 0 && envTimer <= 0)) {
        envTimer = 0.35;
        const next = pmrem.fromScene(envScene, 0, 1, 3000);
        scene.environment = next.texture;
        envTarget?.dispose();
        envTarget = next;
      }
      scene.environmentIntensity = 0.75;
    },
  };
}
