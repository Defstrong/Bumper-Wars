import { CAR_IDS } from '../content/cars.js';
import { MAPS, MAP_IDS } from '../content/maps/index.js';
import { BOT_NAMES } from '../content/names.js';
import { MAX_SPLIT } from '../render/views.js';
import { createWorld, stepWorld } from '../sim/world.js';

const COLORS = 12;
const shuffled = arr => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);

/**
 * Матч на этом устройстве. Экран матча пользуется только этим набором:
 * cfg, slots, stats, world, round, champion, step(), nextRound() — сетевые сессии дадут такой же.
 * @param {{players:{model:string,color:number}[], bots:number, map:string, level:string, wins:number, drones:boolean}} cfg
 */
export function createLocalSession(cfg) {
  const free = Array.from({ length: COLORS }, (_, i) => i).filter(c => !cfg.players.some(p => p.color === c));
  const names = shuffled(BOT_NAMES);
  const slots = [
    ...cfg.players.map((p, i) => ({ name: `P${i + 1}`, human: true, player: i, color: p.color, model: p.model })),
    ...Array.from({ length: cfg.bots }, (_, i) => ({ name: names[i], human: false, player: -1, color: free[i], model: CAR_IDS[i % CAR_IDS.length] })),
  ];
  const session = { cfg, slots, stats: slots.map(() => ({ wins: 0, kills: 0, damage: 0 })), world: null, round: 0, champion: -1 };
  let bag = [];

  // мешок вместо чистого случая: карта не повторится, пока не сыграны остальные
  const nextMap = () => {
    if (cfg.map !== 'random') return cfg.map;
    if (!bag.length) bag = shuffled(MAP_IDS);
    return bag.pop();
  };

  session.nextRound = () => {
    session.round++;
    session.world = createWorld({ map: MAPS[nextMap()], slots, seed: Math.floor(Math.random() * 2 ** 31), botLevel: cfg.level, drones: cfg.drones, sharedView: cfg.players.length > MAX_SPLIT });
  };
  session.step = (commands, dt) => {
    const events = stepWorld(session.world, commands, dt);
    if (events.some(e => e.type === 'roundOver')) score();
    return events;
  };
  function score() {
    const { cars, winner } = session.world;
    cars.forEach((c, i) => { session.stats[i].kills += c.kills; session.stats[i].damage += c.damageDealt; });
    if (winner >= 0 && ++session.stats[winner].wins >= cfg.wins) session.champion = winner;
  }
  session.nextRound();
  return session;
}
