import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR_COUNT, TRAIN_FRONT_X, TRAIN_REAR_X, carCenterX } from '../src/core/constants.js';
import { MAX_SPEED, stepTrain, traction } from '../src/core/physics.js';
import {
  HEAD_X, LOWER_ARM, UPPER_ARM, solveArms,
} from '../src/train/pantographKinematics.js';

const train = (over = {}) => ({
  speed: 0, distance: 0, accel: 0, force: 0, lever: 0, emergency: false, pantographReady: true, ...over,
});
const run = (state, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepTrain(state, 1 / 60);
  return state;
};

test('на полной тяге поезд доходит до 250 км/ч и не превышает их', () => {
  const s = run(train({ lever: 1 }), 400);
  assert.ok(s.speed > MAX_SPEED * 0.98, `скорость ${s.speed * 3.6}`);
  assert.ok(s.speed <= MAX_SPEED);
});

test('без токоприёмника тяги нет, поезд катится и теряет скорость', () => {
  assert.equal(traction(10, 1, false), 0);
  assert.equal(run(train({ lever: 1, pantographReady: false }), 10).speed, 0);
  assert.ok(run(train({ speed: 40, lever: 1, pantographReady: false }), 10).speed < 40);
});

test('тормоз останавливает поезд, но не разгоняет его назад', () => {
  const s = run(train({ speed: 30, lever: -1 }), 60);
  assert.equal(s.speed, 0);
  assert.ok(s.distance > 0);
});

test('экстренный тормоз сильнее служебного и сбрасывается после остановки', () => {
  const service = run(train({ speed: 60, lever: -1 }), 5);
  const emergency = run(train({ speed: 60, lever: -1, emergency: true }), 5);
  assert.ok(emergency.speed < service.speed);
  assert.equal(run(emergency, 60).emergency, false);
});

test('плечи пантографа сходятся в полозе на любой высоте', () => {
  for (let h = 0.24; h <= 1.4; h += 0.05) {
    const { upper, knee } = solveArms(h);
    assert.ok(Math.abs(Math.hypot(knee.x, knee.y) - LOWER_ARM) < 1e-6);
    assert.ok(Math.abs(knee.x + UPPER_ARM * Math.cos(upper) - HEAD_X) < 1e-6);
    assert.ok(Math.abs(knee.y + UPPER_ARM * Math.sin(upper) - h) < 1e-6);
  }
});

test('состав из десяти вагонов имеет длину около 250 метров', () => {
  assert.equal(CAR_COUNT, 10);
  assert.ok(Math.abs(TRAIN_FRONT_X - TRAIN_REAR_X - 250) < 2);
  for (let i = 1; i < CAR_COUNT; i++) assert.ok(carCenterX(i) < carCenterX(i - 1));
});
