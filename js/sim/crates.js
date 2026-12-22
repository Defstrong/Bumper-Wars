import { CAR_R } from '../content/balance.js';
import { CARS } from '../content/cars.js';
import { CRATE_EFFECTS, CRATE_ODDS, CRATE_R, CRATE_RESPAWN, cratesFor } from '../content/crates.js';
import { LOOT_WEAPONS, WEAPONS } from '../content/weapons.js';
import { freeAt } from './arena.js';
import { emit } from './events.js';
import { TAU, dist2 } from './math.js';

export function addCrate(world, x, y, kind, weapon = null, ammo = 0, power = 1) {
  world.crates.push({ id: world.nextId++, x, y, kind, weapon, ammo, power });
}

export function dropWeapon(world, c) {
  if (c.weapon !== 'mg' && c.ammo > 0) addCrate(world, c.x, c.y, 'weapon', c.weapon, c.ammo, c.power);
}

function randomKind(rng) {
  let r = rng.next();
  for (const [kind, p] of CRATE_ODDS) if ((r -= p) < 0) return kind;
  return 'weapon';
}

export function spawnCrate(world, inZone) {
  const { rng, zone: z } = world;
  for (let i = 0; i < 50; i++) {
    let x = rng.range(30, world.w - 30), y = rng.range(30, world.h - 30);
    if (inZone) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * z.r * 0.85;
      x = z.cx + Math.cos(a) * r; y = z.cy + Math.sin(a) * r;
    }
    if (!freeAt(world, x, y, 14) || world.crates.some(c => dist2(c.x, c.y, x, y) < 24 * 24)) continue;
    const kind = randomKind(rng);
    addCrate(world, x, y, kind, kind === 'weapon' ? rng.pick(LOOT_WEAPONS) : null);
    return;
  }
}

export function updateCrates(world, dt) {
  world.crateTimer -= dt;
  if (world.crateTimer > 0) return;
  world.crateTimer = CRATE_RESPAWN;
  if (world.crates.length < cratesFor(world.cars.length) * 0.85 && world.zone.r > 30) spawnCrate(world, true);
}

export function giveWeapon(c, weapon, ammo = 0, power = 1) {
  c.weapon = weapon;
  c.ammo = ammo || Math.round(WEAPONS[weapon].ammo * CARS[c.model].ammo);
  c.power = power; c.charge = 0; c.cd = 0;
}

export function pickupCrates(world, c) {
  const i = world.crates.findIndex(cr => dist2(c.x, c.y, cr.x, cr.y) < (CAR_R + CRATE_R - 1) ** 2);
  if (i < 0) return;
  const [cr] = world.crates.splice(i, 1);
  switch (cr.kind) {
    case 'weapon': giveWeapon(c, cr.weapon, cr.ammo, cr.power); break;
    case 'repair': c.hp = Math.min(c.maxHp, c.hp + CRATE_EFFECTS.repair); c.burn = 0; break;
    case 'shield': c.shield = CRATE_EFFECTS.shield; break;
    case 'nitro': c.nitro = CRATE_EFFECTS.nitro; break;
    case 'damage': c.dmgBoost = CRATE_EFFECTS.damage; break;
  }
  emit(world, 'pickup', { x: cr.x, y: cr.y, car: c.id, kind: cr.kind, weapon: cr.weapon, power: cr.power });
}
