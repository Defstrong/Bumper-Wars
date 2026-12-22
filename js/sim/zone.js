import { ZONE_FINAL_DPS, ZONE_PHASES } from '../content/balance.js';
import { freeAt } from './arena.js';
import { emit } from './events.js';

export function createZone(world) {
  const { rng, w, h } = world;
  let cx = w / 2, cy = h / 2;
  // центр зоны не должен оказаться в стене или воде: там последним негде стоять
  for (let i = 0; i < 60; i++) {
    const x = w / 2 + rng.range(-w / 8, w / 8), y = h / 2 + rng.range(-h / 8, h / 8);
    if (freeAt(world, x, y, 40)) { cx = x; cy = y; break; }
  }
  const r = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy))) + 20;
  return { cx, cy, r, base: h * 0.9, fromR: r, phase: 0, t: 0, shrinking: false, dps: ZONE_PHASES[0].dps };
}

export const zoneTarget = z => (ZONE_PHASES[z.phase] ? ZONE_PHASES[z.phase].to * z.base : 0);

export function updateZone(world, dt) {
  const z = world.zone, ph = ZONE_PHASES[z.phase];
  if (!ph) { z.dps = ZONE_FINAL_DPS; return; }
  z.dps = ph.dps;
  z.t += dt;
  if (!z.shrinking) {
    if (z.t < ph.wait) return;
    z.shrinking = true; z.t = 0; z.fromR = z.r;
    emit(world, 'zoneShrink', { phase: z.phase });
    return;
  }
  const k = Math.min(1, z.t / ph.shrink);
  z.r = z.fromR + (zoneTarget(z) - z.fromR) * k;
  if (k >= 1) { z.phase++; z.t = 0; z.shrinking = false; }
}
