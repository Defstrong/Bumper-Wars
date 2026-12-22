import { VIEW_H, VIEW_W } from '../../render/camera.js';
import { drawText } from '../../render/font.js';
import { createHud } from '../../render/hud.js';
import { CAR_COLORS, PAL } from '../../render/palette.js';
import { drawTouch } from '../../render/touch.js';
import { createScene } from '../../render/scene.js';
import { readCommand } from '../../input/commands.js';
import { t } from '../i18n/index.js';
import { blink, createList, dim, panel, title } from '../widgets.js';
import { drawControls } from './controls.js';
import { settingsItems } from './settings.js';

const RESULT_TIME = 5;

/** Экран матча: связывает сессию, картинку, звук и устройства. Откуда берётся мир, он не знает. */
export function matchScreen(app) {
  const { session, input, audio, settings } = app;
  const device = {}; // id машины → устройство игрока
  const absent = new Set(); // отключились, но остальные решили играть дальше
  let scene, hud, paused = false, lost = null, overT = 0, view = 'main', events = [];

  const mouseCar = () => session.world.cars.find(c => device[c.id] === 'kb1');
  const cursor = () => { const c = mouseCar(); return { ...scene.views.of(c ? c.id : -1).toWorld(input.mouse.x, input.mouse.y), down: input.mouse.down }; };
  const solo = session.slots.filter(s => s.human).length === 1;

  const touchCar = () => session.world.cars.find(c => device[c.id] === 'touch');
  const resultsShown = () => session.world.phase === 'over' && overT > 1;

  // Один игрок может на ходу сменить мышь на геймпад или сенсор: спорить за машину не с кем
  function followActive() {
    if (!solo || !input.active) return;
    const id = session.slots.findIndex(s => s.human);
    // телефон на связи управляет один: клик мышью в меню не должен отобрать у него машину
    if (device[id].startsWith('net:') && input.connected(device[id])) return;
    device[id] = app.lobby.players[session.slots[id].player].device = input.active;
  }

  function openRound() {
    scene = createScene(session.world, settings);
    hud = createHud(scene, { aimOf: () => { const c = mouseCar(); return !paused && session.world.phase !== 'over' && c && c.alive ? input.mouse : null; }, touching: () => !!touchCar() });
    session.slots.forEach((s, i) => { if (s.human) device[i] = app.lobby.players[s.player].device; });
    overT = 0;
    scene.views.update(0, watched(), true);
  }

  /** Кого показывать: машину каждого игрока или его дрон, а без них — всех, кто остался */
  function watched() {
    const w = session.world, list = [];
    for (const c of w.cars) {
      const o = c.alive ? c : w.drones.find(d => d.owner === c.id);
      if (c.human && o) list.push({ key: c.id, x: o.x, y: o.y });
    }
    return list.length ? list : w.cars.filter(c => c.alive).map(c => ({ key: -1, x: c.x, y: c.y }));
  }

  const setPause = v => { paused = v; view = 'main'; if (v) audio.engines(session.world, true); };
  const quit = () => { audio.stopLoops(); app.go('title'); };
  const pauseList = createList({
    x: VIEW_W / 2 - 90, y: 100, w: 180, rowH: 20, sound: audio.ui,
    items: [
      { label: () => t('resume'), ok: () => setPause(false) },
      { label: () => t('settings'), ok: () => { view = 'settings'; } },
      { label: () => t('controls'), ok: () => { view = 'controls'; } },
      { label: () => t('quit'), ok: quit },
    ],
  });
  const settingsList = createList({
    x: VIEW_W / 2 - 140, y: 62, w: 280, rowH: 21, sound: audio.ui,
    items: [...settingsItems(app), { label: () => t('back'), ok: () => { view = 'main'; } }],
  });
  const endList = createList({
    x: VIEW_W / 2 - 100, y: VIEW_H - 30, w: 200, rowH: 15, sound: audio.ui,
    items: [{ label: () => t('rematch'), ok: () => app.startMatch() }, { label: () => t('to_menu'), ok: quit }],
  });

  function watchDevices() {
    session.slots.forEach((s, i) => { if (absent.has(i) && input.connected(device[i])) absent.delete(i); });
    const gone = session.slots.find((s, i) => s.human && !input.connected(device[i]) && !absent.has(i));
    if (gone && !lost) {
      lost = gone;
      if (solo && device[session.slots.indexOf(gone)].startsWith('net:')) input.active = null; // ждём нового нажатия, а не старого клика
      setPause(true);
    }
    if (!lost) return;
    const id = session.slots.indexOf(lost), players = app.lobby.players;
    if (input.connected(device[id])) { lost = null; return; }
    // другой геймпад, никем не занятый, можно взять вместо отключённого
    const spare = input.pads().find(p => input.padAny(p.index) && !players.some(q => q.device === 'pad' + p.index));
    if (spare) { device[id] = players[lost.player].device = 'pad' + spare.index; lost = null; }
  }

  function commands() {
    const w = session.world, cur = cursor(), out = {};
    for (const c of w.cars) if (c.human) out[c.id] = readCommand(input, device[c.id], w, c, cur);
    return out;
  }

  function feedback(list) {
    if (!settings.rumble) return;
    for (const e of list) {
      if (e.type === 'hit' && device[e.car] && e.dmg > 6) input.rumble(device[e.car], Math.min(1, e.dmg / 60), 90);
      else if (e.type === 'kill' && device[e.car]) input.rumble(device[e.car], 1, 450);
      else if (e.type === 'fire' && device[e.car] && ['shotgun', 'rail', 'rocket'].includes(e.weapon)) input.rumble(device[e.car], 0.35, 70);
    }
  }

  openRound();
  return {
    music: 'battle',
    step(dt) {
      if (paused) return;
      const w = session.world, cmds = commands(), humans = w.cars.filter(c => c.human);
      const idle = w.phase === 'play' && !humans.some(c => c.alive);
      const fast = idle && (!w.drones.length || Object.values(cmds).some(c => c.nitro));
      for (let i = fast ? 3 : 1; i > 0; i--) {
        const ev = session.step(cmds, dt);
        events.push(...ev);
        scene.update(ev, dt);
        hud.update(ev, dt);
      }
      if (w.phase === 'over') overT += dt;
    },
    rawUpdate(inp, dt) {
      followActive();
      watchDevices();
      inp.touch.play(!!touchCar() && !paused && !resultsShown());
      const w = session.world, menu = inp.menu(dt), pausePressed = inp.hit('Escape', 'KeyP') || inp.anyPadHit(9) || inp.touch.pauseHit;
      if (inp.blurred && !paused && w.phase !== 'over') setPause(true);
      if (paused) {
        if (lost) {
          const y = inp.mouse.clicked ? inp.mouse.y : 0;
          if (inp.hit('Escape') || y > 168) quit();
          else if (inp.hit('Enter') || y > 146) { absent.add(session.slots.indexOf(lost)); lost = null; setPause(false); }
          return;
        }
        if (view === 'main') { if (pausePressed || menu.back) setPause(false); else pauseList.update(menu); }
        else if (menu.back || (view === 'controls' && (menu.ok || menu.mouse.clicked))) view = 'main';
        else if (view === 'settings') settingsList.update(menu);
        return;
      }
      if (w.phase === 'over' && overT > 1) {
        if (session.champion >= 0) {
          if (menu.back) quit(); else if (overT > 1.5) endList.update(menu);
          return;
        }
        if (overT > RESULT_TIME || (overT > 1.5 && (inp.hit('Enter') || inp.anyPadHit(0) || inp.mouse.clicked))) { session.nextRound(); audio.stopLoops(); openRound(); return; }
      }
      if (pausePressed) setPause(true);
    },
    frame(dt) {
      if (!paused) scene.views.update(dt, watched());
      audio.events(events, scene.views.list);
      feedback(events);
      events = [];
      audio.engines(session.world, paused);
    },
    draw(ctx) {
      scene.draw(ctx);
      if (resultsShown()) drawResults(ctx, session, overT, endList);
      else {
        hud.draw(ctx, session.round);
        if (input.touch.playing) drawTouch(ctx, input.touch, touchCar());
      }
      if (paused) drawPause(ctx);
    },
    status: () => (paused ? 'pause' : session.world.phase === 'over' ? 'over' : 'play'),
    wantsCursor: () => paused || (session.champion >= 0 && overT > 1),
  };

  function drawPause(ctx) {
    dim(ctx, 0.72);
    if (lost) {
      title(ctx, t('paused'), 60);
      drawText(ctx, t('device_lost', { p: lost.name }), VIEW_W / 2, 118, PAL.white, { align: 'center' });
      drawText(ctx, t('device_lost_hint'), VIEW_W / 2, 136, blink(1.5) ? PAL.yellow : PAL.silver, { align: 'center' });
      drawText(ctx, `Enter - ${t('play_without')}`, VIEW_W / 2, 154, PAL.silver, { align: 'center' });
      drawText(ctx, `Esc - ${t('quit')}`, VIEW_W / 2, 176, PAL.grey, { align: 'center' });
    } else if (view === 'controls') { title(ctx, t('controls'), 14); drawControls(ctx, 56, input.active === 'touch'); }
    else if (view === 'settings') { title(ctx, t('settings'), 18); panel(ctx, VIEW_W / 2 - 150, 52, 300, 188); settingsList.draw(ctx); }
    else { title(ctx, t('paused'), 60); pauseList.draw(ctx); }
  }
}

