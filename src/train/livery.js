import {
  CAB_WINDOW, HEAD_LENGTH, HEAD_WINDOWS, MID_LENGTH, MID_WINDOWS, WINDOW,
} from '../core/constants.js';
import { canvasTexture, createRandom } from '../core/geometry.js';

// Развёртка борта: вид сбоку. Верхняя половина холста для правого борта (+Z),
// нижняя для левого. По ширине длина вагона, по высоте 0…TEX_HEIGHT метров.
export const TEX_HEIGHT = 4.4;

const C = {
  body: '#e8ecf0', roof: '#aeb6be', belt: '#17398a', beltDark: '#102a68',
  red: '#d9222a', skirt: '#4a515a', seam: 'rgba(30,40,55,.38)', glass: '#0a0f16',
};

/** Рисование в метрах поверх половины холста. */
function sideContext(ctx, width, height, length, half) {
  const sx = width / length;
  const sy = height / 2 / TEX_HEIGHT;
  const oy = half * (height / 2);
  const X = (m) => (m + length / 2) * sx;
  const Y = (m) => oy + (TEX_HEIGHT - m) * sy;
  return {
    X, Y, ctx,
    rect(x0, y0, x1, y1, color) {
      ctx.fillStyle = color;
      ctx.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy);
    },
    round(x0, y0, x1, y1, r, color, stroke) {
      ctx.beginPath();
      ctx.roundRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy, r * sx);
      if (color) { ctx.fillStyle = color; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.5; ctx.stroke(); }
    },
    line(x0, y0, x1, y1, color = C.seam, w = 2) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(X(x0), Y(y0));
      ctx.lineTo(X(x1), Y(y1));
      ctx.stroke();
    },
    text(str, x, y, size, color, font = '900 italic') {
      ctx.save();
      ctx.translate(X(x), Y(y));
      ctx.scale(half ? -1 : 1, sy / sx); // левый борт читается зеркально
      ctx.font = `${font} ${size * sx}px "Arial Black", Arial, sans-serif`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(str, 0, 0);
      ctx.restore();
    },
  };
}

const eachSide = (ctx, w, h, length, draw) => {
  for (const half of [0, 1]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, half * (h / 2), w, h / 2);
    ctx.clip();
    draw(sideContext(ctx, w, h, length, half));
    ctx.restore();
  }
};

/** Синий пояс с красной линией, у головного вагона стекает к носу. */
function drawBelt(s, head, length) {
  const { ctx, X, Y } = s;
  const L = length / 2;
  const band = (top, bottom, color, tipTop, tipBottom) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(X(-L), Y(top));
    if (head) {
      ctx.lineTo(X(L - 6.2), Y(top));
      ctx.bezierCurveTo(X(L - 4), Y(top), X(L - 2.2), Y(tipTop + 0.5), X(L), Y(tipTop));
      ctx.lineTo(X(L), Y(tipBottom));
      ctx.bezierCurveTo(X(L - 2), Y(tipBottom), X(L - 4), Y(bottom), X(L - 6.5), Y(bottom));
    } else {
      ctx.lineTo(X(L), Y(top));
      ctx.lineTo(X(L), Y(bottom));
    }
    ctx.lineTo(X(-L), Y(bottom));
    ctx.fill();
  };
  band(1.86, 1.7, C.red, 1.02, 0.94);
  band(3.12, 1.92, C.belt, 1.32, 1.06);
}

function drawDoor(s, x) {
  s.round(x - 0.48, 1.12, x + 0.48, 3.42, 0.08, null, 'rgba(8,14,26,.75)');
  s.round(x - 0.27, 2.05, x + 0.27, 3.0, 0.1, C.glass);
  s.round(x + 0.34, 1.98, x + 0.42, 2.2, 0.02, '#c9d0d6');
  s.rect(x - 0.48, 1.06, x + 0.48, 1.12, '#e7b92d');
}

function windowsOf(head) {
  const list = (head ? HEAD_WINDOWS : MID_WINDOWS).map((c) => ({
    x0: c - WINDOW.width / 2, x1: c + WINDOW.width / 2, y0: WINDOW.bottom, y1: WINDOW.top,
  }));
  if (head) {
    list.push({ x0: CAB_WINDOW.x0, x1: CAB_WINDOW.x1, y0: CAB_WINDOW.bottom, y1: CAB_WINDOW.top, cab: true });
  }
  return list;
}

