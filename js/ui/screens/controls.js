import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { PAL } from '../../render/palette.js';
import { t } from '../i18n/index.js';
import { panel, title } from '../widgets.js';

const ACTIONS = ['drive', 'aim', 'fire', 'nitro', 'brake', 'reverse', 'pause'];
const COLS = [['h_kb1', 'k1_', 150], ['h_kb2', 'k2_', 262], ['h_pad', 'kp_', 374]];

export function drawControls(ctx, y, touch) {
  panel(ctx, 16, y, VIEW_W - 32, 138);
  if (touch) {
    ACTIONS.forEach((a, i) => {
      const ry = y + 14 + i * 17;
      drawText(ctx, t('h_' + a), 30, ry, PAL.yellow);
      drawText(ctx, t('ts_' + a), 130, ry, PAL.white);
    });
    return;
  }
  for (const [head, , x] of COLS) drawText(ctx, t(head), x, y + 9, PAL.yellow, { align: 'center' });
  ACTIONS.forEach((a, i) => {
    const ry = y + 26 + i * 15;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(20, ry - 4, VIEW_W - 40, 15); }
    drawText(ctx, t('h_' + a), 26, ry, PAL.silver);
    for (const [, p, x] of COLS) drawText(ctx, t(p + a), x, ry, PAL.white, { align: 'center' });
  });
}

export function controlsScreen(app) {
  return {
    music: 'menu',
    update(menu) { if (menu.ok || menu.back || menu.mouse.clicked) { app.audio.ui('back'); app.go('title'); } },
    draw(ctx) {
      ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      title(ctx, t('controls'), 14);
      drawControls(ctx, 46, app.input.active === 'touch');
      [1, 2, 3].forEach(i => drawText(ctx, t('tip_' + i), VIEW_W / 2, 184 + i * 13, PAL.silver, { align: 'center' }));
      drawText(ctx, t('back'), VIEW_W / 2, VIEW_H - 18, PAL.yellow, { align: 'center' });
    },
  };
}
