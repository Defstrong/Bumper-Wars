import { CAR_COLORS, PAL } from '../palette.js';
import { cached, drawGrid, frameOf, makeCanvas, rotated } from '../pixels.js';
import { TAU } from '../../sim/math.js';

// Машины смотрят вправо, 28×16. Сетка — верхняя половина, нижняя отражается с переменой света на тень.
// k контур, b/d/l кузов/тень/свет, w стекло, g блик, h фары, r стопы, s полоса, m металл, x салон

export const CAR_W = 28, CAR_H = 16;
const FRAMES = 32;

const HALF = {
  muscle: [
    '............................',
    '..kkkkkkkkkkkkkkkkkkkkkkk...',
    '.kdbbbbbbbbbbbbbbbbbbbbbbkk.',
    'krbllllllllllllllllllllbbhhk',
    'krbbbkwwwkllllllkwgkbbbbbhhk',
    'kdbbbkwwwkbbbbbbkwwgkbbbbbbk',
    'kdbbbkwwwkbbbbbbkwwwkbmmmbbk',
    'kdssskwwwksssssskwwwksmxxssk',
  ],
  sport: [
    '............................',
    '...kkkkkkkkk....kkkkkk......',
    '.kkkdbbbbbbkkkkkbbbbbbkkkk..',
    'kmkddlllllbbbbbbbllllbbbhhk.',
    'kmkrbbkkkkllllkkkkbbbbbbbhhk',
    'kmkrbkwwwwkbbkwwwgkbbbbbbbbk',
    'kmkdbkxmxwkbbkwwwwgkbbsssbbk',
    'kmkdbkxmxwkbbkwwwwwkbbssssbk',
  ],
  truck: [
    '............................',
    '.kkkkkkkkkkkkkkkkkkkkkkkkk..',
    'kdbbbbbbbbbbbbbbbbbbbbbbbbk.',
    'krbkkkkkkkkkkblllllbbbbbhhmk',
    'krbkxxxxxxxxkbkwwwkgkbbbhhmk',
    'kdbkxmxxxxmxkbkwwwkwgkbbbbmk',
    'kdbkxxxxxxxxkblllbkwwkbkkbmk',
    'kdbkxmxxxxmxkbbbbbkwwkbbbbmk',
  ],
  buggy: [
    '............................',
    '............................',
    '......kkkkkkkkkkkkkkk.......',
    '..kkkkdbbbbbbbbbbbbbbkkkk...',
    '.krmmkkkkkkkbkkkkkkkbllbhhk.',
    '.kmxmkxssxxkbkxssxkgkbbbbhk.',
    '.kmmmkxssxxkbkxssxkwkbbbbbk.',
    '.kmxmmmmmmmmmmmmmmkwkbsssbk.',
  ],
};
const WHEELS = {
  muscle: { rear: 6, front: 21, w: 6, h: 3 },
  sport: { rear: 6, front: 19, w: 6, h: 3 },
  truck: { rear: 6, front: 21, w: 7, h: 3 },
  buggy: { rear: 5, front: 22, w: 7, h: 4 },
};

const FLIP = { l: 'd', g: 'w' };

function bodyMap(color, variant, braking) {
  if (variant === 'burnt') {
    return { k: '#100e14', b: '#2e2a34', d: '#1c1a22', l: '#3c3844', w: '#1a1820', g: '#2a2530', h: '#2a2530', r: '#2a2530', s: '#34303c', m: '#2a2630', x: '#141218', t: '#100e14', T: '#1a1820' };
  }
  const c = CAR_COLORS[color];
  const map = { k: PAL.ink, b: c.b, d: c.d, l: c.l, w: '#25344d', g: '#9ccaf5', h: '#fff6c0', r: braking ? '#ff6a50' : '#8a1f28', s: '#f2f0e6', m: '#8a86a0', x: '#1c1a24', t: '#1a1822', T: '#4e4964' };
  if (variant === 'flash') for (const k in map) if (k !== 'k') map[k] = '#ffffff';
  return map;
}

function drawWheel(g, x, y, w, h, steer, map) {
  // передние колёса поворачиваются сдвигом половинок: на таком размере это читается лучше честного поворота
  const x0 = Math.round(x - w / 2), y0 = y;
  for (let i = 0; i < w; i++) {
    const off = steer ? Math.round((i / (w - 1) - 0.5) * 2 * steer) : 0;
    g.fillStyle = i % 2 ? map.T : map.t;
    g.fillRect(x0 + i, y0 + off, 1, h);
  }
}

function buildCar(model, color, variant, steer, braking, damage) {
  const c = makeCanvas(CAR_W, CAR_H), g = c.getContext('2d');
  const map = bodyMap(color, variant, braking), wh = WHEELS[model], half = HALF[model];
  for (const side of [-1, 1]) {
    const y = side < 0 ? 0 : CAR_H - wh.h;
    drawWheel(g, wh.rear, y, wh.w, wh.h, 0, map);
    drawWheel(g, wh.front, y, wh.w, wh.h, steer, map);
  }
  const lower = [...half].reverse().map(r => r.replace(/[lg]/g, ch => FLIP[ch]));
  drawGrid(g, [...half, ...lower], map);
  if (damage) wear(g, damage);
  return c;
}

/** Повреждения: одинаковые для всех машин точки, чем стадия выше, тем их больше */
function wear(g, stage) {
  const marks = [[8, 3], [15, 12], [22, 5], [4, 9], [18, 3], [11, 12], [24, 10], [13, 4], [20, 11], [6, 12], [16, 7], [23, 7]];
  marks.slice(0, stage * 5).forEach(([x, y], i) => {
    g.fillStyle = '#26222e'; g.fillRect(x, y, stage > 1 ? 3 : 2, 1); g.fillRect(x + 1, y + (i % 2 ? 1 : -1), 1, 1);
    g.fillStyle = '#7d7894'; g.fillRect(x + (i % 2), y, 1, 1);
  });
  if (stage > 1) { g.fillStyle = '#26222e'; g.fillRect(24, 3, 3, 2); g.fillRect(17, 5, 1, 2); g.fillRect(18, 7, 1, 2); }
}

/** @param {{model:string,color:number,variant?:string,steer?:number,braking?:boolean,damage?:number}} o */
export function carFrame(o, angle) {
  const { model, color, variant = 'n', steer = 0, braking = false, damage = 0 } = o;
  const key = `car:${model}:${color}:${variant}:${steer}:${+braking}:${damage}`, f = frameOf(angle, FRAMES);
  return cached(`${key}:${f}`, () => rotated(cached(key, () => buildCar(model, color, variant, steer, braking, damage)), CAR_W / 2, CAR_H / 2, (f / FRAMES) * TAU));
}

export function shadowFrame(model, angle) {
  const f = frameOf(angle, FRAMES);
  return cached(`shadow:${model}:${f}`, () => {
    const src = carFrame({ model, color: 0 }, (f / FRAMES) * TAU), c = makeCanvas(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, c.width, c.height);
    return c;
  });
}

export const CAR_GRIDS = HALF;
