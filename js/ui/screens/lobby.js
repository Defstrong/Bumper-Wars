import { CARS } from '../../content/cars.js';
import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { CAR_COLORS, PAL } from '../../render/palette.js';
import { cached, makeCanvas } from '../../render/pixels.js';
import { qrMatrix } from '../../render/qr.js';
import { carFrame } from '../../render/sprites/cars.js';
import { turretFrame } from '../../render/sprites/turrets.js';
import { t } from '../i18n/index.js';
import { blink, panel, title } from '../widgets.js';

const W = 110, H = 172, Y = 46;
const STATS = [['st_hp', m => (m.hp - 380) / 65], ['st_speed', m => (m.speed - 0.7) / 0.5], ['st_turn', m => (m.turn - 0.6) / 0.65], ['st_mass', m => (m.mass - 0.4) / 1.1]];

export const deviceName = d => (d.startsWith('pad') ? t('dev_pad', { n: +d.slice(3) + 1 }) : d.startsWith('net:') ? t('dev_net') : t('dev_' + d));

// До трёх игроков карточки большие, дальше — две строки поменьше
const SMALL_H = 86;
const isSmall = count => count > 3;
const slots = count => (isSmall(count)
  ? Array.from({ length: 8 }, (_, i) => ({ x: slotX(i % 4), y: Y - 2 + (i >> 2) * (SMALL_H + 3), h: SMALL_H, colorY: 58 }))
  : Array.from({ length: 4 }, (_, i) => ({ x: slotX(i), y: Y, h: H, colorY: 98 })));

export function lobbyScreen(app) {
  const { lobby } = app, { players, join, leave, pick } = lobby;
  lobby.prune();
  let warn = 0, time = 0;
  const toggle = device => (lobby.has(device) ? leave(device) : join(device));
  if (!players.length && !app.input.pads().length) join(lobby.pointerDevice(), true);
  app.phones.start(location.href);

  return {
    music: 'menu',
    /** Здесь у каждого устройства своё управление, поэтому общее меню не используется */
    rawUpdate(input, dt) {
      time += dt; warn -= dt;
      const key = (a, b) => (input.hit(a) ? 1 : 0) - (input.hit(b) ? 1 : 0);
      if (input.hit('Space')) toggle('kb1');
      if (input.hit('Slash')) toggle('kb2');
      pick('kb1', key('KeyD', 'KeyA'), key('KeyS', 'KeyW'));
      pick('kb2', key('ArrowRight', 'ArrowLeft'), key('ArrowDown', 'ArrowUp'));
      if (input.mouse.clicked) {
        const m = input.mouse;
        if (inside(m, BACK)) { back(); return; }
        if (inside(m, NEXT)) { next(); return; }
        const all = slots(players.length), i = all.findIndex(r => m.x >= r.x && m.x < r.x + W && m.y >= r.y && m.y < r.y + r.h);
        if (i >= 0) {
          // одиночка с телефона мог попасть сюда с клавиатурным слотом по умолчанию
          if (players.length === 1 && players[0].device === 'kb1' && lobby.pointerDevice() === 'touch') players[0].device = 'touch';
          if (!players[i]) join(lobby.pointerDevice());
          else if (m.y < all[i].y + all[i].colorY) pick(players[i].device, m.x < all[i].x + W / 2 ? -1 : 1, 0);
          else pick(players[i].device, 0, 1);
        }
      }
      for (const p of input.pads()) {
        const id = 'pad' + p.index, d = input.padDir(p.index, dt), joined = lobby.has(id);
        pick(id, d.x, d.y);
        if (input.padHit(p.index, 0) && !joined) join(id);
        if (input.padHit(p.index, 1)) { if (joined) leave(id); else { back(); return; } }
        if (input.padHit(p.index, 9)) { next(); return; }
      }
      if (input.hit('Enter', 'NumpadEnter')) next();
      else if (input.hit('Escape')) back();
    },
    draw(ctx) {
      ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      title(ctx, t('who_plays'), 13);
      slots(players.length).forEach((r, i) => {
        if (players[i]) (isSmall(players.length) ? drawSmall : drawPlayer)(ctx, players[i], i, r, time);
        else if (i > players.length) drawEmpty(ctx, r);
        else if (app.phones.room) drawInvite(ctx, r, app.phones.room);
        else drawHints(ctx, r, app.input.active === 'touch');
      });
      drawText(ctx, warn > 0 ? t('need_player') : t(app.input.active === 'touch' ? 'pick_touch' : 'pick_hint'), VIEW_W / 2, 226, warn > 0 ? PAL.red : PAL.silver, { align: 'center' });
      const keys = app.input.active !== 'touch';
      button(ctx, BACK, (keys ? 'Esc - ' : '') + t('back'));
      button(ctx, NEXT, (keys ? 'Enter / Options - ' : '') + t('next'));
    },
  };

  function next() {
    if (!players.length) { warn = 2; app.audio.ui('back'); return; }
    app.audio.ui('ok'); app.go('setup');
  }
  function back() { app.audio.ui('back'); app.go('title'); }
}

const BACK = { x: 14, y: 240, w: 120, h: 24 }, NEXT = { x: 270, y: 240, w: 196, h: 24 };
const inside = (m, r) => m.x >= r.x && m.x < r.x + r.w && m.y >= r.y - 4 && m.y < r.y + r.h + 10;
function button(ctx, r, label) {
  panel(ctx, r.x, r.y, r.w, r.h, PAL.yellow);
  drawText(ctx, label, r.x + r.w / 2, r.y + 9, PAL.yellow, { align: 'center' });
}

