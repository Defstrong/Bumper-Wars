import { drawWalls, cracks, fillGround, grain, hazard, inPatch, manholes, oilStains, oldSkids, patches, rgb } from './common.js';

const ASPH = ['#32313e', '#373644', '#2d2c38'].map(rgb), SLAB = ['#45434f', '#4a4856', '#403e4a'].map(rgb), JOINT = rgb('#2a2934');

export default {
  ground(g, world, rnd) {
    const rust = patches(world, rnd, 9, 40, 110);
    fillGround(g, world, (x, y) => {
      if (!inPatch(rust, x, y, rnd)) return grain(ASPH, rnd);
      return x % 32 === 0 || y % 32 === 0 ? JOINT : grain(SLAB, rnd);
    });
    cracks(g, world, rnd, 45, '#22212b');
    manholes(g, world, rnd, 9);
    oldSkids(g, world, rnd, 16);
    // погрузочная разметка вдоль стен
    for (let x = 40; x < world.w - 40; x += 34) {
      g.fillStyle = '#6a6858'; g.fillRect(x, 12, 1, 30); g.fillRect(x, world.h - 42, 1, 30);
    }
    oilStains(g, world, rnd);
    for (const b of world.mapState.belts) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(b.x - 2, b.y + 2, b.w + 6, b.h + 4);
      g.fillStyle = '#17141f'; g.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      for (let i = -4; i < b.w + 4; i++) for (const y of [b.y - 3, b.y - 2, b.y + b.h + 1, b.y + b.h + 2]) { g.fillStyle = hazard(b.x + i, y); g.fillRect(b.x + i, y, 1, 1); }
      for (let i = -4; i < b.h + 4; i++) for (const x of [b.x - 3, b.x - 2, b.x + b.w + 1, b.x + b.w + 2]) { g.fillStyle = hazard(x, b.y + i); g.fillRect(x, b.y + i, 1, 1); }
    }
  },
  walls: (g, world) => drawWalls(g, world, hazard),
  over(ctx, world, time) {
    for (const b of world.mapState.belts) {
      const horiz = b.dx !== 0, dir = b.dx || b.dy, len = horiz ? b.w : b.h, off = (((time * 70 * dir) % 16) + 16) % 16;
      ctx.fillStyle = '#26242f'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#33313f';
      for (let i = off - 16; i < len; i += 16) {
        const a = Math.max(0, i), z = Math.min(len, i + 8);
        if (z > a) horiz ? ctx.fillRect(b.x + a, b.y, z - a, b.h) : ctx.fillRect(b.x, b.y + a, b.w, z - a);
      }
      // стрелки едут вместе с лентой и показывают направление
      ctx.fillStyle = '#c9a030';
      for (let i = off - 16 + 6; i < len; i += 32) {
        for (let k = -6; k <= 6; k++) {
          const p = Math.round(i + dir * (6 - Math.abs(k)));
          if (p < 0 || p >= len - 1) continue;
          horiz ? ctx.fillRect(b.x + p, b.y + b.h / 2 + k, 2, 1) : ctx.fillRect(b.x + b.w / 2 + k, b.y + p, 1, 2);
        }
      }
    }
  },
};
