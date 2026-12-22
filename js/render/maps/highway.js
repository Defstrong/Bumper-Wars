import { TAU } from '../../sim/math.js';
import { drawText } from '../font.js';
import { truckSprite } from '../sprites/items.js';
import { cracks, drawWalls, fillGround, grain, inPatch, oilStains, oldSkids, patches, rgb } from './common.js';

const GRASS = ['#3f5a34', '#48653a', '#374f2f'].map(rgb), DIRT = ['#6a5638', '#75603f', '#5e4c32'].map(rgb), ROAD = ['#34333f', '#393845', '#2f2e39'].map(rgb), CURB = rgb('#a8a496');

export default {
  ground(g, world, rnd) {
    const dirt = patches(world, rnd, 14, 40, 110), lanes = world.mapState.lanes;
    const laneAt = y => lanes.find(l => y >= l.y - 2 && y < l.y + l.h + 2);
    const rows = Array.from({ length: world.h }, (_, y) => laneAt(y));
    fillGround(g, world, (x, y) => {
      const l = rows[y];
      if (l) return y < l.y || y >= l.y + l.h ? CURB : grain(ROAD, rnd);
      return grain(inPatch(dirt, x, y, rnd) ? DIRT : GRASS, rnd, 0.16);
    });
    for (let i = 0; i < 260; i++) {
      const x = rnd.int(10, world.w - 10), y = rnd.int(10, world.h - 10);
      if (rows[y] || rows[Math.min(world.h - 1, y + 3)]) continue;
      g.fillStyle = '#5a8f4e'; g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2);
      g.fillStyle = '#78b05e'; g.fillRect(x + 1, y - 1, 1, 3);
      if (rnd.chance(0.15)) { g.fillStyle = rnd.pick(['#f7d34a', '#f2f0e6', '#e05fa0']); g.fillRect(x + 1, y - 2, 2, 2); }
    }
    for (const l of lanes) {
      g.fillStyle = '#c8c4b4';
      for (let x = 8; x < world.w; x += 40) {
        // стрелка на асфальте показывает, откуда едут грузовики
        const y = l.y + l.h / 2;
        if ((x / 40 | 0) % 4 === 1) for (let k = -6; k <= 6; k++) g.fillRect(x + (l.dir > 0 ? 12 - Math.abs(k) : Math.abs(k)), y + k, 3, 1);
        else g.fillRect(x, y - 1, 20, 2);
      }
    }
    cracks(g, world, rnd, 30, 'rgba(20,20,28,0.6)');
    oldSkids(g, world, rnd, 14);
    oilStains(g, world, rnd);
  },
  walls: (g, world) => drawWalls(g, world, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? '#b8b4a8' : '#8e8a7e'),
  over(ctx, world, time) {
    for (const l of world.mapState.lanes) {
      if (l.state !== 'warn' || Math.floor(time * 8) % 2) continue;
      ctx.fillStyle = 'rgba(216,67,59,0.30)'; ctx.fillRect(8, l.y, world.w - 16, l.h);
      for (let x = 40; x < world.w; x += 120) drawText(ctx, l.dir > 0 ? '→' : '←', x, l.y + 13, '#ff8a70', { scale: 3 });
    }
  },
  objects(ctx, world, time) {
    for (const t of world.movers) {
      const x = Math.round(t.x), y = Math.round(t.y), bounce = Math.sin(time * TAU * 5) > 0.6 ? 1 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x + 3, y + 5, t.w, t.h);
      ctx.drawImage(truckSprite(t.look, t.dir), x, y - bounce);
    }
  },
};
