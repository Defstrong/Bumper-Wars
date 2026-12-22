'use strict';

const CAR_R = 9;
const ACCEL = 280, REVERSE = 170, BRAKE = 420, NITRO = 320, DRAG = 1.7, TURN = 3.3;

const Car = {
  create(slot, s, x, y, a) {
    return {
      slot, name: s.name, human: s.human, pi: s.pi, color: s.color,
      x, y, vx: 0, vy: 0, a, turret: a,
      hp: 150, maxHp: 150, alive: true,
      weapon: 'mg', ammo: Infinity, cd: 0, charge: 0,
      nitro: 1, burn: 0, burnBy: null, shield: 0, dmgBoost: 0, flash: 0,
      manualAimT: 0, aimMode: 'mouse', kills: 0, lastHitBy: null, lastHitT: -99,
      ai: {
        think: 0, mode: 'wander', gx: x, gy: y, enemy: null, aimErr: 0,
        stuckT: 0, reverseT: 0, revSteer: 1,
        orbit: Math.random() < 0.5 ? -1 : 1, avoidDir: Math.random() < 0.5 ? -1 : 1,
      },
    };
  },

  update(c, ctl, dt) {
    c.cd -= dt; c.flash -= dt; c.shield -= dt; c.dmgBoost -= dt; c.manualAimT -= dt;
    if (c.burn > 0) {
      c.burn -= dt;
      if (Math.random() < 0.5) FX.fire(c.x + rand(-4, 4), c.y + rand(-3, 3));
      this.damage(c, 5 * dt, c.burnBy, true);
    }
    const z = Arena.zone;
    if (dist2(c.x, c.y, z.cx, z.cy) > z.r * z.r) this.damage(c, z.dps * dt, null, true);
    if (!c.alive) return;

    // Аркадная физика: скорость раскладываем на продольную и боковую,
    // боковая гасится сцеплением — отсюда занос (на масле сцепление почти нулевое)
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    let fwd = c.vx * ca + c.vy * sa, lat = -c.vx * sa + c.vy * ca;
    const nitroOn = ctl.nitro && c.nitro > 0 && ctl.throttle >= 0;
    let acc = 0;
    if (ctl.throttle > 0) acc = ctl.throttle * ACCEL;
    else if (ctl.throttle < 0) acc = ctl.throttle * (fwd > 20 ? BRAKE : REVERSE);
    if (nitroOn) {
      acc += NITRO;
      c.nitro = Math.max(0, c.nitro - 0.45 * dt);
      FX.spawn(c.x - ca * 9, c.y - sa * 9, 1, { dir: c.a + Math.PI, spread: 0.3, spd: [30, 70], life: [0.1, 0.25], colors: ['#ffffff', PAL.cyan, PAL.blue], size: [1, 2] });
    } else {
      c.nitro = Math.min(1, c.nitro + 0.05 * dt);
    }
    fwd = (fwd + acc * dt) * Math.exp(-DRAG * dt);
    const oil = Arena.onOil(c.x, c.y);
    lat *= Math.exp(-(oil ? 1.2 : nitroOn ? 5 : 9) * dt);
    c.a += ctl.steer * TURN * clamp(fwd / 50, -1, 1) * dt;
    c.vx = fwd * ca - lat * sa;
    c.vy = fwd * sa + lat * ca;

    if (Math.abs(lat) > 40 || (oil && Math.abs(fwd) > 60)) {
      const rx = c.x - ca * 6, ry = c.y - sa * 6;
      Arena.skid(rx - sa * 5, ry + ca * 5);
      Arena.skid(rx + sa * 5, ry - ca * 5);
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;
    this.collideWorld(c);

    if (ctl.aimAngle !== null) c.turret += clamp(angDiff(ctl.aimAngle, c.turret), -12 * dt, 12 * dt);
    c.turret += ctl.aimDelta * 3.5 * dt;

    if (c.charge > 0) {
      c.charge -= dt;
      if (c.charge <= 0) { c.charge = 0; if (c.weapon === 'rail') Weapons.fire(c); }
    } else if (ctl.fire && c.cd <= 0) {
      if (c.weapon === 'rail') c.charge = WEAPONS.rail.charge;
      else Weapons.fire(c);
    }

    Arena.checkPickup(c);
    if (c.hp < 35 && Math.random() < dt * 8) FX.smoke(c.x, c.y);
  },

  damage(c, dmg, by, silent = false) {
    if (!c.alive || dmg <= 0) return;
    if (c.shield > 0) {
      if (!silent) FX.sparks(c.x, c.y, PAL.cyan, 2);
      return;
    }
    c.hp -= dmg;
    if (!silent) c.flash = 0.08;
    let killer = by && by !== c ? by : null;
    if (killer) { c.lastHitBy = killer; c.lastHitT = G.time; }
    if (c.hp > 0) return;
    // смерть в зоне/об стену засчитывается последнему, кто попал
    if (!killer && c.lastHitBy && G.time - c.lastHitT < 6) killer = c.lastHitBy;
    this.kill(c, killer);
  },

  kill(c, killer) {
    c.alive = false; c.hp = 0; c.charge = 0; c.burn = 0;
    Arena.stampWreck(c);
    if (c.weapon !== 'mg' && c.ammo > 0) Arena.addCrate(c.x, c.y, 'weapon', c.weapon, c.ammo);
    if (killer) killer.kills++;
    G.feed.unshift({ k: killer, v: c, t: 4 });
    if (G.feed.length > 5) G.feed.length = 5;
    Weapons.explode(c.x, c.y, 30, 12, killer);
  },

  collideWorld(c) {
    const R = CAR_R, lo = WALL + R, hx = ARENA_W - WALL - R, hy = ARENA_H - WALL - R;
    if (c.x < lo) this.bump(c, 1, 0, lo - c.x);
    else if (c.x > hx) this.bump(c, -1, 0, c.x - hx);
    if (c.y < lo) this.bump(c, 0, 1, lo - c.y);
    else if (c.y > hy) this.bump(c, 0, -1, c.y - hy);

    for (const b of Arena.blocks) {
      const px = clamp(c.x, b.x, b.x + b.w), py = clamp(c.y, b.y, b.y + b.h);
      const dx = c.x - px, dy = c.y - py, d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2);
      if (d < 0.001) {
        // центр оказался внутри блока — выталкиваем через ближайшую сторону
        const l = c.x - b.x, r = b.x + b.w - c.x, t = c.y - b.y, bt = b.y + b.h - c.y;
        const m = Math.min(l, r, t, bt);
        if (m === l) this.bump(c, -1, 0, l + R);
        else if (m === r) this.bump(c, 1, 0, r + R);
        else if (m === t) this.bump(c, 0, -1, t + R);
        else this.bump(c, 0, 1, bt + R);
      } else {
        this.bump(c, dx / d, dy / d, R - d);
      }
    }

    for (const b of Arena.barrels) {
      const m = R + 4, d2 = dist2(c.x, c.y, b.x, b.y);
      if (d2 >= m * m) continue;
      const d = Math.sqrt(d2) || 1, nx = (c.x - b.x) / d, ny = (c.y - b.y) / d;
      if (-(c.vx * nx + c.vy * ny) > 80) Arena.damageBarrel(b, 999, c);
      this.bump(c, nx, ny, m - d, true);
    }
  },

  bump(c, nx, ny, pen, soft = false) {
    c.x += nx * pen; c.y += ny * pen;
    const vn = c.vx * nx + c.vy * ny;
    if (vn >= 0) return;
    c.vx -= 1.3 * vn * nx;
    c.vy -= 1.3 * vn * ny;
    if (!soft && -vn > 130) {
      this.damage(c, (-vn - 130) * 0.06, null);
      FX.sparks(c.x - nx * CAR_R, c.y - ny * CAR_R, PAL.yellow, 5);
      Cam.addShake(1.5, c.x, c.y);
    }
  },

  collideCars(cars) {
    const D = CAR_R * 2;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (!b.alive || !a.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= D * D) continue;
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, pen = (D - d) / 2;
        a.x -= nx * pen; a.y -= ny * pen;
        b.x += nx * pen; b.y += ny * pen;
        const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, rel = va - vb;
        if (rel <= 0) continue;
        const imp = rel * 0.7;
        a.vx -= nx * imp; a.vy -= ny * imp;
        b.vx += nx * imp; b.vy += ny * imp;
        if (rel > 90) {
          // урон получает тот, в кого врезались: считаем по скорости каждого навстречу другому
          this.damage(b, Math.max(0, va) * 0.09, a);
          this.damage(a, Math.max(0, -vb) * 0.09, b);
          FX.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, PAL.yellow, 6);
          Cam.addShake(2, a.x, a.y);
        }
      }
    }
  },

  draw(ctx, c) {
    const x = Math.round(c.x), y = Math.round(c.y);
    ctx.save();
    ctx.translate(x + 1, y + 2);
    ctx.rotate(c.a);
    ctx.drawImage(carSprite(c.color, 'shadow'), -CAR_W / 2, -CAR_H / 2);
    ctx.restore();
    this.drawSprite(ctx, x, y, c.a, c.turret, c.color, c.weapon, 1, c.flash > 0 ? 'flash' : 'n');
    if (c.shield > 0 && (c.shield > 1.5 || Math.floor(G.time * 10) % 2)) pixRing(ctx, x, y, 13, 2, PAL.cyan);
    if (c.charge > 0) {
      const ca = Math.cos(c.turret), sa = Math.sin(c.turret);
      ctx.fillStyle = Math.floor(G.time * 20) % 2 ? PAL.cyan : '#ffffff';
      for (let d = 10; d < 600; d += 5) {
        const px = c.x + ca * d, py = c.y + sa * d;
        if (Arena.solidAt(px, py)) break;
        ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
    }
  },

  drawSprite(ctx, x, y, a, ta, color, weapon, s = 1, variant = 'n') {
    ctx.save();
    ctx.translate(x, y);
    if (s !== 1) ctx.scale(s, s);
    ctx.rotate(a);
    ctx.drawImage(carSprite(color, variant), -CAR_W / 2, -CAR_H / 2);
    ctx.rotate(ta - a);
    ctx.drawImage(turretSprite(weapon), -2, -2);
    ctx.restore();
  },
};
