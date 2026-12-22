import { BARREL, BARREL_R, WALL } from '../content/balance.js';
import { BLOCKS } from '../content/blocks.js';
import { clamp, dist2 } from './math.js';

// Геометрия поля: запросы «что здесь» и расстановка препятствий.

export function rectDist(b, x, y) {
  return Math.hypot(x - clamp(x, b.x, b.x + b.w), y - clamp(y, b.y, b.y + b.h));
}

/** Расстояние до края препятствия с учётом формы, внутри круга — отрицательное */
export function blockDist(b, x, y) {
  return b.round ? Math.hypot(x - b.x - b.w / 2, y - b.y - b.h / 2) - b.w / 2 : rectDist(b, x, y);
}

const inside = (b, x, y) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h && (!b.round || blockDist(b, x, y) < 0);

export function outOfBounds(world, x, y, m = 0) {
  return x < WALL + m || y < WALL + m || x >= world.w - WALL - m || y >= world.h - WALL - m;
}

export function blockAt(world, x, y) {
  for (const b of world.blocks) if (inside(b, x, y)) return b;
  for (const b of world.movers) if (inside(b, x, y)) return b;
  return null;
}

export const solidAt = (world, x, y) => outOfBounds(world, x, y) || blockAt(world, x, y) !== null;

/** Яма или вода: ехать нельзя, но снаряды пролетают */
export const voidAt = (world, x, y) => (world.map.isVoid ? world.map.isVoid(world, x, y) : false);

export function barrelAt(world, x, y, r) {
  for (const b of world.barrels) if (!b.lit && dist2(x, y, b.x, b.y) < (BARREL_R + r) ** 2) return b;
  return null;
}

export const onOil = (world, x, y) => world.oils.some(o => dist2(x, y, o.x, o.y) < o.r * o.r);

/** Есть ли круг радиуса m без препятствий, бочек и воды */
export function freeAt(world, x, y, m) {
  if (outOfBounds(world, x, y, m)) return false;
  if (world.blocks.some(b => blockDist(b, x, y) < m)) return false;
  if (world.barrels.some(b => dist2(x, y, b.x, b.y) < (m + BARREL_R) ** 2)) return false;
  return !(voidAt(world, x, y) || voidAt(world, x - m, y) || voidAt(world, x + m, y) || voidAt(world, x, y - m) || voidAt(world, x, y + m));
}

export function segmentBlocked(world, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (solidAt(world, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return true;
  }
  return false;
}

// ---------- расстановка ----------

const GAP = 34; // машина всегда проезжает между блоками
const areaScale = world => (world.w * world.h) / (1280 * 720);

export function addBlock(world, kind, x, y, w, h) {
  const def = BLOCKS[kind];
  const b = { id: world.nextId++, kind, x, y, w, h, round: !!def.round, hp: def.hp || Infinity, maxHp: def.hp || Infinity, look: world.rng.int(0, (def.looks || 1) - 1) };
  world.blocks.push(b);
  return b;
}

/**
 * @param {Array<[string, number]>} odds вид препятствия и его вес
 * @param {(x:number,y:number,w:number,h:number)=>boolean} [allowed] запрет ставить в особых местах карты
 */
export function scatterBlocks(world, odds, density, allowed = () => true) {
  const { rng } = world;
  const total = odds.reduce((s, o) => s + o[1], 0);
  const want = Math.round(density * areaScale(world));
  let placed = 0;
  for (let tries = 0; placed < want && tries < 1500; tries++) {
    let r = rng.next() * total, kind = odds[0][0];
    for (const [k, w] of odds) { if ((r -= w) < 0) { kind = k; break; } }
    const def = BLOCKS[kind];
    let [w, h] = def.size(rng);
    if (def.flip && rng.chance(0.5)) [w, h] = [h, w];
    const x = 8 * rng.int(6, Math.floor((world.w - w) / 8) - 6);
    const y = 8 * rng.int(6, Math.floor((world.h - h) / 8) - 6);
    if (!allowed(x, y, w, h)) continue;
    if (world.spawns.some(s => rectDist({ x, y, w, h }, s.x, s.y) < 54)) continue;
    if (world.blocks.some(o => x < o.x + o.w + GAP && x + w + GAP > o.x && y < o.y + o.h + GAP && y + h + GAP > o.y)) continue;
    addBlock(world, kind, x, y, w, h);
    placed++;
  }
}

export function scatterBarrels(world, density, allowed = () => true) {
  const { rng } = world;
  const want = Math.round(density * areaScale(world));
  for (let tries = 0; world.barrels.length < want && tries < 600; tries++) {
    const x = rng.range(40, world.w - 40), y = rng.range(40, world.h - 40);
    if (!freeAt(world, x, y, 16) || !allowed(x, y, 0, 0)) continue;
    if (world.spawns.some(s => dist2(s.x, s.y, x, y) < 60 * 60)) continue;
    world.barrels.push({ id: world.nextId++, x, y, hp: BARREL.hp, lit: false, fuse: 0, hit: 0, by: -1 });
  }
}

export function scatterOil(world, density) {
  const { rng } = world;
  const want = Math.round(density * areaScale(world));
  for (let tries = 0; world.oils.length < want && tries < 300; tries++) {
    const o = { x: rng.int(80, world.w - 80), y: rng.int(80, world.h - 80), r: rng.int(14, 26) };
    if (freeAt(world, o.x, o.y, o.r * 0.8)) world.oils.push(o);
  }
}

export function makeSpawns(world, count) {
  const { rng, w, h } = world, inset = world.map.spawnInset || 80;
  const off = rng.range(0, Math.PI * 2);
  const list = [];
  for (let i = 0; i < count; i++) {
    const a = off + (i / count) * Math.PI * 2;
    list.push({ x: w / 2 + Math.cos(a) * (w / 2 - inset), y: h / 2 + Math.sin(a) * (h / 2 - inset * 0.85), a: a + Math.PI });
  }
  return rng.shuffle(list);
}