const slotX = i => 14 + i * (W + 4);

function drawEmpty(ctx, { x, y, h }) {
  panel(ctx, x, y, W, h, '#2a2540');
  drawText(ctx, t('empty_slot'), x + W / 2, y + h / 2 - 4, '#4a4560', { align: 'center' });
}

function drawHints(ctx, { x, y, h }, onPhone) {
  panel(ctx, x, y, W, h, '#2a2540');
  const small = h < H, top = y + (small ? 6 : 40);
  drawText(ctx, t('join_hint'), x + W / 2, top, blink(1.5) ? PAL.white : PAL.silver, { align: 'center' });
  // подпись «клавиша — устройство» не влезает в строку: клавиша крупно, устройство под ней
  (onPhone ? ['join_pad'] : ['join_kb1', 'join_kb2', 'join_pad']).forEach((k, j) => {
    const [key, dev] = t(k).split(/ [—-] /), ky = top + (small ? 14 : 22) + j * (small ? 21 : 30);
    drawText(ctx, key, x + W / 2, ky, PAL.yellow, { align: 'center' });
    drawText(ctx, dev, x + W / 2, ky + 10, PAL.grey, { align: 'center' });
  });
}

/** Свободное место с QR-кодом: телефон, который его отсканировал, становится джойстиком */
function drawInvite(ctx, { x, y, h }, room) {
  panel(ctx, x, y, W, h, PAL.yellow);
  const small = h < H, code = qrImage(room.url), k = Math.max(1, Math.floor((small ? h - 18 : W - 4) / code.width)), size = code.width * k;
  const qx = Math.round(x + (W - size) / 2), qy = y + (small ? 3 : 16);
  if (!small) drawText(ctx, t('phone_join'), x + W / 2, y + 6, blink(1.5) ? PAL.yellow : PAL.white, { align: 'center' });
  ctx.drawImage(code, qx, qy, size, size);
  drawText(ctx, room.code, x + W / 2, qy + size + (small ? 3 : 6), PAL.yellow, { scale: small ? 1 : 2, align: 'center' });
  if (!small) drawText(ctx, t('phone_keys'), x + W / 2, y + h - 14, PAL.silver, { align: 'center' });
}

const QUIET = 3; // светлая рамка: без неё сканер не находит код
const qrImage = url => cached('qr:' + url, () => {
  const m = qrMatrix(url), c = makeCanvas(m.length + 2 * QUIET, m.length + 2 * QUIET), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000000';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) g.fillRect(x + QUIET, y + QUIET, 1, 1); }));
  return c;
});

function drawSmall(ctx, p, i, { x, y, h }) {
  const col = CAR_COLORS[p.color].b, cx = x + W / 2, f = carFrame({ model: p.model, color: p.color }, 0), g = turretFrame('mg', 0);
  panel(ctx, x, y, W, h, col);
  drawText(ctx, `P${i + 1}`, x + 7, y + 7, col);
  drawText(ctx, deviceName(p.device), x + W - 7, y + 7, PAL.grey, { align: 'right' });
  for (const s of [f, g]) ctx.drawImage(s, Math.round(cx - s.width), Math.round(y + 41 - s.height), s.width * 2, s.height * 2);
  drawText(ctx, '←', x + 7, y + 38, PAL.yellow); drawText(ctx, '→', x + W - 12, y + 38, PAL.yellow);
  drawText(ctx, t('car_' + p.model), cx, y + h - 16, PAL.white, { align: 'center' });
}

function drawPlayer(ctx, p, i, { x }, time) {
  const col = CAR_COLORS[p.color].b, cx = x + W / 2, m = CARS[p.model];
  panel(ctx, x, Y, W, H, col);
  drawText(ctx, `P${i + 1}`, x + 8, Y + 8, col);
  drawText(ctx, deviceName(p.device), x + W - 7, Y + 8, PAL.grey, { align: 'right' });
  ctx.fillStyle = '#120f1c'; ctx.fillRect(x + 6, Y + 20, W - 12, 62);
  const a = -Math.PI / 2 + time * 0.8, f = carFrame({ model: p.model, color: p.color }, a), g = turretFrame('mg', a);
  for (const s of [f, g]) ctx.drawImage(s, Math.round(cx - s.width), Math.round(Y + 51 - s.height), s.width * 2, s.height * 2);
  drawText(ctx, '←', x + 10, Y + 47, PAL.yellow); drawText(ctx, '→', x + W - 14, Y + 47, PAL.yellow);
  drawText(ctx, t('car_' + p.model), cx, Y + 88, PAL.white, { align: 'center' });
  STATS.forEach(([k, of], j) => {
    const y = Y + 102 + j * 12;
    drawText(ctx, t(k), x + 8, y, PAL.silver);
    ctx.fillStyle = PAL.slate; ctx.fillRect(x + 60, y + 1, 42, 4);
    ctx.fillStyle = col; ctx.fillRect(x + 60, y + 1, Math.round(42 * Math.min(1, Math.max(0.1, of(m)))), 4);
  });
  drawText(ctx, t('perk_' + p.model), cx, Y + 156, PAL.yellow, { align: 'center' });
}
