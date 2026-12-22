import { clamp } from '../sim/math.js';

export const VIEW_W = 480, VIEW_H = 270;
export const FULL = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };

// При таком зуме арена общего экрана (sharedView) помещается целиком, поэтому никто не теряется за краем
const MIN_ZOOM = 0.36;

/** Зум, при котором все точки с запасом помещаются в окно */
export function fitZoom(pts, view, max = 1) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  return clamp(Math.min(max, view.w / (Math.max(...xs) - Math.min(...xs) + 170), view.h / (Math.max(...ys) - Math.min(...ys) + 120)), MIN_ZOOM, max);
}

/** @param {{x:number,y:number,w:number,h:number}} view часть экрана, которую рисует камера */
export function createCamera(world, view = FULL, max = 1) {
  const cam = { view, x: world.w / 2, y: world.h / 2, zoom: max, shake: 0, ox: 0, oy: 0 };

  /** Держит в кадре все точки. При зуме меньше 1 пиксели неровные, это осознанный компромисс. */
  cam.update = (dt, pts, snap = false) => {
    if (pts.length) {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const k = snap ? 1 : Math.min(1, dt * 6);
      cam.zoom += (fitZoom(pts, view, max) - cam.zoom) * (snap ? 1 : Math.min(1, dt * 2));
      cam.x += ((Math.min(...xs) + Math.max(...xs)) / 2 - cam.x) * k;
      cam.y += ((Math.min(...ys) + Math.max(...ys)) / 2 - cam.y) * k;
      if (cam.zoom > 0.985) cam.zoom = 1;
    }
    const M = 24, hw = view.w / 2 / cam.zoom, hh = view.h / 2 / cam.zoom;
    cam.x = 2 * hw >= world.w + 2 * M ? world.w / 2 : clamp(cam.x, hw - M, world.w - hw + M);
    cam.y = 2 * hh >= world.h + 2 * M ? world.h / 2 : clamp(cam.y, hh - M, world.h - hh + M);
    cam.shake *= Math.exp(-10 * dt);
    if (cam.shake < 0.3) cam.shake = 0;
    const s = () => Math.round((Math.random() * 2 - 1) * cam.shake);
    cam.ox = Math.round(view.x + view.w / 2 - cam.x * cam.zoom + s());
    cam.oy = Math.round(view.y + view.h / 2 - cam.y * cam.zoom + s());
  };
  cam.addShake = (amount, x, y) => {
    cam.shake = Math.min(8, cam.shake + amount * clamp(1 - Math.hypot(x - cam.x, y - cam.y) / 500, 0, 1));
  };
  /** Рисует fn только внутри своей части экрана */
  cam.clip = (ctx, fn) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
    fn();
    ctx.restore();
  };
  cam.apply = ctx => ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cam.ox, cam.oy);
  cam.toWorld = (sx, sy) => ({ x: (sx - cam.ox) / cam.zoom, y: (sy - cam.oy) / cam.zoom });
  cam.toScreen = (x, y) => ({ x: x * cam.zoom + cam.ox, y: y * cam.zoom + cam.oy });
  return cam;
}
