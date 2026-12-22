import { PAL } from '../palette.js';
import { cached, drawGrid, gridSprite, makeCanvas, pixDisk } from '../pixels.js';
import { gunIcon } from './turrets.js';

const CRATE = {
  weapon: { fill: '#a0703e', light: '#c89058', dark: '#5a3c22' },
  repair: { fill: '#4fae4a', light: '#8ad880', dark: '#2a6b3a' },
  shield: { fill: '#3a9ac0', light: '#8ae0f0', dark: '#1e5a7a' },
  nitro: { fill: '#e07a20', light: '#ffb468', dark: '#8a4212' },
  damage: { fill: '#a044c4', light: '#d890f0', dark: '#5a2278' },
  power: { fill: '#d8a020', light: '#ffe070', dark: '#8a5c10' },
};
const ICONS = {
  repair: ['..ww..', '..ww..', 'wwwwww', 'wwwwww', '..ww..', '..ww..'],
  shield: ['wwwwww', 'wccccw', 'wccccw', 'wccccw', '.wccw.', '..ww..'],
  nitro: ['...ww.', '..ww..', '.wwww.', '..www.', '.ww...', '.w....'],
  damage: ['ww..ww', 'ww..ww', '.wwww.', '.wwww.', 'ww..ww', 'ww..ww'],
};

export function crateSprite(kind, weapon, power) {
  return cached(`crate:${kind}:${weapon}:${power > 1}`, () => {
    const gun = kind === 'weapon', st = CRATE[gun && power > 1 ? 'power' : kind], w = gun ? 20 : 14, h = 14;
    const c = makeCanvas(w, h), g = c.getContext('2d');
    g.fillStyle = PAL.ink; g.fillRect(0, 1, w, h - 2); g.fillRect(1, 0, w - 2, h);
    g.fillStyle = st.fill; g.fillRect(1, 1, w - 2, h - 2);
    g.fillStyle = st.light; g.fillRect(1, 1, w - 2, 1); g.fillRect(1, 1, 1, h - 2);
    g.fillStyle = st.dark; g.fillRect(1, h - 2, w - 2, 1); g.fillRect(w - 2, 1, 1, h - 2);
    if (gun) {
      g.fillStyle = st.dark; g.fillRect(2, 5, w - 4, 1); g.fillRect(2, 9, w - 4, 1);
      const icon = gunIcon(weapon);
      g.drawImage(icon, Math.round((w - icon.width) / 2), 4);
    } else {
      g.fillStyle = st.dark; g.fillRect(3, 3, 8, 8);
      drawGrid(g, ICONS[kind], { w: '#ffffff', c: st.light }, 4, 4);
    }
    return c;
  });
}

export function barrelSprite(white) {
  return cached('barrel:' + white, () => {
    const c = makeCanvas(12, 12), g = c.getContext('2d');
    pixDisk(g, 5, 5, 5, PAL.ink);
    pixDisk(g, 5, 5, 4, white ? '#ffffff' : '#a8302c');
    if (white) return c;
    pixDisk(g, 5, 5, 3, '#d8433b');
    g.fillStyle = '#f59484'; g.fillRect(2, 3, 1, 3); g.fillRect(3, 2, 3, 1);
    g.fillStyle = PAL.yellow; g.fillRect(5, 3, 1, 1); g.fillRect(4, 4, 3, 2); g.fillRect(3, 6, 5, 1);
    g.fillStyle = PAL.ink; g.fillRect(5, 4, 1, 2);
    return c;
  });
}

export const mineSprite = lit => cached('mine:' + lit, () => gridSprite([
  '...k.k...', '..kkkkk..', '.kksssgk.', 'kksgggdkk', '.ksgLgdk.', 'kksgggdkk', '.kkgdddk.', '..kkkkk..', '...k.k...',
], { k: PAL.ink, s: '#8a86a0', g: '#5e5a70', d: '#3b3552', L: lit ? '#ff6a50' : PAL.darkRed }));

export const droneSprite = (color, spin) => cached(`drone:${color}:${spin}`, () => gridSprite(spin ? [
  '.sss.....sss.', 's.k.s...s.k.s', '.skkk...kkks.', '...kkkkkkk...', '....kbbbk....', '....kbwbk....', '....kbbbk....', '...kkkkkkk...', '.skkk...kkks.', 's.k.s...s.k.s', '.sss.....sss.',
] : [
  '..s.......s..', '.ssk.....kss.', 's.kkk...kkk.s', '...kkkkkkk...', '....kbbbk....', '....kbwbk....', '....kbbbk....', '...kkkkkkk...', 's.kkk...kkk.s', '.ssk.....kss.', '..s.......s..',
], { k: PAL.ink, s: '#b4b1c4', b: color, w: '#ffffff' }));

const TRUCK_LOOKS = [['#c8443c', '#e8e4d8'], ['#3a86d4', '#d8d4c8'], ['#d89a20', '#8a8698'], ['#3e8a5a', '#e8e4d8']];

/** Грузовик 72×26, смотрит вправо */
export function truckSprite(look, dir) {
  return cached(`truck:${look}:${dir}`, () => {
    const [cab, box] = TRUCK_LOOKS[look], c = makeCanvas(72, 26), g = c.getContext('2d');
    if (dir < 0) { g.translate(72, 0); g.scale(-1, 1); }
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    for (const x of [4, 13, 40, 58]) { rect(x, 0, 7, 3, '#1a1822'); rect(x, 23, 7, 3, '#1a1822'); }
    rect(0, 1, 51, 24, PAL.ink); rect(1, 2, 49, 22, box);
    rect(1, 2, 49, 1, '#ffffff'); rect(1, 21, 49, 3, 'rgba(0,0,0,0.25)');
    for (let x = 6; x < 48; x += 6) rect(x, 3, 1, 20, 'rgba(0,0,0,0.14)');
    rect(4, 10, 42, 6, cab);
    rect(51, 6, 3, 14, PAL.ink);
    rect(53, 2, 19, 22, PAL.ink); rect(54, 3, 17, 20, cab);
    rect(54, 3, 17, 1, 'rgba(255,255,255,0.4)'); rect(54, 20, 17, 3, 'rgba(0,0,0,0.25)');
    rect(63, 4, 5, 18, PAL.ink); rect(64, 5, 3, 16, '#25344d'); rect(64, 5, 1, 7, '#9ccaf5');
    rect(70, 4, 2, 4, '#fff6c0'); rect(70, 18, 2, 4, '#fff6c0');
    return c;
  });
}
