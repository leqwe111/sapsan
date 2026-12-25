import { createLandscape } from './landscape.js';
import { createSky } from './sky.js';
import { createTrack } from './track.js';
import { createWeather } from './weather.js';

export function createEnvironment(renderer, scene) {
  const sky = createSky(renderer, scene);
  const track = createTrack();
  const landscape = createLandscape();
  const weather = createWeather();
  scene.add(track.group, landscape.group, weather.group);
  return {
    level: sky.level,
    update(dt, state, focus, camera, viewportHeight) {
      sky.update(dt, state, focus, camera);
      track.update(state.distance);
      landscape.update(state.distance, sky.level.night);
      weather.update(dt, sky.level, state.speed, camera, scene.fog.color, viewportHeight);
    },
  };
}
