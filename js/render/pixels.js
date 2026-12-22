import { TAU } from '../sim/math.js';

// Холсты, кэш спрайтов и пиксельные примитивы.

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

const cache = new Map();
export function cached(key, make) {
  let s = cache.get(key);
  if (!s) { s = make(); cache.set(key, s); }
  return s;
}

/** Спрайт из строк символов: map — символ → цвет, остальное прозрачно */
export function drawGrid(g, rows, map, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = map[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); }
    }
  });
}

export function gridSprite(rows, map) {
  const c = makeCanvas(Math.max(...rows.map(r => r.length)), rows.length);
  drawGrid(c.getContext('2d'), rows, map);
  return c;
}

/**
 * Повёрнутый кадр, посчитанный выборкой ближайшего пикселя.
 * ctx.rotate на холсте с зумом даёт рваные края, а заранее готовые кадры ложатся в сетку пикселей.
 */
export function rotated(src, px, py, angle) {
  const R = Math.ceil(Math.hypot(Math.max(px, src.width - px), Math.max(py, src.height - py))) + 1, S = R * 2;
  const from = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
  const c = makeCanvas(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - R + 0.5, dy = y - R + 0.5;
      const sx = Math.floor(px + dx * ca + dy * sa), sy = Math.floor(py - dx * sa + dy * ca);
      if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
      const i = (sy * src.width + sx) * 4, o = (y * S + x) * 4;
      img.data[o] = from[i]; img.data[o + 1] = from[i + 1]; img.data[o + 2] = from[i + 2]; img.data[o + 3] = from[i + 3];
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Номер ближайшего кадра из n по кругу */
export const frameOf = (angle, n) => ((Math.round((angle / TAU) * n) % n) + n) % n;

export function pixLine(ctx, x0, y0, x1, y1, color, s = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (let i = 0; i < 2000; i++) {
    ctx.fillRect(x0, y0, s, s);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function pixRing(ctx, cx, cy, r, step, color, s = 1) {
  if (r <= 0) return;
  const n = Math.max(12, Math.ceil((TAU * r) / step));
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), s, s);
  }
}

export function pixDisk(ctx, cx, cy, r, color) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}
