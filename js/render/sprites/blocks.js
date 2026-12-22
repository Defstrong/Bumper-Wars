import { PAL } from '../palette.js';
import { pixDisk } from '../pixels.js';

// Препятствия рисуются в слой props один раз. rnd — генератор карты, чтобы вид зависел только от seed.

const CONTAINERS = [
  { base: '#9a4234', light: '#cc6c4c', dark: '#5e2822' },
  { base: '#33659c', light: '#5490c8', dark: '#1f3e62' },
  { base: '#44763f', light: '#649c56', dark: '#2a4a2a' },
  { base: '#b88020', light: '#e0aa3c', dark: '#744f12' },
];

function box(g, x, y, w, h, base, light, dark) {
  g.fillStyle = PAL.ink; g.fillRect(x, y, w, h);
  g.fillStyle = base; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = light; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
  g.fillStyle = dark; g.fillRect(x + 1, y + h - 2, w - 2, 1); g.fillRect(x + w - 2, y + 1, 1, h - 2);
}

/** Круглая крона или камень: свет сверху-слева с шумом */
function blob(g, cx, cy, r, tones, rnd) {
  pixDisk(g, cx + 3, cy + 4, r, 'rgba(0,0,0,0.35)');
  pixDisk(g, cx, cy, r, PAL.ink);
  for (let dy = -r + 1; dy < r; dy++) {
    for (let dx = -r + 1; dx < r; dx++) {
      if (dx * dx + dy * dy > (r - 1) * (r - 1)) continue;
      const lt = (-dx - dy) / (r * 1.9) + rnd.range(-0.22, 0.22);
      g.fillStyle = lt > 0.35 ? tones[0] : lt > 0 ? tones[1] : lt > -0.35 ? tones[2] : tones[3];
      g.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

const DRAW = {
  tree(g, b, rnd, theme) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (!theme.snow) { blob(g, cx, cy, 12, ['#8ad062', '#58a44a', '#3f823c', '#2c5e30'], rnd); return; }
    // ель сверху: ярусы, припорошенные снегом
    blob(g, cx, cy, 12, ['#4a8a6a', '#33705a', '#285a4a', '#1c4238'], rnd);
    for (const [r, c] of [[9, '#e8f2f8'], [7, '#33705a'], [5, '#e8f2f8'], [3, '#4a8a6a']]) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, k = i % 3 ? r : r + 2;
        g.fillStyle = c; g.fillRect(Math.round(cx + Math.cos(a) * k), Math.round(cy + Math.sin(a) * k), 2, 1);
      }
    }
    g.fillStyle = '#ffffff'; g.fillRect(cx - 1, cy - 1, 3, 3);
  },

  rock(g, b, rnd, theme) {
    const r = b.w / 2;
    blob(g, b.x + r, b.y + r, r, theme.snow ? ['#ffffff', '#dce8f0', '#8a96aa', '#5a6478'] : ['#b4b1c4', '#8a86a0', '#6b6680', '#4a4660'], rnd);
  },

  tires(g, b) {
    const { x, y } = b;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 3, y + 3, 15, 15);
    for (const [ox, oy] of [[0, 0], [8, 0], [0, 8], [8, 8], [4, 4]]) {
      pixDisk(g, x + ox + 4, y + oy + 4, 4, PAL.ink);
      pixDisk(g, x + ox + 4, y + oy + 4, 3, ox === 4 ? '#c8443c' : '#3f3b4c');
      pixDisk(g, x + ox + 4, y + oy + 4, 1, PAL.ink);
      g.fillStyle = ox === 4 ? '#f59484' : '#6b6780'; g.fillRect(x + ox + 2, y + oy + 2, 2, 1);
    }
  },

  jersey(g, b) {
    const { x, y, w, h } = b, wide = w >= h;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 2, y + 3, w, h);
    box(g, x, y, w, h, '#c0bcb0', '#f0ece0', '#7e7a6c');
    for (let i = 4; i < (wide ? w : h) - 6; i += 16) {
      g.fillStyle = PAL.red;
      if (wide) g.fillRect(x + i, y + 2, 8, h - 4); else g.fillRect(x + 2, y + i, w - 4, 8);
      g.fillStyle = '#f07a6a';
      if (wide) g.fillRect(x + i, y + 2, 8, 1); else g.fillRect(x + 2, y + i, 1, 8);
    }
  },

  container(g, b) {
    const { x, y, w, h } = b, st = CONTAINERS[b.look % CONTAINERS.length], wide = w >= h;
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x + 4, y + 5, w, h);
    box(g, x, y, w, h, st.base, st.light, st.dark);
    for (let i = 3; i < (wide ? w : h) - 8; i += 4) {
      g.fillStyle = st.dark; if (wide) g.fillRect(x + i, y + 2, 1, h - 4); else g.fillRect(x + 2, y + i, w - 4, 1);
      g.fillStyle = st.light; if (wide) g.fillRect(x + i + 1, y + 2, 1, h - 4); else g.fillRect(x + 2, y + i + 1, w - 4, 1);
    }
    // угловые фитинги, полоса и торец с запорами
    g.fillStyle = PAL.silver;
    for (const [cx, cy] of [[1, 1], [w - 4, 1], [1, h - 4], [w - 4, h - 4]]) g.fillRect(x + cx, y + cy, 3, 3);
    g.fillStyle = PAL.ink;
    if (wide) {
      g.fillRect(x + w - 8, y + 1, 1, h - 2);
      g.fillStyle = '#e8e4d8'; g.fillRect(x + 10, y + h / 2 - 3, 18, 6);
      g.fillStyle = st.dark; g.fillRect(x + 12, y + h / 2 - 1, 14, 2);
    } else {
      g.fillRect(x + 1, y + h - 8, w - 2, 1);
      g.fillStyle = '#e8e4d8'; g.fillRect(x + w / 2 - 3, y + 10, 6, 18);
      g.fillStyle = st.dark; g.fillRect(x + w / 2 - 1, y + 12, 2, 14);
    }
  },

  building(g, b, rnd) {
    const { x, y, w, h } = b;
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x + 5, y + 6, w, h);
    box(g, x, y, w, h, '#565268', '#9a96b0', '#3e3a50');
    g.fillStyle = '#767190';
    g.fillRect(x + 1, y + 1, w - 2, 2); g.fillRect(x + 1, y + 1, 2, h - 2); g.fillRect(x + 1, y + h - 3, w - 2, 2); g.fillRect(x + w - 3, y + 1, 2, h - 2);
    g.fillStyle = '#4c485e';
    for (let i = 0; i < (w * h) / 40; i++) g.fillRect(x + rnd.int(4, w - 5), y + rnd.int(4, h - 5), 1, 1);
    // световой люк и вентиляция
    g.fillStyle = PAL.ink; g.fillRect(x + 6, y + 6, 12, 8);
    g.fillStyle = '#4a90b8'; g.fillRect(x + 7, y + 7, 10, 6);
    g.fillStyle = '#a8dcf0'; g.fillRect(x + 7, y + 7, 4, 2); g.fillStyle = PAL.ink; g.fillRect(x + 12, y + 7, 1, 6);
    const units = [];
    for (let i = 0; i < 12 && units.length < 3; i++) {
      const ax = x + rnd.int(5, w - 15), ay = y + rnd.int(Math.min(16, h - 14), h - 13);
      if (units.some(u => Math.abs(u[0] - ax) < 13 && Math.abs(u[1] - ay) < 11)) continue;
      units.push([ax, ay]);
      g.fillStyle = PAL.ink; g.fillRect(ax, ay, 10, 8);
      g.fillStyle = '#b4b1c4'; g.fillRect(ax + 1, ay + 1, 8, 6);
      pixDisk(g, ax + 4, ay + 4, 2, '#5e5a70');
      g.fillStyle = PAL.ink; g.fillRect(ax + 4, ay + 2, 1, 5); g.fillRect(ax + 2, ay + 4, 5, 1);
    }
  },
};

export function drawBlock(g, b, rnd, theme) {
  g.save();
  DRAW[b.kind](g, b, rnd, theme);
  g.restore();
}

/** Цвета обломков для частиц */
export const DEBRIS = {
  jersey: ['#f0ece0', '#c0bcb0', '#d8433b'], tires: ['#3f3b4c', '#1a1822', '#6b6780'], tree: ['#8ad062', '#58a44a', '#2c5e30'],
};
