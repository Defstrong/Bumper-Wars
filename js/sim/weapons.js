import { CAR_R } from '../content/balance.js';
import { WEAPONS } from '../content/weapons.js';
import { barrelAt, solidAt } from './arena.js';
import { damageBarrel, damageCar, pushCar } from './combat.js';
import { emit } from './events.js';
import { dist2 } from './math.js';

const MUZZLE = 13;

function spawn(world, p) {
  world.projectiles.push({ id: world.nextId++, age: 0, ...p });
}

const FIRE = {
  bullet(world, c, w, x, y, dmg) {
    const { rng } = world;
    for (let i = 0; i < w.count; i++) {
      const a = c.turret + rng.range(-w.spread, w.spread), s = rng.range(w.speed[0], w.speed[1]);
      spawn(world, { kind: 'bullet', look: w.look, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, owner: c.id, dmg, life: w.life, bounces: w.bounces || 0, bounced: false });
    }
  },
  rocket(world, c, w, x, y, dmg) {
    spawn(world, { kind: 'rocket', x, y, a: c.turret, speed: 140, maxSpeed: w.maxSpeed, blast: w.blast, homing: w.homing || 0, target: -1, owner: c.id, dmg, life: w.life });
  },
  flame(world, c, w, x, y, dmg) {
    const { rng } = world;
    const a = c.turret + rng.range(-w.spread, w.spread), s = rng.range(w.speed[0], w.speed[1]);
    spawn(world, { kind: 'flame', x, y, vx: Math.cos(a) * s + c.vx * 0.6, vy: Math.sin(a) * s + c.vy * 0.6, owner: c.id, dmg, burn: w.burn, life: w.life, max: w.life });
  },
  mine(world, c, w, _x, _y, dmg) {
    let x = c.x - Math.cos(c.a) * 18, y = c.y - Math.sin(c.a) * 18;
    if (solidAt(world, x, y)) { x = c.x; y = c.y; }
    spawn(world, { kind: 'mine', x, y, vx: c.vx * 0.3, vy: c.vy * 0.3, owner: c.id, dmg, blast: w.blast, arm: w.arm, life: w.life, trigger: -1 });
  },
  rail(world, c, w, x0, y0, dmg) {
    const ca = Math.cos(c.turret), sa = Math.sin(c.turret);
    const hit = new Set([c.id]);
    let x = x0, y = y0;
    for (let d = 0; d < w.range; d += 3) {
      x = x0 + ca * d; y = y0 + sa * d;
      if (solidAt(world, x, y)) break;
      const b = barrelAt(world, x, y, 1);
      if (b) damageBarrel(world, b, 999, c.id);
      for (const o of world.cars) {
        if (!o.alive || hit.has(o.id) || dist2(x, y, o.x, o.y) > (CAR_R + 1) ** 2) continue;
        hit.add(o.id);
        pushCar(o, ca * w.knock, sa * w.knock);
        damageCar(world, o, dmg, c.id);
      }
    }
    emit(world, 'beam', { x0, y0, x1: x, y1: y });
  },
};

/** Спуск нажат: рельса сначала заряжается, остальное стреляет сразу */
export function pullTrigger(world, c) {
  if (c.cd > 0 || c.charge > 0) return;
  const w = WEAPONS[c.weapon];
  if (w.charge) { c.charge = w.charge; emit(world, 'charge', { x: c.x, y: c.y, car: c.id }); } else fireWeapon(world, c);
}

export function fireWeapon(world, c) {
  const id = c.weapon, w = WEAPONS[id];
  const ca = Math.cos(c.turret), sa = Math.sin(c.turret);
  let x = c.x + ca * MUZZLE, y = c.y + sa * MUZZLE;
  // ствол упёрся в стену — стреляем из центра машины, иначе снаряд появится за стеной
  if (solidAt(world, x, y)) { x = c.x; y = c.y; }
  FIRE[w.fire](world, c, w, x, y, w.dmg * c.power * (c.dmgBoost > 0 ? 2 : 1));
  if (w.recoil) pushCar(c, -ca * w.recoil, -sa * w.recoil);
  emit(world, 'fire', { x, y, a: c.turret, car: c.id, weapon: id });
  c.cd = w.cd;
  if (id !== 'mg' && --c.ammo <= 0) { c.weapon = 'mg'; c.ammo = Infinity; c.power = 1; }
}
