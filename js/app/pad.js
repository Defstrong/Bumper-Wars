import { CARS } from '../content/cars.js';
import { createTouch } from '../input/touch.js';
import { connectPad } from '../net/pad-link.js';
import { VIEW_H, VIEW_W } from '../render/camera.js';
import { drawText } from '../render/font.js';
import { bar } from '../render/hud.js';
import { CAR_COLORS, PAL } from '../render/palette.js';
import { carFrame } from '../render/sprites/cars.js';
import { gunIcon, turretFrame } from '../render/sprites/turrets.js';
import { drawTouch } from '../render/touch.js';
import { setLang, t } from '../ui/i18n/index.js';
import { panel } from '../ui/widgets.js';

// Телефон в роли джойстика: правил игры здесь нет, только стики, связь и состояние своей машины.

const canvas = document.getElementById('game'), ctx = canvas.getContext('2d'), form = document.getElementById('code');
const code = location.hash.slice(1).toUpperCase();
setLang((navigator.language || 'en').startsWith('ru') ? 'ru' : 'en');

let state = null, status = 'connecting', link = null;
const CARD = { x: 130, y: 40, w: 220, h: 128 }, COLOR = { x: 160, y: 180, w: 160, h: 30 }, RESUME = { x: 150, y: 150, w: 180, h: 36 };
const inside = (p, r) => p.x >= r.x - 40 && p.x < r.x + r.w + 40 && p.y >= r.y && p.y < r.y + r.h;

function phoneMode() {
  const el = document.documentElement;
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  el.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}
const touch = createTouch(canvas, {
  onUse: () => {},
  onTap: p => {
    if (!state || status !== 'open') { if (status === 'gone' || status === 'full') location.reload(); return; }
    if (state.s === 'lobby') {
      if (inside(p, CARD)) link.pick(p.x < VIEW_W / 2 ? -1 : 1, 0);
      else if (inside(p, COLOR)) link.pick(0, 1);
    } else if (state.s === 'full') link.pick(1, 0);
    else if (state.s === 'pause' && inside(p, RESUME)) link.pause();
  },
});
// полный экран браузер разрешает только из обработчика отпускания пальца
window.addEventListener('touchend', phoneMode);

function resize() {
  const k = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${VIEW_W * k}px`; canvas.style.height = `${VIEW_H * k}px`;
}
window.addEventListener('resize', resize);
resize();

const center = (str, y, color, o = {}) => drawText(ctx, str, VIEW_W / 2, y, color, { align: 'center', ...o });

function drawCar(y, k) {
  const car = carFrame({ model: state.m, color: state.c }, 0), gun = turretFrame(state.w || 'mg', 0);
  for (const f of [car, gun]) ctx.drawImage(f, Math.round(VIEW_W / 2 - (f.width * k) / 2), Math.round(y - (f.height * k) / 2), f.width * k, f.height * k);
}

function drawLobby(col) {
  panel(ctx, CARD.x, CARD.y, CARD.w, CARD.h, col);
  center(state.n, 50, col, { scale: 2 });
  drawCar(108, 3);
  drawText(ctx, '←', CARD.x + 12, 102, PAL.yellow, { scale: 2 }); drawText(ctx, '→', CARD.x + CARD.w - 24, 102, PAL.yellow, { scale: 2 });
  center(`${t('car_' + state.m)}: ${t('perk_' + state.m)}`, 150, PAL.white);
  panel(ctx, COLOR.x, COLOR.y, COLOR.w, COLOR.h, col);
  center(t('pad_color'), COLOR.y + 12, col);
  center(t(state.s === 'wait' ? 'pad_wait' : 'pad_ready'), 232, PAL.silver);
}

function drawMatch(col) {
  ctx.fillStyle = col; ctx.fillRect(0, 0, VIEW_W, 3);
  center(state.n, 14, col, { scale: 2 });
  if (state.a) {
    drawCar(58, 2);
    bar(ctx, 160, 92, 160, 8, state.hp / 100, state.hp > 50 ? PAL.green : state.hp > 25 ? PAL.yellow : PAL.red);
    bar(ctx, 160, 106, 160, 4, state.ni / 100, PAL.cyan);
    ctx.drawImage(gunIcon(state.w), 160, 118);
    drawText(ctx, t('w_' + state.w), 182, 118, PAL.white);
    if (state.am >= 0) drawText(ctx, state.am, 320, 118, PAL.yellow, { align: 'right' });
  } else {
    center(t(state.d === 2 ? 'drone_ready' : state.d ? 'drone' : 'wrecked'), 66, state.d === 2 ? PAL.yellow : PAL.silver, { scale: 2 });
    if (state.d) center(t('pad_drone'), 92, PAL.grey);
  }
  drawTouch(ctx, touch, { nitro: state.ni / 100 });
}

function draw() {
  const playing = status === 'open' && !!state && state.s === 'play';
  touch.play(playing);
  if (touch.pauseHit) { touch.pauseHit = false; link.pause(); }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const col = state && state.m ? CAR_COLORS[state.c].b : PAL.white;
  if (status !== 'open' || !state) center(t('pad_' + (status === 'open' ? 'connecting' : status)), 128, PAL.yellow);
  else if (state.s === 'full') center(t('pad_full'), 128, PAL.yellow);
  else if (state.s === 'lobby' || state.s === 'wait') drawLobby(col);
  else if (playing) drawMatch(col);
  else {
    center(state.n, 60, col, { scale: 3 });
    center(t(state.s === 'pause' ? 'paused' : 'pad_over'), 104, PAL.white, { scale: 2 });
    if (state.s === 'pause') { panel(ctx, RESUME.x, RESUME.y, RESUME.w, RESUME.h, PAL.yellow); center(t('resume'), RESUME.y + 15, PAL.yellow); }
  }
  requestAnimationFrame(draw);
}

window.addEventListener('hashchange', () => location.reload());
if (/^[A-Z0-9]{5}$/.test(code)) {
  form.remove();
  link = connectPad({
    code, touch,
    onStatus: s => { status = s; },
    onState: s => {
      if (s.v) { if (navigator.vibrate) navigator.vibrate(s.v); return; }
      if (s.m && !CARS[s.m]) return;
      state = s; setLang(s.l);
    },
  });
  draw();
} else {
  canvas.remove();
  form.addEventListener('submit', e => { e.preventDefault(); location.hash = new FormData(form).get('code').trim().toUpperCase(); });
}
window.carPad = { touch, get state() { return state; }, get status() { return status; } }; // для отладки и проверок
