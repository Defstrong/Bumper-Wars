import { ICE_CELL, iceStage } from '../../content/maps/ice.js';
import { drawWalls, drawWater, fillGround, inPatch, patches, rgb } from './common.js';

const ICE = ['#a8cce0', '#b4d6e8', '#9cc0d6'].map(rgb), SNOW = ['#e8f2f8', '#f6fbff', '#d8e6f0'].map(rgb);

// Трещины по стадиям: ломаные от центра клетки
const CRACK = [
  [], [[16, 16, 6, 9], [16, 16, 25, 21]], [[16, 16, 4, 24], [16, 16, 27, 6], [16, 16, 18, 29]], [[16, 16, 1, 14], [16, 16, 31, 17], [16, 16, 13, 1], [6, 9, 2, 2], [25, 21, 30, 29]],
];

function crackLine(g, ox, oy, [x0, y0, x1, y1], rnd) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = ox + Math.round(x0 + ((x1 - x0) * i) / n + (rnd.next() - 0.5) * 2), y = oy + Math.round(y0 + ((y1 - y0) * i) / n + (rnd.next() - 0.5) * 2);
    g.fillStyle = '#4a7a9a'; g.fillRect(x, y, 1, 1);
    g.fillStyle = '#e8f6ff'; g.fillRect(x + 1, y, 1, 1);
  }
}

export default {
  snow: true,
  ground(g, world, rnd) {
    const st = world.mapState, snow = patches(world, rnd, 12, 30, 80);
    fillGround(g, world, (x, y) => {
      const solid = st.solid[Math.floor(y / ICE_CELL) * st.cols + Math.floor(x / ICE_CELL)];
      const n = rnd.next();
      if (solid || inPatch(snow, x, y, rnd)) return SNOW[n < 0.12 ? 1 : n < 0.24 ? 2 : 0];
      // косые блики на чистом льду
      const s = (x + y * 2) % 97;
      return s < 3 || (s > 40 && s < 42) ? ICE[1] : ICE[n < 0.06 ? 2 : 0];
    });
    g.fillStyle = 'rgba(120,170,200,0.5)';
    for (let i = 0; i < 50; i++) {
      let x = rnd.int(20, world.w - 20), y = rnd.int(20, world.h - 20);
      const dx = rnd.range(-1, 1);
      for (let s = rnd.int(15, 60); s > 0; s--) { g.fillRect(Math.round(x), y, 1, 1); x += dx; y++; }
    }
  },
  walls: (g, world) => drawWalls(g, world, (x, y) => ((x * 7 + y * 13) % 11 < 2 ? '#c8dae6' : (x + y) % 23 < 3 ? '#ffffff' : '#eaf3f9')),
  under: (ctx, world, time) => drawWater(ctx, world, 'ice', time),
  /** Перерисовывает только клетки, у которых сменилась стадия */
  sync(g, world, memo, rnd) {
    const st = world.mapState;
    memo.seen = memo.seen || new Uint8Array(st.ice.length);
    for (let i = 0; i < st.ice.length; i++) {
      const stage = iceStage(st.ice[i]);
      if (stage === memo.seen[i]) continue;
      const x = (i % st.cols) * ICE_CELL, y = Math.floor(i / st.cols) * ICE_CELL;
      if (stage < 4) {
        for (let s = memo.seen[i] + 1; s <= stage; s++) for (const l of CRACK[s]) crackLine(g, x, y, l, rnd);
        if (stage === 3) { g.fillStyle = 'rgba(40,90,130,0.35)'; g.fillRect(x, y, ICE_CELL, ICE_CELL); }
      } else {
        for (let k = 0; k < ICE_CELL; k++) {
          const a = rnd.int(0, 3), b = rnd.int(0, 3);
          g.clearRect(x + a, y + k, ICE_CELL - a - b, 1);
          g.fillStyle = '#e8f6ff'; g.fillRect(x + a, y + k, 1, 1); g.fillRect(x + ICE_CELL - b - 1, y + k, 1, 1);
        }
      }
      memo.seen[i] = stage;
    }
  },
};
