// QR-код для ссылки: байтовый режим, коррекция L, версии 1–5 (до 106 символов). Один блок данных, поэтому без перемежения.

const DATA = [0, 19, 34, 55, 80, 108], TOTAL = [0, 26, 44, 70, 100, 134];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Остаток Рида — Соломона */
function errorCodes(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = [...gen, 0];
    for (let j = 0; j < gen.length; j++) next[j + 1] ^= mul(gen[j], EXP[i]);
    gen = next;
  }
  const rem = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < n; i++) rem[i] ^= mul(gen[i + 1], f);
  }
  return rem;
}

function encode(bytes, v) {
  const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, DATA[v] * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < DATA[v]; pad ^= 0xec ^ 0x11) data.push(pad);
  return [...data, ...errorCodes(data, TOTAL[v] - DATA[v])];
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Длинные полосы и сплошные квадраты мешают сканеру */
function penalty(m) {
  const n = m.length;
  let sum = 0;
  for (let a = 0; a < n; a++) for (const at of [i => m[a][i], i => m[i][a]]) {
    for (let i = 1, run = 1; i <= n; i++) {
      if (i < n && at(i) === at(i - 1)) run++;
      else { if (run >= 5) sum += run - 2; run = 1; }
    }
  }
  for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) if (m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) sum += 3;
  return sum;
}

/** @returns {boolean[][]} true — тёмный модуль */
export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(text), v = DATA.findIndex((d, i) => i && bytes.length <= d - 2);
  if (v < 0) throw new Error('Ссылка слишком длинная для QR');
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => new Array(n).fill(false)), fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = on; fixed[y][x] = true; } };

  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const square = (cx, cy, r, light) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) set(cx + dx, cy + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy)))); };
  square(3, 3, 4, [2, 4]); square(n - 4, 3, 4, [2, 4]); square(3, n - 4, 4, [2, 4]);
  if (v > 1) square(n - 7, n - 7, 2, [1]);

  const format = mask => {
    const d = (1 << 3) | mask; // 01 — коррекция L
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
    const bits = ((d << 10) | r) ^ 0x5412, bit = i => ((bits >> i) & 1) === 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);

  const code = encode([...bytes], v);
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) for (const x of [right, right - 1]) {
      const y = ((right + 1) & 2) === 0 ? n - 1 - step : step;
      if (!fixed[y][x] && k < code.length * 8) { m[y][x] = ((code[k >> 3] >> (7 - (k & 7))) & 1) === 1; k++; }
    }
  }
  const flip = mask => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x]; };
  let best = 0, low = Infinity;
  for (let i = 0; i < 8; i++) { flip(i); format(i); const p = penalty(m); if (p < low) { low = p; best = i; } flip(i); }
  flip(best); format(best);
  return m;
}
