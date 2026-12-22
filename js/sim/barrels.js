import { BARREL } from '../content/balance.js';
import { explode } from './combat.js';

export function updateBarrels(world, dt) {
  const boom = [];
  for (const b of world.barrels) {
    b.hit -= dt;
    if (b.lit && (b.fuse -= dt) <= 0) boom.push(b);
  }
  if (!boom.length) return;
  world.barrels = world.barrels.filter(b => !boom.includes(b));
  world.navDirty = true;
  for (const b of boom) explode(world, b.x, b.y, BARREL.r, BARREL.dmg, b.by);
}
