import { MAPS, MAP_IDS } from '../../content/maps/index.js';
import { CAR_IDS } from '../../content/cars.js';
import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { PAL } from '../../render/palette.js';
import { createScene } from '../../render/scene.js';
import { createWorld, stepWorld } from '../../sim/world.js';
import { t } from '../i18n/index.js';
import { createList, dim } from '../widgets.js';

// За меню идёт настоящий бой ботов: показывает игру лучше любой картинки.
function createDemo(settings) {
  const slots = Array.from({ length: 8 }, (_, i) => ({ name: '', human: false, player: -1, color: (i * 5) % 12, model: CAR_IDS[i % 4] }));
  let world, scene, left;
  const restart = () => {
    world = createWorld({ map: MAPS[MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)]], slots, seed: Math.floor(Math.random() * 1e9), countdown: false });
    scene = createScene(world, { ...settings, shake: false, flashes: false });
    left = 2.5;
    scene.views.update(0, [world.cars[0]], true);
  };
  restart();
  return {
    update(dt) {
      scene.update(stepWorld(world, {}, dt), dt);
      if (world.phase === 'over' && (left -= dt) <= 0) restart();
      const star = world.cars.filter(c => c.alive).sort((a, b) => b.damageDealt - a.damageDealt)[0];
      if (star) scene.views.update(dt * 0.4, [star]);
    },
    draw: ctx => scene.draw(ctx),
  };
}

let demo = null;
export const stopDemo = () => { demo = null; };

export function titleScreen(app) {
  demo = demo || createDemo(app.settings);
  const tip = 1 + Math.floor(Math.random() * 3);
  const list = createList({
    x: VIEW_W / 2 - 80, y: 138, w: 160, rowH: 20, sound: app.audio.ui,
    items: [
      { label: () => t('play'), ok: () => app.go('lobby') },
      { label: () => t('settings'), ok: () => app.go('settings') },
      { label: () => t('controls'), ok: () => app.go('controls') },
    ],
  });
  return {
    music: 'menu',
    step: dt => demo.update(dt),
    update: menu => list.update(menu),
    draw(ctx) {
      demo.draw(ctx);
      dim(ctx, 0.5);
      drawText(ctx, 'BUMPER WARS', VIEW_W / 2, 52, PAL.yellow, { scale: 6, align: 'center', shadow: PAL.darkRed });
      drawText(ctx, t('tagline'), VIEW_W / 2, 108, PAL.white, { align: 'center', shadow: PAL.ink });
      list.draw(ctx);
      drawText(ctx, t('tip_' + tip), VIEW_W / 2, VIEW_H - 16, PAL.silver, { align: 'center', shadow: PAL.ink });
    },
  };
}
