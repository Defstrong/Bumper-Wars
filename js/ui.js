'use strict';

const HUD_POS = [[6, 6], [VIEW_W - 96, 6], [6, VIEW_H - 36], [VIEW_W - 96, VIEW_H - 36]];
const HELP = [
  'P1: WASD - DRIVE   MOUSE - AIM   CLICK/SPACE - FIRE   L.SHIFT - NITRO',
  'P2: ARROWS - DRIVE   , . - TURN GUN (AUTO-AIM)   / - FIRE   R.SHIFT - NITRO',
  'GAMEPAD: L.STICK - DRIVE   R.STICK - AIM   R2 - FIRE   X/L1 - NITRO   L2 - REVERSE',
  'GAMEPAD FOR EVERY PLAYER - EACH GETS ONE FROM P1, ELSE FROM P2.   ESC - PAUSE',
];

const blink = (hz = 2) => Math.floor(performance.now() / 1000 * hz) % 2 === 0;
const carColor = c => CAR_COLORS[c.color].b;

const UI = {
  drawMenu(ctx) {
    const s = G.settings, t = performance.now() / 1000;
    ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#18152a';
    for (let y = 0; y < VIEW_H; y += 3) ctx.fillRect(0, y, VIEW_W, 1);

    drawText(ctx, 'CAR ROYALE', VIEW_W / 2, 12, PAL.yellow, 5, 'center', PAL.darkRed);
    drawText(ctx, 'PIXEL BATTLE ROYALE ON WHEELS', VIEW_W / 2, 42, PAL.silver, 1, 'center');

    const demo = ['rocket', 'shotgun', 'rail', 'flame'];
    for (let i = 0; i < 4; i++) {
      Car.drawSprite(ctx, VIEW_W / 2 + (i - 1.5) * 56, 74, -Math.PI / 2 + Math.sin(t * 2 + i) * 0.15, t * 1.5 + i, i, demo[i], 2);
    }

    const items = [`PLAYERS  < ${s.humans} >`, `BOTS  < ${s.bots} >`, `WINS TO WIN  < ${s.wins} >`, 'START'];
    items.forEach((label, i) => {
      const sel = G.menuSel === i;
      const y = 104 + i * 16;
      drawText(ctx, label, VIEW_W / 2, y, sel ? PAL.white : PAL.grey, 2, 'center', sel ? PAL.slate : null);
      if (sel && blink(3)) drawText(ctx, '>', VIEW_W / 2 - 104, y, PAL.yellow, 2);
    });

    const pads = Input.pads.length, need = Math.max(0, s.humans - 2);
    drawText(ctx, `GAMEPADS: ${pads}  (PRESS ANY BUTTON ON A GAMEPAD TO CONNECT)`, VIEW_W / 2, 175, pads ? PAL.green : PAL.grey, 1, 'center');
    if (pads < need) drawText(ctx, `P3/P4 NEED A GAMEPAD (CONNECTED ${pads}/${need})`, VIEW_W / 2, 184, PAL.red, 1, 'center');
    else if (pads && s.humans > 1) {
      const who = pads >= s.humans ? 'ALL PLAYERS ON GAMEPADS' : 'P1 ON KEYBOARD+MOUSE, REST ON GAMEPADS';
      drawText(ctx, who, VIEW_W / 2, 184, PAL.green, 1, 'center');
    }

    HELP.forEach((line, i) => drawText(ctx, line, VIEW_W / 2, 202 + i * 9, PAL.silver, 1, 'center'));
    drawText(ctx, 'UP/DOWN - SELECT   LEFT/RIGHT - CHANGE   ENTER - START', VIEW_W / 2, 254, PAL.yellow, 1, 'center');
  },

  drawCursor(ctx) {
    const x = Math.round(Input.mouse.x), y = Math.round(Input.mouse.y);
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(x - 5, y - 1, 11, 3); ctx.fillRect(x - 1, y - 5, 3, 11);
    ctx.fillStyle = PAL.white;
    ctx.fillRect(x - 4, y, 3, 1); ctx.fillRect(x + 2, y, 3, 1);
    ctx.fillRect(x, y - 4, 1, 3); ctx.fillRect(x, y + 2, 1, 3);
    ctx.fillStyle = PAL.red; ctx.fillRect(x, y, 1, 1);
  },

  // Полоски HP, имена, стрелки к игрокам за кадром, всплывающий текст — в экранных координатах, чтобы не плыли при зуме
  drawWorldOverlay(ctx) {
    for (const c of G.cars) {
      if (!c.alive) continue;
      const s = Cam.worldToScreen(c.x, c.y);
      const onScreen = s.x > -10 && s.x < VIEW_W + 10 && s.y > -10 && s.y < VIEW_H + 10;
      if (onScreen) {
        const bx = Math.round(s.x) - 7, by = Math.round(s.y - 12 * Cam.zoom) - 3;
        ctx.fillStyle = PAL.ink; ctx.fillRect(bx - 1, by - 1, 16, 4);
        ctx.fillStyle = c.hp > 50 ? PAL.green : c.hp > 25 ? PAL.yellow : PAL.red;
        ctx.fillRect(bx, by, Math.ceil(14 * c.hp / c.maxHp), 2);
        if (c.human) drawText(ctx, c.name, Math.round(s.x), by - 7, carColor(c), 1, 'center', PAL.ink);
      } else if (c.human) {
        const x = clamp(Math.round(s.x), 8, VIEW_W - 8), y = clamp(Math.round(s.y), 12, VIEW_H - 8);
        ctx.fillStyle = PAL.ink; ctx.fillRect(x - 3, y - 3, 7, 7);
        ctx.fillStyle = carColor(c); ctx.fillRect(x - 2, y - 2, 5, 5);
        drawText(ctx, c.name, clamp(x, 10, VIEW_W - 10), y - 10, carColor(c), 1, 'center', PAL.ink);
      }
    }
    for (const t of FX.texts) {
      const s = Cam.worldToScreen(t.x, t.y);
      drawText(ctx, t.str, s.x, s.y, t.color, 1, 'center', PAL.ink);
    }
    const p1 = G.cars.find(c => c.pi === 0);
    if (p1 && p1.alive && p1.aimMode === 'mouse') this.drawCursor(ctx);
  },

  drawHUD(ctx) {
    for (const c of G.cars) {
      if (!c.human) continue;
      const [x, y] = HUD_POS[c.pi];
      ctx.fillStyle = 'rgba(13,11,20,0.75)'; ctx.fillRect(x, y, 90, 30);
      ctx.fillStyle = carColor(c); ctx.fillRect(x, y, 90, 1);
      drawText(ctx, c.name, x + 3, y + 3, carColor(c));
      drawText(ctx, `K:${c.kills}`, x + 87, y + 3, PAL.silver, 1, 'right');
      if (!c.alive) {
        drawText(ctx, 'WRECKED', x + 45, y + 15, PAL.grey, 1, 'center');
        continue;
      }
      if (c.shield > 0) drawText(ctx, 'S', x + 20, y + 3, PAL.cyan);
      if (c.dmgBoost > 0) drawText(ctx, 'X2', x + 28, y + 3, PAL.purple);
      if (c.burn > 0) drawText(ctx, 'FIRE', x + 40, y + 3, PAL.orange);
      ctx.fillStyle = PAL.slate; ctx.fillRect(x + 3, y + 10, 84, 4);
      ctx.fillStyle = c.hp > 50 ? PAL.green : c.hp > 25 ? PAL.yellow : PAL.red;
      ctx.fillRect(x + 3, y + 10, Math.ceil(84 * c.hp / c.maxHp), 4);
      const w = WEAPONS[c.weapon];
      const label = c.ammo === Infinity ? w.name : `${w.name} ${c.ammo}`;
      drawText(ctx, c.charge > 0 && blink(8) ? 'CHARGING' : label, x + 3, y + 17, c.weapon === 'mg' ? PAL.silver : PAL.yellow);
      ctx.fillStyle = PAL.slate; ctx.fillRect(x + 3, y + 25, 84, 2);
      ctx.fillStyle = c.nitro > 0.3 ? PAL.cyan : PAL.blue; ctx.fillRect(x + 3, y + 25, Math.ceil(84 * c.nitro), 2);
    }

    const z = Arena.zone, ph = ZONE_PHASES[z.phase];
    const alive = G.cars.filter(c => c.alive).length;
    let zt, zc = PAL.white;
    if (!ph) { zt = 'FINAL ZONE'; zc = PAL.red; }
    else if (z.shrinking) { zt = 'ZONE CLOSING'; zc = blink(4) ? PAL.purple : PAL.white; }
    else zt = `ZONE IN ${Math.ceil(ph.wait - z.t)}`;
    ctx.fillStyle = 'rgba(13,11,20,0.75)'; ctx.fillRect(VIEW_W / 2 - 45, 4, 90, 26);
    drawText(ctx, `ROUND ${G.round}   ALIVE ${alive}`, VIEW_W / 2, 7, PAL.white, 1, 'center');
    drawText(ctx, zt, VIEW_W / 2, 18, zc, 1, 'center');

    let fy = G.cars.some(c => c.pi === 1) ? 42 : 8;
    for (const f of G.feed) {
      const parts = f.k ? [[f.k.name, carColor(f.k)], [' > ', PAL.grey], [f.v.name, carColor(f.v)]] : [['X ', PAL.purple], [f.v.name, carColor(f.v)]];
      let x = VIEW_W - 6 - textWidth(parts.map(p => p[0]).join(''));
      for (const [str, col] of parts) { drawText(ctx, str, x, fy, col, 1, 'left', PAL.ink); x += str.length * 4; }
      fy += 9;
    }

    if (G.state === 'play' && !G.cars.some(c => c.human && c.alive) && blink(2)) {
      drawText(ctx, 'SPECTATING  X3 SPEED', VIEW_W / 2, VIEW_H - 14, PAL.silver, 1, 'center', PAL.ink);
    }
    if (G.bannerT > 0) {
      drawText(ctx, `ROUND ${G.round}`, VIEW_W / 2, VIEW_H / 2 - 40, PAL.white, 4, 'center', PAL.ink);
      if (G.bannerT < 1.2) drawText(ctx, 'FIGHT!', VIEW_W / 2, VIEW_H / 2 - 12, PAL.yellow, 3, 'center', PAL.darkRed);
    }
  },

  drawScoreboard(ctx, y) {
    const rows = G.slots.map((s, i) => ({ s, wins: G.scores[i] })).sort((a, b) => b.wins - a.wins);
    const w = 200, x0 = VIEW_W / 2 - w / 2;
    ctx.fillStyle = 'rgba(13,11,20,0.85)'; ctx.fillRect(x0, y, w, rows.length * 11 + 8);
    rows.forEach((r, i) => {
      const ry = y + 5 + i * 11;
      drawText(ctx, r.s.name, x0 + 8, ry + 1, CAR_COLORS[r.s.color].b);
      for (let k = 0; k < G.settings.wins; k++) {
        const px = x0 + 70 + k * 9;
        ctx.fillStyle = PAL.ink; ctx.fillRect(px, ry, 7, 7);
        ctx.fillStyle = k < r.wins ? CAR_COLORS[r.s.color].b : PAL.slate; ctx.fillRect(px + 1, ry + 1, 5, 5);
      }
    });
  },

  drawOverlay(ctx) {
    if (G.state === 'roundEnd' || G.state === 'matchEnd') {
      const w = G.winner;
      const match = G.state === 'matchEnd';
      ctx.fillStyle = 'rgba(13,11,20,0.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const title = !w ? 'DRAW!' : `${w.name} WINS THE ${match ? 'MATCH' : 'ROUND'}!`;
      drawText(ctx, title, VIEW_W / 2, 40, w ? carColor(w) : PAL.white, 3, 'center', PAL.ink);
      this.drawScoreboard(ctx, 66);
      if (match && blink(2)) drawText(ctx, 'ENTER - MENU', VIEW_W / 2, VIEW_H - 18, PAL.yellow, 2, 'center');
    }
    if (G.paused) {
      ctx.fillStyle = 'rgba(13,11,20,0.7)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawText(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, PAL.white, 4, 'center', PAL.ink);
      drawText(ctx, 'ESC - RESUME    Q - QUIT TO MENU', VIEW_W / 2, VIEW_H / 2 + 10, PAL.silver, 1, 'center');
    }
  },
};