function drawResults(ctx, session, time, endList) {
  const { world, slots, stats, champion } = session, final = champion >= 0;
  dim(ctx, 0.66);
  const w = world.winner >= 0 ? slots[world.winner] : null;
  drawText(ctx, w ? t(final ? 'wins_match' : 'wins_round', { p: w.name }) : t('draw'), VIEW_W / 2, 12, w ? CAR_COLORS[w.color].b : PAL.white, { scale: 2, align: 'center', shadow: PAL.ink });
  const rows = slots.map((s, i) => ({ s, ...stats[i] })).sort((a, b) => b.wins - a.wins || b.kills - a.kills || b.damage - a.damage);
  const rowH = 15, x = 60, W = 360, y = 36;
  panel(ctx, x, y, W, rows.length * rowH + 22);
  drawText(ctx, t('t_wins'), x + 160, y + 6, PAL.grey, { align: 'center' });
  drawText(ctx, t('t_kills'), x + 262, y + 6, PAL.grey, { align: 'right' });
  drawText(ctx, t('t_damage'), x + W - 12, y + 6, PAL.grey, { align: 'right' });
  rows.forEach((r, i) => {
    const ry = y + 18 + i * rowH, col = CAR_COLORS[r.s.color].b;
    if (r.s.human) { ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(x + 3, ry - 2, W - 6, rowH - 1); }
    ctx.fillStyle = col; ctx.fillRect(x + 8, ry, 7, 7);
    drawText(ctx, r.s.name, x + 20, ry, r.s.human ? PAL.white : PAL.silver);
    for (let k = 0; k < session.cfg.wins; k++) {
      const px = x + 160 - session.cfg.wins * 5 + k * 10;
      ctx.fillStyle = PAL.ink; ctx.fillRect(px, ry, 8, 8);
      ctx.fillStyle = k < r.wins ? PAL.yellow : PAL.slate; ctx.fillRect(px + 1, ry + 1, 6, 6);
    }
    drawText(ctx, r.kills, x + 262, ry, PAL.white, { align: 'right' });
    drawText(ctx, Math.round(r.damage), x + W - 12, ry, PAL.white, { align: 'right' });
  });
  if (!final) drawText(ctx, t('next_round', { n: Math.max(0, Math.ceil(RESULT_TIME - time)) }), VIEW_W / 2, VIEW_H - 14, PAL.silver, { align: 'center' });
  else if (time > 1.5) endList.draw(ctx);
}
