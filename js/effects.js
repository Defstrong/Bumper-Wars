'use strict';

const FIRE_COLORS = ['#fff6c0', '#f7d34a', '#f08a24', '#d8433b', '#4a4458'];
const SMOKE_COLORS = ['#6b6680', '#4a4458', '#2e2a3a'];

const FX = {
  parts: [],
  texts: [],
  beams: [],
  flashes: [],

  reset() {
    this.parts.length = 0; this.texts.length = 0; this.beams.length = 0; this.flashes.length = 0;
  },

  spawn(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + rand(-o.spread, o.spread) : rand(0, TAU);
      const s = rand(o.spd[0], o.spd[1]);
      const life = rand(o.life[0], o.life[1]);
      const j = o.jitter || 0;
      this.parts.push({
        x: x + rand(-j, j), y: y + rand(-j, j),
        vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0),
        life, max: life, colors: o.colors, size: randInt(o.size[0], o.size[1]), drag: o.drag || 0,
      });
    }
  },

  update(dt) {
    let j = 0;
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      this.parts[j++] = p;
    }
    this.parts.length = j;
    for (const t of this.texts) { t.life -= dt; t.y -= 14 * dt; }
    this.texts = this.texts.filter(t => t.life > 0);
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter(b => b.life > 0);
    for (const f of this.flashes) f.life -= dt;
    this.flashes = this.flashes.filter(f => f.life > 0);
  },

  draw(ctx) {
    for (const f of this.flashes) pixDisk(ctx, f.x, f.y, f.r * (f.life / 0.1), f.life > 0.05 ? '#ffffff' : '#fff6c0');
    for (const p of this.parts) {
      const i = Math.min(p.colors.length - 1, Math.floor((1 - p.life / p.max) * p.colors.length));
      ctx.fillStyle = p.colors[i];
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    for (const b of this.beams) {
      pixLine(ctx, b.x0, b.y0, b.x1, b.y1, b.color, b.life > 0.12 ? 3 : 2);
      if (b.life > 0.08) pixLine(ctx, b.x0 + 1, b.y0 + 1, b.x1 + 1, b.y1 + 1, '#ffffff', 1);
    }
  },

  muzzle(x, y, a) {
    this.spawn(x, y, 3, { dir: a, spread: 0.4, spd: [40, 90], life: [0.04, 0.1], colors: ['#fff6c0', '#f7d34a'], size: [1, 2] });
  },
  sparks(x, y, color, n = 4) {
    this.spawn(x, y, n, { spd: [30, 120], life: [0.1, 0.3], colors: ['#ffffff', color], size: [1, 1], drag: 3 });
  },
  smoke(x, y) {
    this.spawn(x, y, 1, { spd: [5, 15], life: [0.6, 1.2], colors: SMOKE_COLORS, size: [2, 3], drag: 1, vy: -12, jitter: 3 });
  },
  fire(x, y) {
    this.spawn(x, y, 1, { spd: [5, 20], life: [0.2, 0.4], colors: FIRE_COLORS, size: [1, 2], vy: -15 });
  },
  explosion(x, y, r) {
    this.flashes.push({ x, y, r: r * 0.5, life: 0.1 });
    this.spawn(x, y, Math.round(r * 0.9), { spd: [20, r * 4], life: [0.2, 0.6], colors: FIRE_COLORS, size: [1, 3], drag: 4 });
    this.spawn(x, y, Math.round(r * 0.4), { spd: [10, 50], life: [0.7, 1.4], colors: SMOKE_COLORS, size: [2, 4], drag: 2, vy: -10 });
  },
  text(x, y, str, color) {
    this.texts.push({ x, y, str, color, life: 1.1 });
  },
  beam(x0, y0, x1, y1, color) {
    this.beams.push({ x0, y0, x1, y1, color, life: 0.25 });
  },
};
