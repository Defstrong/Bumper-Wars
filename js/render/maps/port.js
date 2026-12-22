import { cracks, drawWater, fillGround, grain, hazard, manholes, oilStains, oldSkids, rgb } from './common.js';

const CONC = ['#6a6a74', '#70707a', '#63636d'].map(rgb), JOINT = rgb('#53535e');

export default {
  ground(g, world, rnd) {
    const water = world.mapState.water;
    fillGround(g, world, (x, y) => (x % 64 < 1 || y % 48 < 1 ? JOINT : grain(CONC, rnd)));
    cracks(g, world, rnd, 40, '#4d4d58');
    manholes(g, world, rnd, 6);
    oldSkids(g, world, rnd, 14);
    // крановые рельсы через весь пирс
    for (const f of [0.38, 0.62]) {
      const y = Math.round(world.h * f);
      for (let x = 0; x < world.w; x += 10) { g.fillStyle = '#4a4a55'; g.fillRect(x, y - 1, 4, 10); }
      for (const o of [1, 6]) { g.fillStyle = '#2e2d38'; g.fillRect(0, y + o, world.w, 2); g.fillStyle = '#a8a5b8'; g.fillRect(0, y + o, world.w, 1); }
    }
    oilStains(g, world, rnd);
    // край пирса: жёлтая полоса предупреждает, что дальше вода
    for (const r of water) {
      for (let y = r.y - 8; y < r.y + r.h + 8; y++) {
        for (let x = r.x - 8; x < r.x + r.w + 8; x++) {
          const d = Math.max(r.x - x, x - r.x - r.w + 1, r.y - y, y - r.y - r.h + 1);
          if (d < 1 || d > 8) continue;
          g.fillStyle = d < 3 ? '#8e8e98' : d < 7 ? hazard(x, y) : '#55555f';
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    for (const r of water) g.clearRect(r.x, r.y, r.w, r.h);
    // стенка причала под верхним краем воды
    g.globalCompositeOperation = 'destination-over';
    for (const r of water) if (r.y > 0 || r.h < world.h * 0.5) { g.fillStyle = '#3a3a46'; if (r.y > 0) g.fillRect(r.x, r.y, r.w, 4); }
    g.globalCompositeOperation = 'source-over';
  },
  walls() {},
  under: (ctx, world, time) => drawWater(ctx, world, 'sea', time),
};
