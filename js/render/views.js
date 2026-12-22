import { FULL, VIEW_H, VIEW_W, createCamera, fitZoom } from './camera.js';
import { PAL } from './palette.js';

const HW = VIEW_W / 2, HH = VIEW_H / 2;
const rect = (x, y, w, h) => ({ x, y, w, h });
// Места совпадают с углами панелей HUD: P1 слева сверху, P2 справа, P3 и P4 снизу
const LAYOUT = {
  2: { max: 0.8, split: 0.7, views: [rect(0, 0, HW, VIEW_H), rect(HW, 0, HW, VIEW_H)] },
  3: { max: 0.6, split: 0.58, views: [rect(0, 0, HW, HH), rect(HW, 0, HW, HH), rect(0, HH, VIEW_W, HH)] },
  4: { max: 0.6, split: 0.58, views: [rect(0, 0, HW, HH), rect(HW, 0, HW, HH), rect(0, HH, HW, HH), rect(HW, HH, HW, HH)] },
};
export const MAX_SPLIT = 4;
const HOLD = 1.2; // не переключаться чаще: на границе расстояния экран мигал бы

/**
 * Общий экран, пока игроки рядом; у каждого своя часть, когда разъехались.
 * Больше четырёх частей мельчат сильнее, чем общий план, поэтому там экран всегда общий.
 */
export function createViews(world) {
  const main = createCamera(world);
  let split = false, since = HOLD, order = '', own = new Map();
  const views = { list: [main], get split() { return split; } };

  /** @param {{key:number,x:number,y:number}[]} targets кого держать в кадре; key — id машины игрока */
  views.update = (dt, targets, snap = false) => {
    since += dt;
    const lay = targets.every(p => p.key >= 0) && LAYOUT[targets.length], zoom = targets.length ? fitZoom(targets, FULL) : 1;
    const want = !!lay && (split ? zoom < lay.split + 0.12 : zoom < lay.split);
    const keys = targets.map(p => p.key).join();
    if (!lay) split = false;
    else if (want !== split && (snap || since > HOLD)) { split = want; since = 0; if (!split) snap = true; }
    if (split && (keys !== order || !own.size)) {
      own = new Map(targets.map((p, i) => [p.key, createCamera(world, lay.views[i], lay.max)]));
      snap = true;
    }
    if (!split && own.size) { own = new Map(); snap = true; }
    order = keys;
    if (split) for (const p of targets) own.get(p.key).update(dt, [p], snap);
    else main.update(dt, targets, snap);
    views.list = split ? [...own.values()] : [main];
  };
  /** Камера, в которой живёт игрок */
  views.of = key => own.get(key) || main;
  views.addShake = (a, x, y) => { for (const c of views.list) c.addShake(a, x, y); };
  views.drawBorders = ctx => {
    if (!split) return;
    ctx.fillStyle = PAL.ink;
    for (const { view: v } of views.list) {
      if (v.x) ctx.fillRect(v.x - 1, v.y, 3, v.h);
      if (v.y) ctx.fillRect(v.x, v.y - 1, v.w, 3);
    }
  };
  return views;
}
