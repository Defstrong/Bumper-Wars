import { BARREL_R, CAR_R } from '../content/balance.js';
import { blockDist, outOfBounds, voidAt } from './arena.js';
import { dist2 } from './math.js';

// Поиск пути ботов: A* по сетке. Сетка пересобирается только когда карта изменилась (navDirty).

const CELL = 16;
const MARGIN = CAR_R + 1;

function buildGrid(world) {
  const cols = Math.ceil(world.w / CELL), rows = Math.ceil(world.h / CELL);
  const closed = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL;
      if (outOfBounds(world, x, y, CAR_R - 3)
        || world.blocks.some(b => blockDist(b, x, y) < MARGIN)
        || world.barrels.some(b => dist2(b.x, b.y, x, y) < (MARGIN + BARREL_R) ** 2)
        || voidAt(world, x, y) || voidAt(world, x - 12, y) || voidAt(world, x + 12, y) || voidAt(world, x, y - 12) || voidAt(world, x, y + 12)) {
        closed[cy * cols + cx] = 1;
      }
    }
  }
  const n = cols * rows;
  return { cols, rows, closed, g: new Float32Array(n), from: new Int32Array(n), mark: new Int32Array(n), run: 0 };
}

function grid(world) {
  if (!world.nav || world.navDirty) { world.nav = buildGrid(world); world.navDirty = false; }
  return world.nav;
}

const cellOf = (nav, x, y) => {
  const cx = Math.min(nav.cols - 1, Math.max(0, Math.floor(x / CELL))), cy = Math.min(nav.rows - 1, Math.max(0, Math.floor(y / CELL)));
  return cy * nav.cols + cx;
};

/** Ближайшая открытая клетка: цель или сам бот могут стоять вплотную к стене */
function openNear(nav, i) {
  if (!nav.closed[i]) return i;
  const cx = i % nav.cols, cy = Math.floor(i / nav.cols);
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (x >= 0 && y >= 0 && x < nav.cols && y < nav.rows && !nav.closed[y * nav.cols + x]) return y * nav.cols + x;
      }
    }
  }
  return -1;
}

/** Можно ли проехать по прямой */
export function clearLine(world, x0, y0, x1, y1) {
  const nav = grid(world), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 2));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (nav.closed[cellOf(nav, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)]) return false;
  }
  return true;
}

function heapPush(h, i, f) {
  let k = h.length;
  h.push([f, i]);
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (h[p][0] <= h[k][0]) break;
    [h[p], h[k]] = [h[k], h[p]]; k = p;
  }
}

function heapPop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    for (let k = 0; ;) {
      const l = 2 * k + 1, r = l + 1;
      let m = k;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === k) break;
      [h[m], h[k]] = [h[k], h[m]]; k = m;
    }
  }
  return top[1];
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];

/** @returns {Array<{x:number,y:number}>|null} точки пути от старта к цели */
export function findPath(world, x0, y0, x1, y1) {
  const nav = grid(world), { cols, rows, closed, g, from, mark } = nav;
  const start = openNear(nav, cellOf(nav, x0, y0)), goal = openNear(nav, cellOf(nav, x1, y1));
  if (start < 0 || goal < 0) return null;
  // метка прохода вместо обнуления массивов на каждый поиск; чётная — открыта, нечётная — закрыта
  const open = nav.run += 2, done = open + 1;
  const gx = goal % cols, gy = Math.floor(goal / cols);
  const est = i => Math.hypot(i % cols - gx, Math.floor(i / cols) - gy);
  const heap = [];
  g[start] = 0; from[start] = -1; mark[start] = open;
  heapPush(heap, start, est(start));
  while (heap.length) {
    const i = heapPop(heap);
    if (mark[i] === done) continue;
    mark[i] = done;
    if (i === goal) break;
    const cx = i % cols, cy = Math.floor(i / cols);
    for (const [dx, dy, cost] of DIRS) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const j = y * cols + x;
      if (closed[j] || mark[j] === done) continue;
      if (dx && dy && (closed[cy * cols + x] || closed[y * cols + cx])) continue; // не срезаем углы
      const ng = g[i] + cost;
      if (mark[j] === open && ng >= g[j]) continue;
      g[j] = ng; from[j] = i; mark[j] = open;
      heapPush(heap, j, ng + est(j));
    }
  }
  if (mark[goal] !== done) return null;
  const path = [];
  for (let i = goal; i >= 0; i = from[i]) path.push({ x: (i % cols + 0.5) * CELL, y: (Math.floor(i / cols) + 0.5) * CELL });
  return path.reverse();
}
