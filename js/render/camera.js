import { clamp } from '../sim/math.js';

export const VIEW_W = 480, VIEW_H = 270;

// При таком зуме арена общего экрана (sharedView) помещается целиком, поэтому никто не теряется за краем
const MIN_ZOOM = 0.36;

export function createCamera(world) {
  const cam = { x: world.w / 2, y: world.h / 2, zoom: 1, shake: 0, ox: 0, oy: 0 };

  /** Держит в кадре все точки. Зум < 1 только когда игроки разъехались: пиксели тогда неровные, это осознанный компромисс. */
  cam.update = (dt, pts, snap = false) => {
    if (pts.length) {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const want = clamp(Math.min(1, VIEW_W / (x1 - x0 + 170), VIEW_H / (y1 - y0 + 120)), MIN_ZOOM, 1);
      const k = snap ? 1 : Math.min(1, dt * 6);
      cam.zoom += (want - cam.zoom) * (snap ? 1 : Math.min(1, dt * 2));
      cam.x += ((x0 + x1) / 2 - cam.x) * k;
      cam.y += ((y0 + y1) / 2 - cam.y) * k;
      if (cam.zoom > 0.985) cam.zoom = 1;
    }
    const M = 24, hw = VIEW_W / 2 / cam.zoom, hh = VIEW_H / 2 / cam.zoom;
    cam.x = 2 * hw >= world.w + 2 * M ? world.w / 2 : clamp(cam.x, hw - M, world.w - hw + M);
    cam.y = 2 * hh >= world.h + 2 * M ? world.h / 2 : clamp(cam.y, hh - M, world.h - hh + M);
    cam.shake *= Math.exp(-10 * dt);
    if (cam.shake < 0.3) cam.shake = 0;
    const s = () => Math.round((Math.random() * 2 - 1) * cam.shake);
    cam.ox = Math.round(VIEW_W / 2 - cam.x * cam.zoom + s());
    cam.oy = Math.round(VIEW_H / 2 - cam.y * cam.zoom + s());
  };
  cam.addShake = (amount, x, y) => {
    cam.shake = Math.min(8, cam.shake + amount * clamp(1 - Math.hypot(x - cam.x, y - cam.y) / 500, 0, 1));
  };
  cam.apply = ctx => ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cam.ox, cam.oy);
  cam.toWorld = (sx, sy) => ({ x: (sx - cam.ox) / cam.zoom, y: (sy - cam.oy) / cam.zoom });
  cam.toScreen = (x, y) => ({ x: x * cam.zoom + cam.ox, y: y * cam.zoom + cam.oy });
  return cam;
}
