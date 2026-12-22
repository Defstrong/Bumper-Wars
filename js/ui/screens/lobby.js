import { CARS, CAR_IDS } from '../../content/cars.js';
import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { CAR_COLORS, PAL } from '../../render/palette.js';
import { carFrame } from '../../render/sprites/cars.js';
import { turretFrame } from '../../render/sprites/turrets.js';
import { t } from '../i18n/index.js';
import { blink, panel, title } from '../widgets.js';

const MAX = 4, W = 110, H = 172, Y = 46;
const STATS = [['st_hp', m => (m.hp - 380) / 65], ['st_speed', m => (m.speed - 0.7) / 0.5], ['st_turn', m => (m.turn - 0.6) / 0.65], ['st_mass', m => (m.mass - 0.4) / 1.1]];

export const deviceName = d => (d.startsWith('pad') ? t('dev_pad', { n: +d.slice(3) + 1 }) : t('dev_' + d));

export function lobbyScreen(app) {
  // состав игроков помнится между матчами, но отключённые геймпады выпадают
  const players = app.lobby.players;
  for (let i = players.length - 1; i >= 0; i--) if (players[i].device.startsWith('pad') && !app.input.pad(+players[i].device.slice(3))) players.splice(i, 1);
  let warn = 0, time = 0;

  const freeColor = (from, d) => { let c = from; do c = (c + d + CAR_COLORS.length) % CAR_COLORS.length; while (players.some(p => p.color === c)); return c; };
  const join = device => {
    if (players.length >= MAX || players.some(p => p.device === device)) return;
    // клавиатура добавлена по умолчанию: если пришли с геймпадами и её не трогали, место освобождаем
    if (device !== pointerDevice()) { const i = players.findIndex(p => p.auto); if (i >= 0) players.splice(i, 1); }
    players.push({ device, model: CAR_IDS[players.length % CAR_IDS.length], color: freeColor(-1, 1), auto: false });
    app.audio.ui('join');
  };
  const leave = device => { const i = players.findIndex(p => p.device === device); if (i >= 0) { players.splice(i, 1); app.audio.ui('back'); } };
  const toggle = device => (players.some(p => p.device === device) ? leave(device) : join(device));
  const pick = (device, x, y) => {
    const p = players.find(q => q.device === device);
    if (!p || (!x && !y)) return;
    p.auto = false;
    if (x) p.model = CAR_IDS[(CAR_IDS.indexOf(p.model) + x + CAR_IDS.length) % CAR_IDS.length];
    if (y) p.color = freeColor(p.color, y);
    app.audio.ui('move');
  };
  const pointerDevice = () => (app.input.active === 'touch' ? 'touch' : 'kb1');
  if (!players.length && !app.input.pads().length) players.push({ device: pointerDevice(), model: 'muscle', color: 0, auto: true });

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
        const i = Math.floor((m.x - slotX(0)) / (W + 4));
        if (m.y >= Y && m.y < Y + H && i >= 0 && i < MAX) {
          // одиночка с телефона мог попасть сюда с клавиатурным слотом по умолчанию
          if (players.length === 1 && pointerDevice() === 'touch') players[0].device = 'touch';
          if (!players[i]) join(pointerDevice());
          else if (m.y < Y + COLOR_Y) pick(players[i].device, m.x < slotX(i) + W / 2 ? -1 : 1, 0);
          else pick(players[i].device, 0, 1);
        }
      }
      for (const p of input.pads()) {
        const id = 'pad' + p.index, d = input.padDir(p.index, dt), joined = players.some(q => q.device === id);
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
      for (let i = 0; i < MAX; i++) players[i] ? drawPlayer(ctx, players[i], i, time) : drawEmpty(ctx, i, players.length === i, app.input.active === 'touch');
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

const COLOR_Y = 98; // ниже этой линии карточки касание меняет цвет, выше — машину
const BACK = { x: 14, y: 240, w: 120, h: 24 }, NEXT = { x: 270, y: 240, w: 196, h: 24 };
const inside = (m, r) => m.x >= r.x && m.x < r.x + r.w && m.y >= r.y - 4 && m.y < r.y + r.h + 10;
function button(ctx, r, label) {
  panel(ctx, r.x, r.y, r.w, r.h, PAL.yellow);
  drawText(ctx, label, r.x + r.w / 2, r.y + 9, PAL.yellow, { align: 'center' });
}

const slotX = i => 14 + i * (W + 4);

function drawEmpty(ctx, i, isNext, onPhone) {
  const x = slotX(i);
  panel(ctx, x, Y, W, H, '#2a2540');
  if (!isNext) { drawText(ctx, t('empty_slot'), x + W / 2, Y + H / 2 - 4, '#4a4560', { align: 'center' }); return; }
  drawText(ctx, t('join_hint'), x + W / 2, Y + 40, blink(1.5) ? PAL.white : PAL.silver, { align: 'center' });
  // подпись «клавиша — устройство» не влезает в строку: клавиша крупно, устройство под ней
  (onPhone ? ['join_pad'] : ['join_kb1', 'join_kb2', 'join_pad']).forEach((k, j) => {
    const [key, dev] = t(k).split(/ [—-] /);
    drawText(ctx, key, x + W / 2, Y + 62 + j * 30, PAL.yellow, { align: 'center' });
    drawText(ctx, dev, x + W / 2, Y + 73 + j * 30, PAL.grey, { align: 'center' });
  });
}

function drawPlayer(ctx, p, i, time) {
  const x = slotX(i), col = CAR_COLORS[p.color].b, cx = x + W / 2, m = CARS[p.model];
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
