import { scatterBarrels, scatterBlocks, scatterOil } from '../../sim/arena.js';

// Порт: вместо стен вода. Упал — выбыл, очко получает последний, кто толкнул.

const EDGE = 40;

const inWater = (world, x, y) => world.mapState.water.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

export default {
  id: 'port',
  push: 1.35,
  spawnInset: 120,
  build(world) {
    const { w, h, rng } = world;
    const dockW = 56, dockH = 8 * Math.round(h * 0.26 / 8);
    const at = f => 8 * Math.round((w * f - dockW / 2) / 8);
    const flip = rng.chance(0.5);
    world.mapState.water = [
      { x: 0, y: 0, w, h: EDGE }, { x: 0, y: h - EDGE, w, h: EDGE },
      { x: 0, y: 0, w: EDGE, h }, { x: w - EDGE, y: 0, w: EDGE, h },
      // два дока врезаются в пирс с разных сторон
      { x: at(flip ? 0.34 : 0.66), y: 0, w: dockW, h: dockH },
      { x: at(flip ? 0.66 : 0.34), y: h - dockH, w: dockW, h: dockH },
    ];
    world.spawns = world.spawns.map(s => (inWater(world, s.x, s.y) || inWater(world, s.x + 30, s.y) || inWater(world, s.x - 30, s.y) ? moveAshore(world, s) : s));
    const onLand = (x, y, bw, bh) => world.mapState.water.every(r => x > r.x + r.w + 34 || x + bw < r.x - 34 || y > r.y + r.h + 34 || y + bh < r.y - 34);
    scatterBlocks(world, [['container', 10], ['jersey', 3], ['tires', 2], ['building', 1]], 24, onLand);
    scatterBarrels(world, 9, onLand);
    scatterOil(world, 4);
  },
  isVoid: inWater,
};

function moveAshore(world, s) {
  const cx = world.w / 2, cy = world.h / 2;
  let { x, y } = s;
  while (inWater(world, x, y) || inWater(world, x + 30, y) || inWater(world, x - 30, y) || inWater(world, x, y - 30) || inWater(world, x, y + 30)) {
    x += (cx - x) * 0.05; y += (cy - y) * 0.05;
  }
  return { ...s, x, y };
}
