import { PAL } from './palette.js';
import { drawText } from './font.js';
import { pixDisk, pixRing } from './pixels.js';

/** Стики и кнопки поверх боя. Состояние приходит из input/touch.js */
export function drawTouch(ctx, touch, car) {
  ctx.save();
  for (const s of [touch.left, touch.right]) {
    const col = s === touch.left ? PAL.white : PAL.red;
    ctx.globalAlpha = s.on ? 0.55 : 0.22;
    pixRing(ctx, Math.round(s.ox), Math.round(s.oy), 30, 1, col);
    pixDisk(ctx, Math.round(s.x), Math.round(s.y), 11, col);
  }
  for (const b of touch.buttons) {
    const ready = b.id !== 'nitro' || !car || car.nitro > 0.25;
    const col = b.id === 'nitro' ? PAL.cyan : b.id === 'brake' ? PAL.orange : PAL.white;
    ctx.globalAlpha = b.down ? 0.8 : ready ? 0.45 : 0.2;
    pixDisk(ctx, b.x, b.y, b.r, PAL.ink);
    pixRing(ctx, b.x, b.y, b.r, 1, col);
    ctx.fillStyle = col;
    if (b.id === 'pause') { ctx.fillRect(b.x - 4, b.y - 4, 3, 9); ctx.fillRect(b.x + 2, b.y - 4, 3, 9); }
    else if (b.id === 'nitro') { drawText(ctx, '→', b.x - 6, b.y - 3, col); drawText(ctx, '→', b.x + 1, b.y - 3, col); }
    else { pixRing(ctx, b.x, b.y, 8, 1, col); ctx.fillRect(b.x, b.y - 4, 2, 5); ctx.fillRect(b.x, b.y + 3, 2, 2); }
  }
  ctx.restore();
}
