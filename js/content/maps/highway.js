import { CAR_R } from '../balance.js';
import { scatterBarrels, scatterBlocks, scatterOil } from '../../sim/arena.js';
import { damageCar } from '../../sim/combat.js';
import { emit } from '../../sim/events.js';

// Шоссе: по полосам проносятся грузовики. Перед выездом полоса мигает.

const LANE_H = 48, SPEED = 430, WARN = 1.6;
const TRUCK = { w: 72, h: 26, dmg: 110 };

export default {
  id: 'highway',
  build(world) {
    const { h, rng } = world;
    world.mapState.lanes = [0.27, 0.5, 0.73].map((f, i) => ({
      y: 8 * Math.round((h * f - LANE_H / 2) / 8), h: LANE_H, dir: i % 2 ? -1 : 1,
      state: 'idle', t: rng.range(3, 8), truck: null,
    }));
    const offRoad = (x, y, w, bh) => world.mapState.lanes.every(l => y > l.y + l.h + 6 || y + bh < l.y - 6);
    scatterBlocks(world, [['jersey', 7], ['tree', 6], ['tires', 4], ['building', 3], ['container', 2]], 24, offRoad);
    scatterBarrels(world, 11, offRoad);
    scatterOil(world, 6);
  },
  update(world, dt) {
    for (const l of world.mapState.lanes) {
      if (l.state !== 'drive') l.t -= dt;
      if (l.state === 'idle' && l.t <= 0) {
        l.state = 'warn'; l.t = WARN;
        emit(world, 'truckWarn', { x: l.dir > 0 ? 0 : world.w, y: l.y + l.h / 2 });
      } else if (l.state === 'warn' && l.t <= 0) {
        l.state = 'drive';
        l.truck = { id: world.nextId++, kind: 'truck', x: l.dir > 0 ? -TRUCK.w : world.w, y: l.y + (l.h - TRUCK.h) / 2, w: TRUCK.w, h: TRUCK.h, dir: l.dir, look: world.rng.int(0, 3), hp: Infinity, hit: [] };
        world.movers.push(l.truck);
      } else if (l.state === 'drive') {
        driveTruck(world, l, dt);
      }
    }
  },
  dangerAt(world, x, y) {
    for (const l of world.mapState.lanes) {
      if (l.state === 'idle' || y < l.y - 4 || y > l.y + l.h + 4) continue;
      const t = l.truck;
      if (!t || (x - t.x - t.w / 2) * l.dir > -50) return 1; // позади грузовика уже безопасно
    }
    return 0;
  },
};

function driveTruck(world, l, dt) {
  const t = l.truck;
  t.x += l.dir * SPEED * dt;
  if (t.x > world.w || t.x < -t.w) {
    world.movers = world.movers.filter(m => m !== t);
    l.truck = null; l.state = 'idle'; l.t = world.rng.range(5, 11);
    return;
  }
  for (const c of world.cars) {
    if (!c.alive || t.hit.includes(c.id)) continue;
    if (c.x < t.x - CAR_R || c.x > t.x + t.w + CAR_R || c.y < t.y - CAR_R || c.y > t.y + t.h + CAR_R) continue;
    t.hit.push(c.id);
    // подбрасываем вперёд и вбок, чтобы машина ушла с полосы, а не застряла перед бампером
    const side = c.y < t.y + t.h / 2 ? -1 : 1;
    c.vx = l.dir * SPEED * 0.9; c.vy = side * 230;
    c.y = side < 0 ? t.y - CAR_R - 1 : t.y + t.h + CAR_R + 1;
    emit(world, 'crash', { x: c.x, y: c.y, force: 300 });
    damageCar(world, c, TRUCK.dmg, -1, { cause: 'truck' });
  }
}
