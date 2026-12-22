import { BOT_LEVELS, BOT_LOOT_TIME } from '../content/balance.js';
import { WEAPONS } from '../content/weapons.js';
import { barrelAt, segmentBlocked, solidAt, voidAt } from './arena.js';
import { emptyCommand } from './car.js';
import { TAU, angDiff, clamp, dist2 } from './math.js';
import { clearLine, findPath } from './nav.js';

// Бот — такой же источник команд, как игрок: читает мир и возвращает Command, сам ничего не меняет кроме памяти ai.

export function createBrain(world, c, level) {
  return {
    level, think: world.rng.range(0, 0.3), mode: 'wander', gx: c.x, gy: c.y, path: null, enemy: -1, aimErr: 0,
    stuckT: 0, reverseT: 0, revSteer: 1, burst: world.rng.range(0, 1), orbit: world.rng.sign(), avoidDir: world.rng.sign(),
  };
}

const danger = (world, x, y) => (world.map.dangerAt ? world.map.dangerAt(world, x, y) : 0);

export function botCommand(world, c, ai, dt) {
  const lv = BOT_LEVELS[ai.level], cmd = emptyCommand();
  ai.think -= dt;
  ai.burst -= dt;
  if (ai.burst < -lv.rest) ai.burst = lv.fire * world.rng.range(0.7, 1.3);
  if (ai.think <= 0) {
    ai.think = lv.think * world.rng.range(0.8, 1.2);
    think(world, c, ai, lv);
  }
  drive(world, c, ai, lv, cmd, dt);
  aim(world, c, ai, lv, cmd);
  return cmd;
}

function drive(world, c, ai, lv, cmd, dt) {
  const speed = Math.hypot(c.vx, c.vy);
  if (ai.reverseT > 0) {
    ai.reverseT -= dt;
    // не сдаём задом в воду
    if (voidAt(world, c.x - Math.cos(c.a) * 24, c.y - Math.sin(c.a) * 24)) ai.reverseT = 0;
    cmd.throttle = -1; cmd.steer = ai.revSteer;
    return;
  }
  const wp = waypoint(world, c, ai);
  const diff = angDiff(Math.atan2(wp.y - c.y, wp.x - c.x), c.a);
  const turn = diff + avoid(world, c, ai, speed);
  const goal = Math.hypot(ai.gx - c.x, ai.gy - c.y);

  cmd.steer = clamp(turn * 2.5, -1, 1);
  cmd.throttle = Math.abs(turn) > 1.6 ? 0.4 : 1;
  if (goal < 25 && ai.mode !== 'attack') cmd.throttle = 0.3;

  // тормозной путь длиннее обычного обзора: перед водой смотрим по вектору скорости
  const look = speed * speed / 700 + 22, k = speed > 1 ? look / speed : 0;
  if (speed > 40 && voidAt(world, c.x + c.vx * k, c.y + c.vy * k)) cmd.throttle = -1;

  if (speed < 12 && cmd.throttle > 0) {
    ai.stuckT += dt;
    if (ai.stuckT > 0.6) { ai.reverseT = 0.6; ai.revSteer = world.rng.sign(); ai.stuckT = 0; ai.path = null; ai.think = 0; }
  } else {
    ai.stuckT = 0;
  }
  const straight = Math.abs(turn) < 0.3 && cmd.throttle > 0;
  cmd.nitro = straight && ((ai.mode === 'zone' && goal > 150) || ai.mode === 'flee' || (ai.mode === 'attack' && WEAPONS[c.weapon].prefer < 60 && goal > 80));
  cmd.brake = lv.drift && !cmd.nitro && cmd.throttle > 0 && Math.abs(diff) > 0.8 && speed > 110 && c.nitro < 0.9 && !world.map.isVoid;
}

/** Ближайшая точка, до которой можно ехать по прямой: сама цель или дальняя видимая точка пути */
function waypoint(world, c, ai) {
  if (!ai.path) return { x: ai.gx, y: ai.gy };
  while (ai.path.length > 1 && (dist2(c.x, c.y, ai.path[0].x, ai.path[0].y) < 20 * 20 || clearLine(world, c.x, c.y, ai.path[1].x, ai.path[1].y))) ai.path.shift();
  return ai.path[0];
}

function aim(world, c, ai, lv, cmd) {
  const e = ai.enemy >= 0 ? world.cars[ai.enemy] : null, w = WEAPONS[c.weapon];
  if (!e || !e.alive) { cmd.aim = c.a; return; }
  const d = Math.hypot(e.x - c.x, e.y - c.y), t = (d / w.projSpeed) * lv.lead;
  cmd.aim = Math.atan2(e.y + e.vy * t - c.y, e.x + e.vx * t - c.x) + ai.aimErr;
  if (w.fire === 'mine') cmd.fire = d < 110 && (e.x - c.x) * Math.cos(c.a) + (e.y - c.y) * Math.sin(c.a) < 0;
  else cmd.fire = ai.burst > 0 && Math.abs(angDiff(cmd.aim, c.turret)) < lv.arc && d < w.range;
}

function setGoal(world, c, ai, mode, x, y) {
  ai.mode = mode;
  ai.gx = clamp(x, 30, world.w - 30); ai.gy = clamp(y, 30, world.h - 30);
  ai.path = clearLine(world, c.x, c.y, ai.gx, ai.gy) ? null : findPath(world, c.x, c.y, ai.gx, ai.gy);
}

