import { DRONE, ZONE_PHASES } from '../content/balance.js';
import { clamp } from '../sim/math.js';
import { t } from '../ui/i18n/index.js';
import { VIEW_H, VIEW_W } from './camera.js';
import { drawText, textWidth } from './font.js';
import { CAR_COLORS, PAL } from './palette.js';
import { gunIcon } from './sprites/turrets.js';

// Всё в экранных координатах, чтобы не плыло при зуме.

const PW = 112, PH = 37;
const CORNERS = [[4, 4], [VIEW_W - PW - 4, 4], [4, VIEW_H - PH - 4], [VIEW_W - PW - 4, VIEW_H - PH - 4]];
// Больше четырёх игроков: узкие панели, подробности у телефонов на своём экране
const SW = 74, SH = 22;
const SMALL = [4, 80, VIEW_W - 154, VIEW_W - 78].flatMap(x => [[x, 4], [x, VIEW_H - SH - 4]]).sort((a, b) => a[1] - b[1]);
const blink = (hz = 2) => Math.floor((performance.now() / 1000) * hz) % 2 === 0;
const colorOf = c => CAR_COLORS[c.color].b;
const hpColor = c => (c.hp > c.maxHp * 0.5 ? PAL.green : c.hp > c.maxHp * 0.25 ? PAL.yellow : PAL.red);

export function bar(ctx, x, y, w, h, k, color) {
  ctx.fillStyle = PAL.ink; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = PAL.slate; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, Math.ceil(w * clamp(k, 0, 1)), h);
}

