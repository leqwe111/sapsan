// Однорычажный токоприёмник: по высоте полоза находим положение колена.
export const LOWER_ARM = 1.3;
export const UPPER_ARM = 1.42;
export const HEAD_X = 0.25;
export const FOLDED = 0.24;

/** Углы плеч (рад, от оси X) для полоза в точке (HEAD_X, height). */
export function solveArms(height) {
  const reach = LOWER_ARM + UPPER_ARM - 1e-3;
  const d = Math.min(reach, Math.hypot(HEAD_X, height));
  const base = Math.atan2(height, HEAD_X);
  const cos = (LOWER_ARM ** 2 + d ** 2 - UPPER_ARM ** 2) / (2 * LOWER_ARM * d);
  const lower = base + Math.acos(Math.min(1, Math.max(-1, cos)));
  const knee = { x: LOWER_ARM * Math.cos(lower), y: LOWER_ARM * Math.sin(lower) };
  const upper = Math.atan2(height - knee.y, HEAD_X - knee.x);
  return { lower, upper, knee };
}
