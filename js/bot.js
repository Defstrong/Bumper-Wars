'use strict';

const PROJ_SPEED = { mg: 430, shotgun: 380, rocket: 260, homing: 230, flame: 170, ricochet: 330, rail: 1e9, mines: 1 };
const PREF_DIST = { mg: 150, shotgun: 55, rocket: 190, homing: 210, flame: 40, mines: 0, ricochet: 160, rail: 260 };

const Bot = {
  controls(c, dt) {
    const ai = c.ai;
    const ctl = { throttle: 0, steer: 0, aimAngle: null, aimDelta: 0, fire: false, nitro: false };
    ai.think -= dt;
    if (ai.think <= 0) {
      ai.think = rand(0.2, 0.35);
      this.think(c);
    }

    if (ai.reverseT > 0) {
      ai.reverseT -= dt;
      ctl.throttle = -1;
      ctl.steer = ai.revSteer;
    } else {
      const diff = angDiff(Math.atan2(ai.gy - c.y, ai.gx - c.x), c.a) + this.avoid(c);
      const dGoal = Math.hypot(ai.gx - c.x, ai.gy - c.y);
      ctl.steer = clamp(diff * 2.5, -1, 1);
      ctl.throttle = Math.abs(diff) > 1.6 ? 0.4 : 1;
      if (dGoal < 25 && ai.mode !== 'attack') ctl.throttle = 0.3;
      // застрял — сдаём назад с поворотом
      if (Math.hypot(c.vx, c.vy) < 12 && ctl.throttle > 0) {
        ai.stuckT += dt;
        if (ai.stuckT > 0.7) { ai.reverseT = 0.6; ai.revSteer = Math.random() < 0.5 ? -1 : 1; ai.stuckT = 0; }
      } else {
        ai.stuckT = 0;
      }
      ctl.nitro = (ai.mode === 'zone' && dGoal > 150) || (ai.mode === 'attack' && PREF_DIST[c.weapon] < 60 && dGoal > 80);
    }

    const e = ai.enemy;
    if (e && e.alive) {
      const d = Math.hypot(e.x - c.x, e.y - c.y);
      const t = d / PROJ_SPEED[c.weapon];
      ctl.aimAngle = Math.atan2(e.y + e.vy * t - c.y, e.x + e.vx * t - c.x) + ai.aimErr;
      if (c.weapon === 'mines') {
        ctl.fire = d < 110 && (e.x - c.x) * Math.cos(c.a) + (e.y - c.y) * Math.sin(c.a) < 0;
      } else {
        ctl.fire = Math.abs(angDiff(ctl.aimAngle, c.turret)) < 0.2 && d < WEAPONS[c.weapon].range;
      }
    } else {
      ctl.aimAngle = c.a;
    }
    return ctl;
  },

  think(c) {
    const ai = c.ai, z = Arena.zone;
    let best = null, bd = 300 * 300;
    for (const o of G.cars) {
      if (o === c || !o.alive) continue;
      const d = dist2(c.x, c.y, o.x, o.y);
      if (d < bd && !Arena.segmentBlocked(c.x, c.y, o.x, o.y)) { bd = d; best = o; }
    }
    ai.enemy = best;
    ai.aimErr = rand(-0.12, 0.12);

    if (Math.hypot(c.x - z.cx, c.y - z.cy) > z.r - 40) {
      ai.mode = 'zone'; ai.gx = z.cx; ai.gy = z.cy;
      return;
    }

    if (best) {
      ai.mode = 'attack';
      const pref = PREF_DIST[c.weapon];
      const ang = Math.atan2(c.y - best.y, c.x - best.x) + ai.orbit * 0.7;
      ai.gx = clamp(best.x + Math.cos(ang) * pref, 40, ARENA_W - 40);
      ai.gy = clamp(best.y + Math.sin(ang) * pref, 40, ARENA_H - 40);
      return;
    }

    let want = null;
    if (c.hp < 50) want = this.nearestCrate(c, k => k === 'repair', 500);
    if (!want && c.weapon === 'mg') want = this.nearestCrate(c, k => k === 'weapon', 600);
    if (!want) want = this.nearestCrate(c, () => true, 250);
    if (want) {
      ai.mode = 'loot'; ai.gx = want.x; ai.gy = want.y;
      return;
    }

    if (ai.mode !== 'wander' || dist2(c.x, c.y, ai.gx, ai.gy) < 40 * 40 || Math.random() < 0.03) {
      ai.mode = 'wander';
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * Math.min(z.r * 0.7, 400);
      ai.gx = clamp(z.cx + Math.cos(a) * r, 40, ARENA_W - 40);
      ai.gy = clamp(z.cy + Math.sin(a) * r, 40, ARENA_H - 40);
    }
  },

  nearestCrate(c, ok, range) {
    const z = Arena.zone;
    let best = null, bd = range * range;
    for (const cr of Arena.crates) {
      if (!ok(cr.kind) || dist2(cr.x, cr.y, z.cx, z.cy) > z.r * z.r) continue;
      const d = dist2(c.x, c.y, cr.x, cr.y);
      if (d < bd) { bd = d; best = cr; }
    }
    return best;
  },

  // Три луча вперёд: объезжаем блоки и бочки без поиска пути
  avoid(c) {
    const look = 26 + Math.hypot(c.vx, c.vy) * 0.15;
    const probe = off => {
      const a = c.a + off, x = c.x + Math.cos(a) * look, y = c.y + Math.sin(a) * look;
      return Arena.solidAt(x, y) || !!Arena.barrelAt(x, y, 6);
    };
    const f = probe(0), l = probe(-0.5), r = probe(0.5);
    if (l && !r) return 1.2;
    if (r && !l) return -1.2;
    if (f || (l && r)) return c.ai.avoidDir * 1.5;
    return 0;
  },
};
