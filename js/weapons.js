'use strict';

const WEAPONS = {
  mg:       { name: 'MG',       cd: 0.12,  ammo: Infinity, range: 330 },
  shotgun:  { name: 'SHOTGUN',  cd: 0.75,  ammo: 8,  range: 130 },
  rocket:   { name: 'ROCKETS',  cd: 0.9,   ammo: 5,  range: 380 },
  homing:   { name: 'HOMING',   cd: 0.4,   ammo: 3,  range: 400 },
  flame:    { name: 'FLAMER',   cd: 0.045, ammo: 90, range: 60 },
  mines:    { name: 'MINES',    cd: 0.5,   ammo: 4,  range: 0 },
  ricochet: { name: 'RICOCHET', cd: 0.35,  ammo: 12, range: 330 },
  rail:     { name: 'RAILGUN',  cd: 1.0,   ammo: 3,  range: 600, charge: 0.7 },
};
const LOOT_WEAPONS = Object.keys(WEAPONS).filter(k => k !== 'mg');

const Weapons = {
  list: [],

  fire(c) {
    const a = c.turret, dm = c.dmgBoost > 0 ? 2 : 1;
    const mx = c.x + Math.cos(a) * 10, my = c.y + Math.sin(a) * 10;
    switch (c.weapon) {
      case 'mg':
        this.bullet(c, mx, my, a + rand(-0.05, 0.05), 430, 3 * dm, 0.8, 0, PAL.yellow);
        FX.muzzle(mx, my, a);
        break;
      case 'shotgun':
        for (let i = 0; i < 6; i++) this.bullet(c, mx, my, a + rand(-0.28, 0.28), rand(330, 430), 7 * dm, 0.32, 0, PAL.orange);
        FX.muzzle(mx, my, a);
        c.vx -= Math.cos(a) * 35; c.vy -= Math.sin(a) * 35;
        Cam.addShake(2, c.x, c.y);
        break;
      case 'rocket':
      case 'homing': {
        const homing = c.weapon === 'homing';
        this.list.push({ k: 'r', x: mx, y: my, a, speed: 140, max: homing ? 230 : 300, owner: c, dmg: (homing ? 22 : 32) * dm, life: 2.6, age: 0, homing, target: null });
        FX.muzzle(mx, my, a);
        break;
      }
      case 'flame': {
        const s = rand(175, 215), fa = a + rand(-0.2, 0.2);
        this.list.push({ k: 'f', x: mx, y: my, vx: Math.cos(fa) * s + c.vx * 0.6, vy: Math.sin(fa) * s + c.vy * 0.6, owner: c, dmg: 1.3 * dm, life: 0.38, max: 0.38 });
        break;
      }
      case 'mines': {
        let bx = c.x - Math.cos(c.a) * 15, by = c.y - Math.sin(c.a) * 15;
        if (Arena.solidAt(bx, by)) { bx = c.x; by = c.y; }
        this.list.push({ k: 'm', x: bx, y: by, vx: c.vx * 0.3, vy: c.vy * 0.3, owner: c, dmg: 45 * dm, arm: 0.7, life: 45, trigger: -1 });
        break;
      }
      case 'ricochet':
        this.bullet(c, mx, my, a, 330, 14 * dm, 2.4, 3, PAL.cyan);
        FX.muzzle(mx, my, a);
        break;
      case 'rail':
        this.rail(c, a, dm);
        break;
    }
    c.cd = WEAPONS[c.weapon].cd;
    if (c.weapon !== 'mg' && --c.ammo <= 0) { c.weapon = 'mg'; c.ammo = Infinity; }
  },

  bullet(c, x, y, a, s, dmg, life, bounces, color) {
    this.list.push({ k: 'b', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, owner: c, dmg, life, bounces, bounced: false, color });
  },

  rail(c, a, dm) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const x0 = c.x + ca * 9, y0 = c.y + sa * 9;
    let x = x0, y = y0;
    const hit = new Set([c]);
    for (let d = 0; d < 600; d += 3) {
      x = x0 + ca * d; y = y0 + sa * d;
      if (Arena.solidAt(x, y)) break;
      const b = Arena.barrelAt(x, y, 1);
      if (b) Arena.damageBarrel(b, 999, c);
      for (const o of G.cars) {
        if (!o.alive || hit.has(o) || dist2(x, y, o.x, o.y) > (CAR_R + 2) ** 2) continue;
        hit.add(o);
        Car.damage(o, 55 * dm, c);
        o.vx += ca * 120; o.vy += sa * 120;
        FX.sparks(x, y, PAL.cyan, 8);
      }
    }
    FX.beam(x0, y0, x, y, PAL.cyan);
    FX.sparks(x, y, '#ffffff', 6);
    Cam.addShake(3, c.x, c.y);
    c.vx -= ca * 60; c.vy -= sa * 60;
  },

  carAt(x, y, r, except) {
    for (const c of G.cars) if (c.alive && c !== except && dist2(x, y, c.x, c.y) < (CAR_R + r) ** 2) return c;
    return null;
  },

  nearestEnemy(x, y, owner, range, dir) {
    let best = null, bd = range * range;
    for (const c of G.cars) {
      if (!c.alive || c === owner) continue;
      const d = dist2(x, y, c.x, c.y);
      if (d < bd && Math.abs(angDiff(Math.atan2(c.y - y, c.x - x), dir)) < 1.2) { bd = d; best = c; }
    }
    return best;
  },

  explode(x, y, r, dmg, owner) {
    FX.explosion(x, y, r);
    Arena.scorch(x, y, r * 0.5);
    Cam.addShake(r / 5, x, y);
    for (const c of G.cars) {
      if (!c.alive) continue;
      const d = Math.sqrt(dist2(x, y, c.x, c.y));
      if (d > r + CAR_R) continue;
      const f = 1 - clamp(d / (r + CAR_R), 0, 1) * 0.6;
      Car.damage(c, dmg * f, owner);
      c.vx += (c.x - x) / (d || 1) * 220 * f;
      c.vy += (c.y - y) / (d || 1) * 220 * f;
    }
    for (const b of Arena.barrels) if (!b.lit && dist2(x, y, b.x, b.y) < (r + 5) ** 2) Arena.damageBarrel(b, 999, owner);
    for (const p of this.list) if (p.k === 'm' && p.trigger < 0 && dist2(x, y, p.x, p.y) < r * r) p.trigger = 0.12;
  },

  update(dt) {
    const L = this.list;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      if (this.step(p, dt)) L[j++] = p;
    }
    L.length = j;
  },

  step(p, dt) {
    switch (p.k) {
      case 'b': {
        p.life -= dt;
        if (p.life <= 0) return false;
        const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        if (Arena.solidAt(nx, ny)) {
          FX.sparks(p.x, p.y, p.color, 3);
          if (p.bounces <= 0) return false;
          p.bounces--; p.bounced = true;
          const hx = Arena.solidAt(nx, p.y), hy = Arena.solidAt(p.x, ny);
          if (hx) p.vx = -p.vx;
          if (hy) p.vy = -p.vy;
          if (!hx && !hy) { p.vx = -p.vx; p.vy = -p.vy; }
          return true;
        }
        p.x = nx; p.y = ny;
        const b = Arena.barrelAt(p.x, p.y, 1);
        if (b) { Arena.damageBarrel(b, p.dmg, p.owner); FX.sparks(p.x, p.y, p.color, 3); return false; }
        // после рикошета снаряд может задеть и своего
        const c = this.carAt(p.x, p.y, 1, p.bounced ? null : p.owner);
        if (c) {
          Car.damage(c, p.dmg, p.owner);
          c.vx += p.vx * 0.015; c.vy += p.vy * 0.015;
          FX.sparks(p.x, p.y, '#ffffff', 3);
          return false;
        }
        return true;
      }
      case 'r': {
        p.life -= dt; p.age += dt;
        if (p.homing) {
          if (!p.target || !p.target.alive) p.target = this.nearestEnemy(p.x, p.y, p.owner, 420, p.a);
          if (p.target) p.a += clamp(angDiff(Math.atan2(p.target.y - p.y, p.target.x - p.x), p.a), -3.4 * dt, 3.4 * dt);
        }
        p.speed = Math.min(p.max, p.speed + 400 * dt);
        p.x += Math.cos(p.a) * p.speed * dt;
        p.y += Math.sin(p.a) * p.speed * dt;
        if (Math.random() < 0.7) {
          FX.spawn(p.x - Math.cos(p.a) * 3, p.y - Math.sin(p.a) * 3, 1, { spd: [0, 10], life: [0.3, 0.6], colors: [PAL.yellow, PAL.grey, PAL.slate], size: [1, 2], drag: 2 });
        }
        const hit = p.life <= 0 || Arena.solidAt(p.x, p.y) || Arena.barrelAt(p.x, p.y, 2) ||
          this.carAt(p.x, p.y, 2, p.age < 0.3 ? p.owner : null);
        if (hit) { this.explode(p.x, p.y, 34, p.dmg, p.owner); return false; }
        return true;
      }
      case 'f': {
        p.life -= dt;
        if (p.life <= 0) return false;
        const k = Math.exp(-2.5 * dt);
        p.vx *= k; p.vy *= k;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (Arena.solidAt(p.x, p.y)) return false;
        const b = Arena.barrelAt(p.x, p.y, 2);
        if (b) { Arena.damageBarrel(b, 2, p.owner); return false; }
        const c = this.carAt(p.x, p.y, 2, p.owner);
        if (c) {
          Car.damage(c, p.dmg, p.owner);
          if (c.shield <= 0) { c.burn = Math.max(c.burn, 2); c.burnBy = p.owner; }
          return false;
        }
        return true;
      }
      case 'm': {
        p.life -= dt; p.arm -= dt;
        const k = Math.exp(-4 * dt);
        p.vx *= k; p.vy *= k;
        const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        if (Arena.solidAt(nx, ny)) { p.vx = 0; p.vy = 0; } else { p.x = nx; p.y = ny; }
        if (p.trigger < 0 && p.arm <= 0 && this.carAt(p.x, p.y, 3, null)) p.trigger = 0.15;
        if (p.trigger < 0 && p.life <= 0) p.trigger = 0;
        if (p.trigger >= 0) {
          p.trigger -= dt;
          if (p.trigger <= 0) { this.explode(p.x, p.y, 40, p.dmg, p.owner); return false; }
        }
        return true;
      }
    }
    return false;
  },

  drawMines(ctx) {
    for (const p of this.list) {
      if (p.k !== 'm') continue;
      const x = Math.round(p.x), y = Math.round(p.y);
      ctx.drawImage(mineSprite(), x - 3, y - 3);
      const blink = Math.floor(G.time * (p.arm <= 0 ? 6 : 2)) % 2 === 0;
      ctx.fillStyle = p.trigger >= 0 || blink ? PAL.red : PAL.darkRed;
      ctx.fillRect(x, y, 1, 1);
    }
  },

  draw(ctx) {
    for (const p of this.list) {
      switch (p.k) {
        case 'b': {
          const sp = Math.hypot(p.vx, p.vy) || 1;
          pixLine(ctx, p.x - p.vx / sp * 3, p.y - p.vy / sp * 3, p.x, p.y, p.color === PAL.yellow ? '#a8741a' : p.color);
          ctx.fillStyle = p.color === PAL.cyan ? '#ffffff' : p.color;
          const s = p.color === PAL.cyan ? 2 : 1;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
          break;
        }
        case 'r': {
          const ca = Math.cos(p.a), sa = Math.sin(p.a);
          pixLine(ctx, p.x - ca * 4, p.y - sa * 4, p.x, p.y, '#cfcbdb');
          ctx.fillStyle = p.homing ? PAL.orange : PAL.red;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          ctx.fillStyle = Math.random() < 0.5 ? PAL.yellow : '#ffffff';
          ctx.fillRect(Math.round(p.x - ca * 5), Math.round(p.y - sa * 5), 1, 1);
          break;
        }
        case 'f': {
          const k = p.life / p.max;
          ctx.fillStyle = k > 0.7 ? '#fff6c0' : k > 0.45 ? PAL.yellow : k > 0.2 ? PAL.orange : PAL.red;
          const s = k > 0.6 ? 2 : 3;
          ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
          break;
        }
      }
    }
  },
};
