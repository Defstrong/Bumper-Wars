import { BARREL, CAR_R, COLLISION, DEATH_BLAST } from '../content/balance.js';
import { CARS } from '../content/cars.js';
import { blockDist, segmentBlocked } from './arena.js';
import { dropWeapon } from './crates.js';
import { emit } from './events.js';
import { clamp, dist2 } from './math.js';

// Урон, гибель и взрывы. by — id машины-виновника или -1.

export function damageCar(world, c, dmg, by, { silent = false, cause = 'hit' } = {}) {
  // после конца раунда победитель не должен погибнуть на экране итогов
  if (!c.alive || dmg <= 0 || world.phase !== 'play') return;
  if (c.shield > 0) {
    if (!silent) emit(world, 'shield', { x: c.x, y: c.y });
    return;
  }
  const attacker = by >= 0 && by !== c.id ? world.cars[by] : null;
  if (attacker) {
    attacker.damageDealt += Math.min(dmg, c.hp);
    blame(world, c, by);
  }
  c.hp -= dmg;
  if (!silent) { c.flash = 0.08; emit(world, 'hit', { x: c.x, y: c.y, car: c.id, by, dmg }); }
  if (c.hp <= 0) killCar(world, c, attacker ? by : -1, cause);
}

/** Запоминает обидчика: если машина погибнет сама, очко достанется ему */
export function blame(world, c, by) {
  c.lastHitBy = by;
  c.lastHitT = world.time;
}

export function killCar(world, c, by, cause) {
  if (!c.alive || world.phase !== 'play') return;
  if (by < 0 && c.lastHitBy >= 0 && world.time - c.lastHitT < COLLISION.creditTime) by = c.lastHitBy;
  c.alive = false; c.hp = 0; c.charge = 0; c.burn = 0; c.diedTick = world.tick;
  if (by >= 0) world.cars[by].kills++;
  emit(world, 'kill', { x: c.x, y: c.y, a: c.a, car: c.id, by, cause });
  if (cause === 'water') return;
  dropWeapon(world, c);
  explode(world, c.x, c.y, DEATH_BLAST.r, DEATH_BLAST.dmg, by);
}

export function pushCar(c, dx, dy) {
  const m = CARS[c.model].mass;
  c.vx += dx / m; c.vy += dy / m;
}

export function explode(world, x, y, r, dmg, by) {
  emit(world, 'explosion', { x, y, r });
  const push = 220 * (world.map.push || 1);
  for (const c of world.cars) {
    if (!c.alive) continue;
    const d = Math.sqrt(dist2(x, y, c.x, c.y));
    if (d > r + CAR_R || segmentBlocked(world, x, y, c.x, c.y)) continue;
    const f = 1 - clamp(d / (r + CAR_R), 0, 1) * 0.6;
    pushCar(c, (c.x - x) / (d || 1) * push * f, (c.y - y) / (d || 1) * push * f);
    damageCar(world, c, dmg * f, by);
  }
  for (const b of world.barrels) if (dist2(x, y, b.x, b.y) < (r + 5) ** 2) damageBarrel(world, b, 999, by);
  for (const b of [...world.blocks]) if (blockDist(b, x, y) < r * 0.7) damageBlock(world, b, dmg);
  for (const p of world.projectiles) {
    if (p.kind === 'mine' && p.trigger < 0 && dist2(x, y, p.x, p.y) < r * r) p.trigger = 0.12;
  }
  if (world.map.onExplosion) world.map.onExplosion(world, x, y, r);
}

export function damageBarrel(world, b, dmg, by) {
  if (b.lit) return;
  b.hp -= dmg; b.by = by; b.hit = 0.06;
  if (b.hp <= 0) { b.lit = true; b.fuse = BARREL.fuse; }
}

export function damageBlock(world, b, dmg) {
  if (b.hp === Infinity || b.hp <= 0) return;
  b.hp -= dmg;
  if (b.hp > 0) { emit(world, 'blockHit', { id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 }); return; }
  world.blocks = world.blocks.filter(o => o !== b);
  world.navDirty = true;
  emit(world, 'blockBroken', { id: b.id, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h });
}
