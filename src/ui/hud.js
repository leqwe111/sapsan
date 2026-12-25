import './hud.css';
import { MAX_SPEED } from '../core/physics.js';

const CAMERAS = [['orbit', 'Облёт'], ['flyby', 'У пути'], ['cab', 'Кабина'], ['salon', 'Салон'], ['bogie', 'Тележка'], ['pantograph', 'Пантограф']];
const TIMES = [['dawn', 'Утро'], ['day', 'День'], ['sunset', 'Закат'], ['night', 'Ночь']];
const WEATHER = [['clear', 'Ясно'], ['rain', 'Дождь'], ['snow', 'Снег']];

const ARC = { r: 84, from: 140, sweep: 260 };
const polar = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return `${(100 + Math.cos(a) * r).toFixed(2)} ${(100 + Math.sin(a) * r).toFixed(2)}`;
};
const arcPath = `M ${polar(ARC.from, ARC.r)} A ${ARC.r} ${ARC.r} 0 1 1 ${polar(ARC.from + ARC.sweep, ARC.r)}`;

const ticks = Array.from({ length: 26 }, (_, i) => {
  const deg = ARC.from + (ARC.sweep * i) / 25;
  const major = i % 5 === 0;
  const label = major ? `<text x="${polar(deg, 58).split(' ')[0]}" y="${polar(deg, 58).split(' ')[1]}">${i * 10}</text>` : '';
  return `<path class="${major ? 'major' : ''}" d="M ${polar(deg, 76)} L ${polar(deg, major ? 68 : 72)}"/>${label}`;
}).join('');

const choice = (name, title, options) => `
  <fieldset class="choice">
    <legend>${title}</legend>
    ${options.map(([value, label]) => `<label><input type="radio" name="${name}" value="${value}"><span>${label}</span></label>`).join('')}
  </fieldset>`;

const template = `
  <header class="top">
    <h1>Сапсан<small>Пульс Магистрали</small></h1>
    <div class="scene-controls">
      ${choice('camera', 'Камера', CAMERAS)}
      ${choice('time', 'Время суток', TIMES)}
      ${choice('weather', 'Погода', WEATHER)}
    </div>
  </header>

  <section class="dial" aria-label="Спидометр">
    <svg viewBox="0 0 200 178" aria-hidden="true">
      <path class="track" d="${arcPath}" pathLength="100"/>
      <path class="value" d="${arcPath}" pathLength="100" stroke-dasharray="0 200"/>
      <g class="ticks">${ticks}</g>
    </svg>
    <p class="speed"><output data-out="speed">0</output><span>км/ч</span></p>
    <p class="status" data-out="status" role="status"></p>
  </section>

  <section class="switches" aria-label="Оборудование">
    <button type="button" data-toggle="lights"><kbd>L</kbd>Свет</button>
    <button type="button" data-toggle="pantograph"><kbd>P</kbd>Пантограф</button>
    <button type="button" data-toggle="sound"><kbd>M</kbd>Звук</button>
    <button type="button" class="horn" data-horn><kbd>H</kbd>Гудок</button>
  </section>

  <section class="drive" aria-label="Управление тягой">
    <output data-out="lever">0%</output>
    <div class="lever">
      <span class="cap">Тяга</span>
      <input type="range" min="-100" max="100" step="5" value="0" aria-label="Рычаг тяги и тормоза, проценты">
      <span class="cap">Тормоз</span>
    </div>
    <button type="button" class="emergency" data-emergency>Стоп</button>
  </section>

  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
    <div>
      <p class="brand" id="intro-title">Сапсан: <br>Пульс Магистрали</p>
      <button type="button" data-start disabled>Готовим состав…</button>
      <p class="hint">W и S управляют тягой и тормозом, пробел останавливает поезд, C переключает камеры. Мышью можно осмотреться.</p>
    </div>
  </div>`;

