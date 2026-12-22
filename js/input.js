'use strict';

const Input = {
  keys: new Set(),
  pressed: new Set(),
  mouse: { x: VIEW_W / 2, y: VIEW_H / 2, down: false },
  pads: [],
  padPrev: [],
  padPressed: [],

  attach(canvas) {
    const PREVENT = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Tab', 'Quote'];
    window.addEventListener('keydown', e => {
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (PREVENT.includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

    window.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width * VIEW_W;
      this.mouse.y = (e.clientY - r.top) / r.height * VIEW_H;
    });
    canvas.addEventListener('mousedown', e => { if (e.button === 0) this.mouse.down = true; });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  },

  pollPads() {
    const raw = navigator.getGamepads ? navigator.getGamepads() : [];
    const list = [];
    for (const p of raw) if (p && p.connected) list.push(p);
    this.pads = list;
    this.padPressed = list.map((p, i) => {
      const prev = this.padPrev[i] || [];
      return p.buttons.map((b, j) => b.pressed && !prev[j]);
    });
    this.padPrev = list.map(p => p.buttons.map(b => b.pressed));
  },

  hit(...codes) { return codes.some(c => this.pressed.has(c)); },
  padHit(btn) { return this.padPressed.some(a => a[btn]); },
  endFrame() { this.pressed.clear(); },
};

// Геймпадов хватает на всех — каждому свой, начиная с P1.
// Иначе P1 остаётся на клавиатуре+мыши, а геймпады раздаются с P2.
function padFor(pi) {
  const idx = Input.pads.length >= G.settings.humans ? pi : pi - 1;
  return idx >= 0 ? Input.pads[idx] || null : null;
}

function autoAim(c) {
  let best = null, bd = 260 * 260;
  for (const o of G.cars) {
    if (o === c || !o.alive) continue;
    const d = dist2(c.x, c.y, o.x, o.y);
    if (d >= bd) continue;
    const a = Math.atan2(o.y - c.y, o.x - c.x);
    if (Math.abs(angDiff(a, c.a)) < 1.3 && !Arena.segmentBlocked(c.x, c.y, o.x, o.y)) { bd = d; best = a; }
  }
  return best === null ? c.a : best;
}

function readHumanControls(c) {
  const k = Input.keys;
  const ctl = { throttle: 0, steer: 0, aimAngle: null, aimDelta: 0, fire: false, nitro: false };

  if (c.pi === 0) {
    ctl.throttle = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    ctl.steer = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    ctl.fire = Input.mouse.down || k.has('Space');
    ctl.nitro = k.has('ShiftLeft');
  } else if (c.pi === 1) {
    ctl.throttle = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0);
    ctl.steer = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    ctl.aimDelta = (k.has('Period') ? 1 : 0) - (k.has('Comma') ? 1 : 0);
    ctl.fire = k.has('Slash') || k.has('ControlRight');
    ctl.nitro = k.has('ShiftRight');
    if (ctl.aimDelta) c.manualAimT = 1.5;
  }

  // С геймпадом пушка только на правом стике: мышь и автоприцел не вмешиваются, отпустил стик — пушка стоит
  const pad = padFor(c.pi);
  if (pad) {
    c.aimMode = 'pad';
    applyPad(pad, c, ctl);
  } else if (c.pi === 0) {
    c.aimMode = 'mouse';
    const w = Cam.screenToWorld(Input.mouse.x, Input.mouse.y);
    ctl.aimAngle = Math.atan2(w.y - c.y, w.x - c.x);
  } else if (!ctl.aimDelta && c.manualAimT <= 0) {
    ctl.aimAngle = autoAim(c);
  }
  return ctl;
}

function applyPad(pad, c, ctl) {
  const ax = pad.axes;
  const dz = v => (Math.abs(v || 0) < 0.2 ? 0 : v);
  const lx = dz(ax[0]), ly = dz(ax[1]), rx = dz(ax[2]), ry = dz(ax[3]);
  const bv = i => (pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0);

  // Левый стик задаёт желаемое направление, машина сама доворачивает к нему
  const lm = Math.hypot(lx, ly);
  if (lm > 0.25) {
    const want = Math.atan2(ly, lx);
    const diff = angDiff(want, c.a);
    if (Math.abs(diff) > 2.4) {
      const back = angDiff(want, c.a + Math.PI);
      ctl.throttle = -Math.min(1, lm);
      ctl.steer = clamp(-back * 3, -1, 1);
    } else {
      ctl.throttle = Math.min(1, lm) * (Math.abs(diff) > 1.2 ? 0.6 : 1);
      ctl.steer = clamp(diff * 3, -1, 1);
    }
  }
  if (bv(6) > 0.2) ctl.throttle = -bv(6);
  if (Math.hypot(rx, ry) > 0.35) {
    ctl.aimAngle = Math.atan2(ry, rx);
    c.aimMode = 'pad';
    c.manualAimT = 1.5;
  }
  if (bv(7) > 0.3 || bv(5) > 0.5) ctl.fire = true;
  if (bv(0) > 0.5 || bv(4) > 0.5) ctl.nitro = true;
}
