// Система координат: X вперёд по ходу, Y вверх от головки рельса, Z вправо.
// Поезд стоит в начале координат, а мир движется ему навстречу.
// Размеры в метрах, близки к ЭВС1, но упрощены для модели.
export const CAR_COUNT = 10;
export const HEAD_LENGTH = 25.5;
export const MID_LENGTH = 24.2;
export const CAR_GAP = 0.6;
export const HALF_WIDTH = 1.63;
export const ROOF_Y = 4.15;
export const FLOOR_Y = 1.25;
export const BOGIE_OFFSET = 8.7;
export const WHEEL_BASE = 2.5;
export const WHEEL_RADIUS = 0.46;
export const WIRE_Y = 5.85;
export const TRACK_SPACING = 4.6;

export const PANTOGRAPH_CARS = [2, 7];
export const SALON_CAR = 1;

export const isHead = (i) => i === 0 || i === CAR_COUNT - 1;

export function carCenterX(i) {
  if (i === 0) return 0;
  const first = -(HEAD_LENGTH / 2 + CAR_GAP + MID_LENGTH / 2);
  if (i < CAR_COUNT - 1) return first - (i - 1) * (MID_LENGTH + CAR_GAP);
  return carCenterX(i - 1) - (MID_LENGTH / 2 + CAR_GAP + HEAD_LENGTH / 2);
}

export const TRAIN_FRONT_X = HEAD_LENGTH / 2;
export const TRAIN_REAR_X = carCenterX(CAR_COUNT - 1) - HEAD_LENGTH / 2;

// Окна пассажирского салона: общие для ливреи и интерьера.
export const WINDOW = { width: 1.6, bottom: 2.1, top: 2.95 };
export const MID_WINDOWS = Array.from({ length: 9 }, (_, i) => -8.4 + i * 2.1);
export const HEAD_WINDOWS = MID_WINDOWS.slice(0, 6);
export const CAB_WINDOW = { x0: 6.0, x1: 7.2, bottom: 2.4, top: 3.05 };
