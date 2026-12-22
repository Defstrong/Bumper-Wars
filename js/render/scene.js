import { DRONE } from '../content/balance.js';
import { createRng } from '../sim/rng.js';
import { solidAt } from '../sim/arena.js';
import { zoneTarget } from '../sim/zone.js';
import { TAU } from '../sim/math.js';
import { t } from '../ui/i18n/index.js';
import { VIEW_H, VIEW_W } from './camera.js';
import { FIRE, SMOKE, createEffects } from './effects.js';
import { THEMES } from './maps/index.js';
import { CAR_COLORS, PAL } from './palette.js';
import { makeCanvas, pixDisk, pixLine, pixRing } from './pixels.js';
import { DEBRIS, drawBlock } from './sprites/blocks.js';
import { carFrame, shadowFrame } from './sprites/cars.js';
import { barrelSprite, crateSprite, droneSprite, mineSprite } from './sprites/items.js';
import { turretFrame } from './sprites/turrets.js';
import { createViews } from './views.js';

const PICKUP_COLOR = { weapon: PAL.yellow, repair: '#8ad880', shield: PAL.cyan, nitro: PAL.orange, damage: '#d890f0' };

/** Картинка одного раунда: читает мир и события, сама мир не меняет */
export function createScene(world, settings) {
  const theme = THEMES[world.map.id], rnd = createRng(world.seed ^ 0x5bd1e995);
  const ground = makeCanvas(world.w, world.h), gg = ground.getContext('2d');
  const props = makeCanvas(world.w, world.h), pg = props.getContext('2d');
  theme.ground(gg, world, rnd);
  theme.walls(pg, world);
  for (const b of world.blocks) drawBlock(pg, b, rnd, theme);

  const views = createViews(world), fx = createEffects(), memo = {};
  const scene = { world, views, fx, ground, time: 0 };
  const shake = (a, x, y) => { if (settings.shake) views.addShake(a, x, y); };

  // пятна не ложатся на воду: красим только уже закрашенные пиксели
  const mark = (color, draw) => { gg.globalCompositeOperation = 'source-atop'; gg.fillStyle = color; draw(gg); gg.globalCompositeOperation = 'source-over'; };
  const scorch = (x, y, r) => mark('rgba(12,10,16,0.45)', g => {
    for (let i = 0; i < r * r * 1.5; i++) {
      const a = Math.random() * TAU, d = r * Math.sqrt(Math.random()) * (0.6 + Math.random() * 0.5);
      g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1);
    }
  });

  const ON = {
    fire: e => { if (e.weapon !== 'flame' && e.weapon !== 'mines') fx.muzzle(e.x, e.y, e.a, e.weapon !== 'mg'); if (e.weapon === 'shotgun' || e.weapon === 'rail') shake(2, e.x, e.y); },
    beam: e => { fx.beam(e.x0, e.y0, e.x1, e.y1); fx.sparks(e.x1, e.y1, PAL.cyan, 8); shake(3, e.x0, e.y0); },
    impact: e => fx.sparks(e.x, e.y, e.look === 'plasma' ? PAL.cyan : PAL.yellow, 3),
    hit: e => fx.sparks(e.x, e.y, '#ffb060', e.dmg > 20 ? 8 : 3),
    shield: e => fx.sparks(e.x, e.y, PAL.cyan, 2),
    explosion: e => { fx.explosion(e.x, e.y, e.r, settings.flashes); scorch(e.x, e.y, e.r * 0.5); shake(e.r / 6, e.x, e.y); },
    crash: e => { fx.sparks(e.x, e.y, PAL.yellow, 6); shake(Math.min(3, e.force / 90), e.x, e.y); },
    pickup: e => { fx.text(e.x, e.y - 16, e.kind === 'weapon' ? t('w_' + e.weapon) + (e.power > 1 ? '+' : '') : t('got_' + e.kind), PICKUP_COLOR[e.kind]); fx.sparks(e.x, e.y, PICKUP_COLOR[e.kind], 8); },
    kill: e => {
      const c = world.cars[e.car];
      if (e.cause === 'water') { fx.splash(e.x, e.y); return; }
      scorch(e.x, e.y, 14);
      const f = carFrame({ model: c.model, color: c.color, variant: 'burnt' }, e.a);
      mark('#000', g => g.drawImage(f, Math.round(e.x) - f.width / 2, Math.round(e.y) - f.height / 2));
    },
    splash: e => fx.splash(e.x, e.y),
    blockHit: e => fx.sparks(e.x, e.y, '#c0bcb0', 5),
    blockBroken: e => {
      fx.debris(e.x, e.y, e.w, e.h, DEBRIS[e.kind]);
      pg.clearRect(e.x - 2, e.y - 2, e.w + 9, e.h + 9); // запас — на тень
      mark('rgba(20,18,26,0.5)', g => { for (let i = 0; i < 24; i++) g.fillRect(Math.round(e.x + Math.random() * e.w), Math.round(e.y + Math.random() * e.h), 2, 1); });
    },
    iceBreak: e => { fx.splash(e.x, e.y); },
    iceCrack: e => fx.sparks(e.x, e.y, '#e8f6ff', 4),
    dropLanded: e => { shake(5, e.x, e.y); fx.spawn(e.x, e.y, 24, { spd: [40, 120], life: [0.3, 0.7], colors: SMOKE, size: [2, 4], drag: 4 }); },
  };

  /** Длящиеся эффекты берём из состояния машин */
  function trails(c, dt) {
    const ca = Math.cos(c.a), sa = Math.sin(c.a), chance = r => Math.random() < r * dt;
    if (c.nitroOn) fx.spawn(c.x - ca * 14, c.y - sa * 14, 1, { dir: c.a + Math.PI, spread: 0.3, spd: [40, 90], life: [0.1, 0.25], colors: ['#ffffff', PAL.cyan, PAL.blue], size: [2, 3] });
    if (c.burn > 0) fx.fire(c.x, c.y);
    if (c.hp < c.maxHp * 0.25 && chance(10)) fx.smoke(c.x + ca * 8, c.y + sa * 8);
    if (c.slide > 40) {
      const rx = c.x - ca * 8, ry = c.y - sa * 8;
      mark(theme.snow ? 'rgba(90,140,170,0.35)' : 'rgba(10,8,16,0.3)', g => { for (const k of [-6, 6]) g.fillRect(Math.round(rx - sa * k), Math.round(ry + ca * k), 1, 1); });
      if (c.drift && chance(30)) fx.spawn(rx, ry, 1, { spd: [5, 25], life: [0.2, 0.5], colors: theme.snow ? ['#ffffff', '#c8dae6'] : ['#a8a5b8', '#6b6680', '#4a4458'], size: [2, 4], drag: 2, jitter: 5 });
    }
  }

  scene.update = (events, dt) => {
    scene.time += dt;
    for (const e of events) if (ON[e.type]) ON[e.type](e);
    for (const c of world.cars) if (c.alive) trails(c, dt);
    for (const p of world.projectiles) {
      if (p.kind === 'rocket' && Math.random() < 0.8) fx.spawn(p.x - Math.cos(p.a) * 5, p.y - Math.sin(p.a) * 5, 1, { spd: [0, 12], life: [0.3, 0.7], colors: [PAL.yellow, PAL.orange, ...SMOKE], size: [1, 3], drag: 2 });
    }
    fx.update(dt);
    if (theme.sync) theme.sync(gg, world, memo, rnd);
  };

  function drawCar(ctx, c) {
    const x = Math.round(c.x), y = Math.round(c.y), sh = shadowFrame(c.model, c.a), k = c.hp / c.maxHp;
    ctx.drawImage(sh, x - sh.width / 2 + 2, y - sh.height / 2 + 3);
    const body = carFrame({ model: c.model, color: c.color, variant: c.flash > 0 ? 'flash' : 'n', steer: Math.abs(c.steer) > 0.3 ? Math.sign(c.steer) : 0, braking: c.braking, damage: k > 0.66 ? 0 : k > 0.33 ? 1 : 2 }, c.a);
    ctx.drawImage(body, x - body.width / 2, y - body.height / 2);
    const gun = turretFrame(c.weapon, c.turret);
    ctx.drawImage(gun, x - gun.width / 2, y - gun.height / 2);
    if (c.dmgBoost > 0) pixRing(ctx, x, y, 15 + (Math.floor(scene.time * 8) % 2), 6, '#d890f0', 1);
    if (c.shield > 0 && (c.shield > 1.5 || Math.floor(scene.time * 10) % 2)) { pixRing(ctx, x, y, 18, 2, PAL.cyan); pixRing(ctx, x, y, 17, 5, '#ffffff'); }
    if (c.charge > 0) {
      const ca = Math.cos(c.turret), sa = Math.sin(c.turret);
      ctx.fillStyle = Math.floor(scene.time * 20) % 2 ? PAL.cyan : '#ffffff';
      for (let d = 16; d < 600; d += 5) {
        const px = c.x + ca * d, py = c.y + sa * d;
        if (solidAt(world, px, py)) break;
        ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
    }
  }

  function drawProjectile(ctx, p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (p.kind === 'bullet') {
      const s = Math.hypot(p.vx, p.vy) || 1, plasma = p.look === 'plasma', len = plasma ? 5 : 7;
      pixLine(ctx, p.x - (p.vx / s) * len, p.y - (p.vy / s) * len, p.x, p.y, plasma ? PAL.cyan : p.look === 'pellet' ? '#d87820' : '#b8842a', plasma ? 2 : 1);
      ctx.fillStyle = plasma ? '#ffffff' : '#fff0a0'; ctx.fillRect(x, y, 2, 2);
    } else if (p.kind === 'rocket') {
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      pixLine(ctx, p.x - ca * 6, p.y - sa * 6, p.x, p.y, PAL.ink, 3);
      pixLine(ctx, p.x - ca * 5, p.y - sa * 5, p.x, p.y, '#cfcbdb', 2);
      ctx.fillStyle = p.homing ? PAL.orange : PAL.red; ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = Math.random() < 0.5 ? PAL.yellow : '#ffffff'; ctx.fillRect(Math.round(p.x - ca * 8), Math.round(p.y - sa * 8), 2, 2);
    } else if (p.kind === 'flame') {
      const k = p.life / p.max, s = k > 0.7 ? 2 : k > 0.35 ? 4 : 5;
      ctx.fillStyle = FIRE[Math.min(3, Math.floor((1 - k) * 4))]; ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
    } else if (p.kind === 'bomb') {
      const k = p.life / p.max;
      pixRing(ctx, p.x, p.y, DRONE.r * (0.4 + k * 0.6), 4, PAL.red);
      pixDisk(ctx, p.x, p.y - k * 26, 3, PAL.ink); ctx.fillStyle = '#8a86a0'; ctx.fillRect(x - 1, Math.round(p.y - k * 26) - 1, 1, 1);
    }
  }

  function drawItems(ctx) {
    for (const cr of world.crates) {
      const s = crateSprite(cr.kind, cr.weapon, cr.power), x = Math.round(cr.x - s.width / 2), y = Math.round(cr.y - s.height / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 2, y + 3, s.width, s.height);
      ctx.drawImage(s, x, y - ((scene.time * 2 + cr.id * 0.3) % 2 < 1 ? 0 : 1));
      if (cr.power > 1) pixRing(ctx, cr.x, cr.y, 14 + Math.sin(scene.time * 6) * 2, 5, PAL.yellow);
    }
    for (const b of world.barrels) {
      const x = Math.round(b.x) - 5, y = Math.round(b.y) - 5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 2, y + 3, 11, 10);
      ctx.drawImage(barrelSprite(b.hit > 0 || (b.lit && Math.floor(scene.time * 20) % 2 === 0)), x, y);
    }
    for (const p of world.projectiles) {
      if (p.kind === 'mine') ctx.drawImage(mineSprite(p.trigger >= 0 || Math.floor(scene.time * (p.arm <= 0 ? 6 : 2)) % 2 === 0), Math.round(p.x) - 4, Math.round(p.y) - 4);
    }
  }

  function drawAir(ctx) {
    const d = world.airdrop;
    if (d && d.t > 0 && !d.landed) {
      const blink = Math.floor(scene.time * 4) % 2;
      pixRing(ctx, d.x, d.y, 18, 3, blink ? PAL.yellow : PAL.white, 2); pixRing(ctx, d.x, d.y, 9, 4, PAL.yellow);
      const h = d.t * 60, y = Math.round(d.y - h);
      if (d.t < 2.5) {
        pixDisk(ctx, d.x, d.y, 9 - d.t * 2, 'rgba(0,0,0,0.35)');
        ctx.drawImage(crateSprite('weapon', d.weapon, 2), Math.round(d.x) - 10, y - 7);
        for (let i = -12; i <= 12; i++) { ctx.fillStyle = (i + 12) % 8 < 4 ? PAL.red : PAL.white; const c = Math.round(Math.sqrt(144 - i * i) * 0.7); ctx.fillRect(Math.round(d.x) + i, y - 18 - c, 1, c); }
        pixLine(ctx, d.x - 11, y - 18, d.x - 7, y - 7, PAL.ink); pixLine(ctx, d.x + 11, y - 18, d.x + 7, y - 7, PAL.ink);
      }
    }
    for (const dr of world.drones) {
      const s = droneSprite(CAR_COLORS[world.cars[dr.owner].color].b, Math.floor(scene.time * 20) % 2), x = Math.round(dr.x - 6), y = Math.round(dr.y - 6);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 3, y + 22, 8, 4);
      ctx.drawImage(s, x, y);
    }
  }

  function drawZone(ctx, cam) {
    const z = world.zone, v = cam.view, a = cam.toWorld(v.x, v.y), b = cam.toWorld(v.x + v.w, v.y + v.h), s = 1 / cam.zoom;
    ctx.fillStyle = 'rgba(150,40,190,0.24)';
    ctx.beginPath(); ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.arc(z.cx, z.cy, Math.max(0.5, z.r), 0, TAU); ctx.fill('evenodd');
    pixRing(ctx, z.cx, z.cy, z.r, 2, '#d070f0', 2 * s);
    if (!z.shrinking && zoneTarget(z) > 0) pixRing(ctx, z.cx, z.cy, zoneTarget(z), 7, PAL.white, s);
  }

  /** Карта целиком без камеры — для миниатюр */
  scene.drawMap = ctx => {
    if (theme.under) theme.under(ctx, world, 0);
    ctx.drawImage(ground, 0, 0);
    if (theme.over) theme.over(ctx, world, 0);
    drawItems(ctx);
    ctx.drawImage(props, 0, 0);
  };

  function drawView(ctx, cam) {
    cam.apply(ctx);
    if (theme.under) theme.under(ctx, world, scene.time);
    ctx.drawImage(ground, 0, 0);
    if (theme.over) theme.over(ctx, world, scene.time);
    drawItems(ctx);
    ctx.drawImage(props, 0, 0);
    for (const c of world.cars) if (c.alive) drawCar(ctx, c);
    if (theme.objects) theme.objects(ctx, world, scene.time);
    for (const p of world.projectiles) drawProjectile(ctx, p);
    fx.draw(ctx);
    drawAir(ctx);
    drawZone(ctx, cam);
  }

  scene.draw = ctx => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const cam of views.list) cam.clip(ctx, () => drawView(ctx, cam));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    views.drawBorders(ctx);
  };
  return scene;
}
