import { TAU } from '../sim/math.js';
import { PAL } from './palette.js';
import { pixDisk, pixLine, pixRing } from './pixels.js';

const MAX_PARTS = 900; // цепные взрывы при 12 машинах не должны ронять частоту кадров
export const FIRE = ['#fff6c0', '#f7d34a', '#f08a24', '#d8433b', '#4a4458'];
export const SMOKE = ['#7d7894', '#4a4458', '#2e2a3a'];
const WATER = ['#ffffff', '#a8dcf0', '#5a9ec4'];

const rand = (a, b) => a + Math.random() * (b - a);

export function createEffects() {
  const parts = [], fx = { texts: [], beams: [], flashes: [], rings: [] };

  /** @param {{dir?:number,spread?:number,spd:number[],life:number[],colors:string[],size:number[],drag?:number,jitter?:number,vx?:number,vy?:number}} o */
  fx.spawn = (x, y, n, o) => {
    const j = o.jitter || 0;
    for (let i = 0; i < n && parts.length < MAX_PARTS; i++) {
      const a = o.dir !== undefined ? o.dir + rand(-o.spread, o.spread) : rand(0, TAU), s = rand(o.spd[0], o.spd[1]), life = rand(o.life[0], o.life[1]);
      parts.push({
        x: x + rand(-j, j), y: y + rand(-j, j), vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0),
        life, max: life, colors: o.colors, size: Math.round(rand(o.size[0], o.size[1])), drag: o.drag || 0,
      });
    }
  };

  fx.update = dt => {
    let j = 0;
    for (const p of parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt;
      parts[j++] = p;
    }
    parts.length = j;
    for (const t of fx.texts) t.y -= 14 * dt;
    for (const k of ['texts', 'beams', 'flashes', 'rings']) fx[k] = fx[k].filter(o => (o.life -= dt) > 0);
  };

  fx.draw = ctx => {
    for (const f of fx.flashes) pixDisk(ctx, f.x, f.y, f.r * (f.life / 0.1), f.life > 0.05 ? '#ffffff' : '#fff6c0');
    for (const r of fx.rings) pixRing(ctx, r.x, r.y, r.r * (1 - r.life / r.max), 2, r.color, 2);
    for (const p of parts) {
      ctx.fillStyle = p.colors[Math.min(p.colors.length - 1, Math.floor((1 - p.life / p.max) * p.colors.length))];
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    for (const b of fx.beams) {
      pixLine(ctx, b.x0, b.y0, b.x1, b.y1, PAL.cyan, b.life > 0.12 ? 3 : 2);
      if (b.life > 0.08) pixLine(ctx, b.x0 + 1, b.y0 + 1, b.x1 + 1, b.y1 + 1, '#ffffff', 1);
    }
  };

  fx.muzzle = (x, y, a, big) => fx.spawn(x, y, big ? 8 : 3, { dir: a, spread: 0.4, spd: [40, big ? 160 : 90], life: [0.04, big ? 0.18 : 0.1], colors: ['#fff6c0', '#f7d34a', '#f08a24'], size: [1, big ? 3 : 2] });
  fx.sparks = (x, y, color, n = 4) => fx.spawn(x, y, n, { spd: [30, 120], life: [0.1, 0.3], colors: ['#ffffff', color], size: [1, 1], drag: 3 });
  fx.smoke = (x, y) => fx.spawn(x, y, 1, { spd: [5, 15], life: [0.6, 1.2], colors: SMOKE, size: [2, 4], drag: 1, vy: -12, jitter: 4 });
  fx.fire = (x, y) => fx.spawn(x, y, 1, { spd: [5, 20], life: [0.2, 0.45], colors: FIRE, size: [1, 3], vy: -15, jitter: 6 });
  fx.debris = (x, y, w, h, colors) => fx.spawn(x + w / 2, y + h / 2, 26, { spd: [30, 150], life: [0.3, 0.8], colors, size: [1, 3], drag: 4, jitter: Math.min(w, h) / 2 });
  fx.splash = (x, y) => {
    fx.rings.push({ x, y, r: 22, life: 0.5, max: 0.5, color: '#a8dcf0' });
    fx.spawn(x, y, 30, { spd: [20, 110], life: [0.3, 0.7], colors: WATER, size: [1, 3], drag: 3, vy: -20 });
  };
  fx.explosion = (x, y, r, flashes) => {
    if (flashes) fx.flashes.push({ x, y, r: r * 0.55, life: 0.1 });
    fx.rings.push({ x, y, r: r * 1.1, life: 0.22, max: 0.22, color: '#fff6c0' });
    fx.spawn(x, y, Math.round(r * 0.9), { spd: [20, r * 4], life: [0.2, 0.6], colors: FIRE, size: [1, 4], drag: 4 });
    fx.spawn(x, y, Math.round(r * 0.4), { spd: [10, 50], life: [0.7, 1.4], colors: SMOKE, size: [2, 5], drag: 2, vy: -10 });
  };
  fx.text = (x, y, str, color) => fx.texts.push({ x, y, str, color, life: 1.2 });
  fx.beam = (x0, y0, x1, y1) => fx.beams.push({ x0, y0, x1, y1, life: 0.25 });
  return fx;
}
