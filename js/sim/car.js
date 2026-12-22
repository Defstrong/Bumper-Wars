import { BARREL_R, CAR_R, COLLISION, NITRO, PHYS, WALL } from '../content/balance.js';
import { CARS } from '../content/cars.js';
import { onOil, voidAt } from './arena.js';
import { blame, damageBarrel, damageBlock, damageCar, killCar } from './combat.js';
import { pickupCrates } from './crates.js';
import { emit } from './events.js';
import { angDiff, clamp, dist2 } from './math.js';
import { fireWeapon, pullTrigger } from './weapons.js';

/**
 * Команда игрока на один шаг. aim — угол пушки или null (не трогать), turn — ручной поворот пушки.
 * mx/my — направление стика или клавиш «как есть», по нему летает дрон.
 * @typedef {{throttle:number,steer:number,aim:number|null,turn:number,fire:boolean,nitro:boolean,brake:boolean,mx:number,my:number}} Command
 */
export const emptyCommand = () => ({ throttle: 0, steer: 0, aim: null, turn: 0, fire: false, nitro: false, brake: false, mx: 0, my: 0 });

export function createCar(slot, id, spawn) {
  const m = CARS[slot.model];
  return {
    id, name: slot.name, human: slot.human, player: slot.player, color: slot.color, model: slot.model,
    x: spawn.x, y: spawn.y, vx: 0, vy: 0, a: spawn.a, turret: spawn.a,
    hp: m.hp, maxHp: m.hp, alive: true, diedTick: -1,
    weapon: 'mg', ammo: Infinity, power: 1, cd: 0, charge: 0,
    nitro: 0.6, nitroOn: false, slide: 0, drift: false, braking: false, steer: 0,
    burn: 0, burnBy: -1, shield: 0, dmgBoost: 0, flash: 0,
    kills: 0, damageDealt: 0, lastHitBy: -1, lastHitT: -99,
  };
}

/** Сцепление под машиной: 1 — асфальт, ближе к 0 — лёд и масло */
export function surfaceAt(world, c) {
  const base = onOil(world, c.x, c.y) ? 0.13 : world.map.grip || 1;
  return 1 - (1 - base) * CARS[c.model].slip;
}

/**
 * Езда без обращения к миру: сетевой клиент сможет предсказывать ею свою машину.
 * Скорость раскладываем на продольную и боковую, боковая гасится сцеплением — отсюда занос.
 */
export function driveCar(c, cmd, grip, dt) {
  const m = CARS[c.model];
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  let fwd = c.vx * ca + c.vy * sa, lat = -c.vx * sa + c.vy * ca;
  const traction = 0.45 + 0.55 * grip;

  c.nitroOn = cmd.nitro && c.nitro > 0 && cmd.throttle >= 0;
  c.braking = cmd.brake || (cmd.throttle < 0 && fwd > 20);
  c.steer = cmd.steer;

  let acc = 0;
  if (cmd.throttle > 0) acc = cmd.throttle * PHYS.accel * m.speed;
  else if (cmd.throttle < 0) acc = cmd.throttle * (fwd > 20 ? PHYS.brake : PHYS.reverse);
  if (c.nitroOn) { acc += PHYS.nitroAccel; c.nitro = Math.max(0, c.nitro - NITRO.drain * dt); }
  fwd = (fwd + acc * traction * dt) * Math.exp(-PHYS.drag * (0.5 + 0.5 * grip) * dt);

  const hold = cmd.brake ? PHYS.gripHandbrake : c.nitroOn ? PHYS.gripNitro : PHYS.grip;
  lat *= Math.exp(-hold * grip * dt);

  c.slide = Math.abs(lat);
  c.drift = cmd.brake && c.slide > NITRO.driftMin && fwd > 40;
  if (c.drift) c.nitro = Math.min(1, c.nitro + (c.slide / 100) * NITRO.driftGain * m.driftGain * dt);
  else if (!c.nitroOn) c.nitro = Math.min(1, c.nitro + NITRO.regen * dt);

  c.a = angDiff(c.a + cmd.steer * PHYS.turn * m.turn * (cmd.brake ? PHYS.handbrakeTurn : 1) * clamp(fwd / 50, -1, 1) * dt, 0);
  c.vx = fwd * ca - lat * sa;
  c.vy = fwd * sa + lat * ca;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
}

export function updateCar(world, c, cmd, dt) {
  c.cd -= dt; c.flash -= dt; c.shield -= dt; c.dmgBoost -= dt;
  if (c.burn > 0) {
    c.burn -= dt;
    damageCar(world, c, 5 * dt, c.burnBy, { silent: true, cause: 'fire' });
  }
  const z = world.zone;
  if (dist2(c.x, c.y, z.cx, z.cy) > z.r * z.r) damageCar(world, c, z.dps * dt, -1, { silent: true, cause: 'zone' });
  if (!c.alive) return;

  driveCar(c, cmd, surfaceAt(world, c), dt);
  const flow = world.map.flowAt ? world.map.flowAt(world, c.x, c.y) : null;
  if (flow) { c.x += flow.x * dt; c.y += flow.y * dt; }
  collideWorld(world, c);
  if (!c.alive) return;
  if (voidAt(world, c.x, c.y)) { killCar(world, c, -1, 'water'); return; }

  if (cmd.aim !== null) c.turret += clamp(angDiff(cmd.aim, c.turret), -12 * dt, 12 * dt);
  c.turret += cmd.turn * 3.5 * dt;

  if (c.charge > 0) {
    c.charge -= dt;
    if (c.charge <= 0) { c.charge = 0; fireWeapon(world, c); }
  } else if (cmd.fire) {
    pullTrigger(world, c);
  }
  pickupCrates(world, c);
}

