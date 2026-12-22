import { createTouch } from './touch.js';
import { VIEW } from './view.js';

// Сырые устройства. Геймпад различаем по gamepad.index: он не меняется, когда отключается соседний.

const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Tab', 'Quote']);
// По этим клавишам видно, какой раскладкой играет человек
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash']);
const WASD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const REPEAT_FIRST = 0.35, REPEAT = 0.12;

// Страница, которая встраивает игру, может запретить геймпады — тогда вызов бросает исключение
function readPads() {
  try { return navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { return []; }
}

export function createInput(canvas) {
  const keys = new Set(), pressed = new Set();
  const mouse = { x: VIEW.w / 2, y: VIEW.h / 2, down: false, clicked: false, moved: false, visible: true };
  let pads = [], prev = {}, padPressed = {};
  const repeat = {};
  /** active — устройство, которым пользовались последним */
  const input = { keys, mouse, blurred: false, active: null };
  input.touch = createTouch(canvas, {
    onUse: () => { input.active = 'touch'; mouse.visible = false; },
    onTap: p => Object.assign(mouse, p, { moved: true, clicked: true }),
  });

  window.addEventListener('keydown', e => {
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
    if (ARROWS.has(e.code)) input.active = 'kb2'; else if (WASD.has(e.code)) input.active = 'kb1';
    if (PREVENT.has(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  const lost = () => { keys.clear(); mouse.down = false; input.touch.reset(); input.blurred = true; };
  window.addEventListener('blur', lost);
  window.matchMedia('(orientation: portrait) and (pointer: coarse)').addEventListener('change', e => { if (e.matches) lost(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); });
  window.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * VIEW.w;
    mouse.y = ((e.clientY - r.top) / r.height) * VIEW.h;
    mouse.moved = mouse.visible = true;
  });
  canvas.addEventListener('mousedown', e => { if (e.button === 0) { mouse.down = true; mouse.clicked = true; input.active = 'kb1'; } });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  input.poll = () => {
    const raw = readPads();
    pads = raw.filter(p => p && p.connected);
    padPressed = {};
    for (const p of pads) {
      const was = prev[p.index];
      // только что появившийся геймпад не должен «нажать» уже зажатую кнопку дважды
      padPressed[p.index] = p.buttons.map((b, i) => b.pressed && !(was && was[i]));
      prev[p.index] = p.buttons.map(b => b.pressed);
      // порог высокий: изношенный стик дрейфует и не должен отбирать управление
      if (padPressed[p.index].some(Boolean) || p.axes.slice(0, 4).some(a => Math.abs(a) > 0.6)) input.active = 'pad' + p.index;
    }
    for (const i in prev) if (!pads.some(p => p.index === +i)) delete prev[i];
  };
  input.endFrame = () => { pressed.clear(); mouse.clicked = false; mouse.moved = false; input.blurred = false; input.touch.pauseHit = false; };

  /** Телефоны-джойстики подключает app: input не знает о сети */
  input.remote = { connected: () => false, get: () => null, send: () => {} };
  input.connected = device => (device.startsWith('pad') ? !!input.pad(+device.slice(3)) : device.startsWith('net:') ? input.remote.connected(device) : true);

  input.pads = () => pads;
  input.pad = index => pads.find(p => p.index === index) || null;
  input.hit = (...codes) => codes.some(c => pressed.has(c));
  input.padHit = (index, btn) => !!(padPressed[index] && padPressed[index][btn]);
  input.anyPadHit = btn => pads.some(p => input.padHit(p.index, btn));
  input.padAny = index => !!(padPressed[index] && padPressed[index].some(Boolean));

  /** Направление с автоповтором: крестовина или левый стик */
  input.padDir = (index, dt) => {
    const p = input.pad(index), none = { x: 0, y: 0 };
    if (!p) return none;
    const b = i => (p.buttons[i] && p.buttons[i].pressed ? 1 : 0), ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    let x = b(15) - b(14), y = b(13) - b(12);
    if (!x && !y) { if (Math.abs(ax) > 0.6 && Math.abs(ax) > Math.abs(ay)) x = Math.sign(ax); else if (Math.abs(ay) > 0.6) y = Math.sign(ay); }
    const key = `${x},${y}`, r = repeat[index] || (repeat[index] = { key: '0,0', t: 0 });
    if (key !== r.key) { r.key = key; r.t = REPEAT_FIRST; return x || y ? { x, y } : none; }
    if (!x && !y) return none;
    r.t -= dt;
    if (r.t > 0) return none;
    r.t = REPEAT;
    return { x, y };
  };

  /** Общие действия меню со всех устройств сразу */
  input.menu = dt => {
    let x = (input.hit('ArrowRight', 'KeyD') ? 1 : 0) - (input.hit('ArrowLeft', 'KeyA') ? 1 : 0);
    let y = (input.hit('ArrowDown', 'KeyS') ? 1 : 0) - (input.hit('ArrowUp', 'KeyW') ? 1 : 0);
    for (const p of pads) { const d = input.padDir(p.index, dt); x = x || d.x; y = y || d.y; }
    return {
      x, y,
      ok: input.hit('Enter', 'NumpadEnter', 'Space') || input.anyPadHit(0) || input.anyPadHit(9),
      back: input.hit('Escape', 'Backspace') || input.anyPadHit(1),
      mouse,
    };
  };

  input.rumble = (device, strength, ms) => {
    if (device.startsWith('net:')) input.remote.send(device, { v: Math.round(ms * strength * 0.5) });
    if (device === 'touch' && navigator.vibrate) navigator.vibrate(Math.round(ms * strength * 0.5));
    if (!device.startsWith('pad')) return;
    const p = input.pad(+device.slice(3)), v = p && p.vibrationActuator;
    if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
  };
  return input;
}
