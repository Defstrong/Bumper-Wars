import { scatterBarrels, scatterBlocks } from '../../sim/arena.js';
import { emit } from '../../sim/events.js';
import { dist2 } from '../../sim/math.js';
import { CARS } from '../cars.js';

// Ледяное озеро: сцепления почти нет, лёд трескается от веса и взрывов и проваливается.

export const ICE_CELL = 32;
const HP = 100, WEIGHT = 10;

const cellIndex = (st, x, y) => {
  const cx = Math.floor(x / ICE_CELL), cy = Math.floor(y / ICE_CELL);
  return cx < 0 || cy < 0 || cx >= st.cols || cy >= st.rows ? -1 : cy * st.cols + cx;
};

/** Стадия трещин: 0 целый, 1–3 трещины, 4 вода */
export const iceStage = hp => (hp <= 0 ? 4 : hp > 75 ? 0 : hp > 50 ? 1 : hp > 25 ? 2 : 3);

function hurt(world, i, dmg) {
  const st = world.mapState;
  if (i < 0 || st.solid[i] || st.ice[i] <= 0) return;
  const before = iceStage(st.ice[i]);
  st.ice[i] -= dmg;
  const after = iceStage(st.ice[i]);
  if (after === before) return;
  const x = (i % st.cols + 0.5) * ICE_CELL, y = (Math.floor(i / st.cols) + 0.5) * ICE_CELL;
  emit(world, after === 4 ? 'iceBreak' : 'iceCrack', { x, y, cell: i, stage: after });
  if (after === 4) world.navDirty = true;
}

export default {
  id: 'ice',
  grip: 0.2,
  build(world) {
    const cols = Math.ceil(world.w / ICE_CELL), rows = Math.ceil(world.h / ICE_CELL);
    const st = Object.assign(world.mapState, { cols, rows, ice: new Float32Array(cols * rows).fill(HP), solid: new Uint8Array(cols * rows) });
    scatterBlocks(world, [['rock', 4], ['tree', 5], ['tires', 2]], 20);
    scatterBarrels(world, 10);
    // берег по краю и твёрдый снег вокруг камней не проваливаются, иначе последним негде будет стоять
    for (let i = 0; i < st.solid.length; i++) {
      const cx = i % cols, cy = Math.floor(i / cols), x = cx * ICE_CELL, y = cy * ICE_CELL;
      const edge = cx === 0 || cy === 0 || cx >= cols - 1 || cy >= rows - 1;
      const nearBlock = world.blocks.some(b => b.x < x + ICE_CELL && b.x + b.w > x && b.y < y + ICE_CELL && b.y + b.h > y);
      if (edge || nearBlock) st.solid[i] = 1;
    }
  },
  update(world, dt) {
    if (world.phase !== 'play') return;
    for (const c of world.cars) if (c.alive) hurt(world, cellIndex(world.mapState, c.x, c.y), WEIGHT * CARS[c.model].mass * dt);
  },
  onExplosion(world, x, y, r) {
    const st = world.mapState;
    for (let i = 0; i < st.ice.length; i++) {
      const cx = (i % st.cols + 0.5) * ICE_CELL, cy = (Math.floor(i / st.cols) + 0.5) * ICE_CELL;
      if (dist2(x, y, cx, cy) < (r + 8) ** 2) hurt(world, i, 45);
    }
  },
  isVoid(world, x, y) {
    const i = cellIndex(world.mapState, x, y);
    return i >= 0 && world.mapState.ice[i] <= 0;
  },
  dangerAt(world, x, y) {
    const i = cellIndex(world.mapState, x, y);
    return i >= 0 && !world.mapState.solid[i] && world.mapState.ice[i] < 28 ? 0.9 : 0;
  },
};
