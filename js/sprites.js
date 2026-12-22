'use strict';
// Все спрайты рисуются кодом из пиксельных сеток — без внешних картинок.

const PAL = {
  ink: '#0d0b14', night: '#1e1b2e', slate: '#3b3552', grey: '#6b6680', silver: '#a8a5b8', white: '#f2f0e6',
  red: '#d8433b', darkRed: '#7a1f2b', orange: '#f08a24', yellow: '#f7d34a', green: '#4fae4a', darkGreen: '#2a6b3a',
  blue: '#3a86d4', purple: '#b04fd4', brown: '#a0703e', cyan: '#6ad0d8',
};

// 0–3 — игроки, остальные — боты
const CAR_COLORS = [
  { b: '#d8433b', d: '#7a1f2b', l: '#f59484' },
  { b: '#3a86d4', d: '#23478a', l: '#9ccaf5' },
  { b: '#4fae4a', d: '#2a6b3a', l: '#a5e394' },
  { b: '#f2c230', d: '#a8741a', l: '#fff0a0' },
  { b: '#8a8698', d: '#4e4a60', l: '#cfcbdb' },
  { b: '#b04fd4', d: '#6a2a8a', l: '#e3a6f5' },
  { b: '#f08a24', d: '#9a4a14', l: '#ffc488' },
  { b: '#4ac8c8', d: '#24767a', l: '#b0f2ee' },
  { b: '#e8e4d8', d: '#8c887c', l: '#ffffff' },
  { b: '#a0703e', d: '#5a3c22', l: '#d6a878' },
  { b: '#e05fa0', d: '#8a2a5c', l: '#f7b0d4' },
];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function makeSprite(rows, map) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const c = makeCanvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = map[rows[y][x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}

const spriteCache = new Map();
function cached(key, make) {
  let s = spriteCache.get(key);
  if (!s) { s = make(); spriteCache.set(key, s); }
  return s;
}

// Машины смотрят вправо (угол 0), 20x12, центр (10,6).
// k контур, t/T шина/протектор, w стекло, g блик, h фары, r стопы, b/d/l кузов, s полоса, m металл, x тёмный салон
const CAR_W = 20, CAR_H = 12;
const CAR_MODELS = {
  muscle: [
    '..tTtT......tTtT....',
    '.kkkkkkkkkkkmkkkkkk.',
    'kdddbbbbbbbbbbbbbbhk',
    'rdlbbwwlllllgwwbbbhk',
    'kdbbbwwlllllwwwbbbbk',
    'kdssswwssssswwwsssbk',
    'kdssswwssssswwwsssbk',
    'kdbbbwwdddddwwwbbbbk',
    'rdbbbwwdddddwwwbbbhk',
    'kdddbbbbbbbbbbbbbbhk',
    '.kkkkkkkkkkkmkkkkkk.',
    '..tTtT......tTtT....',
  ],
  sport: [
    '...tTtT.....tTtT....',
    '..kkkkkkkkkkkkmkkkk.',
    '.kdbbbbbbbbbbbbbbbk.',
    'rddbbbwwlllgwwbbbbhk',
    'kdbbbwwwllllwwwbbbbk',
    'kdbsbwwwllllwwwbbsbk',
    'kdbsbwwwllllwwwbbsbk',
    'kdbbbwwwddddwwwbbbbk',
    'rddbbbwwdddwwwbbbbhk',
    '.kdddddddddddddddbk.',
    '..kkkkkkkkkkkkmkkkk.',
    '...tTtT.....tTtT....',
  ],
  truck: [
    '..tTtT.......tTtT...',
    '.kkkkkkkkkkkkkmkkkk.',
    'kbbbbbbbbbbbbbbbbbhk',
    'rbxxxxxxxbwlllwgbbhk',
    'kbxmxxxmxbwlllwwbbbk',
    'kbxxxxxxxbwlllwwbbmk',
    'kbxxxxxxxbwlllwwbbmk',
    'kbxmxxxmxbwdddwwbbbk',
    'rbxxxxxxxbwdddwwbbhk',
    'kdddddddddddddddddhk',
    '.kkkkkkkkkkkkkmkkkk.',
    '..tTtT.......tTtT...',
  ],
  buggy: [
    '..tTtT.......tTtT...',
    '..kkkkkkkkkkkkkkkk..',
    '.kdbbbbbbbbbbbbbbbk.',
    'rdbmmmbxxxxbbwgbbbhk',
    'kdbmmmkxsxxkbwwbbbbk',
    'kdbmmmkxxxxkbwwlllbk',
    'kdbmmmkxxxxkbwwlllbk',
    'kdbmmmkxsxxkbwwbbbbk',
    'rdbmmmbxxxxbbwwbbbhk',
    '.kdddddddddddddddbk.',
    '..kkkkkkkkkkkkkkkk..',
    '..tTtT.......tTtT...',
  ],
};
const MODEL_ORDER = ['muscle', 'sport', 'truck', 'buggy'];

function carSprite(ci, variant = 'n') {
  return cached(`car:${ci}:${variant}`, () => {
    const c = CAR_COLORS[ci];
    let map = {
      k: PAL.ink, t: '#24212e', T: '#45405a', w: '#25344d', g: '#9ccaf5', h: '#fff6c0', r: '#ff5040',
      b: c.b, d: c.d, l: c.l, s: '#f2f0e6', m: '#8a86a0', x: '#1c1a24',
    };
    if (variant === 'flash') {
      for (const k of 'bdlwgsmx') map[k] = '#ffffff';
    }
    if (variant === 'burnt') {
      map = { k: '#100e14', t: '#100e14', T: '#1a1820', w: '#1a1820', g: '#2a2530', h: '#2a2530', r: '#2a2530',
        b: '#2e2a34', d: '#1c1a22', l: '#3c3844', s: '#34303c', m: '#2a2630', x: '#141218' };
    }
    if (variant === 'shadow') {
      map = {};
      for (const k of 'ktTwghrbdlsmx') map[k] = 'rgba(0,0,0,0.35)';
    }
    return makeSprite(CAR_MODELS[MODEL_ORDER[ci % MODEL_ORDER.length]], map);
  });
}

// Башни: база 5x5 + ствол. Ось вращения — центр базы (2,2)
const TURRET_SPECS = {
  mg:       { len: 6, bw: 1 },
  shotgun:  { len: 5, bw: 3, dbl: true },
  rocket:   { len: 6, bw: 3, tip: PAL.red },
  homing:   { len: 5, bw: 3, dbl: true, tip: PAL.orange },
  flame:    { len: 4, bw: 3, tip: PAL.orange },
  mines:    { len: 0, bw: 0, box: true },
  ricochet: { len: 6, bw: 1, tip: PAL.cyan, ring: true },
  rail:     { len: 9, bw: 3, dbl: true, tip: PAL.cyan },
};

function turretSprite(id) {
  return cached('tur:' + id, () => {
    const sp = TURRET_SPECS[id];
    const c = makeCanvas(Math.max(5, sp.len + 5), 5), g = c.getContext('2d');
    if (sp.len > 0) {
      const bh = sp.bw + 2, by = 2 - (bh - 1) / 2, tipX = 3 + sp.len;
      g.fillStyle = PAL.ink; g.fillRect(3, by, sp.len + 2, bh);
      const rows = sp.dbl ? [by + 1, by + 3] : Array.from({ length: sp.bw }, (_, i) => by + 1 + i);
      for (const ry of rows) {
        g.fillStyle = PAL.grey; g.fillRect(3, ry, sp.len + 1, 1);
        if (sp.tip) { g.fillStyle = sp.tip; g.fillRect(tipX, ry, 1, 1); }
      }
      if (sp.ring) { g.fillStyle = PAL.silver; g.fillRect(6, by, 1, bh); }
    }
    g.fillStyle = PAL.ink; g.fillRect(0, 0, 5, 5);
    g.fillStyle = sp.box ? PAL.yellow : PAL.slate; g.fillRect(1, 1, 3, 3);
    g.fillStyle = sp.box ? PAL.ink : PAL.silver; g.fillRect(1, 1, 1, 1);
    if (sp.box) g.fillRect(3, 3, 1, 1);
    return c;
  });
}

const CRATE_STYLE = {
  weapon: { fill: '#a0703e', dark: '#5a3c22', glyph: '?', gc: PAL.yellow },
  repair: { fill: PAL.green, dark: PAL.darkGreen, glyph: '+', gc: PAL.white },
  shield: { fill: PAL.cyan, dark: '#24767a', glyph: 'S', gc: PAL.white },
  nitro:  { fill: PAL.orange, dark: '#9a4a14', glyph: 'N', gc: PAL.white },
  damage: { fill: PAL.purple, dark: '#6a2a8a', glyph: 'X', gc: PAL.white },
};

function crateSprite(kind) {
  return cached('crate:' + kind, () => {
    const st = CRATE_STYLE[kind];
    const c = makeCanvas(11, 11), g = c.getContext('2d');
    g.fillStyle = PAL.ink; g.fillRect(1, 0, 9, 11); g.fillRect(0, 1, 11, 9);
    g.fillStyle = st.dark; g.fillRect(1, 1, 9, 9);
    g.fillStyle = st.fill; g.fillRect(2, 2, 7, 7);
    drawText(g, st.glyph, 4, 3, st.gc);
    return c;
  });
}

function barrelSprite(lit) {
  return cached('barrel:' + lit, () => {
    const c = makeCanvas(9, 9), g = c.getContext('2d');
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const d = Math.hypot(x - 4, y - 4);
        if (d > 4.4) continue;
        let col = d > 3.4 ? PAL.ink : lit ? '#ffffff' : PAL.red;
        if (!lit && d <= 3.4 && x + y < 6) col = '#f07a6a';
        if (!lit && d < 1.2) col = PAL.yellow;
        g.fillStyle = col; g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  });
}

function mineSprite() {
  return cached('mine', () => {
    const c = makeCanvas(7, 7), g = c.getContext('2d');
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const d = Math.hypot(x - 3, y - 3);
        if (d > 3.3) continue;
        g.fillStyle = d > 2.4 ? PAL.ink : PAL.slate;
        g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  });
}

// ---------- Пиксельный шрифт 3x5 ----------
const FONT_SRC = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001110',
  ' ': '000000000000000', ':': '000010000010000', '.': '000000000000010', '!': '010010010000010',
  '?': '110001010000010', '-': '000000111000000', '+': '000010111010000', '/': '001001010100100',
  '<': '001010100010001', '>': '100010001010100', '(': '010100100100010', ')': '010001001001010',
  '%': '101001010100101', ',': '000000000010100', "'": '010010000000000', '=': '000111000111000',
};
const FONT = {};
for (const ch in FONT_SRC) {
  const s = FONT_SRC[ch], px = [];
  for (let i = 0; i < 15; i++) if (s[i] === '1') px.push(i % 3, Math.floor(i / 3));
  FONT[ch] = px;
}

function textWidth(str, scale = 1) {
  return str.length ? (str.length * 4 - 1) * scale : 0;
}

function drawText(ctx, str, x, y, color, scale = 1, align = 'left', shadow = null) {
  str = String(str).toUpperCase();
  const w = textWidth(str, scale);
  if (align === 'center') x -= Math.floor(w / 2);
  else if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y);
  if (shadow) drawText(ctx, str, x + scale, y + scale, shadow, scale);
  ctx.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const g = FONT[str[i]] || FONT['?'];
    for (let j = 0; j < g.length; j += 2) {
      ctx.fillRect(x + (i * 4 + g[j]) * scale, y + g[j + 1] * scale, scale, scale);
    }
  }
}

// ---------- Пиксельные примитивы ----------
function pixLine(ctx, x0, y0, x1, y1, color, s = 1) {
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

function pixRing(ctx, cx, cy, r, step, color, s = 1) {
  if (r <= 0) return;
  const n = Math.max(12, Math.ceil(TAU * r / step));
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), s, s);
  }
}

function pixDisk(ctx, cx, cy, r, color) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}
