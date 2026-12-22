import { VIEW_W } from '../../render/camera.js';
import { PAL } from '../../render/palette.js';
import { clamp } from '../../sim/math.js';
import { LANGS, setLang, t } from '../i18n/index.js';
import { createList, dim, panel, title } from '../widgets.js';

export function settingsItems(app) {
  const s = app.settings;
  const flag = key => ({ label: () => t(key), value: () => t(s[key] ? 'on' : 'off'), change: () => { s[key] = !s[key]; app.saveSettings(); } });
  const volume = key => ({ label: () => t(key), value: () => String(s[key]), change: d => { s[key] = clamp(s[key] + d, 0, 10); app.audio.applyVolume(); app.saveSettings(); } });
  return [
    { label: () => t('lang'), value: () => t('lang_name'), change: () => { s.lang = LANGS[(LANGS.indexOf(s.lang) + 1) % LANGS.length]; setLang(s.lang); app.saveSettings(); } },
    volume('sfx'), volume('music'), flag('shake'), flag('flashes'), flag('rumble'),
    ...(app.canFullscreen ? [{ label: () => t('fullscreen'), value: () => t(document.fullscreenElement ? 'on' : 'off'), change: () => app.toggleFullscreen() }] : []),
  ];
}

export function settingsScreen(app) {
  const list = createList({
    x: VIEW_W / 2 - 140, y: 62, w: 280, rowH: 21, sound: app.audio.ui,
    items: [...settingsItems(app), { label: () => t('back'), ok: () => app.go('title') }],
  });
  return {
    music: 'menu',
    update(menu) { if (menu.back) { app.audio.ui('back'); app.go('title'); } else list.update(menu); },
    draw(ctx) {
      ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, 480, 270); dim(ctx, 0.2);
      title(ctx, t('settings'), 18);
      panel(ctx, VIEW_W / 2 - 150, 52, 300, 188);
      list.draw(ctx);
    },
  };
}
