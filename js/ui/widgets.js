import { VIEW_H, VIEW_W } from '../render/camera.js';
import { drawText, textWidth } from '../render/font.js';
import { PAL } from '../render/palette.js';

export const blink = (hz = 2) => Math.floor((performance.now() / 1000) * hz) % 2 === 0;

export function dim(ctx, k = 0.6) { ctx.fillStyle = `rgba(13,11,20,${k})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }

export function panel(ctx, x, y, w, h, accent = PAL.slate) {
  ctx.fillStyle = PAL.ink; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = accent; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = 'rgba(24,20,36,0.96)'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

export function title(ctx, str, y = 14) {
  drawText(ctx, str, VIEW_W / 2, y, PAL.yellow, { scale: 3, align: 'center', shadow: PAL.darkRed });
}

/**
 * Вертикальное меню. Пункт: {label, value?, change?(d), ok?()}. Понимает клавиши, геймпад и мышь.
 */
export function createList({ x, y, w, rowH = 18, items, sound }) {
  let sel = 0;
  const rowAt = m => { const i = Math.floor((m.y - y) / rowH); return m.x >= x && m.x < x + w && i >= 0 && i < items.length ? i : -1; };
  return {
    get selected() { return sel; },
    update(menu) {
      if (menu.y) { sel = (sel + menu.y + items.length) % items.length; sound('move'); }
      const hover = rowAt(menu.mouse);
      if (menu.mouse.moved && hover >= 0 && hover !== sel) { sel = hover; sound('move'); }
      const it = items[sel];
      const click = menu.mouse.clicked && hover === sel;
      let d = menu.x;
      if (click && it.change) d = menu.mouse.x > x + w * 0.72 ? 1 : menu.mouse.x > x + w * 0.4 ? -1 : 0;
      if (it.change && !it.ok && menu.ok) d = 1;
      if (d && it.change) { it.change(d); sound('move'); }
      if (it.ok && (menu.ok || click)) { sound('ok'); it.ok(); }
    },
    draw(ctx) {
      items.forEach((it, i) => {
        const on = i === sel, ry = y + i * rowH;
        if (on) { ctx.fillStyle = 'rgba(247,211,74,0.14)'; ctx.fillRect(x, ry, w, rowH - 2); ctx.fillStyle = PAL.yellow; ctx.fillRect(x, ry, 2, rowH - 2); }
        const col = on ? PAL.white : PAL.silver, ty = ry + Math.floor((rowH - 9) / 2);
        if (!it.value) { drawText(ctx, it.label(), x + w / 2, ty, on ? PAL.yellow : col, { align: 'center' }); return; }
        drawText(ctx, it.label(), x + 8, ty, col);
        const v = it.value(), cx = x + w * 0.72;
        drawText(ctx, v, cx, ty, on ? PAL.yellow : PAL.white, { align: 'center' });
        if (on) { const half = textWidth(v) / 2 + 10; drawText(ctx, '←', cx - half - 3, ty, PAL.yellow); drawText(ctx, '→', cx + half - 1, ty, PAL.yellow); }
      });
    },
  };
}