export function createHud(scene, { aimOf, touching }) {
  const { world, views, fx } = scene;
  let feed = [], pulse = 0;

  const update = (events, dt) => {
    for (const e of events) if (e.type === 'kill') feed.unshift({ by: e.by, car: e.car, cause: e.cause, life: 5 });
    for (const f of feed) f.life -= dt;
    feed = feed.filter(f => f.life > 0).slice(0, 5);
    pulse += dt;
  };

  function labels(ctx, cam) {
    const v = cam.view;
    for (const c of world.cars) {
      if (!c.alive) continue;
      const s = cam.toScreen(c.x, c.y), x = Math.round(s.x);
      if (s.x > v.x - 14 && s.x < v.x + v.w + 14 && s.y > v.y - 14 && s.y < v.y + v.h + 14) {
        const y = Math.max(v.y + (c.human ? 12 : 2), Math.round(s.y - 17 * cam.zoom) - 4);
        bar(ctx, x - 10, y, 20, 2, c.hp / c.maxHp, hpColor(c));
        if (c.human) drawText(ctx, c.name, x, y - 9, colorOf(c), { align: 'center', shadow: PAL.ink });
      } else if (c.human) {
        const px = clamp(x, v.x + 10, v.x + v.w - 10), py = clamp(Math.round(s.y), v.y + 18, v.y + v.h - 8);
        ctx.fillStyle = PAL.ink; ctx.fillRect(px - 4, py - 4, 9, 9);
        ctx.fillStyle = colorOf(c); ctx.fillRect(px - 3, py - 3, 7, 7);
        drawText(ctx, c.name, px, py - 13, colorOf(c), { align: 'center', shadow: PAL.ink });
      }
    }
    for (const p of fx.texts) { const s = cam.toScreen(p.x, p.y); drawText(ctx, p.str, s.x, s.y, p.color, { align: 'center', shadow: PAL.ink }); }
  }

  /** Стрелка к аирдропу у края экрана */
  function dropArrow(ctx, cam) {
    const d = world.airdrop;
    if (!d || (d.landed && !world.crates.some(c => c.id === d.crate))) return;
    const s = cam.toScreen(d.x, d.y);
    const v = cam.view;
    if (s.x > v.x && s.x < v.x + v.w && s.y > v.y && s.y < v.y + v.h) return;
    const x = clamp(s.x, v.x + 34, v.x + v.w - 34), y = clamp(s.y, v.y + 50, v.y + v.h - 20);
    if (blink(3)) drawText(ctx, t('drop'), x, y, PAL.yellow, { align: 'center', shadow: PAL.ink });
  }

  /** Под панелью может оказаться машина — тогда панель просвечивает */
  const covers = (x, y, w, h) => views.list.some(cam => {
    const v = cam.view;
    if (x + w < v.x || x > v.x + v.w || y + h < v.y || y > v.y + v.h) return false;
    return world.cars.some(c => {
      if (!c.alive) return false;
      const s = cam.toScreen(c.x, c.y);
      return s.x > x - 10 && s.x < x + w + 10 && s.y > y - 10 && s.y < y + h + 16;
    });
  });

  function smallPanel(ctx, c, [x, y]) {
    const col = colorOf(c);
    ctx.globalAlpha = covers(x, y, SW, SH) ? 0.45 : 1;
    ctx.fillStyle = 'rgba(13,11,20,0.78)'; ctx.fillRect(x, y, SW, SH);
    ctx.fillStyle = col; ctx.fillRect(x, y, SW, 1);
    drawText(ctx, c.name, x + 3, y + 3, col);
    if (!c.alive) { drawText(ctx, t(world.drones.some(o => o.owner === c.id) ? 'drone' : 'wrecked'), x + 3, y + 13, PAL.grey); return; }
    ctx.drawImage(gunIcon(c.weapon), x + 20, y + 3);
    if (c.ammo !== Infinity) drawText(ctx, c.ammo, x + SW - 3, y + 3, PAL.white, { align: 'right' });
    bar(ctx, x + 3, y + 13, SW - 6, 3, c.hp / c.maxHp, hpColor(c));
    bar(ctx, x + 3, y + 18, SW - 6, 1, c.nitro, PAL.cyan);
  }

  function panel(ctx, c, [x, y]) {
    const col = colorOf(c);
    ctx.globalAlpha = covers(x, y, PW, PH) ? 0.45 : 1;
    ctx.fillStyle = 'rgba(13,11,20,0.78)'; ctx.fillRect(x, y, PW, PH);
    ctx.fillStyle = col; ctx.fillRect(x, y, PW, 1); ctx.fillRect(x, y, 1, PH);
    drawText(ctx, c.name, x + 4, y + 4, col);
    drawText(ctx, `× ${c.kills}`, x + PW - 4, y + 4, PAL.silver, { align: 'right' });
    if (!c.alive) {
      const d = world.drones.find(o => o.owner === c.id);
      drawText(ctx, t(d ? (d.cd > 0 ? 'drone' : 'drone_ready') : 'wrecked'), x + 4, y + 16, d && d.cd <= 0 ? PAL.yellow : PAL.grey);
      if (d) bar(ctx, x + 5, y + 28, PW - 10, 3, 1 - d.cd / DRONE.cooldown, PAL.orange);
      return;
    }
    let bx = x + 4 + textWidth(c.name) + 5;
    for (const [on, str, color] of [[c.shield > 0, `+${Math.ceil(c.shield)}`, PAL.cyan], [c.dmgBoost > 0, '×2', '#d890f0'], [c.burn > 0, '!', PAL.orange]]) {
      if (on) { drawText(ctx, str, bx, y + 4, color); bx += textWidth(str) + 4; }
    }
    bar(ctx, x + 5, y + 14, PW - 10, 4, c.hp / c.maxHp, hpColor(c));
    const icon = gunIcon(c.weapon);
    ctx.drawImage(icon, x + 4, y + 21);
    const name = c.charge > 0 && blink(8) ? t('charging') : t('w_' + c.weapon) + (c.power > 1 ? '+' : '');
    drawText(ctx, name, x + 24, y + 21, c.weapon === 'mg' ? PAL.silver : PAL.yellow);
    if (c.ammo !== Infinity) drawText(ctx, c.ammo, x + PW - 4, y + 21, PAL.white, { align: 'right' });
    bar(ctx, x + 5, y + 32, PW - 10, 2, c.nitro, c.drift && blink(10) ? '#ffffff' : c.nitro > 0.25 ? PAL.cyan : PAL.blue);
  }

  function center(ctx, round) {
    const z = world.zone, ph = ZONE_PHASES[z.phase];
    const [text, color] = !ph ? [t('zone_final'), PAL.red] : z.shrinking ? [t('zone_closing'), blink(4) ? '#d890f0' : PAL.white] : [t('zone_in', { n: Math.ceil(ph.wait - z.t) }), PAL.white];
    const top = `${t('round', { n: round })}  ${t('alive', { n: world.cars.filter(c => c.alive).length })}`;
    const w = Math.max(textWidth(top), textWidth(text)) + 12;
    ctx.fillStyle = 'rgba(13,11,20,0.78)'; ctx.fillRect(Math.round((VIEW_W - w) / 2), 4, w, 24);
    drawText(ctx, top, VIEW_W / 2, 7, PAL.white, { align: 'center' });
    drawText(ctx, text, VIEW_W / 2, 18, color, { align: 'center' });
  }

  function killFeed(ctx, humans) {
    let y = humans > 1 ? (humans > 4 ? SH : PH) + 12 : 8;
    for (const f of feed) {
      const v = world.cars[f.car], k = f.by >= 0 ? world.cars[f.by] : null;
      const parts = k ? [[k.name, colorOf(k)], [' × ', PAL.grey], [v.name, colorOf(v)]] : [[v.name, colorOf(v)], [' ' + t('c_' + f.cause), PAL.silver]];
      let x = VIEW_W - (touching() ? 32 : 6) - textWidth(parts.map(p => p[0]).join(''));
      for (const [s, col] of parts) { drawText(ctx, s, x, y, col, { shadow: PAL.ink }); x += s.length * 6; }
      y += 10;
    }
  }

  function banner(ctx) {
    if (world.phase === 'countdown') {
      const n = Math.ceil(world.countdown), k = world.countdown - Math.floor(world.countdown);
      drawText(ctx, t('map_' + world.map.id), VIEW_W / 2, 74, PAL.white, { scale: 2, align: 'center', shadow: PAL.ink });
      drawText(ctx, n, VIEW_W / 2, 100, PAL.yellow, { scale: k > 0.85 ? 8 : 7, align: 'center', shadow: PAL.darkRed });
    } else if (world.time < 0.9 && world.phase === 'play') {
      drawText(ctx, t('go'), VIEW_W / 2, 104, PAL.yellow, { scale: 5, align: 'center', shadow: PAL.darkRed });
    }
  }

  const draw = (ctx, round) => {
    const humans = world.cars.filter(c => c.human);
    for (const cam of views.list) cam.clip(ctx, () => { labels(ctx, cam); dropArrow(ctx, cam); });
    humans.forEach(c => {
      if (humans.length > 4) smallPanel(ctx, c, SMALL[c.player]); else panel(ctx, c, CORNERS[c.player]);
      ctx.globalAlpha = 1;
    });
    center(ctx, round);
    killFeed(ctx, humans.length);
    if (world.phase === 'play' && humans.length && !humans.some(c => c.alive)) drawText(ctx, t('spectate'), VIEW_W / 2, VIEW_H - 12, blink(1) ? PAL.white : PAL.silver, { align: 'center', shadow: PAL.ink });
    banner(ctx);
    const aim = aimOf();
    if (aim) drawCrosshair(ctx, aim.x, aim.y);
  };
  return { update, draw };
}

export function drawCrosshair(ctx, mx, my) {
  const x = Math.round(mx), y = Math.round(my);
  for (const [c, g, l] of [[PAL.ink, 1, 6], [PAL.white, 0, 5]]) {
    ctx.fillStyle = c;
    ctx.fillRect(x - l - g, y - g, 4 + 2 * g, 1 + 2 * g); ctx.fillRect(x + 2 - g, y - g, 4 + 2 * g, 1 + 2 * g);
    ctx.fillRect(x - g, y - l - g, 1 + 2 * g, 4 + 2 * g); ctx.fillRect(x - g, y + 2 - g, 1 + 2 * g, 4 + 2 * g);
  }
  ctx.fillStyle = PAL.red; ctx.fillRect(x, y, 1, 1);
}
