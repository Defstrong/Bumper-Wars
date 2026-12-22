import { CAR_IDS } from '../js/content/cars.js';
import { MAPS } from '../js/content/maps/index.js';
import { createWorld, stepWorld } from '../js/sim/world.js';

export const DT = 1 / 60;

export function botSlots(n, shift = 0) {
  return Array.from({ length: n }, (_, i) => ({ name: 'B' + i, human: false, player: -1, color: i, model: CAR_IDS[(i + shift) % CAR_IDS.length] }));
}

/** Раунд одних ботов до победы. Бросает исключение на NaN, зависшем раунде и застрявшей машине. */
export function playRound({ map, cars = 8, seed, level = 'normal', maxTime = 150 }) {
  const w = createWorld({ map: MAPS[map], slots: botSlots(cars, seed), seed, botLevel: level, countdown: false });
  const still = w.cars.map(c => ({ x: c.x, y: c.y, t: 0, worst: 0 }));
  const causes = {};
  while (w.phase === 'play') {
    for (const e of stepWorld(w, {}, DT)) if (e.type === 'kill') causes[e.cause] = (causes[e.cause] || 0) + 1;
    for (const c of w.cars) {
      if (!Number.isFinite(c.x + c.y + c.vx + c.vy + c.a + c.turret + c.hp)) throw new Error(`${map} #${seed}: NaN у машины ${c.id}`);
      const s = still[c.id];
      if (!c.alive) continue;
      if (Math.hypot(c.x - s.x, c.y - s.y) > 15) { s.x = c.x; s.y = c.y; s.t = 0; } else s.worst = Math.max(s.worst, s.t += DT);
    }
    if (w.time > maxTime) throw new Error(`${map} #${seed}: раунд дольше ${maxTime} с`);
  }
  return { time: w.time, winner: w.winner < 0 ? null : w.cars[w.winner].model, causes, stuck: Math.max(...still.map(s => s.worst)), world: w };
}

export function batch({ map, rounds = 50, cars = 8, level }) {
  const times = [], wins = {}, causes = {};
  let draws = 0, stuck = 0, over5 = 0;
  const t0 = performance.now();
  for (let seed = 1; seed <= rounds; seed++) {
    const r = playRound({ map, cars, seed, level });
    times.push(r.time);
    if (r.winner) wins[r.winner] = (wins[r.winner] || 0) + 1; else draws++;
    for (const k in r.causes) causes[k] = (causes[k] || 0) + r.causes[k];
    stuck = Math.max(stuck, r.stuck); if (r.stuck > 5) over5++;
  }
  times.sort((a, b) => a - b);
  const q = p => +times[Math.floor((times.length - 1) * p)].toFixed(0);
  return { map, cars, median: q(0.5), p10: q(0.1), p90: q(0.9), draws, wins, causes, stuck: +stuck.toFixed(1), over5, ms: Math.round(performance.now() - t0) };
}