function think(world, c, ai, lv) {
  const { rng, zone: z } = world;
  ai.enemy = chooseEnemy(world, c, ai, lv);
  ai.aimErr = rng.range(-lv.aimErr, lv.aimErr);

  if (danger(world, c.x, c.y) > 0.5) {
    const safe = safeSpot(world, c);
    if (safe) { setGoal(world, c, ai, 'flee', safe.x, safe.y); return; }
  }
  if (Math.hypot(c.x - z.cx, c.y - z.cy) > z.r - 50) { setGoal(world, c, ai, 'zone', z.cx, z.cy); return; }

  if (c.hp < c.maxHp * 0.35) {
    const fix = nearestCrate(world, c, 500, k => k === 'repair' || k === 'shield');
    if (fix) { setGoal(world, c, ai, 'loot', fix.x, fix.y); return; }
  }
  const drop = world.airdrop;
  if (drop && drop.landed && world.crates.some(cr => cr.id === drop.crate) && dist2(c.x, c.y, drop.x, drop.y) < 420 * 420) {
    setGoal(world, c, ai, 'loot', drop.x, drop.y); return;
  }
  if (ai.enemy >= 0) {
    const e = world.cars[ai.enemy], pref = WEAPONS[c.weapon].prefer;
    // Точка вокруг цели может попасть в стену или воду — тогда едем с другой стороны
    for (const side of [ai.orbit, -ai.orbit]) {
      const a = Math.atan2(c.y - e.y, c.x - e.x) + side * 0.7, x = e.x + Math.cos(a) * pref, y = e.y + Math.sin(a) * pref;
      if (solidAt(world, x, y) || voidAt(world, x, y) || danger(world, x, y) > 0.3) continue;
      ai.orbit = side;
      setGoal(world, c, ai, 'attack', x, y);
      return;
    }
    setGoal(world, c, ai, 'attack', e.x, e.y);
    return;
  }
  const loot = (c.weapon === 'mg' && nearestCrate(world, c, 600, k => k === 'weapon')) || nearestCrate(world, c, 250, () => true);
  if (loot) { setGoal(world, c, ai, 'loot', loot.x, loot.y); return; }

  if (ai.mode !== 'wander' || dist2(c.x, c.y, ai.gx, ai.gy) < 40 * 40 || rng.chance(0.03)) {
    for (let i = 0; i < 8; i++) {
      const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * Math.min(z.r * 0.7, 400);
      const x = z.cx + Math.cos(a) * r, y = z.cy + Math.sin(a) * r;
      if (solidAt(world, x, y) || voidAt(world, x, y)) continue;
      setGoal(world, c, ai, 'wander', x, y);
      return;
    }
  }
}

/** Ближайший видимый враг; уже занятые другими ботами цели «дальше», чтобы не наваливались толпой */
function chooseEnemy(world, c, ai, lv) {
  const sight = world.time < BOT_LOOT_TIME ? lv.sight * 0.45 : lv.sight;
  let best = -1, bs = Infinity;
  for (const o of world.cars) {
    if (o === c || !o.alive) continue;
    const d = Math.sqrt(dist2(c.x, c.y, o.x, o.y));
    if (d > sight) continue;
    let score = d;
    for (const [id, b] of Object.entries(world.brains)) if (+id !== c.id && b.enemy === o.id && world.cars[id].alive) score += 70;
    if (o.id === ai.enemy) score -= 40;
    if (score < bs && !segmentBlocked(world, c.x, c.y, o.x, o.y)) { bs = score; best = o.id; }
  }
  return best;
}

function safeSpot(world, c) {
  let best = null, bd = Infinity;
  for (let r = 40; r <= 120; r += 40) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
      if (solidAt(world, x, y) || voidAt(world, x, y) || danger(world, x, y) > 0.3) continue;
      const turn = Math.abs(angDiff(a, c.a)) * 25 + r;
      if (turn < bd && clearLine(world, c.x, c.y, x, y)) { bd = turn; best = { x, y }; }
    }
  }
  return best;
}

function nearestCrate(world, c, range, ok) {
  const z = world.zone;
  let best = null, bd = range * range;
  for (const cr of world.crates) {
    if (!ok(cr.kind) || dist2(cr.x, cr.y, z.cx, z.cy) > z.r * z.r || voidAt(world, cr.x, cr.y)) continue;
    const d = dist2(c.x, c.y, cr.x, cr.y);
    if (d < bd) { bd = d; best = cr; }
  }
  return best;
}

// Три луча вперёд: путь знает только о стенах, а мины, грузовики и бочки объезжаем на ходу
function avoid(world, c, ai, speed) {
  const look = 24 + speed * 0.16;
  const blocked = off => {
    const a = c.a + off, x = c.x + Math.cos(a) * look, y = c.y + Math.sin(a) * look;
    return solidAt(world, x, y) || voidAt(world, x, y) || barrelAt(world, x, y, 7) !== null || danger(world, x, y) > 0.7
      || world.projectiles.some(p => p.kind === 'mine' && dist2(p.x, p.y, x, y) < 18 * 18);
  };
  const f = blocked(0), l = blocked(-0.5), r = blocked(0.5);
  if (l && !r) return 1.2;
  if (r && !l) return -1.2;
  return f || (l && r) ? ai.avoidDir * 1.5 : 0;
}
