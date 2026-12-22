import { DRONE } from '../content/balance.js';
import { emit } from './events.js';

// Выбывший игрок пересаживается в дрон: мешать может, победить в раунде — нет.

export function launchDrone(world, c) {
  world.drones.push({ owner: c.id, x: c.x, y: c.y, vx: 0, vy: 0, a: 0, cd: 2.5 });
}

export function updateDrones(world, commands, dt) {
  const z = world.zone;
  for (const d of world.drones) {
    const cmd = commands[d.owner];
    d.cd -= dt;
    if (!cmd) continue;
    const m = Math.max(1, Math.hypot(cmd.mx, cmd.my)), k = 1 - Math.exp(-DRONE.accel * dt);
    d.vx += ((cmd.mx / m) * DRONE.speed - d.vx) * k;
    d.vy += ((cmd.my / m) * DRONE.speed - d.vy) * k;
    d.x += d.vx * dt; d.y += d.vy * dt;
    const r = Math.hypot(d.x - z.cx, d.y - z.cy), lim = Math.max(30, z.r);
    if (r > lim) { d.x = z.cx + ((d.x - z.cx) / r) * lim; d.y = z.cy + ((d.y - z.cy) / r) * lim; }
    d.x = Math.min(world.w, Math.max(0, d.x)); d.y = Math.min(world.h, Math.max(0, d.y));
    if (!cmd.fire || d.cd > 0 || world.phase !== 'play') continue;
    d.cd = DRONE.cooldown;
    world.projectiles.push({ id: world.nextId++, kind: 'bomb', x: d.x, y: d.y, age: 0, life: DRONE.fall, max: DRONE.fall, blast: DRONE.r, dmg: DRONE.dmg, owner: d.owner });
    emit(world, 'bombDrop', { x: d.x, y: d.y });
  }
}