function collideWorld(world, c) {
  const R = CAR_R, lo = WALL + R, hx = world.w - WALL - R, hy = world.h - WALL - R;
  if (c.x < lo) bump(world, c, 1, 0, lo - c.x);
  else if (c.x > hx) bump(world, c, -1, 0, c.x - hx);
  if (c.y < lo) bump(world, c, 0, 1, lo - c.y);
  else if (c.y > hy) bump(world, c, 0, -1, c.y - hy);

  for (const b of world.blocks) collideBlock(world, c, b);
  for (const b of world.movers) collideBlock(world, c, b);

  for (const b of world.barrels) {
    const m = R + BARREL_R, d2 = dist2(c.x, c.y, b.x, b.y);
    if (d2 >= m * m) continue;
    const d = Math.sqrt(d2) || 1, nx = (c.x - b.x) / d, ny = (c.y - b.y) / d;
    if (-(c.vx * nx + c.vy * ny) > 80) damageBarrel(world, b, 999, c.id);
    bump(world, c, nx, ny, m - d, null, true);
  }
}

function collideBlock(world, c, b) {
  const R = CAR_R;
  if (b.round) {
    const dx = c.x - b.x - b.w / 2, dy = c.y - b.y - b.h / 2, m = R + b.w / 2, d = Math.hypot(dx, dy) || 0.01;
    if (d < m) bump(world, c, dx / d, dy / d, m - d, b);
    return;
  }
  const dx = c.x - clamp(c.x, b.x, b.x + b.w), dy = c.y - clamp(c.y, b.y, b.y + b.h), d2 = dx * dx + dy * dy;
  if (d2 >= R * R) return;
  const d = Math.sqrt(d2);
  if (d > 0.001) { bump(world, c, dx / d, dy / d, R - d, b); return; }
  // центр оказался внутри блока — выталкиваем через ближайшую сторону
  const l = c.x - b.x, r = b.x + b.w - c.x, t = c.y - b.y, bt = b.y + b.h - c.y, m = Math.min(l, r, t, bt);
  if (m === l) bump(world, c, -1, 0, l + R, b);
  else if (m === r) bump(world, c, 1, 0, r + R, b);
  else if (m === t) bump(world, c, 0, -1, t + R, b);
  else bump(world, c, 0, 1, bt + R, b);
}

function bump(world, c, nx, ny, pen, block, soft = false) {
  c.x += nx * pen; c.y += ny * pen;
  const vn = c.vx * nx + c.vy * ny;
  if (vn >= 0) return;
  c.vx -= COLLISION.restitution * vn * nx;
  c.vy -= COLLISION.restitution * vn * ny;
  if (soft || -vn < COLLISION.hurtSpeed) return;
  emit(world, 'crash', { x: c.x - nx * CAR_R, y: c.y - ny * CAR_R, force: -vn });
  if (block) damageBlock(world, block, (-vn - 90) * 0.45 * CARS[c.model].mass * CARS[c.model].ram);
  damageCar(world, c, (-vn - COLLISION.hurtSpeed) * COLLISION.wallDamage, -1, { cause: 'crash' });
}

export function collideCars(world) {
  const { cars } = world, D = CAR_R * 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= D * D) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d;
      const ma = CARS[a.model], mb = CARS[b.model], sum = ma.mass + mb.mass;
      const ka = mb.mass / sum, kb = ma.mass / sum; // лёгкий отлетает дальше
      a.x -= nx * (D - d) * ka; a.y -= ny * (D - d) * ka;
      b.x += nx * (D - d) * kb; b.y += ny * (D - d) * kb;
      const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, rel = va - vb;
      if (rel <= 0) continue;
      const imp = rel * 1.4 * (world.map.push || 1);
      a.vx -= nx * imp * ka; a.vy -= ny * imp * ka;
      b.vx += nx * imp * kb; b.vy += ny * imp * kb;
      if (rel > 40) {
        // столкнувший в воду должен получить очко, даже если удар был слабым
        if (va > -vb) blame(world, b, a.id); else blame(world, a, b.id);
      }
      if (rel < COLLISION.ramSpeed) continue;
      emit(world, 'crash', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: rel });
      // урон получает тот, в кого врезались: считаем по скорости каждого навстречу другому
      damageCar(world, b, Math.max(0, va) * COLLISION.ramDamage * ma.ram, a.id, { cause: 'ram' });
      damageCar(world, a, Math.max(0, -vb) * COLLISION.ramDamage * mb.ram, b.id, { cause: 'ram' });
    }
  }
}
