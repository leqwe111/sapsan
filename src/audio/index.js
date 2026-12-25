import { BOGIE_OFFSET, WHEEL_BASE, carCenterX } from '../core/constants.js';

// Весь звук синтезируется. Контекст создаётся по клику: так требуют браузеры.
const JOINT = 25; // длина звена рельса, м
const HORN = { low: 370, high: 466 };

// Смещения осей первых трёх вагонов: их удары слышны рядом с камерой.
const AXLES = [0, 1, 2].flatMap((i) => [BOGIE_OFFSET, -BOGIE_OFFSET].flatMap((o) => [WHEEL_BASE / 2, -WHEEL_BASE / 2].map((w) => carCenterX(i) + o + w)));

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createAudio() {
  let ctx = null;
  let nodes = null;
  let horn = null;
  let muted = false;
  let previous = 0;

  const build = () => {
    ctx = new AudioContext();
    const master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    master.gain.value = 0;
    master.connect(limiter).connect(ctx.destination);
    const cabin = ctx.createBiquadFilter(); // внутри вагона звук глуше
    cabin.type = 'lowpass';
    cabin.frequency.value = 18000;
    cabin.connect(master);

    const noise = noiseBuffer(ctx, 3);
    const noiseLayer = (type, frequency, q = 0.7) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(cabin);
      source.start(0, Math.random() * 2);
      return { filter, gain };
    };

    // Тяговые двигатели: основной тон, гармоники и свист преобразователя.
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 900;
    motorFilter.connect(motorGain).connect(cabin);
    const motors = [[1, 'sawtooth', 0.3], [2.01, 'sawtooth', 0.16], [5.98, 'triangle', 0.13], [12.1, 'sine', 0.05]].map(([ratio, type, level]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      gain.gain.value = level;
      osc.connect(gain).connect(motorFilter);
      osc.start();
      return { osc, ratio };
    });
    const hum = ctx.createOscillator(); // трансформаторный гул на стоянке
    const humGain = ctx.createGain();
    hum.frequency.value = 100;
    humGain.gain.value = 0.025;
    hum.connect(humGain).connect(cabin);
    hum.start();

    nodes = {
      master, cabin, noise, motorGain, motorFilter, motors, humGain,
      rolling: noiseLayer('lowpass', 220), wind: noiseLayer('bandpass', 900, 0.5),
      brake: noiseLayer('bandpass', 2600, 2.5), rain: noiseLayer('highpass', 2400),
    };
  };

  const glide = (param, value, time = 0.12) => param.setTargetAtTime(value, ctx.currentTime, time);

  const strike = (level, delay = 0) => {
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = nodes.noise;
    filter.type = 'bandpass';
    filter.frequency.value = 130 + Math.random() * 50;
    filter.Q.value = 1.6;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.13);
    source.connect(filter).connect(gain).connect(nodes.cabin);
    source.start(t, Math.random() * 2, 0.15);
  };

  const voice = (frequency, t, out) => [1, 1.004, 2.002, 3.01].map((ratio, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i < 2 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(frequency * ratio * 0.97, t);
    osc.frequency.linearRampToValueAtTime(frequency * ratio, t + 0.08);
    gain.gain.value = [0.2, 0.16, 0.1, 0.05][i];
    osc.connect(gain).connect(out);
    osc.start(t);
    return osc;
  });

  return {
    /** Вызывать из обработчика клика или клавиши. */
    start() {
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      glide(nodes.master.gain, muted ? 0 : 0.75, 0.4);
    },
    setMuted(value) {
      muted = value;
      if (ctx) glide(nodes.master.gain, muted ? 0 : 0.75, 0.08);
    },
    /** Двухтональный гудок: низкий тон, через мгновение добавляется высокий. */
    hornOn() {
      if (!ctx || horn) return;
      const t = ctx.currentTime;
      const out = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.85, t + 0.06);
      out.connect(filter).connect(nodes.cabin);
      horn = { out, voices: [...voice(HORN.low, t, out), ...voice(HORN.high, t + 0.22, out)] };
    },
    hornOff() {
      if (!horn) return;
      const t = ctx.currentTime;
      horn.out.gain.cancelScheduledValues(t);
      horn.out.gain.setTargetAtTime(0, t, 0.07);
      horn.voices.forEach((osc) => osc.stop(t + 0.6));
      horn = null;
    },
    /** Треск дуги под токоприёмником. */
    spark(strength) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = nodes.noise;
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      gain.gain.setValueAtTime(0.07 * strength, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.16);
      source.connect(filter).connect(gain).connect(nodes.cabin);
      source.start(t, Math.random() * 2, 0.2);
    },
    update(state, indoors, rain) {
      if (!ctx) return;
      const v = state.speed;
      const r = Math.min(1, v / 69.4);
      const effort = Math.min(1, Math.abs(state.force) / 250e3);
      const braking = state.emergency ? 1 : Math.max(0, -state.lever);

      nodes.motors.forEach(({ osc, ratio }) => glide(osc.frequency, (26 + v * 3.1) * ratio, 0.06));
      glide(nodes.motorFilter.frequency, 420 + v * 26);
      glide(nodes.motorGain.gain, v > 0.05 || effort > 0 ? 0.05 + effort * 0.26 + r * 0.05 + braking * r * 0.12 : 0);
      glide(nodes.humGain.gain, state.pantographReady ? 0.025 : 0);
      glide(nodes.rolling.gain.gain, r * 0.75);
      glide(nodes.rolling.filter.frequency, 120 + v * 7);
      glide(nodes.wind.gain.gain, r * r * 0.32);
      glide(nodes.wind.filter.frequency, 500 + v * 14);
      glide(nodes.brake.gain.gain, v > 0.3 ? braking * 0.05 * (1.2 - r) : 0);
      glide(nodes.rain.gain.gain, rain * 0.055);
      glide(nodes.cabin.frequency, indoors ? 950 : 18000);

      // Каждая ось стучит, когда проходит очередной стык.
      if (v > 0.5 && !muted) {
        let hits = 0;
        for (const x of AXLES) {
          if (Math.floor((state.distance + x) / JOINT) !== Math.floor((previous + x) / JOINT) && hits < 3) {
            strike((0.35 + r * 0.5) * (x > -15 ? 1 : 0.5), hits * 0.012);
            hits++;
          }
        }
      }
      previous = state.distance;
    },
  };
}