function drawLivery(s, head, length, random) {
  const L = length / 2;
  s.rect(-L, 0, L, TEX_HEIGHT, C.body);
  s.rect(-L, 3.86, L, TEX_HEIGHT, C.roof);
  drawBelt(s, head, length);
  s.rect(-L, 0, L, 0.92, C.skirt);
  s.rect(-L, 0.92, L, 0.95, '#2b3036');

  // Стыки панелей, люки и решётки охлаждения.
  for (let x = -L + 2; x < L - (head ? 6 : 1); x += 3.02) {
    s.line(x, 0.95, x, 1.68);
    s.line(x, 0.2, x, 0.92, 'rgba(0,0,0,.5)');
    s.line(x, 3.14, x, 3.84);
  }
  s.line(-L, 3.84, L, 3.84);
  for (const x of [-4.4, 0.6, 3.6]) {
    s.round(x, 0.42, x + 1.3, 0.82, 0.04, '#2d3238');
    for (let i = 1; i < 7; i++) s.line(x + 0.05, 0.42 + i * 0.057, x + 1.25, 0.42 + i * 0.057, '#5b636c', 1.5);
  }

  for (const w of windowsOf(head)) {
    s.round(w.x0 - 0.07, w.y0 - 0.07, w.x1 + 0.07, w.y1 + 0.07, 0.16, C.beltDark);
    s.round(w.x0, w.y0, w.x1, w.y1, 0.12, C.glass);
  }

  if (head) {
    drawDoor(s, -11.3);
    drawDoor(s, 4.55);
    s.text('РЖД', 3.0, 1.34, 0.56, C.red);
    s.text('САПСАН', -3.6, 1.34, 0.48, '#56606c');
    // Крышка автосцепки в носу и её шов.
    s.line(L - 0.62, 0.3, L - 0.62, 1.9, 'rgba(20,30,45,.55)', 3);
  } else {
    drawDoor(s, -10.95);
    drawDoor(s, 10.95);
    s.text('САПСАН', 0, 1.34, 0.48, '#56606c');
  }

  // Лёгкая дорожная пыль внизу борта.
  for (let i = 0; i < 900; i++) {
    const y = 0.25 + random() ** 2 * 1.3;
    s.rect(-L + random() * length, y, -L + random() * length * 0.004 + random() * length, y + 0.012,
      `rgba(70,62,52,${0.02 * random()})`);
  }
}

export function createLivery(head) {
  const length = head ? HEAD_LENGTH : MID_LENGTH;
  const random = createRandom(head ? 11 : 12);

  const map = canvasTexture(4096, 1024, (ctx, w, h) => {
    eachSide(ctx, w, h, length, (s) => drawLivery(s, head, length, random));
  });

  const roughnessMap = canvasTexture(2048, 512, (ctx, w, h) => {
    eachSide(ctx, w, h, length, (s) => {
      s.rect(-length / 2, 0, length / 2, TEX_HEIGHT, 'rgb(0,95,0)');
      s.rect(-length / 2, 0, length / 2, 0.95, 'rgb(0,175,0)');
      s.rect(-length / 2, 3.86, length / 2, TEX_HEIGHT, 'rgb(0,150,0)');
      for (const v of windowsOf(head)) s.round(v.x0, v.y0, v.x1, v.y1, 0.12, 'rgb(0,14,0)');
    });
  }, { srgb: false });

  const emissiveMap = canvasTexture(2048, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    eachSide(ctx, w, h, length, (s) => {
      for (const v of windowsOf(head)) {
        if (v.cab) continue;
        s.round(v.x0, v.y0, v.x1, v.y1, 0.12, '#e8b878');
        // Спинки кресел и пассажиры силуэтами.
        for (let x = v.x0 + 0.2; x < v.x1 - 0.2; x += 0.52) {
          s.round(x, v.y0, x + 0.3, v.y0 + 0.34, 0.08, '#4d3b2c');
          if (random() > 0.45) s.round(x + 0.05, v.y0 + 0.3, x + 0.25, v.y0 + 0.55, 0.1, '#2f241c');
        }
        s.rect(v.x0 + 0.1, v.y1 - 0.12, v.x1 - 0.1, v.y1 - 0.06, '#fff2d8');
      }
    });
  });

  return { map, roughnessMap, emissiveMap };
}
