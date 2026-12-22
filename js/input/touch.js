import { VIEW } from './view.js';

// Сенсор: в бою две половины экрана — два плавающих стика и кнопки, в меню палец работает как мышь.

export const STICK_R = 30;
const REACH = 8; // палец толще кнопки
const HOME = { left: { x: 64, y: 204 }, right: { x: 400, y: 212 } };

export function createTouch(canvas, { onUse, onTap }) {
  const stick = side => ({ on: false, x: HOME[side].x, y: HOME[side].y, ox: HOME[side].x, oy: HOME[side].y, dx: 0, dy: 0 });
  const touch = {
    playing: false, pauseHit: false, left: stick('left'), right: stick('right'),
    buttons: [
      { id: 'nitro', x: 450, y: 152, r: 18, down: false },
      { id: 'brake', x: 404, y: 140, r: 18, down: false },
      { id: 'pause', x: 464, y: 15, r: 11, down: false },
    ],
  };
  const owner = new Map(); // id касания → стик или кнопка

  const at = e => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * VIEW.w, y: ((e.clientY - r.top) / r.height) * VIEW.h };
  };
  const release = o => {
    if ('id' in o) { o.down = false; return; }
    Object.assign(o, stick(o === touch.left ? 'left' : 'right'));
  };

  function start(e) {
    e.preventDefault(); // без этого браузер пришлёт ещё и мышь, прокрутку и масштабирование
    onUse();
    for (const c of e.changedTouches) {
      const p = at(c);
      if (!touch.playing) { onTap(p); continue; }
      const b = touch.buttons.find(k => Math.hypot(k.x - p.x, k.y - p.y) < k.r + REACH);
      const s = p.x < VIEW.w / 2 ? touch.left : touch.right;
      if (b) { b.down = true; owner.set(c.identifier, b); if (b.id === 'pause') touch.pauseHit = true; }
      else if (!s.on) { Object.assign(s, { on: true, ox: p.x, oy: p.y, x: p.x, y: p.y, dx: 0, dy: 0 }); owner.set(c.identifier, s); }
    }
  }
  function move(e) {
    e.preventDefault();
    for (const c of e.changedTouches) {
      const s = owner.get(c.identifier);
      if (!s || 'id' in s) continue;
      const p = at(c), d = Math.hypot(p.x - s.ox, p.y - s.oy);
      // центр тянется за пальцем, иначе после длинного движения обратный ход запаздывает
      if (d > STICK_R) { s.ox = p.x - ((p.x - s.ox) / d) * STICK_R; s.oy = p.y - ((p.y - s.oy) / d) * STICK_R; }
      s.x = p.x; s.y = p.y; s.dx = (p.x - s.ox) / STICK_R; s.dy = (p.y - s.oy) / STICK_R;
    }
  }
  function end(e) {
    if (e.cancelable) e.preventDefault();
    for (const c of e.changedTouches) { const o = owner.get(c.identifier); if (o) { release(o); owner.delete(c.identifier); } }
  }
  const opt = { passive: false };
  window.addEventListener('touchstart', start, opt);
  window.addEventListener('touchmove', move, opt);
  window.addEventListener('touchend', end, opt);
  window.addEventListener('touchcancel', end, opt);

  touch.reset = () => { for (const o of owner.values()) release(o); owner.clear(); };
  touch.play = on => { if (on !== touch.playing) { touch.playing = on; touch.reset(); } };
  touch.button = id => touch.buttons.find(b => b.id === id).down;
  return touch;
}
