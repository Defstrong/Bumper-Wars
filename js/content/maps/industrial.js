import { scatterBarrels, scatterBlocks, scatterOil } from '../../sim/arena.js';

// Промзона: конвейеры тащат машины и мины, бочек вдвое больше обычного.

const BELT_W = 40, SPEED = 70;

function beltAt(world, x, y) {
  for (const b of world.mapState.belts) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b;
  return null;
}

export default {
  id: 'industrial',
  build(world) {
    const { w, h, rng } = world;
    const len = 8 * Math.round(w * 0.3 / 8), tall = 8 * Math.round(h * 0.34 / 8);
    const row = f => 8 * Math.round((h * f - BELT_W / 2) / 8), col = f => 8 * Math.round((w * f - BELT_W / 2) / 8);
    const dir = rng.sign();
    // конвейеры замыкаются в кольцо вокруг центра
    world.mapState.belts = [
      { x: col(0.5) - len / 2, y: row(0.22), w: len, h: BELT_W, dx: dir, dy: 0 },
      { x: col(0.5) - len / 2, y: row(0.78), w: len, h: BELT_W, dx: -dir, dy: 0 },
      { x: col(0.24), y: 8 * Math.round((h - tall) / 16), w: BELT_W, h: tall, dx: 0, dy: -dir },
      { x: col(0.76), y: 8 * Math.round((h - tall) / 16), w: BELT_W, h: tall, dx: 0, dy: dir },
    ];
    const offBelt = (x, y, bw, bh) => world.mapState.belts.every(b => x > b.x + b.w + 12 || x + bw < b.x - 12 || y > b.y + b.h + 12 || y + bh < b.y - 12);
    scatterBlocks(world, [['container', 5], ['building', 4], ['jersey', 4], ['tires', 4], ['tree', 1]], 22, offBelt);
    scatterBarrels(world, 22, offBelt);
    scatterOil(world, 6);
  },
  flowAt(world, x, y) {
    const b = beltAt(world, x, y);
    return b ? { x: b.dx * SPEED, y: b.dy * SPEED } : null;
  },
};
