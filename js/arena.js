'use strict';

const ARENA_W = 1280, ARENA_H = 720, WALL = 8;

const ZONE_PHASES = [
  { wait: 25, shrink: 12, to: 430, dps: 3 },
  { wait: 18, shrink: 10, to: 260, dps: 6 },
  { wait: 15, shrink: 10, to: 140, dps: 10 },
  { wait: 12, shrink: 10, to: 60, dps: 15 },
  { wait: 10, shrink: 15, to: 0, dps: 25 },
];

const CONTAINER_COLORS = [
  { base: '#8a3a2e', light: '#b85a40', dark: '#5a2420' },
  { base: '#2e5a8a', light: '#4a80b8', dark: '#1e3a5a' },
  { base: '#3e6b3a', light: '#5a8f4e', dark: '#264426' },
  { base: '#a8741a', light: '#d09a30', dark: '#6a4810' },
];

const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const GROUND = {
  asph: ['#2b2a36', '#2f2e3b', '#27262f'].map(hexRgb),
  sand: ['#4d4236', '#564a3c', '#443a30'].map(hexRgb),
};

// Размеры и вид препятствий; у всех коллизия — их прямоугольник
function randomBlock() {
  const r = Math.random(), flip = Math.random() < 0.5;
  const orient = (a, b) => (flip ? [b, a] : [a, b]);
  if (r < 0.25) { const [w, h] = orient(8 * randInt(7, 10), 24); return { w, h, kind: 'container', col: pick(CONTAINER_COLORS) }; }
  if (r < 0.42) { const [w, h] = orient(8 * randInt(6, 12), 8); return { w, h, kind: 'jersey' }; }
  if (r < 0.62) return { w: 8 * randInt(4, 8), h: 8 * randInt(4, 7), kind: 'building' };
  if (r < 0.85) return { w: 24, h: 24, kind: 'tree' };
  return { w: 16, h: 16, kind: 'tires' };
}

