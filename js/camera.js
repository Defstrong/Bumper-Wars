'use strict';

const Cam = {
  x: 0, y: 0, zoom: 1,
  shake: 0, sx: 0, sy: 0,
  ox: 0, oy: 0,

  // Держит в кадре все точки. Зум < 1 только когда игроки разъехались — тогда пиксели неровные, это осознанный компромисс.
  update(dt, pts, snap = false) {
    if (pts.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of pts) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      const minZoom = 0.5; // дальше машины превращаются в точки — лучше стрелка у края экрана
      const want = clamp(Math.min(1, VIEW_W / (maxX - minX + 160), VIEW_H / (maxY - minY + 110)), minZoom, 1);
      if (snap) {
        this.zoom = want; this.x = cx; this.y = cy;
      } else {
        this.zoom += (want - this.zoom) * Math.min(1, dt * 2);
        this.x += (cx - this.x) * Math.min(1, dt * 6);
        this.y += (cy - this.y) * Math.min(1, dt * 6);
      }
      if (this.zoom > 0.985) this.zoom = 1;
    }

    const M = 24, hw = VIEW_W / 2 / this.zoom, hh = VIEW_H / 2 / this.zoom;
    this.x = 2 * hw >= ARENA_W + 2 * M ? ARENA_W / 2 : clamp(this.x, hw - M, ARENA_W - hw + M);
    this.y = 2 * hh >= ARENA_H + 2 * M ? ARENA_H / 2 : clamp(this.y, hh - M, ARENA_H - hh + M);

    this.shake *= Math.exp(-10 * dt);
    if (this.shake < 0.3) this.shake = 0;
    this.sx = Math.round(rand(-1, 1) * this.shake);
    this.sy = Math.round(rand(-1, 1) * this.shake);
    this.ox = Math.round(VIEW_W / 2 - this.x * this.zoom + this.sx);
    this.oy = Math.round(VIEW_H / 2 - this.y * this.zoom + this.sy);
  },

  addShake(amount, x, y) {
    const d = Math.sqrt(dist2(x, y, this.x, this.y));
    this.shake = Math.min(8, this.shake + amount * clamp(1 - d / 600, 0, 1));
  },

  apply(ctx) { ctx.setTransform(this.zoom, 0, 0, this.zoom, this.ox, this.oy); },
  screenToWorld(sx, sy) { return { x: (sx - this.ox) / this.zoom, y: (sy - this.oy) / this.zoom }; },
  worldToScreen(x, y) { return { x: x * this.zoom + this.ox, y: y * this.zoom + this.oy }; },
};
