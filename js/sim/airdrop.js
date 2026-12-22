import { AIRDROP } from '../content/balance.js';
import { DROP_WEAPONS, WEAPONS } from '../content/weapons.js';
import { freeAt } from './arena.js';
import { damageCar } from './combat.js';
import { addCrate } from './crates.js';
import { emit } from './events.js';
import { TAU, dist2 } from './math.js';

// Один раз за раунд, с началом первого сужения: место видно заранее, поэтому за ящик дерутся.

export function updateAirdrop(world, dt) {
  const drop = world.airdrop;
  if (!drop) { if (world.zone.shrinking) callDrop(world); return; }
  if (drop.landed) return;
  drop.t -= dt;
  if (drop.t > 0) return;
  drop.landed = true;
  drop.crate = world.nextId;
  addCrate(world, drop.x, drop.y, 'weapon', drop.weapon, Math.ceil(WEAPONS[drop.weapon].ammo * AIRDROP.ammo), AIRDROP.power);
  emit(world, 'dropLanded', { x: drop.x, y: drop.y });
  for (const c of world.cars) {
    if (c.alive && dist2(c.x, c.y, drop.x, drop.y) < AIRDROP.crushR ** 2) damageCar(world, c, AIRDROP.crushDamage, -1, { cause: 'drop' });
  }
}

function callDrop(world) {
  const { rng, zone: z } = world;
  let x = z.cx, y = z.cy;
  for (let i = 0; i < 60; i++) {
    const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * z.base * 0.4;
    const nx = z.cx + Math.cos(a) * r, ny = z.cy + Math.sin(a) * r;
    if (freeAt(world, nx, ny, 18)) { x = nx; y = ny; break; }
  }
  world.airdrop = { x, y, t: AIRDROP.delay, weapon: rng.pick(DROP_WEAPONS), landed: false, crate: -1 };
  emit(world, 'dropCalled', { x, y });
}