const Arena = {
  blocks: [], barrels: [], oils: [], crates: [],
  zone: null, ground: null, gctx: null, props: null, crateTimer: 0,

  generate(n) {
    this.blocks = []; this.barrels = []; this.oils = []; this.crates = [];
    this.crateTimer = 6;
    const cx = ARENA_W / 2, cy = ARENA_H / 2;

    const spawns = [];
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = off + i / n * TAU;
      spawns.push({ x: cx + Math.cos(a) * (ARENA_W / 2 - 90), y: cy + Math.sin(a) * (ARENA_H / 2 - 70), a: a + Math.PI });
    }

    for (let tries = 0; this.blocks.length < 24 && tries < 800; tries++) {
      const b = randomBlock();
      const { w, h } = b;
      const x = b.x = 8 * randInt(6, Math.floor((ARENA_W - w) / 8) - 6);
      const y = b.y = 8 * randInt(6, Math.floor((ARENA_H - h) / 8) - 6);
      if (spawns.some(s => this.rectDist(b, s.x, s.y) < 50)) continue;
      // зазор 32px, чтобы машина всегда проезжала между блоками
      if (this.blocks.some(o => x < o.x + o.w + 32 && x + w + 32 > o.x && y < o.y + o.h + 32 && y + h + 32 > o.y)) continue;
      this.blocks.push(b);
    }

    for (let tries = 0; this.barrels.length < 12 && tries < 500; tries++) {
      const x = rand(40, ARENA_W - 40), y = rand(40, ARENA_H - 40);
      if (!this.freeAt(x, y, 14) || spawns.some(s => dist2(s.x, s.y, x, y) < 60 * 60)) continue;
      this.barrels.push({ x, y, hp: 15, lit: false, fuse: 0, hit: 0, by: null });
    }

    for (let i = 0; i < 6; i++) {
      this.oils.push({ x: randInt(80, ARENA_W - 80), y: randInt(80, ARENA_H - 80), r: randInt(14, 26) });
    }

    const zx = cx + rand(-160, 160), zy = cy + rand(-90, 90);
    const r0 = Math.max(...[[0, 0], [ARENA_W, 0], [0, ARENA_H], [ARENA_W, ARENA_H]].map(([x, y]) => Math.hypot(x - zx, y - zy))) + 20;
    this.zone = { cx: zx, cy: zy, r: r0, fromR: r0, phase: 0, t: 0, shrinking: false, dps: ZONE_PHASES[0].dps };

    this.ground = this.makeGround();
    this.gctx = this.ground.getContext('2d');
    this.props = this.makeProps();
    for (let i = 0; i < 14; i++) this.spawnCrate(false);
    return spawns;
  },

  rectDist(b, x, y) {
    const px = clamp(x, b.x, b.x + b.w), py = clamp(y, b.y, b.y + b.h);
    return Math.hypot(x - px, y - py);
  },

  solidAt(x, y) {
    if (x < WALL || y < WALL || x >= ARENA_W - WALL || y >= ARENA_H - WALL) return true;
    for (const b of this.blocks) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return true;
    return false;
  },

  freeAt(x, y, m) {
    if (x < WALL + m || y < WALL + m || x > ARENA_W - WALL - m || y > ARENA_H - WALL - m) return false;
    if (this.blocks.some(b => this.rectDist(b, x, y) < m)) return false;
    if (this.barrels.some(b => dist2(x, y, b.x, b.y) < (m + 5) ** 2)) return false;
    return true;
  },

  barrelAt(x, y, r) {
    for (const b of this.barrels) if (!b.lit && dist2(x, y, b.x, b.y) < (5 + r) ** 2) return b;
    return null;
  },

  onOil(x, y) {
    return this.oils.some(o => dist2(x, y, o.x, o.y) < o.r * o.r);
  },

  segmentBlocked(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return true;
    }
    return false;
  },

  update(dt) {
    const z = this.zone, ph = ZONE_PHASES[z.phase];
    if (ph) {
      z.t += dt;
      if (!z.shrinking) {
        if (z.t >= ph.wait) { z.shrinking = true; z.t = 0; z.fromR = z.r; }
      } else {
        const k = Math.min(1, z.t / ph.shrink);
        z.r = z.fromR + (ph.to - z.fromR) * k;
        if (k >= 1) { z.phase++; z.t = 0; z.shrinking = false; }
      }
      z.dps = ph.dps;
    } else {
      z.dps = 30;
    }

    this.crateTimer -= dt;
    if (this.crateTimer <= 0) {
      this.crateTimer = 5;
      if (this.crates.length < 12 && z.r > 30) this.spawnCrate(true);
    }

    let boom = null;
    for (const b of this.barrels) {
      b.hit -= dt;
      if (b.lit) {
        b.fuse -= dt;
        if (b.fuse <= 0) { b.dead = true; (boom = boom || []).push(b); }
      }
    }
    if (boom) {
      this.barrels = this.barrels.filter(b => !b.dead);
      for (const b of boom) Weapons.explode(b.x, b.y, 46, 45, b.by);
    }
  },

  spawnCrate(inZone) {
    const z = this.zone;
    for (let i = 0; i < 50; i++) {
      let x, y;
      if (inZone) {
        const a = rand(0, TAU), r = Math.sqrt(Math.random()) * z.r * 0.85;
        x = z.cx + Math.cos(a) * r; y = z.cy + Math.sin(a) * r;
      } else {
        x = rand(30, ARENA_W - 30); y = rand(30, ARENA_H - 30);
      }
      if (!this.freeAt(x, y, 12) || this.crates.some(c => dist2(c.x, c.y, x, y) < 24 * 24)) continue;
      const r = Math.random();
      const kind = r < 0.68 ? 'weapon' : r < 0.8 ? 'repair' : r < 0.87 ? 'shield' : r < 0.94 ? 'nitro' : 'damage';
      this.addCrate(x, y, kind, kind === 'weapon' ? pick(LOOT_WEAPONS) : null, null);
      return;
    }
  },

  addCrate(x, y, kind, weapon, ammo) {
    this.crates.push({ x, y, kind, weapon, ammo });
  },

  checkPickup(c) {
    for (let i = 0; i < this.crates.length; i++) {
      const cr = this.crates[i];
      if (dist2(c.x, c.y, cr.x, cr.y) > (CAR_R + 5) ** 2) continue;
      this.crates.splice(i, 1);
      let label = '', color = PAL.white;
      switch (cr.kind) {
        case 'weapon':
          c.weapon = cr.weapon; c.ammo = cr.ammo || WEAPONS[cr.weapon].ammo; c.charge = 0; c.cd = 0;
          label = WEAPONS[cr.weapon].name; color = PAL.yellow; break;
        case 'repair': c.hp = Math.min(c.maxHp, c.hp + 50); c.burn = 0; label = '+50 HP'; color = PAL.green; break;
        case 'shield': c.shield = 5; label = 'SHIELD'; color = PAL.cyan; break;
        case 'nitro':  c.nitro = 1; label = 'NITRO'; color = PAL.orange; break;
        case 'damage': c.dmgBoost = 8; label = 'DAMAGE X2'; color = PAL.purple; break;
      }
      FX.text(c.x, c.y - 14, label, color);
      FX.sparks(cr.x, cr.y, color, 6);
      return;
    }
  },

  damageBarrel(b, dmg, by) {
    if (b.lit) return;
    b.hp -= dmg; b.by = by; b.hit = 0.06;
    if (b.hp <= 0) { b.lit = true; b.fuse = 0.12; }
  },

  skid(x, y) {
    this.gctx.fillStyle = 'rgba(10,8,16,0.3)';
    this.gctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  },

  scorch(x, y, r) {
    const g = this.gctx;
    g.fillStyle = 'rgba(12,10,16,0.45)';
    for (let i = 0; i < r * r * 1.5; i++) {
      const a = rand(0, TAU), d = r * Math.sqrt(Math.random()) * rand(0.6, 1.1);
      g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1);
    }
  },

  stampWreck(c) {
    const g = this.gctx;
    this.scorch(c.x, c.y, 12);
    g.save();
    g.translate(Math.round(c.x), Math.round(c.y));
    g.rotate(c.a);
    g.drawImage(carSprite(c.color, 'burnt'), -CAR_W / 2, -CAR_H / 2);
    g.restore();
  },

  makeGround() {
    const c = makeCanvas(ARENA_W, ARENA_H), g = c.getContext('2d');

    // Асфальт с зерном и пятна песка с рваным краем — попиксельно через ImageData, fillRect на миллион точек слишком медленный
    const img = g.createImageData(ARENA_W, ARENA_H), d = img.data;
    const sands = Array.from({ length: 7 }, () => ({ x: rand(0, ARENA_W), y: rand(0, ARENA_H), r: rand(50, 130) }));
    for (let y = 0; y < ARENA_H; y++) {
      for (let x = 0; x < ARENA_W; x++) {
        const n = Math.random();
        let col = GROUND.asph[n < 0.1 ? 1 : n < 0.2 ? 2 : 0];
        for (const s of sands) {
          const k = ((x - s.x) ** 2 + (y - s.y) ** 2) / (s.r * s.r);
          if (k < 1 && (k < 0.7 || Math.random() > (k - 0.7) / 0.3)) {
            col = GROUND.sand[n < 0.15 ? 1 : n < 0.3 ? 2 : 0];
            break;
          }
        }
        const i = (y * ARENA_W + x) * 4;
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    // заплатки на асфальте
    for (let i = 0; i < 16; i++) {
      const w = randInt(16, 44), h = randInt(10, 30), x = randInt(20, ARENA_W - 60), y = randInt(20, ARENA_H - 50);
      g.fillStyle = '#25242e'; g.fillRect(x, y, w, h);
      g.fillStyle = '#31303d'; g.fillRect(x + 1, y + 1, w - 2, h - 2);
    }
    // парковочная разметка вдоль стен
    g.fillStyle = '#4a4858';
    for (let x = 40; x < ARENA_W - 40; x += 22) {
      g.fillRect(x, WALL + 2, 1, 22);
      g.fillRect(x, ARENA_H - WALL - 24, 1, 22);
    }
    // центральный круг и пунктир
    pixRing(g, ARENA_W / 2, ARENA_H / 2, 80, 1, '#4a4858');
    pixRing(g, ARENA_W / 2, ARENA_H / 2, 81, 1, '#4a4858');
    pixRing(g, ARENA_W / 2, ARENA_H / 2, 20, 1, '#6e6234');
    g.fillStyle = '#6e6234';
    for (let x = 16; x < ARENA_W; x += 24) if (Math.abs(x + 6 - ARENA_W / 2) > 84) g.fillRect(x, ARENA_H / 2 - 1, 12, 2);
    for (let y = 16; y < ARENA_H; y += 24) if (Math.abs(y + 6 - ARENA_H / 2) > 84) g.fillRect(ARENA_W / 2 - 1, y, 2, 12);
    // люки
    for (let i = 0; i < 8; i++) {
      const x = randInt(40, ARENA_W - 40), y = randInt(40, ARENA_H - 40);
      pixDisk(g, x, y, 6, '#1d1c25');
      pixDisk(g, x, y, 5, '#3a3848');
      g.fillStyle = '#1d1c25';
      for (let k = -3; k <= 3; k += 2) g.fillRect(x - 3, y + k, 7, 1);
    }
    // старые следы шин
    g.fillStyle = 'rgba(10,8,16,0.25)';
    for (let i = 0; i < 12; i++) {
      let x = rand(60, ARENA_W - 60), y = rand(60, ARENA_H - 60), a = rand(0, TAU);
      const turn = rand(-0.04, 0.04);
      for (let s = randInt(40, 120); s > 0; s--) {
        g.fillRect(Math.round(x - Math.sin(a) * 5), Math.round(y + Math.cos(a) * 5), 1, 1);
        g.fillRect(Math.round(x + Math.sin(a) * 5), Math.round(y - Math.cos(a) * 5), 1, 1);
        x += Math.cos(a); y += Math.sin(a); a += turn;
      }
    }
    // пучки травы на песке
    for (const s of sands) {
      for (let i = 0; i < 10; i++) {
        const a = rand(0, TAU), r = rand(0, s.r * 0.8), x = Math.round(s.x + Math.cos(a) * r), y = Math.round(s.y + Math.sin(a) * r);
        g.fillStyle = '#3e6b34'; g.fillRect(x, y, 1, 2); g.fillRect(x + 2, y, 1, 2);
        g.fillStyle = '#5a8f4e'; g.fillRect(x + 1, y - 1, 1, 3);
      }
    }
    g.fillStyle = '#1d1c25';
    for (let i = 0; i < 40; i++) {
      let x = randInt(0, ARENA_W), y = randInt(0, ARENA_H);
      for (let s = randInt(8, 30); s > 0; s--) {
        g.fillRect(x, y, 1, 1);
        x += randInt(-1, 1); y += randInt(-1, 1);
      }
    }
    for (const o of this.oils) {
      for (let dy = -o.r; dy <= o.r; dy++) {
        for (let dx = -o.r; dx <= o.r; dx++) {
          if (dx * dx + dy * dy > o.r * o.r * rand(0.8, 1)) continue;
          g.fillStyle = Math.random() < 0.04 ? (Math.random() < 0.5 ? '#3e3a56' : '#2a5a6a') : '#121019';
          g.fillRect(o.x + dx, o.y + dy, 1, 1);
        }
      }
    }
    return c;
  },

  makeProps() {
    const c = makeCanvas(ARENA_W, ARENA_H), g = c.getContext('2d');
    // стены с диагональной «зеброй»
    const stripe = (x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          g.fillStyle = ((x + y) >> 2) & 1 ? '#c9a030' : PAL.ink;
          g.fillRect(x, y, 1, 1);
        }
      }
    };
    stripe(0, 0, ARENA_W, WALL);
    stripe(0, ARENA_H - WALL, ARENA_W, WALL);
    stripe(0, WALL, WALL, ARENA_H - 2 * WALL);
    stripe(ARENA_W - WALL, WALL, WALL, ARENA_H - 2 * WALL);

    for (const b of this.blocks) this.drawBlock(g, b);
    return c;
  },

  drawBlock(g, b) {
    const { x, y, w, h } = b;
    const box = (bx, by, bw, bh, base, light, dark) => {
      g.fillStyle = PAL.ink; g.fillRect(bx, by, bw, bh);
      g.fillStyle = base; g.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      g.fillStyle = light; g.fillRect(bx + 1, by + 1, bw - 2, 1); g.fillRect(bx + 1, by + 1, 1, bh - 2);
      g.fillStyle = dark; g.fillRect(bx + 1, by + bh - 2, bw - 2, 1); g.fillRect(bx + bw - 2, by + 1, 1, bh - 2);
    };

    if (b.kind === 'tree') {
      const cx = x + 12, cy = y + 12;
      pixDisk(g, cx + 3, cy + 3, 12, 'rgba(0,0,0,0.35)');
      pixDisk(g, cx, cy, 12, PAL.ink);
      for (let dy = -11; dy <= 11; dy++) {
        for (let dx = -11; dx <= 11; dx++) {
          if (dx * dx + dy * dy > 121) continue;
          // свет сверху-слева: чем ближе к углу, тем светлее, с шумом под пиксель-арт
          const lt = (-dx - dy) / 22 + rand(-0.25, 0.25);
          g.fillStyle = lt > 0.35 ? '#7ac25a' : lt > 0 ? '#4f9a44' : lt > -0.35 ? '#3a7a38' : '#2a5a2e';
          g.fillRect(cx + dx, cy + dy, 1, 1);
        }
      }
      return;
    }

    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x + 3, y + 3, w, h);

    if (b.kind === 'tires') {
      for (const [ox, oy] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
        pixDisk(g, x + ox + 4, y + oy + 4, 4, PAL.ink);
        pixDisk(g, x + ox + 4, y + oy + 4, 3, '#3a3646');
        pixDisk(g, x + ox + 4, y + oy + 4, 1, PAL.ink);
        g.fillStyle = '#5e5a70'; g.fillRect(x + ox + 2, y + oy + 2, 1, 1);
      }
      return;
    }

    if (b.kind === 'jersey') {
      // бетонный отбойник с красно-белыми секциями
      box(x, y, w, h, '#b8b4a8', '#e8e4d8', '#7a7668');
      const horiz = w >= h;
      g.fillStyle = PAL.red;
      for (let i = 4; i < (horiz ? w : h) - 4; i += 16) {
        if (horiz) g.fillRect(x + i, y + 2, 8, h - 4); else g.fillRect(x + 2, y + i, w - 4, 8);
      }
      return;
    }

    if (b.kind === 'container') {
      const st = b.col, horiz = w >= h;
      box(x, y, w, h, st.base, st.light, st.dark);
      g.fillStyle = st.dark;
      if (horiz) for (let i = x + 3; i < x + w - 6; i += 3) g.fillRect(i, y + 2, 1, h - 4);
      else for (let i = y + 3; i < y + h - 6; i += 3) g.fillRect(x + 2, i, w - 4, 1);
      // торец с дверями и запорами
      g.fillStyle = PAL.ink;
      if (horiz) {
        g.fillRect(x + w - 6, y + 1, 1, h - 2);
        g.fillStyle = PAL.silver; g.fillRect(x + w - 4, y + 4, 1, h - 8); g.fillRect(x + w - 3, y + 4, 1, h - 8);
      } else {
        g.fillRect(x + 1, y + h - 6, w - 2, 1);
        g.fillStyle = PAL.silver; g.fillRect(x + 4, y + h - 4, w - 8, 1); g.fillRect(x + 4, y + h - 3, w - 8, 1);
      }
      return;
    }

    // здание: крыша с парапетом, кондиционерами и пятнами
    box(x, y, w, h, '#4e4a60', '#8a86a0', '#3e3a50');
    g.fillStyle = '#6b6680';
    g.fillRect(x + 1, y + 1, w - 2, 2); g.fillRect(x + 1, y + 1, 2, h - 2);
    g.fillRect(x + 1, y + h - 3, w - 2, 2); g.fillRect(x + w - 3, y + 1, 2, h - 2);
    g.fillStyle = '#46425a';
    for (let i = 0; i < w * h / 40; i++) g.fillRect(x + randInt(4, w - 5), y + randInt(4, h - 5), 1, 1);
    for (let i = 0; i < Math.floor(w * h / 500) + 1; i++) {
      const ax = x + randInt(5, w - 14), ay = y + randInt(5, h - 12);
      g.fillStyle = PAL.ink; g.fillRect(ax, ay, 9, 7);
      g.fillStyle = '#a8a5b8'; g.fillRect(ax + 1, ay + 1, 7, 5);
      pixDisk(g, ax + 4, ay + 3, 2, '#5e5a70');
      g.fillStyle = PAL.ink; g.fillRect(ax + 4, ay + 3, 1, 1);
    }
  },

  drawObjects(ctx) {
    for (const cr of this.crates) {
      const x = Math.round(cr.x) - 5, y = Math.round(cr.y) - 5;
      const bob = (G.time * 2 + cr.x * 0.01) % 2 < 1 ? 0 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 1, y + 2, 11, 11);
      ctx.drawImage(crateSprite(cr.kind), x, y - bob);
    }
    for (const b of this.barrels) {
      const x = Math.round(b.x) - 4, y = Math.round(b.y) - 4;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 1, y + 2, 9, 8);
      const white = b.hit > 0 || (b.lit && Math.floor(G.time * 20) % 2 === 0);
      ctx.drawImage(barrelSprite(white), x, y);
    }
  },

  drawZone(ctx) {
    const z = this.zone;
    const tl = Cam.screenToWorld(0, 0), br = Cam.screenToWorld(VIEW_W, VIEW_H);
    ctx.fillStyle = 'rgba(150,40,190,0.22)';
    ctx.beginPath();
    ctx.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.arc(z.cx, z.cy, Math.max(0.5, z.r), 0, TAU);
    ctx.fill('evenodd');
    const s = 1 / Cam.zoom;
    pixRing(ctx, z.cx, z.cy, z.r, 2, '#d070f0', s);
    const ph = ZONE_PHASES[z.phase];
    if (ph && !z.shrinking) pixRing(ctx, z.cx, z.cy, ph.to, 6, PAL.white, s);
  },
};