/** HUD читает состояние и меняет его через actions. */
export function createHud(root, state, actions) {
  root.innerHTML = template;
  const $ = (selector) => root.querySelector(selector);
  const out = Object.fromEntries([...root.querySelectorAll('[data-out]')].map((el) => [el.dataset.out, el]));
  const lever = $('input[type=range]');
  const arc = $('.dial .value');
  const intro = $('.intro');
  const startButton = $('[data-start]');
  const toggles = [...root.querySelectorAll('[data-toggle]')];
  const radios = [...root.querySelectorAll('input[type=radio]')];
  const behind = [...root.children].filter((el) => el !== intro);
  behind.forEach((el) => { el.inert = true; });

  lever.addEventListener('input', () => {
    // Мягкая фиксация нейтрали.
    const v = Number(lever.value);
    actions.setLever(Math.abs(v) < 8 ? 0 : v / 100);
  });
  toggles.forEach((b) => b.addEventListener('click', () => actions.toggle(b.dataset.toggle)));
  radios.forEach((r) => r.addEventListener('change', () => actions.choose(r.name, r.value)));
  $('[data-emergency]').addEventListener('click', actions.emergency);

  const horn = $('[data-horn]');
  horn.addEventListener('pointerdown', (e) => { horn.setPointerCapture(e.pointerId); actions.horn(true); });
  for (const type of ['pointerup', 'pointercancel', 'blur']) horn.addEventListener(type, () => actions.horn(false));

  const begin = () => {
    intro.classList.add('gone');
    intro.inert = true;
    behind.forEach((el) => { el.inert = false; });
    startButton.blur();
    actions.start();
  };
  startButton.addEventListener('click', begin);

  // Клавиши. На полях ввода стрелки остаются браузеру.
  const cycle = (name, options) => {
    const i = options.findIndex(([value]) => value === state[name]);
    actions.choose(name, options[(i + 1) % options.length][0]);
  };
  const keys = {
    KeyW: () => actions.setLever(state.lever + 0.1), KeyS: () => actions.setLever(state.lever - 0.1), KeyX: () => actions.setLever(0),
    KeyL: () => actions.toggle('lights'), KeyP: () => actions.toggle('pantograph'), KeyM: () => actions.toggle('sound'),
    KeyC: () => cycle('camera', CAMERAS), KeyT: () => cycle('time', TIMES), KeyN: () => cycle('weather', WEATHER),
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !intro.inert) return;
    const onControl = e.target instanceof HTMLButtonElement;
    if (e.code === 'KeyH' || (onControl && e.target === horn && e.code === 'Space')) {
      e.preventDefault();
      if (!e.repeat) actions.horn(true);
    } else if (e.code === 'Space' && !onControl && !(e.target instanceof HTMLInputElement && e.target.type === 'radio')) {
      e.preventDefault();
      actions.emergency();
    } else if (keys[e.code] && (!e.repeat || e.code === 'KeyW' || e.code === 'KeyS')) {
      keys[e.code]();
    }
  });
  addEventListener('keyup', (e) => { if (e.code === 'KeyH' || e.code === 'Space') actions.horn(false); });
  addEventListener('blur', () => actions.horn(false));

  const last = {};
  const changed = (key, value) => (last[key] === value ? false : ((last[key] = value), true));
  const statusText = () => {
    if (state.emergency) return 'Экстренное торможение';
    if (!state.pantograph) return state.speed > 0 ? 'Выбег, токоприёмник опущен' : 'Токоприёмник опущен';
    if (!state.pantographReady) return 'Токоприёмник поднимается';
    if (state.lever < 0 && state.speed > 0) return 'Торможение';
    if (state.lever > 0) return state.speed > MAX_SPEED - 0.8 ? 'Предельная скорость' : 'Тяга';
    return state.speed > 0 ? 'Выбег' : 'Стоянка';
  };

  return {
    ready() {
      startButton.disabled = false;
      startButton.textContent = 'Отправиться';
      startButton.focus();
    },
    fail(message) {
      startButton.hidden = true;
      $('.hint').textContent = message;
    },
    sync() {
      const kmh = Math.round(state.speed * 3.6);
      if (changed('speed', kmh)) {
        out.speed.textContent = kmh;
        arc.setAttribute('stroke-dasharray', `${((state.speed / MAX_SPEED) * 100).toFixed(1)} 200`);
      }
      const lv = Math.round((state.emergency ? -1 : state.lever) * 100);
      if (changed('lever', lv)) {
        lever.value = lv;
        lever.setAttribute('aria-valuetext', lv > 0 ? `тяга ${lv}%` : lv < 0 ? `тормоз ${-lv}%` : 'нейтраль');
        lever.style.setProperty('--tone', lv > 0 ? 'var(--power)' : lv < 0 ? 'var(--brake)' : 'var(--ink)');
        out.lever.textContent = lv === 0 ? 'Нейтраль' : `${Math.abs(lv)}%`;
      }
      const status = statusText();
      if (changed('status', status)) out.status.textContent = status;
      toggles.forEach((b) => {
        const on = state[b.dataset.toggle];
        if (changed(b.dataset.toggle, on)) b.setAttribute('aria-pressed', on);
      });
      radios.forEach((r) => { if (state[r.name] === r.value && !r.checked) r.checked = true; });
    },
  };
}
