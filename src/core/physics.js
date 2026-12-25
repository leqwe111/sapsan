// Продольная динамика поезда. Чистые функции без Three.js, покрыты тестами.
export const MAX_SPEED = 250 / 3.6;

const MASS = 667e3; // кг
const POWER = 8e6; // Вт на ободе колёс
const START_FORCE = 328e3; // Н
const SERVICE_BRAKE = 0.7; // м/с²
const EMERGENCY_BRAKE = 1.2; // м/с²
// Настоящий разгон до 250 км/ч занимает около семи минут, здесь он ускорен.
export const TIME_SCALE = 4;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Сопротивление движению, Н (формула Дэвиса с приближёнными коэффициентами). */
export function resistance(speed) {
  return speed > 0 ? 6e3 + 350 * speed + 12.5 * speed * speed : 0;
}

/** Сила тяги, Н: сначала предел по сцеплению, затем предел по мощности. */
export function traction(speed, lever, powered) {
  if (!powered || lever <= 0) return 0;
  const limit = Math.min(START_FORCE, POWER / Math.max(speed, 1));
  const cutoff = clamp((MAX_SPEED - speed) / 0.8, 0, 1);
  return limit * lever * cutoff;
}

/** Шаг симуляции. Меняет speed, distance, accel и force в переданном состоянии. */
export function stepTrain(state, dt) {
  const { speed } = state;
  const lever = state.emergency ? -1 : clamp(state.lever, -1, 1);
  const force = traction(speed, lever, state.pantographReady);
  const brake = state.emergency ? EMERGENCY_BRAKE : Math.max(0, -lever) * SERVICE_BRAKE;

  let accel = (force - resistance(speed)) / MASS - (speed > 0 ? brake : 0);
  if (speed === 0) accel = Math.max(0, accel);

  const next = clamp(speed + accel * TIME_SCALE * dt, 0, MAX_SPEED);
  state.accel = accel;
  state.force = force;
  state.distance += ((speed + next) / 2) * dt;
  state.speed = next;
  if (next === 0) state.emergency = false;
  return state;
}
