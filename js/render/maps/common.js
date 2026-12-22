import { WALL } from '../../content/balance.js';
import { TAU } from '../../sim/math.js';
import { cached, makeCanvas, pixDisk } from '../pixels.js';

export const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Заливка всего поля попиксельно: fillRect на миллион точек слишком медленный */
export function fillGround(g, world, colorAt) {
  const { w, h } = world, img = g.createImageData(w, h), d = img.data;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const c = colorAt(x, y);
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/** Зерно из трёх оттенков */
export const grain = (tones, rnd, p = 0.1) => { const n = rnd.next(); return tones[n < p ? 1 : n < p * 2 ? 2 : 0]; };

export const patches = (world, rnd, n, min, max) => Array.from({ length: n }, () => ({ x: rnd.range(0, world.w), y: rnd.range(0, world.h), r: rnd.range(min, max) }));

/** Точка внутри одного из пятен; край рваный */
export function inPatch(list, x, y, rnd) {
  for (const s of list) {
    const k = ((x - s.x) ** 2 + (y - s.y) ** 2) / (s.r * s.r);
    if (k < 1 && (k < 0.7 || rnd.next() > (k - 0.7) / 0.3)) return true;
  }
  return false;
}

export function cracks(g, world, rnd, n, color) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    let x = rnd.int(0, world.w), y = rnd.int(0, world.h);
    for (let s = rnd.int(8, 34); s > 0; s--) { g.fillRect(x, y, 1, 1); x += rnd.int(-1, 1); y += rnd.int(-1, 1); }
  }
}

export function oldSkids(g, world, rnd, n) {
  g.fillStyle = 'rgba(10,8,16,0.22)';
  for (let i = 0; i < n; i++) {
    let x = rnd.range(60, world.w - 60), y = rnd.range(60, world.h - 60), a = rnd.range(0, TAU);
    const turn = rnd.range(-0.04, 0.04);
    for (let s = rnd.int(40, 120); s > 0; s--) {
      for (const k of [-6, 6]) g.fillRect(Math.round(x - Math.sin(a) * k), Math.round(y + Math.cos(a) * k), 1, 1);
      x += Math.cos(a); y += Math.sin(a); a += turn;
    }
  }
}

export function manholes(g, world, rnd, n) {
  for (let i = 0; i < n; i++) {
    const x = rnd.int(40, world.w - 40), y = rnd.int(40, world.h - 40);
    pixDisk(g, x, y, 7, '#1d1c25'); pixDisk(g, x, y, 6, '#45435a'); pixDisk(g, x, y, 4, '#393748');
    g.fillStyle = '#1d1c25';
    for (let k = -3; k <= 3; k += 2) g.fillRect(x - 3, y + k, 7, 1);
  }
}

export function oilStains(g, world, rnd) {
  for (const o of world.oils) {
    for (let dy = -o.r; dy <= o.r; dy++) {
      for (let dx = -o.r; dx <= o.r; dx++) {
        if (dx * dx + dy * dy > o.r * o.r * rnd.range(0.8, 1)) continue;
        g.fillStyle = rnd.chance(0.06) ? rnd.pick(['#4a4470', '#2a6a7a', '#6a3a6a']) : '#100e17';
        g.fillRect(o.x + dx, o.y + dy, 1, 1);
      }
    }
    pixDisk(g, o.x - o.r * 0.35, o.y - o.r * 0.35, 2, '#4a4a68');
  }
}

/** Стены поля: colorAt(x, y) задаёт рисунок */
export function drawWalls(g, world, colorAt) {
  const { w, h } = world;
  const strip = (x0, y0, sw, sh) => {
    for (let y = y0; y < y0 + sh; y++) for (let x = x0; x < x0 + sw; x++) { g.fillStyle = colorAt(x, y); g.fillRect(x, y, 1, 1); }
  };
  strip(0, 0, w, WALL); strip(0, h - WALL, w, WALL); strip(0, WALL, WALL, h - 2 * WALL); strip(w - WALL, WALL, WALL, h - 2 * WALL);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(WALL, WALL, w - 2 * WALL, 3); g.fillRect(WALL, WALL, 3, h - 2 * WALL);
}
export const hazard = (x, y) => (((x + y) >> 2) & 1 ? '#d0a834' : '#17141f');

const WATER = { sea: ['#1c4a6e', '#225880', '#3a7aa4', '#7ab8d8'], ice: ['#123a5c', '#174668', '#2a6288', '#5a9ec4'] };

function waterTile(tone, f) {
  return cached(`water:${tone}:${f}`, () => {
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d'), [deep, mid, light, foam] = WATER[tone];
    g.fillStyle = deep; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        // периоды кратны 64, поэтому плитка бесшовная
        const wave = Math.sin((y * TAU) / 16 + Math.sin(((x + f * 8) * TAU) / 64) * 1.6);
        const gap = Math.sin((x * 3 * TAU) / 64 + Math.floor(y / 16) * 2.1 - (f * TAU) / 8);
        const col = wave > 0.96 && gap > 0.75 ? foam : wave > 0.9 && gap > 0.1 ? light : wave > 0.1 ? mid : null;
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
    }
    return c;
  });
}

export function drawWater(ctx, world, tone, time) {
  ctx.fillStyle = ctx.createPattern(waterTile(tone, Math.floor(time * 6) % 8), 'repeat');
  ctx.fillRect(-40, -40, world.w + 80, world.h + 80);
}
