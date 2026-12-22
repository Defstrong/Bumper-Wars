import { ARENA_SIZES, COUNTDOWN, SHARED_ARENA_MAX } from '../content/balance.js';
import { cratesFor } from '../content/crates.js';
import { updateAirdrop } from './airdrop.js';
import { makeSpawns } from './arena.js';
import { updateBarrels } from './barrels.js';
import { botCommand, createBrain } from './bot.js';
import { collideCars, createCar, emptyCommand, updateCar } from './car.js';
import { spawnCrate, updateCrates } from './crates.js';
import { launchDrone, updateDrones } from './drone.js';
import { emit } from './events.js';
import { updateProjectiles } from './projectiles.js';
import { createRng } from './rng.js';
import { createZone, updateZone } from './zone.js';

/**
 * Контракт карты (content/maps):
 * build(world) — расставить препятствия; остальное необязательно:
 * grip — сцепление 0..1, push — множитель отбрасывания, spawnInset,
 * update(world, dt), isVoid(world, x, y), flowAt(world, x, y), dangerAt(world, x, y) 0..1, onExplosion(world, x, y, r).
 * Своё состояние карта держит в world.mapState.
 *
 * @typedef {{name:string, human:boolean, player:number, color:number, model:string}} Slot
 */

/**
 * @param {{map: object, slots: Slot[], seed: number, botLevel?: string, drones?: boolean, countdown?: boolean, sharedView?: boolean}} cfg
 * sharedView — несколько людей смотрят в один экран
 */
export function createWorld({ map, slots, seed, botLevel = 'normal', drones = true, countdown = true, sharedView = false }) {
  const fit = sharedView ? Math.min(slots.length, SHARED_ARENA_MAX) : slots.length;
  const size = ARENA_SIZES.find(s => fit <= s.max) || ARENA_SIZES[ARENA_SIZES.length - 1];
  const world = {
    map, seed, rng: createRng(seed), w: size.w, h: size.h,
    phase: countdown ? 'countdown' : 'play', // countdown | play | over
    countdown: countdown ? COUNTDOWN : 0, time: 0, tick: 0,
    cars: [], brains: {}, drones: [], dronesOn: drones,
    blocks: [], movers: [], barrels: [], oils: [], crates: [], projectiles: [], spawns: [],
    zone: null, crateTimer: 6, airdrop: null, mapState: {},
    nav: null, navDirty: true,
    winner: -1, events: [], nextId: 1,
  };
  world.spawns = makeSpawns(world, slots.length);
  map.build(world);
  world.zone = createZone(world);
  world.cars = slots.map((s, i) => createCar(s, i, world.spawns[i]));
  for (const c of world.cars) if (!c.human) world.brains[c.id] = createBrain(world, c, botLevel);
  for (let i = cratesFor(slots.length); i > 0; i--) spawnCrate(world, false);
  return world;
}

/**
 * Один шаг игры. Единственное место, где меняется мир.
 * @param {Record<number, import('./car.js').Command>} commands команды людей по id машины; ботами управляет sim
 * @returns {object[]} события этого шага
 */
export function stepWorld(world, commands, dt) {
  world.events = [];
  world.tick++;
  if (world.phase === 'countdown') {
    const before = Math.ceil(world.countdown);
    world.countdown -= dt;
    if (world.countdown <= 0) { world.phase = 'play'; emit(world, 'go', {}); }
    else if (Math.ceil(world.countdown) !== before) emit(world, 'count', { n: Math.ceil(world.countdown) });
    return world.events;
  }
  world.time += dt;
  updateZone(world, dt);
  updateCrates(world, dt);
  updateAirdrop(world, dt);
  updateBarrels(world, dt);
  if (world.map.update) world.map.update(world, dt);
  for (const c of world.cars) {
    if (!c.alive) continue;
    const brain = world.brains[c.id];
    updateCar(world, c, brain ? botCommand(world, c, brain, dt) : commands[c.id] || emptyCommand(), dt);
  }
  collideCars(world);
  updateProjectiles(world, dt);
  if (world.dronesOn) {
    for (const c of world.cars) if (c.human && c.diedTick === world.tick) launchDrone(world, c);
    updateDrones(world, commands, dt);
  }
  if (world.phase === 'play') checkWinner(world);
  return world.events;
}

function checkWinner(world) {
  const alive = world.cars.filter(c => c.alive);
  if (alive.length > 1) return;
  if (alive.length === 1) {
    world.winner = alive[0].id;
  } else {
    // последние погибли разом: победа тому, кто нанёс больше урона, при равенстве — ничья и переигровка
    const last = world.cars.filter(c => c.diedTick === world.tick).sort((a, b) => b.damageDealt - a.damageDealt);
    world.winner = last.length === 1 || last[0].damageDealt > last[1].damageDealt ? last[0].id : -1;
  }
  world.phase = 'over';
  emit(world, 'roundOver', { winner: world.winner });
}
