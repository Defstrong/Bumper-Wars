import { MAX_CARS } from '../../content/cars.js';
import { MAPS, MAP_IDS } from '../../content/maps/index.js';
import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { PAL } from '../../render/palette.js';
import { cached, makeCanvas } from '../../render/pixels.js';
import { createScene } from '../../render/scene.js';
import { clamp } from '../../sim/math.js';
import { createWorld } from '../../sim/world.js';
import { t } from '../i18n/index.js';
import { blink, createList, panel, title } from '../widgets.js';

const CHOICES = ['random', ...MAP_IDS], LEVELS = ['easy', 'normal', 'hard'], PW = 160, PH = 90;

/** Миниатюра — настоящая карта, уменьшенная целиком */
const preview = id => cached('preview:' + id, () => {
  const c = makeCanvas(PW, PH), g = c.getContext('2d');
  const world = createWorld({ map: MAPS[id], slots: Array.from({ length: 6 }, (_, i) => ({ name: '', human: false, player: -1, color: i, model: 'muscle' })), seed: 5 });
  world.cars.forEach(k => { k.alive = false; });
  const scene = createScene(world, { shake: false, flashes: false }), full = makeCanvas(world.w, world.h), f = full.getContext('2d');
  scene.drawMap(f);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(full, 0, 0, PW, PH);
  return c;
});

export function setupScreen(app) {
  const m = app.settings.match;
  const maxBots = () => MAX_CARS - app.lobby.players.length; // телефоны могут войти и на этом экране
  m.bots = clamp(m.bots, 0, maxBots());
  let warn = 0;
  const cycle = (arr, v, d) => arr[(arr.indexOf(v) + d + arr.length) % arr.length];
  const start = () => {
    if (app.lobby.players.length + m.bots < 2) { warn = 2.5; return; }
    app.saveSettings();
    app.startMatch();
  };
  const list = createList({
    x: 16, y: 58, w: 268, rowH: 22, sound: app.audio.ui,
    items: [
      { label: () => t('start'), ok: start },
      { label: () => t('map'), value: () => t('map_' + m.map), change: d => { m.map = cycle(CHOICES, m.map, d); } },
      { label: () => t('bots'), value: () => String(Math.min(m.bots, maxBots())), change: d => { m.bots = clamp(m.bots + d, 0, maxBots()); } },
      { label: () => t('level'), value: () => t('level_' + m.level), change: d => { m.level = cycle(LEVELS, m.level, d); } },
      { label: () => t('wins'), value: () => String(m.wins), change: d => { m.wins = clamp(m.wins + d, 1, 9); } },
      { label: () => t('drones'), value: () => t(m.drones ? 'on' : 'off'), change: () => { m.drones = !m.drones; } },
      { label: () => t('back'), ok: () => app.go('lobby') },
    ],
  });
  return {
    music: 'menu',
    update(menu, dt) { warn -= dt; if (menu.back) { app.audio.ui('back'); app.go('lobby'); } else list.update(menu); },
    draw(ctx) {
      ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      title(ctx, t('setup'), 14);
      panel(ctx, 10, 50, 280, 172);
      list.draw(ctx);
      panel(ctx, 298, 50, PW + 12, 172);
      if (m.map === 'random') MAP_IDS.forEach((id, i) => ctx.drawImage(preview(id), 304 + (i % 2) * 81, 56 + (i >> 1) * 46, 79, 44));
      else ctx.drawImage(preview(m.map), 304, 56);
      drawText(ctx, t('map_' + m.map), 384, 154, PAL.yellow, { align: 'center' });
      t('rule_' + m.map).split('|').forEach((line, i) => drawText(ctx, line, 384, 169 + i * 12, PAL.white, { align: 'center' }));
      if (warn > 0) drawText(ctx, t('need_two'), VIEW_W / 2, 240, blink(4) ? PAL.red : PAL.white, { align: 'center' });
    },
  };
}
