import { createAudio } from '../audio/index.js';
import { createInput } from '../input/devices.js';
import { VIEW_H, VIEW_W } from '../render/camera.js';
import { drawCrosshair } from '../render/hud.js';
import { MAX_CARS } from '../content/cars.js';
import { clamp } from '../sim/math.js';
import { setLang } from '../ui/i18n/index.js';
import { controlsScreen } from '../ui/screens/controls.js';
import { lobbyScreen } from '../ui/screens/lobby.js';
import { matchScreen } from '../ui/screens/match.js';
import { settingsScreen } from '../ui/screens/settings.js';
import { setupScreen } from '../ui/screens/setup.js';
import { stopDemo, titleScreen } from '../ui/screens/title.js';
import { createLobby } from './lobby.js';
import { startLoop } from './loop.js';
import { createPhones } from './phones.js';
import { createLocalSession } from './session.js';
import { loadSettings, saveSettings } from './settings.js';

/**
 * Экран: draw(ctx) обязателен; остальное по желанию —
 * update(menu, dt) общее меню, rawUpdate(input, dt) своё управление,
 * step(dt) шаг игры 1/60 с, frame(dt) раз в кадр, wantsCursor().
 */
const SCREENS = { title: titleScreen, settings: settingsScreen, controls: controlsScreen, lobby: lobbyScreen, setup: setupScreen, match: matchScreen };

const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const settings = loadSettings();
setLang(settings.lang);

const app = {
  settings, input: createInput(canvas), audio: createAudio(settings),
  lobby: null, session: null, screen: null,
  saveSettings: () => saveSettings(settings),
  go(name) {
    app.input.endFrame(); // нажатие, открывшее экран, не должно сработать в нём ещё раз
    app.input.touch.play(false);
    app.screen = SCREENS[name](app);
    app.audio.play(app.screen.music);
  },
  startMatch() {
    app.audio.stopLoops();
    stopDemo();
    app.screen = null; // матч окончен: отключённых можно убрать, новые телефоны войдут в следующий
    app.lobby.prune();
    const { players } = app.lobby, m = settings.match;
    if (!players.length) { app.go('lobby'); return; }
    for (const p of players) p.auto = false;
    const bots = clamp(m.bots, players.length > 1 ? 0 : 1, MAX_CARS - players.length);
    app.session = createLocalSession({ ...m, bots, players: players.map(p => ({ ...p })) });
    app.go('match');
    if (app.input.active === 'touch') enterPhoneMode();
  },
  canFullscreen: !!document.fullscreenEnabled,
  toggleFullscreen() {
    const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (done) done.catch(() => {});
  },
};

app.lobby = createLobby(app);
app.phones = app.input.remote = createPhones(app);

// Адресная строка съедает треть экрана телефона. На iPhone этих методов нет, там игра идёт в обычном окне.
function enterPhoneMode() {
  if (!app.canFullscreen || document.fullscreenElement) return;
  document.documentElement.requestFullscreen()
    .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
    .catch(() => {});
}

// Целый коэффициент масштаба в физических пикселях — иначе пиксели станут разной ширины
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min((window.innerWidth * dpr) / VIEW_W, (window.innerHeight * dpr) / VIEW_H);
  // на телефоне пиксели мелкие, неровность не видна, а потерянные 20% экрана — видны
  const phone = window.matchMedia('(pointer: coarse)').matches, k = fit >= 1 && !phone ? Math.floor(fit) : fit;
  canvas.style.width = `${(VIEW_W * k) / dpr}px`;
  canvas.style.height = `${(VIEW_H * k) / dpr}px`;
}
window.addEventListener('resize', resize);
resize();

app.go('title');
startLoop({
  input(dt) {
    const { input, screen } = app;
    input.poll();
    if (screen.rawUpdate) screen.rawUpdate(input, dt);
    else screen.update(input.menu(dt), dt);
    input.endFrame();
    app.phones.tick(dt);
  },
  step: dt => { if (app.screen.step) app.screen.step(dt); },
  render(dt) {
    const { screen } = app;
    if (screen.frame) screen.frame(dt);
    app.audio.tick();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    screen.draw(ctx);
    if (app.input.mouse.visible && (!screen.wantsCursor || screen.wantsCursor())) drawCrosshair(ctx, app.input.mouse.x, app.input.mouse.y);
  },
});

window.bumperWars = app; // для отладки из консоли и проверок
