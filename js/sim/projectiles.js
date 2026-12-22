import { CAR_R } from '../content/balance.js';
import { barrelAt, solidAt, voidAt } from './arena.js';
import { damageBarrel, damageCar, explode, pushCar } from './combat.js';
import { emit } from './events.js';
import { angDiff, clamp, dist2 } from './math.js';

function carAt(world, x, y, r, exceptId) {
  for (const c of world.cars) if (c.alive && c.id !== exceptId && dist2(x, y, c.x, c.y) < (CAR_R - 1 + r) ** 2) return c;
  return null;
}

function nearestAhead(world, p, range) {
  let best = -1, bd = range * range;
  for (const c of world.cars) {
    if (!c.alive || c.id === p.owner) continue;
    const d = dist2(p.x, p.y, c.x, c.y);
    if (d < bd && Math.abs(angDiff(Math.atan2(c.y - p.y, c.x - p.x), p.a)) < 1.2) { bd = d; best = c.id; }
  }
  return best;
}

// Каждый обработчик возвращает false, когда снаряд пора убрать
const STEP = {
  bullet(world, p, dt) {
    if (p.life <= 0) return false;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (solidAt(world, nx, ny)) {
      emit(world, 'impact', { x: p.x, y: p.y, look: p.look });
      if (p.bounces <= 0) return false;
      p.bounces--; p.bounced = true;
      const hx = solidAt(world, nx, p.y), hy = solidAt(world, p.x, ny);
      if (hx || !hy) p.vx = -p.vx;
      if (hy || !hx) p.vy = -p.vy;
      return true;
    }
    p.x = nx; p.y = ny;
    const b = barrelAt(world, p.x, p.y, 1);
    if (b) { damageBarrel(world, b, p.dmg, p.owner); emit(world, 'impact', { x: p.x, y: p.y, look: p.look }); return false; }
    // после рикошета снаряд может задеть и своего
    const c = carAt(world, p.x, p.y, 1, p.bounced ? -1 : p.owner);
    if (!c) return true;
    pushCar(c, p.vx * 0.015, p.vy * 0.015);
    damageCar(world, c, p.dmg, p.owner);
    return false;
  },

  rocket(world, p, dt) {
    if (p.homing) {
      if (p.target < 0 || !world.cars[p.target].alive) p.target = nearestAhead(world, p, 420);
      if (p.target >= 0) {
        const t = world.cars[p.target];
        p.a += clamp(angDiff(Math.atan2(t.y - p.y, t.x - p.x), p.a), -p.homing * dt, p.homing * dt);
      }
    }
    p.speed = Math.min(p.maxSpeed, p.speed + 400 * dt);
    const nx = p.x + Math.cos(p.a) * p.speed * dt, ny = p.y + Math.sin(p.a) * p.speed * dt;
    // взрываемся перед стеной: точка внутри блока закрыла бы взрыв от всех
    if (p.life > 0 && !solidAt(world, nx, ny)) {
      p.x = nx; p.y = ny;
      if (!barrelAt(world, nx, ny, 2) && !carAt(world, nx, ny, 2, p.age < 0.3 ? p.owner : -1)) return true;
    }
    explode(world, p.x, p.y, p.blast, p.dmg, p.owner);
    return false;
  },

  flame(world, p, dt) {
    if (p.life <= 0) return false;
    const k = Math.exp(-2.5 * dt);
    p.vx *= k; p.vy *= k;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (solidAt(world, p.x, p.y)) return false;
    const b = barrelAt(world, p.x, p.y, 2);
    if (b) { damageBarrel(world, b, 2, p.owner); return false; }
    const c = carAt(world, p.x, p.y, 2, p.owner);
    if (!c) return true;
    damageCar(world, c, p.dmg, p.owner);
    if (c.shield <= 0) { c.burn = Math.max(c.burn, p.burn); c.burnBy = p.owner; }
    return false;
  },

  mine(world, p, dt) {
    p.arm -= dt;
    const k = Math.exp(-4 * dt), flow = world.map.flowAt ? world.map.flowAt(world, p.x, p.y) : null;
    p.vx *= k; p.vy *= k;
    const nx = p.x + (p.vx + (flow ? flow.x : 0)) * dt, ny = p.y + (p.vy + (flow ? flow.y : 0)) * dt;
    if (solidAt(world, nx, ny)) { p.vx = 0; p.vy = 0; } else { p.x = nx; p.y = ny; }
    if (voidAt(world, p.x, p.y)) { emit(world, 'splash', { x: p.x, y: p.y }); return false; }
    if (p.trigger < 0) {
      if (p.arm <= 0 && carAt(world, p.x, p.y, 4, -1)) p.trigger = 0.15;
      else if (p.life <= 0) p.trigger = 0;
      return true;
    }
    p.trigger -= dt;
    if (p.trigger > 0) return true;
    explode(world, p.x, p.y, p.blast, p.dmg, p.owner);
    return false;
  },

  bomb(world, p) {
    if (p.life > 0) return true;
    explode(world, p.x, p.y, p.blast, p.dmg, p.owner);
    return false;
  },
};

export function updateProjectiles(world, dt) {
  // взрывы меняют только триггеры мин, новых снарядов во время шага не появляется
  world.projectiles = world.projectiles.filter(p => {
    p.life -= dt; p.age += dt;
    return STEP[p.kind](world, p, dt);
  });
}
