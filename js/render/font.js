import { cached, makeCanvas } from './pixels.js';

// Шрифт 5×7. Каждый символ строки — ряд из 5 пикселей в системе base32 (старший бит слева).
const GLYPHS = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhe', H: 'hhhvhhh',
  I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg',
  Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh',
  Y: 'hha4444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888',
  8: 'ehhehhe', 9: 'ehhf12c',
  Б: 'vgguhhu', Г: 'vgggggg', Д: '6aaaavh', Ё: 'a0vgugv', Ж: 'lle4ell', З: 'eh161he', И: 'hhjlphh', Й: 'a4hjlph',
  Л: '799999h', П: 'vhhhhhh', У: 'hhhf1he', Ф: '4ellle4', Ц: 'iiiiiv1', Ч: 'hhhf111', Ш: 'llllllv', Щ: 'lllllv1',
  Ъ: 'o88e99e', Ы: 'hhhpllp', Ь: 'ggguhhu', Э: 'eh171he', Ю: 'illtlli', Я: 'fhhf59h',
  ' ': '0000000', ':': '0040040', '.': '0000004', ',': '0000048', '!': '4444404', '?': 'eh12404', '-': '000v000',
  '+': '044v440', '/': '1122488', '<': '248g842', '>': '8421248', '(': '2488842', ')': '8422248', '%': 'op248j3',
  "'": '4400000', '=': '00v0v00', '#': 'aavavaa', '×': '0ha4ah0', '○': '0ehhhe0', '□': '0vhhhv0', '△': '044aav0',
  '←': '048v840', '→': '042v240', '↑': '4el4444', '↓': '4444le4', '•': '00eee00', '"': 'aa00000',
};
// Буквы, которые в кириллице выглядят так же
for (const [ru, lat] of Object.entries({ А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', '—': '-', '–': '-' })) GLYPHS[ru] = GLYPHS[lat];

const ORDER = Object.keys(GLYPHS);
const INDEX = new Map(ORDER.map((ch, i) => [ch, i]));
const ADV = 6;
export const LINE = 10;

export const hasGlyph = ch => INDEX.has(ch.toUpperCase());

const atlas = color => cached('font:' + color, () => {
  const c = makeCanvas(ORDER.length * 5, 7), g = c.getContext('2d');
  g.fillStyle = color;
  ORDER.forEach((ch, i) => {
    for (let y = 0; y < 7; y++) {
      const row = parseInt(GLYPHS[ch][y], 32);
      for (let x = 0; x < 5; x++) if (row & (16 >> x)) g.fillRect(i * 5 + x, y, 1, 1);
    }
  });
  return c;
});

export const textWidth = (str, scale = 1) => (str.length ? (String(str).length * ADV - 1) * scale : 0);

/** @param {{scale?:number, align?:'left'|'center'|'right', shadow?:string|null}} [o] */
export function drawText(ctx, str, x, y, color, { scale = 1, align = 'left', shadow = null } = {}) {
  str = String(str).toUpperCase();
  const w = textWidth(str, scale);
  if (align === 'center') x -= Math.floor(w / 2);
  else if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y);
  if (shadow) { const d = Math.ceil(scale / 2); drawText(ctx, str, x + d, y + d, shadow, { scale }); };
  const src = atlas(color);
  for (let i = 0; i < str.length; i++) {
    const k = INDEX.get(str[i]) ?? INDEX.get('?');
    ctx.drawImage(src, k * 5, 0, 5, 7, x + i * ADV * scale, y, 5 * scale, 7 * scale);
  }
}
